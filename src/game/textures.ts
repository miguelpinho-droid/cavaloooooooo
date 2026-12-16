import * as THREE from "three";
import { mulberry32 } from "./tracks";
import type { TrackTheme } from "./types";

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) throw new Error("2D context unavailable");
  return [c, g];
}

function toTexture(c: HTMLCanvasElement, color = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function noise(g: CanvasRenderingContext2D, w: number, h: number, n: number, light: string, dark: string, size = 2, seed = 7) {
  const rnd = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() > 0.5 ? light : dark;
    g.fillRect(rnd() * w, rnd() * h, size * (0.5 + rnd()), size * (0.5 + rnd()));
  }
}

/** Road texture: U across the road, V along the track (repeats). */
export function roadTexture(theme: TrackTheme, dirt: boolean): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const [c, g] = canvas(W, H);
  const rnd = mulberry32(11);
  if (dirt) {
    g.fillStyle = theme.roadTint;
    g.fillRect(0, 0, W, H);
    noise(g, W, H, 9000, "rgba(255,230,190,0.10)", "rgba(60,30,10,0.16)", 3);
    // Packed tire ruts.
    for (const u of [0.3, 0.38, 0.62, 0.7]) {
      const grad = g.createLinearGradient(u * W - 22, 0, u * W + 22, 0);
      grad.addColorStop(0, "rgba(60,30,12,0)");
      grad.addColorStop(0.5, "rgba(60,30,12,0.32)");
      grad.addColorStop(1, "rgba(60,30,12,0)");
      g.fillStyle = grad;
      g.fillRect(u * W - 22, 0, 44, H);
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${150 + rnd() * 60},${120 + rnd() * 40},${90 + rnd() * 30},0.5)`;
      g.beginPath();
      g.arc(rnd() * W, rnd() * H, 1 + rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // Soft darker edges where it meets loose gravel.
    const eg = g.createLinearGradient(0, 0, W, 0);
    eg.addColorStop(0, "rgba(40,20,8,0.4)");
    eg.addColorStop(0.08, "rgba(40,20,8,0)");
    eg.addColorStop(0.92, "rgba(40,20,8,0)");
    eg.addColorStop(1, "rgba(40,20,8,0.4)");
    g.fillStyle = eg;
    g.fillRect(0, 0, W, H);
  } else {
    g.fillStyle = theme.roadTint;
    g.fillRect(0, 0, W, H);
    noise(g, W, H, 22000, "rgba(255,255,255,0.06)", "rgba(0,0,0,0.12)", 2);
    // Patches & cracks.
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.06})`;
      g.fillRect(rnd() * W, rnd() * H, 40 + rnd() * 120, 30 + rnd() * 160);
    }
    // Wheel-track darkening.
    for (const u of [0.25, 0.4, 0.6, 0.75]) {
      const grad = g.createLinearGradient(u * W - 30, 0, u * W + 30, 0);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.5, "rgba(0,0,0,0.12)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(u * W - 30, 0, 60, H);
    }
    // Edge lines (solid white).
    g.fillStyle = theme.lineColor;
    g.fillRect(W * 0.035, 0, 10, H);
    g.fillRect(W * 0.965 - 10, 0, 10, H);
    // Lane dashes (white) and yellow center double line.
    g.fillStyle = "rgba(244,244,240,0.85)";
    for (let y = 0; y < H; y += 256) {
      g.fillRect(W * 0.27 - 4, y, 8, 130);
      g.fillRect(W * 0.73 - 4, y, 8, 130);
    }
    g.fillStyle = theme.centerColor;
    g.fillRect(W * 0.5 - 12, 0, 7, H);
    g.fillRect(W * 0.5 + 5, 0, 7, H);
    // Wear on paint.
    noise(g, W, H, 2500, "rgba(0,0,0,0)", "rgba(60,60,60,0.35)", 3, 99);
  }
  const t = toTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function groundTexture(color: string, kind: "concrete" | "grass" | "sand" | "gravel"): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 256);
  if (kind === "grass") {
    noise(g, 256, 256, 6000, "rgba(160,200,90,0.16)", "rgba(10,30,5,0.22)", 2);
  } else if (kind === "sand") {
    noise(g, 256, 256, 6000, "rgba(255,235,200,0.14)", "rgba(90,50,20,0.14)", 2);
  } else if (kind === "gravel") {
    noise(g, 256, 256, 5000, "rgba(255,255,255,0.12)", "rgba(0,0,0,0.25)", 3);
  } else {
    noise(g, 256, 256, 5000, "rgba(255,255,255,0.05)", "rgba(0,0,0,0.12)", 2);
    g.strokeStyle = "rgba(0,0,0,0.25)";
    g.lineWidth = 2;
    g.strokeRect(0, 0, 256, 256);
    g.beginPath();
    g.moveTo(128, 0);
    g.lineTo(128, 256);
    g.moveTo(0, 128);
    g.lineTo(256, 128);
    g.stroke();
  }
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function windowsTexture(seed: number, warm: boolean): THREE.CanvasTexture {
  const [c, g] = canvas(128, 256);
  const rnd = mulberry32(seed);
  g.fillStyle = "#07090f";
  g.fillRect(0, 0, 128, 256);
  for (let y = 6; y < 256; y += 14) {
    for (let x = 6; x < 128; x += 13) {
      const lit = rnd();
      if (lit > 0.55) {
        const pal = warm ? ["#ffd28a", "#ffe6b0", "#ffb35c"] : ["#9fd8ff", "#ffe6b0", "#c7b6ff", "#ffd28a"];
        g.fillStyle = pal[Math.floor(rnd() * pal.length)];
        g.globalAlpha = 0.55 + rnd() * 0.45;
      } else {
        g.fillStyle = "#151a26";
        g.globalAlpha = 1;
      }
      g.fillRect(x, y, 8, 9);
    }
  }
  g.globalAlpha = 1;
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Red chevron board, like classic racing-game corner signs. */
export function chevronTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 128);
  g.fillStyle = "#d11a22";
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = "#ffffff";
  for (let i = 0; i < 3; i++) {
    const x = 40 + i * 70;
    g.beginPath();
    g.moveTo(x, 18);
    g.lineTo(x + 34, 64);
    g.lineTo(x, 110);
    g.lineTo(x + 22, 110);
    g.lineTo(x + 56, 64);
    g.lineTo(x + 22, 18);
    g.closePath();
    g.fill();
  }
  g.strokeStyle = "#ffffff";
  g.lineWidth = 6;
  g.strokeRect(3, 3, 250, 122);
  return toTexture(c);
}

export function radialTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)", size = 128): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return toTexture(c);
}

export function smokeTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  const rnd = mulberry32(5);
  for (let i = 0; i < 18; i++) {
    const x = 64 + (rnd() - 0.5) * 50;
    const y = 64 + (rnd() - 0.5) * 50;
    const r = 18 + rnd() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.35)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return toTexture(c);
}

export function skyTexture(theme: TrackTheme): THREE.CanvasTexture {
  const [c, g] = canvas(32, 512);
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(0.42, theme.skyTop);
  grad.addColorStop(0.5, theme.skyBottom);
  grad.addColorStop(1, theme.fog);
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 512);
  if (theme.night) {
    const rnd = mulberry32(3);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`;
      g.fillRect(rnd() * 32, rnd() * 220, 1, 1);
    }
  }
  return toTexture(c);
}

export function wallTexture(accent: string): THREE.CanvasTexture {
  const [c, g] = canvas(512, 128);
  g.fillStyle = "#8d929b";
  g.fillRect(0, 0, 512, 128);
  noise(g, 512, 128, 5000, "rgba(255,255,255,0.08)", "rgba(0,0,0,0.12)", 2, 21);
  g.fillStyle = accent;
  g.fillRect(0, 10, 512, 14);
  g.fillStyle = "#16181d";
  g.fillRect(0, 24, 512, 4);
  g.font = "italic 900 44px Orbitron, Arial Black, sans-serif";
  g.textBaseline = "middle";
  g.fillStyle = "rgba(20,22,28,0.85)";
  g.fillText("TOUGE DRIFT", 40, 76);
  g.fillStyle = accent;
  g.fillText("•", 360, 76);
  // Tire scuffs.
  const rnd = mulberry32(77);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = `rgba(10,10,12,${0.15 + rnd() * 0.25})`;
    g.beginPath();
    g.ellipse(rnd() * 512, 100 + rnd() * 20, 30 + rnd() * 50, 6 + rnd() * 6, 0, 0, Math.PI * 2);
    g.fill();
  }
  const t = toTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function zoneTexture(color: string): THREE.CanvasTexture {
  const [c, g] = canvas(128, 256);
  g.clearRect(0, 0, 128, 256);
  g.fillStyle = color;
  g.globalAlpha = 0.22;
  g.fillRect(0, 0, 128, 256);
  g.globalAlpha = 0.85;
  for (let y = 0; y < 256; y += 64) {
    g.beginPath();
    g.moveTo(14, y + 44);
    g.lineTo(64, y + 10);
    g.lineTo(114, y + 44);
    g.lineTo(114, y + 60);
    g.lineTo(64, y + 26);
    g.lineTo(14, y + 60);
    g.closePath();
    g.fill();
  }
  g.globalAlpha = 1;
  g.fillRect(0, 0, 8, 256);
  g.fillRect(120, 0, 8, 256);
  const t = toTexture(c);
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function checkerTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 64);
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? "#f5f5f5" : "#111111";
      g.fillRect(x * 32, y * 32, 32, 32);
    }
  }
  const t = toTexture(c);
  t.magFilter = THREE.NearestFilter;
  return t;
}

export function bannerTexture(text: string, bg: string, fg: string, accent: string): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 160);
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 160);
  g.fillStyle = accent;
  g.fillRect(0, 0, 1024, 10);
  g.fillRect(0, 150, 1024, 10);
  g.font = "italic 900 92px Orbitron, Arial Black, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = fg;
  g.shadowColor = accent;
  g.shadowBlur = 24;
  g.fillText(text, 512, 84);
  return toTexture(c);
}

export function plateTexture(text: string): THREE.CanvasTexture {
  const [c, g] = canvas(256, 80);
  g.fillStyle = "#f4f4f4";
  g.fillRect(0, 0, 256, 80);
  g.fillStyle = "#1e3a8a";
  g.fillRect(0, 0, 256, 18);
  g.strokeStyle = "#222";
  g.lineWidth = 4;
  g.strokeRect(2, 2, 252, 76);
  g.font = "bold 44px Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#111";
  g.fillText(text, 128, 50);
  return toTexture(c);
}
