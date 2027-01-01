import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { Tilt, weightAngle, wheelAngle } from '../src/input/tilt.ts';
const R = Math.PI / 180, G = 9.81, near = (a: number | null, b: number, say?: string) => assert.ok(a !== null && Math.abs(a - b) < 1e-6, `${say ?? ''} ${a} for ${b}`);
/** The way down for a phone facing you, its picture turned by `screen`, turned like a wheel by `turn` degrees and leaning back. */
function down(screen: number, turn: number, back = 25) { const t = turn * R, s = screen * R, b = back * R, dx = Math.sin(t) * Math.cos(b), dy = -Math.cos(t) * Math.cos(b); return { x: dx * Math.cos(s) + dy * Math.sin(s), y: -dx * Math.sin(s) + dy * Math.cos(s), z: -Math.sin(b) }; }
const heard = new Map<string, (e: object) => void>(), g = globalThis as Record<string, unknown>; let clock = 0;
const send = (type: string, e: object) => heard.get(type)?.(e), feel = (turn: number) => { const d = down(90, turn); send('devicemotion', { accelerationIncludingGravity: { x: -d.x * G, y: -d.y * G, z: -d.z * G } }); }, lean = (turn: number) => { const d = down(90, turn); send('deviceorientation', { beta: Math.atan2(-d.y, Math.hypot(d.x, d.z)) / R, gamma: Math.atan2(d.x, -d.z) / R }); };
const asks = (f?: () => Promise<string>) => { g.DeviceOrientationEvent = Object.assign(function () {}, f ? { requestPermission: f } : {}); };
beforeEach(() => { heard.clear(); clock = 10000; asks(); g.addEventListener = (t: string, f: never) => heard.set(t, f); g.removeEventListener = (t: string) => heard.delete(t); g.screen = { orientation: { angle: 90 } }; g.window = g; Object.defineProperty(performance, 'now', { value: () => clock, configurable: true }); Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Android' }, configurable: true }); });

test('the accelerometer gives the same angle as the gyroscope, whichever way round the phone is, on Apple devices too', () => {
  for (const s of [0, 90, 180, 270]) for (const t of [-40, 0, 15, 40]) { const d = down(s, t); near(weightAngle(-d.x * G, -d.y * G, -d.z * G, s), t, `screen ${s}`); near(weightAngle(d.x * G, d.y * G, d.z * G, s, true), t, 'Apple'); near(wheelAngle(Math.atan2(-d.y, Math.hypot(d.x, d.z)) / R, Math.atan2(d.x, -d.z) / R, s), t); }
  assert.equal(weightAngle(0, 0, G, 90), null, 'flat on a table'); assert.equal(weightAngle(0, 0, 0, 90), null, 'falling');
});
test('a phone without a gyroscope steers by its accelerometer, and one with both uses the gyroscope', async () => {
  const t = new Tilt(); assert.equal(await t.start(), true); assert.equal(t.heard, false, 'allowed, but nothing has come yet'); send('deviceorientation', { beta: null, gamma: null }); assert.equal(t.heard, false, 'an empty reading');
  for (let i = 0; i < 60; i++) feel(20); assert.equal(t.heard, true); assert.ok(Math.abs(t.angle! - 20) < 0.1);
  const both = new Tilt(); await both.start(); for (let i = 0; i < 40; i++) { lean(-30); feel(30); } assert.ok(Math.abs(both.angle! + 30) < 0.1, `${both.angle}`);
  both.stop(); assert.equal(both.angle, null); assert.equal(both.heard, false); assert.equal(heard.size, 0);
});
test('a question asked outside a tap is asked again on the next one, and only a real no counts as one', async () => {
  let tap = false, asked = 0; asks(async () => { asked++; if (!tap) throw new Error('NotAllowedError'); return 'granted'; });
  const t = new Tilt(); assert.equal(await t.start(), false); assert.equal(t.refused, false); tap = true; assert.deepEqual(await Promise.all([t.start(), t.start()]), [true, true]); assert.equal(asked, 2, 'two calls at once ask once'); await t.start(); assert.equal(asked, 2, 'allowed: not asked again');
  asks(async () => 'denied'); const no = new Tilt(); assert.equal(await no.start(), false); assert.equal(no.refused, true); asks(async () => { throw new Error(); }); const odd = new Tilt(); await odd.start(); lean(10); assert.equal(odd.heard, true, 'readings that come anyway are used');
});
