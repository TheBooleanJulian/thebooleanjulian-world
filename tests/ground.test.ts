import { test } from 'node:test';
import assert from 'node:assert/strict';
import { net } from './helpers.ts';
import { buildChunk, chunksOf } from '../src/roads/chunk.ts';
import { GRASS, FLAT } from '../src/roads/land.ts';
import { makeStrip, StripIndex, type Strip } from '../src/roads/strip.ts';
import { buildStreets } from '../src/roads/street-chunk.ts';
import { CUT_MARGIN, GRID, cutAt, cutQuad } from '../src/game/ground.ts';
import { FLAG } from '../src/game/netfile.ts';

/** A straight strip running north along z, its samples `step` metres apart. */
function road(up: number, half = 7, flags = 0, n = 11): Strip {
  const st = makeStrip('t', 'T', 'street', 2, Array.from({ length: n }, (_, i) => ({ x: 0, y: 0, z: i * 4, half })));
  for (let i = 0; i < st.n; i++) { st.up[i] = up; st.flags[i] = flags; }
  return st;
}
/** A point `lateral` metres right of the centreline part way along segment i. */
const beside = (st: Strip, i: number, lateral: number, f = 0): [number, number] => {
  const mix = (v: Float64Array) => v[i] + (v[i + 1] - v[i]) * f;
  return [mix(st.x) - mix(st.tz) * lateral, mix(st.z) + mix(st.tx) * lateral];
};
/** Ray-cast point in the quad returned by cutQuad. */
function inside(q: ReturnType<typeof cutQuad>, x: number, z: number): boolean {
  let hit = false;
  for (let a = 0, b = 3; a < 4; b = a++) { const ax = q[a * 2], az = q[a * 2 + 1], bx = q[b * 2], bz = q[b * 2 + 1]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit; }
  return hit;
}

test('the ground cut lies inside the wall face and still covers the road', () => {
  assert.ok(CUT_MARGIN > 0 && CUT_MARGIN <= 0.28, `margin ${CUT_MARGIN} must tuck under the 0.28 m street wall`);
  const st = road(0.8);
  for (let i = 0; i < st.n - 1; i++) {
    const q = cutQuad(st, i), f = 0.5;
    for (const lat of [-st.half[i] + 0.05, 0, st.half[i] - 0.05]) { const [x, z] = beside(st, i, lat, f); assert.ok(inside(q, x, z), `road at ${lat} m must be cut out`); }
    // The ground beyond the wall face (0.28 m on streets, 0.35 m on expressways) must stay, so it meets the wall.
    for (const lat of [st.half[i] + 0.29, st.half[i] + 0.36, -(st.half[i] + 0.29)]) { const [x, z] = beside(st, i, lat, f); assert.ok(!inside(q, x, z), `ground ${lat} m out must remain`); }
  }
});

test('every sunken segment of the real network cuts only out to the road edge', () => {
  let low = 0, above = 0;
  for (const st of net.strips) for (let i = 0; i < st.n - 1; i++) {
    if ((st.flags[i] & FLAG.roof) && (st.flags[i + 1] & FLAG.roof)) continue;
    const q = cutQuad(st, i), mn = Math.min(st.up[i], st.up[i + 1]);
    if (mn <= GRASS) {
      low++;
      const [inX, inZ] = beside(st, i, st.half[i] - 0.05, 0.5), [outX, outZ] = beside(st, i, st.half[i] + 0.36, 0.5);
      assert.ok(inside(q, inX, inZ)); assert.ok(!inside(q, outX, outZ));
    } else {
      above++;
      assert.equal(cutAt(st, i), false);
    }
  }
  assert.ok(low > 1000 && above > 1000, `expected both kinds of segment, got ${low} low and ${above} above`);
});

test('a road just below the grass is cut, one above it is left covered', () => {
  const just = road(1.0), on = road(1.2), roofed = road(0.5, 7, FLAG.roof), portal = road(1.0);
  portal.flags[0] = FLAG.roof;
  for (let i = 0; i < just.n - 1; i++) {
    assert.equal(cutAt(just, i), true, '1.0 m is below the 1.08 m grass');
    assert.equal(cutAt(on, i), false, '1.2 m stands above the grass');
    assert.equal(cutAt(roofed, i), false, 'a roofed tunnel keeps the ground over it');
  }
  assert.equal(cutAt(portal, 0), true, 'a tunnel mouth opens the ground');
});

test('a road below the grass gets a wall, not a guardrail that sits in the cut', () => {
  const st = road(0.9, 7, FLAG.wallL | FLAG.wallR), ref = chunksOf([st])[0], data = buildChunk(ref, new StripIndex([st]));
  const top = Math.max(...data.solid.pos.filter((_, k) => k % 3 === 1));
  assert.ok(top > GRASS + 0.5, `wall top ${top.toFixed(2)} must stand above the grass`);
  assert.equal(data.metal.pos.length, 0, 'no guardrail below the grass');
});

test('a street below its kerb gets a retaining wall that meets the ground', () => {
  const st = road(0.9);
  st.street = { name: 'T', rank: 3, link: false, one: false, lit: 0, f: new Uint8Array(st.n), b: new Uint8Array(st.n), level: new Int8Array(st.n) };
  const data = buildStreets([{ strip: st, from: 0, to: st.n - 1 }], new StripIndex([st]), 0, 0, [], () => false);
  const top = Math.max(...data.solid.pos.filter((_, k) => k % 3 === 1));
  assert.ok(top > GRASS + 0.5, `street wall top ${top.toFixed(2)} must stand above the grass`);
});

test('the ground grid is finer near the player and every line is a whole 8 m step', () => {
  const near = GRID.filter(v => v >= 0);
  for (const v of GRID) assert.ok(v % 8 === 0, `grid line ${v} on the 8 m lattice`);
  assert.equal(GRID[GRID.length - 1], 7168);
  const fine = near.filter(v => v <= 256);
  assert.equal(fine.length, 33);
  for (let i = 1; i < fine.length; i++) assert.equal(fine[i] - fine[i - 1], 8, 'spacing of 8 m out to 256 m');
  assert.ok(GRID.length <= 261, `sensible vertex count: ${GRID.length ** 2}`);
});
