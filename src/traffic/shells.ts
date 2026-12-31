import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finer, onHub, TONES, type G, type RiderBody, type Shape } from './bodies.ts';
import { busSigns } from './buses.ts';
import { riderShape } from './riders.ts';
import { beaconsOf, type Beacon } from '../vehicle/beacons.ts';
import type { Frame } from '../vehicle/shell.ts';

/** Parts of a Blender body that only the player's own car ever shows: under the bonnet, in the boot, behind the bumpers. */
const INSIDE = new Set(['Engine_Bay', 'Engine', 'Engine_Hybrid', 'Boot_Bay', 'Behind_Front', 'Behind_Rear', 'Underside_Detail']);
/** Longest edge, in metres, so that a flat panel has points in it for a dent to move. A lorry's or a bus's panels are larger. */
const MOST = 0.7, MOST_HEAVY = 1;

/** Turns a car body made in Blender (see ../vehicle/shell.ts) into the few pieces the traffic is drawn from. Paint and trim keep their place on the
 * body's own picture, map; a piece of plain colour has a u below 0 there, which the materials in fleet.ts read as "no picture".
 * frame: a lorry, bus or motorcycle. A lorry or bus stands on its axles in Blender, but the fleet, the dents and the physics count from the middle of its length, so it is moved there. rider:
 * the drawn motorcycle this is one of, whose rider gets on. */
export function shellShape(scene: THREE.Object3D, frame?: Frame, rider?: RiderBody): { shape: Shape; map: THREE.Texture | null; /** Where the roof is highest, along the body and up: the place for a taxi's sign. */ roof: [number, number]; /** The lamps on it that flash. */ beacons: Beacon[] } {
  const root = scene.getObjectByName('Body')?.parent ?? scene; root.updateWorldMatrix(true, true); const home = root.matrixWorld.clone().invert(), hub = new THREE.Vector3();
  if (frame && !rider) { const b = new THREE.Box3(); for (const c of root.children) if (!c.name.startsWith('Mirror')) b.expandByObject(c, true); b.applyMatrix4(home); home.premultiply(new THREE.Matrix4().makeTranslation(0, 0, -(b.min.z + b.max.z) / 2)); }
  const lists: Record<'paint' | 'trim' | 'tail' | 'head' | 'plate', G[]> = { paint: [], trim: [], tail: [], head: [], plate: [] }; let map: THREE.Texture | null = null;
  const visit = (o: THREE.Object3D, wheel: THREE.Object3D | null, lamps: 'head' | 'tail' | null = null) => {
    if (INSIDE.has(o.name)) return; if (/^Wheel_[FMR][LR]?$/.test(o.name)) wheel = o;
    const side = o.name === 'Lights_Front' ? 'head' : o.name === 'Lights_Rear' ? 'tail' : lamps;
    if (o instanceof THREE.Mesh) {
      const mat = o.material as THREE.MeshStandardMaterial, src = o.geometry as G, g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(home.clone().multiply(o.matrixWorld)), n = g.attributes.position.count;
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      const uv = g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('uv', uv);
      // A lamp's place in the body decides which end it lights (some white reversing lamps share the Headlights material at the back).
      const kind = mat.name === 'Body' ? 'paint' : mat.name === 'Taillights' || mat.name === 'Headlights' ? side ?? (mat.name === 'Taillights' ? 'tail' : 'head') : mat.name === 'Plate' ? 'plate' : 'trim';
      if (kind === 'tail' || kind === 'head') g.deleteAttribute('uv');
      else if (kind === 'plate') for (let i = 0; i < n; i++) uv.setY(i, 1 - uv.getY(i)); // glTF counts down from the top of a picture, the sheet of plates up
      else { if (mat.name === 'Body') map = mat.map ?? map; const flat = kind === 'trim' && !(frame ? ['Mechanical'] : ['Trim', 'Mechanical']).includes(mat.name); /* only a car's Trim has the picture */ if (flat) for (let i = 0; i < n; i++) uv.setXY(i, -1, 0); }
      if (kind === 'trim') { const c = mat.name === 'Glass' ? new THREE.Color(TONES.glass) : mat.color, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (wheel) hub.setFromMatrixPosition(home.clone().multiply(wheel.matrixWorld)); else hub.set(0, 0, 0); onHub(g, hub.y, hub.z); }
      lists[kind].push(g);
    }
    for (const c of o.children) visit(c, wheel, side);
  };
  for (const c of root.children) visit(c, null);
  if (frame?.mount && rider) { // the rider's helmet takes the paint's colour, and everything else has its own
    const r = riderShape(rider, true, frame.mount); for (const k of ['paint', 'trim'] as const) { const g = r[k], n = g.attributes.position.count; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(-1), 2)); lists[k].push(g); }
  }
  const all = (k: keyof typeof lists) => mergeGeometries(lists[k]), most = frame ? MOST_HEAVY : MOST, shape: Shape = { paint: finer(all('paint'), most), trim: finer(all('trim'), most), tail: all('tail'), head: all('head') }; if (lists.plate.length) shape.plate = all('plate');
  const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), skin = new THREE.Mesh(shape.paint, both), down = new THREE.Vector3(0, -1, 0); let roof: [number, number] = [0, 0];
  for (let z = -0.8; z < 0.9; z += 0.1) { const y = new THREE.Raycaster(new THREE.Vector3(0.2, 4, z), down).intersectObject(skin)[0]?.point.y ?? 0; if (y > roof[1] + 0.002) roof = [z, y]; } // to one side of the aerial
  if (frame?.signs) { // lying on the glass, wherever that is
    const { front, side: [y, d], rear } = frame.signs, solid = [skin, new THREE.Mesh(shape.trim, both)]; shape.paint.computeBoundingBox(); const nose = shape.paint.boundingBox!.min.z, hit = (from: [number, number, number], to: [number, number, number]) => { const p = new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...to)).intersectObjects(solid)[0]?.point; if (!p) throw new Error('A bus sign has nothing to lie on'); return p; };
    const low = hit([0.3, front - 0.09, -20], [0, 0, 1]).z, high = hit([0.3, front + 0.09, -20], [0, 0, 1]).z; shape.sign = finer(busSigns({ y: front, z: (low + high) / 2 - 0.02, lean: Math.atan2(high - low, 0.18) }, { x: -hit([-20, y, nose + d], [1, 0, 0]).x + 0.012, y, z: nose + d }, { y: rear, z: Math.max(hit([0.1, rear - 0.1, 20], [0, 0, -1]).z, hit([0.1, rear + 0.1, 20], [0, 0, -1]).z) + 0.015 }), 0.8);
  }
  return { shape, map, roof, beacons: beaconsOf(root, home) };
}
