import type { Object3D, Mesh } from 'three';
import { Matrix4, Vector3 } from 'three';

/** A lamp on the roof, or on a motorcycle's pole or fairing, that flashes: its middle, in the body's own axes. */
export interface Beacon { x: number; y: number; z: number; hex: number }
const BLUE = 0x2e7bff, RED = 0xff2a22;
/** Which square of the strip of plain colours along the foot of a body's picture is the red lamp's (models/carve.py in Straits Run). */
const RED_SQUARE = 17, SQUARE = 40 / 1024;

/** The Beacon_ parts of a Blender body, from parts of the scene; home turns the scene's axes into the body's. Beacon_Front, on a motorcycle, holds a lamp on each side. */
export function beaconsOf(root: Object3D, home: Matrix4): Beacon[] {
  const out: Beacon[] = [], p = new Vector3();
  for (const part of root.children) { if (!part.name.startsWith('Beacon_')) continue; const at: Vector3[] = []; let hex = BLUE;
    part.traverse(o => { const g = (o as Mesh).isMesh ? (o as Mesh).geometry : null; if (!g) return; const m = home.clone().multiply(o.matrixWorld), q = g.attributes.position, uv = g.attributes.uv; if (uv && Math.floor(uv.getX(0) / SQUARE) === RED_SQUARE) hex = RED; for (let i = 0; i < q.count; i++) at.push(p.fromBufferAttribute(q, i).applyMatrix4(m).clone()); });
    const apart = part.name.startsWith('Beacon_Front') && at.some(v => v.x < 0) && at.some(v => v.x > 0);
    for (const side of apart ? [-1, 1] : [0]) { const mine = side ? at.filter(v => v.x * side > 0) : at; if (!mine.length) continue; const low = mine.reduce((a, v) => a.min(v), mine[0].clone()), high = mine.reduce((a, v) => a.max(v), mine[0].clone()), c = low.add(high).multiplyScalar(0.5); out.push({ x: c.x, y: c.y, z: c.z, hex }); } }
  return out;
}
/** Whether a lamp is lit: the left ones and the right ones take turns, in step with the hazard lights. first: the half of the blink in which the hazard lights are on. */
export const lights = (b: Beacon, first: boolean) => b.x < 0.02 === first;
