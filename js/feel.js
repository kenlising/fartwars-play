// Game feel ("juice"): little touches that make hits and knockouts feel good.
//   - damage numbers that pop up where a hit lands
//   - knocked-out enemies and players deflate like balloons and zip away
//   - kill-streak callouts ("DOUBLE TOOT!") for knockouts close together
//   - a tiny hit-pause on big moments (Classic only)
//   - a short phone buzz on hits and knockouts (phones that support it; muting stops it too)
// Used by Classic and multiplayer alike.

// ---------- damage numbers ----------
let dmgNums = [];

function addDamageNumber(x, y, amount, color = '#fff') {
  const n = Math.round(amount);
  if (!(n > 0)) return;
  // fast guns hit many times a second: add to a fresh number at the same spot instead of stacking dozens
  const near = dmgNums.find(d => d.life > 0.45 && d.color === color && Math.hypot(d.x - x, d.y - y) < 30);
  if (near) { near.n += n; near.life = 0.75; near.pop = 1; return; }
  dmgNums.push({ x: x + (Math.random() - 0.5) * 12, y, n, color, life: 0.75, pop: 1 });
  if (dmgNums.length > 60) dmgNums.shift();
}

// ---------- deflating knockouts ----------
let deflaters = [];

// A balloon of radius r and colour that shrinks and zips around erratically as it deflates.
function deflate(x, y, r, color) {
  deflaters.push({ x, y, r, color, t: 0, dur: 0.75, ang: Math.random() * Math.PI * 2, puffT: 0 });
  if (deflaters.length > 40) deflaters.shift();
}

// ---------- kill streaks ----------
const STREAK_WINDOW = 3; // seconds between knockouts to keep a streak going
const STREAK_NAMES = { 2: 'DOUBLE TOOT!', 3: 'TRIPLE TOOT!', 4: 'GAS-TASTROPHE!', 5: 'UNSTOPPABLE STINK!' };
const streak = { n: 0, t: 0 };
let callout = null; // { text, t } shown big in the middle of the screen

// Call when you knock something out.
function registerKill() {
  streak.n = streak.t > 0 ? streak.n + 1 : 1;
  streak.t = STREAK_WINDOW;
  buzz(25);
  if (streak.n < 2) return;
  callout = { text: STREAK_NAMES[Math.min(streak.n, 5)], t: 1.6 };
  sfx.streak(streak.n);
  buzz([30, 40, 30]);
}

// ---------- hit-pause and buzz ----------
let hitStop = 0; // seconds the action freezes for (Classic)
function addHitStop(seconds) { hitStop = Math.max(hitStop, seconds); }

// Phone vibration: only on touch screens, only if the phone supports it, never while muted.
function buzz(pattern) {
  if (!touchMode || sfx.muted || !navigator.vibrate) return;
  try { navigator.vibrate(pattern); } catch (e) {}
}

function resetFeel() {
  dmgNums = []; deflaters = []; streak.n = 0; streak.t = 0; callout = null; hitStop = 0;
}

// ---------- every frame ----------

function updateFeel(dt) {
  for (const d of dmgNums) { d.y -= 45 * dt; d.life -= dt; d.pop = Math.max(0, d.pop - dt * 6); }
  dmgNums = dmgNums.filter(d => d.life > 0);
  for (const b of deflaters) {
    b.t += dt;
    b.ang += (Math.random() - 0.5) * 14 * dt;          // wobbly flight
    const sp = 380 * (1 - b.t / b.dur);
    b.x += Math.cos(b.ang) * sp * dt; b.y += Math.sin(b.ang) * sp * dt;
    b.puffT -= dt;
    if (b.puffT <= 0) { b.puffT = 0.04; particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.3, color: '#a8c040' }); } // its gas escaping
  }
  deflaters = deflaters.filter(b => b.t < b.dur);
  streak.t -= dt;
  if (callout && (callout.t -= dt) <= 0) callout = null;
}

// In the arena (drawn with the camera).
function drawFeel() {
  for (const b of deflaters) {
    const k = 1 - b.t / b.dur;
    ctx.globalAlpha = Math.min(1, k * 2);
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r * (0.25 + 0.75 * k) * 1.15, b.r * (0.25 + 0.75 * k) * 0.85, b.ang, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const d of dmgNums) {
    ctx.globalAlpha = Math.min(1, d.life * 3);
    ctx.font = `bold ${Math.round(14 + d.pop * 6)}px system-ui`;
    ctx.fillStyle = '#000'; ctx.fillText(String(d.n), d.x + 1, d.y + 1);
    ctx.fillStyle = d.color; ctx.fillText(String(d.n), d.x, d.y);
  }
  ctx.globalAlpha = 1;
}

// On top of the HUD.
function drawCallout() {
  if (!callout) return;
  const age = 1.6 - callout.t;
  const scale = age < 0.15 ? 0.6 + age / 0.15 * 0.6 : 1.2 - Math.min(0.2, (age - 0.15)); // pops in, settles
  ctx.save();
  ctx.translate(W / 2, H * 0.3);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, callout.t * 2);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 40px system-ui';
  const fit = Math.min(1, (W - 40) / ctx.measureText(callout.text).width);
  ctx.font = `bold ${Math.floor(40 * fit)}px system-ui`;
  ctx.lineWidth = 6; ctx.strokeStyle = '#000';
  ctx.strokeText(callout.text, 0, 0);
  ctx.fillStyle = '#ffe082'; ctx.fillText(callout.text, 0, 0);
  ctx.restore();
}
