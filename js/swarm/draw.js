// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Bean Swarm: drawing the night sky, the swarm, you and the HUD, and what taps do.
// Drawn in screen units (the whole game fits on the screen, no camera).

// A night sky drifting past (the same stars every frame, moving down at different speeds).
function drawSky(time) {
  clearScreen('#0d1020');
  for (let i = 0; i < 70; i++) {
    const speed = 20 + (i % 5) * 18;
    const x = (i * 0.6180339 % 1) * W, y = ((i * 0.3819 % 1) * (H + 20) + time * speed) % (H + 20) - 10;
    circle(x, y, 1 + (i % 3) * 0.5, i % 7 ? '#ffffff55' : '#c8e65a88');
  }
}

function drawSwarm() {
  const t = sw.time, s = sw.ship, sy = shipY();
  drawSky(t);
  ctx.save();
  ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); // screen shake

  for (const d of sw.drops) { // power-ups falling (with a glow, so they stand out)
    glow(d.x, d.y, 22, '#c8e65a', '55');
    textStyle(24, '#fff', { align: 'center', base: 'middle' });
    ctx.fillText(d.p.icon, d.x, d.y);
  }
  for (const f of sw.foes) if (f.mode !== 'wait') drawFoe(f, t);
  for (const b of sw.blobs) { glow(b.x, b.y, 14, '#7bd36a', '66'); circle(b.x, b.y, 7, '#a8c040'); }
  for (const b of sw.shots) { glow(b.x, b.y, 9, '#ffe082', '55'); ellipse(b.x, b.y, 3.5, 8, '#fff6c0'); }

  if (s.alive && !(s.safe > 0 && (t * 10 | 0) % 2)) { // blinks while safe after coming back
    drawCharacter({ x: s.x, y: sy, aim: -Math.PI / 2, facing: -Math.PI / 2, gun: s.triple > 0 ? 2 : 0, animal: myAnimal });
    if (s.shield) ring(s.x, sy, PLAYER.radius + 10, `rgba(123, 211, 106, ${0.6 + 0.3 * Math.sin(t * 6)})`, 3);
  }
  drawParticles();
  drawFeel();
  drawFloaters();
  ctx.restore();
  drawSwarmHud();
}

function drawSwarmHud() {
  const s = sw.ship;
  drawSoundIndicator();
  if (!sw.over) drawEdgeLabel(edgeButtonRect(), touchMode ? '⏸ Pause' : '⏸ Pause (P)');
  drawTouchControls(0, 0);

  textStyle(22, '#fff', { bold: true });
  ctx.fillText(`${sw.score}`, 16, 12);
  for (let i = 0; i < sw.lives; i++) { // lives left: little copies of your animal
    ctx.save(); ctx.translate(26 + i * 26, 52); drawAnimal(myAnimal, 9, -Math.PI / 2); ctx.restore();
  }
  if (s.triple > 0) { textStyle(14, '#ffe082', { bold: true }); ctx.fillText(`🥫 Triple toot ${Math.ceil(s.triple)}s`, 16, 68); }
  textStyle(16, '#c8e65a', { bold: true, align: 'center' });
  ctx.fillText(`WAVE ${sw.wave}`, W / 2, 12);

  if (!sw.over && !sw.foes.length && sw.waveT > 0) { // next wave coming
    textStyle(36, '#fff', { bold: true, align: 'center', base: 'middle' });
    ctx.fillText(sw.wave ? `Wave ${sw.wave + 1}` : 'Here they come!', W / 2, H * 0.4);
  }
  if (sw.paused) centerText('PAUSED', touchMode ? 'Tap to carry on' : 'Click or press P to carry on');
  if (sw.over) {
    const record = sw.newBest ? '🏆 NEW BEST SCORE!' : `Best: wave ${swarmBest.wave} · score ${swarmBest.score}`;
    centerText('SWARMED!', `Wave ${sw.wave} · Score ${sw.score}\n${record}\n\n${touchMode ? 'Tap' : 'Click'} to continue`);
  }
}

// A tap while playing. Returns true if it was used (otherwise it fires, or grabs a thumbstick).
function swarmTap(x, y) {
  if (sw.over) { if (sw.overT <= 0) state = 'menu'; return true; }
  if (inside(x, y, soundRect())) { sfx.toggleMute(); return true; }
  if (sw.paused) { setSwarmPaused(false); return true; }
  if (inside(x, y, edgeButtonRect())) { setSwarmPaused(true); return true; }
  return false;
}
