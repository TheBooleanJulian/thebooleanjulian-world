import type { Object3D } from 'three';

/** Where the small lamps and the bonnet's fold go on a body, in metres above the road; x is metres out from the middle. */
export interface Fit { url: string; /** Indicators front and back, and the reversing lamps: [x, height]. */ front: [number, number]; rear: [number, number]; white: [number, number];
  /** How far the headlamps are above the Aldis's. */ lamps: number; /** Above this a crushed end folds up; below it, it only shortens. */ fold: number }
/** The bodies made in Blender (models/ in Straits Run), by the id of the design each one is of. */
export const SHELLS: Record<string, Fit> = {
  aldis: { url: '/models/aldis.glb', front: [0.7, 0.665], rear: [0.7, 0.83], white: [0.52, 0.83], lamps: 0, fold: 0.62 },
  kross: { url: '/models/kross.glb', front: [0.7, 0.815], rear: [0.66, 0.985], white: [0.5, 0.985], lamps: 0.17, fold: 0.8 },
};

/** Loads a car body made in Blender, for CarModel.wear(). The loader is fetched only when this is called. */
export async function loadShell(id = 'aldis'): Promise<Object3D> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return (await new GLTFLoader().loadAsync(SHELLS[id].url)).scene;
}
