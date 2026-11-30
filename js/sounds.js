// Sound effects, synthesised live with the Web Audio API (no sound files needed).
// Browsers only allow audio after the player clicks or presses a key, so the
// audio engine switches on at the first click/keypress. Press M to mute.

// ---------- the fart generator ----------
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

const sfx = (() => {
  let actx = null, master = null, noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem('fartwars-muted') === '1'; } catch (e) {}
  const lastPlayed = {};

  function unlock() {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      // compressor keeps lots of overlapping sounds from distorting
      const comp = actx.createDynamicsCompressor();
      master = actx.createGain();
      master.gain.value = 0.6;
      master.connect(comp);
      comp.connect(actx.destination);
      // 2 seconds of white noise, reused for every hissy/crunchy sound
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      loadSamples();
    }
    if (actx.state === 'suspended') actx.resume();
  }
  addEventListener('pointerdown', unlock);
  addEventListener('touchend', unlock); // some phones (iPhone) only allow audio to start on touchend
  addEventListener('keydown', unlock);

  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem('fartwars-muted', muted ? '1' : '0'); } catch (e) {}
  }
  addEventListener('keydown', e => {
    if (e.key.toLowerCase() === 'm' && !e.repeat) toggleMute();
  });

  // Returns false if sound is off, or if `name` played less than `gap` seconds ago
  // (stops rapid events like bullet hits from turning into a wall of noise).
  function ok(name, gap = 0) {
    if (!actx || muted) return false;
    const t = actx.currentTime;
    if (gap && lastPlayed[name] && t - lastPlayed[name] < gap) return false;
    lastPlayed[name] = t;
    return true;
  }

  // ---------- recorded sound files (SOUND_FILES in config.js) ----------
  // Online, files are decoded into Web Audio buffers (instant, overlapping playback,
  // and they work on phones because the audio engine was unlocked by a tap).
  // When the game is opened straight from disk (file://) the browser blocks fetching
  // files, so there we fall back to plain <audio> elements instead.
  // Downloading starts as soon as the page loads, so the files are ready sooner;
  // decoding waits until the audio engine exists (after the first tap).
  const samples = {};
  const fromDisk = location.protocol === 'file:';
  const urlFor = cfg => cfg.file.split('/').map(encodeURIComponent).join('/'); // escape odd characters

  // Download with a few retries (mobile connections drop requests sometimes).
  function download(url, tries = 4) {
    return fetch(url)
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .catch(err => {
        if (tries <= 1 || fromDisk) throw err;
        return new Promise(res => setTimeout(res, 1000)).then(() => download(url, tries - 1));
      });
  }

  // Start downloading every file right away (each file only once, even if used twice).
  const downloads = {};
  for (const cfg of Object.values(SOUND_FILES)) {
    const url = urlFor(cfg);
    if (!downloads[url]) {
      downloads[url] = download(url);
      downloads[url].catch(() => {}); // handled later, avoid "unhandled rejection" noise
    }
  }

  // Older iPhones only support the callback form of decodeAudioData, so wrap it.
  function decode(data) {
    return new Promise((resolve, reject) => {
      const p = actx.decodeAudioData(data, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    });
  }

  function loadSamples() {
    const decoded = {};
    for (const [key, cfg] of Object.entries(SOUND_FILES)) {
      const url = urlFor(cfg);
      let job = decoded[url] || downloads[url].then(decode).then(buffer => ({ buffer }));
      if (fromDisk) {
        // opened from disk: fetch is blocked, so use an <audio> element instead
        // (the time limit is a safety net in case decoding never finishes)
        const giveUp = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000));
        job = Promise.race([job, giveUp]).catch(() => {
          const audio = new Audio(url);
          audio.preload = 'auto';
          return { audio };
        });
      }
      decoded[url] = job;
      job.then(s => { samples[key] = { ...s, voices: [] }; })
         .catch(err => console.warn('Could not load sound', cfg.file, err)); // the synth sound is used instead
    }
  }

  // Plays the recorded sound for `key`. Returns false if there isn't one (yet).
  function playSample(key) {
    const s = samples[key], cfg = SOUND_FILES[key];
    if (!s) return false;

    s.voices = s.voices.filter(v => !v.done);
    if (cfg.maxVoices && s.voices.length >= cfg.maxVoices) s.voices.shift().stop();

    const rate = 1 + (Math.random() * 2 - 1) * (cfg.vary || 0);
    const vol = cfg.vol ?? 1;
    const voice = { done: false };

    if (s.buffer) {
      const src = actx.createBufferSource();
      src.buffer = s.buffer;
      src.playbackRate.value = rate;
      const g = actx.createGain();
      g.gain.value = vol;
      src.connect(g); g.connect(master);
      src.onended = () => { voice.done = true; };
      voice.stop = () => { // quick fade instead of a click
        const now = actx.currentTime;
        g.gain.setTargetAtTime(0, now, 0.015);
        src.stop(now + 0.08);
      };
      src.start();
    } else {
      const a = s.audio.cloneNode();
      a.volume = Math.min(1, vol * master.gain.value);
      a.playbackRate = rate;
      a.onended = () => { voice.done = true; };
      voice.stop = () => { a.pause(); voice.done = true; };
      a.play().catch(() => { voice.done = true; });
    }
    s.voices.push(voice);
    return true;
  }

  function envelope(gainNode, t, peak, dur, attack = 0.01) {
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.exponentialRampToValueAtTime(peak, t + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  // ---------- building blocks ----------

  // Plays a fart from fartWave() through a "body" filter:
  //   cutoff: how muffled it is (lower = deeper, more through-the-pants)
  //   body: boost around 180-250 Hz for a round, resonant tone
  function fart(opts) {
    const { dur = 0.3, vol = 0.3, cutoff = 900, body = 6, delay = 0 } = opts;
    const t = actx.currentTime + delay;
    const samples = fartWave(actx.sampleRate, opts);
    const buf = actx.createBuffer(1, samples.length, actx.sampleRate);
    buf.getChannelData(0).set(samples);

    const src = actx.createBufferSource();
    src.buffer = buf;

    const hp = actx.createBiquadFilter();    // cut rumble below hearing
    hp.type = 'highpass'; hp.frequency.value = 35;
    const res = actx.createBiquadFilter();   // rounded, resonant "cheek" tone
    res.type = 'peaking'; res.frequency.value = 180 + Math.random() * 80; res.Q.value = 1.2; res.gain.value = body;
    const lp = actx.createBiquadFilter();    // muffle
    lp.type = 'lowpass'; lp.frequency.value = cutoff * (0.85 + Math.random() * 0.3); lp.Q.value = 0.9;

    const g = actx.createGain();
    g.gain.value = vol;

    src.connect(hp); hp.connect(res); res.connect(lp); lp.connect(g); g.connect(master);
    src.start(t);
    return dur;
  }

  function tone({ type = 'sine', from, to = from, dur, vol = 0.2, delay = 0 }) {
    const t = actx.currentTime + delay;
    const osc = actx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = actx.createGain();
    envelope(g, t, vol, dur, 0.005);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  // Filtered noise with a sweeping filter: crunches, whooshes and booms.
  function hiss({ dur, vol = 0.2, from = 2000, to = 200, type = 'lowpass', delay = 0 }) {
    const t = actx.currentTime + delay;
    const n = actx.createBufferSource();
    n.buffer = noiseBuf;
    const f = actx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = actx.createGain();
    envelope(g, t, vol, dur, 0.005);
    n.connect(f); f.connect(g); g.connect(master);
    n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }

  // ---------- the game's sounds ----------
  // Fart settings: pitch/end (Hz, start→finish), dur (seconds), wet (juiciness),
  // sputter (how much it splutters out at the end), jitter (how uneven), cutoff (muffle).

  const shots = {
    pistol() {   // a crisp little "pfrt"
      fart({ dur: 0.17, pitch: 115, end: 90, wet: 0.15, sputter: 0.35, jitter: 0.15, cutoff: 1000, vol: 0.35 });
    },
    smg() {      // rapid "pt-pt-pt"
      if (!ok('smg', 0.045)) return;
      fart({ dur: 0.09, pitch: 140, end: 120, wet: 0.1, sputter: 0, jitter: 0.12, cutoff: 1100, vol: 0.22, vary: 0.25 });
    },
    shotgun() {  // a big wet blast
      fart({ dur: 0.5, pitch: 78, end: 52, wet: 0.5, sputter: 0.5, jitter: 0.25, cutoff: 750, vol: 0.5, body: 8 });
    },
    zooka() {    // launch: whoosh plus a deep push
      hiss({ dur: 0.35, vol: 0.18, from: 400, to: 2500, type: 'bandpass' });
      fart({ dur: 0.28, pitch: 60, end: 50, wet: 0.3, sputter: 0.2, cutoff: 600, vol: 0.4 });
    },
  };

  return {
    get muted() { return muted; },
    get on() { return !!actx; },
    // which recorded files have loaded, and how ('buffer' online, 'audio' from disk)
    get loaded() { return Object.fromEntries(Object.entries(samples).map(([k, s]) => [k, s.buffer ? 'buffer' : 'audio'])); },
    toggleMute,

    shot(kind) {
      if (!ok('shot')) return;
      if (playSample(kind)) return;     // recorded file, if there is one
      if (shots[kind]) shots[kind]();   // otherwise the synthesised fart
    },
    explosion() { // the Fartzooka's BRAAAP
      if (!ok('explosion')) return;
      hiss({ dur: 0.8, vol: 0.45, from: 1200, to: 60 });
      tone({ from: 80, to: 30, dur: 0.5, vol: 0.45 });
      // the recorded Fartzooka fart is still playing from the launch, so only add a synth fart without it
      if (!samples.zooka) fart({ dur: 1.3, pitch: 58, end: 36, wet: 0.55, sputter: 0.6, jitter: 0.3, cutoff: 650, vol: 0.6, body: 9, delay: 0.04 });
    },
    hit() {
      if (!ok('hit', 0.05)) return;
      tone({ type: 'triangle', from: 420, to: 250, dur: 0.05, vol: 0.08 });
    },
    splat() { // enemy dies
      if (!ok('splat', 0.06)) return;
      tone({ from: 380, to: 70, dur: 0.18, vol: 0.22 });
      hiss({ dur: 0.1, vol: 0.12, from: 1200, to: 200 });
    },
    eat() { // recorded file if there is one, otherwise: crunch, crunch, gulp... squeaky toot
      if (!ok('eat', 0.1)) return;
      if (playSample('eat')) return;
      hiss({ dur: 0.06, vol: 0.22, from: 1800, to: 800, type: 'bandpass' });
      hiss({ dur: 0.06, vol: 0.22, from: 1600, to: 700, type: 'bandpass', delay: 0.12 });
      tone({ from: 500, to: 200, dur: 0.12, vol: 0.15, delay: 0.25 });
      fart({ dur: 0.22, pitch: 210, end: 250, wet: 0, sputter: 0.3, jitter: 0.1, cutoff: 1800, vol: 0.22, body: 2, delay: 0.45 });
    },
    heal() {
      if (!ok('heal')) return;
      tone({ type: 'triangle', from: 520, dur: 0.1, vol: 0.15 });
      tone({ type: 'triangle', from: 780, dur: 0.15, vol: 0.15, delay: 0.1 });
    },
    gunPickup() {
      if (!ok('gunPickup')) return;
      [392, 523, 659, 784].forEach((f, i) => tone({ type: 'square', from: f, dur: 0.09, vol: 0.08, delay: i * 0.08 }));
    },
    hurt() {
      if (!ok('hurt', 0.1)) return;
      tone({ type: 'square', from: 220, to: 90, dur: 0.2, vol: 0.15 });
      hiss({ dur: 0.1, vol: 0.2, from: 800, to: 100 });
    },
    empty() { // out of gas: a thin, squeaky, sputtering wheeze
      if (!ok('empty', 0.5)) return;
      fart({ dur: 0.45, pitch: 280, end: 170, wet: 0.05, sputter: 0.85, jitter: 0.3, cutoff: 2200, vol: 0.25, body: 0 });
    },
    wave() { // a little fart fanfare when a wave starts
      if (!ok('wave')) return;
      [131, 175, 220].forEach((f, i) =>
        fart({ dur: i === 2 ? 0.35 : 0.14, pitch: f, end: f, wet: 0.05, sputter: i === 2 ? 0.4 : 0,
               jitter: 0.06, vary: 0, cutoff: 1500, vol: 0.3, delay: i * 0.15 }));
    },
    death() { // one long, deflating, tragic fart
      if (!ok('death')) return;
      fart({ dur: 2.4, pitch: 125, end: 42, wet: 0.35, sputter: 0.7, jitter: 0.3, cutoff: 850, vol: 0.55, body: 7 });
      tone({ type: 'triangle', from: 300, to: 150, dur: 1.2, vol: 0.08, delay: 0.3 });
    },
  };
})();
