// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The fart generator: builds fart sounds from scratch as raw audio samples.
// Used by sounds.js for every sound that has no recording.
//
// A real fart is air forcing its way through a flappy opening: a train of
// irregular little pops, not a smooth tone. So we build the waveform pop by pop:
//   - each pop is a short lopsided pulse (the "flap" opening and snapping shut)
//   - the gap between pops sets the pitch, and it's randomly uneven (jitter)
//   - each pop has a random strength, which gives the rippling, rubbery texture
//   - the pitch drifts and bends over time instead of staying steady
//   - wet: crackly noise riding on each pop (higher = juicier)
//   - sputter: near the end, pops get weaker, slower and start skipping as it runs out
// Returns raw samples (numbers between -1 and 1) at sample rate `sr`.
function fartWave(sr, { dur = 0.3, pitch = 90, end = pitch * 0.7, jitter = 0.18,
                        wet = 0.25, sputter = 0.4, vary = 0.12 }) {
  const n = Math.max(1, Math.floor(dur * sr));
  const out = new Float32Array(n);
  const p0 = pitch * (1 - vary / 2 + Math.random() * vary); // every fart is a bit different
  const p1 = end * p0 / pitch;
  const wobRate = 3 + Math.random() * 5, wobPh = Math.random() * 6.28;
  let drift = 0;   // slow random walk on pitch
  let i = 0;

  while (i < n) {
    const x = i / n; // 0 → 1 through the sound

    // pitch: slides from start to end, with a wobble and a random drift
    drift = Math.max(-0.2, Math.min(0.2, drift * 0.97 + (Math.random() - 0.5) * 0.06));
    let f = (p0 + (p1 - p0) * Math.pow(x, 0.8)) * (1 + 0.07 * Math.sin(6.28 * wobRate * x * dur + wobPh) + drift);

    // loudness: quick start, rippling middle, fade out
    let amp = Math.min(1, x / 0.04) * (x > 0.85 ? (1 - x) / 0.15 : 1);
    amp *= 0.55 + 0.45 * Math.random() * Math.random() + 0.25 * Math.random();

    // sputter: towards the end it runs out of air
    const s = sputter > 0 ? Math.max(0, (x - (1 - sputter)) / sputter) : 0;
    if (s > 0) {
      f *= 1 - 0.45 * s;                               // slows down
      amp *= 1 - 0.5 * s;                              // weakens
      if (Math.random() < s * 0.55) amp *= 0.05;       // skips pops
    }

    // gap until the next pop (uneven = more natural)
    const period = Math.max(8, Math.floor(sr / Math.max(20, f) * (1 + jitter * (Math.random() - 0.5) * 2)));
    const open = 0.35 + Math.random() * 0.35;          // how much of the gap the flap is open
    const crackle = wet * (0.4 + Math.random());

    for (let k = 0; k < period && i < n; k++, i++) {
      const ph = k / period;
      // lopsided pulse: rises, then snaps shut faster than it opened
      let v = ph < open ? Math.sin(Math.PI * Math.pow(ph / open, 0.7)) : 0;
      v = v * amp;
      // wet crackle, strongest right as the flap opens
      v += (Math.random() * 2 - 1) * crackle * amp * (ph < open ? 1 : 0.25);
      out[i] = v;
    }
  }

  // remove the DC offset (pulses are all positive) and normalise to full volume
  let mean = 0;
  for (let j = 0; j < n; j++) mean += out[j];
  mean /= n;
  let peak = 0;
  for (let j = 0; j < n; j++) { out[j] -= mean; peak = Math.max(peak, Math.abs(out[j])); }
  if (peak > 0) for (let j = 0; j < n; j++) out[j] /= peak;
  return out;
}

