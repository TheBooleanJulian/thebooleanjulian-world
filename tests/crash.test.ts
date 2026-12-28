import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { test } from 'node:test';
import { DT, net, place, setup, start } from './helpers.ts';
import { frameAt } from '../src/roads/strip.ts';
import { laneAt, Traffic, type Vehicle } from '../src/traffic/traffic.ts';
import { bangOf } from '../src/audio/carsound.ts';
import { rotate } from '../src/vehicle/car.ts';
import { TUNER } from '../src/vehicle/spec.ts';

const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const kmh = (speed: number) => speed * 3.6;

test('a car that hit a wall at 40 km/h can still reverse away and drive forward', () => {
  const at = setup(), { world, car } = at;
  start(at, place('TPE-E', 0).strip, 50, 40 / 3.6);
  const p = car.body.translation(), r = rotate(car.body.rotation(), { x: 0, y: 0, z: -1 });
  // A wall across the lane, 16 m ahead.
  const th = Math.atan2(-r.x, -r.z);
  const wall = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x + r.x * 16, p.y, p.z + r.z * 16).setRotation({ x: 0, y: Math.sin(th / 2), z: 0, w: Math.cos(th / 2) }));
  world.createCollider(RAPIER.ColliderDesc.cuboid(20, 3, 0.5), wall);

  // Same order as the game loop: drive, physics, collision, then the crumple reshapes the collider.
  const crush = [0, 0];
  const drive = (throttle: number, steer: number, brake = 0) => {
    const was = car.body.linvel();
    car.update(DT, { steer, throttle, brake, handbrake: false });
    world.step();
    const impact = car.collide(was);
    if (impact) { const k = impact.dir.z > 0 ? 0 : 1; crush[k] = Math.min(0.5, crush[k] + impact.depth * 2.2 * Math.abs(impact.dir.z)); car.reshape(crush, [0, 0]); }
    return impact;
  };

  let hit = false;
  for (let i = 0; i < 4 / DT && !hit; i++) hit = !!drive(1, 0);
  assert.ok(hit, 'the car reached the wall');
  assert.ok(car.damage.total > 0.3, 'the impact was hard enough to matter');

  // The player keeps the throttle on against the wall for a moment, as people do after a crash.
  for (let i = 0; i < 1.5 / DT; i++) drive(0.5, 0);
  const before = car.body.translation();
  for (let i = 0; i < 3 / DT; i++) drive(0, 0, 1);
  const backed = Math.hypot(car.body.translation().x - before.x, car.body.translation().z - before.z);
  world.removeRigidBody(wall); // or a car that steers well again just drives back into it
  for (let i = 0; i < 4 / DT; i++) drive(1, 0);
  assert.ok(backed > 8, `reversed away from the wall (moved ${backed.toFixed(1)} m)`);

  let top = 0;
  for (let i = 0; i < 4 / DT; i++) { drive(0.6, 0); top = Math.max(top, kmh(car.telemetry.speed)); }
  assert.ok(top > 20, `drives forward again (top ${top.toFixed(0)} km/h)`);

  // And it still steers: full lock at about 30 km/h turns the car well away from its heading.
  const yaw0 = rotate(car.body.rotation(), { x: 0, y: 0, z: -1 });
  let turned = 0; // the furthest it turned: it may meet the barrier beside the road, and straighten up along it
  for (let i = 0; i < 4 / DT; i++) { drive(0.3, -1, kmh(car.telemetry.speed) > 30 ? 0.3 : 0); const yaw1 = rotate(car.body.rotation(), { x: 0, y: 0, z: -1 }); turned = Math.max(turned, Math.acos(Math.max(-1, Math.min(1, yaw0.x * yaw1.x + yaw0.z * yaw1.z))) * 180 / Math.PI); }
  assert.ok(turned > 15, `still steers (turned ${turned.toFixed(0)} deg in 4 s)`);
});

test('with both front wheels torn loose, a front-wheel-drive car still pulls away and steers', () => {
  const at = setup(), { world, car } = at; car.swap({ ...TUNER, driveRear: 0 }); start(at, place('TPE-E', 0).strip, 3000);
  car.damage.zones.splice(0, 2, 0.8, 0.8); car.damage.parts.wheels[0] = car.damage.parts.wheels[1] = true;
  const drive = (s: number, steer: number) => { for (let i = 0; i < s / DT; i++) { car.update(DT, { steer, throttle: 0.7, brake: 0, handbrake: false }); world.step(); } }, nose = () => rotate(car.body.rotation(), { x: 0, y: 0, z: -1 });
  drive(4, 0); assert.ok(kmh(car.telemetry.speed) > 20, `${kmh(car.telemetry.speed).toFixed(0)} km/h after 4 s`);
  const a = nose(); drive(2, 0.6); const b = nose(); assert.ok(a.x * b.x + a.z * b.z < 0.95, 'and it turns');
});

test('a vehicle that was hit does not straighten up through the car it rests against, and drives on once there is room', () => {
  const at = setup(), { world, car } = at, st = place('TPE-E', 3000).strip, f = frameAt(st, 3000), t = new Traffic(net.index, world, dice(5)), lat = laneAt(st, 3000, 1); start(at, st, 3000, 0, lat);
  const me = () => { const p = car.body.translation(), v = car.body.linvel(); return { x: p.x, y: p.y - TUNER.cgHeight, z: p.z, vx: v.x, vz: v.z, length: 4.6, width: 1.8 }; }, p = me();
  t.target = 40; const van = (v: Vehicle) => v.kind.id === 'van'; for (let k = 0; k < 40 && !t.cars.some(van); k++) { t.cars.length = 0; t.populate(p, true); } const c = t.cars.find(van)!; t.cars.length = 0; t.cars.push(c); t.target = 0; (t as any).think = (v: Vehicle) => { v.accel = 0; };
  // It stands beside the player's car, turned about 20 degrees away from it; straight in its lane, it would be inside the car.
  const yaw = Math.atan2(-f.tx, -f.tz), out = (c.width + 1.8) / 2 - 0.35, x = f.x - f.tz * (lat + out), z = f.z + f.tx * (lat + out);
  Object.assign(c, { strip: st, s: 3000, lat: lat + out, x, y: f.y, z, yaw, speed: 0, spots: [{ strip: st, s: 3000, lat: lat + out }] }); (t as any).steer(c, x, z, p); Object.assign(c, { loose: true, still: 0 });
  const room = (t as any).room.bind(t), to = { strip: st, s: 3000, lat: lat + out }; world.step();
  c.still = 60; assert.equal(room(c, to), false, 'however long it has waited, not into the player');
  car.place(f.x + f.tx * 40, f.y, f.z + f.tz * 40, f.tx, f.tz); world.step(); assert.equal(room(c, to), true, 'free once the car has gone');
});

test('a crash at town speed already sounds like a crash and not a knock', () => { assert.ok(bangOf(1.2) < 0.1); assert.ok(bangOf(6) > 0.42, 'about 50 km/h into the back of a car'); assert.equal(bangOf(14), 1); });

test('a wreck with every wheel loose still pulls away, stops and takes a bend in the rain, without sliding sideways', async () => {
  const { default: R } = await import('@dimforge/rapier3d-compat'), { Car: C } = await import('../src/vehicle/car.ts'), { TUNER: T } = await import('../src/vehicle/spec.ts'), { GROUP: G } = await import('../src/roads/collision.ts'); await R.init();
  const DT = 1 / 120, still = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  for (const driveRear of [0, 1]) for (const loose of [[0, 1], [2, 3], [0, 1, 2], [0, 1, 2, 3]]) {
    const start = (speed: number) => { const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = DT; w.createCollider(R.ColliderDesc.cuboid(500, 1, 500).setTranslation(0, -1, 0).setCollisionGroups(G.floor)); const car = new C(w, { ...T, driveRear }); car.place(0, 0, 0, 0, -1); w.step(); car.wet = 1; car.damage.zones.fill(0.7); for (const i of loose) car.damage.parts.wheels[i] = true;
      const go = (seconds: number, c: Partial<typeof still>) => { let side = 0; for (let t = 0; t < seconds; t += DT) { car.update(DT, { ...still, ...c }); w.step(); side = Math.max(side, Math.abs(car.telemetry.lateral)); } return side; }; go(1, {}); if (speed) car.body.setLinvel({ x: 0, y: 0, z: -speed }, true); return { car, go }; };
    const what = `${driveRear ? 'rear' : 'front'}-wheel drive, wheels ${loose} loose`;
    const a = start(0); a.go(6, { throttle: 1 }); assert.ok(a.car.telemetry.forward * 3.6 > 25, `${what}: only ${(a.car.telemetry.forward * 3.6).toFixed(0)} km/h after 6 s`);
    const b = start(11); let stop = 0; while (b.car.telemetry.forward > 0.6 || !stop) { b.go(DT, { brake: 1 }); if ((stop += DT) > 9) break; } assert.ok(stop < 3.5, `${what}: ${stop.toFixed(1)} s to stop from 40 km/h`); // timed, as holding the brake at a standstill selects reverse
    const c = start(11), side = c.go(3, { steer: 1, throttle: 0.4 }), q = c.car.body.rotation(), turned = Math.abs(Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x))) * 57.3; assert.ok(turned > 35, `${what}: turned only ${turned.toFixed(0)} degrees`); assert.ok(side < 1.5, `${what}: slid sideways at ${side.toFixed(1)} m/s`);
  }
});
