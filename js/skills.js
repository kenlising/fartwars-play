// Animal skills: the parts shared by Classic and multiplayer.
// Each animal's skill and its numbers are in ANIMALS in config.js.
//
//   Pig    Hog Roll      roll forward leaving a fart trail
//   Skunk  Stink Bomb    huge fart cloud around you
//   Cat    Nine Lives    survive the next knockout on 1 health
//   Dog    Fetch!        pull nearby food and guns to you
//   Bear   Hibernate     curl up: almost no damage, and heal
//   Frog   Leap          jump where you aim, splash on landing
//   Panda  Bamboo Bloat  full gas and free shots
//   Fox    Sly Sneak     invisible to enemies
//   Bunny  Carrot Toss   a carrot that bursts into a fart cloud
//   Cow    Stampede      charge and knock everyone aside
//
// What each skill does: Classic in skills-classic.js, multiplayer in mp/host-skills.js.
// This file has the controls (E / Shift / right-click / the skill button), the skill
// timers every player carries, the moves (dash and leap), the carrots, and the drawing.

let skillPressed = false; // set by a key, right-click or the button; used once by the game

function mySkill() { return ANIMALS[myAnimal].skill || null; }

function requestSkill() {
  if (state === 'play' || state === 'mp') skillPressed = true;
}
function takeSkillPress() {
  const p = skillPressed;
  skillPressed = false;
  return p;
}

addEventListener('keydown', e => {
  if (!e.repeat && (e.key.toLowerCase() === 'e' || e.key === 'Shift')) requestSkill();
});

// "Not ready yet" message, at most once a second.
let skillNagT = 0;
function skillNotReady(x, y, cd) {
  const now = performance.now();
  if (now - skillNagT < 1000) return;
  skillNagT = now;
  addFloater(x, y - 34, `${mySkill().name} ready in ${Math.ceil(cd)}s`, '#aaa');
}

// ---------- skill timers each player carries ----------
// nine/hib/free/sneak: seconds left of Nine Lives, Hibernate, Bamboo Bloat (free shots), Sly Sneak
// dash: a Pig roll or Cow charge in progress   leap: a Frog jump in progress
// fetch: seconds of Dog's Fetch left (Classic)
const newFx = () => ({ nine: 0, hib: 0, free: 0, sneak: 0, fetch: 0, dash: null, leap: null });

function tickFx(fx, dt) {
  fx.nine -= dt; fx.hib -= dt; fx.free -= dt; fx.sneak -= dt;
}

// The same timers as one number, for sending over the network (and drawing other players).
const FX_BITS = { nine: 1, hib: 2, free: 4, sneak: 8, leap: 16, dash: 32 };
function fxBits(fx) {
  return (fx.nine > 0 ? 1 : 0) | (fx.hib > 0 ? 2 : 0) | (fx.free > 0 ? 4 : 0) |
         (fx.sneak > 0 ? 8 : 0) | (fx.leap ? 16 : 0) | (fx.dash ? 32 : 0);
}

// ---------- moves ----------

// Dash (Pig roll, Cow charge): the way you're moving, or the way you're aiming if standing still.
function startDash(sk, aim) {
  const m = moveInput();
  const len = Math.hypot(m.x, m.y);
  return {
    t: sk.dur, puffT: 0, kind: sk.kind, hit: new Set(),
    dx: len > 0.1 ? m.x / len : Math.cos(aim),
    dy: len > 0.1 ? m.y / len : Math.sin(aim),
  };
}

// Moves `body` along the dash. dropPuff(x, y) is called every `sk.every` seconds (if given).
function dashStep(dash, body, sk, dt, maxX, maxY, dropPuff) {
  dash.t -= dt;
  body.x = clamp(body.x + dash.dx * sk.speed * dt, PLAYER.radius, maxX - PLAYER.radius);
  body.y = clamp(body.y + dash.dy * sk.speed * dt, PLAYER.radius, maxY - PLAYER.radius);
  dash.puffT -= dt;
  if (dropPuff && sk.every && dash.puffT <= 0) { dash.puffT = sk.every; dropPuff(body.x, body.y); }
}

// Where a jump or throw from (x, y) towards (tx, ty) lands: no further than `range`, inside the arena.
function landingSpot(x, y, tx, ty, range, maxX, maxY) {
  const d = Math.hypot(tx - x, ty - y);
  const k = d > range ? range / d : 1;
  return {
    x: clamp(x + (tx - x) * k, PLAYER.radius, maxX - PLAYER.radius),
    y: clamp(y + (ty - y) * k, PLAYER.radius, maxY - PLAYER.radius),
  };
}

// Frog leap: fly from where you are to the landing spot.
function startLeap(sk, x, y, tx, ty, maxX, maxY) {
  const to = landingSpot(x, y, tx, ty, sk.range, maxX, maxY);
  return { t: sk.dur, dur: sk.dur, x0: x, y0: y, x1: to.x, y1: to.y };
}
function leapStep(leap, body, dt) {
  leap.t = Math.max(0, leap.t - dt);
  const k = 1 - leap.t / leap.dur;
  body.x = leap.x0 + (leap.x1 - leap.x0) * k;
  body.y = leap.y0 + (leap.y1 - leap.y0) * k;
}
// How high the frog is (0 on the ground, 1 at the top of the jump).
const leapHeight = leap => (leap ? Math.sin(Math.PI * (1 - leap.t / leap.dur)) : 0);

// ---------- carrots (Bunny) ----------
// In Classic a carrot lands and bursts here (onLand); in multiplayer these are only
// for show and the host decides what happens when they land.
let carrots = [];

function throwCarrot(x0, y0, x1, y1, dur, onLand = null) {
  carrots.push({ x0, y0, x1, y1, t: 0, dur, onLand });
  if (carrots.length > 30) carrots.shift();
}

function updateCarrots(dt) {
  for (const c of carrots) {
    c.t += dt;
    if (c.t >= c.dur && !c.done) { c.done = true; if (c.onLand) c.onLand(c.x1, c.y1); }
  }
  carrots = carrots.filter(c => !c.done);
}

function drawCarrots() {
  for (const c of carrots) {
    const k = Math.min(1, c.t / c.dur);
    const x = c.x0 + (c.x1 - c.x0) * k, y = c.y0 + (c.y1 - c.y0) * k;
    const h = Math.sin(Math.PI * k) * 60; // arcs up and down
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, y, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(x, y - h);
    ctx.rotate(c.t * 14);
    ctx.fillStyle = '#f08a24';
    ctx.beginPath(); ctx.moveTo(-5, -9); ctx.lineTo(5, -9); ctx.lineTo(0, 11); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5cb83a';
    ctx.beginPath(); ctx.ellipse(-3, -12, 2.5, 5, -0.4, 0, Math.PI * 2); ctx.ellipse(3, -12, 2.5, 5, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// ---------- how skills look and sound when they go off ----------

function skillEffects(kind, x, y) {
  const fx = {
    stink:    () => { addShake(10); addRing(x, y, 200, '#a8c040'); burst(x, y, '#a8c040', 40, 320); addFloater(x, y - 40, 'PSSSHHHHT!', '#c8e65a'); },
    roll:     () => { burst(x, y, '#f4a3b5', 12, 200); addFloater(x, y - 40, 'WHEEE!', '#fbd0da'); },
    nine:     () => { addRing(x, y, 50, '#ffd54f'); addFloater(x, y - 40, 'Nine Lives!', '#ffd54f'); },
    saved:    () => { addShake(8); addRing(x, y, 80, '#ffd54f'); burst(x, y, '#ffd54f', 30, 260); addFloater(x, y - 40, 'SAVED BY A WHISKER!', '#ffd54f'); },
    fetch:    () => { addRing(x, y, 120, '#ecd2ad'); addFloater(x, y - 40, 'Fetch!', '#ecd2ad'); },
    hibernate:() => { addFloater(x, y - 40, 'Zzz…', '#9fc3ff'); },
    leap:     () => { burst(x, y, '#6cc24a', 10, 150); addFloater(x, y - 40, 'BOING!', '#c6ec9f'); },
    land:     () => { addShake(9); addRing(x, y, 110, '#6cc24a'); burst(x, y, '#a8c040', 24, 260); addFloater(x, y - 30, 'SPLAT!', '#c6ec9f'); },
    bamboo:   () => { burst(x, y, '#7bd36a', 20, 200); addFloater(x, y - 40, 'Bamboo Bloat! Free farts!', '#c8e65a'); },
    sneak:    () => { burst(x, y, '#888', 16, 160); addFloater(x, y - 40, 'Poof!', '#bbb'); },
    carrot:   () => { addFloater(x, y - 40, 'Yeet!', '#f7b6c8'); },
    carrotHit:() => { addShake(7); addRing(x, y, 80, '#f08a24'); burst(x, y, '#f08a24', 20, 260); burst(x, y, '#a8c040', 20, 200); },
    stampede: () => { addShake(8); burst(x, y, '#f5f5f0', 16, 220); addFloater(x, y - 40, 'MOOOO!', '#fff'); },
  }[kind];
  if (fx) fx();
}

// ---------- drawing a player's skill state ----------

// Extra things drawn around a player: halo (Nine Lives), Zzz (Hibernate), green glow (free shots).
function drawFxAura(bits, x, y) {
  const t = performance.now() / 1000;
  if (bits & FX_BITS.nine) {
    ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(x, y, PLAYER.radius + 7, t, t + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (bits & FX_BITS.free) {
    ctx.strokeStyle = `rgba(123, 211, 106, ${0.5 + 0.3 * Math.sin(t * 8)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, PLAYER.radius + 4, 0, Math.PI * 2); ctx.stroke();
  }
  if (bits & FX_BITS.hib) {
    ctx.fillStyle = 'rgba(120, 160, 255, 0.35)';
    ctx.beginPath(); ctx.arc(x, y, PLAYER.radius + 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('z'.repeat(1 + (t * 2 | 0) % 3), x + 12, y - 12 - (t * 10 % 6));
  }
}

// How to draw a player with these skills going: see-through when sneaking, lifted when leaping.
// isMe: drawing yourself (a sneaking Fox vanishes completely for everyone else).
function fxLook(bits, leap, isMe) {
  const sneaking = bits & FX_BITS.sneak;
  return {
    alpha: sneaking ? (isMe ? 0.4 : 0) : 1, // invisible to everyone else (you see a ghost of yourself)
    hideLabel: !!(sneaking && !isMe),
    lift: leap ? leapHeight(leap) * 40 : (bits & FX_BITS.leap ? 25 : 0),
  };
}

// The Pig tumbles while it rolls (dash: our own roll; bits: someone else's).
function fxSpin(animal, dash, bits) {
  const sk = (ANIMALS[animal] || {}).skill;
  if (!sk || sk.kind !== 'roll') return 0;
  if (dash) return (sk.dur - dash.t) * 26;
  return bits & FX_BITS.dash ? performance.now() / 20 : 0;
}

// ---------- the skill button (HUD) ----------

function skillRect() {
  // touch screens: up and to the left of the fire stick, where the right thumb can reach it
  if (touchMode) {
    const f = fireStickPos(), s = W > H ? 92 : 72; // bigger when the phone is sideways
    return { x: f.x - stickR() - s - 20, y: f.y - stickR() - 40, w: s, h: s };
  }
  const lift = W < 780 ? 50 : 0; // same lift as the gas gauge
  return { x: W - 136, y: H - 190 - lift, w: 72, h: 72 };
}

// cd: seconds until the skill is ready again
function drawSkillButton(cd) {
  const sk = mySkill();
  if (!sk) return;
  const r = skillRect(), cx = r.x + r.w / 2, cy = r.y + r.h / 2, R = r.w / 2;
  const ready = cd <= 0;
  ctx.fillStyle = ready ? '#3a3d26' : '#1e2027';
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(cx, cy - 4);
  ctx.globalAlpha = ready ? 1 : 0.45;
  drawAnimal(myAnimal, R * 0.42);
  ctx.restore();
  ctx.globalAlpha = 1;
  if (!ready) { // a dark wedge that shrinks as the skill recharges
    ctx.fillStyle = '#000a';
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, cd / sk.cooldown)); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.ceil(cd)), cx, cy);
  }
  ctx.strokeStyle = ready ? '#d4dc5a' : '#555'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = ready ? '#d4dc5a' : '#999'; ctx.font = 'bold 12px system-ui';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText(touchMode ? sk.name : `${sk.name} (E)`, cx, r.y + r.h + 4);
}

// A tap on the skill button. Returns true if it was used.
function skillTap(x, y) {
  if (!mySkill() || !inside(x, y, skillRect())) return false;
  requestSkill();
  return true;
}
