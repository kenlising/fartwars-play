// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Multiplayer: animal skills, as decided by the host (the match referee).
// Shared rules (timers, healing, fetching, damage changes) are in skills/skills.js, the moves
// in shared/motion.js, and the numbers in config.js.
//
// Players only tell the host "I pressed my skill"; the host checks the cooldown, makes the
// clouds, deals the damage and tells everyone with a 'skill' event. Players move themselves,
// so a rolling Pig, charging Cow or leaping Frog moves on its own screen and the host follows.
//
// createHostSkills(h) takes what it needs from host.js:
//   h.S (match state)  h.emit(event)  h.damage(victim, amount, attackerId)
//   h.addClouds(puffs, cloudCfg, ownerId)  h.WW / h.WH (arena size)
function createHostSkills(h) {
  const { S, emit, WW, WH } = h;
  const carrots = []; // Bunny carrots in the air: { x, y, t, owner, sk }

  // Tells everyone a skill went off at (x, y) (they show the effect and play the sound).
  const announce = (p, s, extra = {}, x = p.x, y = p.y) => emit({ k: 'skill', p: p.id, s, x: r1(x), y: r1(y), ...extra });
  // A fart cloud from player `owner` at (x, y), ready to announce.
  const blob = (x, y, cfg, owner) => cloudEvent(h.addClouds(blobPuffs(x, y, cfg), cfg, owner), cfg);

  // Damages every other living player within `radius` of (x, y).
  function hurtNear(x, y, radius, dmg, ownerId) {
    for (const v of S.players.values()) {
      if (v.alive && v.id !== ownerId && Math.hypot(v.x - x, v.y - y) < radius + PLAYER.radius) h.damage(v, dmg, ownerId);
    }
  }

  // A skill landing at (x, y): hurts players nearby and leaves a fart cloud (Frog, Bunny).
  function splash(owner, x, y, sk, kind) {
    hurtNear(x, y, sk.radius, sk.dmg, owner.id);
    announce(owner, kind, blob(x, y, sk.cloud, owner.id), x, y);
  }

  function useSkill(p) {
    const sk = skillOf(p.animal);
    // the cooldown is enforced here, not by players (with half a second of slack for network delay)
    if (!sk || !p.alive || p.skillCd > 0.5) return;
    p.skillCd = sk.cooldown;
    const fx = p.fx;
    let extra = {};
    switch (sk.kind) {
      case 'roll':      fx.dash = { t: sk.dur, kind: 'roll', puffT: 0, hit: new Set() }; break;
      case 'stampede':  fx.dash = { t: sk.dur, kind: 'stampede', puffT: 0, hit: new Set() }; extra = blob(p.x, p.y, sk.cloud, p.id); break;
      case 'stink':     extra = blob(p.x, p.y, sk.cloud, p.id); break;
      case 'nine':      fx.nine = sk.dur; break;
      case 'fetch':     fx.fetch = sk.dur; break;
      case 'hibernate': fx.hib = sk.dur; p.fire = false; break;
      case 'bamboo':    p.gas = PLAYER.maxGas; fx.free = sk.dur; break;
      case 'sneak':     fx.sneak = sk.dur; break;
      case 'leap': {
        // lands where the player's screen says, if that's within jumping range; otherwise where they aimed
        const w = p.leapTo;
        const to = w && Math.hypot(w.x - p.x, w.y - p.y) <= sk.range + 40
          ? landingSpot(w.x, w.y, w.x, w.y, 0, WW, WH)
          : landingSpot(p.x, p.y, p.tx, p.ty, sk.range, WW, WH);
        fx.leap = { t: sk.dur, x1: to.x, y1: to.y };
        break;
      }
      case 'carrot': {
        const to = landingSpot(p.x, p.y, p.tx, p.ty, sk.range, WW, WH);
        carrots.push({ x: to.x, y: to.y, t: sk.dur, owner: p, sk });
        extra = { tx: r1(to.x), ty: r1(to.y), t: sk.dur };
        break;
      }
    }
    announce(p, sk.kind, extra);
  }

  function update(dt) {
    for (const p of S.players.values()) {
      const sk = skillOf(p.animal);
      if (!p.alive || !sk) { p.skillCd -= dt; p.fx = newFx(); continue; }
      skillTick(p, sk, dt, [...S.foods, ...S.guns]); // timers, Bear healing, Dog fetching
      const fx = p.fx;

      if (fx.dash) {
        const dash = fx.dash;
        dash.t -= dt;
        if (dash.kind === 'roll') { // Pig: fart trail
          // every puff due since the last tick (a slow or busy host's longer ticks leave the same trail,
          // not just one puff a tick), spread along the way they rolled
          if ((dash.puffT -= dt) <= 0) {
            const c = sk.cloud, from = dash.at || p, puffs = [];
            for (let n = 0; dash.puffT <= Math.min(0, dash.t) && n < 4; n++) { // (none after the roll ended, part way through this step)
              const k = dt > 0 ? Math.max(0, Math.min(1, 1 + dash.puffT / dt)) : 1;
              puffs.push({ x: from.x + (p.x - from.x) * k, y: from.y + (p.y - from.y) * k, r: c.radius });
              dash.puffT += sk.every;
            }
            if (dash.puffT <= 0) dash.puffT = sk.every;
            emit({ k: 'fan', ...cloudEvent(h.addClouds(puffs, c, p.id), c) });
          }
          dash.at = { x: p.x, y: p.y };
        } else stampedeHits(p, dash, sk);
        if (dash.t <= 0) fx.dash = null;
      }

      if (fx.leap && (fx.leap.t -= dt) <= 0) { // Frog: splash on landing
        const { x1, y1 } = fx.leap;
        fx.leap = null;
        splash(p, x1, y1, sk, 'land');
      }
    }

    // Bunny carrots landing
    for (const c of carrots) if ((c.t -= dt) <= 0) splash(c.owner, c.x, c.y, c.sk, 'carrotHit');
    for (let i = carrots.length - 1; i >= 0; i--) if (carrots[i].t <= 0) carrots.splice(i, 1);
  }

  // Cow: knocks aside everyone it runs into (once each). The victim moves themselves.
  function stampedeHits(p, dash, sk) {
    for (const v of S.players.values()) {
      if (v === p || !v.alive || dash.hit.has(v.id)) continue;
      const dx = v.x - p.x, dy = v.y - p.y, d = Math.hypot(dx, dy);
      if (d > PLAYER.radius * 2 + 6) continue;
      dash.hit.add(v.id);
      h.damage(v, sk.dmg, p.id);
      const pdx = r1((d > 0 ? dx / d : 1) * sk.push), pdy = r1((d > 0 ? dy / d : 0) * sk.push);
      moveBy(v, pdx, pdy, WW, WH);
      // (their game only hears of it a moment later: room for the speed check, host.js, both ways)
      v.budget = (v.budget || 0) + sk.push * 2;
      emit({ k: 'push', v: v.id, dx: pdx, dy: pdy, x: r1(v.x), y: r1(v.y) });
    }
  }

  return {
    useSkill, update,
    // damage to player v after their skill has its say (Frog in the air, Bear napping, Cat's Nine Lives)
    adjustDamage: (v, amount) => skillDamage(v, skillOf(v.animal), amount, () => announce(v, 'saved')),
    canFire: p => canFire(p.fx),
    shotCost: (p, g) => shotCost(p.fx, g),
    bits: p => fxBits(p.fx),
  };
}
