// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The main menu (Classic, Bean Swarm, 3D, Multiplayer), and the "your animal | your name" buttons it shares with the multiplayer menu.

function menuLayout() {
  const w = Math.min(340, W - 40), h = 58, x = W / 2 - w / 2, gap = 16;
  const top = H < 600 ? 116 : Math.max(140, H / 2 - 100); // (short screens, like a phone on its side: higher up)
  const half = (w - 10) / 2;
  return {
    classic: { x, y: top, w: half, h },
    swarm: { x: x + half + 10, y: top, w: half, h },
    brawl: { x, y: top + h + gap, w: half, h },
    multi: { x: x + half + 10, y: top + h + gap, w: half, h },
    ...youButtons(x, top + 2 * (h + gap), w),
    map: { x, y: top + 2 * (h + gap) + 50, w: half, h: 36 },                // which map to play (world/maps.js)
    aim: { x: x + half + 10, y: top + 2 * (h + gap) + 50, w: half, h: 36 }, // aim help (core/sticks.js)
    textY: top + 2 * (h + gap) + 100,
    textEnd: H - 30, // (above the author credit)
  };
}

function menuTap(x, y) {
  const L = menuLayout();
  if ([L.classic, L.swarm, L.multi].some(r => inside(x, y, r))) view3dMode = null; // the top-down 2D game
  if (inside(x, y, L.classic)) start();
  else if (inside(x, y, L.swarm)) startSwarm();
  else if (inside(x, y, L.brawl)) open3dMenu(); // 3D: Brawl vs bots, Classic or online, over the shoulder or first person (view3d/play3d.js)
  else if (inside(x, y, L.multi)) openMultiplayer();
  else if (inside(x, y, L.map)) cycleMap();
  else if (inside(x, y, L.aim)) cycleAimHelp();
  else if (inside(x, y, settingsRect())) openSettings(); // (screens/settings.js)
  else youTap(x, y, L, 'menu');
}

function drawMenu() {
  dimScreen();
  const L = menuLayout();
  const titleSize = fitFont('FART WARS', 64, W - 40, true);
  drawTitle('FART WARS', L.classic.y - titleSize - 40, 64);

  drawButton(L.classic, 'Classic', '#d4dc5a', { sub: 'Survive the waves' });
  drawButton(L.swarm, 'Bean Swarm', '#e0b85a', { sub: 'Arcade shooter' });
  drawButton(L.multi, insideClaude ? 'Multiplayer ↗' : pendingCode ? `Join room ${pendingCode}` : 'Multiplayer', '#9be06a',
    { sub: `Online · up to ${MULTIPLAYER.maxPlayers}` });
  drawButton(L.brawl, '3D', '#7fd0e0', { sub: 'Brawl · first person' });
  drawYouButtons(L);
  drawMapButton(L.map);
  drawMapButton(L.aim, aimHelpLabel());
  drawSettingsButton(); // top left (screens/settings.js)
  textStyle(12, '#777', { align: 'center', base: 'bottom' });
  ctx.fillText(AUTHOR, W / 2, H - 8); // the author credit (see LICENSE)

  const lines = [
    ...(touchMode ? ['Left thumb: move · Right thumb: aim & fart', 'Tap a gun to switch · ⚙️ Settings for sound']
                  : ['WASD move · Mouse aim · Click/Space fart', '1-4 switch guns · M mute · ⚙️ Settings']),
    ...(best.score > 0 ? [`🏆 Your best: wave ${best.wave} · score ${best.score}`] : []),
    'Every gun runs on gas. Eat food to fill your tank:',
    '🥫 beans (most gas) · 🥦 broccoli · 🍦 ice cream · 🥣 oats · 🥤 soda',
  ];
  // only the lines that fit (on a very short screen the last ones are left off)
  drawLines(lines.slice(0, Math.max(0, Math.floor((L.textEnd - L.textY) / (15 * 1.6)))), L.textY, 15, '#aaa', 1.6);
}

// A setting button you tap to go to the next choice (the map; in the 3D menu also the mode and teams).
function drawMapButton(r, label = mapLabel()) {
  drawFrame(r, { fill: '#1e2027', stroke: '#c9b04a', width: 2 });
  textStyle(15, '#eee', { bold: true, align: 'center', base: 'middle' });
  ctx.fillText(label + '  ▸', r.x + r.w / 2, r.y + r.h / 2, r.w - 12);
}

// ---------- your animal and name (main menu and multiplayer menu) ----------

function youButtons(x, y, w) {
  const half = (w - 10) / 2;
  return { look: { x, y, w: half, h: 42 }, name: { x: x + half + 10, y, w: half, h: 42 } };
}

// Taps on the you-buttons or the sound label. from: the screen to come back to after picking an animal.
function youTap(x, y, L, from) {
  if (inside(x, y, L.name)) changeName();
  else if (inside(x, y, L.look)) openLook(from);
  else if (inside(x, y, soundRect())) sfx.toggleMute();
}

function drawYouButtons(L) {
  for (const r of [L.look, L.name]) drawFrame(r, { fill: '#1e2027' });
  ctx.save();
  ctx.translate(L.look.x + 24, L.look.y + L.look.h / 2 + 3);
  drawAnimal(myAnimal, 11);
  ctx.restore();
  const mid = L.look.y + L.look.h / 2;
  textStyle(15, '#eee', { base: 'middle' });
  ctx.fillText(`${ANIMALS[myAnimal].name} 🐾`, L.look.x + 44, mid, L.look.w - 50);
  ctx.textAlign = 'center';
  ctx.fillText(`${playerName} ✏️`, L.name.x + L.name.w / 2, mid, L.name.w - 12);
}
