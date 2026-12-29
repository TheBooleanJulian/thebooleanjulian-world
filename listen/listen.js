/** The listening page: one vehicle's voice, as the game sounds today and as the simulation makes it, at the same loudness. */
import { VOICES } from '../dist/audio/engines.js';
import { limitsOf } from '../dist/audio/sim/engine-spec.js';
import { LiveVoice, loadVoices } from '../dist/audio/sim/live.js';
import { renderVoice, tuneVoice } from '../dist/audio/sim/voice-sim.js';
import { ENGINES } from '../dist/audio/synth.js';
import { controls, Drive, LENGTH, RUN } from './drive.js';
import { measure } from './loudness.js';
import { OldVoice } from './old.js';

/** Both sounds are brought to this loudness over the automatic run, or as near as the higher of their peaks allows. */
const TARGET = -20;
const $ = id => document.getElementById(id), all = new Map([...Object.values(VOICES), ...Object.values(ENGINES).map(e => ({ id: e.id, engine: e, motor: null }))].map(v => [v.id, v]));
const kindOf = v => !v.engine ? 'Electric' : v.motor ? 'Hybrid' : ENGINES[v.id] ? 'Plain engines (tuned cars, traffic)' : v.engine.diesel ? 'Diesel' : limitsOf(v.engine).redline > 8500 ? 'Motorcycle' : v.engine.turbo ? 'Petrol, turbo' : 'Petrol';
const nameOf = v => `${v.engine ? v.engine.name : 'Motor'}${v.engine && v.motor ? ' and motor' : ''} \u00b7 ${v.id}`;
const groups = new Map(); for (const v of all.values()) { const k = kindOf(v); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(v); }
for (const [k, list] of groups) { const g = document.createElement('optgroup'); g.label = k; for (const v of list) g.append(new Option(nameOf(v), v.id)); $('voice').append(g); }

let ctx = null, live = null, old = null, drive = null, gains = null, side = 'new', playing = false, auto = true, clock = 0, before = 0, busy = 0; const known = new Map();
let oldGain, newGain, master, meter; const wave = new Float32Array(2048);
const say = (text, bad = false) => { $('status').textContent = text; $('status').classList.toggle('bad', bad); };
const voice = () => all.get($('voice').value), limits = v => (v.engine ? limitsOf(v.engine) : undefined);

/** Works out a voice, and how loud old and new are over the same run. Done once for each voice. */
async function prepare(v) {
  if (known.has(v.id)) return known.get(v.id);
  const spec = tuneVoice(v), kind = new Drive(v, limits(v)).kind, script = () => { const d = new Drive(v, limits(v)); let t = 0; return () => { const s = d.run(1 / 60, t); t += 1 / 60; return s; }; };
  const next = script(), sound = renderVoice(spec, 24000, LENGTH, () => controls(next(), kind));
  const fresh = await measure(LENGTH, (c, into) => { const b = c.createBuffer(1, sound.length, 24000), src = c.createBufferSource(); b.copyToChannel(sound, 0); src.buffer = b; src.connect(into); src.start(); });
  const today = await measure(LENGTH, (c, into) => { const o = new OldVoice(c, v, into), go = script(); for (let t = 0; t < LENGTH; t += 1 / 60) o.set(go(), t); });
  const room = Math.min(...[fresh, today].map(m => TARGET - m.lufs + Math.min(0, -1 - (20 * Math.log10(m.peak) + TARGET - m.lufs))).map((g, k) => g + [fresh, today][k].lufs));
  const found = { spec, fresh, today, room, gain: { new: 10 ** ((room - fresh.lufs) / 20), old: 10 ** ((room - today.lufs) / 20) } }; known.set(v.id, found); return found;
}

function shape(v) {
  drive = new Drive(v, limits(v)); clock = 0; const motor = !!v.motor, l = limits(v); $('revs-row').hidden = motor; $('speed-row').hidden = $('brake-row').hidden = !motor;
  if (!motor) { $('revs').min = l.idle; $('revs').max = l.redline; $('revs').value = Math.round((l.idle + l.redline) / 200) * 100; }
}
/** Fits the chosen voice into both sounds. Choosing another one meanwhile makes this one give up. */
async function fit() {
  const v = voice(), turn = ++busy; shape(v); if (!ctx) return; say('Matching loudness\u2026'); await new Promise(r => setTimeout(r, 30)); const p = await prepare(v); if (turn !== busy) return;
  old?.end(); old = new OldVoice(ctx, v, oldGain); live.fit(p.spec); gains = p.gain; shape(v); blend();
  $('match').textContent = `Over the automatic run, old measured ${p.today.lufs.toFixed(1)} and new ${p.fresh.lufs.toFixed(1)} LUFS; both now play at ${p.room.toFixed(1)}.`; say(playing ? 'Playing' : 'Stopped');
}
function blend() { if (!ctx || !gains) return; const t = ctx.currentTime; newGain.gain.setTargetAtTime(side === 'new' ? gains.new : 0, t, 0.015); oldGain.gain.setTargetAtTime(side === 'old' ? gains.old : 0, t, 0.015); master.gain.setTargetAtTime(playing ? Number($('volume').value) / 100 : 0, t, 0.03); }
function show() {
  for (const k of ['old', 'new']) $(k).setAttribute('aria-pressed', String(side === k)); $('auto').setAttribute('aria-pressed', String(auto)); $('hand').setAttribute('aria-pressed', String(!auto));
  $('sliders').disabled = auto; $('play').textContent = playing ? 'Stop' : 'Start sound'; blend();
}
async function start() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' }); const gain = (to, v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    meter = ctx.createAnalyser(); meter.fftSize = 2048; meter.connect(ctx.destination); master = gain(meter, 0); oldGain = gain(master, 0); newGain = gain(master, 0);
    await loadVoices(ctx); live = new LiveVoice(ctx, newGain); live.onShare = k => { $('share').textContent = `${(k * 100).toFixed(1)} %`; }; live.meter(true); live.node.onprocessorerror = () => say('The simulation stopped with an error', true);
    await ctx.resume(); await fit();
  } else await ctx.resume();
  playing = true; before = 0; say('Playing'); show(); requestAnimationFrame(frame);
}
function frame(now) {
  if (!playing) return; const dt = before ? Math.min(0.1, (now - before) / 1000) : 1 / 60; before = now; clock += dt;
  if (auto && clock >= LENGTH) { clock = 0; drive = new Drive(voice(), limits(voice())); }
  const s = auto ? drive.run(dt, clock) : drive.hold(dt, { revs: Number($('revs').value), speed: Number($('speed').value) / 3.6, throttle: Number($('throttle').value) / 100, brake: Number($('brake').value) / 100 });
  if (gains) { old.set(s, ctx.currentTime); live.set(controls(s, drive.kind)); }
  const motor = drive.kind !== 'engine';
  if (auto) { if (!motor) $('revs').value = s.rpm; else $('speed').value = s.speed * 3.6; $('throttle').value = s.throttle * 100; $('brake').value = s.brake * 100; }
  $('phase').textContent = auto ? RUN.find(([end]) => clock < end)[1] : 'By hand'; $('progress').style.width = `${auto ? (clock / LENGTH) * 100 : 0}%`; labels(); $('r-gear').textContent = auto && !motor ? s.gear : '\u2013';
  $('r-revs').textContent = drive.kind === 'electric' ? '\u2013' : Math.round(s.rpm / 10) * 10; $('r-speed').textContent = auto || motor ? `${Math.round(s.speed * 3.6)} km/h` : '\u2013'; $('r-torque').textContent = motor ? `${Math.round(s.torque * 100)} %` : '\u2013';
  meter.getFloatTimeDomainData(wave); let sum = 0; for (const x of wave) sum += x * x; const level = 10 * Math.log10(sum / wave.length + 1e-9); $('r-level').textContent = level < -80 ? 'silent' : `${level.toFixed(0)} dB`;
  requestAnimationFrame(frame);
}
const labels = () => { $('v-revs').textContent = `${Math.round(Number($('revs').value))} rpm`; for (const [id, unit] of [['speed', ' km/h'], ['throttle', ' %'], ['brake', ' %'], ['volume', ' %']]) $(`v-${id}`).textContent = `${Math.round(Number($(id).value))}${unit}`; };

const oops = e => { say(`That did not work: ${e.message}`, true); console.error(e); };
$('play').onclick = () => { if (playing) { playing = false; say('Stopped'); show(); setTimeout(() => { if (!playing) void ctx.suspend(); }, 200); } else start().catch(oops); };
$('voice').onchange = () => { fit().catch(oops); }; for (const k of ['old', 'new']) $(k).onclick = () => { side = k; show(); };
$('auto').onclick = () => { auto = true; clock = 0; drive = new Drive(voice(), limits(voice())); show(); }; $('hand').onclick = () => { auto = false; show(); };
for (const id of ['revs', 'speed', 'throttle', 'brake', 'volume']) $(id).oninput = () => { if (id === 'throttle' && Number($('throttle').value)) $('brake').value = 0; if (id === 'brake' && Number($('brake').value)) $('throttle').value = 0; labels(); blend(); };
shape(voice()); labels(); show();
