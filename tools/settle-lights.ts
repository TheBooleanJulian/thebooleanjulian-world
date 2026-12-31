// Moves traffic lights that stand on a street, or right at its edge, out to the pavement; everything else in the map squares stays as it is.
// Run after build:junctions, and after any change to where src/game/streets.ts puts a kerb. Usage: npm run settle:lights
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { packTile, unpackTerrain, unpackTile, type Tile } from '../src/game/mapfile.ts';
import { buildNetwork } from '../src/game/network.ts';
import { streetStrip } from '../src/game/streets.ts';
import { landOf } from '../src/roads/land.ts';
import { raise, StripIndex } from '../src/roads/strip.ts';
const at = (p: string) => new URL(`../public/${p}`, import.meta.url), open = (p: string) => { const b = gunzipSync(readFileSync(at(p))); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };
const packed = open('roads/network.bin'), net = buildNetwork(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength) as ArrayBuffer), land = landOf(unpackTerrain(open('map/terrain.bin'))); for (const st of net.strips) raise(st, land);
const names = (JSON.parse(readFileSync(at('map/index.json'), 'utf8')) as { tiles: string[] }).tiles, tiles = new Map<string, Tile>(names.map(n => [n, unpackTile(open(`map/${n}.bin`))])), roads = new StripIndex([...net.strips, ...[...tiles.values()].flatMap(t => t.streets.map(s => streetStrip(s, land)))]);
const on = (x: number, z: number, room: number) => roads.at(x, z, room).filter(h => Math.abs(h.strip.up[h.i] - 1.2) < 1.2); let moved = 0, stuck = 0, far = 0;
for (const [n, t] of tiles) { let any = false; for (const s of t.signals) { const h = on(s.x, s.z, 0.05).find(h => h.strip.street); if (!h) continue; const side = Math.sign(h.lateral) || -1, rx = -h.strip.tz[h.i] * side, rz = h.strip.tx[h.i] * side; let d = 0.2; while (d < 5 && on(s.x + rx * d, s.z + rz * d, 0.5).length) d += 0.2; if (d >= 5) { stuck++; continue; } s.x += rx * d; s.z += rz * d; any = true; moved++; far = Math.max(far, d); }
  if (any) writeFileSync(at(`map/${n}.bin`), gzipSync(packTile(t), { level: 9 })); }
console.log(`${moved} lights moved, by ${far.toFixed(1)} m at most; ${stuck} left where they were, with road all round`);
