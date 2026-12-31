import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { ChaseCamera } from '../src/core/chase.ts';

const car = new THREE.Vector3(0, 0.5, 0);
const run = (chase: ChaseCamera, far = false) => {
  if (far) chase.view = 'far';
  chase.size = { length: 4.6, height: 1.45 };
  chase.update(1 / 60, car, 0, 0, 0, 3);
  return chase.camera.position.clone();
};

test('the chase camera stands behind the car as it always has', () => {
  const chase = new ChaseCamera();
  const at = run(chase); assert.ok(Math.abs(at.x) < 1e-6 && Math.abs(at.z - 5.6) < 1e-6 && Math.abs(at.y - 2.45) < 1e-6, `${at.toArray().join(', ')}`);
  assert.ok(run(chase, true).z > at.z, 'the far view stands further back');
});

test('a guard moves the chase camera before a wall, and it still looks at the car', () => {
  const chase = new ChaseCamera(), hit = [];
  // A wall 3.5 m behind the car: the camera would stand at 5.6 m, so it is pulled in to the wall.
  chase.guard = (from, to) => {
    hit.push(from.z, to.z); const t = Math.max(0, Math.min(1, (3.5 - from.z) / (to.z - from.z)));
    if (to.z > 3.5) { to.x = from.x + (to.x - from.x) * t; to.z = from.z + (to.z - from.z) * t; }
  };
  const at = run(chase);
  assert.ok(Math.abs(at.z - 3.5) < 1e-6, `camera at ${at.z}`);
  assert.ok(Math.abs(at.y - 2.45) < 1e-6, 'height unchanged');
  const look = new THREE.Vector3(0, 0, -1).applyQuaternion(chase.camera.quaternion);
  const aim = new THREE.Vector3(0, 0.5 + 0.75, -3).sub(at).normalize();
  assert.ok(look.dot(aim) > 0.999, `look ${look.toArray()} against ${aim.toArray()}`);
  assert.deepEqual(hit, [0, 5.6], 'the guard sees the car and the wanted spot');
});

test('a guard does not move the bonnet or driver views', () => {
  const chase = new ChaseCamera(); let called = 0; chase.guard = () => { called++; };
  chase.view = 'bonnet'; chase.snap(); run(chase);
  chase.view = 'driver'; chase.snap();
  chase.update(1 / 60, car, 0, 0, 0, 3, false, { frame: new THREE.Object3D(), eye: new THREE.Vector3(0, 1.1, 0) });
  assert.equal(called, 0);
});
