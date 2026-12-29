import type { Engine } from '../synth.ts';
import { clamp, Noise } from './dsp.ts';

/** A length of pipe: metres, square metres, where its walls start to swallow the treble (Hz), and what is left of a wave after one pass. */
export interface PipeSpec { length: number; area: number; loss: number; keep: number }
/** Revs at rest and the most it is allowed, in turns a minute. */
export interface Limits { idle: number; redline: number }

/** Everything the model needs to run one engine, in metres, kilograms, seconds and pascals. Plain data, so it can be sent to an audio worklet. */
export interface EngineSpec extends Limits {
  id: string; seed: number; diesel: boolean; litres: number;
  /** Crank angle of each cylinder's firing over the two turns of a cycle, and the exhaust it breathes into. */
  firing: number[]; bank: number[]; banks: number;
  /** Per cylinder: piston area, crank radius, rod length, smallest volume. */
  piston: number; crank: number; rod: number; clearance: number;
  /** Valve timing in degrees after the firing top dead centre, and the widest opening of each. */
  valves: { evo: number; evc: number; ivo: number; ivc: number; exhaust: number; intake: number };
  /** Widest opening of the throttle, the plenum behind it, and the pressure a turbo adds. */
  throttle: number; plenum: number; boost: number;
  headers: PipeSpec[]; exhaust: PipeSpec[][]; duct: PipeSpec;
  inertia: number; burnSpread: number; burnLength: number;
  /** Resonances of the block: Hz, sharpness, level. */
  block: [number, number, number][];
  /** How much of the exhaust, the intake and the block is heard, once each is brought to the same level. */
  mix: { exhaust: number; intake: number; block: number };
  /** How much a loud wave in the pipes sharpens; how much of the lowest notes the tailpipe lets out; and below what the sound fades (Hz). */
  rasp: number; deep: number; floor: number;
  /** Turbo whistle, 0 for none. */
  whistle: number;
}

/** Idle and redline by kind of engine, as Straits Run sets them; the caller can give the vehicle's own. */
export function limitsOf(e: Engine): Limits {
  if (e.diesel) return e.litres >= 4 ? { idle: 600, redline: 2800 } : { idle: 800, redline: 4600 };
  return e.firing.length <= 2 || e.litres < 0.5 ? { idle: 1300, redline: 9500 } : { idle: 800, redline: 6600 };
}

/** A steady number for an engine that has none of its own. */
const own = (id: string) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return h; };

/** Works out an engine's insides from the little that engines.ts says of it. Sizes follow common practice for its kind, not drawings. */
export function engineSpec(e: Engine, limits: Limits = limitsOf(e)): EngineSpec {
  const n = e.firing.length, seed = Math.floor(e.seed ?? own(e.id)), rnd = new Noise(seed * 31 + n), tone = e.tone ?? 1, diesel = !!e.diesel, bike = limits.redline > 8500;
  const each = (e.litres * 1e-3) / n, squareness = bike ? 1.15 : diesel ? 0.88 : 0.97, bore = Math.cbrt((4 * each * squareness) / Math.PI);
  const piston = (Math.PI * bore * bore) / 4, crank = each / piston / 2, size = Math.cbrt(2 / e.litres), breath = bike ? 1.2 : diesel ? 0.95 : 1;
  const round = (d: number) => (Math.PI * d * d) / 4, wide = Math.sqrt(e.litres / 2 / (Math.max(...e.bank) + 1)), header = clamp(bore * 0.48, 0.02, 0.06);
  // A longer exhaust, as engines.ts gives it, is longer in every part. Slow engines have fatter pipes for their size.
  const tail = clamp(0.052 * (1 + 0.1 * rnd.next()) * wide * (diesel ? 1.15 : 1), 0.024, 0.115), longest = Math.max(...e.pipe);
  const boost = !e.turbo ? 0 : diesel ? 1.2e5 : 0.8e5;
  // Where the silencer sits and how big it is: what tells two exhausts on one engine apart.
  const runner = (bike ? 0.42 : 0.2) * (1 + 0.36 * rnd.next()), cam = 11 * rnd.next(), front = bike ? 0.12 + 0.18 * rnd.part() : 0.29 + 0.26 * rnd.part(), box = 0.12 + 0.18 * rnd.part(), fat = 2 + 0.7 * rnd.part(), end = bike ? 0.12 + 0.08 * rnd.part() : 0.74 - front - box * 0.6;
  return {
    id: e.id, seed, diesel, litres: e.litres, idle: limits.idle, redline: limits.redline, firing: [...e.firing], bank: [...e.bank], banks: Math.max(...e.bank) + 1,
    piston, crank, rod: crank * 3.4, clearance: each / ((diesel ? 16.5 : e.turbo ? 9.8 : bike ? 11.5 : 10.5) - 1),
    valves: { evo: (diesel ? 132 : 126) + cam, evc: bike ? 384 : 374, ivo: bike ? 338 : 346, ivc: bike ? 602 : 588, exhaust: 0.12 * piston * breath, intake: 0.155 * piston * breath },
    throttle: 0.085 * piston * n * breath * Math.max(1, 4 / n) ** 0.5, plenum: clamp(e.litres * (bike ? 1.6 : 1.4) * (1 + 0.25 * rnd.next()), 0.3, 14) * 1e-3, boost,
    headers: e.firing.map((_, k) => {
      const long = e.pipe[e.bank[k] % e.pipe.length] * runner;
      return { length: long / tone * (1 + 0.006 * rnd.next()), area: round(header), loss: 14000, keep: 0.955 };
    }),
    exhaust: Array.from({ length: Math.max(...e.bank) + 1 }, (_, b) => {
      const own = e.pipe[b % e.pipe.length], turbine = e.turbo ? 0.86 : 1; // a turbine takes the edge off every pulse
      return [
        { length: own * front, area: round(tail * 1.08), loss: (e.turbo ? 5200 : 8000) * tone, keep: 0.95 * turbine },
        { length: own * box, area: round(tail * fat), loss: (bike ? 3600 : diesel ? 2200 : 2700) * tone, keep: 0.9 },
        { length: own * end, area: round(tail), loss: 8000 * tone, keep: 0.95 },
      ];
    }),
    duct: { length: (clamp(0.16 * longest, 0.12, 0.65) * (1 + 0.35 * rnd.next())) / tone, area: 0.145 * piston * n * breath * Math.max(1, 4 / n) ** 0.5, loss: 7000, keep: 0.97 },
    inertia: 0.075 * e.litres ** 1.25 * (diesel ? 1.5 : 1) * (bike ? 1.1 : 1) * Math.max(1, 4 / n) ** 0.8 /* few cylinders need a heavier flywheel */, burnSpread: diesel ? 0.035 : bike ? 0.06 : 0.045, burnLength: (bike ? 46 : 52) * (1 + 0.1 * rnd.next()),
    rasp: bike ? 1.7 : diesel ? 1.45 : 0.95, deep: Math.min(1, tail / 0.05), floor: clamp(100 * size, 46, 130),
    block: ([[850, 2.2, 1.2], [1900, 3, 1], [3600, 3, 0.8]] as const).map(([hz, q, level]) => [clamp(hz * size ** 0.7 * tone, 260, 6800) * (1 + 0.06 * rnd.next()), q, level]),
    mix: { exhaust: 1, intake: diesel ? 0.05 : e.turbo ? 0.12 : 0.22, block: diesel ? 0.21 : bike ? 0.24 : 0.2 }, whistle: e.turbo ? (diesel ? 0.02 : 0.012) : 0,
  };
}
