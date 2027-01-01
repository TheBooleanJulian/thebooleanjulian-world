import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginShove, eulerQuaternion, groundClearance, settleRoll, SHOVE, shoveImpulse, shoveUpright, stepShove, wrapAngle, type ShoveHit, type ShoveTarget } from '../src/traffic/shove.ts';

const car: ShoveTarget = { mass: 1350, length: 4.55, width: 1.8, height: 1.45, twoWheel: false, heavy: false };
const van: ShoveTarget = { mass: 1700, length: 4.9, width: 1.78, height: 1.95, twoWheel: false, heavy: false };
const lorry: ShoveTarget = { mass: 6000, length: 7.5, width: 2.3, height: 3.0, twoWheel: false, heavy: true };
const bus: ShoveTarget = { mass: 12000, length: 11.6, width: 2.5, height: 3.8, twoWheel: false, heavy: true };
const moto: ShoveTarget = { mass: 300, length: 2.0, width: 0.8, height: 1.65, twoWheel: true, heavy: false };
const hit = (over: Partial<ShoveHit> = {}): ShoveHit => ({ speed: 55, x: 1, z: 0, yaw: 0, side: 0.8, ...over });
const simulate = (s: ReturnType<typeof beginShove>, dt = 1 / 60, most = 15) => {
  const seen: string[] = [s.phase]; let maxSpeed = Math.hypot(s.vx, s.vz), maxTurn = Math.max(Math.abs(s.yawRate), Math.abs(s.pitchRate), Math.abs(s.rollRate)), maxLift = 0;
  for (let i = 0; i < most / dt && !(s.phase === 'rest' && s.rest >= SHOVE.restTime); i++) {
    stepShove(s, dt);
    if (seen[seen.length - 1] !== s.phase) seen.push(s.phase);
    maxSpeed = Math.max(maxSpeed, Math.hypot(s.vx, s.vz)); maxTurn = Math.max(maxTurn, Math.abs(s.yawRate), Math.abs(s.pitchRate), Math.abs(s.rollRate)); maxLift = Math.max(maxLift, s.lift);
    assert.ok([s.x, s.z, s.yaw, s.pitch, s.roll, s.vx, s.vz, s.vy, s.lift].every(Number.isFinite), 'never goes NaN');
  }
  return { seen, maxSpeed, maxTurn, maxLift };
};

test('a boosted hit gives cars and vans a strong, bounded impulse, and less to heavier vehicles', () => {
  const c = shoveImpulse(car, hit()), v = shoveImpulse(van, hit()), l = shoveImpulse(lorry, hit()), b = shoveImpulse(bus, hit()), m = shoveImpulse(moto, hit());
  assert.ok(Math.hypot(c.vx, c.vz) > 9 && Math.hypot(c.vx, c.vz) <= SHOVE.maxSpeed + 1e-9);
  assert.ok(Math.hypot(v.vx, v.vz) <= Math.hypot(c.vx, c.vz) && Math.hypot(v.vx, v.vz) > 6, 'a van is thrown a little less than a car');
  assert.ok(Math.hypot(l.vx, l.vz) > 2 && Math.hypot(l.vx, l.vz) <= SHOVE.maxHeavySpeed + 1e-9);
  assert.ok(Math.hypot(b.vx, b.vz) < Math.hypot(l.vx, l.vz) && Math.hypot(b.vx, b.vz) > 1, 'a bus takes less than a lorry');
  assert.ok(Math.hypot(m.vx, m.vz) <= SHOVE.maxBikeSpeed + 1e-9);
  for (const o of [c, v, l, b, m]) {
    assert.ok(o.vy >= 0 && o.vy <= Math.max(SHOVE.maxLift, SHOVE.maxBikeLift));
    assert.ok(Math.abs(o.yawRate) <= SHOVE.maxSpin && Math.abs(o.pitchRate) <= SHOVE.maxSpin && Math.abs(o.rollRate) <= SHOVE.maxSpin);
    assert.ok(o.power >= 0.5 && o.power <= 1.4);
  }
  assert.ok(l.vy <= 0.6 && b.vy <= 0.6, 'lorries and buses rock rather than fly');
  assert.ok(c.vy > 1.5 && m.vy > 1.5);
  assert.ok(Math.hypot(c.vx, c.vz) > 0, 'a side hit also pushes it a little forwards');
  assert.ok(c.vx > 0 && Math.abs(c.vz) > 0, 'thrown sideways and forwards');
  // A heavier player gives a bigger shove, and speeds are capped however fast the hit.
  const heavy = shoveImpulse(car, hit({ playerMass: 2600 })), fast = shoveImpulse(car, hit({ speed: 200 }));
  assert.ok(Math.hypot(heavy.vx, heavy.vz) >= Math.hypot(c.vx, c.vz));
  assert.ok(Math.hypot(fast.vx, fast.vz) <= SHOVE.maxSpeed + 1e-9 && fast.power <= 1.4);
  assert.deepEqual(shoveImpulse(car, hit()), shoveImpulse(car, hit()), 'deterministic');
  assert.ok(shoveImpulse(car, hit({ speed: 30 })).power < c.power);
});

test('the ragdoll state machine tumbles, skids, settles and stays settled', () => {
  const s = beginShove(car, hit(), { x: 10, z: 20, yaw: 0, pitch: 0, roll: 0, ground: 2 });
  assert.equal(s.phase, 'tumble');
  const r = simulate(s, 1 / 60, 12);
  assert.ok(r.seen.includes('tumble'), 'starts in the air');
  assert.ok(r.seen.indexOf('skid') > r.seen.indexOf('tumble'), 'lands and skids before settling');
  assert.ok(r.seen.indexOf('rest') > r.seen.indexOf('skid'), 'comes to rest last');
  assert.equal(r.seen.filter(p => p === 'tumble').length, 1, 'does not start tumbling again once it is on the road');
  assert.ok(r.maxSpeed <= SHOVE.maxSpeed + 1e-6 && r.maxTurn <= SHOVE.maxSpin + 1e-6 && r.maxLift <= SHOVE.maxLift + 1e-6);
  assert.ok(s.age < 12 && s.rest >= SHOVE.restTime, 'settles within a few seconds');
  assert.equal(s.restRoll, 0); // this hit lands nearly upright
  assert.ok(shoveUpright(s));
  assert.equal(s.lift, 0); assert.equal(s.vx, 0); assert.equal(s.vz, 0); assert.equal(s.roll, 0); assert.equal(s.pitch, 0);
  assert.deepEqual([s.yawRate, s.pitchRate, s.rollRate], [0, 0, 0]);
  const pose = { x: s.x, z: s.z, yaw: s.yaw, roll: s.roll, age: s.age, rest: s.rest };
  for (let i = 0; i < 60; i++) stepShove(s, 1 / 60);
  assert.equal(s.x, pose.x); assert.equal(s.z, pose.z); assert.equal(s.yaw, pose.yaw); assert.equal(s.roll, pose.roll);
  assert.ok(s.age > pose.age && s.rest > pose.rest, 'lying at rest only ages');
});

test('a hard side hit rolls a car over, a heavy vehicle rocks and recovers, and a two-wheeler falls on its side', () => {
  const side = beginShove(car, hit({ speed: 80, x: 0, z: 1, yaw: 0, side: 1 }), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
  simulate(side, 1 / 60, 12);
  assert.notEqual(side.restRoll, 0, 'a broadside lands on its side or roof');
  assert.ok(!shoveUpright(side));
  assert.ok([Math.PI / 2, -Math.PI / 2, Math.PI].some(a => Math.abs(wrapAngle(side.roll - a)) < 1e-6));
  const truck = beginShove(lorry, hit({ x: 0, z: 1 }), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
  assert.equal(truck.phase, 'skid', 'a lorry does not take off');
  simulate(truck, 1 / 60, 12);
  assert.equal(truck.restRoll, 0);
  assert.ok(shoveUpright(truck), 'a lorry rocks back onto its wheels');
  const bike = beginShove(moto, hit({ x: 1, z: 0, side: 0.6 }), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
  simulate(bike, 1 / 60, 12);
  assert.equal(Math.abs(bike.restRoll), Math.PI / 2, 'a motorcycle lies on its side');
  assert.ok(!shoveUpright(bike));
  assert.equal(Math.sign(bike.restRoll), bike.fall);
});

test('settling picks the nearest stable side, and ground clearance keeps a rolled body on the road', () => {
  const at = (roll: number) => settleRoll({ roll, twoWheel: false, heavy: false, fall: 1 });
  assert.equal(at(0.2), 0); assert.equal(at(-0.6), 0); assert.equal(at(1.2), Math.PI / 2); assert.equal(at(-1.4), -Math.PI / 2); assert.equal(at(2.7), Math.PI); assert.equal(at(2 * Math.PI - 0.2), 0);
  assert.equal(settleRoll({ roll: 1.2, twoWheel: false, heavy: true, fall: 1 }), 0);
  assert.equal(settleRoll({ roll: 0.1, twoWheel: true, heavy: false, fall: -1 }), -Math.PI / 2);
  const w = 1.8, l = 4.6, h = 1.45;
  assert.equal(groundClearance(0, 0, w, l, h), 0);
  assert.ok(Math.abs(groundClearance(0, Math.PI / 2, w, l, h) - w / 2) < 1e-9);
  assert.ok(Math.abs(groundClearance(0, Math.PI, w, l, h) - h) < 1e-9);
  assert.ok(Math.abs(groundClearance(Math.PI / 2, 0, w, l, h) - l / 2) < 1e-9);
  assert.ok(groundClearance(0.7, 1.1, w, l, h) > 0);
  assert.ok(groundClearance(-0.7, -1.1, w, l, h) === groundClearance(0.7, 1.1, w, l, h), 'symmetrical in pitch and roll sign');
  const q = eulerQuaternion(0, 0.7, 0);
  assert.ok(Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) < 1e-12);
  assert.ok(Math.abs(q.x) < 1e-12 && Math.abs(q.z) < 1e-12 && Math.abs(q.y - Math.sin(0.35)) < 1e-12 && Math.abs(q.w - Math.cos(0.35)) < 1e-12);
});

test('a slower hit imparts less and settles sooner, and a zero step changes nothing', () => {
  const slow = beginShove(car, hit({ speed: 30 }), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
  const fast = beginShove(car, hit({ speed: 60 }), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });
  assert.ok(Math.hypot(slow.vx, slow.vz) < Math.hypot(fast.vx, fast.vz));
  const snap = structuredClone(slow); stepShove(slow, 0); assert.deepEqual(slow, snap);
  simulate(slow, 1 / 30, 12);
  assert.ok(slow.phase === 'rest' && slow.rest >= SHOVE.restTime);
  assert.ok(Math.hypot(slow.x, slow.z) < 25, `stops within a sensible distance (${Math.hypot(slow.x, slow.z).toFixed(1)} m)`);
});

test('the blow adds to the speed the vehicle already had, and the whole is capped', () => {
  const still = beginShove(car, hit(), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }), moving = beginShove(car, hit(), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 3, vz: -4 });
  assert.ok(Math.abs(moving.vx - still.vx - 3) < 1e-9 && Math.abs(moving.vz - still.vz + 4) < 1e-9);
  const wild = beginShove(car, hit(), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 500, vz: 500 });
  assert.ok(Math.hypot(wild.vx, wild.vz) <= SHOVE.maxTotal + 1e-9);
  const bad = beginShove(car, hit(), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: NaN }); assert.deepEqual([bad.vx, bad.vz], [0, 0]);
});

test('one that has stopped but keeps rocking is laid to rest in the end; one still moving along is not', () => {
  const s = beginShove(car, hit(), { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }); Object.assign(s, { phase: 'skid', age: SHOVE.maxAge + 1, vx: 0, vz: 0, yawRate: 3, lift: 0 });
  const moving = { ...s, vx: 10 }; stepShove(s, 1 / 60); stepShove(moving, 1 / 60); assert.equal(s.phase, 'rest'); assert.equal(s.yawRate, 0); assert.equal(moving.phase, 'skid');
});
