/** What the vehicle does: held by the sliders, or a run that drives itself. One state drives both sounds, so only the sound differs. */
import { COLD, hybridStep } from '../dist/audio/synth.js';
import { GEARS } from '../dist/vehicle/spec.js';

/** Seconds of the automatic run, and what happens in each part. */
export const RUN = [[3, 'Idle'], [15, 'Full throttle, through the gears'], [18, 'Lift off'], [24, 'Brake'], [27, 'Idle']];
export const LENGTH = RUN[RUN.length - 1][0];

export class Drive {
  constructor(voice, limits) {
    this.voice = voice; this.limits = limits ?? { idle: 0, redline: 16000 }; this.burn = COLD; this.kind = voice.motor ? (voice.engine ? 'hybrid' : 'electric') : 'engine'; this.shift = 0; this.wait = 0;
    const heavy = voice.engine?.diesel && voice.engine.litres >= 4, bike = limits?.redline > 8500;
    this.top = heavy ? 28 : bike ? 38 : 52; this.pull = heavy ? 2.2 : bike ? 6 : 5;
    this.state = { rpm: this.kind === 'engine' ? this.limits.idle : 0, idle: this.limits.idle, redline: this.limits.redline, throttle: 0, brake: 0, gear: 1, speed: 0, torque: 0 };
  }
  /** Sets the engine of a hybrid and the pull of a motor from the pedals and the speed. */
  settle(dt) {
    const s = this.state; s.torque = s.brake > 0 ? (s.speed > 1 ? -s.brake : 0) : s.throttle;
    if (this.kind === 'hybrid') { this.burn = hybridStep(this.burn, dt, s); s.rpm = this.burn.rpm; } return s;
  }
  /** One step with the sliders in charge: revs for an engine, speed in m/s for anything with a motor. */
  hold(dt, { revs, speed, throttle, brake }) { const s = this.state; s.gear = 1; s.throttle = throttle; s.brake = brake; if (this.kind === 'engine') s.rpm = revs; else s.speed = speed; return this.settle(dt); }
  /** One step of the automatic run, t seconds in. */
  run(dt, t) {
    const s = this.state, part = RUN.findIndex(([end]) => t < end), geared = this.kind === 'engine'; s.throttle = part === 1 ? 1 : 0; s.brake = part === 3 ? 0.8 : 0;
    const ratio = g => (GEARS[g - 1] / GEARS[GEARS.length - 1]) * (s.redline / this.top), rpm = s.speed * ratio(s.gear);
    if (geared) {
      this.wait -= dt; if (this.wait <= 0) { if (part === 1 && rpm > s.redline * 0.95 && s.gear < GEARS.length) { s.gear++; this.wait = 0.3; } else if (part !== 1 && s.gear > 1 && s.speed * ratio(s.gear) < s.redline * 0.33) { s.gear--; this.wait = 0.25; } }
      if (part === 1 && this.wait > 0.08) s.throttle = 0;
    }
    const thrust = geared ? (this.pull * GEARS[s.gear - 1]) / GEARS[0] + this.pull * 0.25 : this.pull * Math.min(1, 14 / Math.max(s.speed, 1));
    s.speed = Math.max(0, s.speed + dt * (s.throttle * thrust * (1 - (s.speed / this.top) ** 2) - (part === 2 ? 0.8 : 0) - s.brake * 7));
    if (geared) { const slip = s.gear === 1 ? s.idle + s.throttle * s.redline * 0.3 : 0, want = Math.min(s.redline, Math.max(s.idle, slip, s.speed * ratio(s.gear))); s.rpm += (want - s.rpm) * (1 - Math.exp(-dt * 14)); }
    return this.settle(dt);
  }
}
/** The state as the simulated voice takes it. */
export const controls = (s, kind) => ({ revs: s.rpm, throttle: s.throttle, ignition: kind !== 'hybrid' || s.throttle > 0 || s.rpm > s.idle * 0.8, speed: s.speed * 3.6, torque: s.torque });
