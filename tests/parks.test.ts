import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { ACROSS, COVER, LAND, packTile, SQUARE, unpackTile } from '../src/game/mapfile.ts';
import { layWalks, offWalk, type PathFile, walksOf } from '../src/game/paths.ts';
import { island } from './helpers.ts';

const isl = island(), file = JSON.parse(readFileSync(new URL('../public/map/paths.json', import.meta.url), 'utf8')) as PathFile, index = JSON.parse(readFileSync(new URL('../public/map/index.json', import.meta.url), 'utf8')) as { cover: { x: number; z: number; step: number; w: number; h: number } };
const cover = (x: number, z: number) => { const a = Math.floor(x / SQUARE), b = Math.floor(z / SQUARE), t = isl.tiles.get(`${a}_${b}`); return t ? t.cover[Math.floor((z - b * SQUARE) / COVER) * ACROSS + Math.floor((x - a * SQUARE) / COVER)] : LAND.water; };

test('the parks are on the map, and survive packing', () => {
  let cells = 0; for (const t of isl.tiles.values()) for (const v of t.cover) if (v === LAND.park) cells++; assert.ok((cells * COVER * COVER) / 1e6 > 15, `${cells}`);
  const t = [...isl.tiles.values()].find(t => t.cover.includes(LAND.park))!; assert.deepEqual(unpackTile(packTile(t)).cover, t.cover);
});
test('park connectors run over dry land, off the roads', () => {
  let km = 0, wet = 0, road = 0, many = 0; for (const k of Object.keys(file)) { assert.ok(isl.tiles.has(k), k); for (const w of walksOf(file, k)) { assert.ok(w.wide >= 2 && w.wide <= 5 && w.pts.length > 2); w.pts.forEach(([x, z], i) => { many++; if (i) km += Math.hypot(x - w.pts[i - 1][0], z - w.pts[i - 1][1]) / 1000; if (cover(x, z) === LAND.water) wet++; if (isl.all.at(x, z).some(h => Math.abs(h.strip.up[h.i] - 1.2) < 1)) road++; }); } }
  assert.ok(km > 250, `${km}`); assert.ok(wet <= many * 0.001, `${wet} of ${many} in water`); assert.ok(road <= many * 0.001, `${road} of ${many} on a road`);
});
test('a path is as wide as the map says, and a spot knows how far off it is', () => {
  const w = { wide: 4, pts: [[0, 0], [10, 0], [20, 0]] as [number, number][] }, m = layWalks([w], () => 1, 0, 0); assert.equal(m.pos.length, 18); assert.equal(m.idx.length, 12); assert.equal(Math.abs(m.pos[2] - m.pos[5]), 4); assert.equal(offWalk(w, 5, 3), 3); assert.equal(offWalk(w, 23, 4), 5);
  const [a, b, c] = m.idx.slice(0, 3).map(i => [m.pos[i * 3], m.pos[i * 3 + 2]]); assert.ok((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0, 'it faces up');
});
test('the coarse view, which the round map and the world both fall back on, has the water of the squares', () => {
  const f = index.cover, far = gunzipSync(readFileSync(new URL('../public/map/cover.bin', import.meta.url))); let wrong = 0, all = 0;
  for (let j = 0; j < f.h; j += 3) for (let i = 0; i < f.w; i += 3) { const x = f.x + i * f.step, z = f.z + j * f.step; if (!isl.tiles.has(`${Math.floor(x / SQUARE)}_${Math.floor(z / SQUARE)}`)) continue; let wet = 0; for (let k = 0; k < 16; k++) if (cover(x + ((k & 3) + 0.5) * COVER, z + ((k >> 2) + 0.5) * COVER) === LAND.water) wet++; all++; if ((wet === 16 && far[j * f.w + i] !== LAND.water) || (wet === 0 && far[j * f.w + i] === LAND.water)) wrong++; }
  assert.ok(all > 5000); assert.equal(wrong, 0);
});
