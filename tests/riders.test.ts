import { test } from 'node:test';
import assert from 'node:assert/strict';
import { island, net, place } from './helpers.ts';
import { frameAt } from '../src/roads/strip.ts';
import { Town, type Block } from '../src/traffic/town.ts';
import { Traffic, type Vehicle } from '../src/traffic/traffic.ts';

const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** What kind of two-wheeler it is, if it is one: naked, sport, moped, adventure, scooter, bicycle or pmd. */
const style = (c: Vehicle) => c.model.body.type === 'rider' ? c.model.body.style : null, SLOW = ['scooter', 'bicycle', 'pmd'];

test('no bicycle, e-scooter or scooter is met on an expressway or a semi-expressway, and motorcycles still are', () => {
  let bikes = 0; const bad = new Set<string>();
  for (const [k, [id, s]] of ([['LBR-E', 2500], ['LBR-W', 1500], ['PIE-W', 21500], ['CTE-S', 8800], ['TPE-E', 4000], ['ECP-W', 6000]] as [string, number][]).entries()) {
    const t = new Traffic(net.index, null, dice(k + 11)), to = place(id, s), f = frameAt(to.strip, to.s), p = { x: f.x, y: f.y + 30, z: f.z, vx: 0, vz: 0, length: 4.3, width: 1.8 }; t.target = 90; t.populate(p, true);
    for (let i = 0; i < 40 * 30; i++) { t.step(1 / 30, p); if (i % 15) continue; t.populate(p); for (const c of t.cars) { const q = style(c); if (!q) continue; bikes++; if (SLOW.includes(q)) bad.add(`${c.model.id} at ${id}`); } } }
  assert.deepEqual([...bad], []); assert.ok(bikes > 300, `${bikes} sightings of motorcycles`);
});
test('they are met on the streets, and bicycles and e-scooters keep off the highways there', () => {
  const isl = island(), byId = new Map(isl.streets.map(s => [s.id, s])), blocks: Block[] = [...isl.tiles].map(([key, tile]) => ({ key, tile, strips: tile.streets.map(s => byId.get(`street ${s.id}`)!) })), seen = new Set<string>(); let high = 0, all = 0;
  for (const [x, z] of [[9794, -6200], [6900, 3400] /* Nicoll Highway */]) { const t = new Town(isl.all, null, () => 2, dice(5)), p = { x, y: 1e3, z, vx: 0, vz: 0, length: 4.6, width: 1.8 }; for (const b of blocks) { const [a, c] = b.key.split('_').map(Number); if (Math.hypot(a * 2000 + 1000 - x, c * 2000 + 1000 - z) < 2600) t.add(b); } t.target = 80; t.populate(p, true);
    for (let i = 0; i < 90 * 30; i++) { t.step(1 / 30, p); if (i % 15) continue; t.populate(p); for (const c of t.cars) { const q = style(c); if (!q) continue; seen.add(q); if (c.town) { all++; if (c.strip.street!.rank === 0) high++; } } } }
  for (const q of SLOW) assert.ok(seen.has(q), `no ${q} on the streets`); assert.ok(all > 200, `${all}`); assert.equal(high, 0);
});
