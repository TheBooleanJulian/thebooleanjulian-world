import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
(globalThis as any).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) };
const THREE = await import('three'); const { CarModel } = await import('../src/vehicle/model.ts');
import { PANEL_OFF, WHEEL_OFF } from '../src/vehicle/damage.ts';
import { SHELLS } from '../src/vehicle/shell.ts';
import { signShape } from '../src/vehicle/sign.ts';
import { TUNER } from '../src/vehicle/spec.ts';
import { DESIGNS, pick, TAXI_MODELS, taxiPaint } from '../src/traffic/designs.ts';
import { build } from '../src/traffic/bodies.ts';
const { shellShape } = await import('../src/traffic/shells.ts'); const { Fleet } = await import('../src/traffic/fleet.ts');

/** The shapes and names in the .glb, without its pictures, which Node can't open. */
function shell(id = 'aldis') {
  const f = readFileSync(new URL(`../public${SHELLS[id]?.url ?? `/models/${id}.glb`}`, import.meta.url)), n = f.readUInt32LE(12), j = JSON.parse(f.toString('utf8', 20, 20 + n)), bin = f.subarray(28 + n);
  const read = (k: number) => { const a = j.accessors[k], v = j.bufferViews[a.bufferView], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), size = a.type === 'VEC3' ? 3 : 1, out: number[] = []; assert.ok(!v.byteStride || v.byteStride === size * 4); for (let i = 0; i < a.count * size; i++) out.push(a.componentType === 5126 ? bin.readFloatLE(at + i * 4) : a.componentType === 5123 ? bin.readUInt16LE(at + i * 2) : bin.readUInt32LE(at + i * 4)); return out; };
  const mats = j.materials.map((m: { name: string }) => new THREE.MeshStandardMaterial({ name: m.name })), build = (k: number): InstanceType<typeof THREE.Object3D> => { const d = j.nodes[k], o = new THREE.Group(); o.name = d.name; if (d.translation) o.position.fromArray(d.translation);
    if (d.mesh !== undefined) for (const p of j.meshes[d.mesh].primitives) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(read(p.attributes.POSITION), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(read(p.attributes.NORMAL), 3)); g.setIndex(read(p.indices)); o.add(new THREE.Mesh(g, mats[p.material])); } for (const c of d.children ?? []) o.add(build(c)); return o; };
  const s = new THREE.Group(); for (const k of j.scenes[0].nodes) s.add(build(k)); return s;
}
const worn = () => { const car = new CarModel(TUNER); car.wear(shell()); return car; };
const seen = (car: InstanceType<typeof CarModel>) => { let n = 0; car.group.traverseVisible(o => { if ((o as InstanceType<typeof THREE.Mesh>).isMesh) n++; }); return n; };
const span = (car: InstanceType<typeof CarModel>) => { const b = new THREE.Box3(), wheels = new Set<THREE.Object3D>(); for (const w of car.wheels) w.traverse(o => wheels.add(o)); car.group.traverseVisible(o => { if (!wheels.has(o) && (o as InstanceType<typeof THREE.Mesh>).isMesh && !(o as any).material.transparent) b.expandByObject(o, true); }); return b; };

test('the Blender body takes the place of the old one, the same size and in the same place', () => {
  const car = worn(), b = span(car); assert.ok(b.max.z - b.min.z > 4.5 && b.max.z - b.min.z < 4.8, `${b.max.z - b.min.z} m long`); assert.ok(b.max.y + TUNER.cgHeight > 1.35 && b.max.y + TUNER.cgHeight < 1.5, `roof at ${b.max.y + TUNER.cgHeight}`); assert.ok(b.min.y + TUNER.cgHeight > 0.02);
  for (const w of car.wheels) { let n = 0; w.traverse(o => { if ((o as InstanceType<typeof THREE.Mesh>).isMesh) n++; }); assert.equal(n, 2, 'a tyre and a rim'); } const before = seen(car); car.wear(shell()); assert.equal(seen(car), before, 'once is enough');
});

test('a hard knock springs the bonnet, the next tears it off, and a very hard one does both at once', () => {
  const car = worn(), shut = seen(car); assert.equal(car.knockLid(0, PANEL_OFF - 1), null); assert.equal(seen(car), shut, 'a light knock does nothing'); assert.equal(car.knockLid(0, PANEL_OFF), null); assert.ok(seen(car) > shut, 'the engine shows under a sprung bonnet');
  const b = car.knockLid(0, PANEL_OFF)!; assert.ok(b && b.middle.z < -1 && b.size.x > 1.2 && b.size.x < 1.7 && b.size.z > 0.8, `${b?.size.toArray()}`); assert.equal(car.knockLid(0, 20), null, 'only once');
  const boot = car.knockLid(1, WHEEL_OFF)!; assert.ok(boot && boot.middle.z > 1.7 && boot.look.children.length >= 3, 'the plate goes with the boot lid'); car.repair(); assert.equal(seen(car), shut); assert.ok(car.knockLid(1, WHEEL_OFF));
});

test('the bumpers still come off, a crash still crushes the nose, and repair undoes it', () => {
  const car = worn(), was = span(car); for (const k of [0, 1] as const) { const b = car.shed(k)!; assert.ok(b.size.x > 1.5 && b.size.z < 0.8 && Math.sign(b.middle.z) === (k ? 1 : -1)); assert.equal(car.shed(k), null); } car.repair();
  for (let k = 0; k < 4; k++) car.dent({ x: 0, y: 0.1, z: -2.3 }, { x: 0, y: 0, z: 1 }, 0.1); assert.ok(span(car).min.z > was.min.z + 0.2, 'shorter'); assert.ok(Math.abs(span(car).max.z - was.max.z) < 0.01, 'tail untouched'); car.repair(); assert.ok(Math.abs(span(car).min.z - was.min.z) < 1e-4);
});

test('only a hybrid shows an inverter under the bonnet, and a car without the Blender body has no lids to lose', () => {
  const car = worn(); car.lift(0, 1); const petrol = seen(car); car.hybrid = true; assert.equal(seen(car), petrol + 1); car.lift(0, 0); assert.ok(seen(car) < petrol); assert.equal(new CarModel(TUNER).knockLid(0, 20), null);
});

test('the Kross body fits its own size, with its mirrors at its own windows and a tailgate that comes off with its window', () => {
  const spec = { ...TUNER, wheelbase: 2.64, wheelRadius: 0.35, cgHeight: 0.55, body: { width: 1.825, height: 1.62, length: 4.46 } }, car = new CarModel(spec); car.wear(shell('kross'), SHELLS.kross);
  const b = span(car), up = spec.cgHeight; assert.ok(b.max.z - b.min.z > 4.4 && b.max.z - b.min.z < 4.55, `${b.max.z - b.min.z} m long`); assert.ok(b.max.y + up > 1.6 && b.max.y + up < 1.7, `rails at ${b.max.y + up}`);
  for (const [k, m] of car.mirrors.entries()) { assert.ok(Math.sign(m.at.x) === (k ? 1 : -1) && m.at.y + up > 1.1 && m.at.y + up < 1.2, `mirror at ${m.at.toArray()}`); assert.ok(m.parts.every(o => o.position.distanceTo(m.at) < 0.3)); }
  const gate = car.knockLid(1, WHEEL_OFF)!; assert.ok(gate.size.y > 0.5 && gate.size.z > 0.9 && gate.look.children.length >= 4, `${gate.size.toArray()}`); assert.ok(car.knockLid(0, WHEEL_OFF)); for (const k of [0, 1] as const) assert.ok(car.shed(k)!.size.x > 1.6);
  for (let k = 0; k < 4; k++) car.dent({ x: 0, y: 0.1, z: -2.2 }, { x: 0, y: 0, z: 1 }, 0.1); car.repair(); assert.ok(Math.abs(span(car).min.z - b.min.z) < 1e-4, 'repaired');
});

for (const id of Object.keys(SHELLS)) test(`the ${id} body is the size of its design, lights up, loses its panels and mends`, () => {
  const { L, W, H, wb, r } = DESIGNS.find(d => d.id === id)!.body as { L: number; W: number; H: number; wb: number; r: number }, spec = { ...TUNER, wheelbase: wb, wheelRadius: r, body: { width: W, height: H, length: L } }, car = new CarModel(spec), up = spec.cgHeight; car.wear(shell(id), SHELLS[id]);
  const b = span(car), long = b.max.z - b.min.z, shut = seen(car); assert.ok(Math.abs(long - L) < 0.08, `${long} m long, not ${L}`); assert.ok(b.max.y + up > H - 0.03 && b.max.y + up < H + 0.1, `${b.max.y + up} m tall, not ${H}`); assert.ok(b.min.y + up > 0.02);
  const red = new Set<unknown>(); car.group.traverse(o => { const m = (o as any).material; if (m?.name === 'Taillights') red.add(m); }); assert.equal(red.size, 0, 'every tail lamp shares the one the brakes light');
  for (const [k, m] of car.mirrors.entries()) assert.ok(Math.sign(m.at.x) === (k ? 1 : -1) && m.at.y + up > 0.85 && m.at.y + up < H - 0.2, `mirror at ${m.at.toArray()}`);
  for (const k of [0, 1] as const) { assert.ok(car.knockLid(k, WHEEL_OFF)); assert.ok(car.shed(k)!.size.x > 1.4); }
  for (let k = 0; k < 4; k++) car.dent({ x: 0, y: 0.1, z: b.min.z + 0.05 }, { x: 0, y: 0, z: 1 }, 0.1); car.repair(); assert.ok(Math.abs(span(car).min.z - b.min.z) < 1e-4, 'repaired'); assert.equal(seen(car), shut);
});

for (const id of Object.keys(SHELLS)) test(`a crash at one end of the ${id} leaves the other end as it was`, () => {
  const { L, W, H, wb, r } = DESIGNS.find(d => d.id === id)!.body as { L: number; W: number; H: number; wb: number; r: number }, spec = { ...TUNER, wheelbase: wb, wheelRadius: r, body: { width: W, height: H, length: L } };
  for (const end of [-1, 1]) { const car = new CarModel(spec); car.wear(shell(id), SHELLS[id]); car.group.updateMatrixWorld(true);
    const far = car.group.children.filter(o => (o as InstanceType<typeof THREE.Mesh>).isMesh).map(o => ({ o, was: new THREE.Box3().setFromObject(o, true) })).filter(q => (end < 0 ? q.was.min.z > 1.5 : q.was.max.z < -1.5)); assert.ok(far.length > 2);
    for (let k = 0; k < 4; k++) car.dent({ x: 0, y: 0.1, z: end * (L / 2 - 0.05) }, { x: 0, y: 0, z: -end }, 0.1); car.group.updateMatrixWorld(true);
    for (const { o, was } of far) { const now = new THREE.Box3().setFromObject(o, true), m = (o as any).material; assert.ok(now.min.distanceTo(was.min) < 0.01 && now.max.distanceTo(was.max) < 0.01, `${m.name || 'a piece'} moved from ${was.min.z.toFixed(2)} to ${now.min.z.toFixed(2)}`); } }
});

for (const id of Object.keys(SHELLS)) test(`the ${id} body can be drawn as traffic, with four wheels that turn and lamps at both ends`, () => {
  const { shape, roof } = shellShape(shell(id)), d = DESIGNS.find(d => d.id === id)!.body as { L: number; H: number; wb: number; r: number }, tris = [shape.paint, shape.trim, shape.tail, shape.head].reduce((n, g) => n + g.attributes.position.count / 3, 0);
  assert.ok(tris > 700 && tris < 3000, `${tris} triangles`); shape.paint.computeBoundingBox(); assert.ok(Math.abs(shape.paint.boundingBox!.max.z - d.L / 2) < 0.25 /* the axles are centred, not the body: a long rear overhang hangs out further behind */ && shape.paint.boundingBox!.min.y > 0.05);
  const hubs = new Set<string>(), h = shape.trim.attributes.hub; for (let i = 0; i < h.count; i++) if (h.getX(i) > 0) { assert.ok(Math.abs(h.getX(i) - d.r) < 0.02 && Math.abs(Math.abs(h.getY(i)) - d.wb / 2) < 0.03, `axle at ${h.getX(i)}, ${h.getY(i)}`); hubs.add(h.getY(i).toFixed(1)); } assert.equal(hubs.size, 2);
  for (const [g, end] of [[shape.head, -1], [shape.tail, 1]] as const) { g.computeBoundingBox(); assert.ok(g.boundingBox!.getCenter(new THREE.Vector3()).z * end > d.wb / 2); } assert.ok(shape.plate); assert.ok(roof[1] > d.H - 0.09 && roof[1] < d.H + 0.02, `roof at ${roof}`);
});

test('traffic changes to the Blender bodies as they arrive, the most common first, and keeps the drawn one where there is none', async () => {
  const fleet = new Fleet(4), asked: string[] = [], before = fleet.group.children.length; await fleet.wearAll(async id => { asked.push(id); if (id === 'wysh') throw new Error('offline'); return shell(id); }, async () => signShape(shell('taxi_sign')));
  const weight = (id: string) => DESIGNS.find(d => d.id === id)!.weight; assert.deepEqual([...asked].sort(), Object.keys(SHELLS).sort()); for (let i = 1; i < asked.length; i++) assert.ok(weight(asked[i - 1]) >= weight(asked[i]));
  const dropped = DESIGNS.filter(d => SHELLS[d.id] && d.id !== 'wysh' && build(d.body).ad && !SHELLS[d.id].ad).length; // a worn van body has no drawn advert to keep
  assert.equal(fleet.group.children.length, before + asked.length - 1 - dropped, 'one more mesh each, for the plates');
});

test('every taxi is a model we have, in the colours of its own fleets', () => {
  for (const m of TAXI_MODELS) { assert.ok(DESIGNS.some(d => d.id === m.id), m.id); for (let i = 0; i < 50; i++) assert.ok(m.colours.some(c => c.hex === taxiPaint(m.id, i / 50 + 0.0013))); }
  assert.ok(TAXI_MODELS.find(m => m.id === 'latytude')!.colours.length === 1); for (const d of DESIGNS.filter(d => d.weight === 0)) assert.ok(TAXI_MODELS.some(m => m.id === d.id), `${d.id} is never met`);
});

test('police and army cars are rare in ordinary traffic but do turn up: each is 0.2% to 1.2% of its group, and pick() gives it that share', () => {
  const N = 20000;
  for (const d of DESIGNS.filter(d => d.service)) {
    const total = DESIGNS.filter(o => o.group === d.group).reduce((a, o) => a + o.weight, 0), share = d.weight / total;
    assert.ok(d.weight > 0, d.id); assert.ok(share >= 0.002 && share <= 0.012, `${d.id} is ${(share * 100).toFixed(2)}% of ${d.group}`);
    let hits = 0; for (let k = 0; k < N; k++) if (pick(d.group, (k + 0.5) / N) === d) hits++;
    assert.ok(Math.abs(hits / N - share) < 2 / N, `${d.id} is picked ${hits} times in ${N}, expected about ${(share * N).toFixed(0)}`);
  }
});

for (const id of TAXI_MODELS.map(m => m.id).filter(id => SHELLS[id])) test(`the ${id} taxi has its sign standing on the roof, only while it is a taxi`, () => {
  const { L, W, H, wb, r } = DESIGNS.find(d => d.id === id)!.body as { L: number; W: number; H: number; wb: number; r: number }, spec = { ...TUNER, wheelbase: wb, wheelRadius: r, body: { width: W, height: H, length: L } }, car = new CarModel(spec); car.wear(shell(id), SHELLS[id]); const plain = seen(car);
  car.fitSign(signShape(shell('taxi_sign'))); assert.equal(seen(car), plain, 'an ordinary car shows none'); car.taxi = true; assert.equal(seen(car), plain + 3); const g = car.group.children.at(-1)!, b = new THREE.Box3().setFromObject(g, true), up = spec.cgHeight;
  assert.ok(b.min.y + up > H - 0.15 && b.min.y + up < H, `feet at ${b.min.y + up}`); assert.ok(b.max.y + up > H + 0.1 && b.max.y + up < H + 0.22, `top at ${b.max.y + up}`); const lit = new THREE.Box3().setFromObject(g.children[2], true); assert.ok(lit.max.z < g.position.z, 'the word is at the front only'); assert.ok(Math.abs(b.min.x + b.max.x) < 0.01 && Math.abs(g.position.z) < 0.9);
  car.repair(); car.taxi = false; assert.equal(seen(car), plain);
});
