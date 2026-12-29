import type { Motor } from '../engines.ts';

/** One pair of gears: teeth on the wheel that drives and on the one it turns. */
export type Stage = [driving: number, driven: number];

/** Everything the model needs to run one motor with its inverter and gears. Plain data, so it can be sent to an audio worklet. */
export interface MotorSpec {
  id: string; seed: number;
  /** Pairs of magnetic poles, slots round the stator, and turns a second at 100 km/h. */
  poles: number; slots: number; turns: number;
  /** Speed at which the voltage runs out and the field has to be weakened, as km/h. */
  base: number;
  /** Switching frequency of the inverter in Hz. */
  carrier: number;
  /** Gears between the motor and the wheels; none for a motor in the wheel. */
  stages: Stage[];
  /** Resonances of the casing: Hz, sharpness, level. */
  casing: [number, number, number][];
  /** Levels of the three sources: force on the stator, switching, gears. */
  mix: { force: number; inverter: number; gears: number };
  /** Loudness against the other motors, from engines.ts. */
  level: number;
}

interface Build { poles: number; slots: number; turns: number; base: number; carrier: number; stages: Stage[]; casing: number[]; mix: [force: number, inverter: number, gears: number] }
const b = (poles: number, slots: number, turns: number, base: number, carrier: number, stages: Stage[], casing: number[], ...mix: Build['mix']): Build =>
  ({ poles, slots, turns, base, carrier, stages, casing, mix });

/**
 * How each motor in engines.ts is built. Pole pairs, slots, ratios and switching frequencies are typical of its kind; where a real unit is
 * known for a different layout (three pole pairs, a gear for each wheel, no gears at all) it has that layout. Casings are our own voicing.
 */
const BUILDS: Record<string, Build> = {
  // Hybrids: a motor inside the gearbox, turning slower than an electric car's and well wrapped up.
  ths: b(4, 48, 92, 45, 5000, [[23, 64], [21, 73]], [780, 1650, 3400], 0.8, 0.35, 0.5),
  ehev: b(4, 48, 108, 60, 6500, [[27, 62], [19, 71]], [860, 1900, 3900], 0.8, 0.3, 0.6),
  epower: b(4, 48, 98, 45, 5000, [[17, 31], [17, 76]], [700, 1500, 3100], 1, 0.5, 0.45),
  gdi: b(8, 24, 60, 40, 8000, [[31, 59], [23, 67]], [940, 2100, 4300], 0.9, 0.35, 0.35),
  bushybrid: b(6, 72, 74, 35, 4000, [[29, 88]], [520, 1250, 2700], 1, 0.6, 0.6),
  // Electric cars and vans.
  rear: b(3, 54, 119, 70, 8000, [[31, 81], [23, 79]], [880, 2050, 4400], 1, 0.3, 0.75),
  blade: b(4, 48, 142, 55, 10000, [[24, 68], [21, 81]], [1020, 2300, 4700], 1, 0.35, 0.9),
  bladeS: b(4, 48, 148, 50, 10000, [[23, 69], [19, 72]], [1150, 2550, 5200], 0.95, 0.4, 0.8),
  dual: b(4, 72, 124, 65, 9000, [[29, 77], [22, 75]], [820, 1850, 3900], 1.1, 0.35, 0.8),
  bladeM: b(4, 48, 136, 60, 8500, [[25, 71], [20, 76]], [930, 2150, 4550], 1, 0.35, 0.8),
  kona: b(4, 72, 126, 55, 8000, [[26, 67], [23, 71]], [980, 1980, 4100], 0.85, 0.35, 1.1),
  van: b(4, 48, 156, 40, 7000, [[19, 63], [17, 69]], [760, 1720, 3600], 1.05, 0.5, 1.2),
  taycan: b(4, 54, 133, 80, 10000, [[33, 79], [27, 91]], [700, 1580, 3500], 1.2, 0.25, 0.9),
  // A scooter's hub motor: many poles, no gears, and nothing round it.
  hub: b(23, 51, 21, 35, 12000, [], [640, 1500, 3300], 1.1, 0.5, 0),
};
/** The notes the motors in engines.ts are written with: a vehicle's own shift from it (voiceFor) becomes a slightly different gearing. */
const NOTES: Record<string, number> = {
  ths: 620, ehev: 760, epower: 540, gdi: 820, rear: 690, blade: 880, bladeS: 960, dual: 790, bladeM: 840, kona: 730, van: 1010, taycan: 560, hub: 1240,
  bushybrid: 700,
};

export function motorSpec(m: Motor): MotorSpec {
  const d = BUILDS[m.id]; if (!d) throw new Error(`No build for motor ${m.id}`);
  return {
    id: m.id, seed: Math.round(m.hz * 8), poles: d.poles, slots: d.slots, turns: (d.turns * m.hz) / NOTES[m.id], base: d.base, carrier: d.carrier, stages: d.stages,
    casing: [[d.casing[0], 5, 1], [d.casing[1], 7, 0.8], [d.casing[2], 6, 0.6]], mix: { force: d.mix[0], inverter: d.mix[1], gears: d.mix[2] }, level: m.level,
  };
}

/** The force orders a motor is heard by, in waves per turn: twice, four, six and twelve times the pole pairs, and the slots (or, where those are the same, twice that). */
export function forceOrders(s: Pick<MotorSpec, 'poles' | 'slots'>): number[] {
  const p = s.poles, own = [2 * p, 4 * p, 6 * p, 12 * p]; return [...own, own.includes(s.slots) ? 24 * p : s.slots];
}
