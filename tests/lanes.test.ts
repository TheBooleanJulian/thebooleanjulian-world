import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Street } from '../src/game/mapfile.ts';
import { EDGE, streetStrip } from '../src/game/streets.ts';

const street = (pts: Street['pts'], one = true): Street => ({ id: 1, name: '', rank: 2, link: false, one, lit: 0, pts });
const edges = (s: Street) => { const st = streetStrip(s); return Array.from({ length: st.n }, (_, i) => ({ s: st.x[i], right: st.z[i] + st.tx[i] * st.half[i], left: st.z[i] - st.tx[i] * st.half[i], z: st.z[i] })); };

test('where a lane is added, the divider and the lanes beside it run on straight and the kerb steps out', () => {
  const e = edges(street([[0, 0, 1.2, 3, 0, 0], [100, 0, 1.2, 3, 0, 0], [120, 0, 1.2, 4, 0, 0], [200, 0, 1.2, 4, 0, 0], [220, 0, 1.2, 3, 0, 0], [300, 0, 1.2, 3, 0, 0]]));
  for (const p of e) assert.ok(Math.abs(p.right - (3 * 1.8 + EDGE)) < 0.05, `the right edge strays to ${p.right.toFixed(2)} at ${p.s.toFixed(0)}`);
  const wide = e.filter(p => p.s > 122 && p.s < 198); assert.ok(wide.length > 3 && wide.every(p => Math.abs(p.right - p.left - (4 * 3.6 + 2 * EDGE)) < 0.05));
});
test('a street that ends wider than it began still ends where the map has it, and never leans over the divider', () => {
  const e = edges(street([[0, 0, 1.2, 2, 0, 0], [150, 0, 1.2, 2, 0, 0], [170, 0, 1.2, 4, 0, 0], [260, 0, 1.2, 4, 0, 0]])), z = e.map(p => p.z);
  assert.ok(Math.abs(z[0]) < 1e-6 && Math.abs(z[z.length - 1]) < 1e-6); for (const p of e) assert.ok(p.right <= (p.s < 150 ? 2 : 4) * 1.8 + EDGE + 0.05);
  for (const p of e) for (const q of e) if (q.s - p.s > 15 && q.s - p.s < 30) assert.ok(Math.abs(q.right - p.right) / (q.s - p.s) < 0.06 /* two lanes, 7.2 m, come in over 20 m: 0.18 when both sides moved */, `the lanes swing at ${p.s.toFixed(0)}`);
});
test('on a two-way street the line between the two ways runs straight past a turning lane', () => {
  const st = streetStrip(street([[0, 0, 1.2, 1, 1, 0], [100, 0, 1.2, 1, 1, 0], [115, 0, 1.2, 2, 1, 0], [160, 0, 1.2, 2, 1, 0], [175, 0, 1.2, 1, 1, 0], [300, 0, 1.2, 1, 1, 0]], false));
  for (let i = 0; i < st.n; i++) { if (st.x[i] > 100 && st.x[i] < 115 || st.x[i] > 160 && st.x[i] < 175) continue; assert.ok(Math.abs(st.z[i] - st.half[i] + EDGE + st.street!.f[i] * 3.6) < 0.05, `${st.x[i]}`); }
});
test('a street keeps the metres of the map along it, which lots and crossings are given in', () => {
  const st = streetStrip(street([[0, 0, 1.2, 2, 0, 0], [80, 0, 1.2, 2, 0, 0], [80, 60, 1.2, 3, 0, 0], [80, 160, 1.2, 3, 0, 0]])); assert.ok(Math.abs(st.s[st.n - 1] - 240) < 1e-6); for (let i = 1; i < st.n; i++) assert.ok(st.s[i] > st.s[i - 1]);
});
test('a corner of the map is rounded, close to where it was', () => {
  const st = streetStrip(street([[0, 0, 1.2, 2, 0, 0], [80, 0, 1.2, 2, 0, 0], [150, 25, 1.2, 2, 0, 0]])); let near = 9, sharp = 0;
  for (let i = 0; i < st.n; i++) { near = Math.min(near, Math.hypot(st.x[i] - 80, st.z[i])); if (i) sharp = Math.max(sharp, Math.acos(Math.min(1, st.tx[i] * st.tx[i - 1] + st.tz[i] * st.tz[i - 1]))); }
  assert.ok(near < 0.6, `${near}`); assert.ok(sharp < 0.15, `${sharp}`);
});
test('no road shader works out a line inside a branch that differs from pixel to pixel', () => { // there fwidth is undefined, and stray dotted lines appear in the lanes
  for (const f of ['material', 'street-material']) assert.doesNotMatch(readFileSync(new URL(`../src/roads/${f}.ts`, import.meta.url), 'utf8'), /if \([^;{]*\bk\b[^;{]*\)\s*\{?[^;]*\bline\(/);
});
