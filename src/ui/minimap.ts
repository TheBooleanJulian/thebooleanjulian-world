import type { Spot } from '../game/checks.ts';
import type { Island, Listener, Square } from '../game/island.ts';
import { ACROSS, LAND, SQUARE } from '../game/mapfile.ts';
import type { Network } from '../game/network.ts';
import { walksOf } from '../game/paths.ts';

const CELL = 1000;
export class Minimap implements Listener {
  private g: CanvasRenderingContext2D;
  private cells = new Map<string, Path2D>();
  private size = 0;
  private canvas: HTMLCanvasElement;
  /** The race route, if there is one. */
  route: Path2D | null = null;
  /** Spots to check, drawn as small pins. */
  checks: Spot[] = [];
  /** Other players. */
  others: Iterable<{ x: number; z: number; name?: string }> = [];
  private ink = '#e8ecff'; private accent = '#19e6ff'; private pin = '#ff2bd6'; private sea = '#14538a'; private green = '#1f6b4a';
  /** island: for the sea beyond the squares that are loaded, and the park connectors. */
  constructor(canvas: HTMLCanvasElement, net: Network, island: Island | null = null) {
    this.island = island;
    this.canvas = canvas; this.g = canvas.getContext('2d')!;
    for (const s of net.strips) for (let i = 0; i < s.n - 1; i += 3) { const j = Math.min(i + 3, s.n - 1), k = `${Math.floor(s.x[i] / CELL)},${Math.floor(s.z[i] / CELL)}`; let p = this.cells.get(k); if (!p) this.cells.set(k, (p = new Path2D())); p.moveTo(s.x[i], s.z[i]); p.lineTo(s.x[j], s.z[j]); }
    const css = getComputedStyle(canvas); this.ink = css.getPropertyValue('--ink-muted').trim() || this.ink; this.accent = css.getPropertyValue('--cyan-ink').trim() || this.accent; this.pin = css.getPropertyValue('--magenta').trim() || this.pin; for (const [name, k] of [['--map-water', 'sea'], ['--map-park', 'green']] as const) { const c = css.getPropertyValue(name).trim(); if (/^#[0-9a-f]{6}$/i.test(c)) this[k] = c; }
    if (island) this.wide = this.picture(island.far.data, island.far.w, island.far.h);
  }
  private streets = new Map<string, [Path2D, Path2D]>();
  private island: Island | null; private walks = new Map<string, Path2D>();
  /** Water and parks in the coarse view of the whole island. The land in the world is drawn from it wherever no square is loaded, and squares that are all sea have no file, so the sea would stop short here without it. */ private wide: HTMLCanvasElement | null = null;
  private picture(cover: Uint8Array, w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas'), tone = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255, 255]; }, wet = tone(this.sea), park = tone(this.green); c.width = w; c.height = h; const g = c.getContext('2d')!, d = g.createImageData(w, h); cover.forEach((v, i) => { if (v === LAND.water) d.data.set(wet, i * 4); else if (v === LAND.park) d.data.set(park, i * 4); }); g.putImageData(d, 0, 0); return c;
  }
  /** Water and parks, a texel for each cell of the map. */
  private seas = new Map<string, HTMLCanvasElement>();
  add(s: Square) {
    if (s.tile.cover.includes(LAND.water) || s.tile.cover.includes(LAND.park)) this.seas.set(s.key, this.picture(s.tile.cover, ACROSS, ACROSS));
    const walks = walksOf(this.island?.paths, s.key); if (walks.length) { const p = new Path2D(); for (const w of walks) w.pts.forEach((q, i) => { if (i) p.lineTo(q[0], q[1]); else p.moveTo(q[0], q[1]); }); this.walks.set(s.key, p); }
    const big = new Path2D(), small = new Path2D(); for (const st of s.tile.streets) { const p = st.rank < 4 ? big : small; st.pts.forEach((q, i) => { if (i) p.lineTo(q[0], q[1]); else p.moveTo(q[0], q[1]); }); } this.streets.set(s.key, [big, small]);
  }
  drop(s: Square) { this.streets.delete(s.key); this.seas.delete(s.key); this.walks.delete(s.key); }
  draw(x: number, z: number, yaw: number) {
    const css = this.canvas.clientWidth, dpr = Math.min(2, devicePixelRatio), size = Math.round(css * dpr);
    if (!size) return; if (size !== this.size) this.canvas.width = this.canvas.height = this.size = size;
    const g = this.g, k = size / 1300, r = size / 2 - 11 * dpr; // about 1.3 km across, car's heading upwards
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, size, size);
    g.translate(size / 2, size * 0.62); g.rotate(yaw); g.scale(k, k); g.translate(-x, -z);
    g.globalAlpha = 0.85; for (const [key, c] of this.seas) { const [a, b] = key.split('_').map(Number); if (Math.hypot(Math.max(0, a * SQUARE - x, x - (a + 1) * SQUARE), Math.max(0, b * SQUARE - z, z - (b + 1) * SQUARE)) < 1400) g.drawImage(c, a * SQUARE, b * SQUARE, SQUARE, SQUARE); }
    if (this.wide) { const f = this.island!.far, R = 1400; for (let a = Math.floor((x - R) / SQUARE); a <= Math.floor((x + R) / SQUARE); a++) for (let b = Math.floor((z - R) / SQUARE); b <= Math.floor((z + R) / SQUARE); b++) { if (this.streets.has(`${a}_${b}`)) continue; g.save(); g.beginPath(); g.rect(a * SQUARE, b * SQUARE, SQUARE, SQUARE); g.clip(); g.drawImage(this.wide, f.x, f.z, f.w * f.step, f.h * f.step); g.beginPath(); g.rect(a * SQUARE, b * SQUARE, SQUARE, SQUARE); g.rect(f.x, f.z, f.w * f.step, f.h * f.step); g.fillStyle = this.sea; g.fill('evenodd'); /* past its edge all is sea, as in the world */ g.restore(); } }
    g.strokeStyle = this.green; g.lineWidth = 9; g.lineJoin = 'round'; for (const p of this.walks.values()) g.stroke(p); g.globalAlpha = 1;
    g.strokeStyle = this.ink; g.lineCap = 'round'; g.globalAlpha = 0.5; for (const [key, [big, small]] of this.streets) { const [a, b] = key.split('_').map(Number); if (Math.hypot(Math.max(0, a * 2000 - x, x - a * 2000 - 2000), Math.max(0, b * 2000 - z, z - b * 2000 - 2000)) > 1400) continue; g.lineWidth = 6; g.stroke(small); g.lineWidth = 11; g.stroke(big); } g.globalAlpha = 1;
    g.lineWidth = 16; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) { const p = this.cells.get(`${a},${b}`); if (p) g.stroke(p); } if (this.route) { g.lineWidth = 22; g.lineJoin = 'round'; g.strokeStyle = this.accent; g.stroke(this.route); }
    g.fillStyle = this.pin; for (const c of this.checks) if (Math.abs(c.x - x) < 900 && Math.abs(c.z - z) < 900) { g.beginPath(); g.arc(c.x, c.z, 34, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = this.pin; for (const o of this.others) if (Math.abs(o.x - x) < 900 && Math.abs(o.z - z) < 900) { g.beginPath(); g.arc(o.x, o.z, 30, 0, Math.PI * 2); g.fill(); }
    // Their names stay upright, so they are written once the turn is undone.
    { const c = Math.cos(yaw), s = Math.sin(yaw); g.setTransform(1, 0, 0, 1, 0, 0); g.font = `600 ${11 * dpr}px 'Chakra Petch', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = 3 * dpr; g.lineJoin = 'round'; g.strokeStyle = 'rgba(5,6,13,.85)'; g.fillStyle = this.pin;
      for (const o of this.others) { if (!o.name || !(Math.abs(o.x - x) < 900 && Math.abs(o.z - z) < 900)) continue; const a = (o.x - x) * k, b = (o.z - z) * k, px = size / 2 + a * c - b * s, py = size * 0.62 + a * s + b * c - 32 * k; if (Math.hypot(px - size / 2, py - size / 2) > size / 2 - 8 * dpr) continue; g.strokeText(o.name, px, py); g.fillText(o.name, px, py); } }
    // North rides round the rim, because the map turns with the car.
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#e8ecff'; g.font = `700 ${13 * dpr}px 'Chakra Petch', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', size / 2 + Math.sin(yaw) * r, size / 2 - Math.cos(yaw) * r);
    g.setTransform(dpr, 0, 0, dpr, size / 2, size * 0.62); g.fillStyle = this.accent; g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.fill();
  }
}
