import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import RAPIER from '@dimforge/rapier3d-compat';
import { bays, type ParkingFile } from '../src/game/parking.ts';
import { NEAR, paving, solidsOf, standing } from '../src/game/busstops.ts';
import { FROM, paint, servicesAt } from '../src/game/stopboards.ts';
import { Solids } from '../src/game/solids.ts';
import { BACKS, FRONT, POLE, SIZES, site, type Kind, type Sited, spotOf, type StopFile } from '../src/game/stops.ts';
import { streetStrip } from '../src/game/streets.ts';
import { GRASS } from '../src/roads/land.ts';
import { StripIndex } from '../src/roads/strip.ts';
import { Buses, type BusFile } from '../src/traffic/services.ts';
import { Town, type Townsman } from '../src/traffic/town.ts';
import { chance, Siting, spots } from '../tools/stops.ts';
import { DT, island, land, net } from './helpers.ts';
const json = (p: string) => JSON.parse(readFileSync(new URL(`../public/map/${p}`, import.meta.url), 'utf8')), file = json('stops.json') as StopFile, isl = island(), siting = new Siting(isl.all, land, isl.tiles);
for (const [k, t] of isl.tiles) site(t, file[k]); const all = [...isl.tiles.values()].flatMap(t => t.stops), placed = all.filter(o => o.at), many = (k: Kind) => placed.filter(o => o.at!.kind === k).length;

test('every stop beside a street has a place, and hardly any less than a full shelter', t => {
  let before = 0; for (const o of all) { const w = siting.street(o); if (!w) { assert.ok(!o.at); continue; } const h = isl.all.at(o.x, o.z, 14).find(q => q.strip === w.st)!, st = w.st, off = (st.half[h.i] + 3.1) * w.side, had = !isl.all.at(st.x[h.i] - st.tz[h.i] * off, st.z[h.i] + st.tx[h.i] * off, 1.2).length; /* where the box shelters stood */ if (had) { before++; assert.ok(o.at, `${o.code} ${o.name} lost its shelter`); } }
  t.diagnostic(`${all.length} on the map, ${before} had a box shelter, ${placed.length} placed: flat ${many('flat')}, curved ${many('curved')}, short ${many('short')}, pole only ${many('post')}, with a display ${placed.filter(o => o.at!.display).length}`);
  assert.ok(placed.length >= before && before > 4700); assert.ok(many('short') + many('post') < 40); const share = many('curved') / placed.length; assert.ok(share > 0.4 && share < 0.5); assert.equal(chance('83139', 1), chance('83139', 1));
});
test('no stop stands on a road, a junction or a parking lot, or in the ground or above it', () => {
  const parking = json('parking.json') as ParkingFile, lots = new Map([...isl.tiles.values()].flatMap(t => t.streets.filter(s => parking[s.id]).map(s => [`street ${s.id}`, streetStrip(s, land, bays(parking, s.id))] as const))); let housed = 0;
  for (const o of placed) { const p = o.at!, w = siting.street(o)!, level = w.st.up[w.st.s.findIndex(q => q >= w.s - 0.01)]; assert.ok(Math.abs(p.slope) <= 0.121); let walls = false; for (const [u, v] of spots(p.kind)) { const [x, z] = spotOf(p, u, v), y = p.y + p.slope * u, g = land.at(x, z) + GRASS; assert.ok(!siting.paved(x, z, level, 0), `${o.code} ${o.name} is on a road`); assert.ok(y > g, `${o.code} is ${(g - y).toFixed(2)} m under the grass`); assert.ok(y - g < 1.55, `${o.code} floats`); if (siting.housed(x, z)) walls = true; } if (walls) housed++;
    const [x, z] = spotOf(p, 0, FRONT), own = lots.get(`street ${p.way.replace('-', '')}`); if (own?.street!.park) { const near = new StripIndex([own]).at(x, z, 8)[0]; const bay = near && own.street!.park.find(b => b.side === Math.sign(near.lateral) && near.s > b.from && near.s < b.from + b.many * (b.kind ? 2.4 : 5.4)); if (bay) assert.ok(Math.abs(near.lateral) - own.half[near.i] >= (bay.kind ? 4.8 : 2.4), `${o.code} is on a parking lot`); } }
  assert.ok(housed <= 8, `${housed} stops reach into a building`);
});
test('its solid parts keep behind the kerb and on its paving, and its model stands on the same spots', () => {
  for (const o of placed) for (const s of solidsOf(o.at!)) { const p = o.at!, dx = s.x - p.x, dz = s.z - p.z, u = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw), v = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw), [a, b] = SIZES[p.kind]; assert.ok(u > a && u < b && v + (s.long && s.tall < 0.5 ? s.r : 0) < FRONT && v > BACKS[p.kind]); }
  const p: Sited = { kind: 'flat', x: 1000, y: 12, z: -500, yaw: 0.7, slope: 0.05, display: true, way: '1' }, e = standing(p, 900, -600).elements, [x, z] = spotOf(p, 4, 1); assert.ok(Math.abs(e[0] * 4 + e[8] * 1 + e[12] + 900 - x) < 1e-6 && Math.abs(e[2] * 4 + e[10] * 1 + e[14] - 600 - z) < 1e-6 && Math.abs(e[1] * 4 + e[13] - 12.2) < 1e-6);
});
test('cars hit the columns and the pole, and wheels stand on the paving', () => {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }), solids = new Solids(RAPIER, world), p: Sited = { kind: 'curved', x: 30, y: 5, z: 40, yaw: 0.4, slope: 0.04, display: true, way: '1' }; solids.set(p, solidsOf(p), [paving(p)]); solids.update(30, 40); world.step();
  const cast = (u0: number, v0: number, u1: number, v1: number, up: number) => { const a = spotOf(p, u0, v0), b = spotOf(p, u1, v1), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return world.castRay(new RAPIER.Ray({ x: a[0], y: p.y + up, z: a[1] }, { x: (b[0] - a[0]) / l, y: 0, z: (b[1] - a[1]) / l }), l, true)?.timeOfImpact ?? null; };
  assert.ok(Math.abs(cast(0, 1.5, 0, -1.5, 1.6)! - 2.1) < 0.05, 'column'); assert.ok(cast(POLE.curved, 1.5, POLE.curved, 0, 2.2)! < 0.65, 'pole'); assert.equal(cast(-0.7, 1.5, -0.7, -0.4, 0.8), null); const [x, z] = spotOf(p, 0.6, 1.4), down = world.castRay(new RAPIER.Ray({ x, y: 7, z }, { x: 0, y: -1, z: 0 }), 4, true, undefined, (8 << 16) | 1)!; assert.ok(Math.abs(7 - down.timeOfImpact - 5.024) < 0.01, 'paving');
});
test('a bus on the street reaches every pole', t => {
  const streets = new Map(isl.streets.map(s => [s.id, s])); let far = 0, runs = 0; const file = json('buses.json') as BusFile;
  for (const o of placed) { const p = o.at!, st = streets.get(`street ${p.way.replace('-', '')}`)!, [x, z] = spotOf(p, POLE[p.kind], FRONT); if (file.streets[p.way]) runs++; let near = Infinity; for (let i = 0; i < st.n; i++) near = Math.min(near, Math.hypot(st.x[i] - x, st.z[i] - z) - st.half[i]); assert.ok(near < 12, `${o.code} ${near.toFixed(1)}`); if (near > 6) far++; }
  t.diagnostic(`${runs} stops have a service on their street in the bus data; ${far} have the pole more than 6 m past its nearest point`);
});
test('buses pull up with their nose at the pole and never touch a stop', t => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, town = new Town(isl.all, null, () => 2, rnd), keys = ['3_1', '4_1', '3_2', '4_2', '5_1', '5_2'].filter(k => isl.tiles.has(k)), index = new Map([...isl.streets].map(s => [s.id, s])); town.buses = new Buses(json('buses.json') as BusFile, net.strips);
  for (const k of keys) { const tile = isl.tiles.get(k)!; town.add({ key: k, tile, strips: tile.streets.map(s => index.get(`street ${s.id}`)!) }); }
  const near = keys.flatMap(k => isl.tiles.get(k)!.stops).filter(o => o.at), mid = near[Math.floor(near.length / 2)].at!, me = { x: mid.x, y: mid.y, z: mid.z + 40, vx: 0, vz: 0, length: 4.6, width: 1.8 }; town.target = 130; let served = 0, closest = Infinity, checks = 0; const was = new Map<Townsman, unknown>(), gaps: number[] = [];
  town.populate(me, true); for (let i = 0; i < 120 * 300; i++) { town.step(DT, me); town.after(); if (i % 60 === 0) town.populate(me); if (i % 12) continue;
    for (const c of town.cars) { if (c.kind.id !== 'bus') continue; const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); const h = c.halts.find(q => q.stop && q.since !== undefined); let mine = Infinity;
      for (const o of near) { const p = o.at!; if (Math.hypot(p.x - c.x, p.z - c.z) > 20) continue; checks++; for (const [u, v] of [...spots(p.kind), [POLE[p.kind], 1.49] as [number, number]]) { const [x, z] = spotOf(p, u, Math.min(v, 1.5)), dx = x - c.x, dz = z - c.z, along = Math.abs(dx * fx + dz * fz) - c.length / 2, across = Math.abs(dx * -fz + dz * fx) - c.width / 2 - 0.2; closest = Math.min(closest, Math.max(along, across)); } const [px, pz] = spotOf(p, POLE[p.kind], 0.84); mine = Math.min(mine, Math.abs((px - c.x) * fx + (pz - c.z) * fz - c.length / 2)); }
      if (h && was.get(c) !== h) { was.set(c, h); served++; gaps.push(mine); } } }
  gaps.sort((a, b) => a - b); t.diagnostic(`${served} halts; nose to pole: middle ${gaps[gaps.length >> 1]?.toFixed(1)} m, most ${gaps[gaps.length - 1]?.toFixed(1)} m; closest a bus with its mirrors came to a stop: ${closest.toFixed(2)} m (${checks} looks)`); assert.ok(served > 5); assert.ok(closest > 0.05); assert.ok(gaps[gaps.length >> 1] < 4);
});
test('the boards carry the stop\'s own name, code and services', () => {
  new Buses(json('buses.json') as BusFile, net.strips); const o = placed.find(q => servicesAt(q.at!).length > 14)!, list = servicesAt(o.at!), said: string[] = [], pen = new Proxy({}, { get: (_, k) => k === 'fillText' ? (t: string, x: number, y: number) => { assert.ok(Number.isFinite(x) && Number.isFinite(y)); said.push(t); } : () => {}, set: () => true }) as CanvasRenderingContext2D; paint(pen, o, list, '13:00');
  assert.ok(said.filter(t => t === o.code).length >= 4 && said.filter(t => t === o.name).length >= 4); for (const q of list.slice(0, 6)) assert.ok(said.includes(q.no) && said.includes(q.to)); assert.equal(new Set(list.map(q => q.no)).size, list.length); assert.ok(said.some(t => t.startsWith('+'))); assert.doesNotThrow(() => paint(pen, { name: '', code: '' }, [], '22:00'));
  const py = readFileSync(new URL('../models/bus_stop/build_bus_stop.py', import.meta.url), 'utf8'); for (const [k, r] of Object.entries(FROM)) assert.ok(py.includes(`'${k}': (${r.join(', ')})`), `${k} has moved in the picture`);
});
test('the models keep to their budget, and every stop near or far has a shape', () => {
  const f = readFileSync(new URL('../public/models/bus_stop.glb', import.meta.url)), j = JSON.parse(f.toString('utf8', 20, 20 + f.readUInt32LE(12))) as { nodes: { name: string; mesh?: number }[]; meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[]; images: unknown[] };
  const tris = (root: string) => j.nodes.filter(n => n.mesh !== undefined && n.name.startsWith(`${root}_`) && (root.includes('Away') || !n.name.includes('Away'))).reduce((a, n) => a + j.meshes[n.mesh!].primitives.reduce((b, q) => b + j.accessors[q.indices].count / 3, 0), 0);
  for (const k of ['Flat', 'Curved', 'Short', 'Post']) { assert.ok(tris(k) > 50 && tris(k) <= 800, `${k} ${tris(k)}`); assert.ok(tris(`${k}_Away`) > 20 && tris(`${k}_Away`) <= 100); } assert.ok(tris('Display') < 60); assert.equal(j.images.length, 1); assert.ok(f.length < 450_000);
  let most = 0; for (let i = 0; i < placed.length; i += 7) { const a = placed[i].at!; most = Math.max(most, placed.filter(o => Math.hypot(o.at!.x - a.x, o.at!.z - a.z) < NEAR).length); } assert.ok(most < 32, `${most} stops drawn in full at once`);
});
