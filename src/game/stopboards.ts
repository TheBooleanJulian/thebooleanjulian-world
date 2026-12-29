// The real words on the boards of the bus stops nearest the player: name, code and services. Every other stop shows the picture's fixed text. The board faces of a stop are
// laid again just over the model's own, with a small picture painted for that stop.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIGHT } from '../core/sky.ts';
import { ROUTES } from '../traffic/services.ts';
import type { Kind, Sited } from './stops.ts';
import type { Stop } from './mapfile.ts';

/** How many stops have their own words at once, how near they must be, and how far the player moves before that is looked at again. */
export const MOST = 3, WITHIN = 60, STEP = 6;
/** Where each board is in the models' picture (REGIONS in build_bus_stop.py) and in the one painted here: left, top, width, height. */
export const FROM = { board: [0, 264, 384, 320], screen: [784, 552, 240, 408], route: [784, 0, 240, 240], name: [0, 640, 776, 92] } as const, TO = { board: [0, 0], screen: [388, 0], route: [632, 0], name: [0, 412] } as const;
const W = 1024, H = 512, GREEN = '#86d64b', FONT = "'Chakra Petch', 'Segoe UI', sans-serif";
type Area = keyof typeof FROM; type Pen = CanvasRenderingContext2D;

export interface Service { no: string; to: string }
/** The public services that pass a stop, each number once, in the order people look for them. */
export function servicesAt(p: Sited): Service[] { const f = ROUTES.file, seen = new Map<string, Service>(); for (const k of f?.streets[p.way] ?? []) { const [no, to] = f!.services[k]; if (!seen.has(no)) seen.set(no, { no, to }); } return [...seen.values()].sort((a, b) => parseInt(a.no) - parseInt(b.no) || a.no.localeCompare(b.no)); }
/** Board faces that take the painted picture: the same faces a hair further out. */
export function overlay(faces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(faces.map(f => f.clone())), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) + n.getX(i) * 0.005, p.getY(i) + n.getY(i) * 0.005, p.getZ(i) + n.getZ(i) * 0.005); const u = uv.getX(i) * 1024, v = uv.getY(i) * 1024, a = (Object.keys(FROM) as Area[]).find(k => { const [x, y, w, h] = FROM[k]; return u > x && u < x + w && v > y && v < y + h; }); if (!a) throw new Error(`A board of the bus stops is outside its drawings: ${u}, ${v}`); uv.setXY(i, (u - FROM[a][0] + TO[a][0]) / W, (v - FROM[a][1] + TO[a][1]) / H); }
  return g;
}
/** Paints a stop's boards. The minutes are made up. */
export function paint(g: Pen, o: Pick<Stop, 'name' | 'code'>, list: Service[], clock: string) {
  const box = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, say = (t: string, x: number, y: number, size: number, c: string, room: number, align: CanvasTextAlign = 'left', weight = 600) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, x, y, room); }, at = (a: Area) => { g.setTransform(1, 0, 0, 1, TO[a][0], TO[a][1]); }, due = (i: number, k: number) => 1 + ((parseInt(o.code) || 7) * (i + 3) * 31 + k * 17 + i * i * 13) % 14;
  const some = (n: number) => list.length > n ? [...list.slice(0, n - 1).map(q => q.no), `+${list.length - n + 1}`] : list.map(q => q.no), name = o.name || 'Bus Stop';
  at('name'); box(0, 0, 776, 92, '#1f7a6b'); say(name, 24, 48, 54, '#ffffff', 540); say(o.code, 752, 48, 54, '#ffffff', 180, 'right');
  at('route'); box(0, 0, 240, 240, '#12799a'); box(8, 8, 224, 56, '#1c9ad6'); say(o.code || 'BUS STOP', 120, 38, 42, '#ffffff', 210, 'center', 700); box(8, 64, 224, 40, '#ffffff'); say(name, 120, 85, 24, '#23424f', 212, 'center'); box(8, 112, 224, 120, '#f4f6f7');
  { const cells = some(12), rows = Math.max(2, Math.ceil(cells.length / 3)), h = 120 / rows; for (let k = 1; k < rows; k++) box(8, 112 + k * h, 224, 2, '#b8c2c8'); for (const x of [82, 157]) box(x, 112, 2, 120, '#b8c2c8'); cells.forEach((t, i) => say(t, 45 + (i % 3) * 75, 113 + (Math.floor(i / 3) + 0.5) * h, Math.min(34, h * 0.85), '#1b2a33', 66, 'center', 700)); }
  at('board'); box(0, 0, 384, 320, '#5e6469'); box(10, 10, 364, 300, '#f1f4f5'); box(10, 10, 364, 30, '#1d3b45'); say(name, 18, 26, 20, '#ffffff', 270); say(o.code, 366, 26, 20, '#a9d7d2', 80, 'right');
  list.slice(0, 6).forEach((q, i) => { const x = 18 + (i % 2) * 139, y = 48 + Math.floor(i / 2) * 72; box(x, y, 132, 66, '#ffffff'); box(x, y, 40, 17, GREEN); say(q.no, x + 20, y + 9.5, 15, '#14202a', 38, 'center', 700); say(q.to, x + 44, y + 9.5, 11, '#3d4c55', 86); for (let c = 0; c < 3; c++) { box(x + 3 + c * 44, y + 21, 2, 43, ['#e0a21b', '#3a8fc4', '#c9508e'][(i + c) % 3]); for (let k = 0; k < (c < 2 ? 6 : 4 - i % 3); k++) box(x + 8 + c * 44, y + 22 + k * 7.4, 32 - (i * 7 + k * 11 + c * 5) % 14, 3, '#8c989f'); } });
  some(14).forEach((t, i) => { box(300, 48 + i * 15, 34, 13, GREEN); say(t, 317, 55 + i * 15, 12, '#14202a', 32, 'center', 700); box(338, 52 + i * 15, 28 - (i * 13) % 12, 4, '#8c989f'); }); ['#f2c230', GREEN, '#3aa6b9'].forEach((c, i) => { box(18, 266 + i * 13, 348, 11, c); for (let k = 0; k < 24; k++) box(24 + k * 14.2, 269 + i * 13, 8, 5, '#f6f8f8'); });
  at('screen'); box(0, 0, 240, 408, '#2b2f31'); box(8, 8, 172, 24, '#8fcbbb'); box(8, 8, 50, 24, '#14949b'); say(o.code, 33, 21, 15, '#ffffff', 46, 'center', 700); say(name, 63, 21, 14, '#12383c', 113); say(clock, 232, 21, 17, '#ffffff', 48, 'right', 700); box(8, 40, 100, 15, '#edefef'); say('INCOMING BUSES', 13, 48.5, 10.5, '#23282a', 90); box(8, 53, 224, 52, '#c9cfcf'); box(9.5, 54.5, 221, 49, '#2b2f31');
  const rows = list.slice(0, 7).map((q, i) => ({ ...q, a: due(i, 0) < 4 ? 0 : due(i, 0), b: due(i, 0) + 5 + due(i, 1) })); [...rows].sort((a, b) => a.a - b.a).slice(0, 4).forEach((q, i) => { const x = 16 + i * 53; say(q.a ? `${q.a} min` : 'Arr', x + 24, 68, 12, '#ffffff', 46, 'center'); g.fillStyle = GREEN; g.beginPath(); [[0, 89], [6, 78], [47, 78], [47, 100], [6, 100]].forEach(([dx, y], k) => k ? g.lineTo(x + dx, y) : g.moveTo(x + dx, y)); g.fill(); say(q.no, x + 27, 90, 15, '#14202a', 38, 'center', 700); });
  for (const [t, x] of [['SERVICE', 10], ['ARR (min)', 72], ['NEXT', 122], ['DESTINATION', 160]] as const) say(t, x, 116, 9, '#c9cfcf', 70); rows.forEach((q, i) => { const y = 124 + i * 38; box(8, y, 224, 35, i % 2 ? '#565b5d' : '#3e4345'); box(8, y, 56, 35, GREEN); say(q.no, 36, y + 19, 22, '#14202a', 50, 'center', 700); say(q.a ? String(q.a) : 'Arr', 72, y + 19, 21, '#ffffff', 44, 'left', 700); say(String(q.b), 122, y + 19, 21, '#ffffff', 32, 'left', 700); say(q.to, 160, y + 19, 12, '#ffffff', 68); });
}
/** The hour as the sky shows it. */
const clock = () => LIGHT.night.value > 0.7 ? '22:00' : LIGHT.night.value > 0.2 ? '18:45' : '13:00';

interface Slot { root: THREE.Group; mesh: THREE.Mesh; pen: Pen; map: THREE.CanvasTexture; stop: Stop | null; hour: string; routes: unknown }
export class StopBoards {
  readonly group = new THREE.Group(); private slots: Slot[] = []; private ax = NaN; private az = NaN; private due: Stop[] = []; private make: (map: THREE.Texture) => THREE.Material; private faces: Record<Kind | 'display', THREE.BufferGeometry>; private display: Partial<Record<Kind, [number, number]>>; private shapes = new Map<string, THREE.BufferGeometry>();
  constructor(faces: Record<Kind | 'display', THREE.BufferGeometry>, display: Partial<Record<Kind, [number, number]>>, make: (map: THREE.Texture) => THREE.Material) { this.faces = faces; this.display = display; this.make = make; }
  private shape(p: Sited) { const k = p.kind + p.display; let g = this.shapes.get(k); if (!g) this.shapes.set(k, (g = overlay(p.display ? [this.faces[p.kind], this.faces.display.clone().translate(this.display[p.kind]![0], 0, this.display[p.kind]![1])] : [this.faces[p.kind]]))); return g; }
  private slot(): Slot { const c = document.createElement('canvas'); c.width = W; c.height = H; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; const mat = this.make(map); mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -4; const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat), root = new THREE.Group(); mesh.matrixAutoUpdate = false; root.add(mesh); this.group.add(root); return { root, mesh, pen: c.getContext('2d', { willReadFrequently: true })! /* kept off the graphics card, or handing the picture over would hold up a frame */, map, stop: null, hour: '', routes: null }; }
  /** all: the stops loaded now. One stop is painted at a time, so no frame has to wait for more. */
  update(x: number, z: number, all: Iterable<Stop[]>, stand: (p: Sited, ox: number, oz: number) => THREE.Matrix4, fresh: boolean) {
    if (fresh || !(Math.hypot(x - this.ax, z - this.az) < STEP)) {
      this.ax = x; this.az = z; const near: [number, Stop][] = []; for (const l of all) for (const o of l) { const d = Math.hypot(o.at!.x - x, o.at!.z - z); if (d < WITHIN) near.push([d, o]); } const want = near.sort((a, b) => a[0] - b[0]).slice(0, MOST).map(q => q[1]);
      for (const s of this.slots) if (s.stop && !want.includes(s.stop)) { s.stop = null; s.root.visible = false; } this.due = want.filter(o => !this.slots.some(s => s.stop === o && s.hour === clock() && s.routes === ROUTES.file));
    }
    const o = this.due.shift(); if (!o) return; let s = this.slots.find(q => q.stop === o) ?? this.slots.find(q => !q.stop); if (!s) { if (this.slots.length >= MOST) return; this.slots.push((s = this.slot())); }
    const p = o.at!; paint(s.pen, o, servicesAt(p), (s.hour = clock())); s.routes = ROUTES.file; s.map.needsUpdate = true; s.stop = o; s.root.position.set(p.x, 0, p.z); s.mesh.geometry = this.shape(p); s.mesh.matrix.copy(stand(p, p.x, p.z)); s.root.visible = true; s.mesh.matrixWorldNeedsUpdate = true;
  }
}
