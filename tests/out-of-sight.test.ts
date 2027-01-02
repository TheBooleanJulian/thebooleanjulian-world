import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FARTHEST, QUALITY } from '../src/core/quality.ts';
import { StripIndex } from '../src/roads/strip.ts';
import { ParkedCars } from '../src/traffic/parked.ts';
import { Town } from '../src/traffic/town.ts';
import { Traffic, type Player, type Vehicle } from '../src/traffic/traffic.ts';
import { net, place } from './helpers.ts';

const at = (x: number, z: number): Player => ({ x, y: 0, z, vx: 0, vz: 0, length: 4.5, width: 1.8 });
/** An expressway with one vehicle on it, and how it stands. */
function road(how: Partial<Vehicle>) { const { strip: st, s } = place('TPE-E', 3000), i = st.s.findIndex(v => v >= s), t = new Traffic(net.index, null, () => 0.3); t.target = 60; t.populate(at(st.x[i], st.z[i]), true); const c = t.cars[0]; t.cars.length = 0; t.cars.push(c); t.target = 0; Object.assign(c, how); return { t, c }; }
const wreck = { loose: true, still: 60, speed: 0 }, jammed = { loose: false, still: 60, speed: 0 };

for (const [name, how] of [['a wreck', wreck], ['a car in a jam', jammed]] as const) for (const q of ['low', 'medium', 'high', 'ultra'] as const)
  test(`${name} stays while the player could see it and is cleared beyond the draw distance (${q}, ${QUALITY[q].draw} m)`, () => {
    const { t, c } = road(how); t.draw = QUALITY[q].draw;
    for (const d of [300, t.draw - 5]) { t.populate(at(c.x + d, c.z)); assert.ok(t.cars.includes(c), `still there from ${d} m`); }
    t.populate(at(c.x + t.draw + 5, c.z)); assert.ok(!t.cars.includes(c), 'cleared');
  });

test('it stays as long as any other player could see it', () => {
  const { t, c } = road(wreck); t.draw = 700; t.others = [{ x: c.x + FARTHEST - 5, z: c.z }]; t.populate(at(c.x + 5000, c.z)); assert.ok(t.cars.includes(c));
  t.others = [{ x: c.x + FARTHEST + 5, z: c.z }]; t.populate(at(c.x + 5000, c.z)); assert.ok(!t.cars.includes(c));
});

test('moving traffic still goes by distance from the player as before', () => {
  const { t, c } = road({ loose: false, still: 0, speed: 20 }); t.target = 1; t.draw = 2800; t.populate(at(c.x + 900, c.z)); assert.ok(t.cars.includes(c)); t.populate(at(c.x + 1000, c.z)); assert.ok(!t.cars.includes(c));
});

test('on streets: wrecks and jams go out of sight, and one waiting where the map ends goes home as before', () => {
  const t = new Town(new StripIndex([]), null, () => 2, () => 0.5), put = (how: object) => { const c = { x: 0, y: 0, z: 0, spots: [], body: null, speed: 0, ended: false, ...how } as never as Vehicle; (t.cars as Vehicle[]).push(c); return c; }; t.draw = 700;
  const a = put(wreck), b = put(jammed), end = put({ ...jammed, ended: true }); t.populate(at(180, 0)); assert.deepEqual([a, b, end].map(c => (t.cars as Vehicle[]).includes(c)), [true, true, false]);
  t.populate(at(695, 0)); assert.equal(t.cars.length, 2); t.populate(at(705, 0)); assert.equal(t.cars.length, 0);
});

test('a parked car that was shoved stays in sight too; the others go as before', () => {
  const t = new ParkedCars(new StripIndex([]), { at: () => 0 }, null), put = (how: object) => { const c = { x: 0, y: 0, z: 0, spots: [], body: null, lot: {}, ...how } as never as Vehicle; (t.cars as Vehicle[]).push(c); return c; }; t.draw = 700;
  const shoved = put({ ...wreck, shove: {} }), still = put({ still: 9 }); t.populate(at(400, 0)); assert.deepEqual([shoved, still].map(c => (t.cars as Vehicle[]).includes(c)), [true, false]); t.populate(at(705, 0)); assert.equal(t.cars.length, 0);
});
