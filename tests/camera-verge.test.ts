import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toVerge, VERGE } from '../tools/camera-verge.ts';

// A two-lane road (7 m wide) running due north from (0, 0) to (0, 100).
const road = { a: { e: 0, n: 0 }, b: { e: 0, n: 100 }, half: 3.5 };
const near = (x: number, y: number) => Math.abs(x - y) < 1e-9;

test('a camera on the centreline moves to the verge, clear of the lanes', () => {
  const p = toVerge({ e: 0, n: 50 }, road);
  assert.ok(near(Math.abs(p.e), road.half + VERGE), `got ${p.e}`);
  assert.ok(near(p.n, 50));
});

test('a camera on the east side stays on the east side', () => {
  const p = toVerge({ e: 1, n: 50 }, road);
  assert.ok(near(p.e, road.half + VERGE));
  assert.ok(near(p.n, 50));
});

test('a camera on the west side stays on the west side', () => {
  const p = toVerge({ e: -1, n: 50 }, road);
  assert.ok(near(p.e, -(road.half + VERGE)));
});

test('a camera already on the verge is left where it is', () => {
  const at = { e: road.half + VERGE + 3, n: 50 };
  assert.deepEqual(toVerge(at, road), at);
});

test('a camera beyond the end of the road is measured from the end', () => {
  const far = { e: 2, n: 110 };
  assert.deepEqual(toVerge(far, road), far);
});
