/**
 * The driven vehicle's voice as the game plays it: worked out live where the device can, and from loops where it cannot. CarSound makes
 * both; this says which of them is heard, and turns what the car is doing into what the simulation needs.
 */
import type { Voice } from './engines.ts';
import type { Drive } from './synth.ts';
import { LEVELS } from './sim/levels.ts';
import { LiveVoice, loadVoices } from './sim/live.ts';
import { tuneVoice, type Controls, type VoiceSpec } from './sim/voice-sim.ts';

/** Share of real time above which the live voice is given up: at once, or when two readings running (about four seconds) are over it. */
const TOO_MUCH = 0.9, MUCH = 0.45;
/** Whether these readings of its cost, oldest first, say that the device cannot keep up. */
export const tooSlow = (shares: readonly number[]) => { const [a = 0, b = 0] = shares.slice(-2); return Math.max(a, b) > TOO_MUCH || Math.min(a, b) > MUCH; };

/** How hard a motor works, -1 to 1: as the pedal says, or braking in step with how fast the vehicle slows down (m/s2). */
export const pullOf = (throttle: number, slowing: number) => (throttle > 0.02 ? Math.min(1, throttle) : -Math.min(1, Math.max(0, slowing) / 8));
/** What the simulation is told. turning: how fast the motor turns, as a road speed in m/s. An engine well below its idle does not burn: it is dead, or a starter turns it. */
export const controlsOf = (d: Drive, turning: number, torque: number, changing: boolean): Controls =>
  ({ revs: d.rpm, throttle: changing ? 0 : d.throttle, ignition: d.rpm > d.idle * 0.7, speed: Math.abs(turning) * 3.6, torque });
/** The gain that makes a live voice as loud as its loops. A vehicle's own variant goes by the voice it came from. */
export const gainOf = (id: string) => 10 ** ((LEVELS[id.split('/')[0]] ?? LEVELS.i4) / 20);

export class Driven {
  /** Whether the live voice is the one heard, and the last reading of its cost, as a share of real time on one core. */
  on = false; share = 0;
  private readonly ctx: BaseAudioContext; private readonly loops: GainNode; private readonly out: GainNode;
  private live: LiveVoice | null = null; private voice: Voice | null = null; private fitted = ''; private readonly known = new Map<string, VoiceSpec>();
  private readings: number[] = []; private was = 0; private slowing = 0;
  /** loops: what the loops play through. url: the worklet, for a game whose bundler moves it (sim/live.ts). */
  constructor(ctx: BaseAudioContext, to: AudioNode, loops: GainNode, url?: string | URL) {
    this.ctx = ctx; this.loops = loops; this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(to); void this.start(url);
  }
  private async start(url?: string | URL) {
    try {
      await loadVoices(this.ctx, url); const live = new LiveVoice(this.ctx, this.out); live.node.onprocessorerror = () => this.drop('it stopped with an error');
      live.onShare = s => { if (!this.live) return; this.share = s; this.readings = [...this.readings.slice(-1), s]; if (tooSlow(this.readings)) this.drop(`it takes ${Math.round(s * 100)} % of real time`); };
      live.meter(true); this.live = live;
    } catch (e) { this.drop(e instanceof Error ? e.message : String(e)); }
  }
  /** Back to the loops, for good. */
  private drop(why: string) {
    console.warn(`Engine sound plays from loops, not live: ${why}`); this.live?.end(); this.live = null; this.on = false;
    const t = this.ctx.currentTime; this.loops.gain.setTargetAtTime(1, t, 0.03); this.out.gain.setTargetAtTime(0, t, 0.03);
  }
  /** Takes effect at the next set(), which knows the vehicle's idle and redline. */
  fit(voice: Voice | null) { this.voice = voice; }
  /** changing: between two gears. pull: how hard a motor works, where the pedal and the speed do not tell (the garage). */
  set(dt: number, d: Drive, turning: number, changing: boolean, pull?: number) {
    const speed = Math.abs(d.speed); if (dt > 0) this.slowing += ((this.was - speed) / dt - this.slowing) * (1 - Math.exp(-dt / 0.1)); this.was = speed;
    const { live, voice } = this, t = this.ctx.currentTime; if (!live) return;
    const key = !voice ? 'none' : voice.engine ? `${voice.id} ${d.idle} ${d.redline}` : voice.id;
    if (key !== this.fitted) {
      let spec = this.known.get(key); if (voice && !spec) this.known.set(key, (spec = tuneVoice(voice, voice.engine ? { idle: d.idle, redline: d.redline } : undefined)));
      live.fit(spec ?? null); this.fitted = key; this.out.gain.setTargetAtTime(voice ? gainOf(voice.id) : 0, t, 0.01);
    }
    if (!this.on) { this.on = true; this.loops.gain.setTargetAtTime(0, t, 0.03); }
    live.rest(false); live.set(controlsOf(d, turning, pull ?? pullOf(d.throttle, this.slowing), changing));
  }
  /** Silent, and next to no work, until the next set(). */
  rest() { this.live?.rest(true); }
}
