// HUD and menu screens, drawn on top of the game.
function drawUI() {
  drawSoundIndicator();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  if (state === 'menu') return drawMenu();

  drawHealthBar();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 18px system-ui';
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(`Wave ${wave}   Score ${score}`, 20, 48);
  drawWeaponSlots();
  drawGasGauge();
  drawSkillButton(player.skillCd);
  drawTouchControls(cam.x, cam.y);
  if (state === 'play') { drawEnemyArrows(); drawPauseButton(); }
  drawCallout(); // kill streaks (feel.js)

  if (state === 'play' && enemies.length === 0 && wave > 0) {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 32px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(`Wave ${wave} cleared!`, W / 2, touchMode ? 150 : 80);
  }
  if (state === 'dead') {
    const record = newBest ? '🏆 NEW BEST SCORE!' : `Best: wave ${best.wave} · score ${best.score}`;
    centerText('YOU DIED', `Wave ${wave} · Score ${score}\n${record}\n\n${touchMode ? 'Tap' : 'Click'} to continue`);
  }
  if (state === 'play' && paused) centerText('PAUSED', touchMode ? 'Tap to carry on' : 'Click or press P to carry on');
}

// Red arrows at the edge of the screen pointing at enemies you can't see.
function drawEnemyArrows() {
  const m = 26; // how far in from the screen edge
  let shown = 0;
  for (const e of enemies) {
    const z = viewZoom(), sx = (e.x - cam.x) * z, sy = (e.y - cam.y) * z; // where it is on screen
    if (sx > -e.r * z && sx < W + e.r * z && sy > -e.r * z && sy < H + e.r * z) continue; // on screen
    // where the line from the screen's centre to the enemy crosses the edge
    const dx = sx - W / 2, dy = sy - H / 2;
    const k = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m) / Math.abs(dy || 1e-6));
    const ax = W / 2 + dx * k, ay = H / 2 + dy * k, ang = Math.atan2(dy, dx);
    const near = Math.hypot(e.x - player.x, e.y - player.y) < 700;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.globalAlpha = near ? 0.9 : 0.45; // closer ones stand out
    ctx.fillStyle = '#ff5252';
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -9); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill();
    ctx.restore();
    if (++shown >= 20) break;
  }
  ctx.globalAlpha = 1;
}

// ---------- main menu ----------

function menuLayout() {
  const w = Math.min(340, W - 40), h = 58, x = W / 2 - w / 2;
  const top = Math.max(140, H / 2 - 100);
  return {
    classic: { x, y: top, w, h },
    multi: { x, y: top + h + 16, w, h },
    ...youButtons(x, top + 2 * (h + 16), w),
    textY: top + 2 * (h + 16) + 58,
  };
}

function menuTap(x, y) {
  const L = menuLayout();
  if (inside(x, y, L.classic)) start();
  else if (inside(x, y, L.multi)) openMultiplayer();
  else if (inside(x, y, L.name)) changeName();
  else if (inside(x, y, L.look)) openLook('menu');
  else if (inside(x, y, soundRect())) sfx.toggleMute();
}

// The "your animal | your name" pair of buttons (main menu and multiplayer menu).
function youButtons(x, y, w) {
  const half = (w - 10) / 2;
  return { look: { x, y, w: half, h: 42 }, name: { x: x + half + 10, y, w: half, h: 42 } };
}

function drawYouButtons(L) {
  for (const r of [L.look, L.name]) {
    ctx.fillStyle = '#1e2027'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = '#555'; ctx.lineWidth = 1.5; ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
  ctx.save();
  ctx.translate(L.look.x + 24, L.look.y + L.look.h / 2 + 3);
  drawAnimal(myAnimal, 11);
  ctx.restore();
  ctx.fillStyle = '#eee'; ctx.font = '15px system-ui'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillText(`${ANIMALS[myAnimal].name} 🐾`, L.look.x + 44, L.look.y + L.look.h / 2, L.look.w - 50);
  ctx.textAlign = 'center';
  ctx.fillText(`${playerName} ✏️`, L.name.x + L.name.w / 2, L.name.y + L.name.h / 2, L.name.w - 12);
}

function drawMenuButton(r, title, sub, color) {
  ctx.fillStyle = color;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = '#111';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.font = 'bold 20px system-ui';
  ctx.fillText(title, r.x + r.w / 2, r.y + 8);
  ctx.font = '13px system-ui';
  ctx.fillText(sub, r.x + r.w / 2, r.y + 34);
}

function drawMenu() {
  ctx.fillStyle = '#000a';
  ctx.fillRect(0, 0, W, H);
  const L = menuLayout();

  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#fff';
  ctx.font = 'bold 64px system-ui';
  const titleSize = Math.min(64, 64 * (W - 40) / ctx.measureText('FART WARS').width);
  ctx.font = `bold ${titleSize}px system-ui`;
  ctx.fillText('FART WARS', W / 2, L.classic.y - titleSize - 40);

  drawMenuButton(L.classic, 'Classic', 'Survive waves of enemies', '#d4dc5a');
  drawMenuButton(L.multi, insideClaude ? 'Multiplayer ↗' : pendingCode ? `Join room ${pendingCode}` : 'Multiplayer',
    `${MULTIPLAYER.matchSeconds / 60}-min battle royale · up to ${MULTIPLAYER.maxPlayers} players`, '#9be06a');

  drawYouButtons(L);
  ctx.textAlign = 'center';

  const lines = (touchMode
    ? ['Left thumb: move · Right thumb: aim & fart', 'Tap a gun to switch · Tap 🔊 to mute']
    : ['WASD move · Mouse aim · Click/Space fart', '1-4 switch guns · M mute']).concat([
    ...(best.score > 0 ? [`🏆 Your best: wave ${best.wave} · score ${best.score}`] : []),
    'Every gun runs on gas. Eat food to fill your tank:',
    '🥫 beans (most gas) · 🥦 broccoli · 🍦 ice cream · 🥣 oats · 🥤 soda',
  ]);
  const font = size => `${size}px system-ui, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji"`;
  ctx.font = font(15);
  const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
  const size = Math.min(15, 15 * (W - 40) / widest);
  ctx.font = font(size); ctx.fillStyle = '#aaa'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, L.textY + i * size * 1.6));
}

// ---------- layout (shared by drawing and tap detection) ----------

// On touch screens the gun slots go at the top, away from your thumbs.
function slotRect(i) {
  // bigger on phones held sideways; narrower on phones held upright so all four fit
  const [w, h] = touchMode ? (W > H ? [150, 52] : [115, 46]) : [130, 42];
  const gap = 8;
  return { x: 20 + i * (w + gap), y: touchMode ? 80 : H - 60, w, h };
}

function soundRect() {
  return { x: W - 150, y: 10, w: 140, h: 34 };
}

function inside(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

// The pause button (Classic), under the sound button.
const pauseRect = () => ({ x: W - 150, y: 48, w: 140, h: 30 });
function drawPauseButton() {
  const r = pauseRect();
  ctx.font = '15px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#aaa';
  ctx.fillText(touchMode ? '⏸ Pause' : '⏸ Pause (P)', r.x + r.w - 10, r.y + r.h / 2);
}

// Handles a tap on the HUD. Returns true if the tap was used (so it doesn't also start a thumbstick).
function hudTap(x, y) {
  if (state === 'play' && inside(x, y, pauseRect())) { setPaused(true); return true; }
  if (skillTap(x, y)) return true;
  if (inside(x, y, soundRect())) { sfx.toggleMute(); return true; }
  for (let i = 0; i < GUNS.length; i++) {
    if (inside(x, y, slotRect(i))) {
      if (player.owned[i] && player.gun !== i) switchGun(i);
      return true;
    }
  }
  return false;
}

// ---------- pieces ----------

// Top-right corner: shows whether sound is on (tap it, or press M, to toggle).
function drawSoundIndicator() {
  const r = soundRect();
  ctx.font = '15px system-ui, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji"';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = sfx.muted ? '#ff8a65' : '#aaa';
  const label = touchMode ? (sfx.muted ? '🔇 Muted' : '🔊 Sound') : (sfx.muted ? '🔇 Muted (M)' : '🔊 Sound (M)');
  ctx.fillText(label, r.x + r.w - 10, r.y + r.h / 2);
}

function drawHealthBar() {
  ctx.fillStyle = '#000a';
  ctx.fillRect(20, 20, 204, 18);
  ctx.fillStyle = player.hp > 30 ? '#2ecc71' : '#e74c3c';
  ctx.fillRect(22, 22, 200 * Math.max(0, player.hp) / PLAYER.maxHp, 14);
}

function drawWeaponSlots() {
  GUNS.forEach((g, i) => {
    const { x, y, w, h } = slotRect(i);
    const active = i === player.gun;
    const tooLow = player.owned[i] && player.gas < g.cost;
    ctx.globalAlpha = player.owned[i] ? 1 : 0.3;
    ctx.fillStyle = active ? g.color : '#333';
    ctx.fillRect(x, y, w, h);
    if (player.owned[i]) drawGunIcon(i, x + 22, y + h / 2, 34);
    ctx.fillStyle = active ? '#111' : '#ccc';
    ctx.font = `bold ${Math.round(h * 0.3)}px system-ui`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const label = player.owned[i] ? g.name.replace('Fart ', '') : '???';
    ctx.fillText(touchMode ? label : `${i + 1} ${label}`, x + 44, y + 5, w - 48);
    if (tooLow) {
      ctx.fillStyle = active ? '#7a1010' : '#ff8a65';
      ctx.fillText('NEEDS GAS', x + 44, y + h * 0.52, w - 48);
    }
  });
  ctx.globalAlpha = 1;
}

// A car-style fuel gauge: needle sweeps from E (empty) to F (full).
function drawGasGauge() {
  const R = 70;
  // on narrow screens with the gun slots along the bottom, lift the gauge above them
  const lift = !touchMode && W < 780 ? 50 : 0;
  // touch screens: bottom-centre, between the two thumbsticks
  const cx = touchMode ? W / 2 : W - R - 30, cy = H - 22 - lift;
  const frac = Math.max(0, player.gas) / PLAYER.maxGas;
  const low = frac < 0.25;

  // dial face
  ctx.fillStyle = '#000b';
  ctx.beginPath(); ctx.arc(cx, cy, R + 12, Math.PI, 0); ctx.closePath(); ctx.fill();

  // coloured band: red near empty, brown to green toward full
  const bands = [[0, 0.25, '#c0392b'], [0.25, 0.6, '#b08a3a'], [0.6, 1, '#8fbf3a']];
  ctx.lineWidth = 10;
  for (const [a, b, col] of bands) {
    ctx.strokeStyle = col;
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI + a * Math.PI, Math.PI + b * Math.PI); ctx.stroke();
  }

  // tick marks and labels
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const labels = ['E', '¼', '½', '¾', 'F'];
  for (let i = 0; i <= 4; i++) {
    const a = Math.PI + (i / 4) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8));
    ctx.lineTo(cx + Math.cos(a) * (R + 6), cy + Math.sin(a) * (R + 6));
    ctx.stroke();
    ctx.fillText(labels[i], cx + Math.cos(a) * (R - 20), cy + Math.sin(a) * (R - 20));
  }

  // needle
  const na = Math.PI + frac * Math.PI;
  ctx.strokeStyle = low ? '#ff5252' : '#ffd54f'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (R - 4), cy + Math.sin(na) * (R - 4)); ctx.stroke();
  ctx.fillStyle = '#ddd';
  ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();

  // label (flashes when low)
  const blink = low && (performance.now() / 250 | 0) % 2;
  ctx.fillStyle = blink ? '#ff5252' : '#fff';
  ctx.font = 'bold 12px system-ui';
  ctx.fillText(low ? 'LOW GAS' : 'GAS', cx, cy - 26);
}

// Big title with lines of text under it. Text shrinks to fit narrow screens.
function centerText(title, sub) {
  ctx.fillStyle = '#000a';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#fff';

  ctx.font = 'bold 64px system-ui';
  const titleSize = Math.min(64, 64 * (W - 40) / ctx.measureText(title).width);
  ctx.font = `bold ${titleSize}px system-ui`;
  ctx.fillText(title, W / 2, H / 2 - 130);

  const lines = sub.split('\n');
  const font = size => `${size}px system-ui, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji"`;
  ctx.font = font(19);
  const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
  const size = Math.min(19, 19 * (W - 40) / widest);
  ctx.font = font(size);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 - 40 + i * size * 1.5));
}
