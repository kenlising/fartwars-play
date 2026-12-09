// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// 3D Brawl: you against computer players, drawn in 3D.
//
// The trick: the game itself is still flat (2D). It's a multiplayer match (the same
// rules, js/mp/host.js) hosted in your own browser, with bots (bots.js) instead of people.
// The multiplayer client (js/mp/client.js) moves you, reads your controls and handles what
// happens, exactly as online. Only the picture is different: instead of the 2D arena, the
// 3D view (js/view3d/) draws the same match every frame, and the usual HUD goes on top.
// Nothing is sent over the internet.

// Main menu's 3D Brawl button.
function startBrawl() {
  mpStart({ type: 'bots' }); // (stops before connecting: see client.js)
  mp.statusText = 'Loading the 3D arena…';
  const mode = mp.mode;
  view3d.init().then(() => {
    if (mp.mode !== mode || state !== 'mp' || mp.status !== 'connecting') return; // left while it loaded
    let bots = null;
    // the host's messages go to us as usual (hostOut), and its events to the bots too
    const host = createHost((to, msg) => { if (bots && msg.t === 'ev') bots.hear(msg.e); hostOut(to, msg); },
                            { quick: true, lobbySeconds: BRAWL.lobbySeconds });
    mp.myId = 'host';
    host.addPlayer('host', playerName, myAnimal);
    bots = createBots(host, BRAWL.bots);
    const tick = host.tick;
    host.tick = dt => { bots.think(dt); tick(dt); }; // the bots decide, then the rules run
    mp.host = host; mp.bots = bots; mp.view3d = view3d;
    host.startMatch();
    mp.status = 'playing';
    hostClock.start();
  }).catch(e => {
    if (mp.mode !== mode || state !== 'mp') return;
    mp.status = 'failed';
    mp.statusText = /3D/.test(String(e && e.message)) ? e.message : 'Could not load the 3D arena. Check your connection and try again.';
  });
}

// ---------- drawing ----------

let brawlLast = performance.now();

// The 3D view, then names, health bars and floating numbers on the 2D canvas over it
// (the HUD goes on top after this, in mp/draw.js).
function drawBrawl() {
  const now = performance.now(), dt = Math.min(0.05, (now - brawlLast) / 1000);
  brawlLast = now;
  mp.view3d.render(dt);
  applyViewTransform();
  ctx.clearRect(0, 0, W, H); // see-through, so the 3D view shows
  // a soft dark band along the top, so the HUD's white text reads over the bright grass
  const g = ctx.createLinearGradient(0, 0, 0, 110);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.45)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  box(0, 0, W, 110, g);
  drawBrawlLabels();
}

function drawBrawlLabels() {
  const v = mp.view3d;
  // names and health over the players' heads
  const list = [...mp.others.values()];
  const meSnap = mp.snap.pl.find(isMe);
  if (meSnap) list.push({ ...meSnap, x: mp.me.x, y: mp.me.y, al: mp.me.alive ? 1 : 0, fx: meSnap.fx | fxBits(mp.me.fx) });
  for (const p of list) {
    const m = v.models.get(p.id);
    if (!p.al || !m || !m.root.visible || (!isMe(p) && (p.fx & FX_BITS.sneak))) continue;
    const at = v.toScreen(p.x, p.y, (60 + (m.lift || 0)) * MODEL_SCALE); // (above the tallest ears)
    if (at.behind) continue;
    textStyle(12, '#fff', { bold: true, align: 'center', base: 'bottom' });
    shadowText(shownName(p), at.x, at.y - 8, shownColor(p));
    drawBar(at.x - 18, at.y - 6, 36, 4, Math.max(0, p.hp) / PLAYER.maxHp, hpColor(p.hp));
    if (p.fx & FX_BITS.hib) { // a napping Bear
      const t = performance.now() / 1000;
      textStyle(14, '#cfe0ff', { bold: true, base: 'bottom' });
      ctx.fillText('z'.repeat(1 + (t * 2 | 0) % 3), at.x + 16, at.y - 18 - (t * 10 % 6));
    }
  }

  // knockouts going pfffft, damage numbers and floating words, where they happened
  for (const b of deflaters) {
    const k = 1 - b.t / b.dur, at = v.toScreen(b.x, b.y, 20);
    const size = b.r * (0.25 + 0.75 * k) * at.s;
    ctx.globalAlpha = Math.min(1, k * 2);
    ellipse(at.x, at.y, size * 1.15, size * 0.85, b.color, b.ang);
  }
  for (const d of dmgNums) {
    const at = v.toScreen(d.x, d.y, 40);
    ctx.globalAlpha = Math.min(1, d.life * 3);
    textStyle(Math.round(14 + d.pop * 6), d.color, { bold: true, align: 'center', base: 'middle' });
    shadowText(String(d.n), at.x, at.y, d.color);
  }
  textStyle(16, '#fff', { bold: true, align: 'center', base: 'middle' });
  for (const f of floaters) {
    const at = v.toScreen(f.x, f.y, 50);
    ctx.globalAlpha = Math.min(1, f.life * 2);
    shadowText(f.text, at.x, at.y, f.color);
  }
  ctx.globalAlpha = 1;
}

// Switching to another tab or app pauses the bots (online, the match has to keep going for
// everyone else; here it's only you, so nothing happens while you're away).
document.addEventListener('visibilitychange', () => {
  if (!mp.bots || mp.status !== 'playing') return;
  if (document.hidden) hostClock.stop();
  else hostClock.start();
});
