// The engine model, measured. The numbers are the plan's expected outcomes (docs/plans/2026-12-29-engine-simulation.md) and were fixed before the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VOICES, type Voice } from '../src/audio/engines.ts';
import { ENGINES } from '../src/audio/synth.ts';
import { renderVoice, tuneVoice, VoiceSim, type VoiceSpec } from '../src/audio/sim/voice-sim.ts';
import { band, centroid, db, line, peakNear, rms, spectrum, findings } from './sound-tools.ts';

const RATE = 24000, all: Voice[] = [...Object.values(VOICES).filter(v => v.engine), ...Object.values(ENGINES).map(e => ({ id: e.id, engine: e, motor: null }))];
/** The engine of each voice on its own: a hybrid's motor is measured in motor-sim.test.ts. */
const specs = new Map<string, VoiceSpec>(all.map(v => [v.id, tuneVoice({ ...v, motor: null })]));
const engineOf = (s: VoiceSpec) => s.engine!, steady = (s: VoiceSpec, share: number, throttle: number, seconds = 2) => renderVoice(s, RATE, seconds, () => ({ revs: engineOf(s).redline * share, throttle }));
const settled = RATE; // the first second is left out
const FULL = new Map<string, Float32Array>(); const full = (s: VoiceSpec, share: number) => { const k = `${s.id}/${share}`; let a = FULL.get(k); if (!a) FULL.set(k, (a = steady(s, share, 1, 2.5))); return a; };
const POINTS = [0.35, 0.6, 0.9];
/** Energy at each half-order up to twice the cylinder count: whole and half multiples of the crank's speed. */
const orders = (a: Float32Array, revs: number, cylinders: number) => Array.from({ length: cylinders * 4 }, (_, k) => line(a, RATE, (revs / 120) * (k + 1), settled) ** 2);
/** Share of that energy on multiples of `every` half-orders. */
const share = (o: number[], every: number) => o.reduce((s, x, k) => s + ((k + 1) % every ? 0 : x), 0) / o.reduce((s, x) => s + x, 0);

test('E1: every engine fires at the rate its cylinders and revs say', () => {
  const found = findings();
  for (const s of specs.values()) for (const at of POINTS) {
    const e = engineOf(s), want = ((e.redline * at) / 60) * (e.firing.length / 2), got = peakNear(full(s, at), RATE, want, 0.015, settled).hz;
    found.ok(Math.abs(got / want - 1) < 0.005, `${s.id} at ${at}: ${got.toFixed(2)} Hz, not ${want.toFixed(2)}`);
  }
  found.end();
});

test('E2: evenly firing engines with one exhaust put their energy on multiples of the firing rate', () => {
  const found = findings();
  for (const s of specs.values()) {
    const e = engineOf(s), n = e.firing.length; if (n < 3 || e.banks > 1) continue;
    for (const at of POINTS) { const k = share(orders(full(s, at), e.redline * at, n), n); found.ok(k >= 0.7, `${s.id} at ${at}: ${(k * 100).toFixed(0)} %`); }
  }
  found.end();
});

test('E3, E4: uneven firing is heard: a 180-degree twin, a cross-plane V8, a flat four with unequal headers', () => {
  const found = findings();
  const at = (id: string, p: number) => { const s = specs.get(id)!, e = engineOf(s); return orders(full(s, p), e.redline * p, e.firing.length); };
  for (const p of POINTS) {
    const o = at('ex400', p), sides = Math.sqrt((o[0] + o[2]) / 2); found.ok(db(Math.sqrt(o[1]) / sides) <= -6, `twin at ${p}: ${db(Math.sqrt(o[1]) / sides).toFixed(1)} dB`);
    for (const [uneven, n, evenly, m] of [['v8', 8, 'i6', 6], ['flat4', 4, 'i4', 4]] as const) { const a = 1 - share(at(uneven, p), n), b = 1 - share(at(evenly, p), m); found.ok(a >= 3 * b, `${uneven} ${a.toFixed(3)} against ${evenly} ${b.toFixed(3)} at ${p}`); }
  }
  found.end();
});

test('E5, E6, E7: more throttle at the same revs is louder and brighter', () => {
  const found = findings();
  for (const s of specs.values()) {
    const a = steady(s, 0.5, 0.15), b = steady(s, 0.5, 1), up = db(rms(b, settled) / rms(a, settled)), p = spectrum(a, 4096, settled), q = spectrum(b, 4096, settled);
    const treble = db(Math.sqrt(band(q, RATE, 1000, RATE / 2) / band(p, RATE, 1000, RATE / 2)));
    found.ok(up >= 3, `${s.id}: ${up.toFixed(1)} dB louder`); found.ok(treble >= 6, `${s.id}: treble ${treble.toFixed(1)} dB up`);
    if (!engineOf(s).diesel) { const k = centroid(q, RATE, 20, 8000) / centroid(p, RATE, 20, 8000); found.ok(k >= 1.1, `${s.id}: centre of the spectrum moves ${k.toFixed(2)} times`); }
  }
  found.end();
});

test('E8: on the overrun nothing burns, and the engine is quieter but still there', () => {
  const found = findings();
  for (const s of specs.values()) {
    const sim = new VoiceSim(s, RATE), revs = engineOf(s).redline * 0.6; renderVoice(s, RATE, 0.5, () => ({ revs }), sim); const burns = sim.engine!.burns, a = renderVoice(s, RATE, 1, () => ({ revs }), sim), b = rms(full(s, 0.6), settled);
    assert.equal(sim.engine!.burns, burns, s.id); found.ok(db(rms(a) / b) <= -6, `${s.id}: ${db(rms(a) / b).toFixed(1)} dB`); found.ok(db(rms(a)) > -60, s.id);
  }
  found.end();
});

/** Spread of the heat of single burns, as a share of their mean, and the mean torque against friction over a second. */
const burnsAt = (s: VoiceSpec, revs: number, throttle: number) => {
  const sim = new VoiceSim(s, RATE), block = new Float32Array(8), heats: number[] = []; renderVoice(s, RATE, 3, () => ({ revs, throttle }), sim); const e = sim.engine!; let torque = 0, seen = e.burns;
  for (let i = 0; i < RATE * 2; i += 8) { sim.render(block); torque += e.torque; if (e.burns !== seen) { seen = e.burns; heats.push(e.heat); } }
  const m = heats.reduce((a, b) => a + b, 0) / heats.length; return { spread: Math.sqrt(heats.reduce((a, b) => a + (b - m) ** 2, 0) / heats.length) / m, net: torque / ((RATE * 2) / 8) / e.drag - 1 };
};
test('E9: at idle the engine finds the air to turn itself over, and burns unevenly', () => {
  const found = findings();
  for (const s of specs.values()) {
    const e = engineOf(s), idle = burnsAt(s, e.idle, 0), wide = burnsAt(s, e.redline * 0.6, 1);
    found.ok(Math.abs(idle.net) <= 0.1, `${s.id}: net torque ${(idle.net * 100).toFixed(0)} % of friction`); found.ok(idle.spread >= 1.5 * wide.spread, `${s.id}: burns spread ${idle.spread.toFixed(3)} at idle, ${wide.spread.toFixed(3)} at full throttle`);
  }
  found.end();
});

test('E10, E11: at the redline petrol engines bounce off the limiter, and diesels run out of fuel', () => {
  const found = findings();
  for (const s of specs.values()) {
    const sim = new VoiceSim(s, RATE), e = sim.engine!, red = engineOf(s).redline, block = new Float32Array(24); renderVoice(s, RATE, 2, () => ({ revs: red, throttle: 1 }), sim); const cuts = e.cuts; let burning = 0, low = red, high = 0, fuel = 0; const steps = (RATE * 2) / 24;
    for (let i = 0; i < steps; i++) { sim.render(block); if (!e.cutting) burning++; low = Math.min(low, e.revs); high = Math.max(high, e.revs); fuel += e.fuel / steps; }
    if (engineOf(s).diesel) { assert.equal(e.cuts, 0, s.id); found.ok(fuel <= 0.7, `${s.id}: ${fuel}`); continue; }
    const rate = (e.cuts - cuts) / 2; found.ok(rate >= 4 && rate <= 25, `${s.id}: ${rate} cuts a second`); found.ok(burning / steps >= 0.1 && burning / steps <= 0.9, `${s.id}: burning ${burning / steps}`); found.ok(low >= red * 0.96 && high <= red * 1.04, `${s.id}: ${low.toFixed(0)} to ${high.toFixed(0)}`);
  }
  found.end();
});

test('G3: a stopped engine is silent', () => {
  const found = findings();
  for (const s of specs.values()) { const a = renderVoice(s, RATE, 2.5, t => (t < 1 ? { revs: engineOf(s).idle } : { revs: 0, ignition: false })); found.ok(db(rms(a, RATE * 2.5 - 2400)) < -70, `${s.id}: ${db(rms(a, RATE * 2.5 - 2400)).toFixed(0)} dB`); }
  found.end();
});
