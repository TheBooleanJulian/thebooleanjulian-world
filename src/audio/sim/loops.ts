/** Short loops from the same models as the live sound, for passing traffic and for devices that cannot run it live. */
import { rms, soften } from './dsp.ts';
import { VoiceSim, type Controls, type VoiceSpec } from './voice-sim.ts';

/** Average level of a loop, the same as those of engineLoop() in synth.ts, so one can stand in for the other. */
const LEVEL = 0.24;

/**
 * One seamless loop of a voice held at `at`, about `seconds` long: a whole number of engine cycles, or of turns of the motor's shaft. Play it
 * faster or slower to change the speed a little. Takes as long to make as about three seconds of the live sound, so make it ahead of time.
 */
export function voiceLoop(spec: VoiceSpec, rate: number, at: Partial<Controls>, seconds = 1.1): Float32Array<ArrayBuffer> {
  const { revs = 0, throttle = 0, ignition = true, torque = 0 } = at, perSecond = spec.engine && revs ? revs / 120 : spec.motor ? ((at.speed ?? 0) / 100) * spec.motor.turns : 0;
  if (!perSecond) throw new Error(`Nothing turns in this loop of ${spec.id}`);
  const whole = Math.max(4, Math.round(seconds * perSecond)), n = Math.round((whole / perSecond) * rate), exact = (whole * rate) / n / perSecond; // a hair faster or slower, to end on a sample
  const sim = new VoiceSim(spec, rate), fade = Math.min(n, Math.round(rate * 0.25)), warm = Math.round(rate * 1.6); // until the turbo and the exhaust gas have settled
  if (sim.engine) sim.engine.rigid = true;
  sim.set(revs * exact, throttle, ignition, (at.speed ?? 0) * exact, torque); sim.engine?.jump(); sim.motor?.jump(); sim.render(new Float32Array(warm));
  const raw = new Float32Array(n + fade); sim.render(raw); const out = raw.slice(0, n);
  // What runs on past the end is laid over the start. Both are at the same crank angle, so the beat adds up; only the chance in it changes hands.
  for (let i = 0; i < fade; i++) { const k = i / fade; out[i] = raw[i] * k + raw[n + i] * (1 - k); }
  let mean = 0; for (const x of out) mean += x; mean /= n; for (let i = 0; i < n; i++) out[i] -= mean;
  for (let pass = 0; pass < 5; pass++) { const g = LEVEL / (rms(out) || 1); for (let i = 0; i < n; i++) out[i] = soften(out[i] * g); }
  // Begin at whichever cycle joins its end most smoothly: a knock may fall right on one of the joins.
  const cycle = n / whole; let first = 0, least = Infinity;
  for (let k = 0; k < whole; k++) { const i = Math.round(k * cycle), step = Math.abs(out[i] - out[(i + n - 1) % n]); if (step < least) { least = step; first = i; } }
  const turned = new Float32Array(n); turned.set(out.subarray(first)); turned.set(out.subarray(0, first), n - first); return turned;
}
