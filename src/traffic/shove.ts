/**
 * Being shoved by a boosted hit: the vehicle is thrown off its path, tumbles or rolls, skids and
 * comes to rest. This is the pure state machine behind it, with no Rapier or three.js in it, so the
 * traffic can run it for every vehicle and the tests can step it on its own. Metres, seconds, radians.
 */

/** What the vehicle that was hit is, for the shove: its weight and size, and how it should fall. */
export interface ShoveTarget {
  /** Kerb weight in kg (KINDS.mass / RIDERS.mass). */
  mass: number;
  length: number; width: number; height: number;
  /** A motorcycle, bicycle or e-scooter: it falls on its side rather than rolling on four wheels. */
  twoWheel: boolean;
  /** A lorry or bus: heavy, so it rocks and skids instead of tumbling over. */
  heavy: boolean;
}

/** The blow: how fast the player was going, which way it pushed, and where on the target it landed. */
export interface ShoveHit {
  /** Player's speed relative to the target at the blow, in m/s. */
  speed: number;
  /** Direction the target is pushed in (world x, z); need not be unit length. */
  x: number; z: number;
  /** Target's heading when hit: forward is (-sin yaw, -cos yaw). */
  yaw: number;
  /** Where the blow landed across the target: -1 its left side, +1 its right, 0 square on. */
  side: number;
  /** Player's mass in kg. */
  playerMass?: number;
}

/** Where the vehicle starts off, before the state machine takes over. */
export interface ShovePose {
  x: number; z: number; yaw: number; pitch: number; roll: number;
  /** Height of the road under it, in metres. */
  ground?: number;
  /** How fast it was already going (m/s): the blow adds to this. */
  vx?: number; vz?: number;
}

export interface ShoveImpulse {
  vx: number; vz: number; vy: number;
  yawRate: number; pitchRate: number; rollRate: number;
  /** 0..1, for how hard the blow was taken. */
  power: number;
  /** Which way it goes over. */
  fall: 1 | -1;
}

export type ShovePhase = 'tumble' | 'skid' | 'rest';

export interface ShoveState extends ShoveImpulse {
  phase: ShovePhase;
  x: number; z: number; yaw: number; pitch: number; roll: number;
  /** Height above the road while airborne. */
  lift: number;
  /** Height of the road under it. */
  ground: number;
  /** Seconds since the blow, and seconds it has lain at rest. */
  age: number; rest: number;
  twoWheel: boolean; heavy: boolean;
  /** The roll it settles at: 0 upright, ±π/2 on its side, π on its roof. */
  restRoll: number;
}

/** The numbers that make a boosted hit punchy without launching anything into orbit. */
export const SHOVE = {
  /** A boosted player car is about 1290 kg. */
  playerMass: 1290,
  /** Caps on the speed a blow adds (m/s) and the spin it gives (rad/s). */
  maxSpeed: 14.5, maxHeavySpeed: 6.5, maxBikeSpeed: 11.5,
  maxLift: 4.5, maxBikeLift: 3.2,
  maxSpin: 5,
  /** Cap on a shoved vehicle's whole speed (m/s): what it was already doing plus the blow, and whatever pushes it on afterwards. */
  maxTotal: 34,
  /** Seconds a wreck near the player waits before it is taken away anyway, and how near that is (m). */
  linger: 10, near: 60,
  /** Seconds after which a shove is over whatever it is doing. */
  maxAge: 25,
  gravity: 9.81,
  /** Seconds a shoved vehicle lies at rest before it recovers or is removed. */
  restTime: 2,
  restSpeed: 0.3,
  /** How close to 0 roll/pitch must be to count as upright. */
  upright: 0.35,
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** An angle in (-π, π]. */
export const wrapAngle = (a: number): number => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
/** Shortest signed way from a to b. */
const angleDiff = (b: number, a: number) => wrapAngle(b - a);

/**
 * The impulse a boosted hit gives a vehicle. Heavier vehicles take less: a car or van is thrown well,
 * a lorry or bus only rocks and skids, a two-wheeler is thrown down on its side. All speeds are capped.
 */
export function shoveImpulse(t: ShoveTarget, h: ShoveHit): ShoveImpulse {
  const speed = clamp(h.speed, 0, 90), power = clamp(0.45 + speed / 55, 0.5, 1.4);
  const playerMass = h.playerMass ?? SHOVE.playerMass;
  // A lorry or bus takes a share that falls faster with weight, and each kind then has its own lower cap.
  const share = clamp((playerMass / SHOVE.playerMass) * (1400 / t.mass) ** 0.6, 0.2, 1.5);
  let px = h.x, pz = h.z, pl = Math.hypot(px, pz);
  if (!(pl > 1e-6)) { const fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw); px = fx; pz = fz; pl = 1; }
  px /= pl; pz /= pl;
  const fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw), rx = -fz, rz = fx; // right of the target
  const along = px * fx + pz * fz, across = px * rx + pz * rz, side = clamp(h.side, -1, 1);
  const push = (3 + speed * 0.17) * power * share * (t.twoWheel ? 1.05 : 1);
  // A little forward drift even in a square side hit, so it is thrown sideways and forwards.
  const ahead = along + (Math.abs(along) < 0.35 ? 0.3 : 0), sideways = across * 1.15;
  let vx = fx * push * ahead + rx * push * sideways, vz = fz * push * ahead + rz * push * sideways;
  const cap = t.heavy ? SHOVE.maxHeavySpeed : t.twoWheel ? SHOVE.maxBikeSpeed : clamp(SHOVE.maxSpeed * share, 7, SHOVE.maxSpeed);
  const hv = Math.hypot(vx, vz); if (hv > cap) { const k = cap / hv; vx *= k; vz *= k; }
  const liftFactor = t.heavy ? 0.08 : t.twoWheel ? 0.45 : 1;
  const vy = clamp((0.9 + speed * 0.055) * power * share * liftFactor, 0, t.heavy ? 0.6 : t.twoWheel ? SHOVE.maxBikeLift : SHOVE.maxLift);
  const fall = (side !== 0 ? Math.sign(side) : across !== 0 ? Math.sign(across) : 1) as 1 | -1;
  const tumble = t.heavy ? 0.4 : t.twoWheel ? 0.65 : 1;
  const spin = side !== 0 ? -side : (across !== 0 ? -Math.sign(across) : 0.35);
  const yawRate = clamp(spin * (1.6 + speed * 0.06) * power * tumble * (t.heavy ? 1.3 : 1), -SHOVE.maxSpin, SHOVE.maxSpin);
  const rollRate = clamp(fall * (t.twoWheel ? 2.6 + speed * 0.05 : 0.25 + Math.abs(across) * 1.7 + Math.abs(side) * 0.9) * power * share * (t.heavy ? 0.55 : 1.35), -SHOVE.maxSpin, SHOVE.maxSpin);
  const pitchRate = clamp(-along * (1.2 + speed * 0.05) * power * (t.heavy ? 0.4 : 1) * (t.twoWheel ? 0.5 : 1), -SHOVE.maxSpin, SHOVE.maxSpin);
  return { vx, vz, vy, yawRate, pitchRate, rollRate, power, fall };
}

/** Keeps a shoved vehicle's speed over the road under the cap. */
export function capSpeed(s: { vx: number; vz: number }): void {
  const v = Math.hypot(s.vx, s.vz);
  if (!Number.isFinite(v)) { s.vx = s.vz = 0; } else if (v > SHOVE.maxTotal) { const k = SHOVE.maxTotal / v; s.vx *= k; s.vz *= k; }
}

/** Starts the state machine from an impulse and where the vehicle was when it was hit. */
export function beginShove(t: ShoveTarget, hit: ShoveHit, pose: ShovePose): ShoveState {
  const impulse = shoveImpulse(t, hit); impulse.vx += pose.vx ?? 0; impulse.vz += pose.vz ?? 0; capSpeed(impulse);
  return {
    ...impulse, phase: impulse.vy > 0.4 ? 'tumble' : 'skid',
    x: pose.x, z: pose.z, yaw: pose.yaw, pitch: pose.pitch, roll: pose.roll, lift: 0, ground: pose.ground ?? 0,
    age: 0, rest: 0, twoWheel: t.twoWheel, heavy: t.heavy,
    restRoll: t.twoWheel && !t.heavy ? impulse.fall * Math.PI / 2 : 0,
  };
}

/** The stable roll the vehicle is nearest: 0 upright, ±π/2 on its side, π on its roof. Heavy ones stay on their wheels. */
export function settleRoll(s: Pick<ShoveState, 'roll' | 'twoWheel' | 'heavy' | 'fall'>): number {
  if (s.heavy) return 0;
  if (s.twoWheel) return s.fall * Math.PI / 2;
  const r = wrapAngle(s.roll), a = Math.abs(r);
  if (a < 0.9) return 0; // nearly on its wheels: rocks back onto them
  if (a > Math.PI - 0.7) return Math.PI; // on its roof
  return Math.sign(r) * Math.PI / 2; // on its side
}

/** Whether a vehicle that has come to rest is back on its wheels. */
export const shoveUpright = (s: Pick<ShoveState, 'phase' | 'restRoll'>): boolean => s.phase === 'rest' && s.restRoll === 0;

/** One step of the shove: flight, skid, then lying at rest. It does not remove or recover anything itself. */
export function stepShove(s: ShoveState, dt: number): void {
  if (dt <= 0) return;
  s.age += dt;
  if (s.phase === 'rest') { s.rest += dt; return; }
  if (s.phase === 'tumble') {
    s.vy -= SHOVE.gravity * dt; s.lift += s.vy * dt;
    s.x += s.vx * dt; s.z += s.vz * dt;
    s.yaw += s.yawRate * dt; s.pitch = wrapAngle(s.pitch + s.pitchRate * dt); s.roll = wrapAngle(s.roll + s.rollRate * dt);
    const drag = Math.exp(-0.12 * dt); s.vx *= drag; s.vz *= drag;
    if (s.lift <= 0) {
      s.lift = 0;
      if (s.vy < -2.0) s.vy = -s.vy * 0.22; // one small bounce, still tumbling
      else { s.vy = 0; s.phase = 'skid'; s.rollRate *= 0.45; s.pitchRate *= 0.45; s.yawRate *= 0.6; }
    }
    return;
  }
  // On the road: skid to a stop while the body rocks or settles onto its nearest stable side.
  s.lift = 0; s.vy = 0;
  s.x += s.vx * dt; s.z += s.vz * dt;
  const decel = s.twoWheel ? 6 : s.heavy ? 4 : 5.5, speed = Math.hypot(s.vx, s.vz), next = Math.max(0, speed - decel * dt);
  if (speed > 1e-6) { const k = next / speed; s.vx *= k; s.vz *= k; }
  const target = settleRoll(s), k = s.heavy ? 30 : 26, c = s.heavy ? 11.5 : 11;
  s.rollRate += (k * angleDiff(target, s.roll) - c * s.rollRate) * dt;
  s.pitchRate += (k * angleDiff(0, s.pitch) - c * s.pitchRate) * dt;
  s.yawRate *= Math.exp(-2.2 * dt);
  s.yaw += s.yawRate * dt; s.pitch = wrapAngle(s.pitch + s.pitchRate * dt); s.roll = wrapAngle(s.roll + s.rollRate * dt);
  const turning = Math.abs(s.yawRate) + Math.abs(s.pitchRate) + Math.abs(s.rollRate);
  if (Math.hypot(s.vx, s.vz) < SHOVE.restSpeed && turning < 0.35 && Math.abs(angleDiff(target, s.roll)) < 0.04 && Math.abs(angleDiff(0, s.pitch)) < 0.04) {
    s.vx = s.vz = 0; s.yawRate = s.pitchRate = s.rollRate = 0;
    s.roll = target; s.pitch = 0; s.restRoll = target; s.phase = 'rest'; s.rest = 0;
  }
}

/**
 * How far the body's origin must be lifted so that a rotated body (Euler order YXZ: pitch, yaw, roll,
 * as the fleet draws it) rests on the road instead of sinking a corner through it.
 */
export function groundClearance(pitch: number, roll: number, width: number, length: number, height: number): number {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  // Lowest local y of a box spanning x ±width/2, y 0..height, z ±length/2 under RotX(pitch) * RotZ(roll).
  const lowest = -Math.abs(sr * cp) * width / 2 - Math.abs(sp) * length / 2 + Math.min(0, cr * cp * height);
  return Math.max(0, -lowest);
}

/** Quaternion of Euler angles in YXZ order, matching THREE.Euler(pitch, yaw, roll, 'YXZ'). */
export function eulerQuaternion(pitch: number, yaw: number, roll: number): { x: number; y: number; z: number; w: number } {
  const c1 = Math.cos(pitch / 2), c2 = Math.cos(yaw / 2), c3 = Math.cos(roll / 2), s1 = Math.sin(pitch / 2), s2 = Math.sin(yaw / 2), s3 = Math.sin(roll / 2);
  return { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 - s1 * s2 * c3, w: c1 * c2 * c3 + s1 * s2 * s3 };
}
