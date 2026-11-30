// Multiplayer: drawing the arena, players, HUD, results and status screens.
// (The lobby panel and the multiplayer menu are in screens.js.)

function mpDraw() {
  if (state === 'mpmenu') return drawMpMenu();
  applyViewTransform();
  ctx.fillStyle = '#121318';
  ctx.fillRect(0, 0, W, H);

  if (mp.status === 'playing' && mp.snap) {
    ctx.save();
    ctx.translate(-mp.camX + (Math.random() - 0.5) * shake, -mp.camY + (Math.random() - 0.5) * shake);
    drawArena();
    drawFood();
    drawPickups();
    drawBullets();
    drawCarrots();
    drawMpPlayers();
    drawClouds();
    drawParticles();
    drawFloaters();
    ctx.restore();
    drawMpHud();
  } else {
    drawMpStatus();
  }
  if (mp.toast) {
    ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(mp.toast.text).width + 30;
    ctx.globalAlpha = Math.min(1, mp.toast.t * 2);
    ctx.fillStyle = '#000c'; ctx.fillRect(W / 2 - w / 2, H - 140, w, 36);
    ctx.fillStyle = '#c8e65a'; ctx.fillText(mp.toast.text, W / 2, H - 122);
    ctx.globalAlpha = 1;
  }
}

function drawArena() {
  const WW = MULTIPLAYER.world.w, WH = MULTIPLAYER.world.h;
  ctx.fillStyle = '#1b1d23';
  ctx.fillRect(0, 0, WW, WH);
  ctx.strokeStyle = '#23262e';
  ctx.lineWidth = 1;
  const x0 = Math.max(0, Math.floor(mp.camX / 50) * 50), x1 = Math.min(WW, mp.camX + W + 50);
  const y0 = Math.max(0, Math.floor(mp.camY / 50) * 50), y1 = Math.min(WH, mp.camY + H + 50);
  for (let x = x0; x <= x1; x += 50) { ctx.beginPath(); ctx.moveTo(x, Math.max(0, y0)); ctx.lineTo(x, y1); ctx.stroke(); }
  for (let y = y0; y <= y1; y += 50) { ctx.beginPath(); ctx.moveTo(Math.max(0, x0), y); ctx.lineTo(x1, y); ctx.stroke(); }
  ctx.strokeStyle = '#c9b04a';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, WW, WH);
}

function drawMpPlayers() {
  const list = [...mp.others.values()];
  const meSnap = mp.snap.pl.find(p => p.id === mp.myId);
  if (meSnap) list.push({ ...meSnap, x: mp.me.x, y: mp.me.y, a: mp.me.aim, al: mp.me.alive ? 1 : 0, isMe: true, g: player.gun, facing: mp.me.facing });
  const blink = (performance.now() / 120 | 0) % 2;

  for (const p of list) {
    if (!p.al) continue;
    ctx.globalAlpha = p.pr && blink ? 0.45 : 1; // spawn protection: flicker
    // your own animal and moves come from this device, so they show straight away
    const animal = p.isMe ? myAnimal : p.an;
    const bits = p.isMe ? (p.fx | fxBits(mp.me.fx)) : p.fx;
    const look = fxLook(bits, p.isMe ? mp.me.fx.leap : null, p.isMe);
    drawCharacter({ x: p.x, y: p.y, aim: p.a || 0, gun: p.g, animal,
                    flash: p.isMe && player.hurt > 0, ring: p.isMe ? '#fff' : p.c,
                    spin: fxSpin(animal, p.isMe ? mp.me.fx.dash : null, bits), alpha: look.alpha, lift: look.lift,
                    facing: p.facing });
    ctx.globalAlpha = 1;
    if (look.hideLabel) continue; // a sneaking Fox: no name or health bar to give it away
    drawFxAura(bits, p.x, p.y - look.lift);

    // name and health above the player
    ctx.globalAlpha = 1;
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#000';
    ctx.fillText(p.isMe ? 'You' : p.n, p.x + 1, p.y - 35); // above the tallest ears
    ctx.fillStyle = p.isMe ? '#fff' : p.c;
    ctx.fillText(p.isMe ? 'You' : p.n, p.x, p.y - 36);
    ctx.fillStyle = '#000a';
    ctx.fillRect(p.x - 18, p.y - 34, 36, 4);
    ctx.fillStyle = p.hp > 30 ? '#2ecc71' : '#e74c3c';
    ctx.fillRect(p.x - 18, p.y - 34, 36 * Math.max(0, p.hp) / PLAYER.maxHp, 4);
  }
  ctx.globalAlpha = 1;
}

const fmtPts = s => (Number.isInteger(s) ? String(s) : s.toFixed(1));

function ranking() {
  return [...mp.snap.pl].sort((a, b) => b.s - a.s || b.k - a.k || a.d - b.d);
}

function leaveRect() {
  return { x: W - 150, y: 44, w: 140, h: 30 };
}

function placeName() {
  const w = net.where;
  if (!w) return '';
  return w.quick ? `Quick play · arena ${w.arena}` : `Room ${w.code}`;
}

function drawMpHud() {
  const s = mp.snap;
  const me = s.pl.find(p => p.id === mp.myId);
  if (s.ph === 'end') return drawResults();

  drawSoundIndicator();
  const lr = leaveRect();
  ctx.font = '15px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#aaa';
  ctx.fillText(touchMode ? '✕ Leave' : '✕ Leave (Esc)', lr.x + lr.w - 10, lr.y + lr.h / 2);

  drawHealthBar();
  if (me) {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px system-ui';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(s.ph === 'lobby' ? 'Lobby: practice (no damage)' : `${fmtPts(me.s)} pts   ${me.k} kills   ${me.d} deaths`, 20, 48);
  }
  drawWeaponSlots();
  drawGasGauge();
  drawSkillButton(player.skillCd);
  drawTouchControls(mp.camX, mp.camY);

  if (s.ph === 'lobby') return drawLobby();

  // clock
  const t = Math.ceil(s.tl), mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
  ctx.font = 'bold 28px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = t <= 30 && (performance.now() / 400 | 0) % 2 ? '#ff5252' : '#fff';
  ctx.fillText(`${mm}:${ss}`, W / 2, 14);

  // kill feed
  ctx.font = '14px system-ui';
  mp.feed.forEach((f, i) => {
    ctx.globalAlpha = Math.min(1, f.t);
    ctx.fillStyle = '#ddd';
    ctx.fillText(`${f.killer} 💨 ${f.victim}`, W / 2, 50 + i * 20);
  });
  ctx.globalAlpha = 1;

  // scoreboard (top 6)
  const rows = ranking().slice(0, 6);
  const x = W - 210, y0 = touchMode ? 130 : 84;
  ctx.fillStyle = '#000a';
  ctx.fillRect(x, y0, 200, 24 + rows.length * 20);
  ctx.font = 'bold 13px system-ui'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#c9b04a'; ctx.textAlign = 'left';
  ctx.fillText(`${placeName()} · ${s.pl.length}`, x + 8, y0 + 5, 184);
  rows.forEach((p, i) => {
    const yy = y0 + 24 + i * 20;
    ctx.fillStyle = p.id === mp.myId ? '#fff' : p.c;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${p.id === mp.myId ? 'You' : p.n}`, x + 8, yy, 150);
    ctx.textAlign = 'right';
    ctx.fillText(fmtPts(p.s), x + 192, yy);
  });

  // dead: respawn countdown
  if (me && !me.al) {
    ctx.fillStyle = '#000a'; ctx.fillRect(0, H / 2 - 60, W, 110);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.font = 'bold 30px system-ui';
    ctx.fillText(`Farted out${mp.killedBy ? ' by ' + mp.killedBy : ''}!`, W / 2, H / 2 - 45, W - 20);
    ctx.font = '18px system-ui';
    ctx.fillText(`Respawning in ${Math.max(1, Math.ceil(me.rt))}…`, W / 2, H / 2 + 5);
  }
}

// End of match: winner and final standings (drawn instead of the normal HUD).
function drawResults() {
  const s = mp.snap;
  const rows = ranking();
  ctx.fillStyle = '#000d'; ctx.fillRect(0, 0, W, H);
  drawSoundIndicator();
  const y0 = Math.max(30, H / 2 - 230);

  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px system-ui';
  ctx.font = `bold ${Math.min(44, 44 * (W - 40) / ctx.measureText('MATCH OVER').width)}px system-ui`;
  ctx.fillText('MATCH OVER', W / 2, y0);

  const top = rows[0];
  if (!top) return;
  const tied = rows[1] && rows[1].s === top.s;
  const winner = tied ? `It's a tie at ${fmtPts(top.s)} points!`
    : `🏆 ${top.id === mp.myId ? 'You win' : top.n + ' wins'} with ${fmtPts(top.s)} points!`;
  ctx.font = 'bold 22px system-ui';
  ctx.font = `bold ${Math.min(22, 22 * (W - 40) / Math.max(1, ctx.measureText(winner).width))}px system-ui`;
  ctx.fillStyle = '#ffe082';
  ctx.fillText(winner, W / 2, y0 + 60);

  // table: name on the left, three number columns on the right
  const colW = Math.min(420, W - 40), x = W / 2 - colW / 2, right = x + colW;
  const cols = [['Kills', right - 120, p => p.k], ['Deaths', right - 60, p => p.d], ['Points', right, p => fmtPts(p.s)]];
  let yy = y0 + 110;
  ctx.font = 'bold 14px system-ui'; ctx.fillStyle = '#aaa';
  ctx.textAlign = 'left'; ctx.fillText('Player', x, yy);
  ctx.textAlign = 'right'; for (const [label, cx] of cols) ctx.fillText(label, cx, yy);
  ctx.font = '16px system-ui';
  for (const [i, p] of rows.slice(0, MULTIPLAYER.maxPlayers).entries()) {
    yy += 26;
    ctx.fillStyle = p.id === mp.myId ? '#fff' : p.c;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${p.id === mp.myId ? 'You' : p.n}`, x, yy, colW - 170); // squeeze long names
    ctx.textAlign = 'right';
    for (const [, cx, val] of cols) ctx.fillText(String(val(p)), cx, yy);
  }
  ctx.textAlign = 'center'; ctx.fillStyle = '#c8e65a'; ctx.font = '16px system-ui';
  ctx.fillText(`Back to the lobby in ${Math.max(1, Math.ceil(s.et))}…`, W / 2, yy + 46);
}

function drawMpStatus() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.font = 'bold 28px system-ui';
  const title = mp.status === 'failed' ? 'Could not connect' : 'Multiplayer';
  ctx.fillText(title, W / 2, H / 2 - 50);
  ctx.font = '17px system-ui'; ctx.fillStyle = '#ccc';
  const text = mp.statusText || 'Connecting…';
  ctx.font = `${Math.min(17, 17 * (W - 40) / Math.max(1, ctx.measureText(text).width))}px system-ui`;
  ctx.fillText(text, W / 2, H / 2);
  ctx.font = '15px system-ui'; ctx.fillStyle = '#888';
  ctx.fillText(touchMode ? 'Tap to go back' : 'Click or press Esc to go back', W / 2, H / 2 + 45);
}
