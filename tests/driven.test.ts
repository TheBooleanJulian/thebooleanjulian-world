// How CarSound plays the driven vehicle: live where it can, from loops where it cannot. A stand-in for the browser's audio, which only keeps notes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CarSound, plainVoice } from '../src/audio/carsound.ts';
import { controlsOf, gainOf, pullOf, tooSlow } from '../src/audio/driven.ts';
import { VOICES } from '../src/audio/engines.ts';
import { HUMS, LEVELS } from '../src/audio/sim/levels.ts';
import { ENGINES, type Drive } from '../src/audio/synth.ts';

class Param { value = 0; setTargetAtTime(v: number) { this.value = v; } setValueAtTime(v: number) { this.value = v; } linearRampToValueAtTime(v: number) { this.value = v; } exponentialRampToValueAtTime(v: number) { this.value = v; } cancelScheduledValues() {} }
const PARAMS = ['gain', 'frequency', 'Q', 'playbackRate', 'threshold', 'ratio', 'attack', 'release', 'positionX', 'positionY', 'positionZ'];
class Node { [k: string]: unknown; constructor() { for (const p of PARAMS) this[p] = new Param(); } connect(to: unknown) { return to; } disconnect() {} start() {} stop() {} }
const makers = ['createGain', 'createDynamicsCompressor', 'createConvolver', 'createBiquadFilter', 'createBufferSource', 'createOscillator', 'createPanner'];
let works = true; const sent: Record<string, unknown>[] = []; let worklet: { port: { onmessage: ((e: { data: unknown }) => void) | null }; parameters: Map<string, Param> } | null = null, asked: unknown;
class Context { [k: string]: unknown; sampleRate = 8000; currentTime = 0; state = 'running'; destination = new Node(); constructor() { for (const m of makers) this[m] = () => new Node(); } audioWorklet = { addModule: (url: unknown) => { asked = url; return works ? Promise.resolve() : Promise.reject(new Error('not found')); } };
  createBuffer(_: number, length: number, rate: number) { return { duration: length / rate, copyToChannel() {} }; } }
class WorkletNode extends Node { port = { onmessage: null, postMessage: (m: Record<string, unknown>) => { sent.push(m); } }; parameters = new Map(['revs', 'throttle', 'ignition', 'speed', 'torque'].map(n => [n, new Param()])); constructor() { super(); worklet = this as never; } }
Object.assign(globalThis, { AudioContext: Context, AudioWorkletNode: WorkletNode });

const DRIVE: Drive = { rpm: 3000, idle: 800, redline: 6600, throttle: 0.5, gear: 1, speed: 12, skid: 0, grounded: 4, scrape: false, covered: false };
const fits = () => sent.filter(m => 'fit' in m).map(m => m.fit as { id: string; engine: { idle: number; redline: number } | null } | null), told = (n: string) => worklet!.parameters.get(n)!.value;
const loops = (s: CarSound) => (s as unknown as { loops: { gain: Param } }).loops.gain.value;
const make = async (can = true, url?: string) => { works = can; sent.length = 0; worklet = null; const warn = console.warn, said: string[] = []; console.warn = (m: string) => { said.push(m); }; const s = new CarSound(1, ENGINES.i4t, url); await new Promise(r => setTimeout(r, 5)); return { s, said, end: () => { console.warn = warn; } }; };

test('the driven vehicle plays live, with its own revs, and the loops fall silent', async () => {
  const { s, said, end } = await make(true, '/my-worklet.js'); assert.equal(asked, '/my-worklet.js'); assert.equal(loops(s), 1); s.setLive(true); s.setVoice('1zr-fae', 'aldis'); s.update(1 / 60, { ...DRIVE, redline: 6400 }, 0);
  assert.equal(s.driven.on, true); assert.equal(loops(s), 0); assert.equal(fits().length, 1); assert.equal(fits()[0]!.id, '1zr-fae/aldis'); assert.equal(fits()[0]!.engine!.redline, 6400); assert.equal(told('revs'), 3000); assert.equal(told('throttle'), 0.5); assert.equal(told('ignition'), 1);
  s.update(1 / 60, { ...DRIVE, redline: 6400 }, 0); assert.equal(fits().length, 1); s.setEngine('i6'); s.update(1 / 60, DRIVE, 0); assert.equal(fits()[1]!.id, 'i6'); s.setEngine('none'); s.update(1 / 60, DRIVE, 0); assert.equal(fits()[2], null);
  s.setVoice('blade'); s.rev(0.1, true, 0, 16000); assert.equal(fits()[3]!.id, 'blade'); assert.ok(told('speed') > 0 && told('torque') > 0, 'the garage spins a motor'); s.setLive(false); assert.deepEqual(sent.at(-1), { rest: true }); assert.deepEqual(said, []); end();
});

test('without the worklet, or when the device cannot keep up, the loops play on', async () => {
  const a = await make(false); a.s.setLive(true); a.s.setVoice('1zr-fae'); a.s.update(1 / 60, DRIVE, 0); assert.equal(a.s.driven.on, false); assert.equal(loops(a.s), 1); assert.equal(a.said.length, 1); a.end();
  const b = await make(); b.s.setLive(true); b.s.update(1 / 60, DRIVE, 0); assert.equal(loops(b.s), 0); const cost = (share: number) => worklet!.port.onmessage!({ data: { share } }); cost(0.6); assert.equal(b.s.driven.on, true); cost(0.6);
  assert.equal(b.s.driven.on, false); assert.equal(loops(b.s), 1); b.s.update(1 / 60, DRIVE, 0); assert.equal(loops(b.s), 1); assert.equal(b.said.length, 1); b.end();
  assert.ok(!tooSlow([0.09]) && !tooSlow([0.6, 0.1]) && !tooSlow([0.1, 0.6]) && tooSlow([0.5, 0.5]) && tooSlow([1.2]));
});

test('what the car does becomes what the simulation needs', () => {
  assert.equal(controlsOf({ ...DRIVE, rpm: 230 }, 0, 0, false).ignition, false, 'a starter turns it, nothing burns yet'); assert.equal(controlsOf({ ...DRIVE, rpm: 800 }, 0, 0, false).ignition, true); assert.equal(controlsOf(DRIVE, 10, 0, true).throttle, 0, 'between gears'); assert.equal(controlsOf(DRIVE, -10, 0, false).speed, 36);
  assert.equal(pullOf(0.7, 3), 0.7); assert.equal(pullOf(0, 4), -0.5); assert.equal(pullOf(0, -2) + 0, 0); assert.equal(pullOf(0, 99), -1);
});

test('every voice has a level of its own', () => {
  for (const id of [...Object.keys(VOICES), ...Object.keys(ENGINES), 'ev']) assert.ok(Number.isFinite(LEVELS[id]), id); assert.equal(gainOf('blade/some-car'), gainOf('blade')); assert.ok(HUMS.length === 3 && HUMS.every(h => h > 0)); assert.equal(plainVoice('none'), null); assert.ok(plainVoice('ev')!.motor);
});
