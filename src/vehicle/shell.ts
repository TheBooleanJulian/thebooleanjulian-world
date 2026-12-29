import type { Object3D } from 'three';

/** Where the small lamps and the bonnet's fold go on a body, in metres above the road; x is metres out from the middle. */
export interface Fit { url: string; /** Indicators front and back, and the reversing lamps: [x, height]. */ front: [number, number]; rear: [number, number]; white: [number, number];
  /** How far the headlamps are above the Aldis's. */ lamps: number; /** Above this a crushed end folds up; below it, it only shortens. */ fold: number; /** A pickup's tailgate: hinged at its foot, it drops outwards. */ drops?: true;
  /** Where a goods van carries an advert on each side: its middle along the van, length, height, and how far out its foot and its top are. */ ad?: [z: number, long: number, y: number, foot: number, top: number] }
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
  aldis170: { url: '/models/aldis170.glb', front: [0.79, 0.75], rear: [0.72, 0.87], white: [0.72, 0.82], lamps: 0.06, fold: 0.68 },
  hyace: { url: '/models/hyace.glb', front: [0.7, 1.03], rear: [0.86, 1.2], white: [0.86, 0.95], lamps: 0.455, fold: 1.05, ad: [0.5, 1.6, 1.2, 0.952, 0.922] },
  hyace300: { url: '/models/hyace300.glb', front: [0.8, 1.03], rear: [0.89, 1.15], white: [0.89, 0.93], lamps: 0.375, fold: 0.99, ad: [0.5, 1.6, 1.08, 0.975, 0.935] },
  hylux: { url: '/models/hylux.glb', front: [0.8, 1.01], rear: [0.79, 1.14], white: [0.757, 0.97], lamps: 0.385, fold: 1.08, drops: true },
  cyvicfe: { url: '/models/cyvicfe.glb', front: [0.76, 0.725], rear: [0.79, 0.82], white: [0.69, 0.81], lamps: 0.045, fold: 0.68 },
  cyvicfc: { url: '/models/cyvicfc.glb', front: [0.78, 0.71], rear: [0.76, 0.96], white: [0.66, 0.87], lamps: 0.025, fold: 0.66 },
  vesel2: { url: '/models/vesel2.glb', front: [0.74, 0.87], rear: [0.74, 1.0], white: [0.55, 0.97], lamps: 0.2, fold: 0.83 },
  krv: { url: '/models/krv.glb', front: [0.74, 0.93], rear: [0.76, 1.12], white: [0.55, 1.095], lamps: 0.26, fold: 0.88 },
  latytude: { url: '/models/latytude.glb', front: [0.8, 0.75], rear: [0.76, 0.945], white: [0.75, 0.888], lamps: 0.075, fold: 0.74 },
  // Police, army and ambulance bodies: the paint is in the body's own picture, so these are never tinted.
  'rav-police': { url: '/models/rav_police.glb', front: [0.74, 0.92], rear: [0.74, 1.108], white: [0.52, 1.076], lamps: 0.295, fold: 0.86 },
  'kruze-police': { url: '/models/kruze_police.glb', front: [0.74, 0.781], rear: [0.7, 0.933], white: [0.6, 0.831], lamps: 0.156, fold: 0.721 },
  'imprezza-police': { url: '/models/imprezza_police.glb', front: [0.7, 0.716], rear: [0.7, 0.88], white: [0.58, 0.774], lamps: 0.091, fold: 0.656 },
  'tukson-police': { url: '/models/tukson_police.glb', front: [0.76, 0.954], rear: [0.72, 1.097], white: [0.56, 1.068], lamps: 0.329, fold: 0.894 },
  'pajyro-police': { url: '/models/pajyro_police.glb', front: [0.78, 0.991], rear: [0.84, 1.176], white: [0.81, 1.074], lamps: 0.366, fold: 0.931 },
  'kruzer-police': { url: '/models/kruzer_police.glb', front: [0.8, 0.998], rear: [0.78, 1.083], white: [0.56, 0.988], lamps: 0.373, fold: 0.938 },
  'hylux-police': { url: '/models/hylux_police.glb', front: [0.8, 1.02], rear: [0.82, 1.071], white: [0.8, 0.887], lamps: 0.395, fold: 0.96, drops: true },
  'sprynter-police': { url: '/models/sprynter_police.glb', front: [0.84, 1.04], rear: [0.92, 1.3], white: [0.92, 1.102], lamps: 0.415, fold: 0.98 },
  'gurka-police': { url: '/models/gurka_police.glb', front: [0.86, 1.375], rear: [1.03, 1.404], white: [1.03, 1.146], lamps: 0.75, fold: 1.315 },
  'everust-ouv': { url: '/models/everust_ouv.glb', front: [0.8, 1.053], rear: [0.84, 1.224], white: [0.82, 1.025], lamps: 0.428, fold: 0.993 },
  ambul: { url: '/models/sprynter_ambulance.glb', front: [0.84, 1.04], rear: [0.92, 1.3], white: [0.92, 1.102], lamps: 0.415, fold: 0.98 },
};

/** Loads a car body made in Blender, for CarModel.wear(). The loader is fetched only when this is called. */
export async function loadShell(id = 'aldis'): Promise<Object3D> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return (await new GLTFLoader().loadAsync(SHELLS[id].url)).scene;
}
