// Every voice as it leaves the model: clean, without clicks, and in loops. The numbers are the plan's (docs/plans/2026-12-29-engine-simulation.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerformanceObserver } from 'node:perf_hooks';
import { VOICES, type Voice } from '../src/audio/engines.ts';
import { ENGINES } from '../src/audio/synth.ts';
import { voiceLoop } from '../src/audio/sim/loops.ts';
import { renderVoice, tuneVoice, VoiceSim, type Controls, type VoiceSpec } from '../src/audio/sim/voice-sim.ts';
import { mean, peakNear, rms, sharpest, findings } from './sound-tools.ts';

const RATE = 24000, all: Voice[] = [...Object.values(VOICES), ...Object.values(ENGINES).map(e => ({ id: e.id, engine: e, motor: null }))], specs = all.map(v => tuneVoice(v));
const red = (s: VoiceSpec) => s.engine?.redline ?? 0, idle = (s: VoiceSpec) => s.engine?.idle ?? 0;

test('G1: no voice breaks up, clips or drifts, whatever the driver does', () => {
  const found = findings();
  for (const s of specs) {
    const script = (t: number): Partial<Controls> => t < 1 ? { revs: idle(s) } : t < 2.5 ? { revs: idle(s) + (red(s) - idle(s)) * (t - 1) / 1.5, throttle: 1, speed: (t - 1) * 60, torque: 1 } : t < 3.5 ? { revs: red(s), throttle: 1, speed: 100, torque: 1 }
      : t < 5 ? { revs: red(s) * (1 - (t - 3.5) * 0.5), speed: 100 - (t - 3.5) * 60, torque: -1 } : { ignition: false };
    const a = renderVoice(s, RATE, 6, script); let hot = 0; for (const x of a) { found.ok(Number.isFinite(x), s.id); found.ok(Math.abs(x) <= 1, s.id); if (Math.abs(x) > 0.95) hot++; }
    found.ok(hot / a.length < 0.001, `${s.id}: ${((hot / a.length) * 100).toFixed(2)} % near clipping`); found.ok(Math.abs(mean(a)) <= 0.002, `${s.id}: offset ${mean(a)}`);
  }
  found.end();
});

test('G2: sudden changes do not click', () => {
  const found = findings();
  const near = Math.round(RATE * 0.15), before = RATE * 1.5;
  const steps: [string, (s: VoiceSpec) => Partial<Controls>, (s: VoiceSpec) => Partial<Controls>][] = [
    ['throttle opens', s => ({ revs: red(s) * 0.5, speed: 50 }), s => ({ revs: red(s) * 0.5, throttle: 1, speed: 50, torque: 1 })], ['throttle shuts', s => ({ revs: red(s) * 0.7, throttle: 1, speed: 50, torque: 1 }), s => ({ revs: red(s) * 0.7, speed: 50, torque: -1 })],
    ['gear change', s => ({ revs: red(s) * 0.9, throttle: 1, speed: 60, torque: 1 }), s => ({ revs: red(s) * 0.6, throttle: 1, speed: 55, torque: 1 })], ['switched off', s => ({ revs: red(s) * 0.4, throttle: 0.5, speed: 40, torque: 0.5 }), s => ({ revs: red(s) * 0.4, throttle: 0.5, ignition: false, speed: 40 })],
  ];
  for (const s of specs) for (const [name, from, to] of steps) {
    const a = renderVoice(s, RATE, 3, t => (t < 1.5 ? from(s) : to(s))), calm = Math.max(sharpest(a, before - RATE / 2, before - 10), sharpest(a, a.length - RATE / 2, a.length)), change = sharpest(a, before - 10, before + near);
    found.ok(change <= 2 * calm, `${s.id}, ${name}: ${change.toFixed(3)} against ${calm.toFixed(3)}`);
  }
  // The check itself catches a click.
  const quiet = specs.find(s => s.id === '1zr-fae')!, a = renderVoice(quiet, RATE, 2, () => ({ revs: 800 })), calm = sharpest(a, RATE / 2, RATE); for (let i = RATE * 1.5; i < a.length; i++) a[i] += 0.2; found.ok(sharpest(a, RATE, a.length) > 2 * calm);
  found.end();
});

/** How alike two loops are over their first half second, as in voices.test.ts: 1 is the same sound. */
const alike = (a: Float32Array, b: Float32Array) => { const n = Math.min(a.length, b.length, RATE / 2); let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; } return Math.abs(ab) / Math.sqrt(aa * bb); };
test('L1, L2, L3: loops are seamless, in tune, at one level, and no two voices share one', () => {
  const found = findings();
  const engines = specs.filter(s => s.engine), motors = specs.filter(s => !s.engine), loops = new Map<string, Float32Array>();
  for (const s of specs) {
    const revs = s.engine ? 1800 : 0, a = voiceLoop(s.engine ? { ...s, motor: null } : s, RATE, { revs, throttle: 0.6, speed: 50, torque: 0.6 }); loops.set(s.id, a);
    found.ok(Math.abs(rms(a) / 0.24 - 1) < 0.05, `${s.id}: level ${rms(a)}`); let jump = 0, top = 0; for (let i = 1; i < a.length; i++) { jump = Math.max(jump, Math.abs(a[i] - a[i - 1])); top = Math.max(top, Math.abs(a[i])); }
    found.ok(top <= 1, s.id); found.ok(Math.abs(a[0] - a[a.length - 1]) <= jump, `${s.id}: seam`);
    if (!s.engine) continue; const cycles = a.length / RATE / (120 / revs); found.ok(Math.abs(cycles - Math.round(cycles)) < 0.001, `${s.id}: ${cycles} cycles`);
    const twice = new Float32Array(a.length * 3); for (let k = 0; k < 3; k++) twice.set(a, a.length * k); const want = (revs / 60) * (s.engine.firing.length / 2), got = peakNear(twice, RATE, want, 0.01).hz; found.ok(Math.abs(got / want - 1) < 0.001, `${s.id}: ${got} Hz, not ${want}`);
  }
  for (const list of [engines, motors]) for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) { const k = alike(loops.get(list[i].id)!, loops.get(list[j].id)!); found.ok(k < 0.97, `${list[i].id} sounds like ${list[j].id}: ${k.toFixed(3)}`); }
  found.end();
});

test('a voice sounds the same every time', () => { const s = specs[0], go = () => renderVoice(s, RATE, 0.5, () => ({ revs: 3000, throttle: 0.5 })); assert.deepEqual(go(), go()); });

test('P2: running a voice makes no garbage', async () => {
  const found = findings();
  const s = tuneVoice(VOICES['2zr-fxe']), sim = new VoiceSim(s, 48000), block = new Float32Array(128); let collections = 0; const watch = new PerformanceObserver(l => { collections += l.getEntries().length; }); watch.observe({ entryTypes: ['gc'] });
  const go = (seconds: number) => { for (let i = 0; i < (48000 * seconds) / 128; i++) { sim.set(2000 + (i % 3000), (i % 100) / 100, true, i % 90, (i % 200) / 100 - 1); sim.render(block); } }; go(10); await new Promise(r => setTimeout(r, 50));
  collections = 0; go(20); await new Promise(r => setTimeout(r, 50)); watch.disconnect(); assert.equal(collections, 0);
  found.end();
});
