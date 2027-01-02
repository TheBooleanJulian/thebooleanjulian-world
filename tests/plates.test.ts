import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PLATE, LETTERS, PREFIX, plateSlot, plateText, serviceOf, sheetPlates, trafficSheet } from '../src/traffic/plates.ts';
import { DESIGNS } from '../src/traffic/designs.ts';

const FORMAT = /^(DEF|BUS|POL|MED|FIR) \d{4} [A-Z]$/;

test('each service has its prefix: army DEF, bus BUS, police POL, ambulance MED, fire FIR', () => {
  assert.deepEqual(PREFIX, { army: 'DEF', bus: 'BUS', police: 'POL', ambulance: 'MED', fire: 'FIR' });
});

test('a plate reads PREFIX #### L: the prefix, a space, four digits, a space and one letter from the plate alphabet', () => {
  for (const prefix of Object.values(PREFIX)) for (let i = 0; i < 200; i++) {
    const text = plateText(prefix);
    assert.match(text, FORMAT, text);
    assert.ok(LETTERS.includes(text.at(-1)!), text);
  }
});

test('a plate is ten characters long, with eight letters and digits in it, prefix included', () => {
  for (const prefix of Object.values(PREFIX)) {
    const text = plateText(prefix);
    assert.equal(text.length, 10, text);
    assert.equal(text.replace(/ /g, '').length, 8, text);
  }
});

test('digits keep their leading zeros, and the top of the range gives 9999 and the last letter', () => {
  assert.equal(plateText('POL', () => 0), 'POL 0000 A');
  assert.equal(plateText('POL', () => 0.999999), `POL 9999 ${LETTERS.at(-1)}`);
});

test('a service sheet is the same every time for one seed, and every plate on it carries the prefix', () => {
  const first = sheetPlates('FIR', 16, 4175);
  assert.equal(first.length, 16);
  assert.deepEqual(sheetPlates('FIR', 16, 4175), first);
  assert.notDeepEqual(sheetPlates('FIR', 16, 4176), first);
  for (const text of first) assert.match(text, FORMAT, text);
});

test('each service design has its service, and so its prefix', () => {
  const expect: Record<string, string> = {
    'rav-police': 'police', 'r1250-police': 'police', 'f800-police': 'police', fireeng: 'fire', 'pump-ladder': 'fire', cpl60: 'fire', redrhyno: 'fire', redscorpyon: 'fire',
    ambul: 'ambulance', 'f55-ambulance': 'ambulance', 'everust-ouv': 'army', fivetonner: 'army', b12: 'bus', c6: 'bus', lm312: 'bus', k9: 'bus',
  };
  for (const [id, service] of Object.entries(expect)) {
    const design = DESIGNS.find(d => d.id === id);
    assert.ok(design, `no design ${id}`);
    assert.equal(serviceOf(design), service, id);
  }
});

test('every bus design is a bus, and an ordinary car is no service', () => {
  for (const design of DESIGNS.filter(d => d.group === 'bus')) assert.equal(serviceOf(design), 'bus', design.id);
  const aldis = DESIGNS.find(d => d.id === 'aldis');
  assert.ok(aldis, 'no design aldis');
  assert.equal(serviceOf(aldis), undefined);
});

test('the default plate is STR 4175 R, and it fits the limit of eight letters and digits', () => {
  assert.equal(DEFAULT_PLATE, 'STR 4175 R');
  assert.equal(DEFAULT_PLATE.replace(/ /g, '').length, 8);
});

test('the traffic sheet is made up in the S-and-two-letters style, the same every time, and never the player\'s default', () => {
  const sheet = trafficSheet(16, 4175);
  assert.equal(sheet.length, 16);
  assert.deepEqual(trafficSheet(16, 4175), sheet);
  for (let seed = 1; seed <= 300; seed++) for (const text of trafficSheet(16, seed)) {
    const [head, digits, letter] = text.split(' ');
    assert.ok(head.length === 3 && head[0] === 'S' && [...head.slice(1)].every(c => LETTERS.includes(c)), text);
    assert.match(digits, /^[1-9]\d{0,3}$/, text);
    assert.ok(LETTERS.includes(letter), text);
    assert.notEqual(text, DEFAULT_PLATE, `seed ${seed} made the player's plate`);
  }
});

test('each traffic vehicle takes its own plate from the sheet, by its id and tint, and keeps it', () => {
  const sheet = trafficSheet(16, 4175);
  const slots = Array.from({ length: 300 }, (_, id) => plateSlot(0.31, id, 16));
  for (const s of slots) assert.ok(Number.isInteger(s) && s >= 0 && s < 16, String(s));
  assert.deepEqual(Array.from({ length: 300 }, (_, id) => plateSlot(0.31, id, 16)), slots, 'the same vehicle must keep its plate');
  assert.ok(new Set(slots.map(s => sheet[s])).size >= 12, 'vehicles show too few different plates');
  assert.notDeepEqual(Array.from({ length: 300 }, (_, id) => plateSlot(0.72, id, 16)), slots, 'another tint must reshuffle the plates');
});

test('the player\'s own car reads the row after the made-up plates, and no traffic vehicle does', () => {
  for (let id = 0; id < 300; id++) {
    assert.equal(plateSlot(0.31, id, 16, true), 16);
    const slot = plateSlot(0.31, id, 16);
    assert.ok(slot >= 0 && slot < 16, String(slot));
  }
});
