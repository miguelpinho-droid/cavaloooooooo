import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { AudioManager } from "./audio";
import { createCarModel, type CarModel } from "./carModel";
import { computeStats, randomRivalBuild } from "./parts";
import { makeCar, stepCar, topSpeed, type CarPhys } from "./physics";
import { smokeTexture } from "./textures";
import { DEFAULT_SETTINGS, STEER_MUL, resolveTheme } from "./settings";
import { buildTrack, hashString, mulberry32, nearestOnTrack, pointAt, rankForScore, type BuiltTrack } from "./tracks";
import { S, buildWorld, type World } from "./world";
import {
  TOTAL_LAPS,
  type CarBuild,
  type CarStats,
  type GameMode,
  type Settings,
  type HudState,
  type InputState,
  type NetCarState,
  type PeerInfo,
  type RaceResults,
  type Standing,
  type Toast,
  type TrackDef,
} from "./types";

const FIXED_DT = 1 / 120;
const MAX_SUBSTEPS = 6;
const CAR_HALF_W = 10;
const SCORE_RATE = 1.0;
const CAR_RADIUS = 21;
const ZERO: InputState = { throttle: false, brake: false, left: false, right: false, handbrake: false };
const RIVAL_NAMES = ["JABULAS", "VIPER", "ZÉ TURBO", "NEON RITA", "TANAKA", "KAIO K.", "MAD MAX", "LOBO"];

export interface EngineCallbacks {
  onHud: (hud: HudState) => void;
  onFinish: (results: RaceResults) => void;
  /** Multiplayer: estado do próprio carro (~15 Hz) para o NetClient publicar. */
  onNetState?: (s: Omit<NetCarState, "id">) => void;
}

/** Opções de multiplayer recebidas da GameScreen. */
export interface NetOpts {
  selfId: string;
  /** Jogadores da sala em ordem determinística (self incluído) → slot do grid. */
  roster: string[];
  /** PeerInfo completo (build/nome/cor) para criar os carros remotos. */
  peers: PeerInfo[];
  /** t0 em epoch ms: contagem regressiva sincronizada entre todos. */
  startAt?: number;
}

interface Remote {
  id: string;
  name: string;
  color: string;
  model: CarModel;
  tag: THREE.Sprite;
  tagMat: THREE.SpriteMaterial;
  /** Interpolação suave entre estados recebidos. */
  x: number;
  y: number;
  angle: number;
  tx: number;
  ty: number;
  ta: number;
  v: number;
  progress: number;
  lap: number;
  drifting: boolean;
  braking: boolean;
  nearIdx: number;
  lastSeen: number;
  /** Não desenha antes do primeiro estado (evita carro no spawn errado). */
  firstState: boolean;
}

interface Car extends CarPhys {
  driftVis: number;
  offRoad: boolean;
  crashCd: number;
  nearIdx: number;
  lastVx: number;
  lastVy: number;
}

interface Rival {
  name: string;
  color: string;
  model: CarModel;
  dist: number;
  speed: number;
  lane: number;
  laneTarget: number;
  laneTimer: number;
  skill: number;
  x: number;
  y: number;
  angle: number;
  yawVis: number;
  finishedAt: number | null;
  /** RNG próprio (semeado de forma determinística no online). */
  rnd: () => number;
  /** Luz de freio acesa (freiando para a curva / para o jogador). */
  braking: boolean;
}

/** Grid escalonado de 2 colunas: [distância até a linha, faixa]. Slots 0-3 = grid clássico. */
const GRID_SLOTS: Array<[number, number]> = [
  [-30, 55], [-36, -55], [-160, -55], [-160, 55],
  [-290, 55], [-290, -55], [-420, -55], [-420, 55],
];

interface Puff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  max: number;
  vx: number;
  vy: number;
  vz: number;
  grow: number;
  alpha: number;
  active: boolean;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const damp = (c: number, t: number, l: number, dt: number) => c + (t - c) * (1 - Math.exp(-l * dt));
const wrapPi = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export class DriftEngine3D {
  private container: HTMLElement;
  private minimap: HTMLCanvasElement | null;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private world: World;
  private envRT: THREE.WebGLRenderTarget;
  track: BuiltTrack;
  private stats: CarStats;
  private vmax: number;
  mode: GameMode;
  private zoneState: { index: number; time: number; kind: "outer" | "inner" } | null = null;
  private sessionTime = 0;
  private audio: AudioManager;
  private cb: EngineCallbacks;

  input: InputState = { ...ZERO };
  paused = false;
  phase: "countdown" | "racing" | "finished" = "countdown";

  private raf = 0;
  private last = 0;
  private acc = 0;
  private destroyed = false;
  private ro: ResizeObserver;

  private countdownT = 0;
  private lastBeep = -1;
  private raceClock = 0;
  lap = 1;
  private lapStart = 0;
  private laps: Array<{ lap: number; time: number }> = [];
  private bestLap: number | null = null;
  nextGateK = 1;
  private prevNearest = -1;
  private wrongTimer = 0;
  private wrongWay = false;
  private playerProgress = 0;
  private finishPosition = 0;

  bankedScore = 0;
  private bestChain = 0;
  chain = { active: false, time: 0, score: 0, mult: 1 };
  private chainGrace = 0;

  car: Car;
  private model: CarModel;
  private rivals: Rival[] = [];

  private camYaw = 0;
  private camH = 0;
  private carH = 0;
  private carPitch = 0;
  lights = true;
  hazard = false;
  private hazardT = 0;
  private hazardLit = false;
  private night = false;
  private camPos = new THREE.Vector3();
  private cockpitCamPos = new THREE.Vector3();
  private cockpitCamReady = false;
  private shake = 0;
  private roll = 0;
  private pitch = 0;

  /* -------- pós-processamento (bloom) + resolução adaptativa -------- */
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private basePixelRatio = 1;
  private renderScale = 1;
  private frameEma = 16.7;
  private adaptTimer = 0;
  private renderDirty = true;

  /* -------- multiplayer -------- */
  private net: NetOpts | null = null;
  private remotes = new Map<string, Remote>();

  /* -------- partículas ambiente (poeira/vagalumes) -------- */
  private ambient: THREE.Points | null = null;
  private ambientPos: Float32Array | null = null;
  private ambientVel: Float32Array | null = null;

  private puffs: Puff[] = [];
  private puffCursor = 0;
  private smokeAcc = 0;
  private sparkMat: THREE.SpriteMaterial;

  private skidGeo: THREE.BufferGeometry;
  private skidPos: Float32Array;
  private skidCount = 0;
  private skidMax = 3600;
  private lastWheel: Array<{ x: number; z: number } | null> = [null, null];

  private hudAcc = 0;
  private miniAcc = 0;
  private miniPath: Path2D;
  private toast: Toast | null = null;
  private toastId = 0;
  private finishDelay = 0;
  pendingResults: RaceResults | null = null;
  private resultsSent = false;

  constructor(
    container: HTMLElement,
    minimap: HTMLCanvasElement | null,
    trackDef: TrackDef,
    build: CarBuild,
    audio: AudioManager,
    cb: EngineCallbacks,
    mode: GameMode = "race",
    settings: Settings = DEFAULT_SETTINGS,
    net: NetOpts | null = null,
  ) {
    this.settings = settings;
    this.camMode = settings.camera;
    this.mode = mode;
    this.net = net;
    this.container = container;
    this.minimap = minimap;
    this.audio = audio;
    this.cb = cb;
    this.track = buildTrack(trackDef);
    this.stats = computeStats(build);
    this.vmax = topSpeed(this.stats);
    // Escapamento define a chama: original nenhum, esportiva discreta, corrida/titânio forte.
    this.flameScale =
      build.exhaust === "exhaust:titanium" ? 2 :
      build.exhaust === "exhaust:race" ? 1.6 :
      build.exhaust === "exhaust:sport" ? 0.8 : 0;
    const th = resolveTheme(trackDef.theme, settings);
    this.rain = settings.weather === "rain";

    this.basePixelRatio = settings.quality === "low" ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer = new THREE.WebGLRenderer({ antialias: settings.quality !== "low", powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.basePixelRatio * this.renderScale);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = th.exposure;
    this.renderer.shadowMap.enabled = settings.quality !== "low";
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.display = "block";
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = th.night ? 0.18 : 0.5;
    this.scene.fog = new THREE.Fog(th.fog, th.fogNear, th.fogFar);
    this.scene.background = new THREE.Color(th.fog);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.2, 1600);
    // Bloom só na qualidade alta: neon/faróis/chamas ganham brilho sem custo no low.
    if (settings.quality !== "low") this.buildComposer();
    this.world = buildWorld(this.track, this.renderer, th, { wet: this.rain });
    this.scene.add(this.world.group);

    // Player car.
    this.model = createCarModel(build, { plate: "DRIFT" });
    this.scene.add(this.model.root);
    this.night = th.night;
    this.lights = th.night || th.env === "mountain";
    // Two real headlights that light the road ahead.
    for (const z of [0.55, -0.55]) {
      const spot = new THREE.SpotLight(0xfff3dc, 0, 140, 0.42, 0.5, 1.6);
      spot.position.set(2.25, 0.62, z);
      spot.target.position.set(26, -0.6, z * 3);
      this.model.root.add(spot);
      this.model.root.add(spot.target);
      this.headSpots.push(spot);
    }
    // Rain streaks (menos gotas no modo desempenho).
    if (this.rain) {
      const RN = settings.quality === "low" ? 900 : 1800;
      this.rainPos = new Float32Array(RN * 6);
      for (let i = 0; i < RN; i++) {
        const x = (Math.random() - 0.5) * 60, y = Math.random() * 26, z = (Math.random() - 0.5) * 60;
        this.rainPos.set([x, y, z, x, y - 0.6, z], i * 6);
      }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
      this.rainLines = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: th.night ? 0x8090b0 : 0xc8d2e0, transparent: true, opacity: 0.5 }));
      this.rainLines.frustumCulled = false;
      this.scene.add(this.rainLines);
      this.audio.setRain(true);
    }

    // Grid positions: no online cada cliente calcula o mesmo grid a partir do
    // roster ordenado (slot próprio + IA preenchendo até 4 carros).
    const L = this.track.length;
    const lane = 55;
    let mySlot = 0;
    if (mode === "online" && net) {
      const ids = [...net.roster].sort();
      mySlot = Math.max(0, ids.indexOf(net.selfId)) % GRID_SLOTS.length;
    }
    const slot = mode === "free" ? ([-30, 0] as [number, number]) : GRID_SLOTS[mySlot];
    const start = pointAt(this.track, L + slot[0]);
    const laneX = mode === "free" ? 0 : slot[1] ?? lane;
    this.car = {
      ...makeCar(start.x + start.nx * laneX, start.y + start.ny * laneX, Math.atan2(start.ty, start.tx)),
      driftVis: 0, offRoad: false, crashCd: 0,
      nearIdx: start.index, lastVx: 0, lastVy: 0,
    };
    this.prevNearest = start.index;
    this.camYaw = this.car.angle;
    this.playerProgress = slot[0];

    // Seed determinístico no online: todos os clientes veem os mesmos nomes/builds de IA.
    const rnd = mode === "online"
      ? mulberry32(hashString(trackDef.id))
      : mulberry32((Date.now() & 0xffff) ^ 0x9e37);
    const shuffled = [...RIVAL_NAMES];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const skills = [0.95, 0.91, 0.87].map((s) => s * trackDef.difficulty);
    const humans = mode === "online" && net ? Math.min(GRID_SLOTS.length, net.roster.length) : 1;
    const aiCount = mode === "free" ? 0 : mode === "online" ? Math.max(0, Math.min(3, 4 - humans)) : 3;
    for (let i = 0; i < aiCount; i++) {
      const name = shuffled[i];
      const b = randomRivalBuild(rnd);
      const model = createCarModel(b, { plate: name.slice(0, 7) });
      model.setHeadlights(th.night || th.env === "mountain");
      model.root.rotation.order = "YXZ";
      this.scene.add(model.root);
      const g = GRID_SLOTS[mode === "online" ? humans + i : i + 1] ?? GRID_SLOTS[3];
      this.rivals.push({
        name, color: b.color, model,
        dist: g[0], speed: 0,
        lane: g[1], laneTarget: g[1], laneTimer: 4 + rnd() * 3,
        skill: skills[i] ?? 0.85, x: 0, y: 0, angle: 0, yawVis: 0, finishedAt: null,
        rnd: mulberry32(hashString(trackDef.id) + i * 9973),
        braking: false,
      });
    }

    // Smoke / spark pool.
    const smokeTex = smokeTexture();
    const dustColor = trackDef.surface === "dirt" ? 0xc9a27a : 0xe6e8ee;
    for (let i = 0; i < 180; i++) {
      const mat = new THREE.SpriteMaterial({ map: smokeTex, color: dustColor, transparent: true, depthWrite: false, opacity: 0 });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.puffs.push({ sprite, mat, life: 0, max: 1, vx: 0, vy: 0, vz: 0, grow: 1, alpha: 0.5, active: false });
    }
    this.sparkMat = new THREE.SpriteMaterial({ color: 0xffb347, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });

    // Poeira/vagalumes suspensos: barato (1 draw call) e dá vida ao ar.
    {
      const N = 90;
      this.ambientPos = new Float32Array(N * 3);
      this.ambientVel = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        this.ambientPos[i * 3] = (Math.random() - 0.5) * 70;
        this.ambientPos[i * 3 + 1] = 0.5 + Math.random() * 14;
        this.ambientPos[i * 3 + 2] = (Math.random() - 0.5) * 70;
        this.ambientVel[i * 3] = (Math.random() - 0.5) * 1.4;
        this.ambientVel[i * 3 + 1] = (Math.random() - 0.3) * 0.5;
        this.ambientVel[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
      }
      const ag = new THREE.BufferGeometry();
      ag.setAttribute("position", new THREE.BufferAttribute(this.ambientPos, 3));
      const night = th.night;
      const am = new THREE.PointsMaterial({
        color: night ? 0xffe9a0 : 0xffffff,
        size: night ? 0.16 : 0.1,
        transparent: true,
        opacity: night ? 0.7 : 0.4,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      });
      this.ambient = new THREE.Points(ag, am);
      this.ambient.frustumCulled = false;
      this.scene.add(this.ambient);
    }

    // Skid marks ring buffer.
    this.skidPos = new Float32Array(this.skidMax * 18);
    this.skidGeo = new THREE.BufferGeometry();
    this.skidGeo.setAttribute("position", new THREE.BufferAttribute(this.skidPos, 3));
    this.skidGeo.setDrawRange(0, 0);
    const skid = new THREE.Mesh(
      this.skidGeo,
      new THREE.MeshBasicMaterial({
        color: trackDef.surface === "dirt" ? 0x4a2d16 : 0x050506,
        transparent: true, opacity: 0.55, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }),
    );
    skid.frustumCulled = false;
    this.scene.add(skid);

    // Minimap path.
    this.miniPath = new Path2D();
    this.track.samples.forEach((p, i) => (i === 0 ? this.miniPath.moveTo(p.x, p.y) : this.miniPath.lineTo(p.x, p.y)));
    this.miniPath.closePath();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.updateRivals(0);
    this.applyLights();
    this.model.setCockpitView(this.camMode === "cockpit");
    this.updateVisuals(0);
    this.updateCamera(1);

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    (window as unknown as { __DRIFT_ENGINE__?: DriftEngine3D }).__DRIFT_ENGINE__ = this;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(): void {
    this.audio.unlock();
    this.audio.startEngine();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.audio.stopEngine();
    this.audio.setRain(false);
    this.rainLines?.geometry.dispose();
    this.model.dispose();
    for (const r of this.rivals) r.model.dispose();
    for (const id of [...this.remotes.keys()]) this.removePeer(id);
    for (const p of this.puffs) p.mat.dispose();
    this.sparkMat.dispose();
    this.skidGeo.dispose();
    if (this.ambient) {
      this.ambient.geometry.dispose();
      (this.ambient.material as THREE.Material).dispose();
    }
    this.world.dispose();
    this.envRT.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  setPaused(p: boolean): void {
    this.paused = p;
    this.renderDirty = true;
    if (p) this.audio.suspend();
    else this.audio.resume();
  }

  setMuted(m: boolean): void {
    this.audio.setMuted(m);
  }

  setControl(key: keyof InputState, v: boolean): void {
    this.input[key] = v;
    if (v) this.audio.unlock();
  }

  private headSpots: THREE.SpotLight[] = [];
  private settings: Settings;
  camMode: "chase" | "cockpit" = "chase";
  private rain = false;
  private rainPos: Float32Array | null = null;
  private rainLines: THREE.LineSegments | null = null;
  private gear = 1;
  private rpm = 0.15;
  private shiftT = 0;
  private limiter = false;
  private gaugeAcc = 0;
  /** Chama de escapamento: >0 = frames restantes para soltar faíscas. */
  private flameT = 0;
  /** Intensidade da chama pela peça: original não solta, titânio solta muito. */
  private flameScale = 1;
  private static GEAR_TOP = [0.2, 0.36, 0.52, 0.68, 0.84, 1.06];
  private static GEAR_TQ = [1.18, 1.1, 1.02, 0.97, 0.93, 0.9];

  /** Live-apply settings that make sense mid-race. */
  setSettings(s: Settings): void {
    const qualityChanged = s.quality !== this.settings.quality;
    this.settings = s;
    if (s.camera !== this.camMode) this.toggleCamera();
    if (qualityChanged) {
      const high = s.quality !== "low";
      this.basePixelRatio = high ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
      if (high && !this.composer) this.buildComposer();
      if (!high && this.composer) {
        this.composer.dispose();
        this.bloom?.dispose();
        this.composer = null;
        this.bloom = null;
      }
      // Sombras ligam/desligam: força recompilar os materiais.
      this.renderer.shadowMap.enabled = high;
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (!m) return;
        for (const mm of Array.isArray(m) ? m : [m]) mm.needsUpdate = true;
      });
      this.applyResolution();
      this.renderDirty = true;
    }
  }

  toggleCamera(): void {
    this.camMode = this.camMode === "chase" ? "cockpit" : "chase";
    this.cockpitCamReady = false;
    this.model.setCockpitView(this.camMode === "cockpit");
    this.camPos.set(0, 0, 0);
    this.pushToast(this.camMode === "cockpit" ? "PRIMEIRA PESSOA" : "TERCEIRA PESSOA", "#ffffff");
  }

  shift(dir: 1 | -1): void {
    if (this.settings.gearbox !== "manual" || this.shiftT > 0) return;
    const next = this.gear + dir;
    if (next < 1 || next > 6) return;
    if (dir < 0) {
      const rpmNext = Math.abs(this.car.fwd) / (this.vmax * DriftEngine3D.GEAR_TOP[next - 1]);
      if (rpmNext > 1.04) {
        this.pushToast("GIRO ALTO DEMAIS", "#ef4444");
        return;
      }
    }
    this.gear = next;
    this.shiftT = 0.14;
    this.flameT = (dir > 0 ? 0.18 : 0.1) * this.flameScale;
    this.audio.beep(dir > 0 ? 220 : 300, 0.05, "square", 0.06);
  }

  /** Gearbox: rpm from wheel speed, auto/manual shifting, torque cut & limiter. */
  private updateGearbox(dt: number): number {
    const c = this.car;
    const G = DriftEngine3D.GEAR_TOP;
    const top = this.vmax * G[this.gear - 1];
    let rpm = Math.abs(c.fwd) / top;
    if (this.gear === 1 && this.input.throttle) rpm = Math.max(rpm, 0.32);
    if (c.wheelspin) rpm = Math.min(1.02, rpm + 0.16);
    rpm = Math.max(0.13, rpm);
    const gearBefore = this.gear;
    if (this.settings.gearbox === "auto" && this.shiftT <= 0 && c.fwd > -5) {
      if (rpm > 0.94 && this.gear < 6 && !c.wheelspin) {
        this.gear++;
        this.shiftT = 0.16;
        this.audio.beep(220, 0.05, "square", 0.05);
      } else if (this.gear > 1 && Math.abs(c.fwd) / (this.vmax * G[this.gear - 2]) < 0.82 && rpm < 0.48) {
        this.gear--;
        this.shiftT = 0.12;
      }
    }
    // Escapamento: troca pra cima = chama quente; no corte = estouro.
    if (this.gear > gearBefore) this.flameT = 0.18 * this.flameScale;
    else if (this.gear < gearBefore) this.flameT = 0.1 * this.flameScale;
    this.shiftT = Math.max(0, this.shiftT - dt);
    this.rpm += (rpm - this.rpm) * (1 - Math.exp(-14 * dt));
    const limiterBefore = this.limiter;
    this.limiter = this.rpm >= 0.995;
    if (this.limiter && !limiterBefore && this.input.throttle) this.flameT = 0.12 * this.flameScale;
    const curve = 0.78 + 0.22 * Math.sin(Math.min(1, this.rpm) * Math.PI * 0.92);
    if (this.shiftT > 0) return 0.08;
    if (this.limiter) return 0;
    return DriftEngine3D.GEAR_TQ[this.gear - 1] * curve;
  }

  toggleLights(): void {
    this.lights = !this.lights;
    this.applyLights();
    this.audio.beep(this.lights ? 1400 : 900, 0.04, "square", 0.08);
    this.pushToast(this.lights ? "FARÓIS LIGADOS" : "FARÓIS DESLIGADOS", "#fde68a");
  }

  toggleHazard(): void {
    this.hazard = !this.hazard;
    this.hazardT = 0;
    this.audio.beep(1200, 0.04, "square", 0.08);
    this.pushToast(this.hazard ? "PISCA-ALERTA LIGADO" : "PISCA-ALERTA DESLIGADO", "#fb923c");
  }

  private applyLights(): void {
    this.model.setHeadlights(this.lights);
    for (const sp of this.headSpots) sp.intensity = this.lights ? (this.night ? 950 : 160) : 0;
  }

  private keyMap: Record<string, keyof InputState> = {
    ArrowUp: "throttle", KeyW: "throttle",
    ArrowDown: "brake", KeyS: "brake",
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
    Space: "handbrake",
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === "KeyC" && !e.repeat) {
      this.toggleCamera();
      return;
    }
    if ((e.code === "KeyE" || e.code === "ShiftLeft") && !e.repeat) {
      this.shift(1);
      return;
    }
    if ((e.code === "KeyQ" || e.code === "ControlLeft") && !e.repeat) {
      this.shift(-1);
      return;
    }
    if (e.code === "KeyL" && !e.repeat) {
      this.toggleLights();
      return;
    }
    if (e.code === "KeyH" && !e.repeat) {
      this.toggleHazard();
      return;
    }
    if (e.code === "KeyR" && !e.repeat) {
      this.resetCar();
      return;
    }
    const k = this.keyMap[e.code];
    if (k) {
      this.input[k] = true;
      e.preventDefault();
      this.audio.unlock();
    }
  };

  /** Put the car back on the racing line, facing forward (R key / button). */
  resetCar(): void {
    if (this.phase === "finished") return;
    const c = this.car;
    const n = nearestOnTrack(this.track, c.x, c.y, c.nearIdx);
    const p = this.track.samples[n.index];
    c.x = p.x;
    c.y = p.y;
    c.angle = Math.atan2(p.ty, p.tx);
    c.vx = p.tx * 60;
    c.vy = p.ty * 60;
    c.yaw = 0;
    c.steer = 0;
    c.ax = 0;
    this.camYaw = c.angle;
    if (this.chain.active) this.bankChain(true);
    this.pushToast("RESET", "#ffffff");
  }

  /** Free mode: wrap up the session and show results. */
  endSession(): void {
    if (this.phase === "finished") return;
    this.finishRace();
    this.finishDelay = 0.1;
  }

  private onKeyUp = (e: KeyboardEvent) => {
    const k = this.keyMap[e.code];
    if (k) this.input[k] = false;
  };

  private onBlur = () => {
    this.input = { ...ZERO };
  };

  private resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.basePixelRatio * this.renderScale);
      this.composer.setSize(w, h);
      this.bloom?.setSize(w, h);
    }
    this.renderDirty = true;
  }

  /* --------------------------------- loop --------------------------------- */

  frame = (now: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    const rawDt = dt;
    dt = Math.min(dt, 0.05);

    // Resolução adaptativa: EMA do frame-time → deixa o pixel ratio cair/su bir
    // entre 0.6× e o máximo sem nunca passar do budget de ~50 fps.
    this.frameEma += (rawDt * 1000 - this.frameEma) * 0.06;
    this.adaptTimer += dt;
    if (this.adaptTimer >= 1.2) {
      this.adaptTimer = 0;
      let scale = this.renderScale;
      if (this.frameEma > 20 && scale > 0.6) scale = Math.max(0.6, scale - 0.15);
      else if (this.frameEma < 17 && scale < 1) scale = Math.min(1, scale + 0.1);
      if (scale !== this.renderScale) {
        this.renderScale = scale;
        this.applyResolution();
      }
    }

    if (!this.paused) {
      if (this.phase === "countdown") {
        // No online a contagem é ancorada em Date.now() para todos largarem juntos.
        if (this.net?.startAt) this.countdownT = (Date.now() - (this.net.startAt - 3000)) / 1000;
        else this.countdownT += dt;
        const step = this.countdownT < 3 ? 3 - Math.floor(this.countdownT) : 0;
        if (step !== this.lastBeep) {
          this.lastBeep = step;
          this.audio.countBeep(step === 0);
        }
        if (this.countdownT >= 3) {
          this.phase = "racing";
          this.raceClock = 0;
          this.lapStart = 0;
        }
      } else if (this.phase === "racing") {
        this.raceClock += dt;
        this.sessionTime += dt;
      }

      this.acc += dt;
      let n = 0;
      while (this.acc >= FIXED_DT && n < MAX_SUBSTEPS) {
        this.fixedUpdate(FIXED_DT);
        this.acc -= FIXED_DT;
        n++;
      }
      if (n === MAX_SUBSTEPS) this.acc = 0;

      this.updateFx(dt);
      this.updateVisuals(dt);
      this.updateCamera(dt);
      this.updateRemotes(dt);

      if (this.phase === "finished" && !this.resultsSent && this.pendingResults) {
        this.finishDelay -= dt;
        if (this.finishDelay <= 0) {
          this.resultsSent = true;
          this.cb.onFinish(this.pendingResults);
        }
      }

      this.hudAcc += dt;
      if (this.hudAcc >= 1 / 15) {
        this.hudAcc = 0;
        this.emitHud();
        this.emitNetState();
      }
      this.miniAcc += dt;
      if (this.miniAcc >= 1 / 20) {
        this.miniAcc = 0;
        this.drawMinimap();
      }
    }

    if (this.paused && !this.renderDirty) return; // pausado: mantém o último quadro
    this.renderDirty = false;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  };

  private applyResolution(): void {
    const pr = this.basePixelRatio * this.renderScale;
    this.renderer.setPixelRatio(pr);
    this.resize();
  }

  /** Monta (ou remonta) o EffectComposer com bloom — usado no toggle de qualidade. */
  private buildComposer(): void {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.4, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.applyResolution();
  }

  /** Publica o próprio estado (~15 Hz, junto do HUD) para os peers. */
  private emitNetState(): void {
    if (!this.cb.onNetState) return;
    const c = this.car;
    this.cb.onNetState({
      x: Math.round(c.x * 10) / 10,
      y: Math.round(c.y * 10) / 10,
      a: Math.round(c.angle * 1000) / 1000,
      v: Math.round(c.speed * 10) / 10,
      p: Math.round(this.playerProgress),
      l: this.lap,
      d: c.drifting ? 1 : 0,
      b: this.input.brake || this.input.handbrake ? 1 : 0,
    });
  }

  /* ------------------------------ multiplayer ------------------------------ */

  /** Cria/atualiza o carro de um peer a partir do estado recebido. */
  applyPeerState(s: NetCarState): void {
    if (s.id === this.net?.selfId) return;
    let r = this.remotes.get(s.id);
    if (!r) {
      // Estado chegou antes do roster: cria com um placeholder (o join completa depois).
      r = this.createRemote({ id: s.id, name: `PILOTO ${s.id.slice(0, 3).toUpperCase()}`, color: "#22d3ee", build: null as unknown as CarBuild });
    }
    r.tx = s.x;
    r.ty = s.y;
    r.ta = s.a;
    r.v = s.v;
    r.progress = s.p;
    r.lap = s.l;
    r.drifting = s.d === 1;
    r.braking = s.b === 1;
    r.lastSeen = performance.now();
    if (!r.firstState) {
      // Primeiro estado: cola na posição exata (sem interpolar do spawn).
      r.firstState = true;
      r.x = s.x;
      r.y = s.y;
      r.angle = s.a;
    }
  }

  /** Sincroniza a lista do lobby: cria carros novos, remove quem saiu. */
  syncPeers(peers: PeerInfo[]): void {
    if (!this.net) return;
    const keep = new Set<string>();
    for (const p of peers) {
      if (p.id === this.net.selfId) continue;
      keep.add(p.id);
      const existing = this.remotes.get(p.id);
      if (existing && existing.name !== p.name) {
        // Trocou de carro/nome: reconstrói.
        this.removePeer(p.id);
        this.createRemote(p);
      } else if (!existing) {
        this.createRemote(p);
      }
    }
    for (const id of [...this.remotes.keys()]) {
      if (!keep.has(id)) this.removePeer(id);
    }
  }

  removePeer(id: string): void {
    const r = this.remotes.get(id);
    if (!r) return;
    this.scene.remove(r.model.root);
    r.model.dispose();
    r.tagMat.map?.dispose();
    r.tagMat.dispose();
    this.remotes.delete(id);
  }

  private createRemote(p: PeerInfo): Remote {
    const build = p.build ?? ({ color: p.color } as CarBuild);
    const model = createCarModel(build, { plate: p.name.slice(0, 7) });
    model.setHeadlights(this.lights);
    model.root.rotation.order = "YXZ";
    model.root.visible = false; // fica oculto até o primeiro estado chegar
    this.scene.add(model.root);

    // Tag de nome em cima do carro (sprite com canvas).
    const tagCanvas = document.createElement("canvas");
    tagCanvas.width = 256;
    tagCanvas.height = 64;
    const g = tagCanvas.getContext("2d")!;
    g.fillStyle = "rgba(5,8,18,0.78)";
    g.beginPath();
    g.roundRect(6, 10, 244, 44, 12);
    g.fill();
    g.strokeStyle = p.color;
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = "#fff";
    g.font = "700 30px Orbitron, Arial Black, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(p.name.slice(0, 10).toUpperCase(), 128, 33, 230);
    const tagTex = new THREE.CanvasTexture(tagCanvas);
    tagTex.colorSpace = THREE.SRGBColorSpace;
    const tagMat = new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthWrite: false });
    const tag = new THREE.Sprite(tagMat);
    tag.scale.set(2.4, 0.6, 1);
    tag.position.set(0, 2.1, 0);
    model.root.add(tag);

    const start = pointAt(this.track, this.track.length - 30);
    const remote: Remote = {
      id: p.id,
      name: p.name,
      color: p.color,
      model,
      tag,
      tagMat,
      x: start.x, y: start.y, angle: 0,
      tx: start.x, ty: start.y, ta: 0,
      v: 0, progress: -30, lap: 1,
      drifting: false, braking: false,
      nearIdx: start.index,
      lastSeen: 0,
      firstState: false,
    };
    this.remotes.set(p.id, remote);
    return remote;
  }

  /** Interpola e desenha os carros remotos; roda a cada frame. */
  private updateRemotes(dt: number): void {
    const now = performance.now();
    for (const r of this.remotes.values()) {
      if (!r.firstState) continue;
      // Interpolação exponencial rumo ao último estado (completa ~100 ms de jitter).
      const k = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
      r.x += (r.tx - r.x) * k;
      r.y += (r.ty - r.y) * k;
      r.angle += wrapPi(r.ta - r.angle) * k;

      const near = nearestOnTrack(this.track, r.x, r.y, r.nearIdx);
      r.nearIdx = near.index;
      const m = r.model;
      m.root.visible = true;
      m.root.position.set(r.x * S, near.sample.h, r.y * S);
      m.root.rotation.y = -r.angle;
      m.root.rotation.z = Math.atan(near.sample.grade);
      for (const w of m.wheels) {
        w.spin.rotation.z -= (r.v * S * dt) / m.wheelRadius;
      }
      m.setBraking(r.braking);
      m.setSteering(0);

      // Fumaça quando o peer está de drift.
      if (r.drifting && r.v > 90 && Math.random() < dt * 14) {
        const hx = Math.cos(r.angle), hy = Math.sin(r.angle);
        this.spawnPuff(
          (r.x - hx * 13) * S, 0.35 + near.sample.h, (r.y - hy * 13) * S,
          0, 0.7, 0, 0.9, 0.3, 0.9,
        );
      }

      // Colisão unidirecional: só empurra o carro local (o remoto é autoritativo na rede).
      const c = this.car;
      const dx = c.x - r.x, dy = c.y - r.y;
      const d = Math.hypot(dx, dy);
      if (d < CAR_RADIUS * 2 && d > 0.001 && this.phase !== "countdown") {
        const nx = dx / d, ny = dy / d;
        const overlap = CAR_RADIUS * 2 - d;
        c.x += nx * overlap * 0.6;
        c.y += ny * overlap * 0.6;
        const vn = c.vx * nx + c.vy * ny;
        if (vn < 0) {
          c.vx -= nx * vn * 1.2;
          c.vy -= ny * vn * 1.2;
          if (-vn > 150 && c.crashCd <= 0) {
            c.crashCd = 0.4;
            this.crash(-vn * 0.7, (c.x + r.x) / 2, (c.y + r.y) / 2);
          }
        }
      }

      // Some se o peer sumir da rede (timeout do NetClient já dispara onPeerLeft,
      // mas uma folga extra evita carros fantasma com lag).
      if (now - r.lastSeen > 12000) r.model.root.visible = false;
    }
  }

  /* -------------------------------- physics ------------------------------- */

  private fixedUpdate(dt: number): void {
    const c = this.car;
    const st = this.stats;
    const input = this.phase === "countdown" ? ZERO : this.phase === "finished" ? { ...ZERO, brake: c.fwd > 40 } : this.input;
    const def = this.track.def;
    const half = def.width / 2;

    const near = nearestOnTrack(this.track, c.x, c.y, c.nearIdx);
    c.nearIdx = near.index;
    const onRoad = Math.abs(near.lateral) <= half;
    c.offRoad = !onRoad;

    let grip = 1;
    let drag = 0;
    if (def.surface === "dirt") {
      grip = onRoad ? st.dirtGrip * 1.35 : st.dirtGrip;
      drag = onRoad ? st.dirtDrag * 0.25 : st.dirtDrag;
    } else if (!onRoad) {
      grip = st.dirtGrip;
      drag = st.dirtDrag;
    }
    const tAng = Math.atan2(near.sample.ty, near.sample.tx);
    let slopeAccel = -98 * near.sample.grade * Math.cos(c.angle - tAng);
    // Hill-hold: a stopped car doesn't roll away on slopes.
    if (!input.throttle && !input.brake && c.speed < 18) slopeAccel = 0;
    if (this.phase === "countdown") {
      // Car is held on the grid during the countdown.
      c.vx = 0;
      c.vy = 0;
      c.yaw = 0;
      c.steer = 0;
      c.throttle = this.input.throttle ? 1 : 0;
    } else {
      const driveMul = this.updateGearbox(dt);
      stepCar(c, input, st, { grip: grip * (this.rain && def.surface === "asphalt" ? 0.86 : 1), drag, slopeAccel, steerMul: STEER_MUL[this.settings.steering], driveMul, tractionControl: this.settings.tractionControl, countersteer: this.settings.countersteer === "assist" }, dt);
    }

    // Barrier collision — raspagem: absorve a velocidade normal sem “quicar”
    // o carro de volta pro meio da pista (menos efeito mola no guarda-rail).
    const wallLat = half + def.runoff - CAR_HALF_W;
    const n2 = nearestOnTrack(this.track, c.x, c.y, c.nearIdx);
    if (Math.abs(n2.lateral) > wallLat) {
      const side = n2.lateral >= 0 ? 1 : -1;
      const pen = Math.abs(n2.lateral) - wallLat;
      const nx = n2.sample.nx * side, ny = n2.sample.ny * side;
      c.x -= nx * pen;
      c.y -= ny * pen;
      const vn = c.vx * nx + c.vy * ny;
      if (vn > 0) {
        // 0.95 em vez de 1.18: mata a componente normal (quase) em vez de devolver.
        c.vx -= nx * vn * 0.95;
        c.vy -= ny * vn * 0.95;
        // Atrito tangencial enquanto encosta: desliza ao longo do rail.
        const f = Math.exp(-1.4 * dt);
        c.vx *= f;
        c.vy *= f;
        c.yaw *= vn > 80 ? 0.75 : 0.96;
        if (vn > 150 && c.crashCd <= 0) {
          c.crashCd = 0.45;
          this.crash(vn * 1.2, c.x + nx * 18, c.y + ny * 18);
        } else if (vn > 40 && Math.random() < dt * 30) {
          this.spawnSpark(c.x + nx * 14, c.y + ny * 14, 2);
        }
      }
    }
    c.crashCd = Math.max(0, c.crashCd - dt);
    c.driftVis = damp(c.driftVis, c.drifting ? 1 : 0, 10, dt);

    this.updateRivals(dt);
    this.collideRivals(dt);

    if (this.phase === "racing") {
      if (c.drifting) {
        if (!this.chain.active) this.chain = { active: true, time: 0, score: 0, mult: 1 };
        this.chainGrace = 0.8;
        this.chain.time += dt;
        this.chain.mult = Math.max(this.chain.mult, 1 + Math.min(4, this.chain.time / 2.2));
        const kmh = c.speed * 0.36;
        const zoneMul = this.zoneState ? 2 : 1;
        this.chain.score += Math.min(75, c.slipDeg) * (0.5 + kmh / 110) * this.chain.mult * st.driftBonus * zoneMul * SCORE_RATE * dt;
      } else if (this.chain.active) {
        this.chainGrace -= dt;
        if (this.chainGrace <= 0) this.bankChain(false);
      }

      const along = c.vx * n2.sample.tx + c.vy * n2.sample.ty;
      if (this.raceClock > 2.5 && along < -70) this.wrongTimer += dt;
      else this.wrongTimer = Math.max(0, this.wrongTimer - dt * 1.5);
      this.wrongWay = this.wrongTimer > 0.7;

      this.updateZones(n2.index, n2.lateral, dt);
      this.updateGates(n2.index);
      const L = this.track.length;
      const inLap = this.nextGateK - 1 - (this.lap - 1) * 8;
      let prog = (this.lap - 1) * L + n2.sample.s;
      if (inLap <= 0 && n2.sample.s > L * 0.5) prog -= L;
      this.playerProgress = prog;
    }
  }

  private updateGates(curr: number): void {
    const N = this.track.samples.length;
    const fwd = (curr - this.prevNearest + N) % N;
    if (fwd > 0 && fwd < N / 6) {
      const k = this.nextGateK % 8;
      const target = this.track.gateIndices[k];
      const dGate = (target - this.prevNearest + N) % N;
      if (dGate <= fwd) {
        if (k === 0) this.completeLap();
        this.nextGateK++;
      }
    }
    this.prevNearest = curr;
  }

  private completeLap(): void {
    const t = this.raceClock - this.lapStart;
    this.laps.push({ lap: this.lap, time: t });
    if (this.bestLap == null || t < this.bestLap) this.bestLap = t;
    this.lap++;
    this.lapStart = this.raceClock;
    if (this.mode === "free") {
      const best = this.bestLap === t;
      this.pushToast(best ? `MELHOR VOLTA ${t.toFixed(2)}s` : `VOLTA ${t.toFixed(2)}s`, best ? "#fbbf24" : "#ffffff");
      this.audio.beep(best ? 988 : 740, 0.18, "square", 0.13);
    } else if (this.lap > TOTAL_LAPS) this.finishRace();
    else if (this.lap === TOTAL_LAPS) {
      this.pushToast("ÚLTIMA VOLTA!", "#fbbf24");
      this.audio.beep(988, 0.22, "square", 0.14);
    } else {
      this.pushToast(`VOLTA ${this.lap}`, "#ffffff");
      this.audio.beep(740, 0.16, "square", 0.13);
    }
  }

  private finishRace(): void {
    this.phase = "finished";
    this.finishDelay = 2.4;
    if (this.chain.active) this.bankChain(false);
    const L = this.track.length;
    const remoteList = [...this.remotes.values()].filter((r) => r.firstState);
    const finishedRemote = (d: number) => d >= TOTAL_LAPS * L;
    const ahead = this.mode === "free"
      ? 0
      : this.rivals.filter((r) => r.dist >= TOTAL_LAPS * L).length + remoteList.filter((r) => finishedRemote(r.progress)).length;
    this.finishPosition = ahead + 1;
    this.playerProgress = TOTAL_LAPS * L;
    const order = [
      ...this.rivals.map((r) => ({ name: r.name, color: r.color, isPlayer: false, d: r.dist })),
      ...remoteList.map((r) => ({ name: r.name, color: r.color, isPlayer: false, d: r.progress })),
    ];
    order.push({ name: "VOCÊ", color: "#22d3ee", isPlayer: true, d: TOTAL_LAPS * L - 0.5 + (ahead === 0 ? 1e6 : 0) });
    order.sort((a, b) => b.d - a.d);
    // Keep the player in the computed slot.
    const others = order.filter((o) => !o.isPlayer);
    const final = [...others.slice(0, ahead), order.find((o) => o.isPlayer)!, ...others.slice(ahead)];
    if (this.mode === "free") this.pushToast("SESSÃO ENCERRADA", "#ffffff");
    else this.pushToast(this.finishPosition === 1 ? "VITÓRIA!" : `${this.finishPosition}º LUGAR`, this.finishPosition === 1 ? "#fbbf24" : "#ffffff");
    this.pendingResults = {
      mode: this.mode,
      trackId: this.track.def.id,
      score: this.bankedScore,
      bestChain: this.bestChain,
      bestLap: this.bestLap,
      totalTime: this.raceClock,
      laps: [...this.laps],
      rank: rankForScore(this.track.def, this.bankedScore),
      position: this.finishPosition,
      racers: this.rivals.length + remoteList.length + 1,
      standings: final.map(({ name, color, isPlayer }) => ({ name, color, isPlayer })),
    };
    this.audio.beep(1046, 0.42, "square", 0.15);
  }

  private bankChain(lost: boolean): void {
    const pts = Math.round(this.chain.score);
    if (!lost && pts > 0) {
      this.bankedScore += pts;
      this.bestChain = Math.max(this.bestChain, pts);
      if (pts >= 60) this.pushToast(`+${pts.toLocaleString("pt-BR")} DRIFT`, this.track.def.theme.accent);
    }
    this.chain = { active: false, time: 0, score: 0, mult: 1 };
  }

  private updateZones(idx: number, lateral: number, dt: number): void {
    const half = this.track.def.width / 2;
    const N = this.track.samples.length;
    let hit: { index: number; kind: "outer" | "inner" } | null = null;
    if (this.car.drifting) {
      for (let k = 0; k < this.track.zones.length; k++) {
        const z = this.track.zones[k];
        const inRange = (idx - z.i0 + N) % N <= (z.i1 - z.i0 + N) % N;
        if (!inRange) continue;
        const edge = lateral * z.side;
        const band = z.kind === "outer" ? 58 : 50;
        if (edge > half - band) {
          hit = { index: k, kind: z.kind };
          break;
        }
      }
    }
    const zs = this.zoneState;
    if (hit && zs && zs.index === hit.index) {
      zs.time += dt;
    } else {
      if (zs && zs.time > 0.25 && this.chain.active) {
        const bonus = Math.round((zs.kind === "outer" ? 120 : 160) * Math.min(2.5, zs.time * 1.5) * this.stats.driftBonus);
        this.chain.score += bonus;
        this.chain.mult = Math.min(5, this.chain.mult + 0.5);
        this.chain.time += 1.1;
        this.pushToast(zs.kind === "outer" ? `ZONA EXTERNA +${bonus}` : `CLIP PERFEITO +${bonus}`, zs.kind === "outer" ? "#fbbf24" : "#22d3ee");
        this.audio.beep(zs.kind === "outer" ? 880 : 1175, 0.12, "triangle", 0.13);
      }
      this.zoneState = hit ? { index: hit.index, time: 0, kind: hit.kind } : null;
    }
  }

  private crash(power: number, x: number, y: number): void {
    this.shake = Math.min(1, 0.35 + power / 900);
    this.audio.crash(clamp(power / 620, 0.25, 1));
    this.spawnSpark(x, y, 16);
    if (this.chain.active) {
      if (this.chain.score > 120) this.pushToast("DRIFT PERDIDO!", "#ff5d73");
      this.bankChain(true);
    }
  }

  private pushToast(text: string, color: string): void {
    this.toast = { id: ++this.toastId, text, color };
  }

  /* --------------------------------- rivals -------------------------------- */

  private updateRivals(dt: number): void {
    const L = this.track.length;
    const half = this.track.def.width / 2;
    const racing = this.phase !== "countdown";
    for (const r of this.rivals) {
      const p = pointAt(this.track, r.dist);
      if (racing && dt > 0) {
        const gap = r.dist - this.playerProgress;
        const rubber = clamp(1 - (gap / 5000) * 0.12, 0.9, 1.08);
        // Olhada à frente: freia antes da curva em vez de esperar chegar nela.
        const look = pointAt(this.track, r.dist + 150 + r.speed * 0.45);
        const nowTarget = this.track.aiSpeed[p.index] * r.skill;
        const aheadTarget = this.track.aiSpeed[look.index] * r.skill * 1.12;
        const target = Math.min(nowTarget, aheadTarget) * rubber;
        const a = r.speed < target ? 70 * r.skill : -175;
        r.speed = Math.max(0, r.speed + a * dt);
        if (a < 0 && r.speed < target) r.speed = target;
        r.braking = r.speed - target > 10;
        r.dist += r.speed * dt;
        if (r.finishedAt == null && r.dist >= TOTAL_LAPS * L) r.finishedAt = this.raceClock;

        // Vagar de faixa com RNG próprio (determinístico entre clientes no online).
        r.laneTimer -= dt;
        if (r.laneTimer <= 0) {
          r.laneTimer = 3 + r.rnd() * 4;
          r.laneTarget = (r.rnd() * 2 - 1) * (half - 30);
        }
        // Hug the inside of corners a little.
        const inside = clamp(p.k * 9000, -1, 1) * (half - 35);
        const want = r.laneTarget * 0.6 + inside * 0.4;
        r.lane = damp(r.lane, want, 0.9, dt);
        r.yawVis = damp(r.yawVis, clamp(p.k * r.speed * 0.42, -0.42, 0.42), 3, dt);
      }
      r.x = p.x + p.nx * r.lane;
      r.y = p.y + p.ny * r.lane;
      r.angle = Math.atan2(p.ty, p.tx) + r.yawVis;
    }

    // Rival vs rival: avoid stacking (and look for a gap to pass).
    for (let i = 0; i < this.rivals.length; i++) {
      for (let j = 0; j < this.rivals.length; j++) {
        if (i === j) continue;
        const a = this.rivals[i], b = this.rivals[j];
        const d = b.dist - a.dist;
        if (d > 0 && d < 55 && Math.abs(a.lane - b.lane) < 34) {
          a.speed = Math.min(a.speed, b.speed * 0.985);
          a.laneTarget = b.lane > 0 ? b.lane - 50 : b.lane + 50;
          a.braking = true;
        }
      }
    }
  }

  private collideRivals(dt: number): void {
    const c = this.car;
    for (const r of this.rivals) {
      const dx = c.x - r.x, dy = c.y - r.y;
      const d = Math.hypot(dx, dy);
      if (d < CAR_RADIUS * 2 && d > 0.001) {
        const nx = dx / d, ny = dy / d;
        const overlap = CAR_RADIUS * 2 - d;
        c.x += nx * overlap * 0.75;
        c.y += ny * overlap * 0.75;
        const p = pointAt(this.track, r.dist);
        r.lane -= (nx * p.nx + ny * p.ny) * overlap * 0.25;
        const rvx = p.tx * r.speed, rvy = p.ty * r.speed;
        const vn = (c.vx - rvx) * nx + (c.vy - rvy) * ny;
        if (vn < 0) {
          c.vx -= nx * vn * 1.25;
          c.vy -= ny * vn * 1.25;
          r.speed = Math.max(0, r.speed + vn * 0.25 * Math.sign(p.tx * nx + p.ty * ny || 1));
          if (-vn > 140 && c.crashCd <= 0) {
            c.crashCd = 0.4;
            this.crash(-vn * 0.8, (c.x + r.x) / 2, (c.y + r.y) / 2);
          }
        }
      }
      // Rivals avoid a slower player directly ahead.
      const ahead = this.playerProgress - r.dist;
      const n = nearestOnTrack(this.track, c.x, c.y, c.nearIdx);
      if (ahead > 0 && ahead < 70 && Math.abs(n.lateral - r.lane) < 36) {
        r.speed = Math.min(r.speed, Math.max(c.speed * 0.95, 120));
        r.laneTarget = n.lateral > 0 ? n.lateral - 55 : n.lateral + 55;
      }
    }
    void dt;
  }

  /* ----------------------------------- fx ---------------------------------- */

  private spawnPuff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, alpha: number, max: number): void {
    const p = this.puffs[this.puffCursor];
    this.puffCursor = (this.puffCursor + 1) % this.puffs.length;
    p.active = true;
    p.life = 0;
    p.max = max;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.grow = size * 1.6;
    p.alpha = alpha;
    p.mat.map = p.mat.map ?? null;
    p.sprite.material = p.mat;
    p.sprite.position.set(x, y, z);
    p.sprite.scale.setScalar(size);
    p.sprite.visible = true;
  }

  /** Faísca quente saindo do escapamento (jogada pra trás, com gravidade). */
  private spawnExhaustFlame(x: number, y: number): void {
    const p = this.puffs[this.puffCursor];
    this.puffCursor = (this.puffCursor + 1) % this.puffs.length;
    const back = 6 + Math.random() * 10;
    const hx = Math.cos(this.car.angle), hy = Math.sin(this.car.angle);
    p.active = true;
    p.life = 0;
    p.max = 0.18 + Math.random() * 0.14;
    p.vx = -hx * back + (Math.random() - 0.5) * 3;
    p.vz = -hy * back + (Math.random() - 0.5) * 3;
    p.vy = 1 + Math.random() * 2;
    p.grow = 0.4;
    p.alpha = 1;
    p.sprite.material = this.sparkMat;
    p.sprite.position.set(x * S, 0.42 + this.carH, y * S);
    p.sprite.scale.setScalar(0.3 + Math.random() * 0.2);
    p.sprite.visible = true;
  }

  private spawnSpark(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.puffs[this.puffCursor];
      this.puffCursor = (this.puffCursor + 1) % this.puffs.length;
      const a = Math.random() * Math.PI * 2;
      const s = 4 + Math.random() * 8;
      p.active = true;
      p.life = 0;
      p.max = 0.3 + Math.random() * 0.3;
      p.vx = Math.cos(a) * s;
      p.vz = Math.sin(a) * s;
      p.vy = 2 + Math.random() * 4;
      p.grow = -0.2;
      p.alpha = 1;
      p.sprite.material = this.sparkMat;
      p.sprite.position.set(x * S, 0.5 + this.carH, y * S);
      p.sprite.scale.setScalar(0.18);
      p.sprite.visible = true;
    }
  }

  private addSkid(i: number, x: number, z: number, alpha: boolean): void {
    const last = this.lastWheel[i];
    this.lastWheel[i] = { x, z };
    if (!last || !alpha) return;
    const dx = x - last.x, dz = z - last.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05 || len > 3) return;
    const w = 0.13;
    const px = (-dz / len) * w, pz = (dx / len) * w;
    const y = 0.035 + this.carH;
    const slot = this.skidCount % this.skidMax;
    const o = slot * 18;
    const v = [
      last.x + px, y, last.z + pz, last.x - px, y, last.z - pz, x + px, y, z + pz,
      last.x - px, y, last.z - pz, x - px, y, z - pz, x + px, y, z + pz,
    ];
    this.skidPos.set(v, o);
    this.skidCount++;
    const attr = this.skidGeo.getAttribute("position") as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.skidGeo.setDrawRange(0, Math.min(this.skidCount, this.skidMax) * 6);
  }

  private updateFx(dt: number): void {
    const c = this.car;
    const hx = Math.cos(c.angle), hy = Math.sin(c.angle);
    const th = this.model.trackHalf * 10;
    const wheels = [1, -1].map((side) => ({
      x: (c.x - hx * 13 - hy * side * th) * S,
      z: (c.y - hy * 13 + hx * side * th) * S,
    }));
    const dirt = this.track.def.surface === "dirt" || c.offRoad;
    const marking = (c.drifting && c.speed > 90) || c.wheelspin || (this.input.handbrake && c.speed > 70 && this.phase !== "countdown");
    wheels.forEach((w, i) => this.addSkid(i, w.x, w.z, marking));

    const dusty = dirt && c.speed > 140;
    const spin = c.wheelspin && this.phase !== "countdown" ? 0.8 : 0;
    if (c.driftVis > 0.25 || dusty || spin) {
      this.smokeAcc += dt * Math.max(c.driftVis, dusty ? 0.7 : 0, spin);
      while (this.smokeAcc > 0.03) {
        this.smokeAcc -= 0.03;
        for (const w of wheels) {
          this.spawnPuff(
            w.x + (Math.random() - 0.5) * 0.3, 0.35 + this.carH, w.z + (Math.random() - 0.5) * 0.3,
            c.vx * S * 0.22 - hx * 1.25 + (Math.random() - 0.5) * 0.45, 0.45 + Math.random() * 0.7, c.vy * S * 0.22 - hy * 1.25 + (Math.random() - 0.5) * 0.45,
            0.9 + Math.random() * 0.6, dirt ? 0.55 : 0.42, 0.9 + Math.random() * 0.8,
          );
        }
      }
    }
    // Rival tyre smoke when they swing through corners.
    for (const r of this.rivals) {
      if (Math.abs(r.yawVis) > 0.22 && Math.random() < dt * 16) {
        const rh = Math.cos(r.angle), rs = Math.sin(r.angle);
        this.spawnPuff((r.x - rh * 13) * S, 0.35 + pointAt(this.track, r.dist).h, (r.y - rs * 13) * S, 0, 0.8, 0, 1.0, 0.3, 1.0);
      }
    }

    // Chama de escapamento (troca/corte): faíscas laranja saindo do tubo traseiro.
    if (this.flameT > 0) {
      this.flameT -= dt;
      const hx2 = Math.cos(c.angle), hy2 = Math.sin(c.angle);
      const ex = c.x - hx2 * 19 + hy2 * 4.5; // tubo traseiro, lado direito
      const ey = c.y - hy2 * 19 - hx2 * 4.5;
      if (Math.random() < dt * 90) {
        this.spawnExhaustFlame(ex, ey);
        if (Math.random() < 0.4) this.spawnExhaustFlame(ex, ey);
      }
    }

    for (const p of this.puffs) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.max) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.life / p.max;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      if (p.sprite.material === this.sparkMat) {
        p.vy -= 18 * dt;
        if (p.sprite.position.y < 0.05) p.vy = Math.abs(p.vy) * 0.3;
      } else {
        p.vx *= Math.exp(-1.5 * dt);
        p.vz *= Math.exp(-1.5 * dt);
        const s = p.sprite.scale.x + p.grow * dt;
        p.sprite.scale.setScalar(s);
        p.mat.opacity = p.alpha * (1 - t) * Math.min(1, p.life * 8);
      }
    }
    this.shake = Math.max(0, this.shake - dt * 2);

    const gearInfo = this.gearInfo();
    this.audio.updateEngine(Math.min(1, gearInfo.rpm), this.input.throttle && this.phase === "racing", Math.max(c.driftVis * (c.slipDeg / 40), c.wheelspin ? 0.5 : 0));
  }

  private gearInfo(): { gear: string; rpm: number } {
    const c = this.car;
    if (c.fwd < -14) return { gear: "R", rpm: 0.3 + Math.min(0.5, -c.fwd / 400) };
    if (Math.abs(c.fwd) < 6 && !this.input.throttle && this.settings.gearbox === "auto") return { gear: "N", rpm: this.rpm };
    return { gear: String(this.gear), rpm: Math.min(1, this.rpm) };
  }

  /* -------------------------------- visuals ------------------------------- */

  private updateVisuals(dt: number): void {
    const c = this.car;
    const m = this.model;
    {
      const p = this.track.samples[c.nearIdx];
      const q = this.track.samples[(c.nearIdx + 1) % this.track.samples.length];
      const along = clamp(((c.x - p.x) * p.tx + (c.y - p.y) * p.ty) / 12, -1, 1);
      const h = along >= 0 ? p.h + (q.h - p.h) * along : p.h + (p.h - this.track.samples[(c.nearIdx - 1 + this.track.samples.length) % this.track.samples.length].h) * along;
      this.carH = dt > 0 ? damp(this.carH, h, 25, dt) : h;
      const pitch = Math.atan(p.grade * Math.cos(c.angle - Math.atan2(p.ty, p.tx)));
      this.carPitch = dt > 0 ? damp(this.carPitch, pitch, 10, dt) : pitch;
    }
    m.root.rotation.order = "YXZ";
    m.root.position.set(c.x * S, this.carH, c.y * S);
    m.root.rotation.y = -c.angle;
    m.root.rotation.z = this.carPitch;

    if (dt > 0) {
      const ax = (c.vx - c.lastVx) / dt, ay = (c.vy - c.lastVy) / dt;
      c.lastVx = c.vx;
      c.lastVy = c.vy;
      const hx = Math.cos(c.angle), hy = Math.sin(c.angle);
      const aFwd = ax * hx + ay * hy;
      const aRight = ax * -hy + ay * hx;
      this.roll = damp(this.roll, clamp(-aRight * 0.00009, -0.09, 0.09), 6, dt);
      this.pitch = damp(this.pitch, clamp(aFwd * 0.00005, -0.05, 0.05), 6, dt);
    }
    m.body.rotation.x = this.roll;
    m.body.rotation.z = this.pitch;
    for (const w of m.wheels) {
      w.spin.rotation.z -= (c.fwd * S * dt) / m.wheelRadius;
      if (w.front) w.pivot.rotation.y = -c.steer;
    }
    m.setBraking(this.input.brake || this.input.handbrake);
    if (this.hazard) {
      this.hazardT += dt;
      const lit = this.hazardT % 0.8 < 0.42;
      if (lit !== this.hazardLit) {
        this.hazardLit = lit;
        this.audio.beep(lit ? 1900 : 1500, 0.018, "square", 0.05);
      }
    } else this.hazardLit = false;
    m.setHazard(this.hazardLit);
    m.setSteering(c.steer * 7.2);
    if (this.camMode === "cockpit") {
      this.gaugeAcc += dt;
      if (this.gaugeAcc > 0.05 || dt === 0) {
        this.gaugeAcc = 0;
        const gi = this.gearInfo();
        m.updateGauges(Math.round(c.speed * 0.36), gi.rpm, gi.gear, this.limiter);
      }
    }
    if (this.rainLines && this.rainPos && dt > 0) {
      const cp = this.camera.position;
      const P = this.rainPos;
      const vx = -c.vx * S * 0.04, vz = -c.vy * S * 0.04;
      for (let i = 0; i < P.length; i += 6) {
        let y = P[i + 1] - 26 * dt;
        let x = P[i], z = P[i + 2];
        if (y < cp.y - 6 || Math.abs(x - cp.x) > 30 || Math.abs(z - cp.z) > 30) {
          x = cp.x + (Math.random() - 0.5) * 60;
          z = cp.z + (Math.random() - 0.5) * 60;
          y = cp.y + 6 + Math.random() * 18;
        }
        P[i] = x; P[i + 1] = y; P[i + 2] = z;
        P[i + 3] = x + vx; P[i + 4] = y - 0.65; P[i + 5] = z + vz;
      }
      (this.rainLines.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      // Tyre spray on wet asphalt.
      if (c.speed > 110 && Math.random() < dt * 30) {
        const hx = Math.cos(c.angle), hy = Math.sin(c.angle);
        this.spawnPuff((c.x - hx * 15) * S, 0.3 + this.carH, (c.y - hy * 15) * S, 0, 0.5, 0, 0.8, 0.22, 0.6);
      }
    }

    for (const r of this.rivals) {
      const rp = pointAt(this.track, r.dist);
      r.model.root.position.set(r.x * S, rp.h, r.y * S);
      r.model.root.rotation.y = -r.angle;
      r.model.root.rotation.z = Math.atan(rp.grade);
      for (const w of r.model.wheels) {
        w.spin.rotation.z -= (r.speed * S * dt) / r.model.wheelRadius;
        if (w.front) w.pivot.rotation.y = r.yawVis * 0.6;
      }
      r.model.setBraking(r.braking);
    }

    const sun = this.world.sun;
    const d = this.track.def.theme.sunDir;
    sun.target.position.set(c.x * S, this.carH, c.y * S);
    sun.position.set(c.x * S + d[0] * 60, this.carH + d[1] * 60, c.y * S + d[2] * 60);

    // Poeira/vagalumes: derivam devagar e dão a volta em volta da câmera.
    if (this.ambient && this.ambientPos && this.ambientVel && dt > 0) {
      const P = this.ambientPos;
      const V = this.ambientVel;
      const cam = this.camera.position;
      const t = this.sessionTime;
      for (let i = 0; i < P.length; i += 3) {
        P[i] += (V[i] + Math.sin(t * 0.6 + i) * 0.3) * dt;
        P[i + 1] += (V[i + 1] + Math.cos(t * 0.4 + i) * 0.15) * dt;
        P[i + 2] += (V[i + 2] + Math.cos(t * 0.5 + i) * 0.3) * dt;
        if (P[i + 1] < 0.3) P[i + 1] = 14;
        if (P[i + 1] > 15) P[i + 1] = 0.4;
        // Wrap em volta da câmera (mantém tudo perto, sem crescer o buffer).
        if (P[i] - cam.x > 35) P[i] -= 70;
        else if (P[i] - cam.x < -35) P[i] += 70;
        if (P[i + 2] - cam.z > 35) P[i + 2] -= 70;
        else if (P[i + 2] - cam.z < -35) P[i + 2] += 70;
      }
      (this.ambient.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private updateCamera(dt: number): void {
    const c = this.car;
    if (this.camMode === "cockpit") {
      this.model.root.updateMatrixWorld(true);
      const eye = this.model.eye.getWorldPosition(new THREE.Vector3());
      const tgt = this.model.eyeTarget.getWorldPosition(new THREE.Vector3());
      // The driver's head mostly follows the chassis; a small, damped look-ahead
      // toward the travel vector gives drift awareness without turning the view sideways.
      const velA = Math.atan2(c.vy, c.vx);
      const slipBlend = c.speed > 35 ? clamp(c.driftVis * clamp((Math.abs(c.slipDeg) - 3) / 22, 0, 1), 0, 0.32) : 0;
      const lookYaw = c.angle + wrapPi(velA - c.angle) * slipBlend;
      this.camYaw += wrapPi(lookYaw - this.camYaw) * (1 - Math.exp(-(slipBlend > 0.04 ? 4.2 : 3.2) * dt));
      const lookDist = Math.max(3.5, tgt.distanceTo(eye));
      tgt.set(eye.x + Math.cos(this.camYaw) * lookDist, tgt.y, eye.z + Math.sin(this.camYaw) * lookDist);
      // Gentle inertial head movement from lateral load, with no random camera jitter.
      const lateralLoad = clamp((c.yaw * c.speed) / 700, -1, 1);
      const sideX = -Math.sin(c.angle), sideZ = Math.cos(c.angle);
      const targetEye = eye.clone().add(new THREE.Vector3(sideX * -lateralLoad * 0.025, 0, sideZ * -lateralLoad * 0.025));
      if (!this.cockpitCamReady) {
        this.cockpitCamPos.copy(targetEye);
        this.cockpitCamReady = true;
      } else {
        this.cockpitCamPos.lerp(targetEye, 1 - Math.exp(-12 * dt));
      }
      this.camera.position.copy(this.cockpitCamPos);
      this.camera.lookAt(tgt);
      this.camera.rotateZ(-lateralLoad * 0.012);
      const fov = 63 + clamp(c.speed / 800, 0, 1) * 3;
      if (Math.abs(this.camera.fov - fov) > 0.05 || this.camera.near !== 0.05) {
        this.camera.fov = fov;
        this.camera.near = 0.05;
        this.camera.updateProjectionMatrix();
      }
      return;
    }
    if (this.camera.near !== 0.2) {
      this.camera.near = 0.2;
      this.camera.updateProjectionMatrix();
    }
    // Cinematografia na contagem: órbita baixa ao redor do carro que “encaixa”
    // exatamente na perseguicao quando o sinal verde acende.
    if (this.phase === "countdown") {
      const t = clamp(this.countdownT / 3, 0, 1);
      const ease = 1 - (1 - t) * (1 - t);
      const a = this.car.angle - Math.PI * 0.85 + ease * Math.PI * 0.85;
      const dist = 10.5 - ease * 2.9;
      const height = 1.6 + ease * 1.15;
      const cx = c.x * S, cz = c.y * S;
      this.camYaw = a;
      this.camPos.set(cx - Math.cos(a) * dist, height + this.carH, cz - Math.sin(a) * dist);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(cx, 1.0 + this.carH, cz);
      const fov = 55 + ease * 5;
      if (Math.abs(this.camera.fov - fov) > 0.05) {
        this.camera.fov = fov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }
    const velA = Math.atan2(c.vy, c.vx);
    const driftCam = c.driftVis * clamp((Math.abs(c.slipDeg) - 3) / 18, 0, 1);
    const blend = Math.max(clamp((c.speed - 40) / 80, 0, 1) * 0.62, driftCam) * (c.fwd > 0 ? 1 : 0);
    const want = c.angle + wrapPi(velA - c.angle) * blend;
    this.camYaw += wrapPi(want - this.camYaw) * (1 - Math.exp(-(driftCam > 0.08 ? 8 : 4.5) * dt));
    const sn = clamp(c.speed / 650, 0, 1);
    const dist = 7.6 + sn * 1.8;
    const height = 2.75 + sn * 0.3;
    const cx = c.x * S, cz = c.y * S;
    const fx = Math.cos(this.camYaw), fz = Math.sin(this.camYaw);
    this.camH = dt >= 1 ? this.carH : damp(this.camH, this.carH, 6, dt);
    const target = new THREE.Vector3(cx - fx * dist, height + this.camH, cz - fz * dist);
    if (this.camPos.lengthSq() === 0) this.camPos.copy(target);
    this.camPos.lerp(target, 1 - Math.exp(-(driftCam > 0.05 ? 7 : 10) * dt));
    const sh = this.shake * this.shake * 0.35;
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * sh,
      this.camPos.y + (Math.random() - 0.5) * sh,
      this.camPos.z + (Math.random() - 0.5) * sh,
    );
    this.camera.lookAt(cx + Math.cos(this.camYaw) * (5 + driftCam * 3), 1.1 + this.carH, cz + Math.sin(this.camYaw) * (5 + driftCam * 3));
    if (driftCam > 0.05) this.camera.rotateZ(-Math.sign(c.beta) * driftCam * 0.035);
    const fov = 60 + sn * 14;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = damp(this.camera.fov, fov, 3, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  /* ---------------------------------- hud ---------------------------------- */

  private standings(): Standing[] {
    const remotes = [...this.remotes.values()].filter((r) => r.firstState);
    const list = [
      ...this.rivals.map((r) => ({ name: r.name, color: r.color, isPlayer: false, d: r.dist })),
      ...remotes.map((r) => ({ name: r.name, color: r.color, isPlayer: false, d: r.progress })),
      { name: "VOCÊ", color: "#22d3ee", isPlayer: true, d: this.playerProgress },
    ].sort((a, b) => b.d - a.d);
    const leader = list[0].d;
    const ref = Math.max(300, this.car.speed);
    return list.map((e, i) => ({ name: e.name, color: e.color, isPlayer: e.isPlayer, gap: i === 0 ? null : (leader - e.d) / ref }));
  }

  private emitHud(): void {
    const c = this.car;
    const standings = this.phase === "finished" && this.pendingResults
      ? this.pendingResults.standings.map((s) => ({ ...s, gap: null }))
      : this.standings();
    const position = this.phase === "finished" ? this.finishPosition : standings.findIndex((s) => s.isPlayer) + 1;
    const gi = this.gearInfo();
    const countdown = this.phase === "countdown" ? Math.max(1, 3 - Math.floor(this.countdownT)) : this.phase === "racing" && this.raceClock < 0.8 ? 0 : -1;
    this.cb.onHud({
      phase: this.phase,
      countdown,
      speedKmh: Math.round(c.speed * 0.36),
      rpm: gi.rpm,
      gear: gi.gear,
      score: this.bankedScore + (this.chain.active ? Math.floor(this.chain.score) : 0),
      chainScore: this.chain.active ? Math.floor(this.chain.score) : 0,
      chainMult: this.chain.mult,
      chainCharge: this.chain.active ? (this.chain.time % 2.2) / 2.2 : 0,
      drifting: c.drifting,
      driftAngle: Math.round(c.slipDeg),
      lap: this.mode === "free" ? this.lap : Math.min(this.lap, TOTAL_LAPS),
      totalLaps: this.mode === "free" ? 0 : TOTAL_LAPS,
      lapTime: this.phase === "countdown" ? 0 : Math.max(0, this.raceClock - this.lapStart),
      bestLap: this.bestLap,
      position,
      racers: this.rivals.length + this.remotes.size + 1,
      standings,
      wrongWay: this.wrongWay,
      offRoad: c.offRoad && this.track.def.surface === "asphalt" && this.phase === "racing",
      toast: this.toast,
      mode: this.mode,
      bestChain: this.bestChain,
      sessionTime: this.sessionTime,
      zone: this.zoneState?.kind ?? null,
      lights: this.lights,
      hazard: this.hazard,
      camera: this.camMode,
      manual: this.settings.gearbox === "manual",
      shifting: this.shiftT > 0,
    });
  }

  private drawMinimap(): void {
    const cv = this.minimap;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = cv.clientWidth || 150;
    if (cv.width !== Math.round(size * dpr)) {
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
    }
    const g = cv.getContext("2d");
    if (!g) return;
    const R = size / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    g.save();
    g.beginPath();
    g.arc(R, R, R - 1, 0, Math.PI * 2);
    g.fillStyle = "rgba(6,10,24,0.72)";
    g.fill();
    g.clip();
    g.translate(R, R);
    g.rotate(-this.car.angle - Math.PI / 2);
    const sc = (R / 1300);
    g.scale(sc, sc);
    g.translate(-this.car.x, -this.car.y);
    g.lineJoin = "round";
    g.strokeStyle = "rgba(255,255,255,0.18)";
    g.lineWidth = this.track.def.width * 1.6;
    g.stroke(this.miniPath);
    g.strokeStyle = "#7dd3fc";
    g.lineWidth = this.track.def.width * 0.55;
    g.stroke(this.miniPath);
    const s0 = this.track.samples[0];
    g.fillStyle = "#ffffff";
    g.fillRect(s0.x - 60, s0.y - 60, 120, 120);
    for (const r of this.rivals) {
      g.fillStyle = "#ff4d5e";
      g.beginPath();
      g.arc(r.x, r.y, 90, 0, Math.PI * 2);
      g.fill();
    }
    for (const r of this.remotes.values()) {
      if (!r.firstState) continue;
      g.fillStyle = r.color;
      g.strokeStyle = "#000";
      g.lineWidth = 24;
      g.beginPath();
      g.arc(r.x, r.y, 80, 0, Math.PI * 2);
      g.stroke();
      g.fill();
    }
    g.restore();
    // Player arrow (always pointing up).
    g.save();
    g.translate(R, R);
    g.fillStyle = "#fbbf24";
    g.strokeStyle = "#000";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, -9);
    g.lineTo(6.5, 7);
    g.lineTo(0, 3.5);
    g.lineTo(-6.5, 7);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    g.beginPath();
    g.arc(R, R, R - 1.5, 0, Math.PI * 2);
    g.strokeStyle = "rgba(125,211,252,0.55)";
    g.lineWidth = 2;
    g.stroke();
  }
}
