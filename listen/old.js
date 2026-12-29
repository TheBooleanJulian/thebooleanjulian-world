/**
 * Today's engine and motor sound, wired as CarSound in src/audio/carsound.ts wires it, on its own: no road, wind or tunnel, and no hiss from the
 * turbo's valve. It takes the time as an argument, so it also runs in an OfflineAudioContext to be measured.
 */
import { engineLoop, mix, motorLoop, motorMix } from '../dist/audio/synth.js';

const LOW = 1800, HIGH = 4800;

export class OldVoice {
  constructor(ctx, voice, to) {
    this.voice = voice; this.sources = []; this.boost = 0; this.gear = 1; this.shiftUntil = 0; this.last = 0;
    const gain = (into, v = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(into); return g; };
    const loop = (data, into) => { const b = ctx.createBuffer(1, data.length, ctx.sampleRate), src = ctx.createBufferSource(), g = gain(into); b.copyToChannel(data, 0); src.buffer = b; src.loop = true; src.connect(g); src.start(); this.sources.push(src); return { src, gain: g }; };
    this.out = gain(to, 1); this.engineGain = gain(this.out); this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.Q.value = 0.5; this.tone.connect(this.engineGain); this.loops = [];
    if (voice.engine) for (const ref of [LOW, HIGH]) for (const load of [0, 1]) this.loops.push({ ref, load, ...loop(engineLoop(ctx.sampleRate, ref, load, voice.engine), this.tone) });
    if (voice.motor) this.spin = loop(motorLoop(ctx.sampleRate, voice.motor.parts), this.out);
    if (voice.engine?.turbo) { this.turbo = ctx.createOscillator(); this.turboGain = gain(this.engineGain); this.turbo.connect(this.turboGain); this.turbo.start(); this.sources.push(this.turbo); }
  }
  /** s: the drive state of drive.js. t: when, on the context's clock. */
  set(s, t) {
    const set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), dt = Math.max(0, Math.min(0.1, t - this.last)); this.last = t;
    if (this.spin) { const k = motorMix(this.voice.motor.hz, s.speed, Math.max(s.throttle, s.speed > 2 ? 0.35 : 0)); set(this.spin.src.playbackRate, k.rate, 0.03); set(this.spin.gain.gain, k.gain * this.voice.motor.level, 0.05); }
    if (!this.loops.length) return;
    const m = mix({ ...s, skid: 0, grounded: 0, scrape: false, covered: false }), level = m.engine * Math.min(1, s.rpm / 220);
    for (const l of this.loops) { set(l.src.playbackRate, s.rpm / l.ref, 0.02); set(l.gain.gain, Math.sqrt((l.ref === HIGH ? m.high : 1 - m.high) * (l.load ? m.load : 1 - m.load))); }
    if (s.gear !== this.gear) { const g = this.engineGain.gain; g.cancelScheduledValues(t); g.setTargetAtTime(level * 0.35, t, 0.015); g.setTargetAtTime(level, t + 0.1, 0.04); this.shiftUntil = t + 0.25; this.gear = s.gear; } else if (t >= this.shiftUntil) set(this.engineGain.gain, level);
    set(this.tone.frequency, m.cutoff);
    if (this.turbo) { const spool = s.throttle * Math.min(1, Math.max(0, (s.rpm - 2000) / 2600)); this.boost += (spool - this.boost) * (1 - Math.exp(-dt * (spool > this.boost ? 2.2 : 6))); set(this.turbo.frequency, 3600 + this.boost * 5200, 0.05); set(this.turboGain.gain, 0.014 * this.boost * this.boost); }
  }
  end() { for (const s of this.sources) s.stop(); this.out.disconnect(); }
}
