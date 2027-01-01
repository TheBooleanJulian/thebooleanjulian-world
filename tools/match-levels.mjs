// Works out how much louder or quieter each live voice must play to be as loud as its loops, and writes src/audio/sim/levels.ts.
// Both go through the listening page's automatic run (listen/drive.js) and are measured as broadcasters do (ITU-R BS.1770, one channel).
// npm run match:levels           Takes some ten minutes. (Add -- --check to compare with the file instead of writing it)
import { readFileSync, writeFileSync } from 'node:fs';
import { PASSING, plainVoice } from '../dist/audio/carsound.js';
import { VOICES } from '../dist/audio/engines.js';
import { limitsOf } from '../dist/audio/sim/engine-spec.js';
import { voiceLoop } from '../dist/audio/sim/loops.js';
import { renderVoice, tuneVoice } from '../dist/audio/sim/voice-sim.js';
import { engineLoop, ENGINES, mix, motorLoop, motorMix, noiseSource, whineLoop } from '../dist/audio/synth.js';
import { controls, Drive, LENGTH } from '../listen/drive.js';

const OLD = 48000, NEW = 24000, FPS = 60, LOW = 1800, HIGH = 4800;
/** CarSound starts each loop anywhere in it, and two loops at one pitch add up or cancel by chance: some dB either way. So the loops are measured this many times. */
const STARTS = 8;
/** A second-order filter as the Web Audio API defines it. */
const biquad = (b0, b1, b2, a0, a1, a2) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x => { const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
const highpass = (rate, hz, q) => { const w = (2 * Math.PI * hz) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * 10 ** (q / 20)); return biquad((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al); };
const highshelf = (rate, hz, db) => { const A = 10 ** (db / 40), w = (2 * Math.PI * hz) / rate, c = Math.cos(w), s = Math.sin(w) * Math.SQRT2 * Math.sqrt(A); return biquad(A * (A + 1 + (A - 1) * c + s), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - s), A + 1 - (A - 1) * c + s, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - s); };
/** Loudness in LUFS: the mean of 0.4 s stretches, without the silent ones and those more than 10 below the rest. */
function loudness(a, rate) {
  const shelf = highshelf(rate, 1500, 4), high = highpass(rate, 38, -6), k = Float64Array.from(a, x => high(shelf(x))), size = Math.round(rate * 0.4), power = []; for (let i = 0; i + size <= k.length; i += size / 4) { let s = 0; for (let j = 0; j < size; j++) s += k[i + j] ** 2; power.push(s / size); }
  const lufs = p => -0.691 + 10 * Math.log10(p), mean = l => l.reduce((x, y) => x + y, 0) / Math.max(1, l.length), loud = power.filter(p => lufs(p) > -70), floor = lufs(mean(loud)) - 10; return lufs(mean(loud.filter(p => lufs(p) > floor)));
}
/** One loop played at a changing speed and level, both gliding to where they are sent. */
const player = (data, tauRate, tauGain, from) => { const kr = 1 - Math.exp(-1 / (tauRate * OLD)), kg = 1 - Math.exp(-1 / (tauGain * OLD)); let at = from * data.length, rate = 1, gain = 0; return (wantRate, wantGain) => { rate += (wantRate - rate) * kr; gain += (wantGain - gain) * kg; at = (at + rate) % data.length; const i = Math.floor(at), f = at - i; return gain * (data[i] * (1 - f) + data[(i + 1) % data.length] * f); }; };

/** The loops as carsound.ts plays them. whine: the plain electric car's, which follows the revs at a level of its own. */
function renderOld(v, script, whine, rnd, made) {
  const n = OLD * LENGTH, out = new Float32Array(n), frame = OLD / FPS, loops = [], spin = v.motor && !whine && player(made('motor', () => motorLoop(OLD, v.motor.parts)), 0.03, 0.05, rnd()), quiet = whine ? 0.35 : 1, glide = 1 - Math.exp(-1 / (0.04 * OLD));
  if (v.engine || whine) for (const ref of [LOW, HIGH]) for (const load of [0, 1]) loops.push({ ref, load, play: player(made(`${ref} ${load}`, () => (whine ? whineLoop(OLD) : engineLoop(OLD, ref, load, v.engine))), 0.02, 0.04, rnd()) });
  let level = 0, cutoff = 350, y1 = 0, y2 = 0, x1 = 0, x2 = 0, gear = 1, dip = -1;
  for (let i = 0; i < n; i += frame) {
    const s = script(), t = i / OLD, k = spin && motorMix(v.motor.hz, s.speed, Math.max(s.throttle, s.speed > 2 ? 0.35 : 0)), m = mix({ ...s, skid: 0, grounded: 0, scrape: false, covered: false }); if (s.gear !== gear) { dip = t + 0.1; gear = s.gear; }
    const want = m.engine * quiet * Math.min(1, s.rpm / 220) * (t < dip ? 0.35 : 1), al0 = 2 * 10 ** (0.5 / 20);
    cutoff += (m.cutoff - cutoff) * (1 - Math.exp(-1 / (0.04 * FPS))); const w = (2 * Math.PI * cutoff) / OLD, c = Math.cos(w), al = Math.sin(w) / al0, a0 = 1 + al, b = (1 - c) / 2 / a0;
    for (let j = 0; j < frame; j++) {
      let x = 0; for (const l of loops) x += l.play(s.rpm / l.ref, Math.sqrt((l.ref === HIGH ? m.high : 1 - m.high) * (l.load ? m.load : 1 - m.load)));
      const y = b * (x + 2 * x1 + x2) - (-2 * c / a0) * y1 - ((1 - al) / a0) * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; level += (want - level) * glide; out[i + j] = y * level + (spin ? spin(k.rate, k.gain * v.motor.level) : 0);
    }
  }
  return out;
}

/** Starting points from 0 to 1, the same every time. */
const starts = () => { const next = noiseSource(7); return () => next() * 0.5 + 0.5; };
/** Makes each thing once. */
const keep = () => { const all = new Map(); return (id, make) => { if (!all.has(id)) all.set(id, make()); return all.get(id); }; };
const all = [...Object.values(VOICES), ...Object.keys(ENGINES).map(plainVoice), plainVoice('ev')], levels = {};
for (const v of all) {
  const whine = v.id === 'ev', car = whine ? { id: 'ev', engine: ENGINES.i4, motor: null } : v, limits = car.engine ? limitsOf(car.engine) : undefined;
  const script = () => { const d = new Drive(car, limits); let t = 0; return () => { const s = d.run(1 / FPS, t); t += 1 / FPS; if (whine) s.torque = s.brake > 0 ? (s.speed > 1 ? -s.brake : 0) : s.throttle; return s; }; }, kind = new Drive(car, limits).kind, next = script();
  const fresh = renderVoice(tuneVoice(v), NEW, LENGTH, () => controls(next(), kind)), rnd = starts(), made = keep(), before = 10 * Math.log10(Array.from({ length: STARTS }, () => 10 ** (loudness(renderOld(v, script(), whine, rnd, made), OLD) / 10)).reduce((a, b) => a + b) / STARTS), after = loudness(fresh, NEW); let peak = 0; for (const x of fresh) peak = Math.max(peak, Math.abs(x));
  levels[v.id] = Math.round((before - after) * 10) / 10; console.log(v.id.padEnd(18), `loops ${before.toFixed(1)}, live ${after.toFixed(1)} LUFS, so ${levels[v.id].toFixed(1)} dB; peak then ${(peak * 10 ** (levels[v.id] / 20)).toFixed(2)}`);
}
// Passing traffic: the loops it had against those from the simulation, each held steady.
const was = [engineLoop(OLD, 2400, 0.4, ENGINES.i4), engineLoop(OLD, 1300, 0.6, ENGINES.diesel6), whineLoop(OLD)], over = (a, rate) => loudness(Float32Array.from({ length: rate * 3 }, (_, i) => a[i % a.length]), rate);
const hums = PASSING.map(([v, at], k) => Math.round(10 ** ((over(was[k], OLD) - over(voiceLoop(tuneVoice(v), NEW, at), NEW)) / 20) * 1000) / 1000); console.log('passing', hums);

const file = new URL('../src/audio/sim/levels.ts', import.meta.url), rows = Object.entries(levels).map(([id, db]) => `'${id}': ${db}`), lines = []; for (let i = 0; i < rows.length; i += 8) lines.push(`  ${rows.slice(i, i + 8).join(', ')},`);
const text = `/** Made by tools/match-levels.mjs: run it again after a change to the simulation or the loops. */

/** What to add to each live voice, in dB, to make it as loud as its loops over the listening page's automatic run. */
export const LEVELS: Record<string, number> = {
${lines.join('\n')}
};
/** The same for the loops of passing traffic, as gains: petrol, diesel, electric. */
export const HUMS = [${hums.join(', ')}];
`;
if (process.argv.includes('--check')) { const same = readFileSync(file, 'utf8').replaceAll('\r\n', '\n') === text; console.log(same ? 'levels.ts is up to date' : 'levels.ts is out of date'); process.exitCode = same ? 0 : 1; } else writeFileSync(file, text);
