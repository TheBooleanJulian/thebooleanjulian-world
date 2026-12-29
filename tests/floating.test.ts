import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KIND } from '../src/game/cityfile.ts';
import { areaOf, middleOf } from '../src/game/shapes.ts';
import { lowest, standing } from '../src/game/standing.ts';
import { FLAT } from '../src/roads/land.ts';
import { hanging, inside, keepsAir, mend } from '../tools/floating.ts';
import { island, land } from './helpers.ts';
const isl = island(), square = (x: number, z: number, r: number) => [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r], box = (x: number, z: number, r: number, height: number, base?: number) => ({ kind: KIND.office, height, seen: true, ring: square(x, z, r), ...(base && { base }) });
/** What still has nothing near enough to hold it: six with a carriageway in the way of anything beneath, and a covered walkway; then the OUE Link bridge and a roof that keepsAir leaves in the air on purpose. */
const LEFT = [[19724, -2696], [9900, -7426], [3991, 4686], [3671, 5485], [10912, -8449], [4714, 3676], [9852, -8637], [4389, 5994], [10788, -8543]];

test('no piece of a building on the map hangs in the air, but for the known few over a road', t => {
  const loose = hanging([...isl.tiles.values()].flatMap(q => [...q.buildings, ...q.parts ?? []]), land).filter(p => p.b.kind !== KIND.canopy && !p.held).map(p => middleOf(p.b.ring)); t.diagnostic(`${loose.length} hang`);
  assert.deepEqual(loose.filter(([x, z]) => !LEFT.some(([a, b]) => Math.hypot(a - x, b - z) < 5)).map(p => p.map(Math.round)), []); assert.ok(loose.length <= LEFT.length);
});
test('no piece that reaches the ground stands on a carriageway', () => {
  const bad: number[][] = []; for (const q of isl.tiles.values()) for (const b of q.parts ?? []) if (!b.base) for (let i = 0; i < b.ring.length; i += 2) if (isl.all.at(b.ring[i], b.ring[i + 1]).some(h => { const up = h.strip.up[h.i]; return up > -6 && up < 6; })) { bad.push(middleOf(b.ring).map(Math.round)); break; } assert.deepEqual(bad, []);
});
test('the podium at Raffles Boulevard stands on the ground, and the SkyPark still hangs between its towers', () => {
  const all = [...isl.tiles.values()].flatMap(q => [...q.buildings, ...q.parts ?? []]), at = (x: number, z: number) => all.filter(b => inside(b.ring, x, z)); assert.ok(at(4854, 5126).some(b => !b.base), 'the tower beside the road has walls to the ground');
  assert.ok(at(5258, 6010).some(b => b.base! > 190 && areaOf(b.ring) > 12000));
});
test('tells what hangs from what is held, and mends it', () => {
  const never = () => false, run = (list: ReturnType<typeof box>[], clear = () => true) => { const out = [...list]; const r = mend(out, FLAT, clear, () => true); return { out, left: r.left.length, ...r.tally }; }, held = (...l: ReturnType<typeof box>[]) => hanging(l, FLAT).every(p => p.held);
  assert.ok(!held(box(0, 0, 10, 30, 10)), 'alone in the air'); assert.ok(held(box(0, 0, 10, 10), box(0, 0, 10, 30, 10)), 'on a lower piece'); assert.ok(!held(box(0, 0, 10, 5), box(0, 0, 10, 30, 10)), 'the lower piece is too low');
  assert.ok(held(box(0, 0, 10, 30), box(15, 0, 5, 20, 10)), 'sticks out 10 m from its neighbour'); assert.ok(!held(box(0, 0, 10, 30), box(30, 0, 20, 20, 10)), 'sticks out 40 m'); assert.ok(held(box(0, 0, 10, 10.8, 10)), 'a canopy');
  const a = run([box(0, 0, 10, 30, 10), box(0, 0, 10, 50, 30)]); assert.equal(a.left, 0); assert.equal(a.out[0].base, undefined); assert.equal(a.out[1].base, 30, 'only the lowest comes down');
  const b = run([box(0, 0, 10, 5), box(0, 0, 10, 30, 10)]); assert.equal(b.left, 0); assert.ok(Math.abs(b.out[1].base! - 5) < 0.01); assert.equal(run([box(0, 0, 10, 30, 10)], never).left, 1, 'nothing goes down onto a road');
});
test('bridges and roofs are kept as drawn: nothing goes beneath them and nothing lowers them', () => {
  assert.ok(keepsAir({ building: 'bridge' }) && keepsAir({ man_made: 'bridge' }) && keepsAir({ bridge: 'yes' }) && keepsAir({ building: 'roof' }) && keepsAir({ 'building:part': 'roof' }));
  assert.ok(!keepsAir({ bridge: 'no' }) && !keepsAir({ building: 'commercial' }) && !keepsAir({}), 'other buildings are not kept');
  const low = box(0, 0, 10, 5), high = box(0, 0, 10, 30, 10), out = [low, high], r = mend(out, FLAT, () => true, () => true, b => b === high);
  assert.equal(high.base, 10, 'not lowered onto what is below'); assert.equal(out.length, 2, 'no blocks beneath'); assert.equal(r.tally.blocks + r.tally.lowered + r.tally.grounded, 0);
  assert.equal(r.left.length, 1, 'still counted as hanging');
});
/** The four bridges and roofs that hung before the fix (plan metres, from the audit): none may have blocks beneath it now. */
const KEPT = [[4389.08, 5993.63], [11073.72, -7131.75], [10912.57, -8448.8], [10787.62, -8543.44]];
test('no bridge or roof of the four that hung has blocks beneath it on the map', () => {
  const all = [...isl.tiles.values()].flatMap(q => [...q.buildings, ...q.parts ?? []]);
  for (const [x, z] of KEPT) {
    const pieces = all.filter(b => Math.hypot(middleOf(b.ring)[0] - x, middleOf(b.ring)[1] - z) < 3); assert.ok(pieces.length > 0, `a piece at ${x}, ${z}`);
    for (const p of pieces) { const top = standing(p, land).foot + 0.5, beneath = all.filter(o => o !== p && areaOf(o.ring) < areaOf(p.ring) && inside(p.ring, ...middleOf(o.ring)) && standing(o, land).lie + o.height <= top); assert.deepEqual(beneath.map(o => middleOf(o.ring).map(Math.round)), [], `${x}, ${z}`); }
  }
});
test('a building on a slope reaches the lowest ground along its walls', () => {
  const dip = { at: (x: number) => Math.min(0, Math.abs(x) - 30) }, b = box(0, 0, 60, 20); assert.ok(lowest(b.ring, dip) < -19); assert.ok(standing(b, dip).foot < -19);
});
