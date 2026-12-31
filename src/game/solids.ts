// What a car can hit beside the road: trees, lamps, posts, shelters, pillars and stairs. Each thing that draws them lists where they stand; here the ones near the car are made solid,
// and let go again behind it. A post with a stable `key` can be knocked down: its collider goes until restore() puts it back.
import type RAPIER from '@dimforge/rapier3d-compat';
import { GROUP } from '../roads/collision.ts';

/** An upright post: foot at y, `tall` metres high. With `long`, a block instead: r deep and long wide, turned by yaw. */
export interface Post { x: number; y: number; z: number; r: number; tall: number; long?: number; yaw?: number; /** Stable name for a post that can be knocked down. */ key?: string }
/** A shape of its own, such as a footbridge with its stairs: corner points and triangles. */
export interface Shape { /** To drive on, rather than a wall. */ floor?: boolean; x: number; z: number; /** Where its points are measured from. */ ox: number; oz: number; reach: number; v: Float32Array; i: Uint32Array }
const CELL = 40, REACH = 70;
interface Cell { body: RAPIER.RigidBody; posts: Post[] }
type Key = Post | string;

export class Solids {
  private posts = new Map<string, Map<object, Post[]>>(); private shapes = new Map<object, Shape[]>(); private live = new Map<string, Cell>(); private colliders = new Map<Key, RAPIER.Collider>(); private disabled = new Set<string>(); private bodies = new Map<Shape, RAPIER.RigidBody>(); private rapier: typeof RAPIER; private physics: RAPIER.World; private at = ''; private stale = false; private lastX = NaN; private lastZ = NaN;
  constructor(rapier: typeof RAPIER, physics: RAPIER.World) { this.rapier = rapier; this.physics = physics; }
  private key(p: Post): Key { return p.key ?? p; }
  /** Lists what `owner` has put up, in place of anything it listed before. */
  set(owner: object, posts: Post[], shapes: Shape[] = []) {
    this.drop(owner); for (const p of posts) { const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`; let c = this.posts.get(k); if (!c) this.posts.set(k, (c = new Map())); const l = c.get(owner); if (l) l.push(p); else c.set(owner, [p]); this.freeCell(k); } if (shapes.length) this.shapes.set(owner, shapes); this.stale = true;
  }
  add(owner: object, s: Shape) { const l = this.shapes.get(owner); if (l) l.push(s); else this.shapes.set(owner, [s]); this.stale = true; }
  drop(owner: object) { for (const [k, c] of this.posts) if (c.delete(owner)) { this.freeCell(k); if (!c.size) this.posts.delete(k); this.stale = true; } for (const s of this.shapes.get(owner) ?? []) this.let(s); this.shapes.delete(owner); }
  private freeCell(k: string) { const c = this.live.get(k); if (!c) return; for (const p of c.posts) this.colliders.delete(this.key(p)); this.physics.removeRigidBody(c.body); this.live.delete(k); }
  private let(s: Shape) { const b = this.bodies.get(s); if (b) { this.physics.removeRigidBody(b); this.bodies.delete(s); } }
  /** Takes one post out of the physics until restore(), for furniture knocked down off the road. */
  remove(post: Post) {
    if (post.key) this.disabled.add(post.key);
    const k = this.key(post), c = this.colliders.get(k);
    if (c) { this.physics.removeCollider(c, false); this.colliders.delete(k); }
  }
  /** Puts every knocked-down post back, at once in the cells already near the car. */
  restore() {
    if (!this.disabled.size) return;
    this.disabled.clear(); for (const k of [...this.live.keys()]) this.freeCell(k); this.at = ''; this.stale = false;
    if (Number.isFinite(this.lastX)) this.update(this.lastX, this.lastZ);
  }
  /** How many cells and shapes are solid now. */
  get count() { return this.live.size + this.bodies.size; }
  update(x: number, z: number) {
    this.lastX = x; this.lastZ = z; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), at = `${cx},${cz}`; if (at === this.at && !this.stale) return; this.at = at; this.stale = false; const R = this.rapier, n = Math.ceil(REACH / CELL);
    for (const k of [...this.live.keys()]) { const [a, b] = k.split(',').map(Number); if (Math.max(Math.abs(a - cx), Math.abs(b - cz)) > n + 1) this.freeCell(k); }
    for (let a = cx - n; a <= cx + n; a++) for (let b = cz - n; b <= cz + n; b++) { const k = `${a},${b}`, c = this.posts.get(k); if (!c || this.live.has(k)) continue; const body = this.physics.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(a * CELL, 0, b * CELL)), cell: Cell = { body, posts: [] }; this.live.set(k, cell);
      for (const list of c.values()) for (const p of list) { if (p.key && this.disabled.has(p.key)) continue; const d = p.long ? R.ColliderDesc.cuboid(p.long / 2, p.tall / 2, p.r) : R.ColliderDesc.cylinder(p.tall / 2, p.r); d.setTranslation(p.x - a * CELL, p.y + p.tall / 2, p.z - b * CELL); if (p.yaw) d.setRotation({ x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) }); cell.posts.push(p); this.colliders.set(this.key(p), this.physics.createCollider(d.setCollisionGroups(GROUP.wall).setFriction(0.4), body)); } }
    for (const l of this.shapes.values()) for (const s of l) { const near = Math.hypot(s.x - x, s.z - z) < s.reach + REACH + CELL; if (!near) this.let(s); else if (!this.bodies.has(s)) { const body = this.physics.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(s.ox, 0, s.oz)); this.bodies.set(s, body); this.physics.createCollider(R.ColliderDesc.trimesh(s.v, s.i).setCollisionGroups(s.floor ? GROUP.floor : GROUP.wall).setFriction(0.3), body); } }
  }
}
