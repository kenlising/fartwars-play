// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Multiplayer: drawing the arena, players, HUD, results and status screens.
// (The lobby panel and the multiplayer menu are in screens.js.)

function mpDraw() {
  if (state === 'mpmenu') return drawMpMenu();
  if (mp.status === 'playing' && mp.snap) {
    const st = mp.snap.st;
    if (mp.view3d) draw3d(mpScene()); // in 3D: the 3D view, with labels on top (view3d/play3d.js)
    else drawWorld(MULTIPLAYER.world.w, MULTIPLAYER.world.h, mp.camX, mp.camY,
                   { under: () => drawObjective2d(objectiveOf(mp.snap)), // the zone or the bean (mp/modes.js)
                     actors: drawMpPlayers, over: st && (() => drawStorm(st, MULTIPLAYER.world.w, MULTIPLAYER.world.h, mp.camX, mp.camY)) });
    drawMpHud();
  } else {
    clearScreen();
    drawMpStatus();
  }
  if (mp.toast) drawToast(mp.toast.text, mp.toast.t);
}

// Where arena spot (x, y) is on screen, and how big an arena unit looks there (s).
// In 3D Brawl the 3D camera decides; otherwise it's the 2D camera.
const mpScreen = (x, y) => (mp.view3d ? mp.view3d.toScreen(x, y, mp.view3d.aimHeight)
  : { x: (x - mp.camX) * viewZoom(), y: (y - mp.camY) * viewZoom(), s: viewZoom() });

const isMe = p => p.id === mp.myId;
const shownName = p => (isMe(p) ? 'You' : p.n);
const shownColor = p => (isMe(p) ? '#fff' : p.c);

function drawMpPlayers() {
  const list = [...mp.others.values()];
  const meSnap = mp.snap.pl.find(isMe);
  // our own animal, position and moves come from this device, so they show straight away
  if (meSnap) list.push({ ...meSnap, x: mp.me.x, y: mp.me.y, a: mp.me.aim, al: mp.me.alive ? 1 : 0, an: myAnimal,
                          g: player.gun, facing: mp.me.facing, fx: meSnap.fx | fxBits(mp.me.fx) });
  const blink = (performance.now() / 120 | 0) % 2;

  for (const p of list) {
    if (!p.al) continue;
    const me = isMe(p);
    if (!(p.fx & FX_BITS.sneak) || me) drawPowerAura(p.pw, p.x, p.y); // power-ups (world/pickups.js)
    ctx.globalAlpha = p.aw ? 0.5 : p.pr && blink ? 0.45 : 1; // spawn protection: flicker (away: faded, see host.js)
    const look = drawPlayerBody({ x: p.x, y: p.y, aim: p.a || 0, gun: p.g, animal: p.an, facing: p.facing,
                                  flash: me && player.hurt > 0, outline: shownColor(p) }, p.fx, me ? mp.me.fx : null);
    ctx.globalAlpha = 1;
    if (look.hideLabel) continue; // a sneaking Fox: nothing at all to give it away
    // name and health above the player (above the tallest ears)
    textStyle(12, '#fff', { bold: true, align: 'center', base: 'bottom' });
    shadowText(shownName(p) + (p.aw ? ' 💤 away' : ''), p.x, p.y - 36, shownColor(p));
    drawBar(p.x - 18, p.y - 34, 36, 4, Math.max(0, p.hp) / PLAYER.maxHp, hpColor(p.hp));
  }
}

const fmtPts = s => (Number.isInteger(s) ? String(s) : s.toFixed(1));
const ptsWord = s => `${fmtPts(s)} ${s === 1 ? 'point' : 'points'}`; // "1 point", "2.5 points"
const ranking = () => [...mp.snap.pl].sort((a, b) => b.s - a.s || b.k - a.k || a.d - b.d);

function placeName() {
  if (mp.mode && mp.mode.type === 'bots') return '3D Brawl';
  const w = net.where;
  if (!w) return '';
  return w.quick ? `Quick play · arena ${w.arena}` : `Room ${w.code}`;
}

function drawMpHud() {
  const s = mp.snap, me = s.pl.find(isMe);
  if (s.ph === 'end') return drawResults();

  drawSoundIndicator();
  drawEdgeLabel(edgeButtonRect(), touchMode ? '✕ Leave' : '✕ Leave (Esc)');
  drawPlayerHud(!me ? '' : s.ph === 'lobby' ? 'Lobby: practice (no damage)' : scoreLine(me, s),
                mp.camX, mp.camY, mpScreen);
  if (s.ph === 'lobby') return drawLobby();

  // the clock (flashes red in the last 30 seconds)
  const t = Math.ceil(s.tl);
  textStyle(28, t <= 30 && (performance.now() / 400 | 0) % 2 ? '#ff5252' : '#fff', { bold: true, align: 'center' });
  ctx.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, W / 2, 14);
  const storm = stormLine(s.tl);
  if (storm) { textStyle(14, '#c8e65a', { bold: true, align: 'center' }); ctx.fillText(storm, W / 2, 46); }
  // the game mode's objective (mp/modes.js): a line saying what's going on, and an arrow the way to go
  const ob = objectiveOf(s), obLine = objectiveLine(ob);
  const arrowScreen = view3dMode === 'first' && mp.view3d ? fpScreen : mpScreen;
  if (obLine) { textStyle(15, obLine[1], { bold: true, align: 'center' }); shadowText(obLine[0], W / 2, 46, obLine[1]); }
  if (ob && me && me.al && mp.me.alive) drawObjectiveArrow(objectiveTarget(ob, mp.me), mp.me, arrowScreen);
  // teams: each team's total
  if (s.ru[1]) {
    textStyle(18, '#fff', { bold: true, align: 'center' });
    const tot = TEAMS.map((tm, i) => fmtPts(teamScore(i)));
    shadowText(`${TEAMS[0].name} ${tot[0]}`, W / 2 - 70, s.st || ob ? 66 : 48, TEAMS[0].color);
    shadowText(`${tot[1]} ${TEAMS[1].name}`, W / 2 + 70, s.st || ob ? 66 : 48, TEAMS[1].color);
  }
  if (s.st && me && me.al && mp.me.alive && outsideStorm({ x: s.st[0], y: s.st[1], r: s.st[2] }, mp.me.x, mp.me.y)) {
    drawStormWarning(s.st, mp.me, view3dMode === 'first' && mp.view3d ? fpScreen : mpScreen);
  }

  // kill feed
  textStyle(14, '#ddd', { align: 'center' });
  const feedY = s.ru[1] ? 90 : 68;
  mp.feed.forEach((f, i) => {
    ctx.globalAlpha = Math.min(1, f.t);
    ctx.fillText(`${f.killer} 💨 ${f.victim}`, W / 2, feedY + i * 20);
  });
  ctx.globalAlpha = 1;

  // scoreboard (top 6)
  const rows = ranking().slice(0, 6);
  const x = W - 210, y0 = touchMode ? 130 : 84;
  box(x, y0, 200, 24 + rows.length * 20, '#000a');
  textStyle(13, '#c9b04a', { bold: true });
  ctx.fillText(`${placeName()} · ${MODES[MODE_ORDER[s.ru[0]]].short}${s.ru[1] ? ` ${s.ru[1]}v${s.ru[1]}` : ''} · ${s.pl.length}`, x + 8, y0 + 5, 184);
  rows.forEach((p, i) => {
    const yy = y0 + 24 + i * 20;
    textStyle(13, shownColor(p), { bold: true });
    ctx.fillText(`${i + 1}. ${shownName(p)}`, x + 8, yy, 150);
    ctx.textAlign = 'right';
    ctx.fillText(fmtPts(p.s), x + 192, yy);
  });

  // knocked out: the kill cam, and the respawn countdown
  if (me && !me.al) drawKillCam(me);
}

// Your status line: your points and where they came from (kills, assists, the zone or bean).
function scoreLine(p, s) {
  const obj = s.ru[0] ? `   ${fmtPts(p.op)} from the ${s.ru[0] === 1 ? 'zone' : 'bean'}` : '';
  return `${fmtPts(p.s)} pts   ${p.k} ${p.k === 1 ? 'kill' : 'kills'}   ${p.as} ${p.as === 1 ? 'assist' : 'assists'}${obj}   ${p.d} deaths`;
}

// Each team's total points.
const teamScore = t => mp.snap.pl.filter(p => p.tm === t).reduce((a, p) => a + p.s, 0);

// The kill cam: the camera follows whoever got you (client.js), with a line from them to where
// you fell, and what they got you with and how much health they had left, so you can see what
// happened and do better next time.
function drawKillCam(me) {
  const kc = mp.killCam, killer = kc && mp.others.get(kc.by);
  if (killer) {
    const toScreen = mp.view3d ? (x, y) => mp.view3d.toScreen(x, y, 30) : mpScreen;
    const a = toScreen(killer.x, killer.y), b = toScreen(kc.x, kc.y), t = performance.now() / 300;
    ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(255, 82, 82, 0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = '#ff5252'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(a.x, a.y, 30, t, t + Math.PI * 1.5); ctx.stroke(); // them
    ctx.beginPath(); ctx.moveTo(b.x - 9, b.y - 9); ctx.lineTo(b.x + 9, b.y + 9); ctx.moveTo(b.x + 9, b.y - 9); ctx.lineTo(b.x - 9, b.y + 9); ctx.stroke(); // you
  }
  const y = H - (touchMode ? 300 : 210);
  box(0, y, W, 104, '#000b');
  textStyle(26, '#fff', { bold: true, align: 'center' });
  ctx.fillText(`Farted out${mp.killedBy ? ' by ' + mp.killedBy : ''}!`, W / 2, y + 10, W - 20);
  textStyle(16, '#ffcdd2', { align: 'center' });
  const detail = kc ? `with the ${GUNS[kc.gun].name} from ${Math.round(Math.hypot(kc.kx - kc.x, kc.ky - kc.y))} away · they had ${Math.round(kc.hp)} health left`
    : 'The Fart Storm got you: stay inside the circle';
  ctx.fillText(detail, W / 2, y + 46, W - 20);
  textStyle(16, '#fff', { align: 'center' });
  ctx.fillText(`Respawning in ${Math.max(1, Math.ceil(me.rt))}…`, W / 2, y + 74);
}

// End of match: winner and final standings (drawn instead of the normal HUD).
function drawResults() {
  const rows = ranking(), top = rows[0];
  dimScreen('#000d');
  drawSoundIndicator();
  const y0 = Math.max(30, H / 2 - 230);
  drawTitle('MATCH OVER', y0, 44);
  if (!top) return;

  const s = mp.snap, teams = s.ru[1];
  const winner = teams ? (teamScore(0) === teamScore(1) ? `It's a tie at ${ptsWord(teamScore(0))}!`
      : (t => `🏆 ${TEAMS[t].name} team wins with ${ptsWord(teamScore(t))}!${(s.pl.find(isMe) || {}).tm === t ? ' (your team!)' : ''}`)(teamScore(0) > teamScore(1) ? 0 : 1))
    : rows[1] && rows[1].s === top.s ? `It's a tie at ${ptsWord(top.s)}!`
    : `🏆 ${isMe(top) ? 'You win' : top.n + ' wins'} with ${ptsWord(top.s)}!`;
  drawTitle(winner, y0 + 60, 22, '#ffe082');

  // table: name on the left, the numbers on the right: kills, assists (and in King of the Hill or
  // Capture the Bean, the points from the zone or bean), deaths, and the points they add up to
  const extra = s.ru[0] ? [[s.ru[0] === 1 ? 'Zone' : 'Bean', p => fmtPts(p.op)]] : [];
  const list = [['Kills', p => p.k], ['Assists', p => p.as], ...extra, ['Deaths', p => p.d], ['Points', p => fmtPts(p.s)]];
  const colW = Math.min(520, W - 40), x = W / 2 - colW / 2, right = x + colW;
  const cols = list.map(([label, val], i) => [label, right - (list.length - 1 - i) * 62, val]);
  let yy = y0 + 110;
  textStyle(14, '#aaa', { bold: true });
  ctx.fillText('Player', x, yy);
  ctx.textAlign = 'right';
  for (const [label, cx] of cols) ctx.fillText(label, cx, yy);
  for (const [i, p] of rows.slice(0, MULTIPLAYER.maxPlayers).entries()) {
    yy += 26;
    textStyle(16, shownColor(p));
    ctx.fillText(`${i + 1}. ${shownName(p)}`, x, yy, colW - list.length * 62 - 10); // squeeze long names
    ctx.textAlign = 'right';
    for (const [, cx, val] of cols) ctx.fillText(String(val(p)), cx, yy);
  }
  // what each thing is worth
  textStyle(13, '#aaa', { align: 'center' });
  const worth = [`Kill +${MULTIPLAYER.killPoints}`, `Assist (you hurt them, someone else finished them) +${MULTIPLAYER.assistPoints}`];
  if (s.ru[0] === 1) worth.push(`Zone +${MODES.hill.perSecond} a second`);
  if (s.ru[0] === 2) worth.push(`Bean delivered +${MODES.bean.capture}`);
  ctx.fillText(worth.join('  ·  '), W / 2, yy + 30, W - 20);
  textStyle(16, '#c8e65a', { align: 'center' });
  ctx.fillText(`Back to the lobby in ${Math.max(1, Math.ceil(mp.snap.et))}…`, W / 2, yy + 56);
}

// Connecting, reconnecting, or couldn't connect.
function drawMpStatus() {
  textStyle(28, '#fff', { bold: true, align: 'center', base: 'middle' });
  const brawl = mp.mode && mp.mode.type === 'bots';
  ctx.fillText(mp.status === 'failed' ? (brawl ? 'Could not start 3D Brawl' : 'Could not connect') : brawl ? '3D Brawl' : 'Multiplayer', W / 2, H / 2 - 50);
  const text = mp.statusText || 'Connecting…';
  fitFont(text, 17, W - 40);
  ctx.fillStyle = '#ccc';
  ctx.fillText(text, W / 2, H / 2);
  textStyle(15, '#888', { align: 'center', base: 'middle' });
  ctx.fillText(touchMode ? 'Tap to go back' : 'Click or press Esc to go back', W / 2, H / 2 + 45);
}
