// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Playing in 3D: the 3D menu (camera and bot difficulty, then Brawl vs bots, Classic waves or
// an online battle), and drawing whichever game is on through the 3D view.
//
// Every mode keeps its own flat (2D) rules. In 3D, a frame is: copy the game into the scene
// (view.js), then on the 2D canvas on top: names, health bars, floating numbers, the HUD, and in
// first person the crosshair and radar (fp.js).

// ---------- settings (kept on this device) ----------
const VIEW3D_KEY = 'fartwars-3d-view', BOT_LEVEL_KEY = 'fartwars-bot-level';
let view3dMode = null; // the game being played: null (the normal top-down 2D game), 'third' or 'first'
let view3dChoice = store.get(VIEW3D_KEY) === 'first' ? 'first' : 'third'; // what the 3D menu has picked
let botLevel = Object.hasOwn(BRAWL.levels, store.get(BOT_LEVEL_KEY) || '') ? store.get(BOT_LEVEL_KEY) : 'normal';
let loading3d = null; // the 3D menu's message while the 3D library loads (or why it couldn't)

// ---------- the 3D menu ----------

function open3dMenu() { state = 'menu3d'; loading3d = null; }

// One column on tall screens. On short, wide ones (a phone on its side) it splits in two:
// the settings on the left, the play buttons on the right, so nothing falls off the bottom.
function menu3dLayout() {
  const h = 52, gap = 10, settingsH = 46 + 34 + 48 + 44 + 36, playH = 3 * (h + gap) + 40;
  const wide = H < 96 + settingsH + 14 + playH + 20 && W >= 2 * 280 + 50;
  const w = wide ? Math.min(360, (W - 70) / 2) : Math.min(360, W - 40), half = (w - 10) / 2, third = (w - 20) / 3;
  const x = wide ? W / 2 - w - 15 : W / 2 - w / 2, px = wide ? W / 2 + 15 : x;
  const top = wide ? Math.max(60, (H - playH + 50) / 2) : Math.max(Math.min(96, H - settingsH - 14 - playH - 10), 66, H / 2 - 236);
  const levelY = top + 46 + 34, mapY = levelY + 48, rulesY = mapY + 44, playY = wide ? top : rulesY + 36 + 14;
  return {
    wide, titleY: top - (wide ? 56 : 66), labelX: x + w / 2, // (centre of the settings, for their label)
    third: { x, y: top, w: half, h: 46 },
    first: { x: x + half + 10, y: top, w: half, h: 46 },
    levelY,
    levels: Object.keys(BRAWL.levels).map((k, i) => ({ key: k, r: { x: x + i * (third + 10), y: levelY, w: third, h: 40 } })),
    map: { x, y: mapY, w: half, h: 36 },
    aim: { x: x + half + 10, y: mapY, w: half, h: 36 }, // aim help (core/sticks.js)
    mode: { x, y: rulesY, w: half, h: 36 },             // (mp/modes.js: for Brawl vs bots)
    teams: { x: x + half + 10, y: rulesY, w: half, h: 36 },
    brawl: { x: px, y: playY, w, h },
    classic: { x: px, y: playY + h + gap, w, h },
    online: { x: px, y: playY + 2 * (h + gap), w, h },
    back: { x: px, y: playY + 3 * (h + gap), w, h: 40 },
    textY: Math.max(playY + 3 * (h + gap) + 54, rulesY + 50),
  };
}

// A button you pick one of (lit up when picked).
function drawChoice(r, label, on) {
  if (on) drawButton(r, label, '#7fd0e0');
  else {
    drawFrame(r, { fill: '#1e2027', stroke: '#555', width: 2 });
    textStyle(15, '#bbb', { bold: true, align: 'center', base: 'middle' });
    ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2, r.w - 8);
  }
}

function drawMenu3d() {
  clearScreen();
  drawSoundIndicator();
  const L = menu3dLayout();
  drawTitle('3D', L.titleY, 40);
  drawChoice(L.third, '🎥 Over the shoulder', view3dChoice === 'third');
  drawChoice(L.first, '👀 First person', view3dChoice === 'first');
  textStyle(13, '#aaa', { align: 'center' });
  ctx.fillText('Bot difficulty', L.labelX, L.levelY - 20);
  for (const { key, r } of L.levels) drawChoice(r, BRAWL.levels[key].name, botLevel === key);
  drawMapButton(L.map);
  drawMapButton(L.aim, aimHelpLabel());
  drawMapButton(L.mode, modeLabel());
  drawMapButton(L.teams, teamsLabel());
  drawButton(L.brawl, 'Brawl vs bots', '#7fd0e0', { sub: `${MULTIPLAYER.matchSeconds / 60} min · ${MODES[modeChoice].desc}` });
  drawButton(L.classic, 'Classic waves', '#d4dc5a', { sub: 'Survive the waves, in 3D' });
  drawButton(L.online, insideClaude ? 'Online battle ↗' : 'Online battle', '#9be06a', { sub: 'Real players, in 3D' });
  drawFrame(L.back, { stroke: '#666', width: 2 });
  textStyle(16, '#ccc', { bold: true, align: 'center', base: 'middle' });
  ctx.fillText('Back', L.back.x + L.back.w / 2, L.back.y + L.back.h / 2);

  if (loading3d) {
    textStyle(16, '#c8e65a', { bold: true, align: 'center' });
    ctx.fillText(loading3d, W / 2, L.textY, W - 20);
  } else if (L.textY + 40 < H) {
    drawLines(view3dChoice === 'first'
      ? (touchMode ? ['Left thumb: walk · Right thumb: drag to turn, hold to fart'] : ['Point with the mouse and click to fart', 'WASD walk · ← → turn · L: mouse-look'])
      : (touchMode ? ['Left thumb: move · Right thumb: aim & fart'] : ['WASD move · Mouse aim · Click fart']), L.textY, 14, '#999');
  }
}

function menu3dTap(x, y) {
  const L = menu3dLayout();
  const pickView = v => { view3dChoice = v; store.set(VIEW3D_KEY, v); };
  if (inside(x, y, L.third)) return pickView('third');
  if (inside(x, y, L.first)) return pickView('first');
  for (const { key, r } of L.levels) if (inside(x, y, r)) { botLevel = key; store.set(BOT_LEVEL_KEY, key); return; }
  if (inside(x, y, L.map)) return cycleMap();
  if (inside(x, y, L.aim)) return cycleAimHelp();
  if (inside(x, y, L.mode)) return cycleMode();
  if (inside(x, y, L.teams)) return cycleTeams();
  if (inside(x, y, L.back)) { state = 'menu'; return; }
  if (inside(x, y, soundRect())) return sfx.toggleMute();
  if (loading3d === 'Loading…') return; // (already on its way)
  if (inside(x, y, L.brawl)) { view3dMode = view3dChoice; return startBrawl(); }
  if (inside(x, y, L.online)) { view3dMode = view3dChoice; return openMultiplayer(); }
  if (inside(x, y, L.classic)) {
    view3dMode = view3dChoice;
    loading3d = 'Loading…';
    view3d.init().then(() => {
      if (state !== 'menu3d' || loading3d !== 'Loading…') return; // went somewhere else meanwhile
      loading3d = null;
      start(); // Classic (classic/game.js), drawn in 3D because view3dMode is set
    }).catch(e => { loading3d = /3D/.test(String(e && e.message)) ? e.message : 'Could not load the 3D arena. Check your connection.'; });
  }
}


// Is the 3D view showing the game right now?
const showing3d = () => !!view3dMode && view3d.ready &&
  ((state === 'mp' && !!mp.view3d) || state === 'play' || state === 'dead');

// ---------- what to draw: the game, as the 3D view wants it (view.js's render) ----------

// A multiplayer match (online, or 3D Brawl against bots).
function mpScene() {
  const meSnap = mp.snap.pl.find(isMe);
  const actors = [...mp.others.values()].map(o => ({ ...o, color: o.c, name: o.n }));
  if (meSnap) {
    actors.push({ ...meSnap, x: mp.me.x, y: mp.me.y, a: mp.me.aim, al: mp.me.alive ? 1 : 0, an: myAnimal, g: player.gun,
                  facing: mp.me.facing, fx: meSnap.fx | fxBits(mp.me.fx), gas: player.gas, color: '#ffffff', name: 'You',
                  me: true, myFx: mp.me.fx, hurt: player.hurt > 0 });
  }
  // knocked out: the kill cam watches whoever got you, over their shoulder (mp/draw.js draws the rest)
  const kc = !mp.me.alive && mp.killCam && mp.others.get(mp.killCam.by);
  const eye = kc ? { x: kc.x, y: kc.y, alive: false, lift: 0 } : { x: mp.me.x, y: mp.me.y, alive: mp.me.alive, up: mp.me.up, lift: leapHeight(mp.me.fx.leap) * 70 + upLift(mp.me) };
  return { world: MULTIPLAYER.world, actors, storm: mp.snap.st, first: view3dMode === 'first' && !kc, yaw: fp.yaw,
           objective: objectiveOf(mp.snap), pitch: fp.pitch, // the zone or the bean (mp/modes.js); looking up or down (fp.js)
           me: eye,
           blips: [...mp.others.values()].filter(o => o.al && !(o.fx & FX_BITS.sneak)).map(o => ({ x: o.x, y: o.y, color: o.c })) };
}

// How much higher your eyes are when you're standing on top of something (world/maps.js).
const upLift = b => { const o = b.up ? standingOn(b.x, b.y) : null; return o ? OBSTACLE_KINDS[o.kind].h / MODEL_SCALE : 0; };

// Classic: you against the waves.
function classicScene() {
  const alive = state === 'play';
  return {
    world: CLASSIC_WORLD, enemies, storm: null, first: view3dMode === 'first', yaw: fp.yaw, pitch: fp.pitch,
    me: { x: player.x, y: player.y, alive, up: player.up, lift: leapHeight(player.fx.leap) * 70 + upLift(player) },
    actors: [{ id: 'me', x: player.x, y: player.y, a: aimAngle(), an: myAnimal, g: player.gun, facing: player.facing,
               fx: fxBits(player.fx), al: alive ? 1 : 0, gas: player.gas, hp: player.hp, color: '#ffffff', name: 'You', pw: powerBits(player.pw),
               me: true, myFx: player.fx, hurt: player.hurt > 0 }],
    blips: enemies.map(e => ({ x: e.x, y: e.y, color: '#ff5252' })),
  };
}

// ---------- drawing a frame ----------

let last3d = performance.now();

// The 3D picture, then on the see-through 2D canvas over it: labels and (first person) the
// crosshair and radar. The mode draws its HUD on top after this.
function draw3d(src) {
  const now = performance.now(), dt = Math.min(0.05, (now - last3d) / 1000);
  last3d = now;
  view3d.render(dt, src);
  applyViewTransform();
  ctx.clearRect(0, 0, W, H); // see-through, so the 3D view shows
  // a soft dark band along the top, so the HUD's white text reads over the bright grass
  const g = ctx.createLinearGradient(0, 0, 0, 110);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.45)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  box(0, 0, W, 110, g);
  draw3dLabels(src);
  if (src.first) drawFpOverlay(src.me, src.blips, player.hurt);
  drawAimHelp(src, dt);
}

// Where an arena spot is on screen, for things near you in first person (you are the camera,
// so they'd be right in your face): in the middle of the screen instead.
function labelSpot(src, x, y, h) {
  if (src.first && Math.hypot(x - src.me.x, y - src.me.y) < 60) return { x: W / 2, y: H * 0.36, s: 1, behind: false };
  return view3d.toScreen(x, y, h);
}

function draw3dLabels(src) {
  const t = performance.now() / 1000;
  // names and health over the players' heads
  // (first person: only label things you can actually see, not through walls)
  const seen = (x, y) => !src.first || lineClear(src.me.x, src.me.y, x, y, obstacles, src.me.up);
  for (const p of src.actors) {
    const m = view3d.models.get(p.id);
    if (!p.me && !seen(p.x, p.y)) continue;
    if ((p.me && (src.first || !mp.view3d)) || !p.al || !m || !m.root.visible || (!p.me && (p.fx & FX_BITS.sneak))) continue;
    const at = view3d.toScreen(p.x, p.y, (60 + (m.lift || 0)) * MODEL_SCALE); // (above the tallest ears)
    if (at.behind) continue;
    textStyle(12, '#fff', { bold: true, align: 'center', base: 'bottom' });
    shadowText(p.name + (p.aw ? ' 💤 away' : ''), at.x, at.y - 8, p.color); // (away: gone quiet, can't be hurt: host.js)
    drawBar(at.x - 18, at.y - 6, 36, 4, Math.max(0, p.hp) / PLAYER.maxHp, hpColor(p.hp));
    if (p.fx & FX_BITS.hib) { // a napping Bear
      textStyle(14, '#cfe0ff', { bold: true, base: 'bottom' });
      ctx.fillText('z'.repeat(1 + (t * 2 | 0) % 3), at.x + 16, at.y - 18 - (t * 10 % 6));
    }
  }
  // Classic's enemies: a health bar once they've been hit
  for (const e of src.enemies || []) {
    if (e.hp >= e.maxHp || !seen(e.x, e.y)) continue;
    const at = view3d.toScreen(e.x, e.y, e.r * MODEL_SCALE * 2.4);
    if (at.behind) continue;
    const w = Math.max(20, e.r * 2 * at.s);
    drawBar(at.x - w / 2, at.y, w, 4, e.hp / e.maxHp, '#2ecc71');
  }

  // knockouts going pfffft, damage numbers and floating words, where they happened
  for (const b of deflaters) {
    const k = 1 - b.t / b.dur, at = view3d.toScreen(b.x, b.y, 20);
    if (at.behind) continue;
    const size = b.r * (0.25 + 0.75 * k) * at.s;
    ctx.globalAlpha = Math.min(1, k * 2);
    ellipse(at.x, at.y, size * 1.15, size * 0.85, b.color, b.ang);
  }
  for (const d of dmgNums) {
    const at = labelSpot(src, d.x, d.y, 40);
    if (at.behind) continue;
    ctx.globalAlpha = Math.min(1, d.life * 3);
    textStyle(Math.round(14 + d.pop * 6), d.color, { bold: true, align: 'center', base: 'middle' });
    shadowText(String(d.n), at.x, at.y, d.color);
  }
  for (const f of floaters) {
    const at = labelSpot(src, f.x, f.y, 50);
    if (at.behind) continue;
    ctx.globalAlpha = Math.min(1, f.life * 2);
    textStyle(16, '#fff', { bold: true, align: 'center', base: 'middle' });
    shadowText(f.text, at.x, at.y - (1.1 - f.life) * 30, f.color);
  }
  ctx.globalAlpha = 1;
}

// Where an arena spot is on screen through the 3D camera, as the HUD's markers want it.
const screen3d = (x, y) => view3d.toScreen(x, y, view3d.aimHeight);

// ---------- aiming help in 3D ----------
// Aiming at a moving animal in a tilted 3D view is harder than from straight above, so:
//   over the shoulder, a target near the mouse pulls your aim onto it (and ahead of it if it's
//   moving); first person does the same near the crosshair (fp.js). A ring shows who you're
//   locked onto, and a marker flashes when your shot lands.
const AIM_MAGNET = 85; // arena units from the spot under the mouse
let aimLock = null;    // the target your aim is pulled onto (over the shoulder, with a mouse)
let hitMarkT = 0;      // seconds left of the "you hit!" marker

// at: the arena spot under the mouse. Returns where to aim instead.
function aimAssist3d(me, at, targets, speed) {
  aimLock = null;
  if (!view3dMode || touchMode || aimHelp() === 'off') return at; // (phones have the fire stick's own aim assist; Off: none)
  trackTargets(targets);
  let best = null, bestD = aimHelp() === 'light' ? AIM_MAGNET * 0.45 : AIM_MAGNET;
  for (const t of targets) {
    const d = Math.hypot(t.x - at.x, t.y - at.y) - (t.r || PLAYER.radius);
    if (d < bestD) { best = t; bestD = d; }
  }
  if (!best) return at;
  aimLock = best;
  return leadPoint(me.x, me.y, best, speed);
}

// One of your shots hit (mp/messages.js, classic/enemies.js).
function markHit() { hitMarkT = 0.2; }

function drawAimHelp(src, dt) {
  hitMarkT -= dt;
  const t = performance.now() / 300;
  const target = src.first ? fp.target : aimLock;
  if (target) { // a spinning red ring on whoever you're locked onto
    const at = view3d.toScreen(target.x, target.y, view3d.aimHeight);
    if (!at.behind) {
      ctx.strokeStyle = '#ff5252'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(at.x, at.y, Math.max(14, (target.r || PLAYER.radius) * MODEL_SCALE * 1.6 * at.s), t, t + Math.PI * 1.5); ctx.stroke();
    }
  }
  if (hitMarkT > 0 && (src.first || !touchMode)) { // hit! a white X where you aimed
    const x = src.first ? W / 2 : mouse.x, y = src.first ? H / 2 : mouse.y, a = 6, b = 13;
    ctx.globalAlpha = Math.min(1, hitMarkT * 8);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.moveTo(x + sx * a, y + sy * a); ctx.lineTo(x + sx * b, y + sy * b); }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
