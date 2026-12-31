import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Knockables, KNOCK_SPEED, UPROOT_SPEED } from '../src/game/knockables.ts';

function rig() {
  const k = new Knockables(), motion = new THREE.Matrix4(), hidden: boolean[] = [];
  k.register({}, [{ id: 'lamp-1', kind: 'lamp', x: 10, y: 2, z: 5, height: 10, radius: 0.14, apply: m => motion.copy(m), hide: h => hidden.push(h) }]);
  return { k, motion, hidden };
}
const top = (motion: THREE.Matrix4) => new THREE.Vector3(10, 12, 5).applyMatrix4(motion);

test('a slow bump leaves a post standing; a gentle knock bends and topples it, and it rests', () => {
  const { k, motion } = rig();
  assert.equal(k.strike('lamp-1', KNOCK_SPEED - 0.1, 0), false, 'too slow');
  assert.equal(k.get('lamp-1')!.state, 'standing');
  assert.equal(k.strike('lamp-1', 4, 0), true);
  assert.equal(k.get('lamp-1')!.mode, 'topple');
  k.update(0.4);
  const leaning = top(motion);
  assert.ok(leaning.y < 11.5 && leaning.x > 10.1, 'the top leans over');
  k.update(6);
  const item = k.get('lamp-1')!;
  assert.equal(item.state, 'resting');
  assert.equal(k.down, 1);
  assert.ok(top(motion).y < 3.5, 'it lies down, no longer standing');
  const frozen = motion.clone(); k.update(2);
  assert.ok(motion.equals(frozen), 'a resting post stays still');
});

test('a hard knock uproots a post into a short tumble, then it lies on the ground', () => {
  const { k, motion, hidden } = rig();
  assert.equal(k.strike('lamp-1', UPROOT_SPEED + 5, 0), true);
  assert.equal(k.get('lamp-1')!.mode, 'uproot');
  assert.deepEqual(hidden, [true]);
  k.update(0.3);
  const flying = top(motion), p = k.get('lamp-1')!;
  assert.ok(p.px > 0.5 && flying.x > 10.5, 'flying along the blow');
  const above = motion.clone();
  k.update(8);
  assert.equal(p.state, 'resting');
  assert.ok(!motion.equals(above), 'it kept tumbling and came to rest');
  const rest = top(motion);
  assert.ok(rest.y < 2 + 0.14 + 1, 'resting on the ground');
  assert.ok(rest.x > 12, 'carried along by the hit');
  assert.equal(k.active, 0, 'nothing left animating');
});

test('a knocked post stays down when a tile is built again, and reset puts it back up', () => {
  const { k, motion, hidden } = rig(), owner = {};
  k.strike('lamp-1', 20, 0); k.update(8);
  const down = motion.clone();
  k.register(owner, [{ id: 'lamp-1', kind: 'lamp', x: 10, y: 2, z: 5, height: 10, apply: m => motion.copy(m), hide: h => hidden.push(h) }]);
  assert.equal(k.get('lamp-1')!.state, 'resting');
  assert.ok(motion.equals(down), 'built already lying down');
  k.drop(owner);
  k.register(owner, [{ id: 'lamp-1', kind: 'lamp', x: 10, y: 2, z: 5, height: 10, apply: m => motion.copy(m), hide: h => hidden.push(h) }]);
  k.reset();
  assert.equal(k.down, 0);
  assert.ok(motion.equals(new THREE.Matrix4()), 'standing where it was');
  assert.equal(hidden.at(-1), false, 'its light comes back on');
});

test('strikeBox hits a post inside the vehicle footprint at speed, and skips other heights', () => {
  const { k } = rig();
  assert.equal(k.strikeBox(10, 7, 2, 0, 4, 2, 0, 0), 0, 'stopped vehicle');
  assert.equal(k.strikeBox(10, 7, 20, 0, 4, 2, 0, 12), 0, 'another road above');
  assert.equal(k.strikeBox(10, 7, 2, 0, 4, 2, 0, 12), 1);
  assert.equal(k.isDown('lamp-1'), true);
});

test('an overhead sign falls when an upright is hit, not when a car drives under it', () => {
  const k = new Knockables(), posts = [-8, 8].map(x => ({ x, y: 0, z: 0, r: 0.2, tall: 8.6 }));
  k.register({}, [{ id: 'sign-1', kind: 'sign', x: 0, y: 0, z: 0, height: 8.6, radius: 0.3, posts, apply: () => {} }]);
  assert.equal(k.strikeBox(0, 0, 0, 0, 4, 2, 0, -25), 0, 'under the middle');
  assert.equal(k.strikeBox(8, 1.5, 0, 0, 4, 2, 0, -25), 1, 'into the right-hand upright');
});

test('a fast vehicle reaches a post before its body would touch the collider', () => {
  const { k } = rig();
  assert.equal(k.strikeBox(10, 5 + 2 + 0.6, 2, 0, 4, 2, 0, -60), 1);
  const slow = rig().k;
  assert.equal(slow.strikeBox(10, 5 + 2 + 0.6, 2, 0, 4, 2, 0, -5), 0);
});

test('a post whose tile is dropped in mid-fall is lying down when the tile returns', () => {
  const k = new Knockables(), owner = {}, motion = new THREE.Matrix4(), def = { id: 'lamp-1', kind: 'lamp' as const, x: 10, y: 2, z: 5, height: 10, radius: 0.14, apply: (m: THREE.Matrix4) => motion.copy(m) };
  k.register(owner, [def]); k.strike('lamp-1', 20, 0); k.update(0.1); k.drop(owner);
  assert.equal(k.active, 0);
  k.register(owner, [def]);
  assert.equal(k.get('lamp-1')!.state, 'resting');
  assert.ok(top(motion).y < 4);
});

test('the same blow always ends in the same place', () => {
  const run = () => { const { k, motion } = rig(); k.strike('lamp-1', 14, 3); for (let i = 0; i < 1000; i++) k.update(1 / 120); return motion.toArray(); };
  assert.deepEqual(run(), run());
});