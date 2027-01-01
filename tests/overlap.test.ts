import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLAG } from '../src/game/netfile.ts';
import { buildChunk, chunksOf } from '../src/roads/chunk.ts';
import { stepIn, type Strip } from '../src/roads/strip.ts';
import { island, net } from './helpers.ts';

const isl = island(), name = (st: Strip) => st.street ? `${st.street.name || 'unnamed'} (${st.id})` : st.id;
/** Where the walls a car can hit stand in the lanes of another road that runs beside this one: how far in, and how far in from the edge of their own. */
const inside = () => { const out: { who: string; deep: number; own: number; half: number; wide: boolean }[] = []; for (const ref of chunksOf(net.strips)) { const st = ref.strip, v = buildChunk(ref, isl.all).walls.v; for (let q = 0; q + 11 < v.length; q += 12) { const ax = v[q] + ref.x, az = v[q + 2] + ref.z, bx = v[q + 3] + ref.x, bz = v[q + 5] + ref.z, len = Math.hypot(bx - ax, bz - az); if (len > 12 || len < 0.5) continue;
  const x = (ax + bx) / 2, z = (az + bz) / 2, y = (v[q + 1] + v[q + 4]) / 2 + 0.4, me = isl.all.at(x, z, 0.5).find(h => h.strip === st && Math.abs(h.y - y) < 1); if (!me) continue; for (const h of isl.all.at(x, z)) { const o = h.strip; if (o === st || Math.abs(o.up[h.i] - st.up[me.i]) > 2.6 || Math.abs(o.tx[h.i] * st.tx[me.i] + o.tz[h.i] * st.tz[me.i]) < 0.85 || ((o.x[h.i] - st.x[me.i]) * -st.tz[me.i] + (o.z[h.i] - st.z[me.i]) * st.tx[me.i]) * Math.sign(me.lateral) < st.half[me.i] + 0.3 /* one that lies mostly inside the other has no middle */) continue; out.push({ who: `${name(st)} in ${name(o)} ${x | 0},${z | 0} up ${(o.up[h.i] - st.up[me.i]).toFixed(1)}`, deep: o.half[h.i] - Math.abs(h.lateral), own: st.half[me.i] - Math.abs(me.lateral), half: st.half[me.i], wide: st.kind !== 'ramp' }); } } } return out; };

test('where two roads side by side share ground, the wall between them stands in the middle, not in the lanes of one', () => {
  const all = inside(), bad = all.filter(w => w.deep > 0.6 && w.own < Math.min(w.deep - 1, w.wide ? 0.9 : Math.min(1.7, w.half - 2.9))); assert.ok(all.length > 50, `${all.length}`); 
  // Single pieces where a road starts right beside another, or lies so far into it that a wall in the middle would block a lane.
  const KNOWN = ['CTE>exit 8B in Jalan Toa Payoh', 'PIE-W in Jalan Toa Payoh', 'in>MCE 5 in Keppel Road', 'KPE-S in Jalan Ahmad Ibrahim']; assert.ok(bad.length <= 4); assert.deepEqual(bad.filter(w => !KNOWN.some(k => w.who.startsWith(k))).map(w => `${w.who} ${w.deep.toFixed(1)} against ${w.own.toFixed(1)}`), []);
  const st = net.strips.find(s => s.id === 'SLE>exit 11')!; let most = 0; for (let i = 0; i < st.n; i++) for (const side of [-1, 1]) if (st.flags[i] & (side < 0 ? FLAG.wallL : FLAG.wallR)) most = Math.max(most, stepIn(isl.all, st, i, side)); assert.ok(most > 0.4 && most < 1, `${most}`);
});
test('a wall with no other road beside it stays at the edge, and none steps into the lanes of an expressway', () => { const st = net.strips.find(s => s.id === 'ECP-E')!; for (let i = 0; i < st.n; i++) for (const side of [-1, 1]) { const r = st.half[i] * side, free = !isl.all.at(st.x[i] - st.tz[i] * r, st.z[i] + st.tx[i] * r).some(h => h.strip !== st); assert.ok(free ? stepIn(isl.all, st, i, side) === 0 : stepIn(isl.all, st, i, side) <= 1.2, `${i}`); } });
/** Least height free under what passes over, per pair of roads that cross. */
const low = () => { const by = new Map<string, number>(); for (const st of isl.all.strips) if (st.street) for (let i = 0; i < st.n; i++) for (const u of [-0.8, 0, 0.8]) for (const h of net.index.at(st.x[i] - st.tz[i] * st.half[i] * u, st.z[i] + st.tx[i] * st.half[i] * u)) { const o = h.strip, gap = Math.abs(o.up[h.i] - st.up[i]); if (gap < 2.2 || Math.abs(o.tx[h.i] * st.tx[i] + o.tz[h.i] * st.tz[i]) > 0.86) continue; const k = `${st.street!.name || 'unnamed'} and ${o.id}`; by.set(k, Math.min(by.get(k) ?? 99, gap - 1.2)); } return by; };
test('a lorry fits under every bridge where a street crosses an expressway, but for the few with no room to climb', () => {
  const KNOWN = ['Alexandra Road and AYE>exit 6', 'Chin Swee Road and CTE>exit 1B', 'Chin Swee Road and in>CTE 7', 'Jalan Kukoh and CTE-N', 'Marina Boulevard and AYE-E', 'Portsdown Avenue and AYE-E', 'Tuas West Road and AYE-E', 'unnamed and PIE>exit 38 2', 'unnamed and in>CTE 7'];
  const tight = [...low()].filter(([k]) => !KNOWN.includes(k)).filter(([, g]) => g < 3.5).map(([k, g]) => `${k}: ${g.toFixed(1)}`).sort(); assert.deepEqual(tight, []);
});
