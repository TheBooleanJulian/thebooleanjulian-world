// Moves a speed camera off the carriageway and onto the verge beside it. Pure geometry in SVY21 metres: e east, n north.
/** How far a camera stands from the edge of the carriageway it watches, in metres. */
export const VERGE = 1.5;

export interface Pt { e: number; n: number }
/** One piece of road: a to b, and half the carriageway's width (lanes x 3.5 m / 2). */
export interface Segment { a: Pt; b: Pt; half: number }

/** The nearest point of s to p, how far p is from it, and which side of the road p stands on (1 or -1 against the normal ne, nn). */
export function closest(p: Pt, s: Segment): { q: Pt; dist: number; side: 1 | -1; ne: number; nn: number } {
  const dx = s.b.e - s.a.e, dn = s.b.n - s.a.n, len2 = dx * dx + dn * dn, len = Math.sqrt(len2) || 1;
  const t = len2 ? Math.max(0, Math.min(1, ((p.e - s.a.e) * dx + (p.n - s.a.n) * dn) / len2)) : 0;
  const q = { e: s.a.e + t * dx, n: s.a.n + t * dn }, ne = -dn / len, nn = dx / len;
  const ve = p.e - q.e, vn = p.n - q.n;
  return { q, dist: Math.hypot(ve, vn), side: ve * ne + vn * nn >= 0 ? 1 : -1, ne, nn };
}

/** Where a camera at p should stand beside s: left alone if it is already off the carriageway, else put on the verge on the side it is on. */
export function toVerge(p: Pt, s: Segment): Pt {
  const c = closest(p, s);
  if (c.dist >= s.half + VERGE) return p;
  const d = s.half + VERGE;
  return { e: c.q.e + c.side * d * c.ne, n: c.q.n + c.side * d * c.nn };
}
