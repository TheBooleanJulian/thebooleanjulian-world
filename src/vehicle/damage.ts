/**
 * Damage to the player's car, by corner: front left, front right, rear left, rear right, each from 0 (as new) to 1 (wrecked).
 * A knock at the front costs engine power and adds drag; a bent corner loses grip at that wheel; a front corner bent more on one
 * side pulls the car that way. Our own simple model, tuned to feel right rather than measured.
 */
type V = { x: number; y: number; z: number };
export interface Impact { point: V; dir: V; depth: number; severity: number }

/** Below this change in speed within one physics step (metres per second), a knock does no harm: kerbs, joints, a light brush. */
export const HARMLESS = 0.6;

/** A knock at an end this hard (change of speed in m/s, about 25 km/h) tears its bumper off; so does a lighter one once the end is badly crushed. */
export const BUMPER_OFF = 7;
/** A part gives way to a hard enough knock, or to a lighter one once the part is at least this crushed. */
export const CRUSHED = 0.4;
export const tearsAt = (dv: number, crush: number, hard: number, light: number) => dv >= hard || (dv >= light && crush >= CRUSHED);
export const tears = (dv: number, crush: number) => tearsAt(dv, crush, BUMPER_OFF, 3);

/** Door mirrors: a side knock this hard (about 16 km/h) snaps that mirror off, or a lighter one (2.5 m/s) once its flank is crushed. */
export const MIRROR_OFF = 4.5, MIRROR_TEAR = 2.5;
/** Bonnet and boot lid: an end knock this hard (about 20 km/h) springs the lid, or a lighter one (3.5 m/s) once that end is crushed. */
export const PANEL_OFF = 5.5, PANEL_TEAR = 3.5;
/** Wheels: a knock this hard (about 32 km/h) on a corner tears its wheel loose, or a lighter one (5 m/s) once that corner is crushed. */
export const WHEEL_OFF = 9, WHEEL_TEAR = 5;
/** Share of its grip a wheel torn loose still gives, front and rear. Never nothing: a head-on hit tears both front wheels, and a front-wheel-drive car would then neither pull nor steer. The rear keeps more, or a wreck swings round and slides sideways in every bend. */
export const LIMP = [0.6, 0.9] as const;

/** Destructible parts beyond the four corners and the bumpers. */
export interface Parts {
  /** Door mirrors: [left, right], true once snapped off. */
  mirrors: [boolean, boolean];
  /** Bonnet and boot lid: true once sprung loose. */
  bonnet: boolean; boot: boolean;
  /** Wheels torn loose: fl, fr, rl, rr. */
  wheels: [boolean, boolean, boolean, boolean];
}
export const freshParts = (): Parts => ({ mirrors: [false, false], bonnet: false, boot: false, wheels: [false, false, false, false] });

/** The warning lamps on the instrument cluster that damage can light, each with its colour on a real car: amber to see to soon, red to stop. */
export const LAMPS = ['engine', 'temp', 'oil', 'battery', 'abs', 'steering', 'tyre', 'airbag'] as const;
export type Lamp = typeof LAMPS[number];
export const LAMP_RED: Record<Lamp, boolean> = { engine: false, temp: true, oil: true, battery: true, abs: false, steering: false, tyre: false, airbag: true };
/** A hit this hard (change of speed in m/s, about 20 km/h) sets off the airbags. */
export const AIRBAG = 5.5;

export class Damage {
  /** fl, fr, rl, rr */
  readonly zones = [0, 0, 0, 0];
  /** Mirrors, bonnet, boot lid and wheels: parts that can come loose beyond the corners. */
  readonly parts: Parts = freshParts();
  /** The hardest single knock so far, as change of speed in m/s. */
  hardest = 0;
  /** Called with each impact that dents the car. */
  onImpact: (i: Impact) => void = () => {};

  get front() { return (this.zones[0] + this.zones[1]) / 2; }
  get rear() { return (this.zones[2] + this.zones[3]) / 2; }
  get total() { return this.zones.reduce((a, b) => a + b, 0) / 4; }
  /** Share of the engine's pull that is left. */
  power() { return 1 - 0.45 * this.front ** 1.2; }
  /** Share of a wheel's grip that is left; wheels are numbered as the zones. A wheel torn loose limps along (LIMP). */
  grip(i: number) { return (this.parts.wheels[i] ? LIMP[i < 2 ? 0 : 1] : 1) * (1 - 0.15 * this.zones[i]); }
  /** Steering offset in radians: a bent front corner pulls towards its side (right is positive). */
  pull() { return (this.zones[1] - this.zones[0]) * 0.035; }
  /** Extra drag from a crumpled front. */
  drag() { return 1 + 0.35 * this.front; }
  clear() { this.zones.fill(0); this.hardest = 0; this.parts.mirrors.fill(false); this.parts.wheels.fill(false); this.parts.bonnet = this.parts.boot = false; }
  /**
   * Which warning lamps are lit. A crushed front reaches the engine bay in turn: first the engine's sensors (check engine), then the
   * radiator (temperature), the alternator and battery, and last the sump (oil pressure). A bent corner upsets the wheel speed sensors
   * (ABS) and the tyre pressure, a front bent more on one side the power steering, and a hard enough knock the airbags.
   */
  lamps(): Record<Lamp, boolean> {
    const f = this.front, worst = Math.max(...this.zones);
    return { engine: f >= 0.3, temp: f >= 0.55, battery: f >= 0.7, oil: f >= 0.85, abs: worst >= 0.45, steering: Math.abs(this.zones[1] - this.zones[0]) >= 0.25 || f >= 0.75, tyre: worst >= 0.35, airbag: this.hardest >= AIRBAG };
  }
  /** How hard the engine bay smokes, 0 to 1: steam from the radiator first, then oil smoke as it gets worse. */
  smoke() { return Math.max(0, Math.min(1, (this.front - 0.4) / 0.5)); }

  /**
   * A change of velocity in one step, in the car's own axes (-z forward, +x right), and the car's half width and half length.
   * The knock came from the side opposite to where it pushed the car. Returns where the body dents, if it does.
   */
  hit(dvx: number, dvz: number, halfW: number, halfL: number, low: number): Impact | null {
    const dv = Math.hypot(dvx, dvz), severity = dv - HARMLESS; if (severity <= 0) return null; this.hardest = Math.max(this.hardest, dv);
    const ix = -dvx / dv, iz = -dvz / dv, front = Math.max(0, -iz), rear = Math.max(0, iz), left = Math.max(0, -ix), right = Math.max(0, ix);
    const share = [front + left, front + right, rear + left, rear + right], sum = share.reduce((a, b) => a + b, 0) || 1, amount = 0.005 * severity * severity;
    share.forEach((w, k) => { this.zones[k] = Math.min(1, this.zones[k] + (amount * w) / sum * 2); });
    const p = this.parts, leftCrush = (this.zones[0] + this.zones[2]) / 2, rightCrush = (this.zones[1] + this.zones[3]) / 2;
    if (left >= 0.45 && tearsAt(dv, leftCrush, MIRROR_OFF, MIRROR_TEAR)) p.mirrors[0] = true;
    if (right >= 0.45 && tearsAt(dv, rightCrush, MIRROR_OFF, MIRROR_TEAR)) p.mirrors[1] = true;
    if (front >= 0.45 && tearsAt(dv, this.front, PANEL_OFF, PANEL_TEAR)) p.bonnet = true;
    if (rear >= 0.45 && tearsAt(dv, this.rear, PANEL_OFF, PANEL_TEAR)) p.boot = true;
    [0, 1, 2, 3].forEach(k => {
      const cx = k % 2 ? 1 : -1, cz = k < 2 ? -1 : 1;
      if ((ix * cx + iz * cz) / Math.SQRT2 > 0.45 && tearsAt(dv, this.zones[k], WHEEL_OFF, WHEEL_TEAR)) p.wheels[k] = true;
    });
    const t = Math.min(halfW / Math.max(Math.abs(ix), 1e-6), halfL / Math.max(Math.abs(iz), 1e-6)), impact: Impact = { point: { x: ix * t, y: low, z: iz * t }, dir: { x: -ix, y: 0, z: -iz }, depth: Math.min(0.12, 0.014 * severity), severity };
    this.onImpact(impact); return impact;
  }
}
