import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { net } from './helpers.ts';
import { onRoad } from '../tools/settle-cameras.ts';

test('no speed or red light camera stands on the drawn road surface', () => {
  const cams = JSON.parse(readFileSync(new URL('../public/map/cameras.json', import.meta.url), 'utf8')) as [number, number, number, number][];
  const [sx, sz] = net.shift;
  const on = cams.filter(([x, z]) => onRoad(x - sx, z - sz)).map(([x, z]) => `(${x}, ${z})`);
  assert.deepEqual(on, [], `${on.length} camera(s) in the lane`);
});
