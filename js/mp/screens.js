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
  applyViewTransform();
  ctx.fillStyle = '#121318'; ctx.fillRect(0, 0, W, H);
  drawSoundIndicator();
  const L = mpMenuLayout();
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px system-ui';
  ctx.font = `bold ${Math.min(40, 40 * (W - 40) / ctx.measureText('MULTIPLAYER').width)}px system-ui`;
  ctx.fillText('MULTIPLAYER', W / 2, L.quick.y - 70);

  drawMenuButton(L.quick, 'Quick play', 'Jump into a public battle with anyone', '#9be06a');
  drawMenuButton(L.create, 'Create room', `Get a code to share · up to ${MULTIPLAYER.maxPlayers} players`, '#d4dc5a');
  drawMenuButton(L.join, 'Join room', "Enter a friend's room code", '#c9b04a');
  ctx.strokeStyle = '#666'; ctx.lineWidth = 2; ctx.strokeRect(L.back.x, L.back.y, L.back.w, L.back.h);
  ctx.fillStyle = '#ccc'; ctx.font = 'bold 16px system-ui'; ctx.textBaseline = 'middle';
  ctx.fillText('Back', W / 2, L.back.y + L.back.h / 2);

  drawYouButtons(L);
  ctx.textAlign = 'center';

  const lines = [
    'Online play connects you directly to the other players,',
    'so the host can see your IP address (rough location).',
    'Use a nickname, and play with people you trust.',
  ];
  ctx.font = '13px system-ui';
  const size = Math.min(13, 13 * (W - 40) / Math.max(...lines.map(l => ctx.measureText(l).width)));
  ctx.font = `${size}px system-ui`; ctx.fillStyle = '#999'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, L.textY + i * size * 1.5));
}

function mpMenuTap(x, y) {
  const L = mpMenuLayout();
  if (inside(x, y, L.quick)) mpStart({ type: 'quick' });
  else if (inside(x, y, L.create)) mpStart({ type: 'create' });
  else if (inside(x, y, L.join)) {
    let code = null;
    try { code = prompt('Enter the 5-character room code:'); } catch (e) {}
    if (code === null) return;
    const clean = net.cleanCode(code);
    if (clean) mpStart({ type: 'join', code: clean });
    else { mp.status = 'failed'; mp.statusText = 'That room code is not valid. Codes are 5 letters and numbers.'; state = 'mp'; }
  }
  else if (inside(x, y, L.back)) state = 'menu';
  else if (inside(x, y, L.name)) changeName();
  else if (inside(x, y, L.look)) openLook('mpmenu');
  else if (inside(x, y, soundRect())) sfx.toggleMute();
}

// ---------- the room lobby ----------

// Pick an animal from the lobby; the host hears about it when the picker closes.
function changeAnimalInLobby() {
  openLook('mp', an => {
    if (mp.status !== 'playing') return;
    if (mp.host) mp.host.setAnimal(mp.myId, an);
    else net.send({ t: 'look', an });
  });
}

function lobbyLayout() {
  const s = mp.snap;
  const w = Math.min(380, W - 32), x = W / 2 - w / 2;
  const y = touchMode ? 135 : 90;
  const listH = s.pl.length * 22;
  const btnY = y + 74 + listH + 8;
  const room = net.where && !net.where.quick;
  const half = (w - 30) / 2;
  const inviteY = btnY + 50, startY = inviteY + (room ? 50 : 0);
  const showStart = room && mp.host;
  return {
    panel: { x, y, w, h: (showStart ? startY + 54 : startY + 8) - y },
    listY: y + 74,
    look: { x: x + 10, y: btnY, w: half, h: 40 },
    name: { x: x + 20 + half, y: btnY, w: half, h: 40 },
    invite: room ? { x: x + 10, y: inviteY, w: w - 20, h: 40 } : null,
    start: showStart ? { x: x + 10, y: startY, w: w - 20, h: 44 } : null,
  };
}

function drawButton(r, label, color, enabled = true) {
  ctx.globalAlpha = enabled ? 1 : 0.4;
  ctx.fillStyle = color; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = '#111'; ctx.font = 'bold 15px system-ui';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2, r.w - 10);
  ctx.globalAlpha = 1;
}

function drawLobby() {
  const s = mp.snap, L = lobbyLayout(), P = L.panel;
  const room = net.where && !net.where.quick;
  const enough = s.pl.length >= MULTIPLAYER.minPlayersToStart;
  ctx.fillStyle = '#000c'; ctx.fillRect(P.x, P.y, P.w, P.h);
  ctx.strokeStyle = '#c9b04a'; ctx.lineWidth = 2; ctx.strokeRect(P.x, P.y, P.w, P.h);

  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui';
  ctx.fillText(placeName(), W / 2, P.y + 12, P.w - 20);
  ctx.font = '14px system-ui'; ctx.fillStyle = '#c8e65a';
  let sub;
  if (room) sub = mp.host ? (enough ? 'Press Start when everyone is in' : 'Share the code or invite link with friends')
                          : 'Waiting for the host to start…';
  else sub = s.lt >= 0 ? `Match starts in ${Math.ceil(s.lt)}…` : `Waiting for ${MULTIPLAYER.minPlayersToStart}+ players…`;
  ctx.fillText(sub, W / 2, P.y + 44, P.w - 20);

  // players
  ctx.font = '15px system-ui'; ctx.textAlign = 'left';
  s.pl.forEach((p, i) => {
    const yy = L.listY + i * 22;
    ctx.save();
    ctx.translate(P.x + 22, yy + 11);
    drawAnimal(p.id === mp.myId ? myAnimal : p.an, 7, Math.PI / 2, { ring: p.c });
    ctx.restore();
    ctx.fillStyle = p.id === mp.myId ? '#fff' : '#ddd';
    const tags = (p.id === mp.myId ? ' (you)' : '') + (p.id === 'host' ? '  👑 host' : '');
    ctx.fillText(p.n + tags, P.x + 36, yy, P.w - 50);
  });
  ctx.textAlign = 'right'; ctx.fillStyle = '#999'; ctx.font = '13px system-ui';
  ctx.fillText(`${s.pl.length}/${MULTIPLAYER.maxPlayers}`, P.x + P.w - 12, L.listY - 20);

  drawButton(L.look, `🐾 ${ANIMALS[myAnimal].name}: change`, '#d4dc5a');
  drawButton(L.name, '✏️ Change name', '#d4dc5a');
  if (L.invite) drawButton(L.invite, '🔗 Copy invite link', '#9be06a');
  if (L.start) drawButton(L.start, enough ? '▶ Start match' : `Need ${MULTIPLAYER.minPlayersToStart}+ players to start`, '#c9b04a', enough);
}

// Taps/clicks while in multiplayer. Returns true if used.
function mpTap(x, y) {
  if (mp.status !== 'playing') { mpLeave(); return true; }
  if (!mp.snap) return true;
  if (mp.snap.ph === 'end') return true;
  if (inside(x, y, leaveRect())) { mpLeave(); return true; }
  if (mp.snap.ph === 'lobby') {
    const L = lobbyLayout();
    if (inside(x, y, L.name)) { changeNameInLobby(); return true; }
    if (inside(x, y, L.look)) { changeAnimalInLobby(); return true; }
    if (L.invite && inside(x, y, L.invite)) { copyInvite(net.where.code); return true; }
    if (L.start && inside(x, y, L.start)) { if (!mp.host.startMatch()) showToast(`Need ${MULTIPLAYER.minPlayersToStart}+ players to start`); return true; }
  }
  return hudTap(x, y);
}
