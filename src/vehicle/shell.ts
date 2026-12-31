import type { Object3D } from 'three';

/** Where the small lamps and the bonnet's fold go on a body, in metres above the road; x is metres out from the middle. */
export interface Fit { url: string; /** Indicators front and back, and the reversing lamps: [x, height]. */ front: [number, number]; rear: [number, number]; white: [number, number];
  /** How far the headlamps are above the Aldis's. */ lamps: number; /** Above this a crushed end folds up; below it, it only shortens. */ fold: number; /** The windscreen of a van or lorry-like body, whose glass is nowhere near the Aldis's: the foot and the top of it on the middle line, as [z, height, z, height]. The wipers are laid on it. */ screen?: [number, number, number, number]; /** A pickup's tailgate: hinged at its foot, it drops outwards. */ drops?: true; /** Its paint and markings are in the body's own picture, so no colour is laid over them. */ painted?: true;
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
  hyace: { url: '/models/hyace.glb', front: [0.7, 1.03], rear: [0.86, 1.2], white: [0.86, 0.95], lamps: 0.455, fold: 1.05, screen: [-2.189, 1.566, -1.5, 2.12], ad: [0.5, 1.6, 1.2, 0.952, 0.922] },
  hyace300: { url: '/models/hyace300.glb', front: [0.8, 1.03], rear: [0.89, 1.15], white: [0.89, 0.93], lamps: 0.375, fold: 0.99, screen: [-1.774, 1.373, -1.08, 1.848], ad: [0.5, 1.6, 1.08, 0.975, 0.935] },
  hylux: { url: '/models/hylux.glb', front: [0.8, 1.01], rear: [0.79, 1.14], white: [0.757, 0.97], lamps: 0.385, fold: 1.08, drops: true },
  cyvicfe: { url: '/models/cyvicfe.glb', front: [0.76, 0.725], rear: [0.79, 0.82], white: [0.69, 0.81], lamps: 0.045, fold: 0.68 },
  cyvicfc: { url: '/models/cyvicfc.glb', front: [0.78, 0.71], rear: [0.76, 0.96], white: [0.66, 0.87], lamps: 0.025, fold: 0.66 },
  vesel2: { url: '/models/vesel2.glb', front: [0.74, 0.87], rear: [0.74, 1.0], white: [0.55, 0.97], lamps: 0.2, fold: 0.83 },
  krv: { url: '/models/krv.glb', front: [0.74, 0.93], rear: [0.76, 1.12], white: [0.55, 1.095], lamps: 0.26, fold: 0.88 },
  latytude: { url: '/models/latytude.glb', front: [0.8, 0.75], rear: [0.76, 0.945], white: [0.75, 0.888], lamps: 0.075, fold: 0.74 },
  // Police, army and ambulance bodies: the paint is in the body's own picture, so these are never tinted.
  'rav-police': { url: '/models/rav_police.glb', front: [0.74, 0.92], rear: [0.74, 1.108], white: [0.52, 1.076], lamps: 0.295, fold: 0.86, painted: true },
  'kruze-police': { url: '/models/kruze_police.glb', front: [0.74, 0.781], rear: [0.7, 0.933], white: [0.6, 0.831], lamps: 0.156, fold: 0.721, painted: true },
  'imprezza-police': { url: '/models/imprezza_police.glb', front: [0.7, 0.716], rear: [0.7, 0.88], white: [0.58, 0.774], lamps: 0.091, fold: 0.656, painted: true },
  'tukson-police': { url: '/models/tukson_police.glb', front: [0.76, 0.954], rear: [0.72, 1.097], white: [0.56, 1.068], lamps: 0.329, fold: 0.894, painted: true },
  'pajyro-police': { url: '/models/pajyro_police.glb', front: [0.78, 0.991], rear: [0.84, 1.176], white: [0.81, 1.074], lamps: 0.366, fold: 0.931, painted: true },
  'kruzer-police': { url: '/models/kruzer_police.glb', front: [0.8, 0.998], rear: [0.78, 1.083], white: [0.56, 0.988], lamps: 0.373, fold: 0.938, painted: true },
  'hylux-police': { url: '/models/hylux_police.glb', front: [0.8, 1.02], rear: [0.82, 1.071], white: [0.8, 0.887], lamps: 0.395, fold: 0.96, drops: true, painted: true },
  'sprynter-police': { url: '/models/sprynter_police.glb', front: [0.84, 1.04], rear: [0.92, 1.3], white: [0.92, 1.102], lamps: 0.415, fold: 0.98, screen: [-2.263, 1.613, -1.682, 2.281], painted: true },
  'gurka-police': { url: '/models/gurka_police.glb', front: [0.86, 1.375], rear: [1.03, 1.404], white: [1.03, 1.146], lamps: 0.75, fold: 1.315, screen: [-1.304, 1.932, -0.883, 2.438], painted: true },
  'everust-ouv': { url: '/models/everust_ouv.glb', front: [0.8, 1.053], rear: [0.84, 1.224], white: [0.82, 1.025], lamps: 0.428, fold: 0.993, painted: true },
  ambul: { url: '/models/sprynter_ambulance.glb', front: [0.84, 1.04], rear: [0.92, 1.3], white: [0.92, 1.102], lamps: 0.415, fold: 0.98, screen: [-2.263, 1.613, -1.682, 2.281], painted: true },
};

/** A lorry, bus or motorcycle made in Blender. It has no doors, bonnet or bumpers of its own to lose, so CarModel can't wear it: the fleet draws it (traffic/fleet.ts), for the traffic and
 * for whoever drives one. front, rear and lamps are as in Fit, but lamps counts from the height the fleet flashes that sort of vehicle at: 1 m for a lorry or a bus, 0.72 m for anything else.
 * The paint is in the body's own picture, so these are never tinted. */
export interface Frame { url: string; front: [number, number]; rear: [number, number]; lamps: number;
  /** A bus's signs: the height of the panel over the windscreen, of the number behind the front door and how far that is from the nose, and of the number in the rear window. */ signs?: { front: number; side: [y: number, z: number]; rear: number };
  /** Where a motorcycle's rider sits (see traffic/riders.ts), in the body's own axes. */ mount?: Mount }
/** A rider's hips, and the right hand, knee and foot, as [x, y, z] in metres with the road at 0 and the nose along -z. lean: how far forward the back tips, in radians. */
export interface Mount { hip: P; hand: P; knee: P; foot: P; lean: number }
type P = [number, number, number];
/** By the id of the design each one is of, as SHELLS is for cars. */
export const FRAMES: Record<string, Frame> = {
  'r1250-police': { url: '/models/r1250_police.glb', front: [0.25, 0.9], rear: [0.32, 0.69], lamps: 0.08, mount: { hip: [0, 0.95, 0.27], hand: [0.36, 1.06, -0.21], knee: [0.27, 0.86, -0.13], foot: [0.24, 0.4, 0.08], lean: 0.1 } },
  'f800-police': { url: '/models/f800_police.glb', front: [0.2, 1], rear: [0.1, 0.85], lamps: 0.26, mount: { hip: [0, 1, 0.25], hand: [0.36, 1.12, -0.25], knee: [0.26, 0.9, -0.14], foot: [0.22, 0.42, 0.1], lean: 0.12 } },
  redscorpyon: { url: '/models/redscorpyon.glb', front: [0.2, 0.75], rear: [0.17, 0.72], lamps: 0.03, mount: { hip: [0, 0.9, 0.3], hand: [0.33, 1.04, -0.17], knee: [0.17, 0.86, -0.1], foot: [0.13, 0.42, -0.12], lean: 0.08 } },
  redrhyno: { url: '/models/redrhyno.glb', front: [0.8, 0.9], rear: [0.86, 0.9], lamps: 0.18 },
  'pump-ladder': { url: '/models/pump_ladder.glb', front: [1.1, 0.89], rear: [1.1, 1.17], lamps: -0.11 },
  /* the older fire engine, the one met in traffic */ fireeng: { url: '/models/fireeng.glb', front: [1.1, 0.89], rear: [1.1, 1.17], lamps: -0.11 },
  cpl60: { url: '/models/cpl60.glb', front: [1.1, 0.89], rear: [1.1, 1.17], lamps: -0.11 },
  fivetonner: { url: '/models/fivetonner.glb', front: [1, 0.93], rear: [1, 1.07], lamps: -0.07 },
  'f55-ambulance': { url: '/models/f55_ambulance.glb', front: [0.88, 1.2], rear: [1.05, 0.93], lamps: 0.2 },
  b12: { url: '/models/byt_bc12.glb', front: [1.1, 0.88], rear: [1, 1.1], lamps: -0.2, signs: { front: 2.5, side: [2.32, 2.45], rear: 2.32 } },
  c6: { url: '/models/byt_c6.glb', front: [1.1, 0.95], rear: [0.97, 1.1], lamps: -0.29, signs: { front: 2.5, side: [2.32, 2.4], rear: 2.32 } },
  lm312: { url: '/models/lynkker_lm312.glb', front: [1.1, 0.95], rear: [1.03, 1.15], lamps: -0.29, signs: { front: 2.5, side: [2.32, 2.4], rear: 2.32 } },
  k9: { url: '/models/byt_k9.glb', front: [1.1, 0.95], rear: [0.97, 1.1], lamps: -0.29, signs: { front: 2.5, side: [2.32, 2.4], rear: 2.32 } },
};
/** Every body made in Blender, for the fleet. */
export const BODIES: Record<string, Fit | Frame> = { ...SHELLS, ...FRAMES };
/** Whether a design comes ready painted, markings and all: a paint chosen for it changes nothing but the finish. */
export const painted = (id: string): boolean => !!FRAMES[id] || !!SHELLS[id]?.painted;

/** Loads a body made in Blender, for CarModel.wear() or the fleet. The loader is fetched only when this is called. */
export async function loadShell(id = 'aldis'): Promise<Object3D> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return (await new GLTFLoader().loadAsync(BODIES[id].url)).scene;
}
