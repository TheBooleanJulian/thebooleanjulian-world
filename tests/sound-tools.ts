/** Measuring instruments for the sound tests: single spectral lines, energy in a band, and clicks. */
const TAU = Math.PI * 2;

/** Strength of one frequency in a stretch of sound, through a Hann window. */
export function line(a: Float32Array, rate: number, hz: number, from = 0, to = a.length): number {
  const n = to - from, w = (TAU * hz) / rate, k = 2 * Math.cos(w); let s1 = 0, s2 = 0;
  for (let i = 0; i < n; i++) { const s = a[from + i] * (0.5 - 0.5 * Math.cos((TAU * i) / n)) + k * s1 - s2; s2 = s1; s1 = s; }
  return (Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - k * s1 * s2)) * 4) / n;
}
/** Where the spectrum peaks near hz, looking `reach` (a share of hz) to each side. */
export function peakNear(a: Float32Array, rate: number, hz: number, reach = 0.02, from = 0, to = a.length): { hz: number; level: number } {
  const step = Math.min((rate / (to - from)) * 0.1, hz * reach * 0.1), side = Math.ceil((hz * reach) / step); let best = { hz: 0, level: -1 };
  for (let k = -side; k <= side; k++) { const f = hz + k * step, level = line(a, rate, f, from, to); if (level > best.level) best = { hz: f, level }; }
  return best;
}
/** Power spectrum averaged over overlapping stretches of `size` samples (a power of two). Bin k is at k * rate / size. */
export function spectrum(a: Float32Array, size = 4096, from = 0): Float64Array {
  const out = new Float64Array(size / 2), re = new Float64Array(size), im = new Float64Array(size); let count = 0;
  for (let at = from; at + size <= a.length; at += size / 2, count++) {
    for (let i = 0; i < size; i++) { re[i] = a[at + i] * (0.5 - 0.5 * Math.cos((TAU * i) / size)); im[i] = 0; }
    for (let i = 1, j = 0; i < size; i++) { let bit = size >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
    for (let len = 2; len <= size; len *= 2) {
      const half = len / 2; for (let k = 0; k < half; k++) {
        const c = Math.cos((TAU * k) / len), s = -Math.sin((TAU * k) / len);
        for (let i = k; i < size; i += len) { const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; }
      }
    }
    for (let k = 0; k < size / 2; k++) out[k] += re[k] * re[k] + im[k] * im[k];
  }
  for (let k = 0; k < size / 2; k++) out[k] /= Math.max(1, count); return out;
}
export function band(s: Float64Array, rate: number, lo: number, hi: number): number { const hz = rate / 2 / s.length; let sum = 0; for (let k = Math.ceil(lo / hz); k < Math.min(s.length, hi / hz); k++) sum += s[k]; return sum; }
export function centroid(s: Float64Array, rate: number, lo: number, hi: number): number { const hz = rate / 2 / s.length; let top = 0, sum = 0; for (let k = Math.ceil(lo / hz); k < Math.min(s.length, hi / hz); k++) { top += s[k] * k * hz; sum += s[k]; } return top / sum; }
/** The sharpest corner in a stretch: a click is one that the steady sound does not have. */
export function sharpest(a: Float32Array, from: number, to: number): number { let top = 0; for (let i = Math.max(2, from); i < Math.min(a.length, to); i++) top = Math.max(top, Math.abs(a[i] - 2 * a[i - 1] + a[i - 2])); return top; }
export const db = (ratio: number) => 20 * Math.log10(Math.max(ratio, 1e-12));
export const rms = (a: Float32Array, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return Math.sqrt(s / (to - from)); };
export const mean = (a: Float32Array, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i]; return s / (to - from); };

/** Gathers what is wrong across many voices, so that one run names them all. */
export function findings() { const wrong: string[] = []; return { ok(good: boolean, what: string) { if (!good) wrong.push(what); }, end() { if (wrong.length) throw new Error(`${wrong.length} wrong:\n${wrong.join('\n')}`); } }; }
