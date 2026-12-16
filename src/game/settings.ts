import type { Settings, TrackTheme } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  time: "auto",
  weather: "clear",
  fog: "off",
  camera: "chase",
  gearbox: "auto",
  steering: "normal",
  countersteer: "assist",
  tractionControl: "sport",
  quality: "high",
};

const KEY = "drift-king-3d-settings-v1";

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* storage unavailable */
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

export const STEER_MUL: Record<Settings["steering"], number> = { soft: 0.75, normal: 1, fast: 1.3 };

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${[16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, "0")).join("")}`;
}

/** Apply time-of-day, rain and fog settings on top of a track's base theme. */
export function resolveTheme(base: TrackTheme, s: Settings): TrackTheme {
  let t: TrackTheme = { ...base };
  if (s.time === "night" && !base.night) {
    t = {
      ...t,
      skyTop: "#03050d",
      skyBottom: "#18214a",
      fog: "#0b1024",
      hemiSky: "#4a5ca0",
      hemiGround: "#0e121c",
      hemiIntensity: 0.5,
      sunColor: "#9fb4ff",
      sunIntensity: 0.8,
      sunDir: [-0.4, 1, 0.3],
      exposure: 1.05,
      night: true,
      roadTint: mix(base.roadTint, "#2a2e3a", 0.4),
    };
  } else if (s.time === "day" && base.night) {
    t = {
      ...t,
      skyTop: "#3b7fd4",
      skyBottom: "#cfe2f3",
      fog: "#c3d3e2",
      hemiSky: "#d6e8ff",
      hemiGround: "#4a4a44",
      hemiIntensity: 1.3,
      sunColor: "#fff1d6",
      sunIntensity: 2.8,
      sunDir: [0.5, 1, 0.35],
      exposure: 0.95,
      night: false,
      roadTint: mix(base.roadTint, "#6a6f7c", 0.35),
    };
  }
  if (s.weather === "rain") {
    const grey = t.night ? "#10141f" : "#6f7884";
    t = {
      ...t,
      skyTop: mix(t.skyTop, grey, 0.75),
      skyBottom: mix(t.skyBottom, grey, 0.8),
      fog: mix(t.fog, grey, 0.75),
      sunIntensity: t.sunIntensity * 0.35,
      hemiIntensity: t.hemiIntensity * 0.85,
      fogNear: t.fogNear * 0.6,
      fogFar: t.fogFar * 0.55,
      roadTint: mix(t.roadTint, "#1c1f26", 0.35),
    };
  }
  if (s.fog === "light") t = { ...t, fogNear: t.fogNear * 0.35, fogFar: t.fogFar * 0.4 };
  else if (s.fog === "dense") t = { ...t, fogNear: 4, fogFar: 75, fog: mix(t.fog, t.night ? "#1a2030" : "#c9ced6", 0.5) };
  return t;
}
