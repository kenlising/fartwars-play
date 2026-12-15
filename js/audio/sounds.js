// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Sound effects, played with the Web Audio API: the recordings listed in SOUND_FILES
// (config.js), plus farts built by fart-synth.js for everything else.
// Browsers only allow audio after the player clicks or presses a key, so the
// audio engine switches on at the first click/keypress. Press M to mute; the volume is in Settings.

const sfx = (() => {
  let actx = null, master = null, noiseBuf = null;
  let muted = store.get('fartwars-muted') === '1';
  // volume (Settings, screens/settings.js): a quarter to full, kept on this device
  const VOLUMES = [0.25, 0.5, 0.75, 1];
  let volume = VOLUMES.includes(+store.get('fartwars-volume')) ? +store.get('fartwars-volume') : 1;
  const BASE_GAIN = 0.6;
  const lastPlayed = {};

  // iPhones normally silence web audio when the ring/silent switch is on silent.
  // 'playback' makes the game sound like a video does instead (the in-game mute still works).
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}

  function wake() { // restart audio (older iPhones don't return a promise here)
    try { const p = actx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }

  function unlock() {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      // compressor keeps lots of overlapping sounds from distorting
      const comp = actx.createDynamicsCompressor();
      master = actx.createGain();
      master.gain.value = BASE_GAIN * volume;
      master.connect(comp);
      comp.connect(actx.destination);
      // 2 seconds of white noise, reused for every hissy/crunchy sound
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      loadSamples();
    }
    // 'suspended' before the first tap; 'interrupted' on iPhones after a call, locking
    // the screen or switching apps. Either way, restart it.
    if (actx.state !== 'running') wake();
  }
  addEventListener('pointerdown', unlock);
  addEventListener('touchend', unlock); // some phones (iPhone) only allow audio to start on touchend
  addEventListener('click', unlock);
  addEventListener('keydown', unlock);
  // coming back to the game: try to restart audio straight away (the next tap also does)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && actx && actx.state !== 'running') wake();
  });

  function nextVolume() {
    volume = VOLUMES[(VOLUMES.indexOf(volume) + 1) % VOLUMES.length];
    store.set('fartwars-volume', String(volume));
    if (master) master.gain.value = BASE_GAIN * volume;
  }

  function toggleMute() {
    muted = !muted;
    store.set('fartwars-muted', muted ? '1' : '0');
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
  // A file marked lazy (the Bear's snore) is only downloaded once something asks for it (need),
  // when a Bear is around, so nobody downloads sounds they'll never hear.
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

  // Start downloading every file that isn't lazy right away (each file only once, even if used twice).
  const downloads = {};
  function startDownload(url) {
    if (!downloads[url]) {
      downloads[url] = download(url);
      downloads[url].catch(() => {}); // handled later, avoid "unhandled rejection" noise
    }
    return downloads[url];
  }
  const wanted = new Set(Object.keys(SOUND_FILES).filter(k => !SOUND_FILES[k].lazy));
  for (const k of wanted) startDownload(urlFor(SOUND_FILES[k]));

  // Older iPhones only support the callback form of decodeAudioData, so wrap it.
  function decode(data) {
    return new Promise((resolve, reject) => {
      const p = actx.decodeAudioData(data, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    });
  }

  const decoded = {};
  function loadSamples() { for (const key of wanted) loadSample(key); }
  function loadSample(key) {
    {
      const cfg = SOUND_FILES[key], url = urlFor(cfg);
      let job = decoded[url] || startDownload(url).then(decode).then(buffer => ({ buffer }));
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

  // ---------- the Fart Storm's rumble (one steady sound, faded up and down) ----------
  // Low noise through a growling filter that slowly rolls, with a grumbling wobble.
  // Built the first time it's needed, then left running (silent when not wanted).
  let rum = null;
  function buildRumble() {
    const n = actx.createBufferSource();
    n.buffer = noiseBuf; n.loop = true;
    const lp = actx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 220; lp.Q.value = 6;
    const wob = actx.createGain(), out = actx.createGain();
    out.gain.value = 0;
    const lfo = (hz, depth, param) => { // a slow wave moving a setting up and down
      const o = actx.createOscillator(), d = actx.createGain();
      o.frequency.value = hz; d.gain.value = depth;
      o.connect(d); d.connect(param); o.start();
    };
    lfo(0.6, 90, lp.frequency); // rolling
    lfo(3.5, 0.3, wob.gain);    // grumbling
    n.connect(lp); lp.connect(wob); wob.connect(out); out.connect(master);
    n.start();
    return out;
  }
  // level: 0 (silent) to 1 (in the storm). Call every frame; it fades smoothly.
  function rumble(level) {
    if (!actx) return;
    const target = muted || document.hidden ? 0 : level;
    if (!rum && target <= 0) return;
    if (!rum) rum = buildRumble();
    rum.gain.setTargetAtTime(target * 0.5, actx.currentTime, 0.25);
    // in the gas: now and then a deep, gassy burp
    if (target >= 1 && Math.random() < 0.02 && ok('rumble-burp', 1.4)) {
      fart({ dur: 0.6, pitch: 55, end: 38, wet: 0.4, sputter: 0.4, jitter: 0.3, cutoff: 500, vol: 0.35, body: 8 });
    }
  }

  // ---------- the game's sounds ----------
  // Fart settings: pitch/end (Hz, start→finish), dur (seconds), wet (juiciness),
  // sputter (how much it splutters out at the end), jitter (how uneven), cutoff (muffle).

  const shots = {
    sniper() {   // a sharp crack, then a long squeaky fart
      hiss({ dur: 0.12, vol: 0.3, from: 3000, to: 800 });
      fart({ dur: 0.45, pitch: 170, end: 120, wet: 0.1, sputter: 0.2, jitter: 0.1, cutoff: 1400, vol: 0.35 });
    },
    bubble() {   // a quick "bloop"
      if (!ok('bubble', 0.06)) return;
      tone({ from: 300, to: 900, dur: 0.12, vol: 0.18 });
    },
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
    rumble,
    get volume() { return volume; },
    nextVolume,
    // a lazy recording is wanted (a Bear is around): download it now, so it's ready for the nap
    need(key) {
      if (!SOUND_FILES[key] || wanted.has(key)) return;
      wanted.add(key);
      startDownload(urlFor(SOUND_FILES[key]));
      if (actx) loadSample(key);
    },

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
    skill(kind) { // animal skills (see skills.js): recordings where one fits, built sounds otherwise
      if (!ok('skill:' + kind, 0.15)) return;
      const bigFart = () => playSample('zooka') || fart({ dur: 1.4, pitch: 70, end: 40, wet: 0.6, sputter: 0.5, jitter: 0.3, cutoff: 700, vol: 0.6, body: 9 });
      const fartBlast = () => playSample('shotgun') || fart({ dur: 0.5, pitch: 120, end: 70, wet: 0.3, sputter: 0.3, cutoff: 900, vol: 0.45 });
      const toot = () => playSample('pistol') || fart({ dur: 0.2, pitch: 115, end: 90, wet: 0.15, sputter: 0.35, cutoff: 1000, vol: 0.35 });
      const sounds = {
        stink: () => { hiss({ dur: 0.9, vol: 0.3, from: 3000, to: 300, type: 'bandpass' }); playSample('skunk') || bigFart(); }, // Fart 11
        roll: fartBlast,                                                                     // Fart 5
        stampede: () => { tone({ type: 'sawtooth', from: 160, to: 110, dur: 0.5, vol: 0.12 }); bigFart(); }, // moo + Fart 29
        land: toot,                                                                          // Fart 3
        carrotHit: fartBlast,                                                                // Fart 5
        hibernate: () => (sfx.need('snore'), playSample('snore')) || tone({ from: 300, to: 120, dur: 0.6, vol: 0.15 }), // the snore recording
        bamboo: () => playSample('eat') || fart({ dur: 0.3, pitch: 160, end: 220, wet: 0.1, sputter: 0.2, cutoff: 1500, vol: 0.3 }), // munching bamboo
        nine: () => [660, 880].forEach((f, i) => tone({ type: 'triangle', from: f, dur: 0.12, vol: 0.12, delay: i * 0.1 })),
        saved: () => [880, 660, 990].forEach((f, i) => tone({ type: 'triangle', from: f, dur: 0.12, vol: 0.15, delay: i * 0.09 })),
        fetch: () => tone({ type: 'square', from: 500, to: 900, dur: 0.15, vol: 0.08 }),
        leap: () => tone({ type: 'triangle', from: 200, to: 700, dur: 0.25, vol: 0.15 }),
        sneak: () => hiss({ dur: 0.4, vol: 0.18, from: 600, to: 3000, type: 'bandpass' }),
        carrot: () => tone({ type: 'triangle', from: 400, to: 800, dur: 0.15, vol: 0.12 }),
      };
      (sounds[kind] || fartBlast)();
    },
    streak(n) { // kill streak: a rising little fart fanfare, longer for bigger streaks
      if (!ok('streak', 0.3)) return;
      const notes = [175, 220, 262, 330, 392].slice(0, Math.min(5, n + 1));
      notes.forEach((f, i) => fart({ dur: i === notes.length - 1 ? 0.3 : 0.12, pitch: f, end: f * 1.05, wet: 0.05,
        sputter: 0.2, jitter: 0.06, vary: 0, cutoff: 1600, vol: 0.3, delay: i * 0.1 }));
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
