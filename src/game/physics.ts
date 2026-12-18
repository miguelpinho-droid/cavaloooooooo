import type { CarStats, InputState } from "./types";

/**
 * FR-Legends-inspired drift handling — tuned for control.
 *
 * Bicycle model (front/rear axle) with saturating tires, a rear traction
 * circle (throttle → power oversteer) and weight transfer, plus several
 * driver aids that make drifting predictable:
 *  - smoothed digital steering (no keyboard snaps),
 *  - auto-countersteer (front wheels follow the travel direction),
 *  - yaw + slip-rate damping (no tank-slappers),
 *  - progressive angle limiter (depends on the steering-angle kit),
 *  - handbrake = drift initiator: a controlled "flick" instead of a lock-up,
 *  - momentum assist: throttle holds speed while sliding.
 * Units: px (1 px = 0.1 m), per-unit-mass accelerations.
 */

export const G = 98;
const FRONT = 13;
const REAR = 13;
const WHEELBASE = FRONT + REAR;
const TIRE_K = 3.45;

export interface CarPhys {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  yaw: number;
  steer: number;
  /** Smoothed steering input (-1..1). */
  steerIn: number;
  /** Smoothed handbrake (0..1). */
  hb: number;
  throttle: number;
  brake: number;
  ax: number;
  prevBeta: number;
  fwd: number;
  speed: number;
  beta: number;
  slipDeg: number;
  drifting: boolean;
  wheelspin: boolean;
}

export interface SurfaceInfo {
  grip: number;
  drag: number;
  /** Extra longitudinal acceleration (e.g. gravity on slopes), px/s². */
  slopeAccel?: number;
  /** Steering sensitivity multiplier (settings). */
  steerMul?: number;
  /** Drive multiplier from the gearbox (0 while shifting / on the limiter). */
  driveMul?: number;
  tractionControl?: "off" | "sport" | "street";
  countersteer?: boolean;
}

export function makeCar(x: number, y: number, angle: number): CarPhys {
  return {
    x, y, angle, vx: 0, vy: 0, yaw: 0, steer: 0, steerIn: 0, hb: 0, throttle: 0, brake: 0, ax: 0, prevBeta: 0,
    fwd: 0, speed: 0, beta: 0, slipDeg: 0, drifting: false, wheelspin: false,
  };
}

export function topSpeed(s: CarStats): number {
  let u = 500;
  for (let i = 0; i < 30; i++) u = Math.cbrt(Math.max(1, s.power - 6 * u) / s.drag);
  return u;
}

/** Max body slip angle allowed before the limiter pushes back (rad). */
export function angleLimit(s: CarStats): number {
  return 0.55 + s.steerLock * 0.42;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function stepCar(c: CarPhys, inp: InputState, st: CarStats, surf: SurfaceInfo, dt: number): void {
  const hx = Math.cos(c.angle);
  const hy = Math.sin(c.angle);
  let u = c.vx * hx + c.vy * hy;
  let v = c.vx * -hy + c.vy * hx;
  const speed = Math.hypot(u, v);

  c.throttle += ((inp.throttle ? 1 : 0) - c.throttle) * (1 - Math.exp(-8 * dt));
  c.brake += ((inp.brake ? 1 : 0) - c.brake) * (1 - Math.exp(-20 * dt));
  const beta = speed > 25 ? Math.atan2(v, Math.abs(u)) : 0;
  const absBeta = Math.abs(beta);
  const sliding = clamp((absBeta - 0.07) / 0.28, 0, 1);

  /* ------------------------------ inputs ------------------------------ */
  const rawSteer = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  const sm = surf.steerMul ?? 1;
  const sRate = (rawSteer === 0 ? 9 : Math.sign(rawSteer) !== Math.sign(c.steerIn) ? 12 : 6.5) * sm;
  c.steerIn += clamp(rawSteer - c.steerIn, -sRate * dt, sRate * dt);

  const hbPrev = c.hb;
  c.hb += ((inp.handbrake ? 1 : 0) - c.hb) * (1 - Math.exp(-(inp.handbrake ? 9 : 3) * dt));

  /* ------------------------------ steering ---------------------------- */
  // Speed-sensitive steering: generous at low speed, capped near the tire's optimal slip at speed.
  const uf = Math.max(40, u);
  const gripSteer = Math.min(0.55 / (1 + Math.max(0, u) / 300), Math.atan((WHEELBASE * 200) / (uf * uf)) + 0.1) * (0.85 + 0.15 * sm);
  // Extra steering while sliding is capped: the angle kit adds countersteer range, not over-rotation.
  // (Cap um pouco maior + resposta mais rápida = carro menos “duro” pra corrigir o drift.)
  const inputMax = gripSteer + (Math.min(st.steerLock * 0.78, 0.62) - gripSteer) * sliding;
  const countersteerGain = surf.countersteer === false ? 0 : 0.78;
  let target = c.steerIn * inputMax + (u > 30 ? beta * countersteerGain : 0);
  target = clamp(target, -st.steerLock, st.steerLock);
  const rate = 12 + sliding * 5;
  c.steer += clamp(target - c.steer, -rate * dt, rate * dt);

  /* ------------------------- loads & grip limits ---------------------- */
  const transfer = st.transfer * clamp(c.ax, -160, 160) * 0.22;
  const nF = Math.max(5, G * 0.5 - transfer);
  const nR = Math.max(5, G * 0.5 + transfer);
  const lateralLoad = clamp(Math.abs(u * c.yaw) / 220, 0, 0.2);
  const df = st.downforce * Math.min(1.6, (Math.max(0, u) / 560) ** 2);
  const fMaxF = st.gripF * surf.grip * nF * (1 - lateralLoad * 0.28);
  let fMaxR = st.gripR * surf.grip * nR * (1 + df) * (1 - lateralLoad * 0.18);
  // Handbrake is a brief rear-axle release, not a full stop: cap the grip
  // reduction and deceleration so an initiation keeps forward momentum.
  const handbrakeRelease = clamp((1 - st.handbrake) * 0.58, 0, 0.58);
  fMaxR *= 1 - c.hb * handbrakeRelease;
  // Progressive rear-grip fade under lateral load lets throttle sustain a slide
  // instead of the rear tires snapping back into a rigid grip state.
  // Keep steady-state rear grip; loose traction should come from actual wheelspin,
  // handbrake or throttle demand, not from simply having any slip angle.

  /* ---------------------------- longitudinal -------------------------- */
  const arQ = u > 30 ? Math.atan2(v - REAR * c.yaw, u) : 0;
  const rearSlide = clamp((Math.abs(arQ) - 0.1) / 0.3, 0, 1);
  let drive = 0;
  if (c.throttle > 0.02) {
    drive = (Math.min(st.power / Math.max(Math.abs(u), 40), st.torque) * c.throttle) / st.weight;
    // A freer differential costs only a little drive under slide; don't make
    // initiation bog the engine. Locked/LSD setups retain more wheel torque.
    drive *= 1 - (1 - st.diffSlide) * rearSlide * 0.18;
    drive *= surf.driveMul ?? 1;
  }
  const tc = surf.tractionControl ?? "off";
  // Power oversteer: high throttle relative to rear grip progressively loosens the rear axle.
  const torqueLoad = drive / Math.max(1, fMaxR);
  const powerSlide = c.throttle * clamp((torqueLoad - 0.78) * 0.45, 0, 0.26) * (tc === "off" ? 1 : 0.7);
  fMaxR *= 1 - powerSlide;
  const wheelspinDemand = drive > fMaxR * 1.02;
  if (tc !== "off" && c.hb < 0.45 && drive > fMaxR) {
    const excess = drive / Math.max(1, fMaxR) - 1;
    const intervention = tc === "street" ? 1.8 : 0.55;
    drive /= 1 + excess * intervention;
  }
  let reverse = 0;
  let brake = 0;
  if (c.brake > 0.02) {
    if (u > 15) brake = st.brake * c.brake;
    else reverse = -48 * c.brake;
  }
  // Handbrake breaks rear grip first; it should initiate rotation, not stop the whole car.
  if (u > 5) brake += 1.15 * c.hb;

  // Smooth traction circle: the rear never loses all side grip at once (no snap).
  // Piso de agarre traseiro um pouco maior: segura a linha do drift sem “lavar”
  // o carro pro guarda-rail, mas continua permitindo o ângulo.
  c.wheelspin = wheelspinDemand && tc === "off";
  const fxRear = tc === "off" ? Math.min(drive, fMaxR * 1.35) : Math.min(drive, fMaxR * 0.98);
  const latFloor = tc === "off" ? 0.14 : 0.38;
  const latCapR = Math.max(fMaxR * latFloor, Math.sqrt(Math.max(0, fMaxR * fMaxR - Math.min(fxRear, fMaxR) ** 2)));
  const latCapF = Math.sqrt(Math.max(fMaxF * fMaxF * 0.15, fMaxF * fMaxF - (brake * 0.55) ** 2));
  const resist = st.drag * u * Math.abs(u) + 6 * Math.sign(u) + surf.drag * u;
  const brakeDir = u > 0 ? 1 : 0;
  const slopeA = surf.slopeAccel ?? 0;

  /* ------------------------------ dynamics ---------------------------- */
  const uu = Math.max(Math.abs(u), 30);
  const af = Math.atan2(v + FRONT * c.yaw, uu) - c.steer;
  const ar = Math.atan2(v - REAR * c.yaw, uu);
  const fyF = -latCapF * Math.tanh(TIRE_K * af);
  const fyR = -latCapR * Math.tanh(TIRE_K * 0.78 * ar);
  const cosS = Math.cos(c.steer);
  const sinS = Math.sin(c.steer);
  const inertia = 185 * (0.6 + 0.4 * st.weight);

  // Momentum assist: throttle keeps the slide alive instead of scrubbing speed.
  // Small momentum help + tyre scrub: sliding bleeds speed so the car tightens its line.
  const momentum = 4 * c.throttle * sliding;
  // Sliding scrubs some speed for weight/tyre feel, but must not stall a healthy drift.
  const scrub = 0.07 * sliding * Math.max(0, u);

  let axL = fxRear + reverse + momentum - scrub + slopeA - fyF * sinS - brake * brakeDir - resist + v * c.yaw;
  let ayL = fyF * cosS + fyR - u * c.yaw;
  let yawAcc = (FRONT * fyF * cosS - REAR * fyR) / inertia - (0.48 + 0.48 * sliding) * c.yaw;

  // Slip-rate damping: resist the slide angle growing/collapsing too fast.
  const dBeta = (beta - c.prevBeta) / Math.max(dt, 1e-4);
  c.prevBeta = beta;
  if (absBeta > 0.15 && speed > 60) yawAcc += 2.2 * clamp(dBeta, -4.5, 4.5);

  // Progressive angle limiter.
  const lim = angleLimit(st);
  if (absBeta > lim - 0.25) {
    const over = absBeta - (lim - 0.25);
    yawAcc += (9 * over + (absBeta > lim ? 48 * (absBeta - lim) : 0)) * Math.sign(beta);
    if (absBeta > lim && c.yaw * -Math.sign(beta) > 0) c.yaw *= Math.exp(-7 * dt);
  }

  // Handbrake flick: a controlled rotation kick when the handbrake is pulled at speed.
  if (c.hb > 0.5 && hbPrev <= 0.5 && speed > 65) {
    const dir = c.steerIn !== 0 ? Math.sign(c.steerIn) : Math.sign(c.yaw);
    if (dir !== 0) c.yaw += dir * 0.16 * clamp(1 - absBeta / 0.6, 0, 1);
  }
  if (c.hb > 0.3) c.yaw = clamp(c.yaw, -2.4, 2.4);

  const w = clamp((Math.abs(u) - 22) / 30, 0, 1);
  if (w < 1) {
    const kinYaw = (u * Math.tan(c.steer)) / WHEELBASE;
    c.yaw = c.yaw * w + kinYaw * (1 - w);
    yawAcc *= w;
    ayL = ayL * w - v * 6 * (1 - w);
    axL = axL * w + (fxRear + reverse + slopeA - brake * brakeDir - resist) * (1 - w);
  }

  u += axL * dt;
  if (brakeDir && u < 0 && (inp.brake || slopeA >= 0)) u = 0;

  u = clamp(u, -110, 2000);
  v += ayL * dt;
  c.yaw += yawAcc * dt;
  c.angle += c.yaw * dt;
  c.ax += (axL - slopeA - c.ax) * (1 - Math.exp(-8 * dt));

  const nhx = Math.cos(c.angle);
  const nhy = Math.sin(c.angle);
  c.vx = nhx * u - nhy * v;
  c.vy = nhy * u + nhx * v;
  c.x += c.vx * dt;
  c.y += c.vy * dt;

  c.fwd = u;
  c.speed = Math.hypot(u, v);
  c.beta = c.speed > 25 ? Math.atan2(v, Math.abs(u)) : 0;
  c.slipDeg = (Math.abs(c.beta) * 180) / Math.PI;
  c.drifting = c.speed > 40 && c.slipDeg > 8;
}
