// Draws the bus stops: full models near the player and plain boxes further off, all as instances, so the whole island's stops take a dozen draws. The models are made in
// Blender (models/bus_stop) and drawn with the picture they bring; where each stop stands is worked out beforehand (stops.ts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIGHT } from '../core/sky.ts';
import { matt } from '../core/surface.ts';
import type { Stop } from './mapfile.ts';
import { BACKS, FRONT, POLE, SIZES, type Kind, type Sited, spotOf } from './stops.ts';
import type { Post, Shape } from './solids.ts';
import { StopBoards } from './stopboards.ts';

/** How near a stop is drawn in full, how far it is drawn at all, and how far the player moves before that is looked at again. */
export const NEAR = 150, FAR = 900, MOVE = 20;
const KEYS: Kind[] = ['flat', 'curved', 'short', 'post'];
/** Where the arrival display stands: in the gap the flat shelter leaves for it, and behind the curved one's second bench. */
export const DISPLAY: Partial<Record<Kind, [number, number]>> = { flat: [-0.75, -0.85], curved: [2.5, -0.78] };

/** The models taken apart: for each kind its solid parts, its glass and its distant shape. */
export interface StopShapes { map: THREE.Texture | null; near: Record<Kind, THREE.BufferGeometry>; glass: Record<Kind, THREE.BufferGeometry | null>; far: Record<Kind, THREE.BufferGeometry>; display: THREE.BufferGeometry; boards: Record<Kind | 'display', THREE.BufferGeometry> }
/** How much of the shelter's own light a part catches at night. 1: a lamp. 2: a screen, lit by day too. */
const GLOW: Record<string, number> = { Lights: 1, Screen: 2, Boards: 0.42, Signage: 0.2, Seats: 0.16, Columns: 0.12, Body: 0.16, Bollards: 0.05, Roof: 0.3, Far: 0 };
export function stopShapes(scene: THREE.Object3D): StopShapes {
  let map: THREE.Texture | null = null; const take = (root: string, want: (part: string) => boolean): THREE.BufferGeometry | null => {
    const o = scene.getObjectByName(root), list: THREE.BufferGeometry[] = []; if (!o) throw new Error(`The bus stops have no ${root}`); o.updateWorldMatrix(true, true);
    o.traverse(m => { if (!(m instanceof THREE.Mesh)) return; const part = m.name.split('_').pop()!; if (!want(part)) return; const mat = m.material as THREE.MeshStandardMaterial; if (mat.map) map = mat.map;
      const g = (m.geometry as THREE.BufferGeometry).clone().applyMatrix4(m.matrixWorld), n = g.attributes.position.count, glow = new Float32Array(n), up = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < n; i++) { glow[i] = part === 'Roof' && up.getY(i) > -0.5 ? 0 : part === 'Body' && up.getY(i) < 0.5 ? 0 : GLOW[part] ?? 0; if (part === 'Lights') uv.setXY(i, 0.0195, 0.973); /* the pale patch of the picture */ }
      g.setAttribute('glow', new THREE.BufferAttribute(glow, 1)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'glow'].includes(k)) g.deleteAttribute(k); list.push(g); });
    return list.length ? mergeGeometries(list) : null; };
  const by = <T>(f: (name: string) => T) => Object.fromEntries(KEYS.map(k => [k, f(k[0].toUpperCase() + k.slice(1))])) as Record<Kind, T>;
  const near = by(k => take(k, p => p !== 'Glass')!), glass = by(k => take(k, p => p === 'Glass')), far = by(k => take(`${k}_Away`, () => true)!), display = take('Display', () => true)!, boards = { ...by(k => take(k, p => p === 'Boards')!), display: take('Display', p => p === 'Screen')! }; return { map, near, glass, far, display, boards };
}
/** Fetches the models. The loader is fetched only when this is called. */
export async function loadStops(): Promise<StopShapes> { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return stopShapes((await new GLTFLoader().loadAsync('/models/bus_stop.glb')).scene); }

/** The picture's colours, with the light of the lamps under the roof at night. No snow lies where the roof keeps it off. */
export function stopMaterial(map: THREE.Texture | null): THREE.Material {
  const m = matt({ map }, 0.7); if (map) map.anisotropy = 4;
  m.onBeforeCompile = sh => { sh.uniforms.night = LIGHT.night; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform float night;').replace('#include <map_fragment>', '#include <map_fragment>\nbare = step(0.01, vGlow);')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(1.0, 0.93, 0.8) * (vGlow > 1.5 ? 0.75 : vGlow > 0.9 ? night * 2.6 : vGlow * night * 1.5);\n#include <opaque_fragment>'); };
  return m;
}

/** What a car can hit at a stop: columns, glass, benches, bollards, pole, panel, display, bin and roof. */
export function solidsOf(p: Sited): Post[] {
  const out: Post[] = [], put = (u: number, v: number, r: number, tall: number, long?: number, up = 0, turn = 0) => { const [x, z] = spotOf(p, u, v); out.push({ x, y: p.y + p.slope * u + up - (up ? 0 : 0.4), z, r, tall: tall + (up ? 0 : 0.4), ...(long ? { long, yaw: p.yaw + turn } : {}) }); };
  const pole = POLE[p.kind]; put(pole, 0.84, 0.05, 3.2); put(pole, 0.84, 0.07, 1.23, 0.42, 0.62, Math.PI / 2); if (p.kind === 'post') return out;
  const curved = p.kind === 'curved', short = p.kind === 'short', row = curved ? -0.7 : -0.85;
  for (const u of short ? [-1.5, 1.5] : [-3, 0, 3]) put(u, row, 0.1, 2.4); for (const u of curved ? [-3.75, -1.25, 1.25, 3.75] : short ? [-1.75, 0, 1.75] : [-3.45, -1.15, 1.15, 3.45]) put(u, 1.12, 0.1, 1);
  for (const [a, b] of curved ? [[-2.6, -0.4]] : short ? [[-1.5, 1.5]] : [[-3, -1.5], [0, 3]]) put((a + b) / 2, row, 0.05, 2.08, b - a); for (const u of curved ? [-1.5, 1.5] : short ? [0.74] : [0.76, 2.24]) put(u, -0.3, 0.21, 0.46, 1.4);
  if (curved) put(-3.7, -0.75, 0.28, 0.92); if (p.display) { const [u, v] = DISPLAY[p.kind]!; put(u, v, 0.13, 2.2, 0.86); }
  put(0, 0.03, 1.43, 0.45, curved ? 8.4 : short ? 4.1 : 7.6, 2.42); return out;
}
/** The paving, to drive on. */
export function paving(p: Sited): Shape {
  const [a, b] = SIZES[p.kind], c = [[a, BACKS[p.kind]], [b, BACKS[p.kind]], [b, FRONT], [a, FRONT]], v = new Float32Array(24); c.forEach(([u, w], i) => { const [x, z] = spotOf(p, u, w), y = p.y + p.slope * u; v.set([x - p.x, y, z - p.z], i * 3); v.set([x - p.x, y - 0.6, z - p.z], 12 + i * 3); });
  return { x: p.x, z: p.z, ox: p.x, oz: p.z, reach: 6, floor: true, v, i: new Uint32Array([0, 2, 1, 0, 3, 2, ...[0, 1, 2, 3].flatMap(i => { const j = (i + 1) % 4; return [i, j, i + 4, j, j + 4, i + 4]; })]) };
}
/** Stands a stop's model where it goes. It leans along the slope with its columns upright. ox, oz: what the matrix is measured from. */
export function standing(p: Sited, ox: number, oz: number, u = 0, v = 0): THREE.Matrix4 { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), [x, z] = spotOf(p, u, v); return new THREE.Matrix4().set(c, 0, s, x - ox, p.slope, 1, 0, p.y + p.slope * u, -s, 0, c, z - oz, 0, 0, 0, 1); }

export class BusStops {
  readonly group = new THREE.Group(); private live = new Map<string, Stop[]>(); private shapes: StopShapes | null = null; private asked = false; private dirty = true; private ax = NaN; private az = NaN; private reach = 0; private mat: THREE.Material | null = null; private words: StopBoards | null = null;
  private glass = new THREE.MeshLambertMaterial({ color: 0x2a2f36, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }); private meshes = new Map<string, THREE.InstancedMesh>();
  /** How many stops are drawn in full and as plain boxes now. */ shown = { near: 0, far: 0 };
  add(key: string, stops: Stop[]) { this.live.set(key, stops.filter(o => o.at)); this.dirty = true; }
  drop(key: string) { if (this.live.delete(key)) this.dirty = true; }
  /** Puts the models on. Called by itself when the first stop is near; a test gives them straight. */
  wear(s: StopShapes) { this.shapes = s; this.mat = stopMaterial(s.map); this.dirty = true; if (this.words) this.group.parent?.remove(this.words.group); this.words = new StopBoards(s.boards, DISPLAY, stopMaterial); this.group.parent?.add(this.words.group); }
  private fill(name: string, geo: THREE.BufferGeometry | null, mat: THREE.Material, list: THREE.Matrix4[], shadow: boolean) {
    let m = this.meshes.get(name); if (!geo) return; if (!m || m.instanceMatrix.count < list.length) { if (!list.length) return; if (m) { this.group.remove(m); m.dispose(); } m = new THREE.InstancedMesh(geo, mat, Math.ceil(list.length / 32) * 32); m.frustumCulled = false; /* what is near is mostly in view, and what is far is a few boxes */ m.castShadow = shadow; m.receiveShadow = shadow; this.meshes.set(name, m); this.group.add(m); }
    list.forEach((x, i) => m!.setMatrixAt(i, x)); m.count = list.length; m.visible = list.length > 0; m.instanceMatrix.needsUpdate = true;
  }
  update(x: number, z: number, draw: number) {
    if (!this.live.size && !this.dirty) return; if (!this.shapes) { if (!this.asked && this.live.size) { this.asked = true; loadStops().then(s => this.wear(s), e => { console.warn('The bus stops did not load; trying again', e); setTimeout(() => { this.asked = false; }, 5000); }); } return; }
    this.words?.update(x, z, this.live.values(), standing, this.dirty);
    if (!this.dirty && draw === this.reach && Math.hypot(x - this.ax, z - this.az) < MOVE) return; this.dirty = false; this.ax = x; this.az = z; this.reach = draw; this.group.position.set(x, 0, z);
    const near: Record<string, THREE.Matrix4[]> = {}, far: Record<string, THREE.Matrix4[]> = {}, screens: THREE.Matrix4[] = [], most = Math.min(draw, FAR); for (const k of KEYS) { near[k] = []; far[k] = []; } this.shown.near = this.shown.far = 0;
    for (const l of this.live.values()) for (const o of l) { const p = o.at!, d = Math.hypot(p.x - x, p.z - z); if (d > most) continue; if (d < NEAR) { near[p.kind].push(standing(p, x, z)); this.shown.near++; if (p.display) screens.push(standing(p, x, z, ...DISPLAY[p.kind]!)); } else { far[p.kind].push(standing(p, x, z)); this.shown.far++; } }
    const s = this.shapes; for (const k of KEYS) { this.fill(k, s.near[k], this.mat!, near[k], true); this.fill(`${k} glass`, s.glass[k], this.glass, near[k], false); this.fill(`${k} far`, s.far[k], this.mat!, far[k], false); } this.fill('display', s.display, this.mat!, screens, true);
  }
}
