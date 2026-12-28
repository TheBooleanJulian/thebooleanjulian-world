import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Damage, MIRROR_OFF, MIRROR_TEAR, PANEL_OFF, PANEL_TEAR, tears, tearsAt, WHEEL_OFF, WHEEL_TEAR } from '../src/vehicle/damage.ts';
import { fresh, knock } from '../src/traffic/dents.ts';
import { KINDS, TRAFFIC_MASS, trafficMass } from '../src/traffic/traffic.ts';

const W = 0.9, L = 2.3, LOW = 0.2;

test('tears and tearsAt use the hard threshold or the lighter one once crushed', () => {
  assert.equal(tears(7, 0), true);
  assert.equal(tears(6.99, 0), false);
  assert.equal(tears(3, 0.4), true);
  assert.equal(tears(2.99, 1), false);
  assert.equal(tearsAt(5, 0.39, 5, 3), true);
  assert.equal(tearsAt(4.99, 0.39, 5, 3), false);
  assert.equal(tearsAt(3, 0.4, 5, 3), true);
  assert.equal(tearsAt(2.99, 1, 5, 3), false);
});

test('player damage knocks off mirrors, springs bonnet and boot and tears a wheel loose', () => {
  const left = new Damage();
  left.hit(MIRROR_OFF, 0, W, L, LOW);
  assert.deepEqual(left.parts.mirrors, [true, false]);
  assert.equal(left.parts.bonnet, false); assert.equal(left.parts.boot, false);
  const right = new Damage();
  right.hit(-MIRROR_OFF, 0, W, L, LOW);
  assert.deepEqual(right.parts.mirrors, [false, true]);

  const front = new Damage();
  front.hit(0, PANEL_OFF, W, L, LOW);
  assert.equal(front.parts.bonnet, true); assert.equal(front.parts.boot, false);
  const rear = new Damage();
  rear.hit(0, -PANEL_OFF, W, L, LOW);
  assert.equal(rear.parts.boot, true); assert.equal(rear.parts.bonnet, false);

  const wheel = new Damage(), diag = WHEEL_OFF / Math.SQRT2;
  wheel.hit(diag, diag, W, L, LOW);
  assert.deepEqual(wheel.parts.wheels, [true, false, false, false]);
  assert.ok(wheel.grip(0) > 0.3 && wheel.grip(0) < 0.6, 'a loose wheel limps: with no grip at all, a front-wheel-drive car could not move after a head-on hit');
  assert.ok(wheel.grip(1) > 0);
  wheel.clear();
  assert.deepEqual(wheel.parts.wheels, [false, false, false, false]);
  assert.equal(wheel.parts.mirrors[0], false);
  assert.equal(wheel.grip(0), 1);
});

test('player parts take a lighter blow once their zone is crushed', () => {
  const mirror = new Damage();
  for (let i = 0; i < 25; i++) mirror.hit(2.4, 0, W, L, LOW);
  assert.ok((mirror.zones[0] + mirror.zones[2]) / 2 >= 0.4);
  mirror.hit(MIRROR_TEAR - 0.01, 0, W, L, LOW);
  assert.equal(mirror.parts.mirrors[0], false);
  mirror.hit(MIRROR_TEAR, 0, W, L, LOW);
  assert.equal(mirror.parts.mirrors[0], true);

  const bonnet = new Damage();
  for (let i = 0; i < 45; i++) bonnet.hit(0, 2, W, L, LOW);
  assert.ok(bonnet.front >= 0.4);
  bonnet.hit(0, PANEL_TEAR - 0.01, W, L, LOW);
  assert.equal(bonnet.parts.bonnet, false);
  bonnet.hit(0, PANEL_TEAR, W, L, LOW);
  assert.equal(bonnet.parts.bonnet, true);

  const wheel = new Damage();
  for (let i = 0; i < 7; i++) wheel.hit(4 / Math.SQRT2, 4 / Math.SQRT2, W, L, LOW);
  assert.ok(wheel.zones[0] >= 0.4);
  assert.equal(wheel.parts.wheels[0], false);
  wheel.hit((WHEEL_TEAR - 0.01) / Math.SQRT2, (WHEEL_TEAR - 0.01) / Math.SQRT2, W, L, LOW);
  assert.equal(wheel.parts.wheels[0], false);
  wheel.hit(WHEEL_TEAR / Math.SQRT2, WHEEL_TEAR / Math.SQRT2, W, L, LOW);
  assert.equal(wheel.parts.wheels[0], true);
});

test('traffic dents knock off mirrors, spring panels and tear wheels loose', () => {
  const d = fresh();
  assert.deepEqual(d.mirrors, [false, false]);
  assert.deepEqual(d.wheels, [false, false, false, false]);
  assert.equal(d.bonnet, false); assert.equal(d.boot, false);

  const front = fresh();
  assert.equal(knock(front, 0, PANEL_OFF, 0, 4.5, 1500), true);
  assert.equal(front.bonnet, true); assert.equal(front.boot, false);
  const rear = fresh();
  knock(rear, 0, -PANEL_OFF, 0, 4.5, 1500);
  assert.equal(rear.boot, true); assert.equal(rear.bonnet, false);

  const right = fresh();
  knock(right, -MIRROR_OFF, 0, 0, 4.5, 1500);
  assert.deepEqual(right.mirrors, [false, true]);
  const left = fresh();
  knock(left, MIRROR_OFF, 0, 0, 4.5, 1500);
  assert.deepEqual(left.mirrors, [true, false]);

  const diag = WHEEL_OFF / Math.SQRT2, wheel = fresh();
  knock(wheel, diag, diag, 0, 4.5, 1500);
  assert.deepEqual(wheel.wheels, [true, false, false, false]);
});

test('traffic parts take a lighter blow once their zone is crushed', () => {
  const mirror = fresh();
  for (let i = 0; i < 9; i++) knock(mirror, -2.4, 0, 0, 4.5, 1500);
  assert.ok(mirror.right >= 0.35);
  assert.deepEqual(mirror.mirrors, [false, false]);
  knock(mirror, -(MIRROR_TEAR - 0.01), 0, 0, 4.5, 1500);
  assert.equal(mirror.mirrors[1], false);
  knock(mirror, -MIRROR_TEAR, 0, 0, 4.5, 1500);
  assert.equal(mirror.mirrors[1], true);

  const panel = fresh();
  for (let i = 0; i < 20; i++) knock(panel, 0, 3, 0, 4.5, 1500);
  assert.ok(panel.front >= 0.4);
  assert.equal(panel.bonnet, false);
  knock(panel, 0, PANEL_TEAR, 0, 4.5, 1500);
  assert.equal(panel.bonnet, true);

  const wheel = fresh(), d = 4 / Math.SQRT2;
  for (let i = 0; i < 5; i++) knock(wheel, d, d, 0, 4.5, 1500);
  assert.equal(wheel.wheels[0], false);
  knock(wheel, (WHEEL_TEAR - 0.01) / Math.SQRT2, (WHEEL_TEAR - 0.01) / Math.SQRT2, 0, 4.5, 1500);
  assert.equal(wheel.wheels[0], false);
  knock(wheel, WHEEL_TEAR / Math.SQRT2, WHEEL_TEAR / Math.SQRT2, 0, 4.5, 1500);
  assert.equal(wheel.wheels[0], true);
});

test('traffic vehicles are lighter than their kerb weight by the named NPC mass share', () => {
  assert.ok(TRAFFIC_MASS > 0 && TRAFFIC_MASS < 1);
  const saloon = KINDS.find(k => k.id === 'saloon')!, bus = KINDS.find(k => k.id === 'bus')!;
  assert.equal(saloon.mass, 1350);
  assert.equal(trafficMass(saloon), 1350 * TRAFFIC_MASS);
  assert.ok(Math.abs(trafficMass(saloon) - 945) < 1e-9);
  assert.equal(trafficMass(bus), 12000 * TRAFFIC_MASS);
  assert.ok(trafficMass(bus) < bus.mass);
});
