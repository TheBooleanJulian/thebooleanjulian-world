/**
 * An engine, run rather than drawn: gas in the cylinders, valves, burning fuel, and pressure waves in the pipes. The sound is what comes out
 * of the tailpipe, the air inlet and the block. The caller says how fast it turns; the model decides what that sounds like.
 *
 * The gas flow, pipe, burn and ignition delay equations are ported from firing-order, Copyright (c) 2026 Meenic, MIT licence:
 * see FIRING-ORDER-LICENSE.txt beside this file.
 */
import { clamp, Noise, pole, Resonators, TAU } from './dsp.ts';
import type { EngineSpec, PipeSpec } from './engine-spec.ts';

/** Air pressure (Pa), gas constant (J/kg K) and heat capacity ratio of hot gas. */
const ATM = 101325, GAS = 287, HEAT = 1.33;
/** Gas in the headers, further down the exhaust, and in the intake: speed of sound (m/s) and density (kg/m3). */
const HOT = { c: 610, rho: 0.4 }, WARM = { c: 546, rho: 0.4 }, COOL = { c: 345, rho: 1.19 };
/** Samples between two looks at the slow things: governor, limiter, turbo, how hard the gas rushes. */
const SLOW = 16;
/** Steps per degree in the tables of cylinder volume and valve opening. */
const FINE = 2;
/** Where a cycle's burn is worked out: 75 degrees before the top. */
const ARM = 645;

/** Loudness of the three sources, found by listening in on a run at full throttle (voice-sim.ts). */
export interface Gains { exhaust: number; intake: number; block: number }

export class EngineSim {
  readonly spec: EngineSpec;
  readonly gains: Gains;
  // What it is doing, for tests and for tuning.
  /** Revs with all their wavering, mean torque from the gas and what friction takes of it (Nm). */
  revs = 0; torque = 0; drag = 0;
  /** Burns so far, the heat of the last one (J), and the share of full fuel a diesel is being given. */
  burns = 0; heat = 0; fuel = 0;
  /** Times the limiter has cut in, whether it is cutting now, and whether the fuel is shut off because the car drives the engine. */
  cuts = 0; cutting = false; overrun = false;
  /** Energy so far of the exhaust, the inlet and the block, each before its gain; then of the last call's sound. */
  readonly power = new Float64Array(4);
  /** Set to turn the crank perfectly evenly, for loops. */
  rigid = false;

  private readonly rate: number; private readonly dt: number; private readonly noise: Noise; private readonly ring: Resonators;
  // Controls as asked for, and as they are now.
  private wantRevs = 0; private wantGas = 0; private lit = true; private rev = 0; private gas = 0;
  // The crank: its angle, how far its speed is off the given revs, how far that has put it ahead, and how far the limiter has let the revs fall.
  private theta = 0; private wobble = 0; private lead = 0; private dip = 0; private held = 0; private quick = 0; private steady = 0;
  private left = 0; private asleep = false;
  // The slow things.
  private air: number; private hush = 1; private plenum = ATM; /** Temperature of the exhaust gas, K: cool at light load, so it takes less room and carries sound more slowly. */ private warm = 600; private flow = 0; private pull = 0; private rush = 0.2; private bright = 0;
  private turbo = 0; private boost = 0; private open = 0; private plate = 0;
  // Cylinders, side by side: volume, pressure, temperature, mass, unburnt mass, own exhaust pushed back up the intake, flow into the header, angle.
  private readonly vol: Float64Array; private readonly press: Float64Array; private readonly temp: Float64Array; private readonly mass: Float64Array;
  private readonly fresh: Float64Array; private readonly back: Float64Array; private readonly out: Float64Array; private readonly turn: Float64Array;
  // Their burns: strength against the others, heat, share burnt, first degree, length; for a diesel the share that burns at once, and how fast.
  private readonly trim: Float64Array; private readonly q: Float64Array; private readonly burnt: Float64Array; private readonly from: Float64Array;
  private readonly length: Float64Array; private readonly premixed: Float64Array; private readonly flash: Float64Array; private readonly burning: Uint8Array;
  private readonly volumes: Float64Array; private readonly exhausts: Float64Array; private readonly intakes: Float64Array;
  // Pipes: a header for each cylinder, three lengths for each bank, and the inlet duct. Each carries one wave away from the engine and one back.
  private readonly line: Float32Array; private readonly base: Int32Array; private readonly mask: Int32Array; private at = 0;
  private readonly travel: Float64Array; private readonly delay: Float64Array; private readonly z: Float64Array; private readonly y: Float64Array;
  private readonly keep: Float64Array; private readonly dull: Float64Array; private readonly lowF: Float64Array; private readonly lowB: Float64Array;
  private readonly shock: Float64Array; private readonly far: Float64Array; private readonly near: Float64Array;
  // What leaves them.
  private readonly tip: Float64Array; private readonly tipPole: Float64Array; private readonly hissHigh: Float64Array; private readonly hissLow: Float64Array;
  private ductTip = 0; private readonly ductPole: number; private hissIn = 0; private distant = 0; private offEx = 0; private offIn = 0;
  private thud = 0; private tick = 0; private whistle = 0;
  /**
   * What valve(), move() and burn() take and give. Handing fractions from one function to another can cost an allocation each, thousands of
   * times a second; numbers in an array never do.
   */
  private readonly io = new Float64Array(8); private seed: number;

  constructor(spec: EngineSpec, rate: number, gains: Gains = { exhaust: 1, intake: 1, block: 1 }) {
    const n = spec.firing.length, f = (k = n) => new Float64Array(k), rnd = new Noise(spec.seed + 17), { crank, rod, valves: v } = spec;
    this.spec = spec; this.gains = gains; this.rate = rate; this.dt = 1 / rate; this.noise = new Noise(spec.seed * 7 + 3); this.seed = (spec.seed * 2 + 1) | 0;
    this.ring = new Resonators(rate, spec.block); this.air = spec.diesel ? 0.12 : 0.01;
    this.vol = f(); this.press = f(); this.temp = f(); this.mass = f(); this.fresh = f(); this.back = f(); this.out = f(); this.turn = f(); this.trim = f();
    this.q = f(); this.burnt = f(); this.from = f(); this.length = f().fill(50); this.premixed = f(); this.flash = f().fill(5); this.burning = new Uint8Array(n);
    const steps = 720 * FINE + 2; this.volumes = f(steps); this.exhausts = f(steps); this.intakes = f(steps);
    const lift = (a: number, from: number, to: number) => {
      const u = (a - from) / (to - from); if (u <= 0 || u >= 1) return 0; const s = Math.sin(Math.PI * u) ** 2; return s * (1.35 - 0.35 * s);
    };
    for (let i = 0; i < steps; i++) {
      const a = i / FINE, r = (a * Math.PI) / 180, s = crank * Math.sin(r);
      this.volumes[i] = spec.clearance + spec.piston * (crank + rod - crank * Math.cos(r) - Math.sqrt(rod * rod - s * s));
      this.exhausts[i] = v.exhaust * lift(a, v.evo, v.evc); this.intakes[i] = v.intake * lift(a, v.ivo, v.ivc);
    }
    for (let k = 0; k < n; k++) {
      this.trim[k] = 1 + 0.015 * rnd.next(); // each cylinder is always a little stronger or weaker than the next
      this.turn[k] = (720 - spec.firing[k]) % 720; this.vol[k] = this.volumes[Math.floor(this.turn[k] * FINE)];
      this.press[k] = ATM; this.temp[k] = 400; this.mass[k] = (ATM * this.vol[k]) / (GAS * 400);
    }
    const pipes: [PipeSpec, { c: number; rho: number }][] = [
      ...spec.headers.map(p => [p, HOT] as [PipeSpec, typeof HOT]), ...spec.exhaust.flat().map(p => [p, WARM] as [PipeSpec, typeof HOT]), [spec.duct, COOL],
    ], m = pipes.length;
    this.travel = f(m); this.delay = f(m); this.z = f(m); this.y = f(m); this.keep = f(m); this.dull = f(m); this.lowF = f(m); this.lowB = f(m);
    this.shock = f(m); this.far = f(m); this.near = f(m); this.base = new Int32Array(m); this.mask = new Int32Array(m); let room = 0;
    pipes.forEach(([p, gas], j) => {
      this.travel[j] = this.delay[j] = Math.max(3, (p.length / gas.c) * rate); this.z[j] = (gas.rho * gas.c) / p.area; this.y[j] = 1 / this.z[j];
      this.keep[j] = p.keep; this.dull[j] = pole(p.loss, rate);
      let size = 16; while (size < this.travel[j] * 1.8 + 8) size *= 2; this.mask[j] = size - 1; this.base[j] = room; room += size * 2;
    });
    this.line = new Float32Array(room);
    /** Above this an open end lets sound out, below it sends it back in. */
    const lets = (area: number, c: number, most: number) => pole(clamp((0.18 * c) / Math.sqrt(area / Math.PI), 500, most), rate);
    this.tip = f(spec.banks); this.hissHigh = f(spec.banks); this.hissLow = f(spec.banks);
    this.tipPole = Float64Array.from(spec.exhaust, p => lets(p[2].area, 575, 9000)); this.ductPole = lets(spec.duct.area, 345, 6000);
  }

  /** What it should do from now on: revs a minute, throttle 0 to 1, and whether the ignition (a diesel's injection) is on. */
  set(revs: number, throttle: number, on = true) {
    this.wantRevs = Math.max(0, revs); this.wantGas = clamp(throttle, 0, 1); this.lit = on; if (revs > 30) this.asleep = false;
  }
  /** Goes there at once, for a run that starts in the middle. */
  jump() { this.rev = this.wantRevs; this.gas = this.wantGas; }

  /**
   * Gas through a valve between a volume (pressure io[0], temperature io[1], volume io[2]) and a pipe or plenum (pressure io[3], temperature
   * io[4], impedance io[5]), open io[6]. Leaves the flow out of the volume in io[0], kg/s, and that into the pipe in io[1], m3/s.
   */
  private valve() {
    const io = this.io, p = io[0], t = io[1], tp = io[4], z = io[5], area = io[6] + 1e-12; let pp = io[3]; if (pp < 0.1 * ATM) pp = 0.1 * ATM;
    const leaving = p >= pp, pu = leaving ? p : pp, pd = leaving ? pp : p, tu = leaving ? t : tp, rho = pu / (GAS * tu), squeeze = pu / pd;
    const ratio = (squeeze > 6 ? 6 : squeeze) * (leaving ? tp / t : 1), give = (HEAT * p * this.dt) / io[2]; // the gas expands, and takes on the pipe's temperature
    const zt = leaving ? z * ratio + give : z + give * ratio, k = (2 * area * area) / rho, kz = k * zt;
    let u = 0.5 * (Math.sqrt(kz * kz + 4 * k * (pu - pd)) - kz); const most = 0.67 * area * Math.sqrt(GAS * tu); if (u > most) u = most; // no faster than sound
    if (leaving) { io[0] = u * rho; io[1] = u * ratio; return; }
    const port = pp - z * u; io[0] = (-u * (port < 0.1 * ATM ? 0.1 * ATM : port)) / (GAS * tp); io[1] = -u;
  }
  /** Moves io[0] kg/s across the edge of a cylinder, out if above 0. What comes in is io[2] hot, and io[3] of it can burn. */
  private move(c: number) {
    const io = this.io, dm = io[0] * this.dt; let p = this.press[c], m = this.mass[c];
    if (dm >= 0) {
      p -= (HEAT * GAS * this.temp[c] * dm) / this.vol[c]; const gone = dm / m, keep = 1 - (gone > 0.5 ? 0.5 : gone), all = (m *= keep) * 0.97, left = this.fresh[c] * keep;
      this.fresh[c] = left < all ? left : all;
    } else { p -= (HEAT * GAS * io[2] * dm) / this.vol[c]; m -= dm; this.fresh[c] -= dm * io[3]; }
    if (p < 3000) p = 3000; this.press[c] = p; this.mass[c] = m; this.temp[c] = (p * this.vol[c]) / (m * GAS);
  }

  /** Once a cycle, as the charge is squeezed: how much heat it will give, and when. */
  private charge(c: number) {
    this.burning[c] = 0; if (!this.lit || this.cutting || this.overrun || this.rev < 60) return;
    const s = this.spec, rnd = this.noise, n = clamp(this.rev / s.redline, 0, 1.1), full = clamp(this.plenum / ATM, 0, 1);
    if (s.diesel) {
      const most = this.fresh[c] * 1.75e6, heat = most * this.fuel * (1 + s.burnSpread * (1.6 - this.fuel) * rnd.bell()) * this.trim[c]; if (heat <= 0) return;
      // The fuel waits a moment in the hot air, then what went in by then burns at once: the knock. Hot, dense air shortens the wait.
      const inject = -13 - 17 * n, v = this.volumes[Math.floor(-(inject + 3) * FINE)], squeeze = (this.vol[c] / v) ** HEAT, load = clamp(heat / most, 0.001, 1);
      const bar = (this.press[c] * squeeze) / 1e5, t = (this.temp[c] * squeeze * v) / this.vol[c], perMs = this.rev * 6e-3;
      const wait = Math.min(clamp(3.45 * Math.exp(2100 / t) * bar ** -1.02, 0.15, 2.5) * (1 + 0.1 * rnd.bell()) * perMs, 30);
      this.q[c] = heat; this.from[c] = inject + wait; this.length[c] = 40 + 30 * load; this.fresh[c] *= 1 - 0.9 * load;
      this.premixed[c] = Math.min(0.8, (0.22 * Math.tanh((0.028 * wait) / 0.22)) / load); this.flash[c] = 0.35 * perMs + 1.5;
    } else {
      // Exhaust gas left behind slows the burn, and sometimes puts it out: an uneven idle. A full charge burns more evenly.
      const clean = clamp(this.fresh[c] / Math.max(this.mass[c], 1e-9), 0, 1), spoilt = clamp((0.84 - clean) / 0.4, 0, 1), steady = 1 - 0.65 * full;
      const luck = clamp(rnd.bell(), -2.5, 2.5); if (rnd.part() < (spoilt - 0.62) * 0.9) return;
      this.q[c] = this.fresh[c] * 2.55e6 * clamp(1 - 0.45 * spoilt + (s.burnSpread * 1.4 * steady + 0.16 * spoilt) * luck, 0.1, 1.25) * this.trim[c];
      this.from[c] = -(9 + 17 * n + 6 * (1 - full) - 6 * spoilt - (s.boost ? (5 * this.boost) / s.boost : 0)) - 3 * steady * luck; // a weak burn is late as well
      this.length[c] = s.burnLength * (1 + 0.55 * spoilt) * (1 + 0.08 * steady * rnd.bell()); this.fresh[c] *= 0.02;
    }
    this.burning[c] = 1; this.burnt[c] = 0; this.burns++; this.heat = this.q[c];
  }
  /** Heat given off up to angle io[0] since the last time, into io[0]. */
  private burn(c: number) {
    const io = this.io, ph = io[0], u = (ph - this.from[c]) / this.length[c]; io[0] = 0; if (u <= 0) return; let x = 1;
    if (u >= 1) this.burning[c] = 0;
    else if (this.spec.diesel) {
      let p = (ph - this.from[c]) / this.flash[c]; if (p > 1) p = 1; const first = this.premixed[c];
      x = first * p * p * (3 - 2 * p) + (1 - first) * (1 - Math.exp(-4.6 * u * Math.sqrt(u)));
    } else x = 1 - Math.exp(-6 * u * u * u);
    const more = x - this.burnt[c]; if (more <= 0) return; this.burnt[c] = x; io[0] = this.q[c] * more;
  }

  /** The slow things: the governor at idle, fuel cut on the overrun, the limiter, the turbo, and how much the gas rushes. */
  private look() {
    const s = this.spec, dt = SLOW * this.dt, r = this.rev, n = r / s.redline, omega = Math.max(20, (r * TAU) / 60), idling = r < s.idle * 1.6;
    this.drag = ((0.55 + 0.45 * n + 0.75 * n * n) * 1e5 * s.litres * 1e-3) / (4 * Math.PI);
    this.overrun = !s.diesel && this.gas < 0.02 && this.lit && r > s.idle * (this.overrun ? 1.5 : 2);
    // The governor gives a little more or less until the engine just turns itself over.
    this.steady += (this.torque - this.steady) * dt * 7;
    if (this.gas < 0.03 && idling && r > s.idle * 0.6 && this.lit) {
      if (s.diesel) this.air = clamp(this.air * (1 - clamp(this.steady / this.drag - 1, -2, 2) * dt * 3.2), 0.02, 0.5);
      else this.air = clamp(this.air * (1 - clamp(this.torque / this.drag - 1, -1, 1) * dt * 2), 0.0005, 0.14); // slower than the plenum fills, or it hunts
    }
    const shut = !this.lit || this.overrun || (s.diesel && this.gas < 0.02 && !idling);
    this.hush += ((shut ? 0.24 : 1) - this.hush) * Math.min(1, dt * 8); // an engine that is only being turned over moves little gas, and is quiet
    if (s.diesel) this.fuel = Math.max(this.gas < 0.02 && !idling ? 0 : this.gas, idling ? this.air : 0) * clamp((s.redline * 1.03 - r) / (s.redline * 0.06), 0, 1);
    this.open = s.diesel ? 1 : Math.min(1, 0.0004 + this.air + this.gas * this.gas);
    // The limiter lets go once the revs have dropped, as far and as fast as this engine's own drag and weight take them.
    if (!s.diesel && !this.rigid && this.lit && this.wantRevs >= s.redline * 0.995 && this.gas > 0.3) {
      this.held += dt; this.dip = Math.min(0, this.dip + ((this.quick - this.drag) / (s.inertia * omega)) * dt);
      if (this.cutting ? this.dip < -0.015 && this.held > 0.012 : this.dip >= 0) { this.cutting = !this.cutting; this.held = 0; if (this.cutting) this.cuts++; }
    } else { this.cutting = false; this.held = 0; this.dip -= this.dip * Math.min(1, dt * 20); }
    const most = (s.litres * 1e-3 * 1.1 * s.redline) / 120, over = 1 + s.boost / 1e5;
    this.pull = clamp(this.flow / (most * 0.7 * over), 0, 1);
    this.rush += (0.12 + 0.88 * this.pull * this.pull - this.rush) * Math.min(1, dt / 0.08); this.bright = pole(1200 + 2600 * this.rush, this.rate);
    if (s.boost) {
      const drive = clamp(this.flow / (most * 0.6), 0, 1.6), goal = Math.min(1, drive ** 0.8 * (0.25 + 0.75 * this.gas));
      this.turbo += ((goal - this.turbo) * dt) / (goal > this.turbo ? 0.4 : 0.6); this.boost = s.boost * this.turbo * this.turbo;
    }
    const hot = Math.sqrt(850 / this.warm), duct = this.travel.length - 1;
    for (let j = 0; j < duct; j++) this.delay[j] = this.travel[j] * hot;
  }

  /** Adds n samples to out, starting at `start`. */
  render(out: Float32Array, start: number, n: number) {
    if (this.asleep) return; this.power[3] = 0;
    for (let i = 0; i < n;) {
      if (!this.left) { this.look(); this.left = SLOW; }
      const k = Math.min(this.left, n - i); this.run(out, start + i, k); i += k; this.left -= k;
    }
    // Stopped and quiet: there is nothing left to work out until it turns again.
    if (this.wantRevs < 30 && this.rev < 30 && this.power[3] < n * 1e-10) this.asleep = true;
  }

  /** A few samples, between two looks. Adds their energy to power[3]. */
  private run(out: Float32Array, start: number, n: number) {
    const s = this.spec, dt = this.dt, rate = this.rate, rnd = this.noise, { firing, bank, banks } = s, { evo, evc, ivo, ivc } = s.valves, cyl = firing.length;
    const { press, vol, turn, temp, mass, fresh, back, volumes, exhausts, intakes, burning, io, line, base, mask, delay, z, y, keep, dull } = this;
    const { lowF, lowB, shock, far, near, tip, tipPole, hissHigh, hissLow, power, ring } = this, flows = this.out, duct = delay.length - 1, g = this.gains, mix = s.mix;
    const { bright, rush, pull, open, boost, dip, turbo } = this, emptied = dt / (s.litres * 3e-3), ending = 0.68, escapes = (0.005 + 0.02 * pull) * s.deep, turbulent = 0.035 * rush, jet = 0.014 * rush;
    const glide = 75 * dt, ease = (this.wantGas > this.gas ? 157 : 69) * dt, steep = 1 - 0.75 ** (96000 / rate), hiss = pole(260, rate);
    const rasp = 8.9e-6 * s.rasp, swift = 220 * dt, slow = 19 * dt, fast = 57 * dt, knocks = pole(700, rate), off = TAU * s.floor * dt, away = pole(8000, rate), fade = 1 - 2600 * dt, gasFade = 1 - 6 * dt;
    const swing = this.rigid ? 0 : dt, ticks = 0.25 + this.rev / s.redline, kneeP = 0.67 * 0.5 * z[duct], exGain = this.hush * g.exhaust * mix.exhaust, inGain = g.intake * mix.intake;
    const blockGain = g.block * mix.block, spin = s.whistle ? (TAU * (1700 + 5600 * turbo) * (1.3 - 0.15 * Math.min(4, s.litres))) / rate : 0, sings = s.whistle * turbo * turbo;
    let { rev, gas, theta, wobble, lead, torque: meanTorque, quick, flow, plenum, at, tick, thud, seed, plate, warm } = this, energy = 0, revs = rev;
    for (let i = 0; i < n; i++) {
      rev += (this.wantRevs - rev) * glide; gas += (this.wantGas - gas) * ease; revs = rev * (1 + wobble + dip);
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; const one = (seed >> 16) / 32768, two = ((seed << 16) >> 16) / 32768; // two noises from one draw
      plate += (open - plate) * swift; const omega = (revs * TAU) / 60, angle = omega * dt, w = at + 1; theta += revs * 6 * dt; if (theta >= 720) theta -= 720;
      // Waves arriving at the ends of each pipe. The crest of a loud one catches up with its foot.
      for (let j = 0; j <= duct; j++) {
        const m = mask[j], b = base[j], b2 = b + m + 1, d = delay[j], c = d | 0, h = d - c, k = far[j] * rasp;
        shock[j] += steep * ((j === duct ? 0 : k > 0.14 ? 0.14 : k < -0.14 ? -0.14 : k) - shock[j]);
        const df = d * (1 - shock[j]), a = df | 0, e = df - a, r = w - a, q = w - c;
        const f1 = (lowF[j] += dull[j] * (line[b + (r & m)] * (1 - e) + line[b + ((r - 1) & m)] * e - lowF[j]));
        const f2 = (lowB[j] += dull[j] * (line[b2 + (q & m)] * (1 - h) + line[b2 + ((q - 1) & m)] * h - lowB[j])); far[j] = f1 * keep[j]; near[j] = f2 * keep[j];
      }
      let torque = 0, knock = 0, drawn = 0; flow *= gasFade;
      const wall = 3300 * s.piston * (0.4 + omega * 2.2e-3) * dt;
      for (let c = 0; c < cyl; c++) {
        let a = theta - firing[c]; if (a < 0) a += 720; const was = turn[c]; turn[c] = a;
        if (was < ARM && a >= ARM) this.charge(c);
        if ((was < ivc && a >= ivc) || (was < evc && a >= evc)) tick += ticks * (0.6 + 0.5 * rnd.part()); // a valve lands
        const x = a * FINE, k = x | 0, e = x - k, v = volumes[k] + (volumes[k + 1] - volumes[k]) * e, before = press[c], shrink = (v - vol[c]) / v;
        let p = before * (1 - HEAT * shrink + 0.5 * HEAT * (HEAT - 1) * shrink * shrink);
        io[0] = 0; if (burning[c]) { io[0] = a > 360 ? a - 720 : a; this.burn(c); }
        const heat = io[0] - wall * (0.25 + p * 4e-7) * ((p * v) / (mass[c] * GAS) - 460);
        p += ((HEAT - 1) * heat) / v; if (p < 3000) p = 3000;
        if (angle > 1e-6) torque += ((0.5 * (before + p) - ATM) * (v - vol[c])) / angle;
        knock += p - before; press[c] = p; vol[c] = v; temp[c] = (p * v) / (mass[c] * GAS);
        if (a > evo && a < evc) {
          io[0] = p; io[1] = temp[c]; io[2] = v; io[3] = ATM + 2 * near[c]; io[4] = warm; io[5] = z[c]; io[6] = exhausts[k] + (exhausts[k + 1] - exhausts[k]) * e; this.valve();
          flows[c] = io[1] * (1 + turbulent * two); if (io[0] > 0) { flow += io[0] * dt * 6; warm += (temp[c] * 0.85 - warm) * io[0] * emptied; if (warm < 380) warm = 380; else if (warm > 1150) warm = 1150; }
          io[2] = warm; io[3] = 0; this.move(c);
        } else flows[c] = 0;
        if (a > ivo && a < ivc) {
          io[0] = press[c]; io[1] = temp[c]; io[2] = v; io[3] = plenum; io[4] = 315; io[5] = kneeP; io[6] = intakes[k] + (intakes[k + 1] - intakes[k]) * e; this.valve();
          drawn += io[1]; const md = io[0]; io[2] = 315; io[3] = 1;
          if (md >= 0) back[c] += md * dt * (1 - fresh[c] / mass[c]);
          else { const m = -md * dt, again = back[c] < m ? back[c] : m, part = m > 1e-15 ? again / m : 0; back[c] -= again; io[2] = 315 + 250 * part; io[3] = 1 - part; } // its own exhaust first
          this.move(c);
        }
        if (omega < 6) press[c] += (ATM - press[c]) * dt * 6;
      }
      // The inlet: cylinders draw on the plenum, the plenum on the duct through the throttle.
      io[0] = plenum; io[1] = 320; io[2] = s.plenum; io[3] = ATM + boost + 2 * near[duct]; io[4] = 310; io[5] = z[duct]; io[6] = s.throttle * plate; this.valve(); const ud = io[1];
      plenum += ((1.4 * dt) / s.plenum) * (drawn * plenum - io[0] * GAS * 312); if (plenum < 0.12 * ATM) plenum = 0.12 * ATM; if (omega < 6) plenum += (ATM - plenum) * dt * 3;
      this.hissIn += bright * (one - this.hissIn); this.ductTip += this.ductPole * (far[duct] - this.ductTip);
      const ductBack = -this.ductTip * 0.96, inlet = far[duct] + ductBack; let b = base[duct], m = mask[duct];
      line[b + (w & m)] = near[duct] + z[duct] * ud + this.hissIn * Math.abs(ud) * z[duct] * turbulent; line[b + m + 1 + (w & m)] = ductBack;
      // The exhaust: headers meet, then each joint sends part of the wave on and part of it back.
      let heard = 0;
      for (let k = 0; k < banks; k++) {
        const p0 = cyl + k * 3, p = p0 + 2; let top = y[p0] * near[p0], under = y[p0];
        for (let c = 0; c < cyl; c++) if (bank[c] === k) { top += y[c] * far[c]; under += y[c]; }
        let joint = (2 * top) / under;
        for (let c = 0; c < cyl; c++) if (bank[c] === k) { b = base[c]; m = mask[c]; line[b + (w & m)] = near[c] + z[c] * flows[c]; line[b + m + 1 + (w & m)] = joint - far[c]; }
        let into = joint - near[p0];
        for (let j = p0; j < p; j++) {
          joint = (2 * (y[j] * far[j] + y[j + 1] * near[j + 1])) / (y[j] + y[j + 1]);
          b = base[j]; m = mask[j]; line[b + (w & m)] = into; line[b + m + 1 + (w & m)] = joint - far[j]; into = joint - near[j + 1];
        }
        // The open end lets high notes out and sends most of the low ones back in, less of them the faster the gas blows; and the jet hisses.
        const wave = far[p], low = (tip[k] += tipPole[k] * (wave - tip[k])), again = -low * ending;
        hissHigh[k] += bright * ((k ? two : one) - hissHigh[k]); hissLow[k] += hiss * (hissHigh[k] - hissLow[k]);
        heard += wave - low + escapes * low + (hissHigh[k] - hissLow[k]) * Math.abs(wave - again) * jet;
        b = base[p]; m = mask[p]; line[b + (w & m)] = into; line[b + m + 1 + (w & m)] = again;
      }
      at = w;
      // The crank speeds up with every push and slows in between, but keeps to the revs it was given over time.
      meanTorque += slow * (torque - meanTorque); quick += fast * (torque - quick);
      if (omega < 25) wobble = lead = 0;
      else { wobble += ((torque - meanTorque) / (s.inertia * omega) - wobble * 24 - lead * 150) * swing; if (wobble > 0.05) wobble = 0.05; else if (wobble < -0.05) wobble = -0.05; lead += wobble * dt; }
      // The block rings with every jump in pressure and every valve that lands.
      const jump = knock * rate * 2.3e-9; thud += knocks * (jump - thud); const hit = jump - thud + tick * (0.6 + two) * 0.35; tick *= fade; let block = 0;
      for (let k = 0; k < ring.n; k++) { const x = ring.b[k] * hit, o = x + ring.z1[k]; ring.z1[k] = ring.z2[k] - ring.a1[k] * o; ring.z2[k] = -x - ring.a2[k] * o; block += o; }
      this.offEx += off * (heard - this.offEx); this.offIn += off * (inlet - this.offIn);
      const ex = (this.distant += away * (heard - this.offEx - this.distant)), inn = inlet - this.offIn;
      power[0] += ex * ex; power[1] += inn * inn; power[2] += block * block;
      let sound = ex * exGain + inn * inGain + block * blockGain;
      if (spin) { this.whistle += spin; if (this.whistle > TAU) this.whistle -= TAU; sound += Math.sin(this.whistle) * sings; }
      out[start + i] += sound; energy += sound * sound;
    }
    this.rev = rev; this.gas = gas; this.theta = theta; this.wobble = wobble; this.lead = lead; this.torque = meanTorque; this.quick = quick;
    this.flow = flow; this.plenum = plenum; this.at = at; this.tick = tick; this.thud = thud; this.revs = revs; this.seed = seed; this.plate = plate; this.warm = warm; power[3] += energy;
  }
}
