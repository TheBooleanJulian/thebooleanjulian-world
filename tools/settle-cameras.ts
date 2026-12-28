// Moves any speed or red light camera that stands on the drawn road surface sideways to the verge, using the game's own road network.
// build-cameras.ts gets most of them right from OpenStreetMap lane counts; this pass fixes the rest against the geometry the game draws.
// Run: node --experimental-strip-types tools/settle-cameras.ts   (reads public/roads/network.bin and public/map/cameras.json, rewrites the camera file)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildNetwork } from '../src/game/network.ts';
import { frameAt } from '../src/roads/strip.ts';

/** How far a camera must stand from the carriageway edge, in metres. Matches the verge offset in camera-verge.ts. */
export const VERGE = 1.5;
/** How far the search may move a camera, in metres. */
const REACH = 12, STEP = 0.25;

const packed = gunzipSync(readFileSync(new URL('../public/roads/network.bin', import.meta.url)));
const net = buildNetwork(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength) as ArrayBuffer);
const [sx, sz] = net.shift;

/** Is there drawn carriageway under (x, z) in game coordinates? Strips within their own half width count as road. */
export function onRoad(x: number, z: number): boolean {
  return net.index.at(x, z, 0).some(h => Math.abs(h.lateral) < frameAt(h.strip, h.s).half);
}

/** The nearest-carriageway frame at a point, for the sideways direction. */
function sideways(x: number, z: number) {
  const hits = net.index.at(x, z, 2).filter(h => h.strip.kind === 'carriageway' || h.strip.kind === 'ramp');
  if (!hits.length) return null;
  const h = hits.reduce((a, b) => (Math.abs(b.lateral) < Math.abs(a.lateral) ? b : a));
  const f = frameAt(h.strip, h.s);
  return { f, half: f.half };
}

/** The new position for a camera: the smallest sideways move that clears the carriageway by VERGE, or null if none is found in REACH. */
export function settle(x: number, z: number): { x: number; z: number } | null {
  if (!onRoad(x, z)) return { x, z };
  const fr = sideways(x, z);
  if (!fr) return null;
  for (let d = STEP; d <= REACH; d += STEP) {
    for (const sign of [1, -1]) {
      // Sideways is (-tz, tx) from the road's direction, the same axis the game uses for lateral offsets.
      const px = x + sign * -fr.f.tz * d, pz = z + sign * fr.f.tx * d;
      if (!onRoad(px, pz) && !onRoad(px + sign * -fr.f.tz * (VERGE - 0.01), pz + sign * fr.f.tx * (VERGE - 0.01))) {
        return { x: px + sign * -fr.f.tz * VERGE, z: pz + sign * fr.f.tx * VERGE };
      }
    }
  }
  return null;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('tools/settle-cameras.ts')) {
  const file = new URL('../public/map/cameras.json', import.meta.url);
  const cams = JSON.parse(readFileSync(file, 'utf8')) as [number, number, number, number][];
  let moved = 0, stuck = 0;
  const out = cams.map(([x, z, limit, light]) => {
    const gx = x - sx, gz = z - sz, s = settle(gx, gz);
    if (!s) { stuck++; return [x, z, limit, light] as [number, number, number, number]; }
    if (s.x !== gx || s.z !== gz) moved++;
    return [Math.round((s.x + sx) * 10) / 10, Math.round((s.z + sz) * 10) / 10, limit, light] as [number, number, number, number];
  });
  writeFileSync(file, JSON.stringify(out));
  console.log(`${cams.length} cameras; ${moved} moved to the verge; ${stuck} left where they are (no clear verge found)`);
}
