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
  const t = sw.time, p = player;
  drawSky(t);
  ctx.save();
  ctx.translate((Math.random() - 0.5) * shake * 0.5, (Math.random() - 0.5) * shake * 0.5); // screen shake (gentle: big moments only)

  for (const d of sw.drops) { // power-ups falling (with a glow, so they stand out)
    glow(d.x, d.y, 22, '#c8e65a', '55');
    textStyle(24, '#fff', { align: 'center', base: 'middle' });
    ctx.fillText(d.p.icon, d.x, d.y);
  }
  for (const f of sw.foes) if (f.mode !== 'wait') drawFoe(f, t);
  drawBullets();
  drawCarrots();
  for (const b of sw.blobs) { glow(b.x, b.y, 14, '#7bd36a', '66'); circle(b.x, b.y, 7, '#a8c040'); }

  if (p.alive && !(p.safe > 0 && (t * 10 | 0) % 2)) { // blinks while safe after coming back
    // your animal with its gun and its skill's look (roll, leap, nap, sneak...)
    drawPlayerBody({ x: p.x, y: p.y, aim: -Math.PI / 2, facing: -Math.PI / 2, gun: p.gun, animal: myAnimal }, fxBits(p.fx), p.fx);
    if (p.shield) ring(p.x, p.y, PLAYER.radius + 10, `rgba(123, 211, 106, ${0.6 + 0.3 * Math.sin(t * 6)})`, 3);
  }
  drawClouds();
  drawParticles();
  drawFeel();
  drawFloaters();
  ctx.restore();
  drawSwarmHud();
}

// Gun slots on touch screens: a compact row at the top, out of the thumbs' way
// (sideways phones: between the score and the sound label; upright: under the score).
function swarmSlotRect(i) {
  const n = GUNS.length, w = Math.min(100, (W - 40) / n - 6), h = 36, gap = 6;
  const left = W > H ? W / 2 - n / 2 * (w + gap) : 20;
  return { x: left + i * (w + gap), y: W > H ? 6 : 100, w, h };
}

// The skill button on touch screens, away from the swarm and your row: under the Pause
// label on sideways phones, above the fire stick on upright ones.
function swarmSkillRect() {
  const s = W > H ? 84 : 72, f = fireStickPos();
  return W > H ? { x: W - s - 18, y: 84, w: s, h: s } : { x: f.x - s / 2, y: f.y - stickR() - s - 34, w: s, h: s };
}

function drawSwarmHud() {
  const p = player;
  drawSoundIndicator();
  if (!sw.over) drawEdgeLabel(edgeButtonRect(), touchMode ? '⏸ Pause' : '⏸ Pause (P)');
  drawWeaponSlots();
  if (skillUnlocked()) drawSkillButton(p.skillCd);
  drawTouchControls(0, 0);

  // top-left: score, lives (little copies of your animal), wave and gas
  textStyle(22, '#fff', { bold: true });
  ctx.fillText(`${sw.score}`, 16, 12);
  for (let i = 0; i < sw.lives; i++) {
    ctx.save(); ctx.translate(26 + i * 26, 52); drawAnimal(myAnimal, 9, -Math.PI / 2); ctx.restore();
  }
  textStyle(13, '#c8e65a', { bold: true });
  ctx.fillText(`WAVE ${sw.wave}`, 16, 66);
  drawBar(16, 84, 110, 8, p.gas / PLAYER.maxGas, p.gas < GUNS[p.gun].cost ? '#ff8a65' : '#c8e65a', 1);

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
  if (!skillUnlocked() && inside(x, y, skillRect())) return false; // (no skill button yet)
  return hudTap(x, y); // gun slots and the skill button (shared/hud.js)
}
