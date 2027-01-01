/**
 * Runs one voice on the browser's audio thread. Load it through live.ts. Fitting a voice makes what it needs in the message handler;
 * process() itself allocates nothing.
 */
import { VoiceSim, type VoiceSpec } from './voice-sim.ts';

// The audio thread's own globals, which TypeScript's browser types leave out.
declare const sampleRate: number;
declare const registerProcessor: (name: string, processor: unknown) => void;
declare const AudioWorkletProcessor: { new (): { readonly port: MessagePort } };

export type Message = { fit: VoiceSpec | null } | { meter: boolean } | { rest: boolean } | { end: true };
/** Name, resting value and range of each parameter. ignition is 1 for on. */
const PARAMS = [['revs', 0, 0, 20000], ['throttle', 0, 0, 1], ['ignition', 1, 0, 1], ['speed', 0, 0, 500], ['torque', 0, -1, 1]] as const;
/** Seconds over which a voice fades when another takes its place. */
const FADE = 0.03;

class VoiceProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() { return PARAMS.map(([name, defaultValue, minValue, maxValue]) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' })); }
  private now: VoiceSim | null = null; private next: VoiceSim | null = null; private level = 0; private ended = false; private metering = false; private spent = 0; private since = 0;
  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<Message>) => {
      const m = e.data; if ('fit' in m) { this.next = m.fit && new VoiceSim(m.fit, sampleRate); this.changing = true; } else if ('meter' in m) this.metering = m.meter; else if ('rest' in m) this.resting = m.rest; else this.ended = true;
    };
  }
  private changing = false; private resting = false;
  process(_: Float32Array[][], outputs: Float32Array[][], p: Record<string, Float32Array>): boolean {
    const began = this.metering ? Date.now() : 0, out = outputs[0][0], n = out.length;
    if (this.changing && this.level <= 0) { this.now = this.next; this.next = null; this.changing = false; }
    if (this.resting && this.level <= 0) return !this.ended;
    if (this.now) {
      this.now.set(p.revs[0], p.throttle[0], p.ignition[0] > 0.5, p.speed[0], p.torque[0]); this.now.render(out, 0, n);
      const step = (this.changing || this.ended || this.resting ? -1 : 1) / (FADE * sampleRate); let level = this.level;
      for (let i = 0; i < n; i++) { level += step; level = level < 0 ? 0 : level > 1 ? 1 : level; out[i] *= level; } this.level = level;
    } else this.level = 0;
    // The clock only counts whole milliseconds, but over thousands of blocks the average comes out right.
    if (this.metering) { this.spent += Date.now() - began; this.since += n; if (this.since > sampleRate * 2) { this.port.postMessage({ share: this.spent / 1000 / (this.since / sampleRate) }); this.spent = this.since = 0; } }
    return !(this.ended && this.level <= 0);
  }
}
registerProcessor('tbj-voice', VoiceProcessor);
