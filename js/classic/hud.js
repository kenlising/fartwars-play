// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Classic's HUD: the shared HUD (shared/hud.js) plus the wave and score, the pause
// button, arrows to enemies off screen, and the game-over and paused screens.

function drawClassicHud() {
  drawSoundIndicator();
  if (state === 'menu') return drawMenu();
  if (state === 'play') { if (!view3dMode) drawEnemyArrows(); drawEdgeLabel(edgeButtonRect(), touchMode ? '⏸ Pause' : '⏸ Pause (P)'); }
  drawPlayerHud(`Wave ${wave}   Score ${score}`, cam.x, cam.y, view3dMode ? screen3d : null); // (3D: view3d/play3d.js)
  if (state === 'play') drawBossBar(); // the Bean King's health (classic/boss.js)

  if (state === 'play' && enemies.length === 0 && wave > 0) {
    textStyle(32, '#fff', { bold: true, align: 'center' });
    ctx.fillText(`Wave ${wave} cleared!`, W / 2, touchMode ? 150 : 80);
  }
  if (state === 'dead') {
    const record = newBest ? '🏆 NEW BEST SCORE!' : `Best: wave ${best.wave} · score ${best.score}`;
    centerText('YOU DIED', `Wave ${wave} · Score ${score}\n${record}\n\n${touchMode ? 'Tap' : 'Click'} to continue`);
  }
  if (state === 'play' && paused) centerText('PAUSED', touchMode ? 'Tap to carry on' : 'Click or press P to carry on');
}

// A tap while playing. Returns true if it was used.
function classicTap(x, y) {
  if (paused) { if (inside(x, y, soundRect())) sfx.toggleMute(); else setPaused(false); return true; }
  if (inside(x, y, edgeButtonRect())) { setPaused(true); return true; }
  return hudTap(x, y);
}

// Red arrows at the edge of the screen pointing at enemies you can't see (closer ones brighter).
function drawEnemyArrows() {
  const m = 26, z = viewZoom(); // m: how far in from the screen edge
  let shown = 0;
  for (const e of enemies) {
    const sx = (e.x - cam.x) * z, sy = (e.y - cam.y) * z, er = e.r * z; // where it is on screen
    if (sx > -er && sx < W + er && sy > -er && sy < H + er) continue;   // on screen
    // where the line from the screen's centre to the enemy crosses the edge
    const dx = sx - W / 2, dy = sy - H / 2;
    const k = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m) / Math.abs(dy || 1e-6));
    ctx.save();
    ctx.translate(W / 2 + dx * k, H / 2 + dy * k); ctx.rotate(Math.atan2(dy, dx));
    ctx.globalAlpha = Math.hypot(e.x - player.x, e.y - player.y) < 700 ? 0.9 : 0.45;
    tri(12, 0, -8, -9, -8, 9, '#ff5252');
    ctx.restore();
    if (++shown >= 20) break;
  }
}
