import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { visualOf } from "./parts";
import { plateTexture, radialTexture } from "./textures";
import type { CarBuild } from "./types";

export interface WheelRig {
  pivot: THREE.Group;
  spin: THREE.Group;
  front: boolean;
  side: 1 | -1;
}

export interface CarModel {
  root: THREE.Group;
  body: THREE.Group;
  wheels: WheelRig[];
  wheelRadius: number;
  trackHalf: number;
  setBraking(on: boolean): void;
  setHeadlights(on: boolean): void;
  setHazard(lit: boolean): void;
  /** Steering-wheel rotation (rad) — hands & arms follow. */
  setSteering(angle: number): void;
  setCockpitView(on: boolean): void;
  updateGauges(kmh: number, rpm: number, gear: string, limiter: boolean): void;
  /** Driver eye point and look target (for the first-person camera). */
  eye: THREE.Object3D;
  eyeTarget: THREE.Object3D;
  neon: THREE.Mesh | null;
  dispose(): void;
}

let glowTex: THREE.Texture | null = null;
function glow(): THREE.Texture {
  if (!glowTex) glowTex = radialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)", 128);
  return glowTex;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const rbox = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2));
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}

/* -------------------------------- body shape -------------------------------- */

function sideProfile(): Array<[number, number]> {
  // Nissan GT-R R35-inspired fastback coupe: low nose, long hood, swept roof and broad haunches.
  const s = new THREE.Shape();
  s.moveTo(2.2, 0.3);
  s.lineTo(2.34, 0.4);
  s.quadraticCurveTo(2.35, 0.72, 2.18, 0.78);
  s.lineTo(1.0, 0.84);
  s.quadraticCurveTo(0.55, 0.91, 0.12, 0.88);
  s.lineTo(-1.45, 0.82);
  s.quadraticCurveTo(-2.12, 0.78, -2.25, 0.65);
  s.lineTo(-2.28, 0.4);
  s.lineTo(-2.16, 0.3);
  s.lineTo(-1.78, 0.3);
  s.absarc(-1.3, 0.34, 0.47, Math.PI, 0, true);
  s.lineTo(0.83, 0.3);
  s.absarc(1.3, 0.34, 0.47, Math.PI, 0, true);
  s.lineTo(2.2, 0.3);
  return s.getPoints(10).map((p) => [p.x, p.y] as [number, number]);
}

/** Sutherland–Hodgman clip of a polygon to the vertical strip x0 <= x <= x1. */
function clipStrip(poly: Array<[number, number]>, x0: number, x1: number): Array<[number, number]> {
  const clip = (pts: Array<[number, number]>, inside: (p: [number, number]) => boolean, xEdge: number) => {
    const out: Array<[number, number]> = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const ia = inside(a);
      const ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) {
        const t = (xEdge - a[0]) / (b[0] - a[0]);
        out.push([xEdge, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  };
  return clip(clip(poly, (p) => p[0] >= x0, x0), (p) => p[0] <= x1, x1);
}

/** Taper nose/tail, add tumblehome and hood crown so the body isn't a flat slab. */
function sculpt(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const taperX = 1 - 0.06 * ss(1.8, 2.32, x) - 0.04 * ss(1.9, 2.3, -x);
    const taperY = 1 - 0.07 * ss(0.62, 0.94, y) - 0.04 * ss(0.38, 0.28, y);
    z *= taperX * taperY;
    if (y > 0.6) y += 0.02 * (1 - Math.min(1, (z / 0.86) ** 2)) * ss(0.6, 0.86, y);
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

/** Split long edges so the sculpt deformation bends smoothly. */
function densify(poly: Array<[number, number]>, maxLen = 0.08): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxLen));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

function panel(poly: Array<[number, number]>, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(densify(poly).map(([x, y]) => new THREE.Vector2(x, y)));
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth, steps: 6, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 4, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  g = mergeVertices(g, 1e-4);
  sculpt(g);
  return g;
}

/** Thin oriented bar between two points (pillars, tubes). */
function bar(a: THREE.Vector3, b: THREE.Vector3, w: number, d: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(rbox(len, w, d, Math.min(w, d) / 2.2), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
  m.castShadow = true;
  return m;
}

/* ---------------------------------- wheels ---------------------------------- */

function buildWheel(radius: number, width: number, rimColor: string, style: string, knobby: boolean, side: 1 | -1) {
  const spin = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.9 });
  // Lathe profile → rounded sidewalls.
  const rIn = radius * (knobby ? 0.6 : 0.7);
  const hw = width / 2;
  const prof: THREE.Vector2[] = [];
  const steps = 8;
  prof.push(new THREE.Vector2(rIn, -hw));
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI;
    prof.push(new THREE.Vector2(radius - 0.05 + Math.cos(a) * 0.05, Math.sin(a) * hw));
  }
  prof.push(new THREE.Vector2(rIn, hw));
  const tireGeo = new THREE.LatheGeometry(prof, 28);
  tireGeo.rotateX(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.name = `GT-R_R35_Tire_${side > 0 ? "Right" : "Left"}`;
  tire.castShadow = true;
  spin.add(tire);
  if (knobby) {
    const knob = box(0.08, 0.06, width * 0.95);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const k = new THREE.Mesh(knob, tireMat);
      k.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      k.rotation.z = a;
      spin.add(k);
    }
  }

  const rimR = rIn * 0.98;
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.9, roughness: 0.22 });
  const face = side * (hw - 0.02);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.025, 8, 28), rimMat);
  lip.position.z = face;
  spin.add(lip);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, width * 0.9, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a2c31, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide }));
  barrel.rotation.x = Math.PI / 2;
  spin.add(barrel);

  const dish = style === "deep" ? 0.07 : 0.025;
  if (style === "disc") {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.94, rimR * 0.94, 0.02, 24), rimMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.z = face - side * 0.01;
    spin.add(disc);
    for (let i = 0; i < 8; i++) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.022, 10), new THREE.MeshStandardMaterial({ color: 0x0c0d10 }));
      const a = (i / 8) * Math.PI * 2;
      hole.rotation.x = Math.PI / 2;
      hole.position.set(Math.cos(a) * rimR * 0.62, Math.sin(a) * rimR * 0.62, face - side * 0.005);
      spin.add(hole);
    }
  } else {
    const spokes = style === "mesh" ? 10 : 5;
    const thick = style === "mesh" ? 0.022 : 0.055;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const sp = new THREE.Mesh(rbox(rimR * 0.95, thick, 0.03, 0.01), rimMat);
      sp.position.set(Math.cos(a) * rimR * 0.48, Math.sin(a) * rimR * 0.48, face - side * dish * 0.5);
      sp.rotation.z = a;
      spin.add(sp);
      if (style === "mesh") {
        const b2 = sp.clone();
        b2.rotation.z = a + Math.PI / spokes;
        b2.position.set(Math.cos(a + Math.PI / spokes) * rimR * 0.48, Math.sin(a + Math.PI / spokes) * rimR * 0.48, face - side * 0.012);
        spin.add(b2);
      }
    }
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.18, rimR * 0.2, 0.05, 14), rimMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = face;
  spin.add(hub);

  // Brake disc + caliper (non-rotating, returned separately).
  const brake = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.8, rimR * 0.8, 0.03, 24), new THREE.MeshStandardMaterial({ color: 0x7c8088, metalness: 0.85, roughness: 0.35 }));
  disc.rotation.x = Math.PI / 2;
  disc.position.z = side * (hw - 0.1);
  brake.add(disc);
  const caliper = new THREE.Mesh(rbox(0.16, 0.12, 0.08, 0.02), new THREE.MeshStandardMaterial({ color: 0xd11a22, roughness: 0.4, metalness: 0.3 }));
  caliper.position.set(-rimR * 0.55, rimR * 0.45, side * (hw - 0.08));
  caliper.rotation.z = 0.7;
  brake.add(caliper);
  return { spin, brake };
}

/* ----------------------------------- car ------------------------------------ */

export function createCarModel(build: CarBuild, opts: { plate?: string } = {}): CarModel {
  const root = new THREE.Group();
  root.name = "Nissan_GT-R_R35_DRIFT_KING_Assembly";
  root.userData.assetScale = "1 unit = 1 meter";
  const body = new THREE.Group();
  body.name = "BodyShell_MainStructure";
  root.add(body);

  const tires = visualOf(build.tires);
  const susp = visualOf(build.suspension);
  const spoiler = String(visualOf(build.spoiler).type ?? "none");
  const kit = String(visualOf(build.bodykit).type ?? "stock");
  const rims = visualOf(build.rims);
  const neonColor = String(visualOf(build.neon).color ?? "");
  const hoodType = String(visualOf(build.hood ?? "hood:stock").type ?? "stock");
  const exhaust = String(visualOf(build.exhaust ?? "exhaust:stock").type ?? "stock");

  const radius = Number(tires.radius ?? 0.33);
  const tireW = Number(tires.width ?? 0.24);
  const height = Number(susp.height ?? 0);
  const camber = Number(susp.camber ?? 0);
  const wide = kit === "wide";
  const trackHalf = wide ? 0.86 : tires.knobby ? 0.82 : 0.75;
  body.position.y = radius - 0.33 + height;

  /* materials */
  // Acabamento da pintura (build.finish): cada modo muda o material do corpo.
  const finish = build.finish ?? "gloss";
  const paint = new THREE.MeshPhysicalMaterial(
    finish === "matte"
      ? { color: build.color, metalness: 0.35, roughness: 0.75, clearcoat: 0.15, clearcoatRoughness: 0.6 }
      : finish === "metallic"
        ? { color: build.color, metalness: 0.95, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }
        : finish === "pearl"
          ? { color: build.color, metalness: 0.6, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 1, sheenColor: new THREE.Color(0xbfe9ff), sheenRoughness: 0.4 }
          : finish === "chrome"
            ? { color: build.color, metalness: 1, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 }
            : { color: build.color, metalness: 0.5, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06 },
  );
  const trim = new THREE.MeshStandardMaterial({ color: 0x121317, roughness: 0.6, metalness: 0.2 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x24272d, metalness: 0.58, roughness: 0.34 });
  const plastic = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.75 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdfe4ec, metalness: 1, roughness: 0.12 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x101a24, metalness: 0.2, roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.58,
    side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6,
  });
  const lens = new THREE.MeshPhysicalMaterial({ color: 0xe8f2ff, roughness: 0.05, transparent: true, opacity: 0.35, clearcoat: 1, depthWrite: false });
  const redLens = new THREE.MeshPhysicalMaterial({ color: 0xff3344, roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1, depthWrite: false });
  const interior = new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.82 });
  const seatMat = new THREE.MeshStandardMaterial({ color: kit === "wide" || kit === "street" ? 0x8c1018 : 0x23252c, roughness: 0.9 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 2.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x5a0006, emissive: 0xff1020, emissiveIntensity: 0.9 });
  const indMat = new THREE.MeshStandardMaterial({ color: 0x6b3a00, emissive: 0xff8a00, emissiveIntensity: 0 });

  /* body panels (separate pieces with real gaps) */
  const prof = sideProfile();
  const depth = 1.62;
  const pieces: Array<[number, number, THREE.Material, string]> = [
    [1.985, 2.5, paint, "FrontBumper_InstallPivot"],
    [0.985, 1.97, paint, "FrontFenderRight_InstallPivot"],
    [-0.86, 0.97, paint, "DoorAndCenterBodyPanel_InstallPivot"],
    [-1.985, -0.875, paint, "RearQuarterPanel_InstallPivot"],
    [-2.5, -2.0, paint, "RearBumper_InstallPivot"],
  ];
  for (const [x0, x1, mat, name] of pieces) {
    const poly = clipStrip(prof, x0, x1);
    if (poly.length >= 3) {
      const part = mesh(panel(poly, depth), mat);
      part.name = name;
      part.userData.installPivot = [0, 0, 0];
      body.add(part);
    }
  }
  const bonnet = mesh(rbox(1.15, 0.018, 1.25, 0.08), hoodType === "carbon" ? carbonMat : paint, 1.45, 0.85, 0);
  bonnet.name = `Hood_${hoodType}_InstallPivot`;
  bonnet.userData.installPivot = [1.45, 0.86, 0];
  body.add(bonnet);
  // Door skins follow the actual side-profile silhouette rather than floating boxes.
  const doorOutline = clipStrip(prof, -0.84, 0.96);
  for (const side of [-1, 1]) {
    const door = mesh(panel(doorOutline, 0.028), paint, 0, 0, side * 0.802);
    door.name = `SideDoor_${side > 0 ? "Right" : "Left"}_HingePivot`;
    door.userData.installPivot = [0.52, 0.64, side * 0.79];
    body.add(door);
  }
  const trunkLid = mesh(rbox(0.48, 0.014, 1.08, 0.035), paint, -1.78, 0.77, 0);
  trunkLid.name = "RearDeck_TrunkLid_HingePivot";
  trunkLid.userData.installPivot = [-1.48, 0.84, 0];
  body.add(trunkLid);
  for (const x of [-1.3, 1.3]) for (const side of [-1, 1]) {
    const flare = new THREE.Mesh(new THREE.TorusGeometry(0.47, wide ? 0.038 : 0.014, 8, 24, Math.PI), paint);
    flare.name = `${x > 0 ? "Front" : "Rear"}FenderFlare_${side > 0 ? "Right" : "Left"}`;
    flare.position.set(x, 0.34, side * (wide ? 0.84 : 0.814));
    flare.castShadow = true;
    body.add(flare);
  }
  // Low cabin floor and transmission tunnel; keep these below the dashboard line.
  const cabinFloor = mesh(box(4.2, 0.08, 1.45), trim, 0, 0.3, 0, false);
  cabinFloor.name = "CabinFloor_Main";
  body.add(cabinFloor);
  const transmissionTunnel = mesh(rbox(1.45, 0.2, 0.28, 0.08), interior, -0.1, 0.43, 0, false);
  transmissionTunnel.name = "CenterTransmissionTunnel";
  body.add(transmissionTunnel);
  // Wheel-well liners.
  for (const x of [1.3, -1.3]) {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 1.5, 20, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0x08090b, side: THREE.DoubleSide }));
    well.position.set(x, 0.34, 0);
    well.rotation.set(-Math.PI / 2, 0, 0);
    body.add(well);
  }
  // Hood seams + door seams/handles.
  for (const z of [0.62, -0.62]) body.add(mesh(box(0.95, 0.008, 0.012), trim, 1.47, 0.86, z, false));
  for (const side of [1, -1]) {
    body.add(mesh(rbox(0.13, 0.025, 0.018, 0.009), chrome, 0.15, 0.76, side * 0.816, false));
  }

  /* GT-R R35 cues: raised power-hood with selectable vents, carbon or graphics. */
  if (hoodType === "carbon") {
    body.add(mesh(rbox(1.04, 0.01, 0.98, 0.05), carbonMat, 1.34, 0.858, 0, false));
  }
  if (hoodType === "bulge") {
    body.add(mesh(rbox(0.82, 0.055, 0.38, 0.09), paint, 1.34, 0.892, 0, false));
    body.add(mesh(rbox(0.34, 0.018, 0.18, 0.035), trim, 1.7, 0.93, 0, false));
  }
  if (hoodType === "vented" || hoodType === "carbon") {
    for (const side of [1, -1]) {
      body.add(mesh(rbox(0.4, 0.012, 0.14, 0.02), trim, 1.24, 0.866, side * 0.36, false));
      for (let fin = 0; fin < 3; fin++) body.add(mesh(box(0.18, 0.008, 0.014), chrome, 1.24 - fin * 0.085, 0.875, side * 0.36, false));
    }
  }
  if (hoodType === "graphic") {
    for (const side of [1, -1]) body.add(mesh(rbox(0.72, 0.009, 0.065, 0.02), trim, 1.36, 0.861, side * 0.28, false));
    body.add(mesh(rbox(0.3, 0.009, 0.045, 0.015), new THREE.MeshStandardMaterial({ color: 0xff6a13, metalness: 0.2, roughness: 0.42 }), 1.32, 0.867, 0, false));
  }
  for (const side of [1, -1]) {
    for (let fin = 0; fin < 3; fin++) body.add(mesh(box(0.025, 0.12, 0.018), chrome, 0.46 - fin * 0.1, 0.59, side * 0.825, false));
    body.add(mesh(rbox(1.65, 0.07, 0.08, 0.025), plastic, -0.12, 0.31, side * 0.82, false));
  }

  /* greenhouse */
  const P0 = new THREE.Vector2(0.95, 0.85);
  const P1 = new THREE.Vector2(0.16, 1.31);
  const P2 = new THREE.Vector2(-0.72, 1.32);
  const P3 = new THREE.Vector2(-1.42, 0.89);
  const zh = (y: number) => 0.75 - ((y - 0.87) / 0.46) * 0.11;
  const v3 = (p: THREE.Vector2, side: number, inset = 0) => new THREE.Vector3(p.x, p.y, side * (zh(p.y) - inset));
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
    g.computeVertexNormals();
    return g;
  };
  body.add(new THREE.Mesh(quad(v3(P0, 1), v3(P1, 1), v3(P1, -1), v3(P0, -1)), glass)); // windshield
  body.add(new THREE.Mesh(quad(v3(P2, 1), v3(P3, 1), v3(P3, -1), v3(P2, -1)), glass)); // rear window
  for (const side of [1, -1]) {
    const g = new THREE.BufferGeometry();
    const a = v3(P0, side, 0.01), b = v3(P1, side, 0.01), c = v3(P2, side, 0.01), d = v3(P3, side, 0.01);
    g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
    g.computeVertexNormals();
    body.add(new THREE.Mesh(g, glass)); // side windows
    // Pillars & frame.
    body.add(bar(v3(P0, side), v3(P1, side), 0.05, 0.05, paint));
    body.add(bar(v3(P2, side), v3(P3, side), 0.09, 0.06, paint));
    body.add(bar(new THREE.Vector3(-0.32, 0.88, side * zh(0.88)), new THREE.Vector3(-0.3, 1.31, side * zh(1.31)), 0.08, 0.05, trim));
    body.add(bar(v3(P1, side), v3(P2, side), 0.05, 0.05, paint));
  }
  // Dark headliner (seen from inside).
  // Compact roof panel ends behind the driver's eye line; the header joins the
  // A-pillars so the canopy remains present without covering the windshield view.
  const roofCenterX = -0.31;
  const headliner = mesh(box(0.86, 0.018, zh(1.3) * 2 - 0.04), interior, roofCenterX, 1.3, 0, false);
  headliner.name = "RoofHeadliner";
  body.add(headliner);
  const roofW = zh(1.32) * 2 + 0.06;
  const roof = mesh(rbox(0.86, 0.06, roofW, 0.03), paint, roofCenterX, 1.345, 0);
  roof.name = "RoofPanel";
  body.add(roof);
  const windshieldHeader = mesh(rbox(0.045, 0.045, 1.32, 0.02), paint, 0.12, 1.305, 0, false);
  windshieldHeader.name = "WindshieldUpperHeader";
  body.add(windshieldHeader);

  /* exhaust tips — o visual muda com a peça de escapamento */
  {
    const burntSteel = new THREE.MeshStandardMaterial({ color: 0x2e323a, metalness: 0.85, roughness: 0.42 });
    const tiBlue = new THREE.MeshStandardMaterial({ color: 0x7b6be0, metalness: 0.92, roughness: 0.28 });
    const mk = (r: number, len: number, mat: THREE.Material, z: number, x = -2.26, y = 0.3) =>
      mesh(new THREE.CylinderGeometry(r, r * 0.92, len, 18).rotateZ(Math.PI / 2), mat, x, y, z, false);
    if (exhaust === "sport") {
      for (const z of [0.4, -0.4]) body.add(mk(0.058, 0.15, chrome, z, -2.28));
    } else if (exhaust === "race") {
      body.add(mk(0.085, 0.2, burntSteel, 0.36, -2.3, 0.28));
      body.add(mk(0.05, 0.1, chrome, -0.36, -2.27, 0.3));
    } else if (exhaust === "titanium") {
      for (const z of [0.3, 0.54, -0.3, -0.54]) body.add(mk(0.055, 0.14, tiBlue, z, -2.29, 0.29));
    } else {
      // Original: ponta simples cromada.
      body.add(mk(0.042, 0.09, chrome, 0.38));
    }
  }

  /* interior (R32-style: grey dash, twin round dials, centre gauges) */
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1a1b1f, roughness: 0.7 });
  body.add(mesh(rbox(0.42, 0.18, 1.34, 0.05), interior, 0.72, 0.97, 0, false)); // dashboard
  body.add(mesh(box(0.35, 0.02, 1.2), interior, -1.2, 0.95, 0, false)); // parcel shelf
  // Centre stack: vents + 3 small gauges + console + shifter.
  for (const z of [-0.12, 0.12]) body.add(mesh(rbox(0.03, 0.06, 0.16, 0.01), darkTrim, 0.505, 1.03, z, false));
  const smallGaugeMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, emissive: 0x5ad1ff, emissiveIntensity: 0.25 });
  for (const z of [-0.1, 0, 0.1]) {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 16).rotateZ(Math.PI / 2), smallGaugeMat);
    g.position.set(0.5, 0.95, z);
    body.add(g);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 6, 18).rotateY(Math.PI / 2), chrome);
    ring.position.set(0.49, 0.95, z);
    body.add(ring);
  }
  body.add(mesh(rbox(0.9, 0.12, 0.2, 0.03), darkTrim, 0.05, 0.93, 0, false)); // console
  body.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 8), chrome, 0.12, 1.02, 0.04, false)); // shifter
  body.add(mesh(new THREE.SphereGeometry(0.022, 12, 10), darkTrim, 0.12, 1.07, 0.04, false));
  const cockpitOccluders: THREE.Object3D[] = [];
  for (const z of [0.34, -0.34]) {
    const seat = mesh(rbox(0.13, 0.38, 0.38, 0.06), seatMat, -0.5, 1.06, z, false);
    seat.name = `SeatBack_${z > 0 ? "Driver" : "Passenger"}`;
    seat.rotation.z = -0.15;
    body.add(seat);
    const headrest = mesh(rbox(0.1, 0.11, 0.22, 0.045), seatMat, -0.54, 1.25, z, false);
    headrest.name = `Headrest_${z > 0 ? "Driver" : "Passenger"}`;
    body.add(headrest);
    const cushion = mesh(rbox(0.42, 0.08, 0.38, 0.04), seatMat, -0.32, 0.93, z, false);
    cushion.name = `SeatCushion_${z > 0 ? "Driver" : "Passenger"}`;
    body.add(cushion);
    cockpitOccluders.push(seat, headrest, cushion);
  }
  // Cinto de 4 pontos vermelho no banco do passageiro (o do motorista fica sob o piloto).
  {
    const harness = new THREE.MeshStandardMaterial({ color: 0xc22a2f, roughness: 0.85 });
    for (const off of [0.09, -0.09]) {
      const strap = mesh(box(0.02, 0.3, 0.045), harness, -0.44, 1.12, -0.34 + off, false);
      strap.rotation.z = -0.32;
      body.add(strap);
    }
    body.add(mesh(box(0.06, 0.04, 0.2), harness, -0.3, 0.99, -0.34, false)); // presilha
  }

  /* R34-flavour trim: faixa vermelha no painel, MFD central, portas, retrovisor, pedais */
  {
    const redTrim = new THREE.MeshStandardMaterial({ color: 0xb84632, roughness: 0.55, metalness: 0.08 });
    // Small restrained accent on the passenger-side dash; no bright bar across the windshield view.
    body.add(mesh(rbox(0.012, 0.022, 0.42, 0.008), redTrim, 0.505, 0.99, -0.38, false));
    // Linea do airbag do passageiro + porta-luvas.
    body.add(mesh(box(0.012, 0.1, 0.5), darkTrim, 0.503, 1.0, -0.36, false));
    // MFD central (o clássico multi-function display do R34) acima das saídas de ar.
    const mfd = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x04121a, emissive: 0x1b6f8a, emissiveIntensity: 0.55, roughness: 0.25 }),
    );
    mfd.position.set(0.5, 1.14, 0);
    mfd.rotation.y = -Math.PI / 2 + 0.5;
    mfd.rotateX(-0.12);
    body.add(mfd);
    body.add(mesh(rbox(0.035, 0.17, 0.27, 0.02), darkTrim, 0.525, 1.14, 0, false)); // moldura do MFD
    // Painéis de porta com apoio de braço e inserto vermelho.
    for (const side of [1, -1]) {
      body.add(mesh(rbox(1.9, 0.24, 0.05, 0.015), interior, -0.1, 1.0, side * 0.66, false));
      body.add(mesh(rbox(0.7, 0.06, 0.055, 0.02), darkTrim, -0.3, 1.08, side * 0.618, false)); // apoio
      body.add(mesh(rbox(0.5, 0.07, 0.04, 0.015), redTrim, 0.35, 1.06, side * 0.625, false)); // inserto
      body.add(mesh(rbox(0.16, 0.05, 0.04, 0.015), chrome, 0.2, 1.13, side * 0.627, false)); // maçaneta
    }
    // Retrovisor interno pendurado no para-brisa.
    body.add(mesh(rbox(0.04, 0.07, 0.3, 0.02), darkTrim, 0.62, 1.26, 0, false));
    body.add(mesh(box(0.012, 0.05, 0.26), chrome, 0.6, 1.26, 0, false));
    // Pedais cromados no vão do motorista (acima do piso).
    for (const [z, w] of [[0.42, 0.05], [0.34, 0.045], [0.26, 0.05]] as Array<[number, number]>) {
      const pedal = mesh(box(0.03, 0.09, w), chrome, 0.72, 0.875, z, false);
      pedal.rotation.z = 0.35;
      body.add(pedal);
    }
  }
  // Twin round dials under a hooded binnacle (canvas texture, updated in first person).
  const gaugeCanvas = document.createElement("canvas");
  gaugeCanvas.width = 512;
  gaugeCanvas.height = 192;
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const gaugeMat = new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped: false });
  body.add(mesh(rbox(0.12, 0.03, 0.62, 0.015), interior, 0.62, 1.2, 0.34, false)); // raised, driver-facing binnacle
  body.add(mesh(rbox(0.1, 0.22, 0.64, 0.035), darkTrim, 0.62, 1.17, 0.34, false));
  const gauge = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.2), gaugeMat);
  gauge.name = "WorkingSpeedAndRpmInstrumentCluster";
  gauge.position.set(0.565, 1.17, 0.34);
  gauge.rotation.y = -Math.PI / 2;
  gauge.rotateX(-0.22);
  body.add(gauge);
  // Steering column + Nissan-style 4-spoke wheel.
  const wheelMount = new THREE.Group();
  wheelMount.position.set(0.42, 1.01, 0.34);
  wheelMount.rotation.z = 0;
  body.add(wheelMount);
  body.add(bar(new THREE.Vector3(0.46, 1.01, 0.34), new THREE.Vector3(0.64, 1.015, 0.34), 0.03, 0.03, darkTrim));
  const wheelSpin = new THREE.Group();
  wheelMount.add(wheelSpin);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x232428, roughness: 0.6 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 12, 40), rimMat);
  rim.name = "SteeringWheel_R35";
  rim.rotation.y = Math.PI / 2;
  wheelSpin.add(rim);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0x3a3c42, roughness: 0.55 });
  for (const a of [0, Math.PI, -Math.PI * 0.62, -Math.PI * 0.38]) {
    const sp = new THREE.Mesh(rbox(0.018, 0.07, 0.032, 0.008), spokeMat);
    sp.position.set(0, Math.sin(a) * 0.09, Math.cos(a) * 0.09);
    sp.rotation.x = -a + Math.PI / 2;
    wheelSpin.add(sp);
  }
  wheelSpin.add(mesh(rbox(0.032, 0.06, 0.075, 0.025), spokeMat, -0.005, -0.01, 0, false)); // centre pad
  wheelSpin.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 14).rotateZ(Math.PI / 2), chrome, -0.034, 0, 0, false));

  /* driver: race suit and fitted driving gloves */
  const suit = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.85 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.78 });
  const driver = new THREE.Group();
  body.add(driver);
  const torso = mesh(rbox(0.22, 0.34, 0.36, 0.08), suit, -0.42, 1.02, 0.34, false);
  torso.rotation.z = -0.12;
  driver.add(torso);
  const helmet = new THREE.Group();
  helmet.position.set(-0.36, 1.19, 0.34);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 16), new THREE.MeshPhysicalMaterial({ color: 0xf5f5f5, roughness: 0.25, clearcoat: 1 }));
  helmet.add(shell);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 6, 24, Math.PI), new THREE.MeshStandardMaterial({ color: 0xe3242b }));
  stripe.rotation.y = Math.PI / 2;
  helmet.add(stripe);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 10, -Math.PI / 2.6, Math.PI / 1.3, Math.PI / 2.9, Math.PI / 3.6), new THREE.MeshPhysicalMaterial({ color: 0x0a0d14, metalness: 0.6, roughness: 0.05, clearcoat: 1 }));
  visor.rotation.y = Math.PI;
  helmet.add(visor);
  driver.add(helmet);
  const hands: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const hand = new THREE.Group();
    hand.position.set(-0.012, 0.045, side * 0.105);
    hand.add(new THREE.Mesh(rbox(0.034, 0.045, 0.032, 0.012), gloveMat)); // compact palms wrap at 10 and 2
    const fingers = new THREE.Mesh(rbox(0.02, 0.04, 0.03, 0.009), gloveMat);
    fingers.position.set(0.03, 0.0, side * -0.004);
    hand.add(fingers);
    const thumb = new THREE.Mesh(rbox(0.018, 0.018, 0.035, 0.008), gloveMat);
    thumb.position.set(-0.01, 0.045, side * -0.02);
    hand.add(thumb);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.03, 10).rotateZ(Math.PI / 2), suit);
    cuff.position.set(-0.04, -0.01, 0);
    hand.add(cuff);
    wheelSpin.add(hand);
    hands.push(hand);
  }
  const armGeoUpper = new THREE.CylinderGeometry(0.036, 0.04, 1, 12);
  const armGeoFore = new THREE.CylinderGeometry(0.03, 0.035, 1, 12);
  const arms = [-1, 1].map((side) => {
    const upper = new THREE.Mesh(armGeoUpper, suit);
    const fore = new THREE.Mesh(armGeoFore, suit);
    driver.add(upper, fore);
    return { side, upper, fore, shoulder: new THREE.Vector3(-0.36, 1.03, 0.34 + side * 0.16) };
  });
  let cockpit = false;
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tmpV = new THREE.Vector3();
  const placeLimb = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
    tmpV.subVectors(b, a);
    const len = tmpV.length();
    m.position.copy(a).addScaledVector(tmpV, 0.5);
    m.quaternion.setFromUnitVectors(yAxis, tmpV.normalize());
    m.scale.set(1, len, 1);
  };
  const updateArms = () => {
    body.updateMatrixWorld(true);
    for (let i = 0; i < arms.length; i++) {
      const arm = arms[i];
      const hand = hands[i].localToWorld(new THREE.Vector3(-0.045, -0.01, 0));
      body.worldToLocal(hand);
      const shoulder = cockpit ? new THREE.Vector3(-0.12, 0.97, 0.34 + arm.side * 0.13) : arm.shoulder;
      const elbow = shoulder.clone().lerp(hand, cockpit ? 0.7 : 0.5);
      elbow.y -= cockpit ? 0.025 : 0.11;
      elbow.z += arm.side * (cockpit ? 0.03 : 0.07);
      placeLimb(arm.upper, shoulder, elbow);
      placeLimb(arm.fore, elbow, hand);
      arm.fore.scale.set(cockpit ? 0.42 : 1, arm.fore.scale.y, cockpit ? 0.42 : 1);
    }
  };
  const eye = new THREE.Object3D();
  eye.position.set(0.22, 1.18, 0.34);
  body.add(eye);
  const eyeTarget = new THREE.Object3D();
  eyeTarget.position.set(8, 1.17, 0.34);
  body.add(eyeTarget);

  if (kit === "wide" || kit === "offroad") {
    // Rear safety hoop; keep it behind the driver and out of the forward sightline.
    const cage = new THREE.MeshStandardMaterial({ color: 0x707781, metalness: 0.72, roughness: 0.4 });
    for (const z of [0.55, -0.55]) {
      const tube = bar(new THREE.Vector3(-0.92, 0.92, z), new THREE.Vector3(-0.92, 1.26, z), 0.022, 0.022, cage);
      tube.name = `RollCage_RearPillar_${z > 0 ? "Right" : "Left"}`;
      body.add(tube);
      cockpitOccluders.push(tube);
    }
    const crossbar = bar(new THREE.Vector3(-0.92, 1.26, 0.55), new THREE.Vector3(-0.92, 1.26, -0.55), 0.022, 0.022, cage);
    crossbar.name = "RollCage_RearCrossbar";
    body.add(crossbar);
    cockpitOccluders.push(crossbar);
  }

  /* lights, grille, plate, exhaust, mirrors */
  for (const z of [0.56, -0.56]) {
    body.add(mesh(rbox(0.12, 0.15, 0.4, 0.03), plastic, 2.13, 0.6, z, false));
    body.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14).rotateZ(Math.PI / 2), headMat, 2.2, 0.6, z + 0.09, false));
    body.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 14).rotateZ(Math.PI / 2), headMat, 2.2, 0.6, z - 0.08, false));
    body.add(mesh(rbox(0.05, 0.16, 0.42, 0.02), lens, 2.21, 0.6, z, false));
    // GT-R signature: quad circular LED tail lamps.
    for (const tz of [0.36, 0.63]) {
      const zz = Math.sign(z) * tz;
      body.add(mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.04, 22).rotateZ(Math.PI / 2), tailMat, -2.255, 0.73, zz, false));
      body.add(mesh(new THREE.SphereGeometry(0.09, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(Math.PI / 2), redLens, -2.27, 0.73, zz, false));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.01, 8, 24).rotateY(Math.PI / 2), chrome);
      ring.position.set(-2.272, 0.73, zz);
      body.add(ring);
    }
    body.add(mesh(box(0.03, 0.05, 0.1), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.4 }), -2.27, 0.56, z * 0.3, false));
    // Mirrors.
    const side = Math.sign(z);
    body.add(bar(new THREE.Vector3(0.78, 0.92, side * 0.74), new THREE.Vector3(0.74, 0.98, side * 0.86), 0.025, 0.025, trim));
    body.add(mesh(rbox(0.12, 0.09, 0.16, 0.035), paint, 0.72, 1.0, side * 0.92));
    body.add(mesh(box(0.005, 0.07, 0.13), chrome, 0.655, 1.0, side * 0.92, false));
  }
  body.add(mesh(rbox(0.04, 0.2, 1.5, 0.02), plastic, -2.265, 0.73, 0, false)); // rear black garnish panel
  body.add(mesh(rbox(0.085, 0.24, 1.12, 0.055), plastic, 2.2, 0.57, 0, false)); // upright, broad GT-R grille
  body.add(mesh(rbox(0.035, 0.045, 0.16, 0.015), new THREE.MeshStandardMaterial({ color: 0xd71936, metalness: 0.3, roughness: 0.38, emissive: 0x4b0010 }), 2.245, 0.59, 0.02, false)); // small GT-R badge
  for (const z of [0.6, -0.6]) {
    body.add(mesh(rbox(0.045, 0.085, 0.42, 0.025), plastic, 2.2, 0.735, z, false)); // angular headlamp housing
    body.add(mesh(box(0.02, 0.018, 0.3), headMat, 2.23, 0.74, z, false)); // DRL strip
    body.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12).rotateZ(Math.PI / 2), headMat, 2.24, 0.43, z * 1.08, false)); // fog light
    body.add(mesh(rbox(0.28, 0.025, 0.22, 0.01), trim, 2.03, 0.46, z * 1.2, false)); // front canard
  }
  for (let i = 0; i < 3; i++) body.add(mesh(box(0.02, 0.012, 0.58), chrome, 2.235, 0.48 + i * 0.035, 0, false));
  body.add(mesh(rbox(0.08, 0.12, 1.0, 0.03), plastic, 2.22, 0.38, 0, false)); // deep lower intake
  body.add(mesh(rbox(0.28, 0.045, 1.58, 0.018), trim, 2.2, 0.31, 0, false)); // front splitter
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.16), new THREE.MeshStandardMaterial({ map: plateTexture(opts.plate ?? "DRIFT"), roughness: 0.5 }));
  plate.position.set(-2.262, 0.5, 0);
  plate.rotation.y = -Math.PI / 2;
  body.add(plate);
  {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.24, 18, 1, true).rotateZ(Math.PI / 2), chrome);
    tip.position.set(-2.24, 0.3, -0.5);
    body.add(tip);
  }
  body.add(mesh(box(0.25, 0.06, 1.3), plastic, -2.12, 0.27, 0, false)); // diffuser
  body.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 6), trim, -0.95, 1.55, -0.45, false)); // antenna

  // Turn indicators with glow halos.
  const indGlowMat = new THREE.SpriteMaterial({ map: glow(), color: 0xff9a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const indicatorPos: Array<[number, number, number]> = [
    [2.17, 0.5, 0.74], [2.17, 0.5, -0.74], [-2.22, 0.62, 0.74], [-2.22, 0.62, -0.74], [1.62, 0.66, 0.84], [1.62, 0.66, -0.84],
  ];
  for (const [x, y, z] of indicatorPos) {
    body.add(mesh(rbox(0.08, 0.06, 0.13, 0.02), indMat, x, y, z, false));
    const halo = new THREE.Sprite(indGlowMat);
    halo.position.set(x + Math.sign(x) * 0.08, y, z);
    halo.scale.setScalar(0.85);
    body.add(halo);
  }
  // Headlight beams + halos.
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beams = new THREE.Group();
  for (const z of [0.56, -0.56]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6, 9, 20, 1, true), beamMat);
    cone.rotation.z = Math.PI / 2;
    cone.position.set(2.2 + 4.5, 0.45, z);
    beams.add(cone);
  }
  beams.visible = false;
  body.add(beams);
  const headGlowMat = new THREE.SpriteMaterial({ map: glow(), color: 0xfff4d6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  for (const z of [0.56, -0.56]) {
    const halo = new THREE.Sprite(headGlowMat);
    halo.position.set(2.32, 0.6, z);
    halo.scale.setScalar(1.2);
    body.add(halo);
  }

  /* body kits */
  if (kit === "street" || kit === "wide") {
    body.add(mesh(rbox(0.3, 0.05, 1.72, 0.02), trim, 2.15, 0.26, 0));
    for (const z of [0.86, -0.86]) body.add(mesh(rbox(1.75, 0.1, 0.08, 0.03), wide ? paint : trim, 0, 0.32, z * (wide ? 1.06 : 1)));
    body.add(mesh(rbox(0.25, 0.08, 1.4, 0.02), trim, -2.14, 0.26, 0));
  }
  if (wide) {
    for (const x of [1.3, -1.3]) {
      for (const z of [1, -1]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 8, 16, Math.PI), paint);
        arch.position.set(x, 0.34, z * 0.9);
        arch.castShadow = true;
        body.add(arch);
      }
    }
    for (const z of [0.7, -0.7]) body.add(mesh(rbox(0.25, 0.025, 0.2, 0.01), trim, 2.12, 0.52, z));
  }
  if (kit === "offroad") {
    const tube = new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8);
    const bar1 = new THREE.Mesh(tube, trim);
    bar1.rotation.x = Math.PI / 2;
    bar1.position.set(2.38, 0.55, 0);
    body.add(bar1);
    const bar2 = bar1.clone();
    bar2.position.y = 0.32;
    body.add(bar2);
    for (const z of [0.45, -0.45]) body.add(mesh(box(0.05, 0.4, 0.05), trim, 2.38, 0.44, z));
    body.add(mesh(box(1.1, 0.04, 1.2), trim, -0.4, 1.44, 0));
    for (const z of [0.58, -0.58]) body.add(mesh(box(1.1, 0.08, 0.04), trim, -0.4, 1.41, z));
    body.add(mesh(rbox(0.1, 0.1, 1.15, 0.03), trim, 0.12, 1.46, 0));
    body.add(mesh(box(0.03, 0.06, 1.05), headMat, 0.18, 1.46, 0, false));
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 18), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.9 }));
    spare.position.set(-0.6, 1.57, 0);
    body.add(spare);
    for (const x of [1.3, -1.3]) for (const z of [1, -1]) {
      const fl = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 8, 16, Math.PI), trim);
      fl.position.set(x, 0.34, z * 0.86);
      body.add(fl);
    }
    for (const z of [0.72, -0.72]) body.add(mesh(box(0.03, 0.28, 0.3), trim, -1.85, 0.22, z));
  }

  /* spoilers */
  if (spoiler === "none") {
    // R32 GT-R factory wing.
    for (const z of [0.56, -0.56]) body.add(mesh(rbox(0.16, 0.12, 0.05, 0.02), paint, -2.0, 0.98, z));
    const wing = mesh(rbox(0.3, 0.035, 1.56, 0.015), paint, -2.03, 1.05, 0);
    wing.rotation.z = 0.08;
    body.add(wing);
  } else if (spoiler === "ducktail") {
    const d = mesh(rbox(0.25, 0.07, 1.5, 0.03), paint, -2.02, 0.95, 0);
    d.rotation.z = 0.25;
    body.add(d);
  } else if (spoiler === "lip") {
    // Lip fino colado na borda do porta-malas.
    const l = mesh(rbox(0.18, 0.035, 1.46, 0.015), trim, -2.1, 0.94, 0);
    l.rotation.z = 0.1;
    body.add(l);
  } else if (spoiler === "gt" || spoiler === "swan") {
    const swan = spoiler === "swan";
    const wingY = swan ? 1.4 : 1.16;
    const wingMat = swan ? paint : trim;
    for (const z of [0.5, -0.5]) body.add(mesh(rbox(0.08, wingY - 0.88, 0.05, 0.02), trim, -1.92, (wingY + 0.88) / 2, z));
    const wing = mesh(rbox(0.45, 0.05, swan ? 1.85 : 1.6, 0.02), wingMat, -1.97, wingY + 0.03, 0);
    wing.rotation.z = 0.12;
    body.add(wing);
    for (const z of [1, -1]) body.add(mesh(rbox(0.5, 0.22, 0.03, 0.01), trim, -1.97, wingY, z * (swan ? 0.93 : 0.8)));
  } else if (spoiler === "gt2") {
    // Biplano: dois planos empilhados com montantes altos.
    for (const z of [0.5, -0.5]) body.add(mesh(rbox(0.08, 0.5, 0.05, 0.02), trim, -1.92, 1.13, z));
    for (const wy of [1.2, 1.44]) {
      const wing = mesh(rbox(0.42, 0.045, 1.62, 0.018), trim, -1.97, wy, 0);
      wing.rotation.z = 0.12;
      body.add(wing);
    }
    for (const z of [1, -1]) body.add(mesh(rbox(0.5, 0.3, 0.03, 0.01), trim, -1.97, 1.32, z * 0.8));
  } else if (spoiler === "ta") {
    // Time attack: asa alta, montantes duplos e flipes gigantes.
    for (const z of [0.46, -0.46]) {
      body.add(mesh(rbox(0.07, 0.62, 0.05, 0.02), trim, -1.9, 1.2, z));
      body.add(mesh(rbox(0.07, 0.62, 0.05, 0.02), trim, -2.06, 1.2, z));
    }
    const wing = mesh(rbox(0.5, 0.05, 1.78, 0.02), paint, -1.98, 1.52, 0);
    wing.rotation.z = 0.14;
    body.add(wing);
    for (const z of [1, -1]) body.add(mesh(rbox(0.62, 0.3, 0.035, 0.012), trim, -1.98, 1.56, z * 0.9));
  }

  if (spoiler === "aero") {
    // Complete GT-R track aero: raised rear wing, front splitter and side dive planes.
    for (const z of [0.52, -0.52]) body.add(mesh(rbox(0.07, 0.42, 0.055, 0.018), trim, -1.94, 1.12, z));
    const aeroWing = mesh(rbox(0.46, 0.055, 1.82, 0.02), paint, -1.98, 1.36, 0);
    aeroWing.rotation.z = 0.1;
    body.add(aeroWing);
    for (const z of [1, -1]) body.add(mesh(rbox(0.34, 0.24, 0.035, 0.012), trim, -1.98, 1.37, z * 0.91));
    body.add(mesh(rbox(0.32, 0.045, 1.62, 0.018), trim, 2.18, 0.28, 0));
    for (const z of [0.72, -0.72]) {
      body.add(mesh(rbox(1.55, 0.055, 0.07, 0.018), trim, -0.08, 0.29, z));
      body.add(mesh(rbox(0.3, 0.025, 0.24, 0.01), paint, 2.0, 0.48, z));
    }
  }

  /* Individually named, game-scale engine bay and cooling hardware. */
  const engineBlock = new THREE.Group();
  engineBlock.name = "VR38DETT_V6_3_8L_TwinTurbo_EngineAssembly";
  engineBlock.position.set(1.28, 0.62, 0);
  body.add(engineBlock);
  const engineMetal = new THREE.MeshStandardMaterial({ color: 0x686d75, metalness: 0.78, roughness: 0.32 });
  const engineDark = new THREE.MeshStandardMaterial({ color: 0x171a20, metalness: 0.38, roughness: 0.48 });
  const engineRed = new THREE.MeshStandardMaterial({ color: 0x9d141e, metalness: 0.35, roughness: 0.4 });
  const block = mesh(rbox(0.74, 0.34, 0.56, 0.08), engineMetal, 0, 0, 0, false);
  block.name = "VR38_V6_EngineBlock";
  engineBlock.add(block);
  const intake = mesh(rbox(0.38, 0.1, 0.48, 0.04), engineDark, 0.015, 0.21, 0, false);
  intake.name = "TwinTurbo_IntakePlenum";
  engineBlock.add(intake);
  for (const side of [-1, 1]) {
    const bank = mesh(rbox(0.45, 0.09, 0.18, 0.035), engineRed, -0.02, 0.08, side * 0.23, false);
    bank.name = `V6_CylinderHead_${side > 0 ? "Right" : "Left"}`;
    bank.rotation.x = side * -0.2;
    engineBlock.add(bank);
    for (let cyl = 0; cyl < 3; cyl++) {
      const coil = mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 10), engineDark, -0.22 + cyl * 0.2, 0.18, side * 0.25, false);
      coil.name = `IgnitionCoil_${side}_${cyl + 1}`;
      engineBlock.add(coil);
    }
    const turbo = mesh(new THREE.TorusGeometry(0.095, 0.035, 8, 18), engineMetal, -0.14, -0.08, side * 0.37, false);
    turbo.name = `TwinTurbocharger_${side > 0 ? "Right" : "Left"}`;
    engineBlock.add(turbo);
  }
  const gearbox = mesh(rbox(0.4, 0.24, 0.3, 0.055), engineMetal, -0.53, -0.02, 0, false);
  gearbox.name = "GR6_DualClutch_Transmission";
  engineBlock.add(gearbox);
  const radiator = mesh(rbox(0.09, 0.42, 1.02, 0.025), engineDark, 0.94, -0.04, 0, false);
  radiator.name = "FrontCooling_Radiator";
  body.add(radiator);
  for (const side of [-1, 1]) {
    const pipe = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.55, 8), engineMetal, 0.52, 0.02, side * 0.3, false);
    pipe.name = `ExhaustDownpipe_${side > 0 ? "Right" : "Left"}`;
    pipe.rotation.z = Math.PI / 2;
    engineBlock.add(pipe);
  }

  /* wheels */
  const wheels: WheelRig[] = [];
  for (const [x, front] of [[1.3, true], [-1.3, false]] as Array<[number, boolean]>) {
    for (const side of [1, -1] as Array<1 | -1>) {
      const pivot = new THREE.Group();
      pivot.name = `${front ? "Front" : "Rear"}Wheel_${side > 0 ? "Right" : "Left"}_SteeringPivot`;
      pivot.userData.installPivot = [x, radius, side * trackHalf];
      pivot.position.set(x, radius, side * trackHalf);
      const tilt = new THREE.Group();
      tilt.rotation.x = -side * camber;
      const { spin, brake } = buildWheel(radius, tireW, String(rims.color ?? "#b8bec8"), String(rims.style ?? "disc"), Boolean(tires.knobby), side);
      spin.name = `${front ? "Front" : "Rear"}Wheel_${side > 0 ? "Right" : "Left"}_RimAndTire`;
      brake.name = `${front ? "Front" : "Rear"}Brake_${side > 0 ? "Right" : "Left"}_RotorAndCaliper`;
      tilt.name = `${front ? "Front" : "Rear"}Suspension_${side > 0 ? "Right" : "Left"}`;
      tilt.add(brake);
      tilt.add(spin);
      pivot.add(tilt);
      root.add(pivot);
      wheels.push({ pivot, spin, front, side });
    }
  }

  // Soft contact shadow (grounds the car even without shadow maps).
  const shadowMat = new THREE.MeshBasicMaterial({ map: radialTexture("rgba(0,0,0,0.75)", "rgba(0,0,0,0)", 128), transparent: true, depthWrite: false });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), shadowMat);
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.025;
  root.add(contact);

  /* neon */
  let neon: THREE.Mesh | null = null;
  if (neonColor) {
    neon = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.2),
      new THREE.MeshBasicMaterial({ map: glow(), color: neonColor, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    neon.rotation.x = -Math.PI / 2;
    neon.position.y = 0.04;
    root.add(neon);
    body.add(mesh(box(3.6, 0.03, 1.3), new THREE.MeshBasicMaterial({ color: neonColor }), 0, 0.26, 0, false));
  }

  // Give every exported mesh a stable unique node name and install-pivot metadata;
  // every Mesh retains its own geometry/material rather than being merged.
  let meshIndex = 0;
  const usedNames = new Set<string>();
  root.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      const part = node as THREE.Mesh;
      if (!part.name || part.name === "Mesh") part.name = `R35_Individual_Component_${String(++meshIndex).padStart(3, "0")}`;
      const baseName = part.name;
      let duplicate = 2;
      while (usedNames.has(part.name)) part.name = `${baseName}_${duplicate++}`;
      usedNames.add(part.name);
      if (!part.userData.installPivot) part.userData.installPivot = [part.position.x, part.position.y, part.position.z];
      part.userData.independentGeometry = true;
      part.userData.pbr = true;
      const mats = Array.isArray(part.material) ? part.material : [part.material];
      for (const material of mats) if (!material.name) material.name = `${part.name}_PBR_Material`;
    }
  });

  let braking = false;
  let lightsOn = true;
  updateArms();
  return {
    root,
    body,
    eye,
    eyeTarget,
    wheels,
    wheelRadius: radius,
    trackHalf,
    neon,
    setBraking(on: boolean) {
      braking = on;
      tailMat.emissiveIntensity = on ? 3.4 : lightsOn ? 1.5 : 0.6;
    },
    setHeadlights(on: boolean) {
      lightsOn = on;
      headMat.emissiveIntensity = on ? 3 : 0.25;
      beams.visible = on && !cockpit;
      headGlowMat.opacity = on ? 0.9 : 0;
      tailMat.emissiveIntensity = braking ? 3.4 : on ? 1.5 : 0.6;
    },
    setHazard(lit: boolean) {
      indMat.emissiveIntensity = lit ? 4 : 0;
      indGlowMat.opacity = lit ? 0.95 : 0;
    },
    setSteering(angle: number) {
      wheelSpin.rotation.x = angle;
      updateArms();
    },
    setCockpitView(on: boolean) {
      cockpit = on;
      // Keep the complete roof and headliner in first person. Hide only the
      // driver model parts that would intersect the close camera, plus rear cage.
      roof.visible = true;
      headliner.visible = true;
      for (const occluder of cockpitOccluders) occluder.visible = !on;
      helmet.visible = !on;
      torso.visible = !on;
      for (const a of arms) {
        a.upper.visible = !on;
        // Keep compact forearms attached to the gloved hands while hiding bulky upper sleeves.
        a.fore.visible = true;
      }
      updateArms();
      glass.opacity = on ? 0.14 : 0.58;
      beams.visible = !on && lightsOn;
    },
    updateGauges(kmh: number, rpm: number, gear: string, limiter: boolean) {
      const g = gaugeCanvas.getContext("2d");
      if (!g) return;
      g.fillStyle = "#08090c";
      g.fillRect(0, 0, 512, 192);
      const dial = (cx: number, max: number, val: number, red: number, label: string) => {
        const cy = 96, r = 84;
        g.fillStyle = "#0d0f14";
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "#cfd6df";
        g.lineWidth = 3;
        g.stroke();
        const a0 = Math.PI * 0.75, sweep = Math.PI * 1.5;
        for (let k = 0; k <= max; k++) {
          const a = a0 + (k / max) * sweep;
          g.strokeStyle = k >= red ? "#ef4444" : "#e5e7eb";
          g.lineWidth = k % 2 === 0 ? 3 : 1.5;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
          g.lineTo(cx + Math.cos(a) * (r - (k % 2 === 0 ? 18 : 12)), cy + Math.sin(a) * (r - (k % 2 === 0 ? 18 : 12)));
          g.stroke();
        }
        g.fillStyle = "#9ca3af";
        g.font = "bold 13px Arial";
        g.textAlign = "center";
        g.fillText(label, cx, cy + 34);
        const na = a0 + Math.min(1, val) * sweep;
        g.strokeStyle = "#ff7a1a";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14));
        g.stroke();
        g.fillStyle = "#1f2937";
        g.beginPath();
        g.arc(cx, cy, 9, 0, Math.PI * 2);
        g.fill();
      };
      dial(104, 13, kmh / 260, 99, "km/h");
      dial(408, 8, rpm, 7, "RPM x1000");
      g.textAlign = "center";
      g.fillStyle = "#e0f2fe";
      g.font = "900 44px Arial";
      g.fillText(String(kmh), 256, 92);
      g.fillStyle = "#7dd3fc";
      g.font = "bold 14px Arial";
      g.fillText("KM/H", 256, 112);
      g.fillStyle = limiter ? "#ef4444" : "#fb923c";
      g.font = "italic 900 40px Arial";
      g.fillText(gear, 256, 160);
      g.fillStyle = rpm > 0.9 ? "#ef4444" : "#1f2937";
      g.beginPath();
      g.arc(256, 26, 9, 0, Math.PI * 2);
      g.fill();
      gaugeTex.needsUpdate = true;
    },
    dispose() {
      root.traverse((o) => {
        if ((o as THREE.Sprite).isSprite) {
          (o as THREE.Sprite).material.dispose();
          return;
        }
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mt of mats) {
            const map = (mt as THREE.MeshStandardMaterial).map;
            if (map && map !== glowTex) map.dispose();
            mt.dispose();
          }
        }
      });
    },
  };
}
