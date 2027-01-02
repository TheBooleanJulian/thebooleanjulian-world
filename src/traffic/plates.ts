/**
 * Number plates: the prefix on each service's vehicles, the plates made up for them, and the plate a player's own car reads
 * until they choose another. Pure (no DOM, no three.js), so the rules can be tested without a browser.
 */

/** The services whose vehicles carry a prefix on their plates. */
export type ServiceKind = 'army' | 'bus' | 'police' | 'ambulance' | 'fire';

/** The prefix on each service's plates. A plate is the prefix, a space, four digits, a space and one letter: DEF 4175 R. */
export const PREFIX: Record<ServiceKind, string> = { army: 'DEF', bus: 'BUS', police: 'POL', ambulance: 'MED', fire: 'FIR' };

/** What the player's own car reads until they type another plate (the game's name, Straits Run). */
export const DEFAULT_PLATE = 'STR 4175 R';

/** The last character of a plate: no I, N, O, Q, V or W, as on Singapore plates. */
export const LETTERS = 'ABCDEFGHJKLMPRSTUXYZ';

/** The service of each design, by id. Bus designs are found by their group instead (see serviceOf). */
const SERVICE: Record<string, ServiceKind> = {
  'rav-police': 'police', 'kruze-police': 'police', 'imprezza-police': 'police', 'tukson-police': 'police', 'pajyro-police': 'police', 'kruzer-police': 'police', 'hylux-police': 'police', 'sprynter-police': 'police', 'gurka-police': 'police', 'r1250-police': 'police', 'f800-police': 'police',
  fireeng: 'fire', 'pump-ladder': 'fire', cpl60: 'fire', redrhyno: 'fire', redscorpyon: 'fire',
  ambul: 'ambulance', 'f55-ambulance': 'ambulance',
  'everust-ouv': 'army', fivetonner: 'army',
};

/** The service a design belongs to, or undefined for an ordinary car. Every design in the bus group is a bus. */
export function serviceOf(design: { id: string; group: string }): ServiceKind | undefined {
  return SERVICE[design.id] ?? (design.group === 'bus' ? 'bus' : undefined);
}

/** One plate: the prefix, a space, four digits (leading zeros kept), a space and a letter. rnd gives numbers from 0 up to 1, not reaching 1. */
export function plateText(prefix: string, rnd: () => number = Math.random): string {
  const digits = String(Math.floor(rnd() * 10000)).padStart(4, '0');
  const letter = LETTERS[Math.floor(rnd() * LETTERS.length)];
  return `${prefix} ${digits} ${letter}`;
}

/** The plates on one sheet for a service. The same seed gives the same sheet every time, as the traffic sheet does. */
export function sheetPlates(prefix: string, count: number, seed: number): string[] {
  let state = seed;
  const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => plateText(prefix, rnd));
}

/** The traffic sheet's plates: an S, two letters, a space, one to four digits, a space and a letter, made up from the same seed every time. */
export function trafficSheet(count: number, seed: number): string[] {
  let state = seed;
  const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647, pick = () => LETTERS[Math.floor(rnd() * LETTERS.length)];
  return Array.from({ length: count }, () => `S${pick()}${pick()} ${1 + Math.floor(rnd() * 9998)} ${pick()}`);
}

/** The row of a plate sheet a vehicle shows, from its tint and id: each vehicle has its own, and keeps it. The player's own car reads the row after the `count` made-up ones (count itself). */
export function plateSlot(tint: number, id: number, count: number, own = false): number {
  return own ? count : Math.floor(((tint * 7919 + id * 0.618) % 1) * count);
}
