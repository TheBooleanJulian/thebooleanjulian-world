import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The word on a taxi's roof sign, white on black, lit green or red by the material's colour. */
export function taxiWord(): THREE.Texture { const c = document.createElement('canvas'); c.width = 128; c.height = 48; const g = c.getContext('2d')!; g.fillStyle = '#101010'; g.fillRect(0, 0, 128, 48); g.fillStyle = '#ffffff'; g.font = "700 34px 'Chakra Petch', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', 64, 26); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

/** The roof sign made in Blender (models/taxi_sign in Straits Run), counted from the roof under its middle: what takes the taxi's paint, the dark
 * feet and frames, and the two faces with the word. */
export interface SignShape { paint: THREE.BufferGeometry; trim: THREE.BufferGeometry; display: THREE.BufferGeometry }
export function signShape(scene: THREE.Object3D): SignShape {
  const out: Record<string, THREE.BufferGeometry[]> = { Body: [], Trim: [], Display: [] }; scene.updateWorldMatrix(true, true);
  scene.traverse(o => { if (!(o instanceof THREE.Mesh)) return; const src = o.geometry as THREE.BufferGeometry, g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(o.matrixWorld), name = (o.material as THREE.Material).name; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', ...(name === 'Display' ? ['uv'] : [])].includes(k)) g.deleteAttribute(k);
    const uv = g.attributes.uv; if (uv) for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); /* glTF counts down from the top of a picture, a canvas up */ out[name]?.push(g); });
  return { paint: mergeGeometries(out.Body), trim: mergeGeometries(out.Trim), display: mergeGeometries(out.Display) };
}
/** Fetches the roof sign. The loader is fetched only when this is called. */
export async function loadSign(): Promise<SignShape> { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return signShape((await new GLTFLoader().loadAsync('/models/taxi_sign.glb')).scene); }
