import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiceFor, VOICES } from '../src/audio/engines.ts';
import { COLD, engineLoop, ENGINES, firingRate, hybridStep, motorLoop, motorMix, type Burn } from '../src/audio/synth.ts';

const RATE = 12000;
/** How alike two loops are over their first half second: 1 is the same sound. */
const alike = (a: Float32Array, b: Float32Array) => { const n = Math.min(a.length, b.length, RATE / 2); let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; } return Math.abs(ab) / Math.sqrt(aa * bb); };

test('every voice makes a clean sound, and no two engines or motors make the same one', () => {
  const engines = Object.values(VOICES).filter(v => v.engine), motors = Object.values(VOICES).filter(v => !v.engine); assert.ok(engines.length > 60 && motors.length > 7);
  for (const list of [engines.map(v => [v.id, engineLoop(RATE, 1800, 0.6, v.engine!)] as const), motors.map(v => [v.id, motorLoop(RATE, v.motor!.parts)] as const)]) {
    for (const [id, a] of list) { let top = 0, sum = 0; for (const x of a) { assert.ok(Number.isFinite(x), id); top = Math.max(top, Math.abs(x)); sum += x * x; } assert.ok(top <= 1, id); assert.ok(Math.sqrt(sum / a.length) > 0.05, `${id} is silent`); }
    for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) assert.ok(alike(list[i][1], list[j][1]) < 0.97, `${list[i][0]} sounds like ${list[j][0]}`);
  }
});

test('two vehicles with one engine differ a little, and a vehicle always sounds the same', () => {
  const a = voiceFor('2zr-fxe', 'aldis'), b = voiceFor('2zr-fxe', 'kross'); assert.notEqual(a.id, b.id); assert.ok(alike(engineLoop(RATE, 1800, 0.6, a.engine!), engineLoop(RATE, 1800, 0.6, b.engine!)) < 0.97); assert.notEqual(a.motor!.hz, b.motor!.hz);
  assert.deepEqual(voiceFor('2zr-fxe', 'aldis'), a); assert.equal(a.engine!.litres, 1.8); assert.throws(() => voiceFor('nothing'));
});

test('cylinders set the beat: a single fires once every two turns, a five two and a half times a turn', () => {
  assert.equal(firingRate(VOICES.y15.engine!, 6000), 50); assert.equal(firingRate(VOICES['1zr-fae'].engine!, 6000), 200); assert.equal(firingRate(VOICES.dc9.engine!, 1200), 50); assert.ok(VOICES.om654.engine!.diesel && !VOICES.b48.engine!.diesel);
});

test('the engines other games use are unchanged', () => { for (const e of Object.values(ENGINES)) assert.deepEqual(engineLoop(RATE, 1800, 1, e), engineLoop(RATE, 1800, 1, { ...e, tone: 1, seed: 0 })); });

test('a hybrid pulls away silently, starts its engine for a firm foot or a fast road, and stops it again', () => {
  const run = (b: Burn, s: number, speed: number, throttle: number) => { for (let i = 0; i < s * 60; i++) b = hybridStep(b, 1 / 60, { speed, throttle, idle: 1000, redline: 5200 }); return b; };
  let b = run(COLD, 5, 5, 0.25); assert.equal(b.on, false); assert.equal(b.rpm, 0); b = run(b, 3, 10, 0.9); assert.ok(b.on && b.rpm > 3000 && b.rpm < 5200, `${b.rpm}`); const hard = b.rpm; b = run(b, 3, 22, 0.2); assert.ok(b.on && b.rpm < hard - 800, 'eases off with the foot, not the wheels');
  b = run(b, 1, 6, 0); assert.ok(b.on, 'not off at once'); b = run(b, 5, 3, 0); assert.ok(!b.on && b.rpm < 5); b = run(b, 3, 25, 0.2); assert.ok(b.on, 'runs on a fast road');
});

test('a motor is silent at rest, rises with speed, and is louder pulling than coasting', () => {
  assert.equal(motorMix(700, 0, 1).gain, 0); assert.ok(motorMix(700, 20, 0.5).rate > motorMix(700, 10, 0.5).rate * 1.9); assert.ok(motorMix(700, 10, 1).gain > motorMix(700, 10, 0).gain * 3);
});
