// Counts the pieces of buildings that nothing holds up: npm run check:floating
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { KIND } from '../src/game/cityfile.ts';
import { unpackTerrain, unpackTile } from '../src/game/mapfile.ts';
import { buildNetwork } from '../src/game/network.ts';
import { middleOf } from '../src/game/shapes.ts';
import { landOf } from '../src/roads/land.ts';
import { raise } from '../src/roads/strip.ts';
import { hanging, isBridge, isCanopy, isWheel, OUT } from './floating.ts';
const open = (p: string) => { const b = gunzipSync(readFileSync(new URL(`../public/${p}`, import.meta.url))); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };
const n = open('roads/network.bin'), net = buildNetwork(n.buffer.slice(n.byteOffset, n.byteOffset + n.byteLength) as ArrayBuffer), land = landOf(unpackTerrain(open('map/terrain.bin'))); for (const st of net.strips) raise(st, land);
const tiles = (JSON.parse(readFileSync(new URL('../public/map/index.json', import.meta.url), 'utf8')) as { tiles: string[] }).tiles.map(t => unpackTile(open(`map/${t}.bin`))), all = tiles.flatMap(t => [...t.buildings, ...t.parts ?? []]);
console.time('scan'); const up = hanging(all, land); console.timeEnd('scan');
const real = up.filter(p => p.b.kind !== KIND.canopy), size = (p: typeof up[0]) => Math.round(p.spots.length > 1 ? Math.abs(p.b.ring.reduce((a, _, i, r) => i % 2 ? a : a + r[i] * r[(i + 3) % r.length] - r[(i + 2) % r.length] * r[i + 1], 0) / 2) : 0);
const say = (p: typeof up[0]) => `${middleOf(p.b.ring).map(Math.round).join()} ${size(p)}m2 base ${p.b.base ?? 0} thick ${(p.hi - p.lo).toFixed(1)} gap ${p.gap.toFixed(1)} under ${p.under.toFixed(2)} reach ${p.reach.toFixed(0)}`;
console.log({ all: all.length, parts: tiles.reduce((a, t) => a + (t.parts?.length ?? 0), 0), raised: up.length, canopies: up.length - real.length, loose: real.filter(p => !p.held).length });
const bin = (f: (p: typeof up[0]) => string, l = real) => { const m: Record<string, number> = {}; for (const p of l) { const k = f(p); m[k] = (m[k] ?? 0) + 1; } console.log(Object.fromEntries(Object.entries(m).sort())); };
bin(p => (p.b.base ? 'raised' : 'no base') + (p.held ? '' : ' loose') + (p.gap < 1.6 ? ' <1.6' : p.gap < 3 ? ' <3' : ' high') + (p.hi - p.lo < 1.6 ? ' thin' : ''));
bin(p => `under ${p.under === 0 ? 'none' : p.under < 0.1 ? '<.1' : p.under < 0.25 ? '<.25' : p.under < 0.5 ? '<.5' : p.under < 0.9 ? '<.9' : 'full'} reach ${p.reach < 4 ? 'a<4' : p.reach < 8 ? 'b<8' : p.reach < 15 ? 'c<15' : p.reach < 1e9 ? 'd15+' : 'e none'}`, real.filter(p => p.held));
const top = (l: typeof up, n = 14) => l.sort((a, b) => size(b) - size(a)).slice(0, n).forEach(p => console.log(say(p)));
bin(p => !p.held ? (p.below.length + p.beside.length ? 'NOT HELD: too far from what touches it' : 'NOT HELD: touches nothing') : isWheel(p.b) ? 'wheel' : isCanopy(p) ? 'canopy' : p.reach > OUT ? isBridge(p) ? 'bridge' : 'high deck' : p.under > 0.9 ? 'stands on others' : 'sticks out');
console.log('NOT HELD'); top(real.filter(p => !p.held), 25); console.log('high decks'); top(real.filter(p => p.held && !isCanopy(p) && !isBridge(p) && p.reach > OUT)); console.log('bridges'); top(real.filter(p => p.held && !isCanopy(p) && isBridge(p) && p.reach > OUT)); console.log('stick out most'); real.filter(p => p.held && !isCanopy(p) && p.reach <= OUT).sort((a, b) => b.reach - a.reach).slice(0, 14).forEach(p => console.log(say(p)));
// Give a latitude and longitude to list what hangs within 350 m of there.
if (process.argv[3]) { const { svy21 } = await import('./svy21.mjs'), o = JSON.parse(readFileSync(new URL('./roads.config.json', import.meta.url), 'utf8')).origin, [e, no] = svy21(Number(process.argv[2]), Number(process.argv[3])), x = e - o.e - net.shift[0], z = o.n - no - net.shift[1]; console.log('near', Math.round(x), Math.round(z)); for (const p of real) { const [a, b] = middleOf(p.b.ring); if (Math.hypot(a - x, b - z) < 350) console.log(say(p), p.held ? '' : 'LOOSE'); } }
