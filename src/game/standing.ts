import { FLAT, type Land } from '../roads/land.ts';
import { KIND, type Building } from './cityfile.ts';

/** The lowest ground along an outline, looked at every 20 m or so. */
export function lowest(r: number[], land: Land): number { let low = Infinity; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 20)); for (let k = 0; k < n; k++) low = Math.min(low, land.at(r[i] + (dx * k) / n, r[i + 1] + (dz * k) / n)); } return low; }
/** Where a building stands. lie: the level its heights count from. base: how far above that it starts. foot: its lowest point; without a base it goes down to the lowest ground round it, so that no corner hangs over a slope. */
export function standing(b: Building, land: Land = FLAT): { lie: number; foot: number; base: number } { const r = b.ring, n = r.length / 2, base = b.kind === KIND.canopy ? b.height - 0.5 : b.base ?? 0, lie = [0, n >> 2, n >> 1, (3 * n) >> 2].reduce((a, q) => a + land.at(r[q * 2], r[q * 2 + 1]), 0) / 4 + 0.9; return { lie, base, foot: base > 0 ? base + lie : lowest(r, land) - 0.5 }; }
