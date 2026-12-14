import * as THREE from "three";
import { hashString, mulberry32, nearestOnTrack, type BuiltTrack } from "./tracks";
import type { TrackTheme } from "./types";
import {
  bannerTexture,
  checkerTexture,
  wallTexture,
  zoneTexture,
  chevronTexture,
  groundTexture,
  radialTexture,
  roadTexture,
  skyTexture,
  windowsTexture,
} from "./textures";

/** 1 px of track space = 0.1 m in the 3D world. */
export const S = 0.1;

export interface World {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  dispose(): void;
}

function ribbon(track: BuiltTrack, off0: number, off1: number, y: number, vRepeatPx: number): THREE.BufferGeometry {
  const s = track.samples;
  const N = s.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const p = s[i % N];
    const v = (i === N ? track.length : p.s) / vRepeatPx;
    pos.push((p.x + p.nx * off0) * S, y + p.h, (p.y + p.ny * off0) * S);
    pos.push((p.x + p.nx * off1) * S, y + p.h, (p.y + p.ny * off1) * S);
    uv.push(0, v, 1, v);
    nor.push(0, 1, 0, 0, 1, 0);
    if (i < N) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function wall(track: BuiltTrack, off: number, y0: number, y1: number): THREE.BufferGeometry {
  const s = track.samples;
  const N = s.length;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const sign = off > 0 ? -1 : 1;
  for (let i = 0; i <= N; i++) {
    const p = s[i % N];
    const x = (p.x + p.nx * off) * S;
    const z = (p.y + p.ny * off) * S;
    const u = (i === N ? track.length : p.s) / 90;
    uv.push(u, 0, u, 1);
    pos.push(x, y0 + p.h, z, x, y1 + p.h, z);
    nor.push(p.nx * sign, 0, p.ny * sign, p.nx * sign, 0, p.ny * sign);
    if (i < N) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Ribbon over an index range (wraps around the loop). */
function rangeRibbon(track: BuiltTrack, i0: number, i1: number, off0: number, off1: number, y: number): THREE.BufferGeometry {
  const s = track.samples;
  const N = s.length;
  const count = ((i1 - i0 + N) % N) + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let k = 0; k < count; k++) {
    const p = s[(i0 + k) % N];
    pos.push((p.x + p.nx * off0) * S, y + p.h, (p.y + p.ny * off0) * S, (p.x + p.nx * off1) * S, y + p.h, (p.y + p.ny * off1) * S);
    uv.push(0, k * 0.3, 1, k * 0.3);
    nor.push(0, 1, 0, 0, 1, 0);
    if (k < count - 1) {
      const a = k * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Red/white curb strips only through corners. */
function curbs(track: BuiltTrack, colA: string, colB: string): THREE.BufferGeometry {
  const s = track.samples;
  const N = s.length;
  const half = track.def.width / 2;
  const pos: number[] = [];
  const col: number[] = [];
  const ca = new THREE.Color(colA);
  const cb = new THREE.Color(colB);
  for (let i = 0; i < N; i++) {
    if (Math.abs(s[i].k) < 0.0011) continue;
    const a = s[i];
    const b = s[(i + 1) % N];
    const c = Math.floor(i / 1) % 2 === 0 ? ca : cb;
    // Inside of the corner gets the curb (and outside, thinner).
    for (const side of [1, -1]) {
      const inner = half - 6;
      const outer = half + (Math.sign(a.k) === -side ? 12 : 6);
      const quad = [
        [a.x + a.nx * side * inner, a.y + a.ny * side * inner, 0.03 + a.h],
        [a.x + a.nx * side * outer, a.y + a.ny * side * outer, 0.07 + a.h],
        [b.x + b.nx * side * inner, b.y + b.ny * side * inner, 0.03 + b.h],
        [b.x + b.nx * side * outer, b.y + b.ny * side * outer, 0.07 + b.h],
      ];
      for (const k of [0, 1, 2, 1, 3, 2]) {
        pos.push(quad[k][0] * S, quad[k][2], quad[k][1] * S);
        col.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function buildWorld(track: BuiltTrack, renderer: THREE.WebGLRenderer, theme?: TrackTheme, opts: { wet?: boolean } = {}): World {
  const def = track.def;
  const th = theme ?? def.theme;
  const wet = !!opts.wet;
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const track3 = <T extends { dispose(): void }>(o: T): T => {
    disposables.push(o);
    return o;
  };
  const rnd = mulberry32(hashString(def.id + ":world"));
  const half = def.width / 2;
  const wallOff = half + def.runoff;
  const dirt = def.surface === "dirt";
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  /* ---------------------------------- sky ---------------------------------- */
  const skyMat = track3(new THREE.MeshBasicMaterial({ map: track3(skyTexture(th)), side: THREE.BackSide, fog: false, depthWrite: false }));
  const sky = new THREE.Mesh(track3(new THREE.SphereGeometry(1400, 24, 16)), skyMat);
  sky.renderOrder = -1;
  group.add(sky);

  /* --------------------------------- lights -------------------------------- */
  group.add(new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiIntensity));
  const sun = new THREE.DirectionalLight(th.sunColor, th.sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -30;
  sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30;
  sun.shadow.camera.bottom = -30;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 160;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  group.add(sun);
  group.add(sun.target);

  /* --------------------------------- ground -------------------------------- */
  const cx = ((track.bounds.minX + track.bounds.maxX) / 2) * S;
  const cz = ((track.bounds.minY + track.bounds.maxY) / 2) * S;
  const groundKind = th.env === "city" ? "concrete" : th.env === "mountain" ? "grass" : "sand";
  const gTex = track3(groundTexture(th.ground, groundKind));
  gTex.repeat.set(160, 160);
  gTex.anisotropy = maxAniso;
  const elevated = (def.elevation ?? 0) > 0;
  const terrain = elevated ? buildTerrain(track, wallOff, rnd) : null;
  if (terrain) {
    const tTex = track3(groundTexture("#ffffff", "grass"));
    tTex.repeat.set(90, 90);
    const tMesh = new THREE.Mesh(track3(terrain.geometry), track3(new THREE.MeshStandardMaterial({ map: tTex, vertexColors: true, roughness: 0.97 })));
    tMesh.receiveShadow = true;
    group.add(tMesh);
  }
  if (terrain && th.night) {
    // Valley city lights far below the mountain.
    const NP = 2600;
    const pos: number[] = [];
    const col: number[] = [];
    const warm = [new THREE.Color("#ffcf8a"), new THREE.Color("#ffe9c2"), new THREE.Color("#9fd8ff"), new THREE.Color("#ffb066")];
    for (let i = 0; i < NP; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 230 + Math.pow(rnd(), 0.7) * 650;
      pos.push(cx + Math.cos(a) * r, terrain.floor + 0.6, cz + Math.sin(a) * r);
      const c = warm[Math.floor(rnd() * warm.length)];
      col.push(c.r, c.g, c.b);
    }
    const pg = track3(new THREE.BufferGeometry());
    pg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    pg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    group.add(new THREE.Points(pg, track3(new THREE.PointsMaterial({ size: 2.4, vertexColors: true, fog: false, transparent: true, opacity: 0.9, depthWrite: false }))));
  }
  const ground = new THREE.Mesh(track3(new THREE.PlaneGeometry(2400, 2400)), track3(new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.95 })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, terrain ? terrain.floor - 0.5 : 0, cz);
  ground.receiveShadow = true;
  group.add(ground);

  /* ------------------------------ shoulder/road ---------------------------- */
  const shTex = track3(groundTexture(th.shoulder, th.env === "city" ? "concrete" : "gravel"));
  shTex.repeat.set(1, 1);
  const shoulderGeo = track3(ribbon(track, -wallOff - 6, wallOff + 6, 0.01, 60));
  shTex.wrapS = shTex.wrapT = THREE.RepeatWrapping;
  const shoulderMat = track3(new THREE.MeshStandardMaterial({ map: shTex, roughness: 0.95 }));
  shoulderMat.map!.repeat.set(6, 1);
  const shoulder = new THREE.Mesh(shoulderGeo, shoulderMat);
  shoulder.receiveShadow = true;
  group.add(shoulder);

  const rTex = track3(roadTexture(th, dirt));
  rTex.anisotropy = maxAniso;
  const road = new THREE.Mesh(
    track3(ribbon(track, -half, half, 0.025, 260)),
    track3(new THREE.MeshStandardMaterial({ map: rTex, roughness: dirt ? (wet ? 0.75 : 0.98) : wet ? 0.22 : 0.82, metalness: wet && !dirt ? 0.25 : 0, envMapIntensity: wet ? 2.2 : 1 })),
  );
  road.receiveShadow = true;
  group.add(road);

  if (!dirt) {
    const curbMesh = new THREE.Mesh(track3(curbs(track, th.curbA, th.curbB)), track3(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })));
    curbMesh.receiveShadow = true;
    group.add(curbMesh);
  }

  /* -------------------------------- start line ----------------------------- */
  const s0 = track.samples[0];
  const ang = Math.atan2(s0.ty, s0.tx);
  const checker = new THREE.Mesh(
    track3(new THREE.PlaneGeometry(3, def.width * S)),
    track3(new THREE.MeshStandardMaterial({ map: (() => { const t = track3(checkerTexture()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.5, (def.width * S) / 1.5); return t; })(), roughness: 0.7 })),
  );
  checker.rotation.x = -Math.PI / 2;
  checker.rotation.z = -ang;
  checker.position.set(s0.x * S, 0.04 + s0.h, s0.y * S);
  group.add(checker);

  // Start gantry.
  const gantry = new THREE.Group();
  const metal = track3(new THREE.MeshStandardMaterial({ color: 0x2b2f38, metalness: 0.8, roughness: 0.4 }));
  const gw = (wallOff + 10) * S;
  for (const side of [1, -1]) {
    const leg = new THREE.Mesh(track3(new THREE.BoxGeometry(0.6, 8, 0.6)), metal);
    leg.position.set(0, 4, side * gw);
    leg.castShadow = true;
    gantry.add(leg);
  }
  const beam = new THREE.Mesh(track3(new THREE.BoxGeometry(0.8, 1.6, gw * 2)), metal);
  beam.position.y = 8;
  gantry.add(beam);
  const bannerMat = track3(new THREE.MeshBasicMaterial({ map: track3(bannerTexture("DRIFT KING", "#0a0d18", "#ffffff", th.accent)) }));
  for (const side of [1, -1]) {
    const banner = new THREE.Mesh(track3(new THREE.PlaneGeometry(gw * 1.8, 1.4)), bannerMat);
    banner.position.set(side * 0.42, 8, 0);
    banner.rotation.y = side * Math.PI / 2 * -1 + (side === 1 ? Math.PI : 0);
    banner.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
    gantry.add(banner);
  }
  gantry.position.set(s0.x * S, s0.h, s0.y * S);
  gantry.rotation.y = -ang;
  group.add(gantry);

  /* -------------------------------- barriers ------------------------------- */
  if (def.barrier === "concrete") {
    const wTex = track3(wallTexture(th.accent));
    wTex.anisotropy = maxAniso;
    const wallMat = track3(new THREE.MeshStandardMaterial({ map: wTex, roughness: 0.85, side: THREE.DoubleSide }));
    const capMat = track3(new THREE.MeshStandardMaterial({ color: 0x6b7079, roughness: 0.9 }));
    for (const side of [1, -1]) {
      const w1 = new THREE.Mesh(track3(wall(track, side * wallOff, 0, 1.25)), wallMat);
      w1.castShadow = true;
      w1.receiveShadow = true;
      group.add(w1);
      group.add(new THREE.Mesh(track3(ribbon(track, side * wallOff, side * (wallOff + 4), 1.25, 60)), capMat));
      group.add(new THREE.Mesh(track3(wall(track, side * (wallOff + 4), 0, 1.25)), capMat));
    }
  } else if (dirt) {
    // Hay bales / tire walls feel: low wooden fence.
    const fenceMat = track3(new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.9, side: THREE.DoubleSide }));
    for (const side of [1, -1]) {
      group.add(new THREE.Mesh(track3(wall(track, side * wallOff, 0.3, 0.55)), fenceMat));
      group.add(new THREE.Mesh(track3(wall(track, side * wallOff, 0.8, 1.05)), fenceMat));
    }
  } else {
    const railMat = track3(new THREE.MeshStandardMaterial({ color: 0xaab2bd, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide }));
    for (const side of [1, -1]) {
      const rail = new THREE.Mesh(track3(wall(track, side * wallOff, 0.45, 0.85)), railMat);
      rail.castShadow = true;
      group.add(rail);
    }
  }
  /* ------------------------------ clipping zones --------------------------- */
  {
    const outerMat = track3(new THREE.MeshBasicMaterial({ map: track3(zoneTexture("#fbbf24")), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    const innerMat = track3(new THREE.MeshBasicMaterial({ map: track3(zoneTexture("#22d3ee")), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    const poleGeo = track3(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 8));
    const outerPole = track3(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    const innerPole = track3(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    for (const z of track.zones) {
      const outer = z.kind === "outer";
      const a = (half - (outer ? 50 : 42)) * z.side;
      const b = (half - 4) * z.side;
      group.add(new THREE.Mesh(track3(rangeRibbon(track, z.i0, z.i1, Math.min(a, b), Math.max(a, b), 0.045)), outer ? outerMat : innerMat));
      for (const i of [z.i0, z.i1]) {
        const p = track.samples[i];
        const pole = new THREE.Mesh(poleGeo, outer ? outerPole : innerPole);
        const off = (outer ? wallOff - 2 : half + 4) * z.side;
        pole.position.set((p.x + p.nx * off) * S, 1.3 + p.h, (p.y + p.ny * off) * S);
        group.add(pole);
      }
    }
  }

  // Tire stacks on the outside of corners (asphalt tracks).
  if (!dirt) {
    const tireGeo = track3(new THREE.TorusGeometry(0.42, 0.2, 8, 16));
    const tireMat = track3(new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.95 }));
    const N = track.samples.length;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
    const stacks = new THREE.InstancedMesh(tireGeo, tireMat, 900);
    let n = 0;
    for (let i = 0; i < N && n < 880; i += 2) {
      const p = track.samples[i];
      if (Math.abs(p.k) < 0.0026) continue;
      const side = p.k > 0 ? -1 : 1;
      const off = (def.barrier === "concrete" ? wallOff - 1 : wallOff + 7) * side;
      for (let lvl = 0; lvl < 3; lvl++) {
        m4.compose(new THREE.Vector3((p.x + p.nx * off) * S, 0.2 + lvl * 0.38 + p.h, (p.y + p.ny * off) * S), q, new THREE.Vector3(1, 1, 1));
        stacks.setMatrixAt(n++, m4);
      }
    }
    stacks.count = n;
    stacks.instanceMatrix.needsUpdate = true;
    stacks.castShadow = true;
    group.add(stacks);
  }

  /* --------------------- delineators & cat's eyes (road detail) -------------------- */
  {
    const N = track.samples.length;
    const m4 = new THREE.Matrix4();
    if (def.barrier !== "concrete") {
      const postGeo = track3(new THREE.BoxGeometry(0.1, 0.85, 0.1));
      const postMat = track3(new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }));
      const refGeo = track3(new THREE.BoxGeometry(0.12, 0.12, 0.12));
      const refMat = track3(new THREE.MeshStandardMaterial({ color: 0x663300, emissive: 0xff9a1a, emissiveIntensity: th.night ? 2.4 : 0.5 }));
      const count = Math.ceil(N / 5) * 2;
      const posts = new THREE.InstancedMesh(postGeo, postMat, count);
      const refl = new THREE.InstancedMesh(refGeo, refMat, count);
      let n = 0;
      for (let i = 0; i < N; i += 5) {
        const p = track.samples[i];
        for (const side of [1, -1]) {
          const off = (wallOff - 4) * side;
          const x = (p.x + p.nx * off) * S, z = (p.y + p.ny * off) * S;
          m4.makeTranslation(x, 0.42 + p.h, z);
          posts.setMatrixAt(n, m4);
          m4.makeTranslation(x, 0.75 + p.h, z);
          refl.setMatrixAt(n, m4);
          n++;
        }
      }
      posts.count = refl.count = n;
      posts.instanceMatrix.needsUpdate = refl.instanceMatrix.needsUpdate = true;
      group.add(posts, refl);
    }
    if (!dirt) {
      const eyeGeo = track3(new THREE.BoxGeometry(0.16, 0.04, 0.1));
      const eyeMat = track3(new THREE.MeshStandardMaterial({ color: 0xbbbbbb, emissive: 0xfff2c4, emissiveIntensity: th.night ? 2.2 : 0.15 }));
      const eyes = new THREE.InstancedMesh(eyeGeo, eyeMat, Math.ceil(N / 3));
      const q = new THREE.Quaternion();
      let n = 0;
      for (let i = 0; i < N; i += 3) {
        const p = track.samples[i];
        q.setFromEuler(new THREE.Euler(0, -Math.atan2(p.ty, p.tx), 0));
        m4.compose(new THREE.Vector3(p.x * S, 0.045 + p.h, p.y * S), q, new THREE.Vector3(1, 1, 1));
        eyes.setMatrixAt(n++, m4);
      }
      eyes.count = n;
      eyes.instanceMatrix.needsUpdate = true;
      group.add(eyes);
    }
  }

  // Posts (instanced).
  if (def.barrier !== "concrete") {
    const N = track.samples.length;
    const step = 3;
    const count = Math.ceil(N / step) * 2;
    const postGeo = track3(new THREE.BoxGeometry(0.12, dirt ? 1.15 : 0.9, 0.12));
    const postMat = track3(new THREE.MeshStandardMaterial({ color: dirt ? 0x6b4423 : 0x7d858f, metalness: dirt ? 0 : 0.6, roughness: 0.6 }));
    const posts = new THREE.InstancedMesh(postGeo, postMat, count);
    const m4 = new THREE.Matrix4();
    let n = 0;
    for (let i = 0; i < N; i += step) {
      const p = track.samples[i];
      for (const side of [1, -1]) {
        m4.makeTranslation((p.x + p.nx * side * (wallOff + 1.5)) * S, (dirt ? 0.57 : 0.45) + p.h, (p.y + p.ny * side * (wallOff + 1.5)) * S);
        posts.setMatrixAt(n++, m4);
      }
    }
    posts.count = n;
    posts.instanceMatrix.needsUpdate = true;
    group.add(posts);
  }

  /* --------------------------------- chevrons ------------------------------ */
  {
    const chevMat = track3(new THREE.MeshStandardMaterial({ map: track3(chevronTexture()), emissive: 0x330000, emissiveIntensity: th.night ? 1.6 : 0.2, roughness: 0.5, side: THREE.DoubleSide }));
    const boardGeo = track3(new THREE.PlaneGeometry(2.2, 1.1));
    const legGeo = track3(new THREE.BoxGeometry(0.08, 1.2, 0.08));
    const N = track.samples.length;
    for (let i = 0; i < N; i += 6) {
      const p = track.samples[i];
      if (Math.abs(p.k) < 0.0022) continue;
      const outside = p.k > 0 ? -1 : 1; // turning right -> outside is left normal(-)
      const off = (wallOff + 3) * outside;
      const board = new THREE.Group();
      const b = new THREE.Mesh(boardGeo, chevMat);
      b.position.y = 1.7;
      // Chevrons should point in the turning direction.
      if (p.k < 0) b.scale.x = -1;
      board.add(b);
      const leg = new THREE.Mesh(legGeo, metal);
      leg.position.y = 0.6;
      board.add(leg);
      board.position.set((p.x + p.nx * off) * S, p.h, (p.y + p.ny * off) * S);
      // Face back toward oncoming traffic.
      const lookX = board.position.x - p.tx * 10;
      const lookZ = board.position.z - p.ty * 10;
      board.lookAt(lookX, p.h, lookZ);
      group.add(board);
    }
  }

  /* --------------- billboards, tire stacks & grandstand (track upgrades) --------------- */
  {
    const N = track.samples.length;

    // Lâminas de publicidade nos trechos retos, fora do muro, alternando lados.
    const ads = ["DRIFT KING", "KAZE TURBO", "NEON FUEL", "SMOKE CLUB", "R32 GARAGE", "TOUGE 100%"];
    let adIdx = 0;
    for (let i = 0; i < N && adIdx < ads.length * 2; i += 34) {
      const p = track.samples[i];
      if (Math.abs(p.k) > 0.0009) continue; // só retos
      const side = Math.floor(i / 34) % 2 === 0 ? 1 : -1;
      const off = (wallOff + 8) * side;
      const tex = track3(bannerTexture(ads[adIdx % ads.length], "#0a0d18", "#ffffff", th.accent));
      const mat = track3(new THREE.MeshStandardMaterial({
        map: tex, emissiveMap: tex, emissive: 0xffffff,
        emissiveIntensity: th.night ? 0.9 : 0.3, roughness: 0.6, side: THREE.DoubleSide,
      }));
      const board = new THREE.Mesh(track3(new THREE.PlaneGeometry(13, 2)), mat);
      board.position.set((p.x + p.nx * off) * S, p.h + 2.6, (p.y + p.ny * off) * S);
      board.lookAt(p.x * S, p.h + 2.6, p.y * S); // encara a pista
      group.add(board);
      for (const lx of [-5, 5]) {
        const leg = new THREE.Mesh(track3(new THREE.BoxGeometry(0.18, 2.6, 0.18)), metal);
        leg.position.set(board.position.x + p.tx * lx, p.h + 1.3, board.position.z + p.ty * lx);
        group.add(leg);
      }
      adIdx++;
    }

    // Pilhas de pneu fora do muro na saída das curvas fechadas.
    const tireMat = track3(new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.95 }));
    const tireGeo = track3(new THREE.TorusGeometry(0.55, 0.24, 8, 16));
    for (let i = 0; i < N; i += 16) {
      const p = track.samples[i];
      if (Math.abs(p.k) < 0.0038) continue; // só curvas fechadas
      const outside = p.k > 0 ? -1 : 1; // mesmo critério dos chevrons
      const off = (wallOff + 12) * outside;
      const bx = (p.x + p.nx * off) * S, bz = (p.y + p.ny * off) * S;
      for (let s = 0; s < 3; s++) {
        const t = new THREE.Mesh(tireGeo, tireMat);
        t.rotation.x = -Math.PI / 2;
        t.position.set(bx + (s === 1 ? 0.3 : 0) * S, p.h + 0.26 + s * 0.44, bz + (s === 2 ? 0.3 : 0) * S);
        group.add(t);
      }
    }

    // Arquibancada com torcida logo após a linha de largada.
    {
      const p = track.samples[Math.min(12, N - 1)];
      const stAng = Math.atan2(p.ty, p.tx);
      const stand = new THREE.Group();
      const concrete = track3(new THREE.MeshStandardMaterial({ color: 0x8f959e, roughness: 0.92 }));
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const h = 1 + r * 1.1;
        const step = new THREE.Mesh(track3(new THREE.BoxGeometry(30, h, 3.4)), concrete);
        step.position.set(0, h / 2, r * 3.4);
        step.castShadow = true;
        stand.add(step);
      }
      // Torcida: caixinhas coloridas instanciadas nos degraus.
      const crowdGeo = track3(new THREE.BoxGeometry(0.8, 1.2, 0.8));
      const crowdMat = track3(new THREE.MeshStandardMaterial({ roughness: 0.85 }));
      const perRow = 13;
      const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, rows * perRow);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const col = new THREE.Color();
      let ci = 0;
      for (let r = 0; r < rows; r++) {
        const h = 1 + r * 1.1;
        for (let k = 0; k < perRow; k++) {
          const lx = -13 + k * 2.1 + (rnd() - 0.5) * 0.7;
          m4.compose(new THREE.Vector3(lx, h + 0.6, r * 3.4 + 0.3), q, new THREE.Vector3(1, 1, 1));
          crowd.setMatrixAt(ci, m4);
          col.setHSL(rnd(), 0.62, 0.5 + rnd() * 0.22);
          crowd.setColorAt(ci, col);
          ci++;
        }
      }
      crowd.instanceMatrix.needsUpdate = true;
      if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
      stand.add(crowd);
      const off = wallOff + 16;
      stand.position.set((p.x + p.nx * off) * S, p.h, (p.y + p.ny * off) * S);
      stand.rotation.y = -stAng;
      group.add(stand);
    }
  }

  /* ------------------------------ lamps + pools ---------------------------- */
  if (th.env !== "canyon") {
    const N = track.samples.length;
    const step = 16;
    const count = Math.ceil(N / step);
    const poleGeo = track3(new THREE.CylinderGeometry(0.1, 0.14, 8, 8));
    const armGeo = track3(new THREE.BoxGeometry(3, 0.14, 0.14));
    const headGeo = track3(new THREE.BoxGeometry(0.9, 0.18, 0.4));
    const poleMat = track3(new THREE.MeshStandardMaterial({ color: 0x30343c, metalness: 0.7, roughness: 0.5 }));
    const headMat = track3(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: th.lamp, emissiveIntensity: th.night ? 4 : 1.2 }));
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, count);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, count);
    const heads = new THREE.InstancedMesh(headGeo, headMat, count);
    const poolMat = track3(new THREE.MeshBasicMaterial({
      map: track3(radialTexture("rgba(255,255,255,0.9)", "rgba(255,255,255,0)")),
      color: th.lamp, transparent: true, opacity: th.night ? 0.55 : 0.12,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const pools = new THREE.InstancedMesh(track3(new THREE.PlaneGeometry(1, 1)), poolMat, count);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const sc = new THREE.Vector3();
    const v = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < N; i += step) {
      const p = track.samples[i];
      const side = (i / step) % 2 === 0 ? 1 : -1;
      const off = (wallOff + 5) * side;
      const px = (p.x + p.nx * off) * S;
      const pz = (p.y + p.ny * off) * S;
      const yaw = Math.atan2(-p.ny * side, -p.nx * side);
      m4.makeTranslation(px, 4 + p.h, pz);
      poles.setMatrixAt(n, m4);
      e.set(0, -yaw, 0);
      q.setFromEuler(e);
      v.set(px - p.nx * side * 1.4, 7.9 + p.h, pz - p.ny * side * 1.4);
      m4.compose(v, q, sc.set(1, 1, 1));
      arms.setMatrixAt(n, m4);
      v.set(px - p.nx * side * 2.8, 7.75 + p.h, pz - p.ny * side * 2.8);
      m4.compose(v, q, sc.set(1, 1, 1));
      heads.setMatrixAt(n, m4);
      e.set(-Math.PI / 2, 0, 0);
      q.setFromEuler(e);
      v.set(px - p.nx * side * 6, 0.05 + p.h, pz - p.ny * side * 6);
      m4.compose(v, q, sc.set(16, 16, 1));
      pools.setMatrixAt(n, m4);
      n++;
    }
    for (const im of [poles, arms, heads, pools]) {
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
    }
    poles.castShadow = true;
  }

  /* --------------------------------- scenery ------------------------------- */
  const free = (x: number, y: number, r: number) => nearestOnTrack(track, x, y).dist > wallOff + r + 30;
  const b = track.bounds;
  const pad = 900;
  const randPoint = () => [b.minX - pad + rnd() * (b.maxX - b.minX + pad * 2), b.minY - pad + rnd() * (b.maxY - b.minY + pad * 2)];

  if (th.env === "city") {
    const winTex = track3(windowsTexture(hashString(def.id), false));
    const bMat = track3(new THREE.MeshStandardMaterial({ map: winTex, emissiveMap: winTex, emissive: 0xffffff, emissiveIntensity: th.night ? 1.1 : 0.2, roughness: 0.8 }));
    const roofMat = track3(new THREE.MeshStandardMaterial({ color: 0x0c0f18, roughness: 0.9 }));
    const geo = track3(new THREE.BoxGeometry(1, 1, 1));
    const MAX = 260;
    const bld = new THREE.InstancedMesh(geo, [bMat, bMat, roofMat, roofMat, bMat, bMat], MAX);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let n = 0;
    for (let tries = 0; tries < 2400 && n < MAX; tries++) {
      const [x, y] = randPoint();
      const w = 140 + rnd() * 260;
      if (!free(x, y, w * 0.75)) continue;
      const h = 12 + rnd() * rnd() * 70;
      q.setFromEuler(new THREE.Euler(0, rnd() * Math.PI, 0));
      m4.compose(new THREE.Vector3(x * S, h / 2, y * S), q, new THREE.Vector3(w * S, h, (100 + rnd() * 220) * S));
      bld.setMatrixAt(n++, m4);
    }
    bld.count = n;
    bld.instanceMatrix.needsUpdate = true;
    group.add(bld);

    // Neon signs on rooftops.
    const neonCols = [0x22d3ee, 0xf472b6, 0xa855f7, 0xfbbf24];
    for (let i = 0; i < 26; i++) {
      const [x, y] = randPoint();
      if (!free(x, y, 120)) continue;
      const sign = new THREE.Mesh(track3(new THREE.BoxGeometry(8 + rnd() * 10, 1.4, 0.3)), track3(new THREE.MeshBasicMaterial({ color: neonCols[i % 4] })));
      sign.position.set(x * S, 6 + rnd() * 18, y * S);
      sign.rotation.y = rnd() * Math.PI;
      group.add(sign);
    }
  } else if (th.env === "mountain") {
    const trunkGeo = track3(new THREE.CylinderGeometry(0.25, 0.35, 2.4, 6));
    const coneGeo = track3(new THREE.ConeGeometry(2.2, 7, 7));
    const trunkMat = track3(new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 1 }));
    const leafMat = track3(new THREE.MeshStandardMaterial({ color: 0x24452c, roughness: 0.95 }));
    const MAX = 900;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, MAX);
    const cones = new THREE.InstancedMesh(coneGeo, leafMat, MAX);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let n = 0;
    for (let tries = 0; tries < 6000 && n < MAX; tries++) {
      const [x, y] = randPoint();
      if (!free(x, y, 20)) continue;
      const sc = 0.7 + rnd() * 0.9;
      const gy = terrain ? terrain.heightAt(x, y) : 0;
      m4.compose(new THREE.Vector3(x * S, gy + 1.2 * sc, y * S), q, new THREE.Vector3(sc, sc, sc));
      trunks.setMatrixAt(n, m4);
      m4.compose(new THREE.Vector3(x * S, gy + (2.2 + 3.5) * sc, y * S), q, new THREE.Vector3(sc, sc, sc));
      cones.setMatrixAt(n, m4);
      cones.setColorAt(n, new THREE.Color().setHSL(0.33 + rnd() * 0.06, 0.35, 0.16 + rnd() * 0.1));
      n++;
    }
    trunks.count = cones.count = n;
    trunks.instanceMatrix.needsUpdate = cones.instanceMatrix.needsUpdate = true;
    if (cones.instanceColor) cones.instanceColor.needsUpdate = true;
    cones.castShadow = true;
    group.add(trunks, cones);

    // Distant mountains ring.
    const mtnMat = track3(new THREE.MeshStandardMaterial({ color: 0x4b3a5a, roughness: 1, flatShading: true }));
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const r = 420 + rnd() * 120;
      const m = new THREE.Mesh(track3(new THREE.ConeGeometry(70 + rnd() * 80, 60 + rnd() * 90, 6)), mtnMat);
      m.position.set(cx + Math.cos(a) * r, terrain ? terrain.floor + 25 : 25, cz + Math.sin(a) * r);
      group.add(m);
    }
  } else {
    // Canyon mesas & rocks.
    const rockMat = track3(new THREE.MeshStandardMaterial({ color: 0xb4643a, roughness: 1, flatShading: true }));
    const rockGeo = track3(new THREE.DodecahedronGeometry(1, 0));
    const MAX = 260;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, MAX);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let n = 0;
    for (let tries = 0; tries < 3000 && n < MAX; tries++) {
      const [x, y] = randPoint();
      const big = rnd() < 0.25;
      const r = big ? 60 + rnd() * 140 : 8 + rnd() * 20;
      if (!free(x, y, r)) continue;
      q.setFromEuler(new THREE.Euler(rnd(), rnd() * 6, rnd()));
      const h = big ? 8 + rnd() * 30 : r * S;
      m4.compose(new THREE.Vector3(x * S, big ? h * 0.5 : h * 0.4, y * S), q, new THREE.Vector3(r * S, h, r * S * (0.7 + rnd() * 0.6)));
      rocks.setMatrixAt(n, m4);
      rocks.setColorAt(n, new THREE.Color().setHSL(0.05 + rnd() * 0.03, 0.5, 0.35 + rnd() * 0.15));
      n++;
    }
    rocks.count = n;
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    rocks.castShadow = true;
    group.add(rocks);
    // Cacti.
    const cactusMat = track3(new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.9 }));
    for (let i = 0; i < 70; i++) {
      const [x, y] = randPoint();
      if (!free(x, y, 10)) continue;
      const c = new THREE.Group();
      const trunk = new THREE.Mesh(track3(new THREE.CylinderGeometry(0.35, 0.4, 4, 8)), cactusMat);
      trunk.position.y = 2;
      c.add(trunk);
      const arm = new THREE.Mesh(track3(new THREE.CylinderGeometry(0.25, 0.25, 1.6, 8)), cactusMat);
      arm.position.set(0.6, 2.6, 0);
      c.add(arm);
      c.position.set(x * S, 0, y * S);
      c.rotation.y = rnd() * 6;
      group.add(c);
    }
    // Distant mesas ring.
    const mesaMat = track3(new THREE.MeshStandardMaterial({ color: 0xc4744a, roughness: 1, flatShading: true }));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 450 + rnd() * 100;
      const m = new THREE.Mesh(track3(new THREE.CylinderGeometry(50 + rnd() * 50, 70 + rnd() * 60, 40 + rnd() * 50, 7)), mesaMat);
      m.position.set(cx + Math.cos(a) * r, 20, cz + Math.sin(a) * r);
      group.add(m);
    }
  }

  /* --------------------------------- overpass ------------------------------ */
  if (th.env === "city") {
    const N = track.samples.length;
    let best = Math.floor(N * 0.3);
    let bestK = Infinity;
    for (let i = Math.floor(N * 0.2); i < N * 0.45; i++) {
      const k = Math.abs(track.samples[i].k);
      if (k < bestK) { bestK = k; best = i; }
    }
    const p = track.samples[best];
    const bridge = new THREE.Group();
    const concrete = track3(new THREE.MeshStandardMaterial({ color: 0x5b606b, roughness: 0.9 }));
    const span = (wallOff + 60) * S * 2;
    const deck = new THREE.Mesh(track3(new THREE.BoxGeometry(14, 1.6, span)), concrete);
    deck.position.y = 8.5;
    deck.castShadow = true;
    bridge.add(deck);
    for (const side of [1, -1]) {
      const rail = new THREE.Mesh(track3(new THREE.BoxGeometry(0.3, 1.2, span)), concrete);
      rail.position.set(side * 6.8, 9.9, 0);
      bridge.add(rail);
      const pillar = new THREE.Mesh(track3(new THREE.BoxGeometry(2.4, 8.5, 2.4)), concrete);
      pillar.position.set(0, 4.25, side * (wallOff + 25) * S);
      pillar.castShadow = true;
      bridge.add(pillar);
    }
    const signMat = track3(new THREE.MeshBasicMaterial({ map: track3(bannerTexture("PORTO NEON", "#0b2a1a", "#f5f5f5", "#22c55e")) }));
    const sign = new THREE.Mesh(track3(new THREE.PlaneGeometry(9, 1.5)), signMat);
    sign.position.set(-7.05, 8.4, 0);
    sign.rotation.y = -Math.PI / 2;
    bridge.add(sign);
    const lampMat = track3(new THREE.MeshBasicMaterial({ color: 0xffd28a }));
    for (let z = -span / 2 + 3; z < span / 2; z += 6) {
      const l = new THREE.Mesh(track3(new THREE.BoxGeometry(0.4, 0.15, 0.8)), lampMat);
      l.position.set(0, 7.65, z);
      bridge.add(l);
    }
    bridge.position.set(p.x * S, 0, p.y * S);
    bridge.rotation.y = -Math.atan2(p.ty, p.tx);
    group.add(bridge);
  }

  return {
    group,
    sun,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}


/** Mountain heightfield: the road is carved into a slope (hill on the inside, drop on the outside). */
function buildTerrain(track: BuiltTrack, wallOff: number, rnd: () => number) {
  const b = track.bounds;
  const pad = 900;
  const minX = b.minX - pad, maxX = b.maxX + pad, minY = b.minY - pad, maxY = b.maxY + pad;
  const RES = 190;
  const cxp = (b.minX + b.maxX) / 2;
  const cyp = (b.minY + b.maxY) / 2;
  const samples = track.samples;
  const N = samples.length;
  const minH = Math.min(...samples.map((p) => p.h));
  const floor = minH - 28;
  const phase = rnd() * 10;

  const heightAt = (x: number, y: number): number => {
    // Coarse + refine nearest search.
    let best = 0, bd = Infinity;
    for (let i = 0; i < N; i += 6) {
      const dx = x - samples[i].x, dy = y - samples[i].y;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    for (let o = -6; o <= 6; o++) {
      const i = (best + o + N) % N;
      const dx = x - samples[i].x, dy = y - samples[i].y;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    const p = samples[best];
    const dist = Math.sqrt(bd);
    const lat = (x - p.x) * p.nx + (y - p.y) * p.ny;
    const insideSign = (cxp - p.x) * p.nx + (cyp - p.y) * p.ny > 0 ? 1 : -1;
    const inside = Math.sign(lat) === insideSign;
    const base = p.h - 0.3;
    const e = Math.max(0, dist - (wallOff + 32)) * 0.1;
    const n = Math.sin(x * 0.0042 + phase) * Math.cos(y * 0.0037 - phase) * 5 + Math.sin(x * 0.011 + y * 0.008) * 1.6;
    const fade = Math.min(1, e / 12);
    if (inside) return Math.min(base + e * 0.75 + n * fade, base + 70);
    return Math.max(floor, base - e * 0.45 + n * fade * 0.6);
  };

  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const grass = new THREE.Color("#2c4426");
  const grass2 = new THREE.Color("#1f3320");
  const rock = new THREE.Color("#55565c");
  const heights: number[] = [];
  for (let j = 0; j <= RES; j++) {
    for (let i = 0; i <= RES; i++) {
      const x = minX + ((maxX - minX) * i) / RES;
      const y = minY + ((maxY - minY) * j) / RES;
      const h = heightAt(x, y);
      heights.push(h);
      pos.push(x * S, h, y * S);
      uv.push(i / RES, j / RES);
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < RES; j++) {
    for (let i = 0; i < RES; i++) {
      const a = j * (RES + 1) + i;
      idx.push(a, a + RES + 1, a + 1, a + 1, a + RES + 1, a + RES + 2);
    }
  }
  const cell = ((maxX - minX) / RES) * S;
  for (let j = 0; j <= RES; j++) {
    for (let i = 0; i <= RES; i++) {
      const h = heights[j * (RES + 1) + i];
      const hx = heights[j * (RES + 1) + Math.min(RES, i + 1)] - h;
      const hy = heights[Math.min(RES, j + 1) * (RES + 1) + i] - h;
      const steep = Math.min(1, Math.hypot(hx, hy) / cell / 1.1);
      const c = grass2.clone().lerp(grass, ((i * 7 + j * 13) % 10) / 10).lerp(rock, steep);
      col.push(c.r, c.g, c.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return { geometry, heightAt, floor };
}
