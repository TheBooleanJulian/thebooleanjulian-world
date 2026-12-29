/** One vehicle's voice, run live: its engine, its motor, or both. No browser APIs: the audio worklet, the loops and the tests all use this. */
import type { Voice } from '../engines.ts';
import { pole, soften } from './dsp.ts';
import { EngineSim, type Gains } from './engine-sim.ts';
import { engineSpec, type EngineSpec, type Limits } from './engine-spec.ts';
import { MotorSim } from './motor-sim.ts';
import { motorSpec, type MotorSpec } from './motor-spec.ts';

/** A voice ready to run, as plain data that can be posted to a worklet. */
export interface VoiceSpec { id: string; engine: EngineSpec | null; gains: Gains; motor: MotorSpec | null; motorGain: number }
/** What the vehicle is doing. revs a minute; throttle 0 to 1; ignition; speed in km/h; torque of the motor, -1 full regen to 1 full throttle. */
export interface Controls { revs: number; throttle: number; ignition: boolean; speed: number; torque: number }

/** Average level of an engine at full throttle and 70 % of its redline, and of an electric car's motor pulling hard in town. */
const ENGINE_LEVEL = 0.14, MOTOR_LEVEL = 0.2;

/** Works out a voice's sizes, and runs it for a moment to bring its sources to one level. Takes some milliseconds: not for the audio thread. */
export function tuneVoice(v: Voice, limits?: Limits, rate = 24000): VoiceSpec {
  const engine = v.engine && engineSpec(v.engine, limits), motor = v.motor && motorSpec(v.motor), gains: Gains = { exhaust: 1, intake: 1, block: 1 }; let motorGain = 1;
  if (engine) {
    const sim = new EngineSim(engine, rate), spare = new Float32Array(rate); sim.set(engine.redline * 0.7, 1); sim.jump(); sim.render(spare, 0, rate * 0.6);
    sim.power.fill(0); sim.render(spare, 0, rate * 0.4); const level = (k: number) => 1 / Math.sqrt(sim.power[k] / (rate * 0.4) + 1e-12);
    gains.exhaust = level(0); gains.intake = level(1); gains.block = level(2);
  }
  if (motor) {
    // The average over a pull through town, as a motor's level rises and falls when its tones cross the casing's resonances.
    const sim = new MotorSim(motor, 48000), spare = new Float32Array(48000); let sum = 0;
    for (let v = 25; v <= 65; v += 5) { sim.set(v, 1); sim.jump(); sim.render(spare.fill(0), 0, 9600, 1); for (let i = 4800; i < 9600; i++) sum += spare[i] * spare[i]; }
    motorGain = (MOTOR_LEVEL * motor.level) / Math.sqrt(sum / (9 * 4800));
  }
  return { id: v.id, engine, gains, motor, motorGain };
}

export class VoiceSim {
  readonly engine: EngineSim | null; readonly motor: MotorSim | null; private readonly motorGain: number;
  private readonly raw = new Float32Array(256); private loud = 0.02; private gain = 0.3; private readonly follow: number; private readonly duck: number; private readonly ease: number;
  constructor(spec: VoiceSpec, rate: number) {
    this.engine = spec.engine && new EngineSim(spec.engine, rate, spec.gains); this.motor = spec.motor && new MotorSim(spec.motor, rate); this.motorGain = spec.motorGain;
    this.follow = pole(3, rate); this.duck = pole(14, rate); this.ease = pole(40, rate);
  }
  set(revs: number, throttle: number, ignition: boolean, speed: number, torque: number) { this.engine?.set(revs, throttle, ignition); this.motor?.set(speed, torque); }
  /** Fills n samples of out. Allocates nothing. */
  render(out: Float32Array, start = 0, n = out.length) {
    for (let from = start, end = start + n; from < end; from += 256) this.part(out, from, Math.min(256, end - from));
  }
  private part(out: Float32Array, start: number, n: number) {
    const raw = this.raw; for (let i = 0; i < n; i++) raw[i] = out[start + i] = 0;
    if (this.engine) {
      this.engine.render(raw, 0, n); let loud = this.loud, gain = this.gain;
      for (let i = 0; i < n; i++) {
        // The level control takes away two fifths of the difference between loud and quiet, in decibels. It turns down fast and up slowly.
        const x = raw[i], p = x * x; loud += (p - loud) * (p > loud ? this.duck : this.follow); if ((i & 15) === 0) this.goal = ENGINE_LEVEL * (loud + 2e-4) ** -0.2;
        gain += (this.goal - gain) * this.ease; out[start + i] = x * gain;
      }
      this.loud = loud; this.gain = gain;
    }
    this.motor?.render(out, start, n, this.motorGain);
    for (let i = 0; i < n; i++) out[start + i] = soften(out[start + i]);
  }
  private goal = 0.3;
}

/** Runs a voice without a browser: `at` says what the vehicle does at each moment, looked up 60 times a second as a game would. */
export function renderVoice(spec: VoiceSpec, rate: number, seconds: number, at: (t: number) => Partial<Controls>, sim = new VoiceSim(spec, rate)): Float32Array<ArrayBuffer> {
  const n = Math.round(rate * seconds), out = new Float32Array(n), frame = Math.round(rate / 60);
  for (let i = 0; i < n; i += frame) { const c = at(i / rate); sim.set(c.revs ?? 0, c.throttle ?? 0, c.ignition ?? true, c.speed ?? 0, c.torque ?? 0); sim.render(out, i, Math.min(frame, n - i)); }
  return out;
}
