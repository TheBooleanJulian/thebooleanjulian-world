import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
(globalThis as any).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) };
const THREE = await import('three'); const { CarModel } = await import('../src/vehicle/model.ts');
import { PANEL_OFF, WHEEL_OFF } from '../src/vehicle/damage.ts';
import { beaconsOf, lights } from '../src/vehicle/beacons.ts';
import { BODIES, FRAMES, painted, SHELLS } from '../src/vehicle/shell.ts';
import { signShape } from '../src/vehicle/sign.ts';
import { TUNER } from '../src/vehicle/spec.ts';
import { DESIGNS, pick, size, TAXI_MODELS, taxiPaint } from '../src/traffic/designs.ts';
import { build } from '../src/traffic/bodies.ts';
const { shellShape } = await import('../src/traffic/shells.ts'); const { Fleet } = await import('../src/traffic/fleet.ts');

/** The shapes and names in the .glb, without its pictures, which Node can't open. */
function shell(id = 'aldis') {
  const f = readFileSync(new URL(`../public${BODIES[id]?.url ?? `/models/${id}.glb`}`, import.meta.url)), n = f.readUInt32LE(12), j = JSON.parse(f.toString('utf8', 20, 20 + n)), bin = f.subarray(28 + n);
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
  const weight = (id: string) => DESIGNS.find(d => d.id === id)!.weight; assert.deepEqual([...asked].sort(), Object.keys(BODIES).sort()); for (let i = 1; i < asked.length; i++) assert.ok(weight(asked[i - 1]) >= weight(asked[i]));
  const dropped = DESIGNS.filter(d => BODIES[d.id] && d.id !== 'wysh' && build(d.body).ad && !SHELLS[d.id]?.ad).length; // a worn van or lorry body has no drawn advert to keep
  assert.equal(fleet.group.children.length, before + asked.length - 1 - dropped, 'one more mesh each, for the plates');
});

const heavy = (id: string) => { const d = DESIGNS.find(d => d.id === id)!; return { d, s: shellShape(shell(id), FRAMES[id], d.body.type === 'rider' ? d.body : undefined).shape }; };
for (const id of Object.keys(FRAMES)) test(`the ${id} body is the size of its design, stands in the middle of it, turns on its own axles and lights up at both ends`, () => {
  const { d, s } = heavy(id), b = d.body, { length, height } = size(d), rider = b.type === 'rider', all = new THREE.Box3(), tris = [s.paint, s.trim, s.tail, s.head].reduce((n, g) => n + g.attributes.position.count / 3, 0); assert.ok(tris > 700 && tris < 6000, `${tris} triangles`);
  for (const g of [s.paint, s.trim, s.tail, s.head]) { assert.ok([...g.attributes.position.array, ...g.attributes.normal.array].every(Number.isFinite)); g.computeBoundingBox(); all.union(g.boundingBox!); }
  assert.ok(Math.abs(all.max.z - all.min.z - length) < 0.35 /* a bus's mirrors reach ahead of it */, `${all.max.z - all.min.z} m long, not ${length}`); assert.ok(Math.abs(all.max.y - height) < 0.16, `${all.max.y} m tall, not ${height}`); assert.ok(all.min.y > -0.01 && all.min.y < 0.03, 'on the road'); assert.ok(Math.abs(all.max.z - length / 2) < 0.1, `its back is at ${all.max.z}`);
  const h = s.trim.attributes.hub, hubs = new Set<number>(); for (let i = 0; i < h.count; i++) if (h.getX(i) > 0) { assert.ok(Math.abs(h.getX(i) - b.r) < 0.03, `a hub at ${h.getX(i)}`); hubs.add(+h.getY(i).toFixed(3)); }
  const axles = b.type === 'car' ? [b.fo - length / 2, b.fo + b.wb - length / 2] : b.type === 'rider' ? [-b.wb / 2, b.wb / 2] : b.axles.map(a => a - length / 2), at = [...hubs].sort((m, n) => m - n); assert.equal(at.length, axles.length); at.forEach((z, k) => assert.ok(Math.abs(z - axles[k]) < 0.1, `an axle at ${z}, not ${axles[k]}`));
  for (const [g, end] of [[s.head, -1], [s.tail, 1]] as const) { const c = g.boundingBox!.getCenter(new THREE.Vector3()); assert.ok(c.z * end > length * (rider ? 0.2 : 0.35), `lamps at ${c.z}`); } assert.ok(s.plate); assert.equal(s.paint.attributes.uv.count, s.paint.attributes.position.count);
  assert.equal(!!s.sign, b.type === 'bus'); if (s.sign) { s.sign.computeBoundingBox(); const g = s.sign.boundingBox!; assert.ok(g.min.z < -length / 2 + 0.25 && g.min.z > -length / 2 - 0.05, `the front sign is at ${g.min.z}`); assert.ok(g.min.x < -1.2 && g.min.x > -1.32 && g.max.x < 0.9, 'the side sign is on the left, by the doors'); assert.ok(g.max.z > length / 2 - 0.2 && g.max.z < length / 2 + 0.05); }
  assert.equal(!!FRAMES[id].mount, rider); assert.ok(!SHELLS[id], 'a car body or a frame, not both');
});

test('a police motorcycle or fire scooter has its rider on it, a hand on each grip', () => {
  for (const id of Object.keys(FRAMES).filter(id => FRAMES[id].mount)) { const bare = shellShape(shell(id), { ...FRAMES[id], mount: undefined }, DESIGNS.find(d => d.id === id)!.body as never).shape, { s } = heavy(id), top = (g: InstanceType<typeof THREE.BufferGeometry>) => { g.computeBoundingBox(); return g.boundingBox!.max.y; };
    assert.ok(top(bare.paint) < 1.2 && top(s.paint) > 1.6, 'a helmet'); const [x, y, z] = FRAMES[id].mount!.hand, near = (g: InstanceType<typeof THREE.BufferGeometry>, side: number) => { const p = g.attributes.position; let d = 9; for (let i = 0; i < p.count; i++) d = Math.min(d, Math.hypot(p.getX(i) - side * x, p.getY(i) - y, p.getZ(i) - z)); return d; };
    for (const side of [-1, 1]) assert.ok(near(bare.trim, side) < 0.12, `${id}: the grip is ${near(bare.trim, side)} m from the hand`); }
});

test('a lorry, bus or motorcycle whose body never arrives, or arrives broken, keeps the drawn one, and the others still change', async () => {
  const kinds = [...Object.keys(FRAMES)], stand = (id: string) => ({ id: 1, kind: { id: 'bus', slow: true }, model: DESIGNS.find(d => d.id === id)!, tint: 0.3, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vz: 0, speed: 0, accel: 0, length: 9, width: 2.5, signal: 0 }) as never, warn = console.warn; console.warn = () => {};
  try { const fleet = new Fleet(4); await fleet.wearAll(async id => { if (id === 'k9') throw new Error('offline'); if (id === 'cpl60') return new THREE.Group(); return shell(id); }, async () => signShape(shell('taxi_sign')));
    const paint = (id: string) => fleet.paintOf(stand(id)).getHex(); for (const id of kinds) { fleet.update([stand(id)], 0); assert.ok(fleet.group.children.some(o => o.visible && (o as { count?: number }).count === 1), id); }
    assert.equal(paint('b12'), 0xffffff, 'the livery is in the picture'); assert.notEqual(paint('k9'), 0xffffff, 'the drawn bus is still green'); assert.notEqual(paint('cpl60'), 0xffffff); } finally { console.warn = warn; }
});

test('a chosen colour is never laid over a vehicle that comes ready painted, on the road or as the car being driven', async () => {
  const at = (id: string, paint: number) => ({ id: 1, kind: { id: 'suv' }, model: DESIGNS.find(d => d.id === id)!, tint: 0.3, paint }) as never, fleet = new Fleet(4), warn = console.warn; console.warn = () => {};
  try { await fleet.wearAll(async id => shell(id), async () => signShape(shell('taxi_sign'))); } finally { console.warn = warn; }
  for (const d of DESIGNS) { if (d.service || FRAMES[d.id] || d.id === 'ambul') { assert.ok(painted(d.id), d.id); assert.equal(fleet.paintOf(at(d.id, 0x5a2f94)).getHex(), 0xffffff, d.id); } }
  assert.ok(!painted('kross') && !painted('zitaro')); assert.equal(fleet.paintOf(at('kross', 0x5a2f94)).getHex(), 0x5a2f94, 'any other car takes it');
  const coat = (id: string) => { const car = new CarModel(TUNER); car.paint(0x5a2f94, 2); car.wear(shell(id), SHELLS[id]); car.paint(0xb3141c, 0); const seen = new Set<number>(); car.group.traverse(o => { const m = (o as InstanceType<typeof THREE.Mesh>).material as { color?: InstanceType<typeof THREE.Color> } | undefined; if (m?.color) seen.add(m.color.getHex()); }); return seen; };
  assert.ok(!coat('rav-police').has(0xb3141c)); assert.ok(coat('kross').has(0xb3141c));
});

test('the lamps on the roof of a police car or a fire engine flash with the hazard lights, left and right in turn', () => {
  const flashing = (fleet: InstanceType<typeof Fleet>, d: (typeof DESIGNS)[number], hazard: boolean, lit: boolean) => { fleet.update([{ id: 1, kind: { id: 'lorry', slow: true }, model: d, tint: 0.3, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vz: 0, speed: 0, accel: 0, length: 9, width: 2.5, signal: 0, hazard, lit } as never], 0, { x: 0, y: 2, z: -20 }); return (fleet as unknown as { alarm: { count: number } }).alarm.count; };
  for (const [id, count] of [['pump-ladder', 3], ['fireeng', 3], ['cpl60', 2], ['redrhyno', 2], ['r1250-police', 3], ['f800-police', 3], ['redscorpyon', 3], ['rav-police', 2], ['k9', 0], ['kross', 0]] as const) {
    const d = DESIGNS.find(d => d.id === id)!, fleet = new Fleet(2), s = shell(id); s.updateWorldMatrix(true, true); const list = beaconsOf(s.getObjectByName('Body')!.parent!, new THREE.Matrix4()); assert.equal(list.length, count, id); fleet.wear(d, shell(id));
    assert.equal(flashing(fleet, d, false, true), 0, 'dark without the hazard lights'); const a = flashing(fleet, d, true, true), b = flashing(fleet, d, true, false); assert.equal(a + b, count, id); if (count) assert.ok(a > 0 && b > 0, `${id}: ${a} and ${b}`); for (const q of list) assert.notEqual(lights(q, true), lights(q, false)); }
});

test('a police car being driven has what it wears on its roof, and those lamps flash too', () => {
  const car = new CarModel(TUNER); car.wear(shell('rav-police'), SHELLS['rav-police']); const top = () => span(car).max.y + TUNER.cgHeight; assert.ok(top() > 1.7, `${top()} m to the top of the light bar`);
  const glows = () => { let n = 0; car.group.traverseVisible(o => { if ((o as { isSprite?: boolean }).isSprite) n++; }); return n; }, step = (alarm?: boolean) => car.update([0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0 })), [0, 0, 0, 0], 0, 0, false, 0, { left: false, right: false, reverse: false, alarm });
  step(); assert.equal(glows(), 0); step(true); assert.equal(glows(), 2, 'one lamp, seen from ahead and behind'); step(false); assert.equal(glows(), 2);
});

test('a body someone is looking at is fetched next, and one that cannot be had is no longer waited for', async () => {
  const fleet = new Fleet(2), asked: string[] = [], d = (id: string) => DESIGNS.find(d => d.id === id)!, warn = console.warn; console.warn = () => {}; assert.ok(fleet.coming(d('hyace300')) && !fleet.coming(d('zitaro')));
  try { await fleet.wearAll(async id => { asked.push(id); if (asked.length === 1) { fleet.hurry(d('cpl60')); fleet.hurry(d('hyace300')); } if (id === 'hyace') throw new Error('offline'); return shell(id); }, async () => signShape(shell('taxi_sign'))); } finally { console.warn = warn; }
  assert.deepEqual(asked.slice(1, 3), ['hyace300', 'cpl60']); assert.equal(new Set(asked).size, asked.length); assert.equal(asked.length, Object.keys(BODIES).filter(id => DESIGNS.some(d => d.id === id)).length); assert.ok(!fleet.coming(d('hyace300')) && !fleet.coming(d('hyace')));
});

test('the rare electric buses are met as often as their weight says, and carry public services', () => {
  const buses = DESIGNS.filter(d => d.group === 'bus'), total = buses.reduce((n, d) => n + d.weight, 0); for (const id of ['b12', 'c6', 'lm312', 'k9']) { const d = buses.find(d => d.id === id)!; assert.ok(d.weight > 0 && !d.service && d.power === 'ev', id); assert.ok(d.body.type === 'bus' && !d.body.hire && !d.body.school && d.body.decks === 1);
    let n = 0; for (let i = 0; i < 20000; i++) if (pick('bus', (i + 0.5) / 20000) === d) n++; assert.ok(n > 0 && Math.abs(n / 20000 - d.weight / total) < 0.001, `${id}: ${n}`); }
});

test('every taxi is a model we have, in the colours of its own fleets', () => {
  for (const m of TAXI_MODELS) { assert.ok(DESIGNS.some(d => d.id === m.id), m.id); for (let i = 0; i < 50; i++) assert.ok(m.colours.some(c => c.hex === taxiPaint(m.id, i / 50 + 0.0013))); }
  assert.ok(TAXI_MODELS.find(m => m.id === 'latytude')!.colours.length === 1); for (const d of DESIGNS.filter(d => d.weight === 0)) assert.ok(TAXI_MODELS.some(m => m.id === d.id) || d.service, `${d.id} is never met`);
});

test('police and army cars with a weight are rare in ordinary traffic but do turn up: each is 0.2% to 1.2% of its group, and pick() gives it that share; the garage-only service rides are never picked', () => {
  const N = 20000;
  for (const d of DESIGNS.filter(d => d.service && d.weight > 0)) {
    const total = DESIGNS.filter(o => o.group === d.group).reduce((a, o) => a + o.weight, 0), share = d.weight / total;
    assert.ok(d.weight > 0, d.id); assert.ok(share >= 0.002 && share <= 0.012, `${d.id} is ${(share * 100).toFixed(2)}% of ${d.group}`);
    let hits = 0; for (let k = 0; k < N; k++) if (pick(d.group, (k + 0.5) / N) === d) hits++;
    assert.ok(Math.abs(hits / N - share) < 2 / N, `${d.id} is picked ${hits} times in ${N}, expected about ${(share * N).toFixed(0)}`);
  }
  for (const d of DESIGNS.filter(d => d.service && d.weight === 0)) for (let k = 0; k < N; k++) assert.notEqual(pick(d.group, (k + 0.5) / N), d, `${d.id} has no weight, so traffic must never pick it`);
});

for (const id of TAXI_MODELS.map(m => m.id).filter(id => SHELLS[id])) test(`the ${id} taxi has its sign standing on the roof, only while it is a taxi`, () => {
  const { L, W, H, wb, r } = DESIGNS.find(d => d.id === id)!.body as { L: number; W: number; H: number; wb: number; r: number }, spec = { ...TUNER, wheelbase: wb, wheelRadius: r, body: { width: W, height: H, length: L } }, car = new CarModel(spec); car.wear(shell(id), SHELLS[id]); const plain = seen(car);
  car.fitSign(signShape(shell('taxi_sign'))); assert.equal(seen(car), plain, 'an ordinary car shows none'); car.taxi = true; assert.equal(seen(car), plain + 3); const g = car.group.children.at(-1)!, b = new THREE.Box3().setFromObject(g, true), up = spec.cgHeight;
  assert.ok(b.min.y + up > H - 0.15 && b.min.y + up < H, `feet at ${b.min.y + up}`); assert.ok(b.max.y + up > H + 0.1 && b.max.y + up < H + 0.22, `top at ${b.max.y + up}`); const lit = new THREE.Box3().setFromObject(g.children[2], true); assert.ok(lit.max.z < g.position.z, 'the word is at the front only'); assert.ok(Math.abs(b.min.x + b.max.x) < 0.01 && Math.abs(g.position.z) < 0.9);
  car.repair(); car.taxi = false; assert.equal(seen(car), plain);
});

/** The car as the game drives it: its own size and height of middle. */
const driven = (id: string) => { const b = DESIGNS.find(d => d.id === id)!.body as { L: number; W: number; H: number; wb: number; r: number }, spec = { ...TUNER, wheelbase: b.wb, wheelRadius: b.r, body: { width: b.W, height: b.H, length: b.L } }, car = new CarModel(spec); car.wear(shell(id), SHELLS[id]); car.group.updateMatrixWorld(true); return { car, spec, b }; };
const RAIN = { label: '', rain: 1, snow: 0, gloom: 0, murk: 0, wet: 1, sweep: 1, rest: 0, gale: 0, thunder: false };

for (const id of ['hyace', 'hyace300', 'sprynter-police', 'ambul', 'gurka-police']) test(`the wipers of the ${id} sweep its windscreen, just clear of the glass, and stay off its roof`, () => {
  const { car, spec } = driven(id), [z0, y0, z1, y1] = SHELLS[id].screen!, glass = car.group.children.filter(o => ((o as InstanceType<typeof THREE.Mesh>).material as { name?: string } | undefined)?.name === 'Glass' || (o as InstanceType<typeof THREE.Mesh>).material === (car as any).glass), to = new THREE.Vector3(0, y1 - y0, z1 - z0).normalize(), out = new THREE.Vector3(0, -to.z, to.y);
  for (const inside of [false, true, false]) for (let k = 0; k < 8; k++) { car.wipers.update(0.125, RAIN, 1, 0, inside, 1); if (inside) continue; car.group.updateMatrixWorld(true);
    car.wipers.group.traverse(o => { const m = o as InstanceType<typeof THREE.Mesh>; if (!m.isMesh || m.geometry.type !== 'BoxGeometry') return; const p = m.getWorldPosition(new THREE.Vector3()), up = p.y + spec.cgHeight, box = new THREE.Box3().setFromObject(m, true); assert.ok(box.max.y + spec.cgHeight < y1 + 0.03, `a blade reaches ${(box.max.y + spec.cgHeight).toFixed(2)} m, above the glass`); assert.ok(up > y0 - 0.1 && up < y1 + 0.02 && p.z > z0 - 0.15 && p.z < z1 + 0.02, `an arm at ${p.toArray().map(v => v.toFixed(2))}, ${up.toFixed(2)} m up`);
      const hit = new THREE.Raycaster(p.clone().addScaledVector(out, 0.5), out.clone().negate()).intersectObjects(glass, false)[0]; if (hit) { const gap = 0.5 - hit.distance; assert.ok(gap < 0 && gap > -0.13, `${-gap} m off the glass`); } }); }
});

for (const id of Object.keys(SHELLS)) test(`the ${id} has its mirror feet under its mirrors, before a crash and after a repair`, () => {
  const { car } = driven(id), fine = () => { for (const m of car.mirrors) { const foot = m.parts.find(o => o.name === 'mirror-foot')!; assert.ok(Math.abs(foot.position.x) < Math.abs(m.at.x) + 0.061, `a foot at ${foot.position.x}, the mirror at ${m.at.x}`); } }; fine(); car.dent({ x: 0, y: 0.1, z: -2 }, { x: 0, y: 0, z: 1 }, 0.1); car.repair(); fine();
});

test('the four lamps on the roof rails of the Kruzer patrol car flash, left and right in turn', () => {
  const s = shell('kruzer-police'); s.updateWorldMatrix(true, true); const list = beaconsOf(s.getObjectByName('Body')!.parent!, new THREE.Matrix4()); assert.equal(list.length, 4); assert.equal(list.filter(b => lights(b, true)).length, 2); assert.equal(list.filter(b => b.z < 1).length, 2);
});
