// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Multiplayer: the multiplayer menu (Quick play / Create room / Join room), the room
// lobby panel, and what taps and clicks do on those screens.

// ---------- opening multiplayer ----------

// Main menu's Multiplayer button.
function openMultiplayer() {
  if (insideClaude) return showSiteLink();
  if (pendingCode) { const c = pendingCode; pendingCode = null; return mpStart({ type: 'join', code: c }); }
  state = 'mpmenu';
}

// ---------- multiplayer menu (Quick play / Create room / Join room) ----------

function mpMenuLayout() {
  const w = Math.min(340, W - 40), h = 54, x = W / 2 - w / 2, gap = 12;
  const top = Math.max(120, H / 2 - 150);
  return {
    quick: { x, y: top, w, h },
    create: { x, y: top + (h + gap), w, h },
    join: { x, y: top + 2 * (h + gap), w, h },
    back: { x, y: top + 3 * (h + gap), w, h: 40 },
    ...youButtons(x, top + 3 * (h + gap) + 52, w),
    textY: top + 3 * (h + gap) + 108,
  };
}

function drawMpMenu() {
  clearScreen();
  drawSoundIndicator();
  const L = mpMenuLayout();
  drawTitle(view3dMode ? 'ONLINE IN 3D' : 'MULTIPLAYER', L.quick.y - 70, 40);

  drawButton(L.quick, 'Quick play', '#9be06a', { sub: 'Jump into a public battle with anyone' });
  drawButton(L.create, 'Create room', '#d4dc5a', { sub: `Get a code to share · up to ${MULTIPLAYER.maxPlayers} players` });
  drawButton(L.join, 'Join room', '#c9b04a', { sub: "Enter a friend's room code" });
  drawFrame(L.back, { stroke: '#666', width: 2 });
  textStyle(16, '#ccc', { bold: true, align: 'center', base: 'middle' });
  ctx.fillText('Back', W / 2, L.back.y + L.back.h / 2);
  drawYouButtons(L);

  drawLines([
    'Online play connects you directly to the other players,',
    'so the host can see your IP address (rough location).',
    'Use a nickname, and play with people you trust.',
  ], L.textY, 13, '#999');
}

function mpMenuTap(x, y) {
  const L = mpMenuLayout();
  if (inside(x, y, L.quick)) mpStart({ type: 'quick' });
  else if (inside(x, y, L.create)) mpStart({ type: 'create' });
  else if (inside(x, y, L.join)) {
    const code = askText('Enter the 5-character room code:');
    if (code === null) return;
    const clean = net.cleanCode(code);
    if (clean) mpStart({ type: 'join', code: clean });
    else { mp.status = 'failed'; mp.statusText = 'That room code is not valid. Codes are 5 letters and numbers.'; state = 'mp'; }
  }
  else if (inside(x, y, L.back)) state = view3dMode ? 'menu3d' : 'menu'; // (back where it was opened from)
  else youTap(x, y, L, 'mpmenu');
}

// ---------- the room lobby ----------

// Pick an animal from the lobby; the host hears about it when the picker closes.
function changeAnimalInLobby() {
  openLook('mp', an => {
    if (mp.status !== 'playing') return;
    mp.me.fx = newFx(); // a roll or nap still going belongs to the old animal
    if (mp.host) mp.host.setAnimal(mp.myId, an);
    else net.send({ t: 'look', an });
  });
}

// The players listed, with the buttons under them. If that would run off the bottom (a phone on
// its side, a full room) and there's room across, the buttons go beside the list instead.
function lobbyLayout() {
  const s = mp.snap;
  const room = net.where && !net.where.quick;
  const showStart = room && mp.host;
  const y = touchMode ? 135 : 90, listY = y + 90, listH = s.pl.length * 22;
  const buttonsH = showStart ? 204 : room ? 108 : 58; // (from the first button row to the panel's bottom)
  const wide = listY + listH + 8 + buttonsH > H - 10 && W >= 460;
  const w = wide ? Math.min(760, W - 32) : Math.min(380, W - 32), x = W / 2 - w / 2;
  const bw = wide ? (w - 30) / 2 : w - 20, bx = wide ? x + 20 + bw : x + 10, half = (bw - 10) / 2;
  const btnY = wide ? listY : listY + listH + 8;
  const rulesY = btnY + 50, inviteY = rulesY + (showStart ? 50 : 0), startY = inviteY + (room ? 50 : 0);
  return {
    panel: { x, y, w, h: Math.max(btnY + buttonsH, listY + listH + 8) - y },
    // the host picks the game mode and teams (mp/modes.js)
    mode: showStart ? { x: bx, y: rulesY, w: half, h: 40 } : null,
    teams: showStart ? { x: bx + half + 10, y: rulesY, w: half, h: 40 } : null,
    listY, listW: wide ? bw : w - 20,
    look: { x: bx, y: btnY, w: half, h: 40 },
    name: { x: bx + half + 10, y: btnY, w: half, h: 40 },
    invite: room ? { x: bx, y: inviteY, w: bw, h: 40 } : null,
    start: showStart ? { x: bx, y: startY, w: bw, h: 44 } : null,
  };
}

function drawLobby() {
  const s = mp.snap, L = lobbyLayout(), P = L.panel;
  const room = net.where && !net.where.quick;
  const enough = s.pl.length >= MULTIPLAYER.minPlayersToStart || s.ru[1] > 0; // (teams: bots fill the gaps)
  drawFrame(P, { fill: '#000c', stroke: '#c9b04a', width: 2 });
  textStyle(22, '#fff', { bold: true, align: 'center' });
  ctx.fillText(placeName(), W / 2, P.y + 12, P.w - 20);
  textStyle(14, '#c8e65a', { align: 'center' });
  let sub;
  if (room) sub = mp.host ? (enough ? 'Press Start when everyone is in' : 'Share the code or invite link with friends')
                          : 'Waiting for the host to start…';
  else sub = s.lt >= 0 ? `Match starts in ${Math.ceil(s.lt)}…` : `Waiting for ${MULTIPLAYER.minPlayersToStart}+ players…`;
  ctx.fillText(sub, W / 2, P.y + 44, P.w - 20);
  // what's being played next (the host's choice)
  textStyle(12, '#9fd8e6', { align: 'center' });
  ctx.fillText(`${MODES[MODE_ORDER[s.ru[0]]].name}${s.ru[1] ? ` · Teams ${s.ru[1]}v${s.ru[1]} (bots fill gaps)` : ''} · ${MODES[MODE_ORDER[s.ru[0]]].desc}`, W / 2, P.y + 62, P.w - 20);

  // players
  s.pl.forEach((p, i) => {
    const yy = L.listY + i * 22;
    ctx.save();
    ctx.translate(P.x + 22, yy + 11);
    drawAnimal(isMe(p) ? myAnimal : p.an, 7, Math.PI / 2, { outline: p.c });
    ctx.restore();
    const tags = (isMe(p) ? ' (you)' : '') + (p.id === 'host' ? '  👑 host' : '');
    textStyle(15, isMe(p) ? '#fff' : '#ddd');
    ctx.fillText(p.n + tags, P.x + 36, yy, L.listW - 30);
  });
  textStyle(13, '#999', { align: 'right' });
  ctx.fillText(`${s.pl.length}/${MULTIPLAYER.maxPlayers}`, P.x + 8 + L.listW, L.listY - 20);

  drawButton(L.look, `🐾 ${ANIMALS[myAnimal].name}: change`, '#d4dc5a');
  drawButton(L.name, '✏️ Change name', '#d4dc5a');
  if (L.mode) drawButton(L.mode, modeLabel(MODE_ORDER[s.ru[0]]), '#7fd0e0');
  if (L.teams) drawButton(L.teams, teamsLabel(s.ru[1]), '#7fd0e0');
  if (L.invite) drawButton(L.invite, '🔗 Copy invite link', '#9be06a');
  if (L.start) drawButton(L.start, enough ? '▶ Start match' : `Need ${MULTIPLAYER.minPlayersToStart}+ players to start`, '#c9b04a', { enabled: enough });
}

// Taps/clicks while in multiplayer. Returns true if used.
function mpTap(x, y) {
  if (mp.status !== 'playing') { mpLeave(); return true; }
  if (!mp.snap) return true;
  if (mp.snap.ph === 'end') return true;
  if (inside(x, y, edgeButtonRect())) { mpLeave(); return true; }
  if (mp.snap.ph === 'lobby') {
    const L = lobbyLayout();
    if (inside(x, y, L.name)) { changeNameInLobby(); return true; }
    if (inside(x, y, L.look)) { changeAnimalInLobby(); return true; }
    if (L.invite && inside(x, y, L.invite)) { copyInvite(net.where.code); return true; }
    if (L.mode && inside(x, y, L.mode)) { cycleMode(); mp.host.setRules(rulesChoice()); return true; }
    if (L.teams && inside(x, y, L.teams)) { cycleTeams(); mp.host.setRules(rulesChoice()); return true; }
    if (L.start && inside(x, y, L.start)) { if (!mp.host.startMatch()) showToast(`Need ${MULTIPLAYER.minPlayersToStart}+ players to start`); return true; }
  }
  return hudTap(x, y);
}
