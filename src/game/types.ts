export type Phase = "countdown" | "racing" | "finished";

export type Rank = "D" | "C" | "B" | "A" | "S";

export interface InputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

export type Environment = "city" | "mountain" | "canyon";
export type Surface = "asphalt" | "dirt";

export interface TrackTheme {
  env: Environment;
  skyTop: string;
  skyBottom: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  ground: string;
  shoulder: string;
  roadTint: string;
  lineColor: string;
  centerColor: string;
  curbA: string;
  curbB: string;
  lamp: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunDir: [number, number, number];
  exposure: number;
  night: boolean;
  accent: string;
}

export interface TrackDef {
  id: string;
  name: string;
  place: string;
  tagline: string;
  surface: Surface;
  /** Road width in px (1px = 0.1 m). */
  width: number;
  /** Runoff/shoulder width between road edge and barrier (px). */
  runoff: number;
  /** Multiplier applied to control points. */
  scale: number;
  points: Array<[number, number]>;
  scores: Record<Rank, number>;
  /** Rival skill multiplier. */
  difficulty: number;
  barrier: "concrete" | "rail" | "fence";
  /** Elevation amplitude in meters (0 = flat). */
  elevation?: number;
  /** Show in menu as the official race venue. */
  featured?: boolean;
  theme: TrackTheme;
}

/* --------------------------------- car build -------------------------------- */

export type PartCategory =
  | "engine"
  | "gearbox"
  | "diff"
  | "weight"
  | "tires"
  | "suspension"
  | "angle"
  | "brakes"
  | "exhaust"
  | "spoiler"
  | "hood"
  | "bodykit"
  | "rims"
  | "neon";

export type GameMode = "race" | "free" | "online";

export type PaintFinish = "gloss" | "matte" | "metallic" | "pearl" | "chrome";

export interface CarBuild {
  engine: string;
  gearbox: string;
  diff: string;
  weight: string;
  angle: string;
  brakes: string;
  tires: string;
  suspension: string;
  spoiler: string;
  /** Optional on old saves; resolves to the factory hood. */
  hood?: string;
  bodykit: string;
  rims: string;
  neon: string;
  color: string;
  /** Pintura: acabamento (opcional para saves antigos). */
  finish?: PaintFinish;
  /** Escapamento (opcional para saves antigos — cai no original). */
  exhaust?: string;
}

/** Physics parameters (px units, 1px = 0.1 m; forces are per-unit-mass accelerations). */
export interface CarStats {
  /** Engine power (accel = power / speed, capped by torque). */
  power: number;
  /** Max drive acceleration (torque / traction cap). */
  torque: number;
  /** Aerodynamic drag coefficient. */
  drag: number;
  brake: number;
  /** Front / rear tire friction coefficients. */
  gripF: number;
  gripR: number;
  /** Max front wheel angle (rad). */
  steerLock: number;
  /** Mass factor (1 = stock 1200 kg). */
  weight: number;
  /** Rear grip multiplier while the handbrake is pulled. */
  handbrake: number;
  /** Fraction of drive kept while the rear is sliding (open diff < LSD < welded). */
  diffSlide: number;
  /** Longitudinal weight-transfer factor. */
  transfer: number;
  /** Rear downforce fraction at ~200 km/h. */
  downforce: number;
  dirtGrip: number;
  dirtDrag: number;
  driftBonus: number;
}

/* ----------------------------------- hud ----------------------------------- */

export interface Standing {
  name: string;
  color: string;
  isPlayer: boolean;
  gap: number | null;
}

/** Estado compacto publicado na rede (metros/px do jogo). */
export interface NetCarState {
  id: string;
  x: number;
  y: number;
  a: number;
  v: number;
  p: number;
  l: number;
  d: 0 | 1;
  b: 0 | 1;
}

/** Informação de um jogador remoto na sala. */
export interface PeerInfo {
  id: string;
  name: string;
  color: string;
  build: CarBuild;
}

export interface Toast {
  id: number;
  text: string;
  color: string;
}

export interface HudState {
  phase: Phase;
  countdown: number;
  speedKmh: number;
  rpm: number;
  gear: string;
  score: number;
  chainScore: number;
  chainMult: number;
  chainCharge: number;
  drifting: boolean;
  driftAngle: number;
  lap: number;
  totalLaps: number;
  lapTime: number;
  bestLap: number | null;
  position: number;
  racers: number;
  standings: Standing[];
  mode: GameMode;
  bestChain: number;
  sessionTime: number;
  zone: "outer" | "inner" | null;
  lights: boolean;
  hazard: boolean;
  camera: "chase" | "cockpit";
  manual: boolean;
  shifting: boolean;
  wrongWay: boolean;
  offRoad: boolean;
  toast: Toast | null;
}

export interface LapRecord {
  lap: number;
  time: number;
}

export interface RaceResults {
  mode: GameMode;
  trackId: string;
  score: number;
  bestChain: number;
  bestLap: number | null;
  totalTime: number;
  laps: LapRecord[];
  rank: Rank;
  position: number;
  racers: number;
  standings: Array<{ name: string; color: string; isPlayer: boolean }>;
}

export interface BestRecord {
  score: number;
  bestLap: number | null;
  rank: Rank;
  bestPosition?: number;
}

export interface SaveData {
  credits: number;
  owned: string[];
  build: CarBuild;
  bests: Record<string, BestRecord>;
}

export interface Settings {
  time: "auto" | "day" | "night";
  weather: "clear" | "rain";
  fog: "off" | "light" | "dense";
  camera: "chase" | "cockpit";
  gearbox: "auto" | "manual";
  steering: "soft" | "normal" | "fast";
  countersteer: "assist" | "off";
  tractionControl: "off" | "sport" | "street";
  quality: "low" | "high";
}

export const TOTAL_LAPS = 3;
