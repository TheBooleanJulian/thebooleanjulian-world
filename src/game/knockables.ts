// Street furniture that cars can knock over: lampposts, traffic lights, crossing beacons and overhead road signs.
// A gentle knock bends and topples a post at its foot; a hard one uproots it, throwing it into a short tumble.
// Once fallen it no longer stands and its post is out of the physics until reset(), which puts everything back up.
import * as THREE from 'three';
import type { Post, Solids } from './solids.ts';

export type KnockKind = 'lamp' | 'signal' | 'beacon' | 'sign';
/** Below this speed (m/s) a bump leaves the post standing and solid. At or above UPROOT_SPEED it is uprooted. */
export const KNOCK_SPEED = 2.2, UPROOT_SPEED = 10;
/** Vehicles are swept this far ahead (s), more than a physics step, so a fast one takes the post out before it can touch its collider. */
const CELL = 40, G = 9.81, AHEAD = 1 / 60;

export interface KnockDef {
  /** Stable across a tile being dropped and built again. */
  id: string; kind: KnockKind;
  /** Foot of the post in the world, which the fall pivots about. */
  x: number; y: number; z: number;
  /** How tall it is above its foot, for the speed it falls and tips. */
  height: number; radius?: number;
  /** Its collider(s), taken out of the physics while it is down. */
  posts?: Post[];
  /** Moves what is drawn: motion is applied to the standing world-space matrices about (x, y, z). */
  apply: (motion: THREE.Matrix4, item: KnockItem) => void;
  /** Called when it is knocked down (true) and put back up (false), for example to put its light out. */
  hide?: (hidden: boolean) => void;
}

export interface KnockItem extends KnockDef {
  state: 'standing' | 'falling' | 'resting';
  mode: 'topple' | 'uproot';
  owner: object;
  /** Offset of the foot from where it stood. */
  px: number; py: number; pz: number;
  qx: number; qy: number; qz: number; qw: number;
  vx: number; vy: number; vz: number;
  wx: number; wy: number; wz: number;
  /** Direction it was struck in, on the ground. */
  dirX: number; dirZ: number;
  /** Topple: angle from upright and the fixed hinge axis, (ax, 0, az). */
  theta: number; omega: number; ax: number; az: number;
  t: number; touched: boolean;
}

interface Rest { mode: 'topple' | 'uproot'; px: number; py: number; pz: number; qx: number; qy: number; qz: number; qw: number }

const tmpPose = new THREE.Matrix4(), tmpPivot = new THREE.Matrix4();
const identify = new THREE.Matrix4();

/** The world-space motion of an item about its standing foot. */
function pose(item: KnockItem, out: THREE.Matrix4): THREE.Matrix4 {
  const q = new THREE.Quaternion(item.qx, item.qy, item.qz, item.qw);
  out.compose(new THREE.Vector3(item.x + item.px, item.y + item.py, item.z + item.pz), q, new THREE.Vector3(1, 1, 1));
  out.multiply(tmpPivot.makeTranslation(-item.x, -item.y, -item.z));
  return out;
}

function upY(qx: number, qy: number, qz: number, qw: number): number {
  return 1 - 2 * (qx * qx + qz * qz);
}

/** Makes a resting post lie on its side, even if it was still standing when time ran out. */
function layFlat(item: KnockItem, r: number) {
  const ax = item.dirZ, az = -item.dirX, half = Math.PI / 2, s = Math.sin(half / 2);
  item.qx = ax * s; item.qy = 0; item.qz = az * s; item.qw = Math.cos(half / 2);
  item.py = r;
  item.vx = item.vy = item.vz = item.wx = item.wy = item.wz = 0;
}

export class Knockables {
  /** Where knocked posts are taken out of the physics; set by the game. */
  solids: Solids | null = null;
  private owners = new Map<object, Set<string>>();
  private live = new Map<string, KnockItem>();
  private rest = new Map<string, Rest>();
  private cells = new Map<string, KnockItem[]>();
  private moved = new Set<KnockItem>();

  private cell(x: number, z: number) { return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; }
  /** Where it stands on the ground: each upright, as a sign over the road has one on either side and nothing in the middle. */
  private feet(item: KnockItem): { x: number; z: number }[] { return item.posts?.length ? item.posts : [item]; }
  private put(item: KnockItem) { for (const p of this.feet(item)) { const k = this.cell(p.x, p.z); let c = this.cells.get(k); if (!c) this.cells.set(k, (c = [])); if (!c.includes(item)) c.push(item); } }
  private take(item: KnockItem) { for (const p of this.feet(item)) { const k = this.cell(p.x, p.z), c = this.cells.get(k); if (!c) continue; const i = c.indexOf(item); if (i >= 0) c.splice(i, 1); if (!c.length) this.cells.delete(k); } }

  /** Lists the knockable furniture `owner` draws, in place of anything it registered before. */
  register(owner: object, defs: KnockDef[]) {
    if (this.owners.has(owner)) this.drop(owner);
    const ids = new Set<string>();
    for (const def of defs) {
      const saved = this.rest.get(def.id);
      const item: KnockItem = { ...def, owner, state: saved ? 'resting' : 'standing', mode: saved?.mode ?? 'topple', px: saved?.px ?? 0, py: saved?.py ?? 0, pz: saved?.pz ?? 0, qx: saved?.qx ?? 0, qy: saved?.qy ?? 0, qz: saved?.qz ?? 0, qw: saved?.qw ?? 1, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, dirX: 0, dirZ: 1, theta: 0, omega: 0, ax: 1, az: 0, t: 0, touched: false };
      ids.add(def.id); this.live.set(def.id, item); this.put(item);
      if (saved) { def.hide?.(true); def.apply(pose(item, tmpPose).clone(), item); }
    }
    this.owners.set(owner, ids);
  }

  /** Forgets what `owner` drew. A post already knocked down stays down where it is built again. */
  drop(owner: object) {
    const ids = this.owners.get(owner); if (!ids) return;
    for (const id of ids) {
      const item = this.live.get(id); if (!item) continue;
      /* Caught in mid-fall: it is lying down by the time it is seen again. */ while (item.state === 'falling') this.step(item, 1 / 120);
      this.moved.delete(item);
      if (item.state !== 'standing') this.rest.set(id, { mode: item.mode, px: item.px, py: item.py, pz: item.pz, qx: item.qx, qy: item.qy, qz: item.qz, qw: item.qw });
      this.take(item); this.live.delete(id);
    }
    this.owners.delete(owner);
  }

  /** True while the item is down (falling or resting). */
  isDown(id: string) { const s = this.live.get(id)?.state; return s === 'falling' || s === 'resting'; }
  get(id: string) { return this.live.get(id); }
  get down() { let n = 0; for (const i of this.live.values()) if (i.state !== 'standing') n++; return n; }
  get active() { return this.moved.size; }

  /** Knocks the item down from a blow with velocity (vx, vz). Returns false if it was already down or the blow too soft. */
  strike(id: string, vx: number, vz: number): boolean {
    const item = this.live.get(id); if (!item || item.state !== 'standing') return false;
    const speed = Math.hypot(vx, vz); if (speed < KNOCK_SPEED) return false;
    const dirX = vx / speed, dirZ = vz / speed;
    item.dirX = dirX; item.dirZ = dirZ; item.t = 0; item.touched = false; item.mode = speed >= UPROOT_SPEED ? 'uproot' : 'topple';
    if (item.mode === 'uproot') {
      const spin = Math.min(14, speed * 0.5 + 2) * (1 + ((item.id.length * 17) % 5) * 0.08);
      item.px = item.py = item.pz = 0; item.qx = item.qy = item.qz = 0; item.qw = 1;
      item.vx = dirX * Math.min(16, speed * 0.45 + 1.5); item.vz = dirZ * Math.min(16, speed * 0.45 + 1.5); item.vy = Math.min(6, 1.4 + speed * 0.08);
      item.ax = dirZ; item.az = -dirX; item.theta = 0; item.omega = 0;
      item.wx = dirZ * spin; item.wy = (((item.x * 31 + item.z * 17) % 7) - 3) * 0.35; item.wz = -dirX * spin;
    } else {
      item.ax = dirZ; item.az = -dirX; item.theta = 0.02; item.omega = Math.min(3.2, 0.7 + speed * 0.4);
      item.px = item.py = item.pz = 0; item.qx = item.qy = item.qz = 0; item.qw = 1; item.vx = item.vy = item.vz = item.wx = item.wy = item.wz = 0;
    }
    item.state = 'falling';
    for (const p of item.posts ?? []) this.solids?.remove(p);
    item.hide?.(true);
    this.moved.add(item); this.write(item);
    return true;
  }

  /** Checks a vehicle's footprint against every standing post near it. Returns how many were knocked down. */
  strikeBox(x: number, z: number, y: number, yaw: number, length: number, width: number, vx: number, vz: number): number {
    const speed = Math.hypot(vx, vz); if (speed < KNOCK_SPEED || !this.cells.size) return 0;
    const reach = Math.hypot(length / 2, width / 2) + 1 + speed * AHEAD, x0 = Math.floor((x - reach) / CELL), x1 = Math.floor((x + reach) / CELL), z0 = Math.floor((z - reach) / CELL), z1 = Math.floor((z + reach) / CELL);
    const c = Math.cos(yaw), s = Math.sin(yaw), across = Math.abs(vx * c - vz * s) * AHEAD, along = Math.abs(vx * s + vz * c) * AHEAD; let hits = 0;
    for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) {
      const list = this.cells.get(`${a},${b}`); if (!list) continue;
      for (const item of list) {
        if (item.state !== 'standing' || Math.abs(item.y - y) > 3) continue;
        const r = (item.radius ?? 0.15) + 0.08;
        for (const p of this.feet(item)) {
          const dx = p.x - x, dz = p.z - z, lx = dx * c - dz * s, lz = -dx * s - dz * c;
          if (Math.abs(lx) <= width / 2 + r + across && Math.abs(lz) <= length / 2 + r + along && this.strike(item.id, vx, vz)) { hits++; break; }
        }
      }
    }
    return hits;
  }

  private write(item: KnockItem) { item.apply(pose(item, tmpPose), item); }

  /** Advances everything that is falling; calls apply() for each one that moved. */
  update(dt: number) {
    if (dt <= 0 || !this.moved.size) return;
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
    for (const item of this.moved) {
      for (let s = 0; s < steps && item.state === 'falling'; s++) this.step(item, h);
      this.write(item);
      if (item.state === 'resting') { this.moved.delete(item); this.rest.set(item.id, { mode: item.mode, px: item.px, py: item.py, pz: item.pz, qx: item.qx, qy: item.qy, qz: item.qz, qw: item.qw }); }
    }
  }

  private step(item: KnockItem, h: number) {
    item.t += h;
    if (item.mode === 'topple') {
      item.omega += ((3 * G / (2 * Math.max(1, item.height))) * Math.sin(item.theta) - 0.9 * item.omega) * h;
      item.theta += item.omega * h;
      if (item.theta >= Math.PI / 2) { item.theta = Math.PI / 2; item.omega = item.omega > 0.7 ? -item.omega * 0.16 : 0; }
      const half = item.theta / 2, s = Math.sin(half), r = item.radius ?? 0.15;
      item.qx = item.ax * s; item.qy = 0; item.qz = item.az * s; item.qw = Math.cos(half);
      item.px = 0; item.py = r * Math.sin(item.theta); item.pz = 0;
      if ((item.theta >= Math.PI / 2 - 1e-4 && Math.abs(item.omega) < 0.35) || item.t > 7) { if (item.theta < Math.PI / 2 - 1e-4) { item.theta = Math.PI / 2; const hf = item.theta / 2, sn = Math.sin(hf); item.qx = item.ax * sn; item.qy = 0; item.qz = item.az * sn; item.qw = Math.cos(hf); item.py = item.radius ?? 0.15; } item.state = 'resting'; item.omega = 0; item.vx = item.vy = item.vz = item.wx = item.wy = item.wz = 0; }
      return;
    }
    // Uprooted: a free tumble on the ground, with the posts tipping over if they land on a foot.
    item.vy -= G * h; item.px += item.vx * h; item.py += item.vy * h; item.pz += item.vz * h;
    const { qx, qy, qz, qw, wx, wy, wz } = item;
    item.qx = qx + 0.5 * h * (wx * qw + wy * qz - wz * qy);
    item.qy = qy + 0.5 * h * (wy * qw + wz * qx - wx * qz);
    item.qz = qz + 0.5 * h * (wz * qw + wx * qy - wy * qx);
    item.qw = qw + 0.5 * h * (-wx * qx - wy * qy - wz * qz);
    const len = Math.hypot(item.qx, item.qy, item.qz, item.qw) || 1; item.qx /= len; item.qy /= len; item.qz /= len; item.qw /= len;
    const air = Math.exp(-0.22 * h); item.vx *= air; item.vz *= air; item.wx *= air; item.wy *= air; item.wz *= air;
    const uy = upY(item.qx, item.qy, item.qz, item.qw), r = item.radius ?? 0.15, floorY = item.y + r;
    const footY = item.y + item.py, topY = footY + uy * item.height, low = Math.min(footY, topY);
    const touching = low < floorY;
    if (touching) {
      item.py += floorY - low; item.touched = true;
      const foot = footY <= topY;
      if (item.vy < -0.5) item.vy = -item.vy * (foot ? 0.22 : 0.3); else if (item.vy < 0) item.vy = 0;
      const fr = Math.exp(-(foot ? 6 : 3) * h); item.vx *= fr; item.vz *= fr;
      const df = Math.exp(-(foot ? 4 : 2.5) * h); item.wx *= df; item.wy *= df; item.wz *= df;
      if (Math.abs(uy) > 0.05) { const k = 11 * uy * h; item.wx += item.dirZ * k; item.wz += -item.dirX * k; }
    }
    const speed = Math.hypot(item.vx, item.vy, item.vz), spin = Math.hypot(item.wx, item.wy, item.wz);
    const lying = Math.abs(uy) < 0.35;
    if ((item.touched && lying && speed < 0.3 && spin < 0.6) || item.t > 7) {
      item.vx = item.vy = item.vz = item.wx = item.wy = item.wz = 0;
      if (!lying) layFlat(item, r);
      item.state = 'resting';
    }
  }

  /** Puts every knocked post back up and makes it solid again. */
  reset() {
    for (const item of this.live.values()) {
      item.state = 'standing'; item.mode = 'topple'; item.px = item.py = item.pz = 0; item.qx = item.qy = item.qz = 0; item.qw = 1; item.vx = item.vy = item.vz = item.wx = item.wy = item.wz = 0; item.theta = item.omega = 0; item.t = 0; item.touched = false;
      item.apply(identify, item); item.hide?.(false);
    }
    this.moved.clear(); this.rest.clear(); this.solids?.restore();
  }
}
