// How much of real time each simulated voice takes on this computer, on one core: 5 % means 50 ms of work for each second of sound.
// Processor time, so that other programs on a busy computer count for little; "slowest block" is by the clock, so they do count there.
// node --experimental-strip-types --no-warnings tools/bench-sim.ts [sample rate]
import { VOICES, type Voice } from '../src/audio/engines.ts';
import { ENGINES } from '../src/audio/synth.ts';
import { voiceLoop } from '../src/audio/sim/loops.ts';
import { tuneVoice, VoiceSim } from '../src/audio/sim/voice-sim.ts';

const RATE = Number(process.argv[2] ?? 48000), BLOCK = 128, SECONDS = 4;
const all: Voice[] = [...Object.values(VOICES), ...Object.values(ENGINES).map(e => ({ id: e.id, engine: e, motor: null }))];
const rows = all.map(v => {
  const t0 = performance.now(), spec = tuneVoice(v), tune = performance.now() - t0, sim = new VoiceSim(spec, RATE), out = new Float32Array(BLOCK), red = spec.engine?.redline ?? 0;
  // Everything at once and changing: the most any voice has to do. The slowest of the blocks is what decides whether sound breaks up.
  const go = (seconds: number) => { let worst = 0; const from = process.cpuUsage(); for (let i = 0; i < (RATE * seconds) / BLOCK; i++) { const k = (i % 700) / 700, b = performance.now(); sim.set(red * (0.3 + 0.7 * k), k, true, 20 + 80 * k, 1 - 2 * k); sim.render(out); worst = Math.max(worst, performance.now() - b); } return { share: (process.cpuUsage(from).user + process.cpuUsage(from).system) / 1e6 / seconds, worst: worst / ((BLOCK / RATE) * 1000) }; };
  go(1); const best = [go(SECONDS), go(SECONDS)].sort((a, b) => a.share - b.share)[1];
  const l0 = performance.now(); voiceLoop(spec, 24000, { revs: red * 0.5, throttle: 1, speed: 50, torque: 1 }); return { id: v.id, ...best, tune, loop: performance.now() - l0 };
}).sort((a, b) => b.share - a.share);
const pc = (x: number) => `${(x * 100).toFixed(1)} %`;
console.log(`${RATE} Hz, blocks of ${BLOCK}, ${process.arch} Node ${process.version}`); console.log('voice'.padEnd(18), 'real time'.padStart(10), 'slowest block'.padStart(14), 'tuning ms'.padStart(10), 'one loop ms'.padStart(12));
for (const r of rows) console.log(r.id.padEnd(18), pc(r.share).padStart(10), pc(r.worst).padStart(14), r.tune.toFixed(0).padStart(10), r.loop.toFixed(0).padStart(12));
console.log(`\nWorst: ${rows[0].id}, ${pc(rows[0].share)}. Middle: ${pc(rows[rows.length >> 1].share)}. Least: ${pc(rows[rows.length - 1].share)}.`);
