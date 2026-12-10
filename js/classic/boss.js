// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Classic's boss rounds: every BOSS.every waves (config.js), the Bean King turns up.
//
// He's a big, slow enemy (in the `enemies` list, kind 'boss') with three tricks:
//   spit    a fan of beans fired at you (foeShots: dodge them, or hide behind cover)
//   slam    he stops, a red circle shows where he'll land, then BOOM: get out of the circle!
//           Afterwards he's dizzy for a few seconds and takes double damage: that's your chance.
//   summon  at half health, a gang of gas monsters joins in
// Beating him is worth lots of points, and he always drops a power-up and a heart.

const isBossWave = w => w > 0 && w % BOSS.every === 0;
let bossesBeaten = 0; // this run: each Bean King is tougher than the last

// A boss wave: the Bean King comes in at the far side of the arena from you, with a few friends.
function spawnBoss() {
  const far = { x: player.x < CLASSIC_WORLD.w / 2 ? CLASSIC_WORLD.w - 80 : 80, y: player.y < CLASSIC_WORLD.h / 2 ? CLASSIC_WORLD.h - 80 : 80 };
  const hp = BOSS.hp * (1 + bossesBeaten * BOSS.hpGrowth);
  enemies.push({
    kind: 'boss', name: BOSS.name, x: far.x, y: far.y, r: BOSS.r, hp, maxHp: hp, speed: BOSS.speed, dmg: BOSS.dmg,
    color: BOSS.color, pts: BOSS.pts, flash: 0, hitCd: 0, gassed: 0,
    boss: { slamT: BOSS.slam.every, warnT: 0, spitT: BOSS.spit.every, dizzy: 0, summoned: false },
  });
  callout = { text: `👑 BOSS WAVE: ${BOSS.name}!`, t: 2.2 };
  sfx.explosion(); addShake(14);
}

// Every frame, for the boss (called from updateEnemies). Returns true while he's standing still
// (winding up a slam, or dizzy), so he doesn't walk.
function updateBoss(e, dt) {
  const b = e.boss;
  if (b.dizzy > 0) { b.dizzy -= dt; return true; }
  if (b.warnT > 0) { // winding up: the red circle grows, then he lands
    if ((b.warnT -= dt) <= 0) bossSlam(e);
    return true;
  }
  if ((b.slamT -= dt) <= 0) { b.slamT = BOSS.slam.every; b.warnT = BOSS.slam.warn; addFloater(e.x, e.y - e.r - 20, 'HNNNGH…', '#ff8a65'); return true; }
  if ((b.spitT -= dt) <= 0 && player.fx.sneak <= 0) { b.spitT = BOSS.spit.every; bossSpit(e); }
  if (!b.summoned && e.hp < e.maxHp * BOSS.summon.at) { // half health: he calls for help
    b.summoned = true;
    for (let i = 0; i < BOSS.summon.count; i++) {
      const a = i * TAU / BOSS.summon.count;
      const m = { ...ENEMY_TYPES[2], x: e.x + Math.cos(a) * 90, y: e.y + Math.sin(a) * 90, flash: 0, hitCd: 0, gassed: 0 };
      m.hp *= 1 + wave * WAVES.hpGrowth; m.maxHp = m.hp;
      enemies.push(m);
    }
    addFloater(e.x, e.y - e.r - 20, 'GET THEM, MY BEANS!', '#ffe082');
    sfx.wave();
  }
  return false;
}

// The slam: hurts you if you're inside the circle, knocks things about, then he's dizzy.
function bossSlam(e) {
  const S = BOSS.slam;
  if (Math.hypot(player.x - e.x, player.y - e.y) < S.radius + player.r && !(player.fx.leap)) damagePlayer(S.dmg);
  addShake(22); addRing(e.x, e.y, S.radius, '#ff8a65');
  burst(e.x, e.y, '#9a4a2a', 30, 320); burst(e.x, e.y, '#ffcc55', 20, 260);
  sfx.explosion(); buzz(60);
  e.boss.dizzy = BOSS.dizzy;
  addFloater(e.x, e.y - e.r - 20, 'DIZZY! Hit him now!', '#ffe082');
}

// A fan of beans at you.
function bossSpit(e) {
  const P = BOSS.spit, a = Math.atan2(player.y - e.y, player.x - e.x);
  for (let i = 0; i < P.count; i++) {
    const ang = a + (i / (P.count - 1) - 0.5) * P.spread;
    foeShots.push({ x: e.x + Math.cos(ang) * e.r, y: e.y + Math.sin(ang) * e.r, vx: Math.cos(ang) * P.speed, vy: Math.sin(ang) * P.speed, life: 3, dmg: P.dmg });
  }
  sfx.shot('shotgun');
}

// While he's dizzy he takes double damage (hurtEnemy in classic/enemies.js asks this).
const bossWeak = e => !!(e.boss && e.boss.dizzy > 0);

// The beans flying at you: they hit you, or stop at cover.
function updateFoeShots(dt) {
  for (const s of foeShots) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    if (shotBlocker(s.x, s.y) || outsideArena(s.x, s.y, CLASSIC_WORLD.w, CLASSIC_WORLD.h)) { s.life = 0; burst(s.x, s.y, '#9a4a2a', 4, 100); continue; }
    if (Math.hypot(s.x - player.x, s.y - player.y) < player.r + 7) { s.life = 0; damagePlayer(s.dmg); }
  }
  foeShots = foeShots.filter(s => s.life > 0);
}

// Beaten! Big points, a power-up and a heart (and a gun you haven't got, if there is one).
function bossBeaten(e) {
  bossesBeaten++;
  callout = { text: `👑 ${BOSS.name.toUpperCase()} DEFEATED!`, t: 2.4 };
  addShake(24);
  burst(e.x, e.y, '#ffe082', 50, 420); burst(e.x, e.y, '#9a4a2a', 40, 360);
  pickups.push({ x: e.x - 30, y: e.y, type: 'power', power: Math.random() * POWERUPS.length | 0, t: POWERUP_DROPS.classicLifetime });
  pickups.push({ x: e.x + 30, y: e.y, type: 'hp', t: DROPS.healthLifetime });
  const locked = GUNS.map((g, i) => i).filter(i => !player.owned[i]);
  if (locked.length) pickups.push({ x: e.x, y: e.y + 36, type: 'gun', gun: locked[Math.random() * locked.length | 0], t: DROPS.gunLifetime });
}

// ---------- the look (2D; the 3D one is in view3d/animal-3d.js) ----------

// A giant angry bean with a crown. While winding up a slam, a red circle shows where it'll hurt.
function drawBoss(e) {
  const t = performance.now() / 1000, b = e.boss;
  if (b.warnT > 0) { // the slam warning
    const k = 1 - b.warnT / BOSS.slam.warn;
    ctx.globalAlpha = 0.15 + 0.25 * k; circle(e.x, e.y, BOSS.slam.radius, '#ff3b3b'); ctx.globalAlpha = 1;
    ring(e.x, e.y, BOSS.slam.radius * k, '#ff5252', 4);
  }
  groundShadow(e.x, e.y + e.r * 0.8, e.r * 1.1, e.r * 0.4, 0.35);
  const squish = b.warnT > 0 ? 1 + (1 - b.warnT / BOSS.slam.warn) * 0.15 : 1 + Math.sin(t * 4) * 0.03;
  ctx.save(); ctx.translate(e.x, e.y); ctx.scale(squish, 1 / squish);
  ellipse(0, 0, e.r * 1.15, e.r * 0.85, e.flash > 0 ? '#fff' : b.dizzy > 0 ? '#c0743f' : e.color, -0.2);
  ellipse(-e.r * 0.3, -e.r * 0.4, e.r * 0.45, e.r * 0.14, 'rgba(255,255,255,0.3)', -0.3);
  // angry eyes and brows
  for (const s of [-1, 1]) {
    ellipse(s * e.r * 0.32, -e.r * 0.05, e.r * 0.17, e.r * 0.2, '#fff');
    circle(s * e.r * 0.3, 0, e.r * 0.09, '#111');
    ctx.strokeStyle = '#2a1a1a'; ctx.lineWidth = e.r * 0.08;
    ctx.beginPath(); ctx.moveTo(s * e.r * 0.5, -e.r * 0.32); ctx.lineTo(s * e.r * 0.15, -e.r * 0.2); ctx.stroke();
  }
  // the crown
  const cy = -e.r * 0.8;
  poly([[-e.r * 0.4, cy], [-e.r * 0.4, cy - e.r * 0.35], [-e.r * 0.2, cy - e.r * 0.15], [0, cy - e.r * 0.45],
        [e.r * 0.2, cy - e.r * 0.15], [e.r * 0.4, cy - e.r * 0.35], [e.r * 0.4, cy]], '#ffd54f');
  ctx.restore();
  if (b.dizzy > 0) { // stars spinning round his head
    textStyle(16, '#ffe082', { align: 'center', base: 'middle' });
    for (let i = 0; i < 3; i++) { const a = t * 4 + i * TAU / 3; ctx.fillText('★', e.x + Math.cos(a) * e.r * 0.8, e.y - e.r * 1.2 + Math.sin(a) * e.r * 0.25); }
  }
}

// The beans he spits.
function drawFoeShots() {
  for (const s of foeShots) {
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vy, s.vx));
    ellipse(0, 0, 8, 5, '#9a4a2a'); ellipse(-2, -2, 3, 1.2, 'rgba(255,255,255,0.4)');
    ctx.restore();
  }
}

// Across the top while he's around: his name and health (and DIZZY! when he's weak).
function drawBossBar() {
  const e = enemies.find(q => q.kind === 'boss');
  if (!e) return;
  const w = Math.min(420, W - 60), x = W / 2 - w / 2, y = touchMode ? 140 : 92;
  textStyle(16, '#ffe082', { bold: true, align: 'center' });
  shadowText(`👑 ${e.name}${bossWeak(e) ? '  · DIZZY: double damage!' : ''}`, W / 2, y - 20, '#ffe082');
  drawBar(x, y, w, 12, Math.max(0, e.hp) / e.maxHp, bossWeak(e) ? '#ffe082' : '#e74c3c', 2);
}
