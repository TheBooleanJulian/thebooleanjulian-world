/** Loudness as broadcasters measure it (ITU-R BS.1770, one channel), so that old and new can be played equally loud. */
const RATE = 48000;

/** Renders `play(ctx, into)` for some seconds through the K-weighting filters. Gives the loudness in LUFS and the highest peak before them. */
export async function measure(seconds, play) {
  const ctx = new OfflineAudioContext(2, RATE * seconds, RATE), split = ctx.createChannelMerger(2), input = ctx.createGain(), shelf = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
  shelf.type = 'highshelf'; shelf.frequency.value = 1500; shelf.gain.value = 4; high.type = 'highpass'; high.frequency.value = 38; high.Q.value = -6;
  input.connect(shelf).connect(high).connect(split, 0, 0); input.connect(split, 0, 1); split.connect(ctx.destination); play(ctx, input);
  const done = await ctx.startRendering(), a = done.getChannelData(0), plain = done.getChannelData(1); let peak = 0; for (const x of plain) peak = Math.max(peak, Math.abs(x));
  // The mean of 0.4 s stretches, without the silent ones and those more than 10 below the rest.
  const size = RATE * 0.4, power = []; for (let i = 0; i + size <= a.length; i += size / 4) { let s = 0; for (let k = 0; k < size; k++) s += a[i + k] ** 2; power.push(s / size); }
  const lufs = p => -0.691 + 10 * Math.log10(p), mean = l => l.reduce((x, y) => x + y, 0) / Math.max(1, l.length), loud = power.filter(p => lufs(p) > -70), floor = lufs(mean(loud)) - 10;
  return { lufs: lufs(mean(loud.filter(p => lufs(p) > floor))), peak };
}
