// Gives every bus stop on the map its place beside the road and writes public/map/stops.json. Run after build:parking, as a stop keeps off the roadside lots.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpackTerrain, unpackTile } from '../src/game/mapfile.ts';
import { buildNetwork } from '../src/game/network.ts';
import { Boxes } from '../src/game/junctions.ts';
import { bays, type ParkingFile } from '../src/game/parking.ts';
import { pack, type StopFile } from '../src/game/stops.ts';
import { streetStrip } from '../src/game/streets.ts';
import { landOf } from '../src/roads/land.ts';
import { raise, StripIndex } from '../src/roads/strip.ts';
import { Siting } from './stops.ts';
const at = (p: string) => new URL(`../public/${p}`, import.meta.url), open = (p: string) => { const b = gunzipSync(readFileSync(at(p))); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); }, json = (p: string) => JSON.parse(readFileSync(at(p), 'utf8'));
const packed = open('roads/network.bin'), net = buildNetwork(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength) as ArrayBuffer), land = landOf(unpackTerrain(open('map/terrain.bin'))); for (const st of net.strips) raise(st, land);
const parking = json('map/parking.json') as ParkingFile, tiles = new Map((json('map/index.json') as { tiles: string[] }).tiles.map(n => [n, unpackTile(open(`map/${n}.bin`))])), all = new StripIndex([...net.strips, ...[...tiles.values()].flatMap(t => t.streets.map(s => streetStrip(s, land, bays(parking, s.id))))]); all.boxes = new Boxes(); for (const t of tiles.values()) for (const b of t.boxes ?? []) all.boxes.add(b);
const siting = new Siting(all, land, tiles), out: StopFile = {}, many: Record<string, number> = {}; for (const [key, t] of tiles) if (t.stops.length) out[key] = t.stops.map(o => { const p = siting.place(o), k = p?.kind ?? 'none'; many[k] = (many[k] ?? 0) + 1; if (p?.display) many.display = (many.display ?? 0) + 1; return pack(p); });
writeFileSync(at('map/stops.json'), JSON.stringify(out)); console.log(many);
