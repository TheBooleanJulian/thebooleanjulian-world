import type { Object3D } from 'three';

/** Where the small lamps and the bonnet's fold go on a body, in metres above the road; x is metres out from the middle. */
export interface Fit { url: string; /** Indicators front and back, and the reversing lamps: [x, height]. */ front: [number, number]; rear: [number, number]; white: [number, number];
  /** How far the headlamps are above the Aldis's. */ lamps: number; /** Above this a crushed end folds up; below it, it only shortens. */ fold: number }
/** The bodies made in Blender (models/ in Straits Run), by the id of the design each one is of. */
export const SHELLS: Record<string, Fit> = {
  aldis: { url: '/models/aldis.glb', front: [0.7, 0.665], rear: [0.7, 0.83], white: [0.52, 0.83], lamps: 0, fold: 0.62 },
  kross: { url: '/models/kross.glb', front: [0.7, 0.815], rear: [0.66, 0.985], white: [0.5, 0.985], lamps: 0.17, fold: 0.8 },
  cyvic: { url: '/models/cyvic.glb', front: [0.74, 0.715], rear: [0.68, 0.95], white: [0.62, 0.87], lamps: 0, fold: 0.64 },
  jass: { url: '/models/jass.glb', front: [0.7, 0.765], rear: [0.7, 0.97], white: [0.64, 0.92], lamps: 0.085, fold: 0.73 },
  fread: { url: '/models/fread.glb', front: [0.71, 0.875], rear: [0.72, 1.12], white: [0.58, 1.01], lamps: 0.155, fold: 0.82 },
  vesel: { url: '/models/vesel.glb', front: [0.77, 0.925], rear: [0.62, 1.1], white: [0.65, 0.98], lamps: 0.19, fold: 0.84 },
  kamry: { url: '/models/kamry.glb', front: [0.8, 0.75], rear: [0.72, 0.85], white: [0.5, 0.845], lamps: 0.08, fold: 0.72 },
  harryer: { url: '/models/harryer.glb', front: [0.74, 0.885], rear: [0.76, 1.12], white: [0.55, 1.085], lamps: 0.24, fold: 0.83 },
  pryus: { url: '/models/pryus.glb', front: [0.76, 0.775], rear: [0.7, 0.935], white: [0.6, 0.935], lamps: 0.1, fold: 0.74 },
  sienda: { url: '/models/sienda.glb', front: [0.63, 0.866], rear: [0.665, 1.25], white: [0.65, 1.02], lamps: 0.205, fold: 0.84 },
  vyos: { url: '/models/vyos.glb', front: [0.74, 0.8], rear: [0.69, 0.965], white: [0.69, 0.88], lamps: 0.12, fold: 0.68 },
  wysh: { url: '/models/wysh.glb', front: [0.72, 0.82], rear: [0.71, 1], white: [0.69, 0.88], lamps: 0.135, fold: 0.68 },
  konna: { url: '/models/konna.glb', front: [0.83, 0.62], rear: [0.82, 0.79], white: [0.845, 0.65], lamps: 0, fold: 0.83 },
  konna_ev: { url: '/models/konna_ev.glb', front: [0.83, 0.62], rear: [0.82, 0.79], white: [0.845, 0.65], lamps: 0, fold: 0.83 },
  pryus50: { url: '/models/pryus50.glb', front: [0.7, 0.75], rear: [0.715, 1.0], white: [0.7, 0.88], lamps: 0.12, fold: 0.68 },
  ioneq: { url: '/models/ioneq.glb', front: [0.78, 0.74], rear: [0.72, 0.99], white: [0.52, 0.97], lamps: 0.06, fold: 0.68 },
  esix: { url: '/models/esix.glb', front: [0.79, 0.81], rear: [0.74, 1.0], white: [0.74, 0.87], lamps: 0.14, fold: 0.78 },
  eklass: { url: '/models/eklass.glb', front: [0.8, 0.75], rear: [0.76, 0.905], white: [0.72, 0.788], lamps: 0.055, fold: 0.74 },
  ng5: { url: '/models/ng5.glb', front: [0.79, 0.77], rear: [0.76, 0.93], white: [0.59, 0.88], lamps: 0.1, fold: 0.72 },
  nowa: { url: '/models/nowa.glb', front: [0.66, 0.9], rear: [0.73, 1.3], white: [0.72, 1.06], lamps: 0.235, fold: 0.92 },
  vellfyre: { url: '/models/vellfyre.glb', front: [0.8, 1.04], rear: [0.81, 1.23], white: [0.55, 1.1], lamps: 0.345, fold: 0.99 },
  vyano: { url: '/models/vyano.glb', front: [0.72, 0.83], rear: [0.83, 1.15], white: [0.84, 0.98], lamps: 0.165, fold: 0.88 },
  latytude: { url: '/models/latytude.glb', front: [0.8, 0.75], rear: [0.76, 0.945], white: [0.75, 0.888], lamps: 0.075, fold: 0.74 },
};

/** Loads a car body made in Blender, for CarModel.wear(). The loader is fetched only when this is called. */
export async function loadShell(id = 'aldis'): Promise<Object3D> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return (await new GLTFLoader().loadAsync(SHELLS[id].url)).scene;
}
