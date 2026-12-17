import type { Rank, TrackDef } from "./types";

export interface Sample {
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  s: number;
  /** Signed curvature (1/px); positive = turning right (clockwise on screen). */
  k: number;
  /** Road elevation in meters. */
  h: number;
  /** Grade along the direction of travel (m/m). */
  grade: number;
}

export interface BuiltTrack {
  def: TrackDef;
  samples: Sample[];
  length: number;
  gateIndices: number[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  start: { x: number; y: number; angle: number };
  /** AI target speed per sample (px/s, before skill scaling). */
  aiSpeed: number[];
  zones: Zone[];
}

/** FR-Legends-style clipping zone: drift close to an edge inside [i0, i1]. */
export interface Zone {
  i0: number;
  i1: number;
  /** Which side of the road (sign of the normal). */
  side: 1 | -1;
  kind: "outer" | "inner";
}

export interface NearResult {
  index: number;
  dist: number;
  lateral: number;
  sample: Sample;
}

const ALL_TRACKS: TrackDef[] = [
  {
    id: "monte-akina",
    name: "Monte Kazé Touge",
    place: "Montanha de Drift · Noite",
    tagline: "Subidas, descidas e hairpins colados no guard-rail",
    surface: "asphalt",
    barrier: "rail",
    width: 230,
    runoff: 28,
    scale: 1.85,
    difficulty: 1,
    elevation: 12,
    featured: true,
    points: [
      [400, 300], [900, 250], [1400, 300], [1750, 420], [1850, 650], [1650, 800], [1300, 770],
      [1050, 860], [1100, 1060], [1400, 1110], [1700, 1160], [1800, 1360], [1600, 1510],
      [1200, 1490], [850, 1410], [600, 1510], [350, 1360], [300, 1060], [450, 850], [350, 600],
    ],
    scores: { D: 0, C: 3500, B: 8000, A: 14000, S: 21000 },
    theme: {
      env: "mountain",
      skyTop: "#56a9df",
      skyBottom: "#d7f0ec",
      fog: "#9ebdaf",
      fogNear: 90,
      fogFar: 600,
      ground: "#4b8143",
      shoulder: "#777d70",
      roadTint: "#515b56",
      lineColor: "#f4f4f0",
      centerColor: "#f2c230",
      curbA: "#e3242b",
      curbB: "#f1f1f1",
      lamp: "#ffb866",
      hemiSky: "#4d5fa8",
      hemiGround: "#10141c",
      hemiIntensity: 1.05,
      sunColor: "#9fb4ff",
      sunIntensity: 1.65,
      sunDir: [-0.4, 1, 0.3],
      exposure: 1.1,
      night: false,
      accent: "#38bdf8",
    },
  },
  {
    id: "porto-noite",
    name: "Drift Park Neon",
    place: "Circuito de Drift · Noite",
    tagline: "Sweeper rápido, S de transição e hairpin entre muros",
    surface: "asphalt",
    barrier: "concrete",
    width: 255,
    runoff: 26,
    scale: 1.62,
    difficulty: 1,
    points: [
      [300, 560], [800, 470], [1300, 470], [1650, 560], [1820, 780], [1760, 1020], [1560, 1120],
      [1320, 1080], [1120, 1150], [1040, 1350], [1180, 1540], [1080, 1720], [820, 1760],
      [600, 1640], [560, 1400], [380, 1250], [220, 1020], [200, 760],
    ],
    scores: { D: 0, C: 3500, B: 8000, A: 14000, S: 21000 },
    theme: {
      env: "city",
      skyTop: "#62b6e9",
      skyBottom: "#d5eff2",
      fog: "#9bbfbd",
      fogNear: 60,
      fogFar: 520,
      ground: "#477c43",
      shoulder: "#a8aa9f",
      roadTint: "#5e655f",
      lineColor: "#f4f4f0",
      centerColor: "#f2c230",
      curbA: "#e3242b",
      curbB: "#f1f1f1",
      lamp: "#ffc879",
      hemiSky: "#5a6cc0",
      hemiGround: "#141826",
      hemiIntensity: 1.1,
      sunColor: "#fff4dc",
      sunIntensity: 1.7,
      sunDir: [-0.4, 1, 0.3],
      exposure: 1.1,
      night: false,
      accent: "#22d3ee",
    },
  },
  {
    id: "serra-vento",
    name: "Serra do Vento",
    place: "Estrada de Montanha · Pôr do Sol",
    tagline: "Curvas técnicas e hairpins entre os pinheiros",
    surface: "asphalt",
    barrier: "rail",
    width: 225,
    runoff: 30,
    scale: 2.0,
    difficulty: 1.02,
    points: [
      [420, 330], [760, 300], [1080, 320], [1380, 300], [1680, 380], [1900, 560], [1980, 800],
      [1900, 1020], [1720, 1140], [1620, 1180], [1560, 1330], [1470, 1430], [1340, 1420],
      [1290, 1300], [1360, 1180], [1150, 1150], [900, 1180], [650, 1150], [430, 1050],
      [300, 850], [280, 620], [360, 440],
    ],
    scores: { D: 0, C: 3500, B: 8000, A: 14000, S: 21000 },
    theme: {
      env: "mountain",
      skyTop: "#2b2457",
      skyBottom: "#ff9a5c",
      fog: "#c9776a",
      fogNear: 70,
      fogFar: 480,
      ground: "#3c4a2c",
      shoulder: "#6b6152",
      roadTint: "#55505c",
      lineColor: "#f6f1e6",
      centerColor: "#f7d046",
      curbA: "#ff6a1a",
      curbB: "#fbf3df",
      lamp: "#ffd29a",
      hemiSky: "#ffc09a",
      hemiGround: "#3a2a3c",
      hemiIntensity: 1.25,
      sunColor: "#ffae6b",
      sunIntensity: 2.4,
      sunDir: [0.8, 0.45, -0.5],
      exposure: 1.0,
      night: false,
      accent: "#fbbf24",
    },
  },
  {
    id: "canion-terra",
    name: "Cânion de Terra",
    place: "Rally no Deserto · Dia",
    tagline: "Pista de terra batida — feita para peças off-road",
    surface: "dirt",
    barrier: "fence",
    width: 240,
    runoff: 60,
    scale: 1.75,
    difficulty: 0.97,
    points: [
      [400, 400], [800, 330], [1200, 380], [1500, 300], [1850, 360], [2050, 560], [1980, 820],
      [1750, 900], [1550, 1000], [1620, 1200], [1500, 1400], [1200, 1450], [900, 1380],
      [700, 1200], [500, 1250], [330, 1080], [300, 780], [340, 560],
    ],
    scores: { D: 0, C: 3000, B: 7000, A: 12000, S: 18000 },
    theme: {
      env: "canyon",
      skyTop: "#3b82d6",
      skyBottom: "#f3dcb4",
      fog: "#e9cfa6",
      fogNear: 90,
      fogFar: 560,
      ground: "#c08a52",
      shoulder: "#a87443",
      roadTint: "#9c6a3e",
      lineColor: "#ffffff",
      centerColor: "#ffffff",
      curbA: "#e3242b",
      curbB: "#f5f5f5",
      lamp: "#fff3d6",
      hemiSky: "#cfe6ff",
      hemiGround: "#a0703c",
      hemiIntensity: 1.35,
      sunColor: "#fff1d6",
      sunIntensity: 3.0,
      sunDir: [0.5, 1, 0.35],
      exposure: 0.95,
      night: false,
      accent: "#fb923c",
    },
  },
];

// Keep the active game selection focused on the two requested venues.
export const TRACKS: TrackDef[] = ALL_TRACKS.filter((track) => track.id === "monte-akina" || track.id === "porto-noite");

export function getTrack(id: string | null | undefined): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Centripetal Catmull-Rom: no cusps or loops on sharp control polygons. */
function crPoint(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number,
): { x: number; y: number } {
  const dist = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
  const t0 = 0;
  const t1 = t0 + Math.sqrt(dist(p0, p1));
  const t2 = t1 + Math.sqrt(dist(p1, p2));
  const t3 = t2 + Math.sqrt(dist(p2, p3));
  const tt = t1 + (t2 - t1) * t;
  const a1x = lerp(p0[0], p1[0], (tt - t0) / (t1 - t0));
  const a1y = lerp(p0[1], p1[1], (tt - t0) / (t1 - t0));
  const a2x = lerp(p1[0], p2[0], (tt - t1) / (t2 - t1));
  const a2y = lerp(p1[1], p2[1], (tt - t1) / (t2 - t1));
  const a3x = lerp(p2[0], p3[0], (tt - t2) / (t3 - t2));
  const a3y = lerp(p2[1], p3[1], (tt - t2) / (t3 - t2));
  const b1x = lerp(a1x, a2x, (tt - t0) / (t2 - t0));
  const b1y = lerp(a1y, a2y, (tt - t0) / (t2 - t0));
  const b2x = lerp(a2x, a3x, (tt - t1) / (t3 - t1));
  const b2y = lerp(a2y, a3y, (tt - t1) / (t3 - t1));
  return { x: lerp(b1x, b2x, (tt - t1) / (t2 - t1)), y: lerp(b1y, b2y, (tt - t1) / (t2 - t1)) };
}

const cache = new Map<string, BuiltTrack>();

export function buildTrack(def: TrackDef): BuiltTrack {
  const hit = cache.get(def.id);
  if (hit) return hit;

  const ctrl = def.points.map(([x, y]) => [x * def.scale, y * def.scale] as [number, number]);
  const n = ctrl.length;
  const dense: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    for (let j = 0; j < 40; j++) dense.push(crPoint(p0, p1, p2, p3, j / 40));
  }

  // Re-sample at uniform arc length (~12px) for stable physics & geometry.
  let total = 0;
  const cum: number[] = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    cum.push(total);
  }
  const STEP = 12;
  const count = Math.round(total / STEP);
  const pts: Array<{ x: number; y: number }> = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    while (cum[seg + 1] < target) seg++;
    const a = dense[seg];
    const b = dense[(seg + 1) % dense.length];
    const u = (target - cum[seg]) / Math.max(1e-6, cum[seg + 1] - cum[seg]);
    pts.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }

  const m = pts.length;
  const samples: Sample[] = [];
  for (let i = 0; i < m; i++) {
    const prev = pts[(i - 1 + m) % m];
    const next = pts[(i + 1) % m];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    samples.push({
      x: pts[i].x, y: pts[i].y,
      tx: dx / len, ty: dy / len,
      nx: -dy / len, ny: dx / len,
      s: (i / m) * total, k: 0, h: 0, grade: 0,
    });
  }
  // Curvature from heading change, lightly smoothed.
  const raw: number[] = [];
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 2 + m) % m];
    const b = samples[(i + 2) % m];
    let d = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    raw.push(d / (STEP * 4));
  }
  for (let i = 0; i < m; i++) {
    let acc = 0;
    for (let j = -3; j <= 3; j++) acc += raw[(i + j + m) % m];
    samples[i].k = acc / 7;
  }

  // Elevation profile (periodic so the loop closes).
  const amp = def.elevation ?? 0;
  if (amp > 0) {
    for (const p of samples) {
      const u = p.s / total;
      // Flat start/finish area so the grid doesn't roll.
      const du = Math.min(u, 1 - u);
      const t = Math.min(1, Math.max(0, (du - 0.035) / 0.07));
      const flat = t * t * (3 - 2 * t);
      p.h = amp * (Math.sin(2 * Math.PI * u) + 0.38 * Math.sin(4 * Math.PI * u + 1.3) + 0.14 * Math.sin(6 * Math.PI * u + 0.4)) * flat + amp * 1.2;
    }
    for (let i = 0; i < m; i++) {
      const a = samples[(i - 1 + m) % m];
      const b = samples[(i + 1) % m];
      samples[i].grade = (b.h - a.h) / (STEP * 2 * 0.1);
    }
  }

  // AI speed profile: corner limit + backward braking pass (two loops for wrap).
  const A_LAT = 164;
  const BRAKE = 120;
  const VMAX = 560;
  const aiSpeed = samples.map((p) => Math.min(VMAX, Math.sqrt(A_LAT / Math.max(1e-5, Math.abs(p.k)))));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = m - 1; i >= 0; i--) {
      const nxt = aiSpeed[(i + 1) % m];
      aiSpeed[i] = Math.min(aiSpeed[i], Math.sqrt(nxt * nxt + 2 * BRAKE * STEP));
    }
  }

  const GATES = 8;
  const gateIndices = Array.from({ length: GATES }, (_, k) => Math.round((k * m) / GATES) % m);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of samples) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  // Clipping zones from contiguous corner runs.
  const zones: Zone[] = [];
  const KMIN = 0.0016;
  let i = 0;
  // Start scanning from a straight so runs don't wrap mid-corner.
  let startIdx = 0;
  for (let j = 0; j < m; j++) if (Math.abs(samples[j].k) < KMIN * 0.5) { startIdx = j; break; }
  while (i < m) {
    const idx = (startIdx + i) % m;
    if (Math.abs(samples[idx].k) < KMIN) { i++; continue; }
    const sign = Math.sign(samples[idx].k);
    let len = 0;
    let apex = idx;
    while (len < m && Math.abs(samples[(startIdx + i + len) % m].k) >= KMIN && Math.sign(samples[(startIdx + i + len) % m].k) === sign) {
      const j = (startIdx + i + len) % m;
      if (Math.abs(samples[j].k) > Math.abs(samples[apex].k)) apex = j;
      len++;
    }
    if (len >= 9) {
      const outerHalf = Math.max(6, Math.round(len * 0.32));
      zones.push({ i0: (apex - outerHalf + m) % m, i1: (apex + outerHalf) % m, side: (sign > 0 ? -1 : 1) as 1 | -1, kind: "outer" });
      zones.push({ i0: (apex - 4 + m) % m, i1: (apex + 4) % m, side: (sign > 0 ? 1 : -1) as 1 | -1, kind: "inner" });
    }
    i += Math.max(1, len);
  }

  const s0 = samples[0];
  const built: BuiltTrack = {
    def, samples, length: total, gateIndices, aiSpeed, zones,
    bounds: { minX, minY, maxX, maxY },
    start: { x: s0.x, y: s0.y, angle: Math.atan2(s0.ty, s0.tx) },
  };
  cache.set(def.id, built);
  return built;
}

/** Windowed nearest search when a hint index is given; full scan otherwise. */
export function nearestOnTrack(track: BuiltTrack, x: number, y: number, hint = -1): NearResult {
  const s = track.samples;
  const N = s.length;
  let best = 0;
  let bestD2 = Infinity;
  if (hint >= 0) {
    for (let o = -40; o <= 40; o++) {
      const i = (hint + o + N) % N;
      const dx = x - s[i].x, dy = y - s[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    // Fallback to a full scan if the window lost the car.
    if (bestD2 > 400 * 400) return nearestOnTrack(track, x, y, -1);
  } else {
    for (let i = 0; i < N; i++) {
      const dx = x - s[i].x, dy = y - s[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
  }
  const sm = s[best];
  const lateral = (x - sm.x) * sm.nx + (y - sm.y) * sm.ny;
  return { index: best, dist: Math.sqrt(bestD2), lateral, sample: sm };
}

/** Interpolated point/tangent at arc length s (wraps). */
export function pointAt(track: BuiltTrack, s: number) {
  const L = track.length;
  const N = track.samples.length;
  let u = ((s % L) + L) % L;
  const f = (u / L) * N;
  const i = Math.floor(f) % N;
  const t = f - Math.floor(f);
  const a = track.samples[i];
  const b = track.samples[(i + 1) % N];
  u = t;
  const tx = a.tx + (b.tx - a.tx) * u;
  const ty = a.ty + (b.ty - a.ty) * u;
  const tl = Math.hypot(tx, ty) || 1;
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    tx: tx / tl, ty: ty / tl,
    nx: -ty / tl, ny: tx / tl,
    index: i,
    k: a.k + (b.k - a.k) * u,
    h: a.h + (b.h - a.h) * u,
    grade: a.grade + (b.grade - a.grade) * u,
  };
}

export function rankForScore(def: TrackDef, score: number): Rank {
  if (score >= def.scores.S) return "S";
  if (score >= def.scores.A) return "A";
  if (score >= def.scores.B) return "B";
  if (score >= def.scores.C) return "C";
  return "D";
}

export function formatTime(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return "--:--.--";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}
