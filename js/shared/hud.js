// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The HUD both Classic and multiplayer show: sound label, health bar, a status line,
// gun slots, gas gauge, animal skill button and the thumbsticks. Each mode adds its own
// extras on top (classic/hud.js, mp/draw.js).

// ---------- where things go (shared by drawing and tap detection) ----------

const soundRect = () => ({ x: W - 150, y: 10, w: 140, h: 34 });
// The button under the sound label: Pause (Classic) or Leave (multiplayer).
const edgeButtonRect = () => ({ x: W - 150, y: 46, w: 140, h: 30 });

// Gun slots: along the bottom, or along the top on touch screens (away from the thumbs).
function slotRect(i) {
  if (state === 'swarm' && touchMode) return swarmSlotRect(i); // Bean Swarm has its own (swarm/draw.js)
  // bigger on phones held sideways; narrower when needed so every gun fits (leaving room for the
  // gas gauge in the bottom-right corner on computers)
  const [w0, h] = touchMode ? (W > H ? [150, 52] : [115, 46]) : [130, 42];
  const w = Math.min(w0, (W - (touchMode ? 40 : 250)) / GUNS.length - 8);
  return { x: 20 + i * (w + 8), y: touchMode ? 80 : H - 60, w, h };
}

// On narrow screens with the gun slots along the bottom, the gauge and skill button sit higher.
const hudLift = () => (!touchMode && W < 780 ? 50 : 0);

function skillRect() {
  if (state === 'swarm' && touchMode) return swarmSkillRect(); // Bean Swarm has its own (swarm/draw.js)
  // touch screens: up and to the left of the fire stick, where the right thumb can reach it
  if (touchMode) {
    const f = fireStickPos(), s = W > H ? 92 : 72; // bigger when the phone is sideways
    return { x: f.x - stickR() - s - 20, y: f.y - stickR() - 40, w: s, h: s };
  }
  return { x: W - 136, y: H - 190 - hudLift(), w: 72, h: 72 };
}

// ---------- the whole set ----------

// line: the status text under the health bar. camX/camY: the camera (for the aim marker);
// toScreen: where arena spots are on screen, for a camera that isn't the 2D one (3D Brawl).
function drawPlayerHud(line, camX, camY, toScreen = null) {
  drawBar(22, 22, 200, 14, Math.max(0, player.hp) / PLAYER.maxHp, hpColor(player.hp), 2);
  if (line) { textStyle(18, '#fff', { bold: true }); ctx.fillText(line, 20, 48, W - 190); } // (squeezed to fit beside the sound label)
  drawWeaponSlots();
  drawGasGauge();
  drawSkillButton(player.skillCd);
  drawTouchControls(camX, camY, toScreen);
  drawCallout(); // kill streaks (effects/feel.js)
}

// A tap on the shared HUD (skill button, sound, gun slots). Returns true if it was used,
// so it doesn't also grab a thumbstick.
function hudTap(x, y) {
  if (mySkill() && inside(x, y, skillRect())) { requestSkill(); return true; }
  if (inside(x, y, soundRect())) { sfx.toggleMute(); return true; }
  const i = GUNS.findIndex((g, i) => inside(x, y, slotRect(i)));
  if (i < 0) return false;
  if (player.owned[i] && player.gun !== i) switchGun(i);
  return true;
}

// Holds gun i (from a slot tap or a number key), after a short delay before it fires.
function switchGun(i) {
  player.gun = i;
  player.cd = 0.15;
}

// Number keys 1-6 pick a gun you own.
function gunKeys() {
  GUNS.forEach((g, i) => { if (keys[String(i + 1)] && player.owned[i] && player.gun !== i) switchGun(i); });
}

// ---------- pieces ----------

// Top-right corner: whether sound is on (tap it, or press M, to toggle).
function drawSoundIndicator() {
  const label = sfx.muted ? '🔇 Muted' : '🔊 Sound';
  drawEdgeLabel(soundRect(), touchMode ? label : `${label} (M)`, sfx.muted ? '#ff8a65' : '#aaa');
}

function drawWeaponSlots() {
  GUNS.forEach((g, i) => {
    const { x, y, w, h } = slotRect(i);
    const owned = player.owned[i], active = i === player.gun;
    ctx.globalAlpha = owned ? 1 : 0.3;
    box(x, y, w, h, active ? g.color : '#333');
    if (owned) drawGunIcon(i, x + 22, y + h / 2, 34);
    textStyle(Math.round(h * 0.3), active ? '#111' : '#ccc', { bold: true });
    const label = owned ? g.name.replace('Fart ', '') : '???';
    ctx.fillText(touchMode ? label : `${i + 1} ${label}`, x + 44, y + 5, w - 48);
    if (owned && player.gas < g.cost) {
      ctx.fillStyle = active ? '#7a1010' : '#ff8a65';
      ctx.fillText('NEEDS GAS', x + 44, y + h * 0.52, w - 48);
    }
  });
  ctx.globalAlpha = 1;
}

// A car-style fuel gauge: the needle sweeps from E (empty) to F (full).
function drawGasGauge() {
  const R = 70;
  // touch screens: bottom-centre, between the two thumbsticks
  const cx = touchMode ? W / 2 : W - R - 30, cy = H - 22 - hudLift();
  const frac = Math.max(0, player.gas) / PLAYER.maxGas, low = frac < 0.25;
  const at = (k, d) => [cx + Math.cos(Math.PI + k * Math.PI) * d, cy + Math.sin(Math.PI + k * Math.PI) * d];

  ctx.fillStyle = '#000b'; // dial face
  ctx.beginPath(); ctx.arc(cx, cy, R + 12, Math.PI, 0); ctx.closePath(); ctx.fill();

  ctx.lineWidth = 10; // coloured band: red near empty, brown, then green toward full
  for (const [a, b, col] of [[0, 0.25, '#c0392b'], [0.25, 0.6, '#b08a3a'], [0.6, 1, '#8fbf3a']]) {
    ctx.strokeStyle = col;
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI + a * Math.PI, Math.PI + b * Math.PI); ctx.stroke();
  }

  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; // tick marks and labels
  textStyle(13, '#fff', { bold: true, align: 'center', base: 'middle' });
  ['E', '¼', '½', '¾', 'F'].forEach((label, i) => {
    ctx.beginPath(); ctx.moveTo(...at(i / 4, R - 8)); ctx.lineTo(...at(i / 4, R + 6)); ctx.stroke();
    ctx.fillText(label, ...at(i / 4, R - 20));
  });

  ctx.strokeStyle = low ? '#ff5252' : '#ffd54f'; ctx.lineWidth = 4; // needle
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...at(frac, R - 4)); ctx.stroke();
  circle(cx, cy, 6, '#ddd');

  const blink = low && (performance.now() / 250 | 0) % 2; // label (flashes when low)
  textStyle(12, blink ? '#ff5252' : '#fff', { bold: true, align: 'center', base: 'middle' });
  ctx.fillText(low ? 'LOW GAS' : 'GAS', cx, cy - 26);
}

// The animal skill button. cd: seconds until the skill is ready again.
function drawSkillButton(cd) {
  const sk = mySkill();
  if (!sk) return;
  const r = skillRect(), cx = r.x + r.w / 2, cy = r.y + r.h / 2, R = r.w / 2;
  const ready = cd <= 0;
  circle(cx, cy, R, ready ? '#3a3d26' : '#1e2027');
  ctx.save();
  ctx.translate(cx, cy - 4);
  ctx.globalAlpha = ready ? 1 : 0.45;
  drawAnimal(myAnimal, R * 0.42);
  ctx.restore();
  if (!ready) { // a dark wedge that shrinks as the skill recharges
    ctx.fillStyle = '#000a';
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, cd / sk.cooldown)); ctx.fill();
    textStyle(22, '#fff', { bold: true, align: 'center', base: 'middle' });
    ctx.fillText(String(Math.ceil(cd)), cx, cy);
  }
  ring(cx, cy, R, ready ? '#d4dc5a' : '#555', 3);
  textStyle(12, ready ? '#d4dc5a' : '#999', { bold: true, align: 'center' });
  ctx.fillText(touchMode ? sk.name : `${sk.name} (E)`, cx, r.y + r.h + 4);
}
