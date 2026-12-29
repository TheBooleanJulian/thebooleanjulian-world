/**
 * An electric motor with its inverter and gears. The angle of the shaft drives every tone, so all of them track the speed exactly; how strong
 * each one is comes from the torque. They leave through the casing, whose resonances stay put while the tones sweep through them.
 */
import { clamp, Noise, pole, Resonators, TAU } from './dsp.ts';
import { forceOrders, type MotorSpec } from './motor-spec.ts';

const SLOW = 16, ORDERS = 5;
/**
 * The pull across the air gap goes with the square of the field, and the field is the magnets' plus the windings'. For each force order: the
 * magnets alone (there without torque), magnets times windings (changes sign when the motor brakes), windings alone.
 */
const PULL = {
  magnets: Float64Array.of(0.1, 0.04, 0.08, 0.09, 0.04), cross: Float64Array.of(0.5, 0.3, 0.75, 0.42, 0.2), windings: Float64Array.of(0.1, 0.14, 0.2, 0.08, 0.05),
};

export class MotorSim {
  readonly spec: MotorSpec;
  /** What it is doing: turns a second, and torque as a share of the most it has (negative while braking). */
  turns = 0; torque = 0;
  private readonly rate: number; private seed: number; private readonly casing: Resonators; private readonly orders: number[];
  private wantTurns = 0; private wantTorque = 0; private count = 0; private asleep = true;
  /** Angles of the motor's shaft, the shaft between the gears, and the inverter's carrier. */
  private shaft = 0; private middle = 0; private carrier = 0; private gravel = 0;
  // Strength of each order as a sine and a cosine part; then the inverter's four groups; then two stages of gears. Goals beside them.
  private readonly now = new Float64Array(ORDERS * 2 + 6); private readonly goal = new Float64Array(ORDERS * 2 + 6);
  private readonly weight = new Float64Array(11);
  private readonly along: Float64Array; private readonly across: Float64Array; private readonly flank: Float64Array;
  /** Teeth met for each turn of the motor, at each stage. */
  private readonly teeth: Float64Array;

  constructor(spec: MotorSpec, rate: number) {
    this.spec = spec; this.rate = rate; this.seed = (spec.seed * 2 + 1) | 0; this.casing = new Resonators(rate, spec.casing); this.orders = forceOrders(spec);
    const rnd = new Noise(spec.seed * 3 + 1);
    // The windings' field stands at an angle to the magnets': less than a right angle pulling, more than one braking.
    const lag = Array.from({ length: ORDERS }, () => 0.7 + 0.35 * rnd.next()); this.along = Float64Array.from(lag, Math.cos); this.across = Float64Array.from(lag, Math.sin);
    // Braking presses on the other side of the teeth, which is never cut quite the same.
    this.flank = Float64Array.from([0, 1], () => (rnd.next() > 0 ? 1.5 : 0.6) + 0.1 * rnd.next());
    const [first, second] = spec.stages; this.teeth = Float64Array.of(first ? first[0] : 0, second ? (second[0] * first[0]) / first[1] : 0);
  }

  /** speed in km/h; torque -1 (full regen) to 1 (full throttle), of what the motor has at that speed. */
  set(speed: number, torque: number) { this.wantTurns = (Math.abs(speed) / 100) * this.spec.turns; this.wantTorque = clamp(torque, -1, 1); if (this.wantTurns > 0.02 || Math.abs(torque) > 0.005) this.asleep = false; }
  jump() { this.turns = this.wantTurns; }

  private look() {
    const s = this.spec, f = this.turns, kmh = (f / s.turns) * 100, fast = kmh / s.base, w = this.weight, g = this.goal, at = ORDERS * 2, fc = s.carrier, fe = s.poles * f;
    const { magnets, cross, windings } = PULL;
    // The frequency of every tone, turned into its weight: a casing hardly moves the air at low notes, and nothing may pass half the sample rate.
    for (let k = 0; k < ORDERS; k++) w[k] = this.orders[k] * f;
    w[5] = fc + fe; w[6] = fc + 3 * fe; w[7] = 2 * fc; w[8] = 2 * (fc + fe); w[9] = this.teeth[0] * f; w[10] = this.teeth[1] * f;
    for (let k = 0; k < 11; k++) { const t = clamp((w[k] / this.rate - 0.38) / 0.07, 0, 1); w[k] = (w[k] / (w[k] + 420)) * (1 - t * t * (3 - 2 * t)); }
    // Above its base speed the inverter runs out of volts: torque falls away, and current goes into weakening the field instead.
    const have = this.wantTorque * (fast > 1 ? 1 / fast : 1), pull = Math.abs(have), weak = 0.3 * clamp((fast - 1) / 1.2, 0, 1); this.torque = have;
    for (let k = 0; k < ORDERS; k++) {
      const force = w[k] * s.mix.force; g[k * 2] = force * (magnets[k] * (1 - weak) + cross[k] * have * this.along[k] + windings[k] * (have * have + weak));
      g[k * 2 + 1] = force * cross[k] * have * this.across[k];
    }
    // Switching ripples the current even when it is small. The faster the motor turns, the fuller the wave and the stronger the sidebands.
    const on = Math.max(clamp(kmh / 3, 0, 1), clamp(Math.abs(this.wantTorque) * 20, 0, 1) * 0.4), deep = clamp(0.15 + 0.85 * fast, 0, 1), i = 0.12 * s.mix.inverter * on * (0.25 + 0.75 * pull);
    g[at] = i * deep * w[5]; g[at + 1] = i * 0.5 * deep * deep * w[6]; g[at + 2] = i * 0.7 * (1 - 0.5 * deep) * w[7]; g[at + 3] = i * 0.6 * deep * w[8];
    const teeth = 0.34 * s.mix.gears; for (let k = 0; k < 2; k++) g[at + 4 + k] = teeth * (k ? 0.7 : 1) * w[9 + k] * (0.1 + pull * (have < 0 ? this.flank[k] : 1));
  }

  /** Adds n samples to out, from `start`, `gain` times as loud. */
  render(out: Float32Array, start: number, n: number, gain: number) {
    if (this.asleep) return;
    const s = this.spec, rate = this.rate, now = this.now, goal = this.goal, [h0, h1, h2, h3, h4] = this.orders, at = ORDERS * 2, glide = pole(10, rate), ease = pole(22, rate), rough = pole(1800, rate);
    const first = s.stages[0], second = s.stages[1], z1 = first ? first[0] : 0, z2 = second ? second[0] : 0, down = first ? first[0] / first[1] : 0, p = s.poles, ring = this.casing; let { shaft: a, middle: m, carrier: c, turns, gravel, seed } = this, peak = 0;
    for (let i = 0; i < n; i++) {
      if (--this.count <= 0) { this.count = SLOW; this.turns = turns; this.look(); }
      turns += (this.wantTurns - turns) * glide; const step = (TAU * turns) / rate;
      a += step; if (a > TAU) a -= TAU; m += step * down; if (m > TAU) m -= TAU; c += (TAU * s.carrier) / rate; if (c > TAU) c -= TAU;
      for (let k = 0; k < at + 6; k++) now[k] += (goal[k] - now[k]) * ease;
      let x = now[0] * Math.sin(h0 * a) + now[1] * Math.cos(h0 * a) + now[2] * Math.sin(h1 * a) + now[3] * Math.cos(h1 * a) + now[4] * Math.sin(h2 * a) + now[5] * Math.cos(h2 * a);
      x += now[6] * Math.sin(h3 * a) + now[7] * Math.cos(h3 * a) + now[8] * Math.sin(h4 * a) + now[9] * Math.cos(h4 * a);
      const e = p * a; x += (now[at] * Math.cos(e) + now[at + 1] * Math.cos(3 * e)) * 2 * Math.sin(c) + (now[at + 2] + now[at + 3] * 2 * Math.cos(2 * e)) * Math.sin(2 * c);
      // Teeth meeting, a little harder once a turn because no gear runs perfectly true.
      if (z1) x += now[at + 4] * (1 + 0.22 * Math.sin(a)) * (Math.sin(z1 * a) + 0.35 * Math.sin(2 * z1 * a)) + now[at + 5] * (1 + 0.22 * Math.sin(m)) * (Math.sin(z2 * m) + 0.35 * Math.sin(2 * z2 * m));
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; gravel += rough * (seed / 2147483648 - gravel); x += gravel * 0.05 * (now[at + 4] + 0.1 * now[4]);
      let rung = 0.35 * x; for (let k = 0; k < ring.n; k++) { const u = ring.b[k] * x, o = u + ring.z1[k]; ring.z1[k] = ring.z2[k] - ring.a1[k] * o; ring.z2[k] = -u - ring.a2[k] * o; rung += o; }
      const y = rung * gain; out[start + i] += y; const l = y < 0 ? -y : y; if (l > peak) peak = l;
    }
    this.shaft = a; this.middle = m; this.carrier = c; this.turns = turns; this.gravel = gravel; this.seed = seed;
    if (this.wantTurns < 0.02 && this.wantTorque === 0 && peak < 1e-6) this.asleep = true;
  }
}
