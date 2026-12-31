import assert from 'node:assert/strict';
import { test } from 'node:test';
import RAPIER from '@dimforge/rapier3d-compat';
import { densityOf, RUSH } from '../src/core/quality.ts';
import { autoThrottle, Car, REVERSE_HOLD } from '../src/vehicle/car.ts';
import { TUNER } from '../src/vehicle/spec.ts';
import { GROUP } from '../src/roads/collision.ts';

test('traffic density follows the time of day: peaks in the morning and evening, off-peak by day, quiet at night', () => {
  const d = { morning: densityOf('morning'), day: densityOf('day'), sunset: densityOf('sunset'), night: densityOf('night') };
  for (const k of ['morning', 'day', 'sunset', 'night'] as const) { assert.equal(d[k].cars, RUSH[k].cars); assert.equal(d[k].pace, RUSH[k].pace); assert.deepEqual(d[k].tide, RUSH[k].tide); }
  assert.ok(d.morning.cars > d.day.cars && d.sunset.cars > d.day.cars && d.day.cars > d.night.cars);
  assert.ok(d.morning.town > d.day.town && d.sunset.town > d.day.town && d.day.town > d.night.town);
  assert.ok(d.morning.pace < d.day.pace && d.sunset.pace < d.day.pace && d.night.pace > d.day.pace);
});

test('automatic throttle accelerates with no pedal held, and gives way to the brake, the handbrake and the driver', () => {
  const idle = { steer: 0.2, throttle: 0, brake: 0, handbrake: false };
  assert.deepEqual(autoThrottle(idle, false), idle, 'off leaves the pedals alone');
  assert.equal(autoThrottle(idle, true).throttle, 1, 'on, the car pulls away');
  assert.equal(autoThrottle(idle, true).steer, 0.2, 'steering stays the driver\'s');
  assert.equal(autoThrottle({ ...idle, brake: 0.5 }, true).throttle, 0, 'braking overrides the automatic pedal');
  assert.equal(autoThrottle({ ...idle, handbrake: true }, true).throttle, 0, 'the handbrake holds the car');
  assert.equal(autoThrottle({ ...idle, throttle: 0.3 }, true).throttle, 0.3, 'the driver\'s pedal still works');
});

test('reverse needs the brake held at a standstill; a tap or a stop does not engage it', async () => {
  await RAPIER.init();
  const DT = 1 / 120, world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = DT;
  world.createCollider(RAPIER.ColliderDesc.cuboid(500, 1, 500).setTranslation(0, -1, 0).setCollisionGroups(GROUP.floor));
  const car = new Car(world, TUNER); car.place(0, 0, 0, 0, -1);
  for (let i = 0; i < 60; i++) { car.update(DT, { steer: 0, throttle: 0, brake: 0, handbrake: false }); world.step(); }
  const hold = (seconds: number) => { for (let t = 0; t < seconds; t += DT) { car.update(DT, { steer: 0, throttle: 0, brake: 1, handbrake: false }); world.step(); } };
  hold(REVERSE_HOLD * 0.5); assert.equal(car.telemetry.gear, 1, 'a short hold is still braking');
  hold(REVERSE_HOLD * 0.25); car.update(DT, { steer: 0, throttle: 0, brake: 0, handbrake: false }); world.step();
  assert.equal(car.telemetry.gear, 1, 'letting go resets the hold');
  hold(REVERSE_HOLD + DT * 4); assert.equal(car.telemetry.gear, -1, 'holding it engages reverse');
  for (let i = 0; i < 240; i++) { car.update(DT, autoThrottle({ steer: 0, throttle: 0, brake: 0, handbrake: false }, true)); world.step(); }
  assert.ok(car.telemetry.gear > 0 && car.telemetry.forward > 1, 'with automatic throttle, letting go of the brake drives on forwards');
});
