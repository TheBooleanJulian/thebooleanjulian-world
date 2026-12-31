import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACROSS, COVER, LAND, SQUARE } from '../src/game/mapfile.ts';
import { FLAG } from '../src/game/netfile.ts';
import { piers, roadPiers } from '../src/roads/piers.ts';
import type { Strip } from '../src/roads/strip.ts';
import { island, land, net } from './helpers.ts';

test('a pillar that would stand on a road moves along the deck, or becomes a pair at its sides', () => {
  assert.deepEqual(piers(100, 28, 28, [5], () => true).map(p => p.s), [28, 56, 84]);
  assert.deepEqual(piers(50, 28, 28, [5], s => s > 33).map(p => p), [{ s: 34, at: [0] }]);
  assert.deepEqual(piers(50, 28, 28, [5], (_, u) => u !== 0), [{ s: 28, at: [-5, 5] }]);
  assert.deepEqual(piers(50, 28, 28, [5], (_, u) => u > 0), [{ s: 28, at: [5] }]);
  assert.deepEqual(piers(50, 28, 28, [5], () => false), []);
});
test('a deck built in pieces gets each pillar once', () => {
  const free = (s: number) => s % 11 > 3, whole = piers(400, 28, 28, [], free), parts = [0, 90, 150, 290].flatMap((a, i, l) => piers(400, 28, 28, [], free, a, l[i + 1] ?? 401)); assert.deepEqual(parts, whole);
});
test('raised roads all over the island stand on pillars, none of them in water or on a road below', () => {
  const isl = island(), cover = (x: number, z: number) => { const a = Math.floor(x / SQUARE), b = Math.floor(z / SQUARE), t = isl.tiles.get(`${a}_${b}`); return t ? t.cover[Math.floor((z - b * SQUARE) / COVER) * ACROSS + Math.floor((x - a * SQUARE) / COVER)] : LAND.water; }, wet = (x: number, z: number) => cover(x, z) === LAND.water;
  let many = 0, bare = 0, spans = 0; const wrong: string[] = [];
  const look = (st: Strip, every: number, lowest: number, deck: number, holds: (i: number) => boolean) => { const list = roadPiers(st, isl.all, every, lowest, deck, holds, 0, st.n - 1, wet); many += list.length;
    for (const p of list) for (const u of p.at) { const x = p.x - p.tz * u, z = p.z + p.tx * u; if (wet(x, z)) wrong.push(`${st.id} ${p.s.toFixed(0)} in water`); if (isl.all.at(x, z, 0.5).some(h => h.y < p.top)) wrong.push(`${st.id} ${p.s.toFixed(0)} on a road`); }
    // Dry stretches of high deck, and those longer than three spans without a pillar.
    let from = -1; for (let i = 0; i < st.n; i++) { const up = st.up[i] > lowest && holds(i) && !wet(st.x[i], st.z[i]); if (up && from < 0) from = st.s[i]; if ((!up || i === st.n - 1) && from >= 0) { const to = st.s[i], at = [from, ...list.map(p => p.s).filter(s => s > from && s < to), to]; if (to - from > every * 1.5) { spans++; if (at.some((s, k) => k && s - at[k - 1] > every * 3)) bare++; } from = -1; } } };
  for (const st of net.strips) look(st, 36, 3.2, 1.2, i => !(st.flags[i] & FLAG.roof)); for (const st of isl.streets) look(st, 28, 3.4, 1, i => st.street!.level[i] > 0);
  console.log(`${many} pillars; ${bare} of ${spans} raised stretches have a long gap`); assert.deepEqual(wrong, []); assert.ok(many > 2500, `${many}`); assert.ok(bare < spans * 0.06, `${bare} of ${spans}`); void land;
});
