import { ENGINES, type Engine } from './synth.ts';

/**
 * The engines and motors of the vehicles players can drive, one voice for each. Named after the real unit each is modelled on, for whoever
 * tunes them; games show only made-up names. Cylinders, firing order, size, turbo and fuel are the real unit's. Exhaust length and tone are
 * our own voicing, chosen so that two engines of one size can be told apart: they are not recordings or measurements.
 */

/** What an electric motor sings: hz is its main note at 100 km/h, rising in step with speed; parts are the notes above it, as [multiple, level]. */
export interface Motor { id: string; hz: number; parts: [number, number][]; level: number }
/** An engine, a motor, or in a hybrid both. */
export interface Voice { id: string; engine: Engine | null; motor: Motor | null }

type Layout = 'single' | 'twin' | 'twin180' | 'boxer2' | 'i3' | 'i4' | 'i5' | 'i6' | 'v6';
const even = (n: number) => Array.from({ length: n }, (_, k) => (720 * k) / n);
/** Firing angles and exhaust banks. A parallel twin with both pistons a half turn apart fires unevenly, at 0 and 180 degrees. */
const LAYOUTS: Record<Layout, { name: string; firing: number[]; bank?: number[] }> = {
  single: { name: 'Single', firing: [0] }, twin: { name: 'Parallel twin', firing: even(2) }, twin180: { name: 'Parallel twin, 180-degree crank', firing: [0, 180] }, boxer2: { name: 'Boxer twin', firing: even(2), bank: [0, 1] },
  i3: { name: 'Inline three', firing: even(3) }, i4: { name: 'Inline four', firing: even(4) }, i5: { name: 'Inline five', firing: even(5) }, i6: { name: 'Inline six', firing: even(6) }, v6: { name: 'V6', firing: even(6), bank: [0, 1, 0, 1, 0, 1] },
};
/** A steady number from 0 to 1 for a name. */
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; return ((Math.imul(h, 2246822519) >>> 0) % 100000) / 100000; };
const engine = (id: string, layout: Layout, litres: number, pipe: number, tone = 1, kind: '' | 'turbo' | 'diesel' = ''): Engine => {
  const l = LAYOUTS[layout], bank = l.bank ?? l.firing.map(() => 0);
  return { id, name: `${l.name}, ${litres} litres`, litres, firing: l.firing, bank, pipe: Math.max(...bank) ? [pipe, pipe * 1.08] : [pipe], turbo: kind !== '', diesel: kind === 'diesel', tone, seed: Math.floor(hash(id) * 9973) };
};
const motor = (id: string, hz: number, level: number, ...parts: [number, number][]): Motor => ({ id, hz, level, parts });

/** Motors. The gear and pole counts of the real ones put their notes at different pitches; a hybrid's is smaller and softer than an electric car's. */
const MOTORS = {
  ths: motor('ths', 620, 0.5, [1, 0.6], [2, 0.3], [5, 0.07]), ehev: motor('ehev', 760, 0.5, [1, 0.5], [3, 0.2], [4, 0.1]), epower: motor('epower', 540, 0.75, [1, 0.6], [2, 0.18], [6, 0.08]), gdi: motor('gdi', 820, 0.42, [1, 0.5], [2, 0.35]),
  rear: motor('rear', 690, 0.8, [1, 0.5], [2, 0.32], [3, 0.1], [7, 0.05]), blade: motor('blade', 880, 0.75, [1, 0.6], [2, 0.12], [4, 0.14]), bladeS: motor('bladeS', 960, 0.7, [1, 0.45], [3, 0.4], [5, 0.12]), dual: motor('dual', 790, 0.9, [1, 0.5], [1.06, 0.4], [2, 0.2], [4, 0.08]), bladeM: motor('bladeM', 840, 0.75, [1, 0.5], [3, 0.22], [5, 0.07]),
  kona: motor('kona', 730, 0.75, [1, 0.45], [2, 0.12], [6, 0.3]), van: motor('van', 1010, 0.8, [1, 0.4], [2, 0.45], [4, 0.2]), taycan: motor('taycan', 560, 1, [1, 0.6], [1.5, 0.3], [2, 0.25], [3, 0.12]), hub: motor('hub', 1240, 1, [1, 0.35], [2, 0.3], [3, 0.4]), bushybrid: motor('bushybrid', 700, 0.7, [1, 0.5], [2, 0.3]),
};
const V = (e: Engine | null, m: Motor | null = null): Voice => ({ id: e?.id ?? m!.id, engine: e, motor: m });

export const VOICES: Record<string, Voice> = Object.fromEntries([
  // Small petrol fours and threes
  V(engine('1zr-fae', 'i4', 1.6, 2.15, 1)), V(engine('l15b', 'i4', 1.5, 1.9, 1.05)), V(engine('r16b', 'i4', 1.6, 2.0, 1.03)), V(engine('l15b-turbo', 'i4', 1.5, 2.05, 0.97, 'turbo')), V(engine('l15z', 'i4', 1.5, 1.8, 1.09)), V(engine('smartstream-16', 'i4', 1.6, 2.35, 0.94)), V(engine('gamma-16t', 'i4', 1.6, 2.5, 0.92, 'turbo')),
  V(engine('2nr-fe', 'i4', 1.5, 1.75, 1.08)), V(engine('2nr-ve', 'i4', 1.5, 1.6, 0.9)), V(engine('hr16de', 'i4', 1.6, 1.7, 0.96)), V(engine('b38', 'i3', 1.5, 2.1, 1, 'turbo')), V(engine('2zr-fae', 'i4', 1.8, 2.3, 1.02)),
  // Two litres and up
  V(engine('m20a-fks', 'i4', 2.0, 2.2, 1.07)), V(engine('pe-vps', 'i4', 2.0, 2.65, 1.03)), V(engine('py-vps', 'i4', 2.5, 2.7, 0.99)), V(engine('3zr-fae', 'i4', 2.0, 2.0, 0.95)), V(engine('mr20dd', 'i4', 2.0, 1.95, 0.98)), V(engine('2ar-fe', 'i4', 2.5, 2.4, 0.93)), V(engine('a25a-fks', 'i4', 2.5, 2.55, 1.05)), V(engine('2tr-fe', 'i4', 2.7, 1.9, 0.9)),
  V(engine('m274', 'i4', 2.0, 2.45, 0.95, 'turbo')), V(engine('m254', 'i4', 2.0, 2.6, 0.99, 'turbo')), V(engine('b48', 'i4', 2.0, 2.3, 1.04, 'turbo')), V(engine('b58', 'i6', 3.0, 2.5, 1.02, 'turbo')), V(engine('ecoboost-23', 'i4', 2.3, 2.75, 0.94, 'turbo')), V(engine('lambda-35', 'v6', 3.5, 2.35, 1)),
  // Diesels
  V(engine('om654', 'i4', 2.0, 2.5, 1.06, 'diesel')), V(engine('om654-van', 'i4', 2.0, 3.0, 0.96, 'diesel')), V(engine('smartstream-d22', 'i4', 2.2, 2.7, 1.02, 'diesel')), V(engine('1kd-ftv', 'i4', 3.0, 2.2, 0.98, 'diesel')), V(engine('yd25', 'i4', 2.5, 2.1, 1.05, 'diesel')), V(engine('2gd-ftv', 'i4', 2.4, 2.6, 1.0, 'diesel')), V(engine('1gd-ftv', 'i4', 2.8, 2.65, 0.95, 'diesel')),
  V(engine('4jj3', 'i4', 3.0, 2.85, 1.03, 'diesel')), V(engine('4n16', 'i4', 2.4, 2.75, 1.08, 'diesel')), V(engine('ecoblue-20', 'i4', 2.0, 2.9, 1.0, 'diesel')), V(engine('4jj1', 'i4', 3.0, 2.0, 1.0, 'diesel')), V(engine('n04c', 'i4', 4.0, 2.3, 1.04, 'diesel')), V(engine('n04c-bus', 'i4', 4.0, 2.9, 0.98, 'diesel')), V(engine('4p10', 'i4', 3.0, 2.15, 1.1, 'diesel')), V(engine('4hk1', 'i4', 5.2, 2.6, 0.97, 'diesel')), V(engine('zd30', 'i4', 3.0, 2.45, 0.93, 'diesel')),
  V(engine('6hk1', 'i6', 7.8, 3.1, 1.05, 'diesel')), V(engine('j08e', 'i6', 7.7, 3.3, 1.09, 'diesel')), V(engine('6m60', 'i6', 7.5, 2.95, 1.0, 'diesel')), V(engine('dc13', 'i6', 12.7, 3.6, 1.0, 'diesel')), V(engine('d13', 'i6', 12.8, 3.8, 0.94, 'diesel')), V(engine('6uz1', 'i6', 9.8, 3.4, 1.03, 'diesel')), V(engine('e13c', 'i6', 12.9, 3.5, 1.07, 'diesel')), V(engine('d08', 'i6', 6.9, 3.2, 1.06, 'diesel')),
  V(engine('d9b', 'i6', 9.4, 4.0, 0.97, 'diesel')), V(engine('om906', 'i6', 6.4, 3.7, 1.08, 'diesel')), V(engine('dc9', 'i5', 9.3, 3.9, 1.0, 'diesel')), V(engine('d20', 'i6', 10.5, 4.2, 0.96, 'diesel')), V(engine('isl9', 'i6', 8.9, 4.1, 1.02, 'diesel')), V(engine('isl9-coach', 'i6', 8.9, 3.6, 0.93, 'diesel')),
  // Hybrids: an engine that comes and goes, over a motor
  V(engine('2zr-fxe', 'i4', 1.8, 2.25, 0.98), MOTORS.ths), V(engine('a25a-fxs', 'i4', 2.5, 2.5, 1.03), MOTORS.ths), V(engine('m20a-fxs', 'i4', 2.0, 2.05, 1.1), MOTORS.ths), V(engine('1nz-fxe', 'i4', 1.5, 1.95, 1.04), MOTORS.ths), V(engine('2ar-fxe', 'i4', 2.5, 2.35, 0.9), MOTORS.ths), V(engine('leb-ehev', 'i4', 1.5, 1.85, 1.02), MOTORS.ehev), V(engine('leb-idcd', 'i4', 1.5, 2.0, 1.07), MOTORS.gdi),
  V(engine('lfa', 'i4', 2.0, 2.2, 0.97), MOTORS.ehev), V(engine('hr12de', 'i3', 1.2, 1.7, 1.02), MOTORS.epower), V(engine('kappa-16', 'i4', 1.6, 2.15, 0.96), MOTORS.gdi), V(engine('d5f', 'i4', 4.8, 3.2, 1.0, 'diesel'), MOTORS.bushybrid),
  // Motorcycles
  V(engine('nc42', 'i4', 0.4, 0.95, 0.8)), V(engine('y15', 'single', 0.15, 0.7, 0.62)), V(engine('wave125', 'single', 0.125, 0.65, 0.55)), V(engine('rs150', 'single', 0.15, 0.75, 0.68)), V(engine('bluecore', 'single', 0.155, 0.6, 0.58)), V(engine('esp', 'single', 0.157, 0.62, 0.66)), V(engine('xmax300', 'single', 0.292, 0.72, 0.72)), V(engine('ex400', 'twin180', 0.4, 0.9, 0.78)), V(engine('r1250', 'boxer2', 1.25, 1.1, 0.95)), V(engine('f800', 'twin', 0.8, 1.0, 0.86)),
  // Electric
  ...(['rear', 'blade', 'bladeS', 'dual', 'bladeM', 'kona', 'van', 'taycan', 'hub'] as const).map(m => V(null, MOTORS[m])),
].map(v => [v.id, v]));

/**
 * The voice of one vehicle: its engine and motor, with an exhaust and note of its own, so that two models that share an engine still differ a
 * little, as they do on the road. The same vehicle always sounds the same. id: one of VOICES, or of the plain ENGINES.
 */
export function voiceFor(id: string, vehicle = ''): Voice {
  const v = VOICES[id] ?? (ENGINES[id] && { id, engine: ENGINES[id], motor: null }); if (!v) throw new Error(`No voice called ${id}`); if (!vehicle) return v;
  const a = hash(vehicle), b = hash(`${vehicle}/pipe`);
  return { id: `${id}/${vehicle}`, engine: v.engine && { ...v.engine, tone: (v.engine.tone ?? 1) * (0.96 + 0.08 * a), pipe: v.engine.pipe.map(p => p * (0.92 + 0.16 * b)), seed: (v.engine.seed ?? 0) + Math.floor(a * 7919) }, motor: v.motor && { ...v.motor, hz: v.motor.hz * (0.95 + 0.1 * a) } };
}
