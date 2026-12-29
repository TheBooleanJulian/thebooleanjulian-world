// Bus stops: which kinds there are, how much room each takes, and where each stop of the map stands (public/map/stops.json, by tools/build-stops.ts).
import type { Tile } from './mapfile.ts';

/** flat: the modern shelter. curved: the older one. short: one bay of the modern one, where the road has no room for more. post: only the pole. */
export type Kind = 'flat' | 'curved' | 'short' | 'post';
/** x runs the way the buses go, z towards the road, both from the middle; the paving's top is 0. All as in models/bus_stop. */
export const FRONT = 1.6, BACKS: Record<Kind, number> = { flat: -1.55, curved: -1.55, short: -1.55, post: 0.1 };
/** Where the paving begins and ends along the road. */
export const SIZES: Record<Kind, [number, number]> = { flat: [-4.0, 4.9], curved: [-4.4, 5.3], short: [-2.2, 3.1], post: [-0.6, 0.6] };
export const POLE: Record<Kind, number> = { flat: 4.65, curved: 5.05, short: 2.85, post: 0 };
export const KINDS: Record<Kind, { display: boolean }> = { flat: { display: true }, curved: { display: true }, short: { display: false }, post: { display: false } };
/** Where a stop stands. y: its paving. slope: how much it rises for each metre along x. way: the street and the direction it serves, as buses.json names them. */
export interface Sited { kind: Kind; x: number; y: number; z: number; yaw: number; slope: number; display: boolean; way: string }

/** By square of the map, in the order of that square's stops; 0 where a stop is on no street. */
export type StopFile = Record<string, ([kind: number, x: number, y: number, z: number, yaw: number, slope: number, display: 0 | 1, way: string] | 0)[]>;
const NAMES: Kind[] = ['flat', 'curved', 'short', 'post'];
export const pack = (p: Sited | null): StopFile[string][number] => p ? [NAMES.indexOf(p.kind), +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(4), +p.slope.toFixed(4), p.display ? 1 : 0, p.way] : 0;
/** Gives each stop of a square its place. */
export function site(tile: Pick<Tile, 'stops'>, list: StopFile[string] | undefined) { tile.stops.forEach((o, i) => { const p = list?.[i]; if (p) o.at = { kind: NAMES[p[0]], x: p[1], y: p[2], z: p[3], yaw: p[4], slope: p[5], display: !!p[6], way: p[7] }; }); }
/** From a stop's own measure to the map's. */
export const spotOf = (p: Sited, u: number, v: number): [number, number] => [p.x + Math.cos(p.yaw) * u + Math.sin(p.yaw) * v, p.z - Math.sin(p.yaw) * u + Math.cos(p.yaw) * v];
