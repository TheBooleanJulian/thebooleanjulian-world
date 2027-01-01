/**
 * Steering by tilting the phone like a steering wheel. The phone reports which way is down; the angle of that direction within the screen is
 * how far the "wheel" is turned, whichever way up the phone is held.
 */
/** x and y: the way down along the phone's own right and top edges; screen: how far the picture is turned (0, 90, 180 or 270). Returns degrees, right positive, or null while the phone lies too flat to tell. */
function angleOf(x: number, y: number, screen: number): number | null {
  const t = (screen * Math.PI) / 180, right = x * Math.cos(t) - y * Math.sin(t), up = x * Math.sin(t) + y * Math.cos(t); if (Math.hypot(right, up) < 0.26) return null;
  return (Math.atan2(right, -up) * 180) / Math.PI;
}
/** beta and gamma: the phone's tilt in degrees, as the browser gives them. */
export function wheelAngle(beta: number, gamma: number, screen: number): number | null {
  const R = Math.PI / 180, b = beta * R, g = gamma * R; return angleOf(Math.cos(b) * Math.sin(g), -Math.sin(b), screen);
}
/** The same from the accelerometer, for a phone without a gyroscope. What it feels at rest points up; Apple's devices give it the other way round. */
export function weightAngle(x: number, y: number, z: number, screen: number, apple = false): number | null {
  const g = Math.hypot(x, y, z) * (apple ? 1 : -1); return Math.abs(g) < 1 ? null : angleOf(x / g, y / g, screen);
}/** From an angle to steering, -1 to 1: nothing within 2 degrees of level, all of it by 32 degrees at normal sensitivity, gentle near the middle. */
export function tiltSteer(angle: number, sensitivity = 1): number { const a = Math.min(1, Math.max(0, (Math.abs(angle) - 2) / (30 / sensitivity))); return Math.sign(angle) * a ** 1.25; }

type Asks = { requestPermission?: () => Promise<'granted' | 'denied'> };
/** How long the accelerometer waits for the gyroscope's reading, in ms: it is rougher, so it only steers when nothing better comes. */
const WAIT = 500;
export class Tilt {
  /** The latest steering from the tilt, in degrees, or null when there is none. */
  angle: number | null = null;
  /** The phone has sent a reading. Until then the player still needs the thumb pad, whatever the browser said about permission. */
  heard = false;
  /** The player said no. The browser only asks again after the page is loaded again. */
  refused = false;
  private on = false; private granted = false; private asking: Promise<boolean> | null = null; private last = -Infinity;
  static get possible() { return typeof DeviceOrientationEvent !== 'undefined'; }
  private turn(a: number | null, ease: number) { this.heard = true; if (a !== null) this.angle = this.angle === null ? a : this.angle + (a - this.angle) * ease; }
  private get screen() { return screen.orientation?.angle ?? Number((window as { orientation?: number }).orientation ?? 0); }
  private tilted = (e: DeviceOrientationEvent) => { if (e.beta === null || e.gamma === null) return; this.last = performance.now(); this.turn(wheelAngle(e.beta, e.gamma, this.screen), 0.45); };
  private felt = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity; if (!a || a.x === null || a.y === null || a.z === null || performance.now() - this.last < WAIT) return;
    this.turn(weightAngle(a.x, a.y, a.z, this.screen, /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)), 0.18);
  };
  /**
   * Call from a tap: iPhones, and Chrome from version 152, may ask the player for permission, and only inside one. It listens whatever they answer, because some browsers
   * refuse the question but send the readings. Returns whether the phone may be read. Call it again on a later tap while that is false and not refused.
   */
  async start(): Promise<boolean> {
    if (!Tilt.possible) return false;
    if (!this.on) { this.on = true; addEventListener('deviceorientation', this.tilted); addEventListener('devicemotion', this.felt); }
    return this.granted || (this.asking ??= this.ask().finally(() => { this.asking = null; }));
  }
  private async ask() {
    const ask = (DeviceOrientationEvent as Asks).requestPermission; if (!ask) return (this.granted = true);
    try { this.granted = (await ask.call(DeviceOrientationEvent)) === 'granted'; this.refused = !this.granted; } catch { /* not inside a tap */ }
    return this.granted;
  }
  stop() { removeEventListener('deviceorientation', this.tilted); removeEventListener('devicemotion', this.felt); this.on = this.heard = false; this.angle = null; this.last = -Infinity; }
}