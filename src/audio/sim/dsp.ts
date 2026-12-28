/** Small parts shared by the engine and the motor model. No browser APIs, and nothing here allocates once it is made. */

export const TAU = Math.PI * 2;
export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
/** How far a one-pole low-pass at hz moves towards its input each sample. */
export const pole = (hz: number, rate: number) => 1 - Math.exp((-TAU * hz) / rate);

/** Even noise from -1 to 1, the same for the same seed. For now and then; sound itself draws its noise in place. */
export class Noise {
  private s: number;
  constructor(seed: number) { this.s = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) | 0 || 1; }
  next(): number { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s; return s / 2147483648; }
  /** From 0 to 1. */
  part(): number { return this.next() * 0.5 + 0.5; }
  /** Bell-shaped, spread about 1. */
  bell(): number { return (this.next() + this.next() + this.next() + this.next()) * 0.866; }
}

/**
 * Resonances side by side, each a band-pass with a peak of its own level. Whoever uses them runs them in place, for each k below n:
 * x = b[k] * input, y = x + z1[k], then z1[k] = z2[k] - a1[k] * y and z2[k] = -x - a2[k] * y; the sound is the sum of every y.
 */
export class Resonators {
  readonly n: number; readonly b: Float64Array; readonly a1: Float64Array; readonly a2: Float64Array; readonly z1: Float64Array; readonly z2: Float64Array;
  constructor(rate: number, modes: readonly (readonly [hz: number, q: number, level: number])[]) {
    const fit = modes.filter(m => m[0] < rate * 0.45), f = () => new Float64Array(fit.length);
    this.n = fit.length; this.b = f(); this.a1 = f(); this.a2 = f(); this.z1 = f(); this.z2 = f();
    fit.forEach(([hz, q, level], k) => {
      const w = (TAU * hz) / rate, al = Math.sin(w) / (2 * q), a0 = 1 + al;
      this.b[k] = (al / a0) * level; this.a1[k] = (-2 * Math.cos(w)) / a0; this.a2[k] = (1 - al) / a0;
    });
  }
}

/** Untouched up to 0.6, then rounded off so that it never reaches 1. */
export function soften(x: number): number {
  const a = x < 0 ? -x : x; if (a <= 0.6) return x;
  const y = 0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38); return x < 0 ? -y : y;
}

/** Root mean square of a stretch of samples. */
export function rms(a: ArrayLike<number>, from = 0, to = a.length): number {
  let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, to - from));
}
