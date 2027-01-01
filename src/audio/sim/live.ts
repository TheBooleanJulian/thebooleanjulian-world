/** The live voice as a Web Audio node: fit a voice, then say sixty times a second what the vehicle is doing. */
import type { Voice } from '../engines.ts';
import type { Limits } from './engine-spec.ts';
import { tuneVoice, type Controls, type VoiceSpec } from './voice-sim.ts';

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

/**
 * Loads the audio thread's side; once per context. url: where the worklet is, with everything it imports. The default works where files are
 * served as they are. A game built with Vite passes its own: import url from '@thebooleanjulian/world/audio/sim/worklet.ts?worker&url'.
 */
export function loadVoices(ctx: BaseAudioContext, url: string | URL = new URL(/* @vite-ignore */ './worklet.js', import.meta.url)): Promise<void> {
  let ready = loaded.get(ctx); if (!ready) { ready = ctx.audioWorklet.addModule(url); ready.catch(() => loaded.delete(ctx)); loaded.set(ctx, ready); } return ready;
}

export class LiveVoice {
  readonly node: AudioWorkletNode; private readonly ctx: BaseAudioContext;
  /** Called about every two seconds, once asked for, with the share of real time the sound takes to work out: 0.05 is 5 %. */
  onShare: ((share: number) => void) | null = null;
  /** Make it after loadVoices() has finished. It sounds into `to`. */
  constructor(ctx: BaseAudioContext, to?: AudioNode) {
    this.ctx = ctx; this.node = new AudioWorkletNode(ctx, 'tbj-voice', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
    this.node.port.onmessage = e => this.onShare?.((e.data as { share: number }).share); if (to) this.node.connect(to);
  }
  /** Fits a voice, fading out the one before. Gives back what was worked out for it, to keep and pass in again next time. */
  fit(voice: Voice | VoiceSpec | null, limits?: Limits): VoiceSpec | null { const spec = voice && ('gains' in voice ? voice : tuneVoice(voice, limits)); this.node.port.postMessage({ fit: spec }); return spec; }
  set(c: Controls) {
    const t = this.ctx.currentTime, p = this.node.parameters, put = (name: string, v: number) => p.get(name)!.setValueAtTime(v, t);
    put('revs', c.revs); put('throttle', c.throttle); put('ignition', c.ignition ? 1 : 0); put('speed', Math.abs(c.speed)); put('torque', c.torque);
  }
  private resting = false;
  /** Fades out and stops working anything out, or carries on. */
  rest(on: boolean) { if (on !== this.resting) { this.resting = on; this.node.port.postMessage({ rest: on }); } }
  meter(on: boolean) { this.node.port.postMessage({ meter: on }); }
  /** Fades out and lets go of the audio thread. */
  end() { this.node.port.postMessage({ end: true }); setTimeout(() => this.node.disconnect(), 200); }
}
