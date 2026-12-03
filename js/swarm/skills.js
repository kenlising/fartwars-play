// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Bean Swarm: the animal skills, reworked for sliding along the bottom of the screen.
// They unlock at wave SWARM.unlock.skill. Each skill's numbers are in ANIMALS (config.js);
// the timers, controls and looks are shared (skills/skills.js, skills/skill-look.js).
//
//   Pig    Hog Roll      roll sideways (can't be hit), leaving gas that rises into divers
//   Skunk  Stink Bomb    a wall of gas above you
//   Cat    Nine Lives    the next hit doesn't cost a life
//   Dog    Fetch!        falling power-ups fly to you
//   Bear   Hibernate     curl up: nothing can hurt you, but you can't move or shoot
//   Frog   Leap          hop sideways (can't be hit), splash on landing
//   Panda  Bamboo Bloat  full gas and free shots
//   Fox    Sly Sneak     the swarm loses track of you: no dives at you, nothing hits you
//   Bunny  Carrot Toss   lob a carrot into the swarm; it bursts into gas
//   Cow    Stampede      charge sideways, popping any diver in the way

const skillUnlocked = () => !!mySkill() && sw.wave >= SWARM.unlock.skill;

// Every foe within `radius` of (x, y) takes `dmg`.
function hurtFoesNear(x, y, radius, dmg) {
  for (const f of sw.foes) if (f.mode !== 'wait' && Math.hypot(f.x - x, f.y - y) < radius + f.r) hurtFoe(f, dmg);
}

// A skill landing at (x, y) (Frog, Bunny): foes nearby hurt, and a cloud of gas.
function swarmSplash(x, y, sk, kind) {
  hurtFoesNear(x, y, sk.radius, sk.dmg);
  fartBlob(x, y, sk.cloud);
  skillMoment(kind, x, y);
}

function useSwarmSkill() {
  const sk = mySkill(), p = player;
  if (!p.alive || !sk) return;
  if (!skillUnlocked()) return skillNotReady(p.x, p.y, 0, `${sk.name} unlocks at wave ${SWARM.unlock.skill}`);
  if (p.skillCd > 0) return skillNotReady(p.x, p.y, p.skillCd);
  p.skillCd = sk.cooldown;
  const fx = p.fx, x = p.x, y = p.y, dir = sw.dir; // dir: the way you last moved (-1 left, 1 right)

  switch (sk.kind) {
    case 'stampede': fartBlob(x, y - 30, sk.cloud); // a cloud where the charge starts, then charge
    // falls through
    case 'roll':      fx.dash = { ...startDash(sk, 0), dx: dir, dy: 0 }; break;
    case 'stink':     fartBlob(x, y - 140, sk.cloud); break;
    case 'nine':      fx.nine = sk.dur; break;
    case 'fetch':     fx.fetch = sk.dur; break;
    case 'hibernate': fx.hib = sk.dur; break;
    case 'sneak':     fx.sneak = sk.dur; break;
    case 'bamboo':    p.gas = PLAYER.maxGas; fx.free = sk.dur; break;
    case 'leap':      fx.leap = startLeap(sk, x, y, x + dir * sk.range, y, W, H); break;
    case 'carrot':    throwCarrot(x, y, x, Math.max(formTop(), y - sk.range), sk.dur, (lx, ly) => swarmSplash(lx, ly, sk, 'carrotHit')); break;
  }
  skillMoment(sk.kind, x, y);
}

// Every frame. Returns true while a skill does the moving (roll, charge, leap) or holds you still (nap).
function updateSwarmSkill(dt) {
  const p = player, sk = mySkill(), fx = p.fx;
  skillTick(p, sk, dt, sw.drops); // timers, and the Dog pulling power-ups in
  if (takeSkillPress()) useSwarmSkill();
  updateCarrots(dt);

  if (fx.dash) {
    const dash = fx.dash;
    dashStep(dash, p, sk, dt, W, H, dash.kind === 'roll' ? (x, y) => spawnCloud(x, y - 20, sk.cloud.radius, sk.cloud) : null);
    if (dash.kind === 'stampede') {
      for (const f of sw.foes) if (f.mode === 'dive' && Math.hypot(f.x - p.x, f.y - p.y) < f.r + PLAYER.radius + 10) hurtFoe(f, f.hp);
    }
    if (dash.t <= 0) fx.dash = null;
    return true;
  }
  if (fx.leap) {
    leapStep(fx.leap, p, dt);
    if (fx.leap.t <= 0) { fx.leap = null; swarmSplash(p.x, p.y, sk, 'land'); }
    return true;
  }
  return fx.hib > 0;
}

// Can nothing hurt you right now? (just back, rolling, charging, in the air, napping, sneaking)
function shipProtected() {
  const p = player, fx = p.fx;
  return !p.alive || p.safe > 0 || !!fx.dash || !!fx.leap || fx.hib > 0 || fx.sneak > 0;
}
