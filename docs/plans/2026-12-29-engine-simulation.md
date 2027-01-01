# Engine and motor sound from a live simulation

Asked for by Julian on 29 December 2026: rebuild Straits Run's engine noise as a simulation, something like
[firing-order](https://github.com/Meenic/firing-order) (MIT), and do something similar for electric motor whine.

**Ends at a listening page.** Moving the game's sound over is a later assignment. `CarSound`, `engineLoop`, `motorLoop`, `VOICES` and
every voice id keep working as they are. No starter crank is made here: the game plays its own.

## Today

`synth.ts` adds decaying sines at each firing to make four loops per engine (2 revs x 2 loads). `carsound.ts` pitch-shifts and
crossfades them, so an exhaust's resonances slide with the revs, which real ones do not. A motor is one loop of three or four sines.

## Design

New files in `src/audio/sim/`, without browser APIs except in the last two:

| File | Job |
|---|---|
| `dsp.ts` | Noise, filters and level control shared by both models |
| `engine-spec.ts` | Turns an `Engine` from `engines.ts` into sizes: bore, valves, pipes, idle, redline, casing |
| `engine-sim.ts` | The engine |
| `motor-spec.ts` | Pole pairs, slots, gear teeth, switching frequency and casing of each motor id |
| `motor-sim.ts` | The motor |
| `voice-sim.ts` | One voice: engine, motor or both, levels matched, one block at a time |
| `loops.ts` | Seamless loops at given revs and load, from the same models |
| `worklet.ts` | The `AudioWorkletProcessor` |
| `live.ts` | The node the game would use: loads the worklet, fits a voice, sets the parameters |

**Engine.** Each cylinder has volume, pressure, temperature and gas mass. Valves open by crank angle and let gas through. The charge
burns over a range of crank angle, a little differently every time; exhaust gas left behind weakens the next burn. Pressure waves run both
ways along a header for each cylinder, then a front pipe, a silencer and a tailpipe for each bank, and reflect at every joint. A plenum,
throttle and inlet duct make the intake sound; the jump in cylinder pressure rings the block, which is where diesel knock comes from.
The caller gives the revs. The model rides a flywheel around them, so torque pulses waver the speed. From the model itself:

- *Idle:* a governor finds the air (diesel: fuel) at which the torque balances friction.
- *Overrun:* throttle shut well above idle stops the fuel; what is left is the engine pumping.
- *Limiter:* at the redline petrol engines lose the spark until the revs have dropped 2 %, then catch again. Diesels taper the fuel.

Left out against the reference: two-strokes, rotaries, starters, clutch, gearbox, car, propeller, intake runners, exhaust pops, and its 2x
oversampling. The gas flow, pipe and burn equations are ported, so its licence is kept in `src/audio/sim/`.

**Motor.** The shaft angle drives everything, so tones track speed exactly. Radial force follows the square of the field in the air gap:
a magnet part that is there without torque, a part that grows with torque and changes sign in regen, and a part with torque squared. That gives
force orders at 2p, 4p, 6p and 12p per turn (p pole pairs) and at the slot order. The inverter adds tones at its switching frequency and
twice that, with sidebands spaced by the electrical frequency. Gears add mesh tones for each stage; regen loads the other flank of the
teeth. All of it passes through casing resonances that stay put as the tones sweep through.
Slot, pole and tooth counts are typical of each kind of motor, not measured from the real unit.

**Worklet.** Parameters are AudioParams (revs, throttle, ignition, speed, torque), smoothed inside the model. Everything is allocated when a
voice is fitted, nothing in `process()`. Levels are worked out on the main thread before a voice is sent across.

**Level.** Real engines differ by 30 dB or more between idle and full throttle. A slow level control halves that in decibels, as a recorder
would, and a soft limiter keeps peaks below 1.

**Rejected.** Oversampling (doubles the cost; pipe losses leave little above 10 kHz), WebAssembly (needs a toolchain), more loops
crossfaded (the resonances would still slide).

## Expected outcomes

Fixed before the code was written. None may be loosened to pass; one that is wrong is reported with the reason.
"Every engine" is every engine in `VOICES` and `ENGINES`. dB are of RMS. Levels are the simulation's own output.

| # | Check | Expected |
|---|---|---|
| E1 | Every engine at 35, 60 and 90 % of redline, full throttle: the spectral line at the firing rate | within 0.5 % of revs/60 x cylinders/2 |
| E2 | Inline three to six, one exhaust, same points: share of the energy in half-order lines (up to twice the cylinder count) that is on multiples of the firing rate | at least 70 % |
| E3 | 180-degree twin: line at order 1 against the mean of orders 0.5 and 1.5 | at least 6 dB lower |
| E4 | Cross-plane V8 against the inline six, flat four with unequal headers against the inline four: share of energy off the firing rate's multiples | at least 3 times as much |
| E5 | Every engine at 50 % of redline, throttle 0.15 to 1: level | rises at least 3 dB |
| E6 | The same: energy above 1 kHz | rises at least 6 dB |
| E7 | Petrol engines, the same: spectral centroid, 20 Hz to 8 kHz (not diesels: they knock relatively most at light load) | at least 1.1 times as high |
| E8 | Overrun at 60 % of redline, throttle 0, after 0.5 s | no burns; at least 6 dB below full throttle; above -60 dBFS |
| E9 | Idle after 3 s | mean net torque within 10 % of friction torque; burns vary at least 1.5 times as much from one to the next as at full throttle |
| E10 | Petrol, revs held at the redline, full throttle | cuts 4 to 25 times a second, burning 10 to 90 % of the time, revs within 4 % of the redline |
| E11 | Diesel, the same | never cuts; fuel at most 70 % of full |
| M1 | Every motor at 20, 50 and 90 km/h: lines at orders 2p, 6p and the slot order | within 0.3 % of order x shaft speed |
| M2 | Switching sidebands of every motor with an inverter tone below 0.45 of the sample rate | within 0.5 % of carrier ± electrical frequency; the carrier does not move with speed |
| M3 | Every motor at 40 km/h, torque 0 to full: level | rises at least 6 dB |
| M4 | Every motor at 50 km/h, torque +0.6 against -0.6 | at least one of the main orders differs by 3 dB or more |
| M5 | Every motor at rest, no torque | below -80 dBFS |
| M6 | Order 6p swept onto the lowest casing resonance against 0.6 of that speed | at least 6 dB louder |
| H1 | Every hybrid with its engine running and stopped | firing line at least 20 dB lower when stopped, motor lines still there |
| G1 | Every voice through idle, full throttle, limiter, overrun or regen, ignition off | all samples finite, none above 1, fewer than 0.1 % above 0.95, offset at most 0.002 |
| G2 | Steps in throttle, revs, ignition, speed and torque: largest second difference within 150 ms of the step | at most 2 times the largest in the steady sound before or after; a planted step of 0.2 is caught |
| G3 | Engine at 0 rpm with the ignition off, after 1.5 s | below -70 dBFS |
| L1 | Loops of every engine: length, firing line, level | whole number of cycles; within 0.1 %; 0.24 RMS within 5 %, as today's |
| L2 | The same: jump across the seam | no larger than the largest inside the loop |
| L3 | Any two voices' loops | correlation below 0.97, as today's test asks of the old ones |
| P1 | Cost of every voice at 48 kHz on this PC (Ryzen 7 5800X, Node 24), measured with `tools/bench-sim.ts` | worst at most 10 % of real time |
| P2 | Garbage collections during 20 s of rendering after warm-up | none |
| W1 | Listening page in a real browser: every voice picked in turn, old and new, the automatic run | sound from both, no console errors |

Not covered by any of this: whether it sounds good, which is Julian's to judge, and the cost on a phone, which is unmeasured until a phone runs it.

## Wired into the game's sound (2 January 2027)

`CarSound` keeps its names and meanings. `driven.ts` plays the vehicle fitted by `setVoice()` or `setEngine()` live, on the road and in the garage.

- **Loops stay.** They play until the worklet has loaded, and for good if it fails, or if its cost is above 90 % of real time once or 45 % in
  two readings running (a reading comes every two seconds). A console warning says which.
- **Loudness.** `tools/match-levels.mjs` puts loops and live voice through the listening page's automatic run and writes the difference, one
  constant for each voice, to `sim/levels.ts`. Loops start at random points and add up or cancel by chance, so theirs is the mean of eight starts. So the average matches. The approved sound has a wider range, so its idle is quieter than the loops'.
- **Passing traffic** plays three loops from `loops.ts`, made one at a time just after the sound starts.
- **From the car to the model:** the redline and idle are the vehicle's own. Below 70 % of idle nothing burns, so a starter turns a dead engine.
  The throttle is shut for 0.15 s at a gear change. Without the pedal, a motor brakes in step with how fast the car slows. `ev`, which has no
  motor of its own, plays the `rear` one.
