// Animal skills: each animal's special move (settings in ANIMALS in config.js).
//
//   Pig   - Hog Roll:   roll forward fast, leaving a trail of fart clouds
//   Skunk - Stink Bomb: a huge fart cloud all around you
//
// Use it with E, Shift or right-click, or the round skill button on phones.
// This file does Classic mode and the skill button; in multiplayer the host decides
// what the skill does (js/mp/host.js) and the player only rolls themselves (client.js).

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

// ---------- the roll (shared by Classic and multiplayer) ----------

// Roll the way you're moving, or the way you're aiming if you're standing still.
function startRoll(sk, aim) {
  const m = moveInput();
  const len = Math.hypot(m.x, m.y);
  return {
    t: sk.dur, puffT: 0,
    dx: len > 0.1 ? m.x / len : Math.cos(aim),
    dy: len > 0.1 ? m.y / len : Math.sin(aim),
  };
}

// Moves `body` along the roll. dropPuff(x, y) is called every `sk.every` seconds (or null).
function rollStep(roll, body, sk, dt, maxX, maxY, dropPuff) {
  roll.t -= dt;
  body.x = clamp(body.x + roll.dx * sk.speed * dt, PLAYER.radius, maxX - PLAYER.radius);
  body.y = clamp(body.y + roll.dy * sk.speed * dt, PLAYER.radius, maxY - PLAYER.radius);
  roll.puffT -= dt;
  if (dropPuff && roll.puffT <= 0) { roll.puffT = sk.every; dropPuff(body.x, body.y); }
}

// How far round the animal has spun (it tumbles while rolling).
const rollSpin = (roll, sk) => (roll ? (sk.dur - roll.t) * 26 : 0);

// The look of a skill going off (used by Classic and multiplayer).
function skillEffects(kind, x, y) {
  if (kind === 'stink') {
    addShake(10);
    addRing(x, y, 200, '#a8c040');
    burst(x, y, '#a8c040', 40, 320);
    burst(x, y, '#6b7d2a', 20, 200);
    addFloater(x, y - 40, 'PSSSHHHHT!', '#c8e65a');
  } else if (kind === 'roll') {
    burst(x, y, '#f4a3b5', 12, 200);
    addFloater(x, y - 40, 'WHEEE!', '#fbd0da');
  }
}

// ---------- Classic mode ----------

function useSkillClassic() {
  const sk = mySkill();
  if (!sk) return;
  if (player.skillCd > 0) return skillNotReady(player.x, player.y, player.skillCd);
  player.skillCd = sk.cooldown;
  sfx.skill(sk.kind);
  skillEffects(sk.kind, player.x, player.y);
  if (sk.kind === 'roll') player.roll = startRoll(sk, aimAngle());
  else if (sk.kind === 'stink') fartBlob(player.x, player.y, sk);
}

// Called from updatePlayer. Returns true while rolling (the roll does the moving).
function updateSkillClassic(dt) {
  player.skillCd -= dt;
  if (takeSkillPress()) useSkillClassic();
  if (!player.roll) return false;
  const sk = mySkill();
  rollStep(player.roll, player, sk, dt, W, H, (x, y) => spawnCloud(x, y, sk.radius, sk));
  if (player.roll.t <= 0) player.roll = null;
  return true;
}

// ---------- the skill button (HUD) ----------

function skillRect() {
  const lift = !touchMode && W < 700 ? 50 : 0; // same lift as the gas gauge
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
