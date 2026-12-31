/** Something a game wants marked on both maps. */
export interface MapPoi { x: number; z: number; kind: 'garage' }
/** A route to a place, as a path in map metres. */
export interface MapRoute { path: Path2D; x: number; z: number }

/** A small garage badge, centred on (x, y) in canvas units. */
export function drawGarage(g: CanvasRenderingContext2D, x: number, y: number, size: number, accent: string, surface: string, ink: string, outline: string) {
  const s = size / 22;
  g.save(); g.translate(x, y);
  g.beginPath(); g.roundRect(-11 * s, -11 * s, 22 * s, 22 * s, 5 * s); g.fillStyle = surface; g.fill(); g.lineWidth = 2 * s; g.strokeStyle = outline; g.stroke();
  g.lineJoin = g.lineCap = 'round'; g.lineWidth = 2 * s; g.strokeStyle = accent;
  g.beginPath(); g.moveTo(-6.5 * s, 6 * s); g.lineTo(-6.5 * s, -1 * s); g.lineTo(0, -6.5 * s); g.lineTo(6.5 * s, -1 * s); g.lineTo(6.5 * s, 6 * s); g.stroke();
  g.beginPath(); g.moveTo(-3.6 * s, 6 * s); g.lineTo(-3.6 * s, 1.2 * s); g.lineTo(3.6 * s, 1.2 * s); g.lineTo(3.6 * s, 6 * s); g.stroke();
  g.beginPath(); g.moveTo(-3.2 * s, 3.2 * s); g.lineTo(3.2 * s, 3.2 * s); g.strokeStyle = ink; g.lineWidth = 1.4 * s; g.stroke();
  g.restore();
}

/** A destination flag on a stem, centred on (x, y) in canvas units. */
export function drawDestination(g: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, outline: string) {
  const s = size / 22;
  g.save(); g.translate(x, y); g.lineJoin = g.lineCap = 'round';
  g.fillStyle = color; g.strokeStyle = outline; g.lineWidth = 3 * s;
  g.beginPath(); g.moveTo(-5 * s, 9 * s); g.lineTo(-5 * s, -9 * s); g.stroke();
  g.beginPath(); g.moveTo(-5 * s, -10 * s); g.lineTo(8 * s, -5 * s); g.lineTo(-5 * s, 0); g.closePath(); g.stroke(); g.fill();
  g.beginPath(); g.arc(-5 * s, 9 * s, 2.6 * s, 0, Math.PI * 2); g.fill(); g.stroke();
  g.restore();
}

/** Where to draw a marker on the round minimap: its own place, or on the rim in its direction when it is out of view. */
export function rimPoint(x: number, y: number, cx: number, cy: number, radius: number): [number, number] {
  const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
  return d <= radius ? [x, y] : [cx + (dx / d) * radius, cy + (dy / d) * radius];
}

/** Slides a marker round the middle (c, c) until it is `gap` from the N at (nx, ny), so neither covers the other. */
export function clearOf(x: number, y: number, nx: number, ny: number, c: number, gap: number): [number, number] {
  if (Math.hypot(x - nx, y - ny) >= gap) return [x, y];
  const r = Math.hypot(nx - c, ny - c) || 1, n = Math.atan2(ny - c, nx - c), side = Math.sin(Math.atan2(y - c, x - c) - n) < 0 ? -1 : 1, a = n + side * 2 * Math.asin(Math.min(1, gap / (2 * r)));
  return [c + Math.cos(a) * r, c + Math.sin(a) * r];
}
