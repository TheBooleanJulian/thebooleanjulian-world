import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { test } from 'node:test';
import { DT, place, setup, start } from './helpers.ts';
import { rotate } from '../src/vehicle/car.ts';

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
  for (let i = 0; i < 4 / DT; i++) drive(1, 0);
  const backed = Math.hypot(car.body.translation().x - before.x, car.body.translation().z - before.z);
  assert.ok(backed > 8, `reversed away from the wall (moved ${backed.toFixed(1)} m)`);

  let top = 0;
  for (let i = 0; i < 4 / DT; i++) { drive(0.6, 0); top = Math.max(top, kmh(car.telemetry.speed)); }
  assert.ok(top > 20, `drives forward again (top ${top.toFixed(0)} km/h)`);

  // And it still steers: full lock at about 30 km/h turns the car well away from its heading.
  const yaw0 = rotate(car.body.rotation(), { x: 0, y: 0, z: -1 });
  for (let i = 0; i < 4 / DT; i++) drive(0.3, -1, kmh(car.telemetry.speed) > 30 ? 0.3 : 0);
  const yaw1 = rotate(car.body.rotation(), { x: 0, y: 0, z: -1 });
  const turned = Math.acos(Math.max(-1, Math.min(1, yaw0.x * yaw1.x + yaw0.z * yaw1.z))) * 180 / Math.PI;
  assert.ok(turned > 15, `still steers (turned ${turned.toFixed(0)} deg in 4 s)`);
});
