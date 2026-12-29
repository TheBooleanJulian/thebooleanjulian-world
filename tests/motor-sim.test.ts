// The motor model, measured. The numbers are the plan's expected outcomes (docs/plans/2026-12-29-engine-simulation.md) and were fixed before the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VOICES } from '../src/audio/engines.ts';
import { forceOrders, motorSpec } from '../src/audio/sim/motor-spec.ts';
import { renderVoice, tuneVoice, type VoiceSpec } from '../src/audio/sim/voice-sim.ts';
import { db, line, peakNear, rms, findings } from './sound-tools.ts';

const RATE = 48000, voices = Object.values(VOICES).filter(v => v.motor);
/** Each motor once, on its own, though several hybrids share one. */
const motors = new Map<string, VoiceSpec>(); for (const v of voices) if (!motors.has(v.motor!.id)) motors.set(v.motor!.id, tuneVoice({ id: v.motor!.id, engine: null, motor: v.motor }));
const run = (s: VoiceSpec, speed: number, torque: number, seconds = 1) => renderVoice(s, RATE, seconds, () => ({ speed, torque })), settled = RATE / 2;
const orderHz = (s: VoiceSpec, order: number, speed: number) => order * s.motor!.turns * (speed / 100);

test('there is a build for every motor in engines.ts', () => { assert.ok(motors.size >= 14); for (const v of voices) assert.doesNotThrow(() => motorSpec(v.motor!)); });

test('M1: force orders track the speed exactly', () => {
  const found = findings();
  for (const [id, s] of motors) for (const speed of [20, 50, 90]) {
    const a = run(s, speed, 1), { poles, slots } = s.motor!; for (const order of [2 * poles, 6 * poles, slots]) {
      const want = orderHz(s, order, speed), got = peakNear(a, RATE, want, 0.006, settled).hz; found.ok(Math.abs(got / want - 1) <= 0.003, `${id} order ${order} at ${speed} km/h: ${got.toFixed(1)} Hz, not ${want.toFixed(1)}`);
    }
  }
  found.end();
});

test('M2: the inverter sings at its switching frequency, with sidebands that spread with speed while the middle stays put', () => {
  const found = findings();
  for (const [id, s] of motors) for (const speed of [15, 30]) {
    const fc = s.motor!.carrier, fe = orderHz(s, s.motor!.poles, speed); if (fc + fe > RATE * 0.45) continue;
    const a = run(s, speed, 1), lo = peakNear(a, RATE, fc - fe, 0.007, settled).hz, hi = peakNear(a, RATE, fc + fe, 0.007, settled).hz;
    found.ok(Math.abs(lo / (fc - fe) - 1) <= 0.005 && Math.abs(hi / (fc + fe) - 1) <= 0.005, `${id} at ${speed}: ${lo.toFixed(0)} and ${hi.toFixed(0)} Hz round ${fc}`); found.ok(Math.abs((lo + hi) / 2 / fc - 1) <= 0.005, id);
  }
  found.end();
});

test('M3, M5: a motor is louder the harder it pulls, and silent at rest', () => {
  const found = findings();
  for (const [id, s] of motors) { const up = db(rms(run(s, 40, 1), settled) / rms(run(s, 40, 0), settled)); found.ok(up >= 6, `${id}: ${up.toFixed(1)} dB`); found.ok(db(rms(run(s, 0, 0))) < -80, id); }
  found.end();
});

test('M4: regen does not sound like drive', () => {
  const found = findings();
  for (const [id, s] of motors) {
    const a = run(s, 50, 0.6), b = run(s, 50, -0.6), by = forceOrders(s.motor!).map(o => { const f = orderHz(s, o, 50); return Math.abs(db(line(a, RATE, f, settled) / line(b, RATE, f, settled))); });
    found.ok(Math.max(...by) >= 3, `${id}: ${by.map(x => x.toFixed(1))}`);
  }
  found.end();
});

test('M6: a tone swells as it crosses a resonance of the casing', () => {
  const found = findings();
  for (const [id, s] of motors) {
    const order = 6 * s.motor!.poles, speed = (s.motor!.casing[0][0] / (order * s.motor!.turns)) * 100, at = (v: number) => line(run(s, v, 1), RATE, orderHz(s, order, v), settled), up = db(at(speed) / at(speed * 0.6));
    found.ok(up >= 6, `${id}: ${up.toFixed(1)} dB at ${speed.toFixed(0)} km/h`);
  }
  found.end();
});

test('H1: a hybrid blends both, and is left with its motor when the engine stops', () => {
  const found = findings();
  for (const v of voices.filter(o => o.engine)) {
    const s = tuneVoice(v), e = s.engine!, revs = e.redline * 0.5, fire = (revs / 60) * (e.firing.length / 2), whine = orderHz(s, 2 * s.motor!.poles, 45);
    const on = renderVoice(s, RATE, 1.5, () => ({ revs, throttle: 0.7, speed: 45, torque: 0.7 })), off = renderVoice(s, RATE, 1.5, () => ({ revs: 0, ignition: false, speed: 45, torque: 0.7 })), from = RATE;
    const drop = db(line(off, RATE, fire, from) / line(on, RATE, fire, from)); found.ok(drop <= -20, `${v.id}: ${drop.toFixed(1)} dB`);
    for (const a of [on, off]) { const near = line(a, RATE, whine, from), beside = Math.max(line(a, RATE, whine * 1.04, from), line(a, RATE, whine * 0.96, from)); found.ok(near > beside * 1.5, `${v.id}: whine ${near} beside ${beside}`); }
  }
  found.end();
});
