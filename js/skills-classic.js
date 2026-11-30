// Animal skills in Classic mode (shared parts are in skills.js).
// The player carries player.skillCd (seconds until ready) and player.fx (see newFx).

function useSkillClassic() {
  const sk = mySkill();
  if (!sk) return;
  if (player.skillCd > 0) return skillNotReady(player.x, player.y, player.skillCd);
  player.skillCd = sk.cooldown;
  const fx = player.fx, x = player.x, y = player.y;

  switch (sk.kind) {
    case 'roll':
      fx.dash = startDash(sk, aimAngle());
      break;
    case 'stampede':
      fx.dash = startDash(sk, aimAngle());
      fartBlob(x, y, sk.cloud); // a cloud left behind where the charge started
      break;
    case 'stink':
      fartBlob(x, y, sk.cloud);
      break;
    case 'nine':
      fx.nine = sk.dur;
      break;
    case 'fetch':
      fx.fetch = sk.dur;
      break;
    case 'hibernate':
      fx.hib = sk.dur;
      break;
    case 'leap':
      fx.leap = startLeap(sk, x, y, mouseWorld().x, mouseWorld().y, CLASSIC_WORLD.w, CLASSIC_WORLD.h);
      break;
    case 'bamboo':
      player.gas = PLAYER.maxGas;
      fx.free = sk.dur;
      break;
    case 'sneak':
      fx.sneak = sk.dur;
      break;
    case 'carrot': {
      const to = landingSpot(x, y, mouseWorld().x, mouseWorld().y, sk.range, CLASSIC_WORLD.w, CLASSIC_WORLD.h);
      throwCarrot(x, y, to.x, to.y, sk.dur, (lx, ly) => {
        hurtEnemiesNear(lx, ly, sk.radius, sk.dmg);
        fartBlob(lx, ly, sk.cloud);
        skillEffects('carrotHit', lx, ly);
        sfx.skill('carrotHit');
      });
      break;
    }
  }
  sfx.skill(sk.kind);
  skillEffects(sk.kind, x, y);
}

// Damages every enemy within `radius` of (x, y).
function hurtEnemiesNear(x, y, radius, dmg) {
  for (const e of enemies) {
    if (Math.hypot(e.x - x, e.y - y) < radius + e.r) { e.hp -= dmg; e.flash = 0.1; addDamageNumber(e.x, e.y - e.r, dmg, '#ffcc55'); }
  }
}

// Called from updatePlayer every frame. Returns true when a skill is doing the
// moving (rolling, charging, leaping) or stopping it (hibernating).
function updateSkillClassic(dt) {
  const fx = player.fx, sk = mySkill();
  player.skillCd -= dt;
  tickFx(fx, dt);
  if (takeSkillPress()) useSkillClassic();
  updateCarrots(dt);

  // Hibernate: heal over the nap
  if (fx.hib > 0) player.hp = Math.min(PLAYER.maxHp, player.hp + sk.heal / sk.dur * dt);

  // Fetch: food and pickups nearby fly to you
  if (fx.fetch > 0) {
    fx.fetch -= dt;
    for (const it of [...foods, ...pickups]) {
      const dx = player.x - it.x, dy = player.y - it.y, d = Math.hypot(dx, dy);
      if (d > 4 && d < sk.radius) { const step = Math.min(d, sk.speed * dt); it.x += dx / d * step; it.y += dy / d * step; }
    }
  }

  if (fx.dash) {
    const dash = fx.dash;
    dashStep(dash, player, sk, dt, CLASSIC_WORLD.w, CLASSIC_WORLD.h, dash.kind === 'roll' ? (x, y) => spawnCloud(x, y, sk.cloud.radius, sk.cloud) : null);
    if (dash.kind === 'stampede') { // knock aside every enemy the cow runs into (once each)
      for (const e of enemies) {
        if (dash.hit.has(e) || Math.hypot(e.x - player.x, e.y - player.y) > e.r + player.r + 4) continue;
        dash.hit.add(e);
        e.hp -= sk.dmg; e.flash = 0.1;
        addDamageNumber(e.x, e.y - e.r, sk.dmg, '#ffcc55');
        e.x += dash.dx * sk.push; e.y += dash.dy * sk.push;
        burst(e.x, e.y, e.color, 10, 200);
        sfx.hit();
      }
    }
    if (dash.t <= 0) fx.dash = null;
    return true;
  }
  if (fx.leap) {
    leapStep(fx.leap, player, dt);
    if (fx.leap.t <= 0) { // landed: splash
      fx.leap = null;
      hurtEnemiesNear(player.x, player.y, sk.radius, sk.dmg);
      fartBlob(player.x, player.y, sk.cloud);
      skillEffects('land', player.x, player.y);
      sfx.skill('land');
    }
    return true;
  }
  return fx.hib > 0;
}

// Damage to the player, changed by skills. Returns how much damage actually happens.
function skillDamageClassic(amount) {
  const fx = player.fx, sk = mySkill();
  if (fx.leap) return 0;                         // in the air: can't be touched
  if (fx.hib > 0) amount *= sk.taken;            // hibernating: barely hurts
  if (fx.nine > 0 && player.hp - amount <= 0) {  // Nine Lives: stay on 1 health
    fx.nine = 0;
    skillEffects('saved', player.x, player.y);
    sfx.skill('saved');
    return Math.max(0, player.hp - 1);
  }
  return amount;
}

// Shooting while skills are going.
const canShootClassic = () => !(player.fx.hib > 0);
const shotCostClassic = g => (player.fx.free > 0 ? 0 : g.cost);

// Where enemies head: straight for you, unless you're sneaking (then they wander).
function enemyTarget(e) {
  if (player.fx.sneak <= 0) return player;
  if (!e.wander || Math.hypot(e.wander.x - e.x, e.wander.y - e.y) < 20) {
    e.wander = { x: 40 + Math.random() * (CLASSIC_WORLD.w - 80), y: 40 + Math.random() * (CLASSIC_WORLD.h - 80) };
  }
  return e.wander;
}
