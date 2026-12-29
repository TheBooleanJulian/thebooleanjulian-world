import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finer, onHub, TONES, type G, type Shape } from './bodies.ts';

/** Parts of a Blender body that only the player's own car ever shows: under the bonnet, in the boot, behind the bumpers. */
const INSIDE = new Set(['Engine_Bay', 'Engine', 'Engine_Hybrid', 'Boot_Bay', 'Behind_Front', 'Behind_Rear', 'Underside_Detail']);
/** Longest edge, in metres, so that a flat panel has points in it for a dent to move. */
const MOST = 0.7;

/** Turns a car body made in Blender (see ../vehicle/shell.ts) into the few pieces the traffic is drawn from. Paint and trim keep their place on the
 * body's own picture, map; a piece of plain colour has a u below 0 there, which the materials in fleet.ts read as "no picture". */
export function shellShape(scene: THREE.Object3D): { shape: Shape; map: THREE.Texture | null; /** Where the roof is highest, along the body and up: the place for a taxi's sign. */ roof: [number, number] } {
  const root = scene.getObjectByName('Body')?.parent ?? scene; root.updateWorldMatrix(true, true); const home = root.matrixWorld.clone().invert(), hub = new THREE.Vector3();
  const lists: Record<'paint' | 'trim' | 'tail' | 'head' | 'plate', G[]> = { paint: [], trim: [], tail: [], head: [], plate: [] }; let map: THREE.Texture | null = null;
  const visit = (o: THREE.Object3D, wheel: THREE.Object3D | null, lamps: 'head' | 'tail' | null = null) => {
    if (INSIDE.has(o.name)) return; if (/^Wheel_[FR][LR]$/.test(o.name)) wheel = o;
    const side = o.name === 'Lights_Front' ? 'head' : o.name === 'Lights_Rear' ? 'tail' : lamps;
    if (o instanceof THREE.Mesh) {
      const mat = o.material as THREE.MeshStandardMaterial, src = o.geometry as G, g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(home.clone().multiply(o.matrixWorld)), n = g.attributes.position.count;
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      const uv = g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('uv', uv);
      // A lamp's place in the body decides which end it lights (some white reversing lamps share the Headlights material at the back).
      const kind = mat.name === 'Body' ? 'paint' : mat.name === 'Taillights' || mat.name === 'Headlights' ? side ?? (mat.name === 'Taillights' ? 'tail' : 'head') : mat.name === 'Plate' ? 'plate' : 'trim';
      if (kind === 'tail' || kind === 'head') g.deleteAttribute('uv');
      else if (kind === 'plate') for (let i = 0; i < n; i++) uv.setY(i, 1 - uv.getY(i)); // glTF counts down from the top of a picture, the sheet of plates up
      else { if (mat.name === 'Body') map = mat.map ?? map; const flat = kind === 'trim' && !['Trim', 'Mechanical'].includes(mat.name); if (flat) for (let i = 0; i < n; i++) uv.setXY(i, -1, 0); }
      if (kind === 'trim') { const c = mat.name === 'Glass' ? new THREE.Color(TONES.glass) : mat.color, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (wheel) hub.setFromMatrixPosition(home.clone().multiply(wheel.matrixWorld)); else hub.set(0, 0, 0); onHub(g, hub.y, hub.z); }
      lists[kind].push(g);
    }
    for (const c of o.children) visit(c, wheel, side);
  };
  for (const c of root.children) visit(c, null);
  const all = (k: keyof typeof lists) => mergeGeometries(lists[k]), shape: Shape = { paint: finer(all('paint'), MOST), trim: finer(all('trim'), MOST), tail: all('tail'), head: all('head') }; if (lists.plate.length) shape.plate = all('plate');
  const skin = new THREE.Mesh(shape.paint, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), down = new THREE.Vector3(0, -1, 0); let roof: [number, number] = [0, 0];
  for (let z = -0.8; z < 0.9; z += 0.1) { const y = new THREE.Raycaster(new THREE.Vector3(0.2, 4, z), down).intersectObject(skin)[0]?.point.y ?? 0; if (y > roof[1] + 0.002) roof = [z, y]; } // to one side of the aerial
  return { shape, map, roof };
}
