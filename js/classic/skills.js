// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Classic: what each animal skill does. (Shared parts: skills/skills.js, shared/motion.js.)
// You carry player.skillCd (seconds until ready) and player.fx (the skill's timers).

const inClassic = [CLASSIC_WORLD.w, CLASSIC_WORLD.h]; // arena size, for moves and landing spots

function useSkillClassic() {
  const sk = mySkill();
  if (!sk) return;
  if (player.skillCd > 0) return skillNotReady(player.x, player.y, player.skillCd);
  player.skillCd = sk.cooldown;
  const fx = player.fx, x = player.x, y = player.y, aim = mouseWorld();

  switch (sk.kind) {
    case 'stampede': fartBlob(x, y, sk.cloud); // a cloud left where the charge starts, then charge
    // falls through
    case 'roll':      fx.dash = startDash(sk, aimAngle()); break;
    case 'stink':     fartBlob(x, y, sk.cloud); break;
    case 'nine':      fx.nine = sk.dur; break;
    case 'fetch':     fx.fetch = sk.dur; break;
    case 'hibernate': fx.hib = sk.dur; break;
    case 'sneak':     fx.sneak = sk.dur; break;
    case 'bamboo':    player.gas = PLAYER.maxGas; fx.free = sk.dur; break;
    case 'leap':      fx.leap = startLeap(sk, x, y, aim.x, aim.y, ...inClassic); break;
    case 'carrot': {
      const to = landingSpot(x, y, aim.x, aim.y, sk.range, ...inClassic);
      throwCarrot(x, y, to.x, to.y, sk.dur, (lx, ly) => splash(lx, ly, sk, 'carrotHit'));
      break;
    }
  }
  skillMoment(sk.kind, x, y);
}

// A skill landing at (x, y): hurts enemies nearby and leaves a fart cloud (Frog, Bunny).
function splash(x, y, sk, kind) {
  hurtEnemiesNear(x, y, sk.radius, sk.dmg);
  fartBlob(x, y, sk.cloud);
  skillMoment(kind, x, y);
}

// Called by updatePlayer every frame. Returns true when a skill is doing the moving
// (rolling, charging, leaping) or stopping it (hibernating).
function updateSkillClassic(dt) {
  const fx = player.fx, sk = mySkill();
  skillTick(player, sk, dt, [...foods, ...pickups]); // timers, Bear healing, Dog fetching
  if (takeSkillPress()) useSkillClassic();
  updateCarrots(dt);

  if (fx.dash) {
    const dash = fx.dash;
    dashStep(dash, player, sk, dt, ...inClassic, dash.kind === 'roll' ? (x, y) => spawnCloud(x, y, sk.cloud.radius, sk.cloud) : null);
    if (dash.kind === 'stampede') stampedeHits(dash, sk);
    if (dash.t <= 0) fx.dash = null;
    return true;
  }
  if (fx.leap) {
    leapStep(fx.leap, player, dt);
    if (fx.leap.t <= 0) { const padJump = fx.leap.pad; fx.leap = null; if (!padJump) splash(player.x, player.y, sk, 'land'); } // (a jump pad's flight doesn't splash)
    return true;
  }
  return fx.hib > 0;
}

// A charging Cow knocks aside every enemy it runs into (once each).
function stampedeHits(dash, sk) {
  for (const e of enemies) {
    if (dash.hit.has(e) || Math.hypot(e.x - player.x, e.y - player.y) > e.r + player.r + 4) continue;
    dash.hit.add(e);
    hurtEnemy(e, sk.dmg, '#ffcc55');
    e.x += dash.dx * sk.push; e.y += dash.dy * sk.push;
    burst(e.x, e.y, e.color, 10, 200);
    sfx.hit();
  }
}

// Where enemies head: straight for you, unless you're sneaking (then they wander).
function enemyTarget(e) {
  if (player.fx.sneak <= 0) return player;
  if (!e.wander || Math.hypot(e.wander.x - e.x, e.wander.y - e.y) < 20) {
    e.wander = { x: 40 + Math.random() * (CLASSIC_WORLD.w - 80), y: 40 + Math.random() * (CLASSIC_WORLD.h - 80) };
  }
  return e.wander;
}
