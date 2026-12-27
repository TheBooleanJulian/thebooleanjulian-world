// Speed and red light cameras from the OpenStreetMap extract: writes public/map/cameras.json as [x, z, limit in km/h or 0, 1 at traffic lights].
// Each camera is moved off the driving lanes onto the verge beside the road it watches (tools/camera-verge.ts).
// Run: npm run build:cameras. Set PBF to use another extract.
import { readFileSync, writeFileSync } from 'node:fs';
import { readPbf } from './pbf.mjs';
import { svy21 } from './svy21.mjs';
import { closest, toVerge, type Pt, type Segment } from './camera-verge.ts';

const at = (p: string) => new URL(p, import.meta.url);
const origin = JSON.parse(readFileSync(at('./roads.config.json'), 'utf8')).origin as { e: number; n: number };
const PBF = process.env.PBF ?? at('../data/source/singapore.osm.pbf');
const LANE = 3.5, ROAD = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential)(_link)?$/;
const inside = (lat: number, lon: number) => !(lat > 1.475 || lat < 1.2 || lon < 103.6 || lon > 104.06);

// Pass 1: the carriageways, and which nodes they use.
const roads: { refs: number[]; half: number }[] = [], wanted = new Set<number>();
readPbf(PBF, { way(_: number, refs: number[], t: Record<string, string>) {
  if (!ROAD.test(t.highway ?? '')) return;
  const lanes = parseInt(t.lanes) || 2;
  roads.push({ refs, half: (lanes * LANE) / 2 }); for (const r of refs) wanted.add(r);
} } as never);

// Pass 2: where those nodes are, and every camera in the box.
const at2 = new Map<number, Pt>(), cams: { e: number; n: number; limit: number; light: 0 | 1 }[] = [];
readPbf(PBF, { node(id: number, lat: number, lon: number, t: Record<string, string> | null) {
  const cam = t?.highway === 'speed_camera' && inside(lat, lon);
  if (!cam && !wanted.has(id)) return;
  const [e, n] = svy21(lat, lon);
  if (wanted.has(id)) at2.set(id, { e, n });
  if (cam) cams.push({ e, n, limit: parseInt(t!.maxspeed) || 0, light: t!.enforcement === 'red_light_camera' ? 1 : 0 });
} } as never);

const segs: Segment[] = [];
for (const r of roads) for (let i = 0; i + 1 < r.refs.length; i++) {
  const a = at2.get(r.refs[i]), b = at2.get(r.refs[i + 1]);
  if (a && b) segs.push({ a, b, half: r.half });
}

const out: [number, number, number, 0 | 1][] = [];
let moved = 0, unmatched = 0;
for (const c of cams) {
  const p = { e: c.e, n: c.n };
  let best: Segment | null = null, bestDist = Infinity;
  for (const s of segs) {
    if (p.e < Math.min(s.a.e, s.b.e) - 40 || p.e > Math.max(s.a.e, s.b.e) + 40) continue;
    if (p.n < Math.min(s.a.n, s.b.n) - 40 || p.n > Math.max(s.a.n, s.b.n) + 40) continue;
    const d = closest(p, s).dist;
    if (d < bestDist) { bestDist = d; best = s; }
  }
  if (!best) { unmatched++; continue; }
  const q = toVerge(p, best);
  if (q !== p) moved++;
  const x = Math.round((q.e - origin.e) * 10) / 10, z = Math.round((origin.n - q.n) * 10) / 10;
  if (out.some(o => o[3] === c.light && Math.hypot(o[0] - x, o[1] - z) < 6)) continue;
  out.push([x, z, c.limit, c.light]);
}
out.sort((a, b) => a[0] - b[0]);
writeFileSync(at('../public/map/cameras.json'), JSON.stringify(out));
console.log(`${out.length} cameras, ${out.filter(o => o[3]).length} at traffic lights; ${moved} moved to the verge${unmatched ? `, ${unmatched} with no road near` : ''}`);
