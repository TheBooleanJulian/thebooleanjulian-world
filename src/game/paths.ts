// Park connectors: the walking and cycling paths of the Park Connector Network, laid on the grass. tools/build-parks.ts takes them from OpenStreetMap.
import * as THREE from 'three';
import { matt } from '../core/surface.ts';
import { GRASS } from '../roads/land.ts';
import type { Island, Listener, Square } from './island.ts';

/** For each square of the map, its paths: how wide, then x and z of each point as the step from the one before; all in tenths of a metre. */
export type PathFile = Record<string, number[][]>;
export interface Walk { wide: number; pts: [x: number, z: number][] }
export function walksOf(file: PathFile | null | undefined, key: string): Walk[] {
  return (file?.[key] ?? []).map(l => { const pts: Walk['pts'] = []; let x = 0, z = 0; for (let i = 1; i + 1 < l.length; i += 2) { x += l[i]; z += l[i + 1]; pts.push([x / 10, z / 10]); } return { wide: l[0] / 10, pts }; });
}
/** Metres from a spot to the middle of a path. */
export function offWalk(w: Walk, x: number, z: number): number {
  let best = Infinity; for (let i = 1; i < w.pts.length; i++) { const [ax, az] = w.pts[i - 1], dx = w.pts[i][0] - ax, dz = w.pts[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best;
}
/** The surface of some paths as triangles, relative to (ox, oz). across: 0 at the left edge, 1 at the right; along: metres. */
export function layWalks(walks: Walk[], height: (x: number, z: number) => number, ox: number, oz: number): { pos: number[]; uv: number[]; idx: number[] } {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; for (const { wide, pts } of walks) { let d = 0; pts.forEach(([x, z], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * (wide / 2), nz = ((b[0] - a[0]) / l) * (wide / 2); if (i) d += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    const k = pos.length / 3; for (const s of [-1, 1]) { const px = x + nx * s, pz = z + nz * s; pos.push(px - ox, height(px, pz), pz - oz); uv.push((s + 1) / 2, d); } if (i) idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); }); } return { pos, uv, idx };
}
/** Red-brown paving with a broken white line down the middle, as on the real ones; 6 m of it. */
function paving(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#8a6455'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#9d9489'; g.fillRect(0, 0, 3, 128); g.fillRect(61, 0, 3, 128); g.fillStyle = '#d8d4cb'; g.fillRect(31, 0, 2, 42);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1 / 6); t.anisotropy = 4; return t;
}
const CELL = 400, FAR = 520;
/** Builds the paths near the player, in blocks of 400 m. */
export class Paths implements Listener {
  readonly group = new THREE.Group(); private island: Island; private blocks = new Map<string, { key: string; walks: Walk[]; x: number; z: number; mesh: THREE.Mesh | null }>(); private mat: THREE.Material | null = null;
  constructor(island: Island) { this.island = island; }
  add(s: Square) { for (const w of walksOf(this.island.paths, s.key)) { const [x, z] = w.pts[w.pts.length >> 1], a = Math.floor(x / CELL), b = Math.floor(z / CELL), k = `${s.key} ${a},${b}`, o = this.blocks.get(k); if (o) o.walks.push(w); else this.blocks.set(k, { key: s.key, walks: [w], x: (a + 0.5) * CELL, z: (b + 0.5) * CELL, mesh: null }); } }
  drop(s: Square) { for (const [k, o] of this.blocks) if (o.key === s.key) { this.clear(o); this.blocks.delete(k); } }
  private clear(o: { mesh: THREE.Mesh | null }) { if (!o.mesh) return; this.group.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh = null; }
  /** Makes at most one block at a time. */
  update(x: number, z: number, draw: number) {
    const most = Math.min(draw, FAR) + CELL * 0.7; let made = false; for (const o of this.blocks.values()) { const d = Math.hypot(o.x - x, o.z - z); if (o.mesh) { if (d > most + 200) this.clear(o); continue; } if (made || d > most) continue; made = true;
      const land = this.island.ground, { pos, uv, idx } = layWalks(o.walks, (px, pz) => land.at(px, pz) + GRASS + 0.05, o.x, o.z), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      this.mat ??= matt({ map: paving(), polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }, 0.9); o.mesh = new THREE.Mesh(g, this.mat); o.mesh.position.set(o.x, 0, o.z); o.mesh.receiveShadow = true; this.group.add(o.mesh); }
  }
}
