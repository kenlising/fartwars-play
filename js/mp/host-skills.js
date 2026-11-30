// Multiplayer: animal skills, as decided by the host (the match referee).
// Shared helpers (timers, dash, leap, landing spots) are in js/skills.js; numbers in config.js.
//
// Players only tell the host "I pressed my skill"; the host checks the cooldown, makes the
// clouds, deals the damage and tells everyone with a 'skill' event. Players move themselves,
// so a rolling Pig, charging Cow or leaping Frog moves on its own screen and the host follows.
//
// createHostSkills(h) takes what it needs from host.js:
//   h.S (match state)  h.emit(event)  h.damage(victim, amount, attackerId)
//   h.addClouds(puffs, cloudCfg, ownerId)  h.r1(number)  h.WW / h.WH (arena size)
function createHostSkills(h) {
  const { S, emit, r1 } = h;
  const carrots = []; // Bunny carrots in the air: { x, y, t, owner, sk }
  const skillOf = p => (ANIMALS[p.animal] || {}).skill || null;

  // Tell everyone a skill went off (they show the effect and play the sound).
  const announce = (p, s, extra = {}) => emit({ k: 'skill', p: p.id, s, x: r1(p.x), y: r1(p.y), ...extra });
  const cloudEvent = (puffs, c) => ({ puffs, dur: c.duration, dps: c.dps });

  // Damages every other living player within `radius` of (x, y).
  function hurtNear(x, y, radius, dmg, ownerId) {
    for (const v of S.players.values()) {
      if (v.alive && v.id !== ownerId && Math.hypot(v.x - x, v.y - y) < radius + PLAYER.radius) h.damage(v, dmg, ownerId);
    }
  }

  function useSkill(p) {
    const sk = skillOf(p);
    // the cooldown is enforced here, not by players (with half a second of slack for network delay)
    if (!sk || !p.alive || p.skillCd > 0.5) return;
    p.skillCd = sk.cooldown;
    const fx = p.fx;
    switch (sk.kind) {
      case 'roll':
        fx.dash = { t: sk.dur, kind: 'roll', puffT: 0, hit: new Set() };
        announce(p, 'roll');
        break;
      case 'stampede': {
        fx.dash = { t: sk.dur, kind: 'stampede', puffT: 0, hit: new Set() };
        const puffs = h.addClouds(blobPuffs(p.x, p.y, sk.cloud), sk.cloud, p.id); // left behind
        announce(p, 'stampede', cloudEvent(puffs, sk.cloud));
        break;
      }
      case 'stink': {
        const puffs = h.addClouds(blobPuffs(p.x, p.y, sk.cloud), sk.cloud, p.id);
        announce(p, 'stink', cloudEvent(puffs, sk.cloud));
        break;
      }
      case 'nine': fx.nine = sk.dur; announce(p, 'nine'); break;
      case 'fetch': fx.fetch = sk.dur; announce(p, 'fetch'); break;
      case 'hibernate': fx.hib = sk.dur; p.fire = false; announce(p, 'hibernate'); break;
      case 'bamboo': p.gas = PLAYER.maxGas; fx.free = sk.dur; announce(p, 'bamboo'); break;
      case 'sneak': fx.sneak = sk.dur; announce(p, 'sneak'); break;
      case 'leap': {
        // lands where the player's screen says, if that's within jumping range; otherwise where they aimed
        const w = p.leapTo;
        const to = w && Math.hypot(w.x - p.x, w.y - p.y) <= sk.range + 40
          ? landingSpot(w.x, w.y, w.x, w.y, 0, h.WW, h.WH)
          : landingSpot(p.x, p.y, p.tx, p.ty, sk.range, h.WW, h.WH);
        fx.leap = { t: sk.dur, x1: to.x, y1: to.y };
        announce(p, 'leap');
        break;
      }
      case 'carrot': {
        const to = landingSpot(p.x, p.y, p.tx, p.ty, sk.range, h.WW, h.WH);
        carrots.push({ x: to.x, y: to.y, t: sk.dur, owner: p.id, sk });
        announce(p, 'carrot', { tx: r1(to.x), ty: r1(to.y), t: sk.dur });
        break;
      }
    }
  }

  function update(dt) {
    for (const p of S.players.values()) {
      p.skillCd -= dt;
      const fx = p.fx, sk = skillOf(p);
      tickFx(fx, dt);
      if (!p.alive || !sk) { p.fx = newFx(); continue; }

      if (fx.hib > 0) p.hp = Math.min(PLAYER.maxHp, p.hp + sk.heal / sk.dur * dt); // Bear naps and heals

      if (fx.fetch > 0) { // Dog: nearby food and guns fly to you
        fx.fetch -= dt;
        for (const it of [...S.foods, ...S.guns]) {
          const dx = p.x - it.x, dy = p.y - it.y, d = Math.hypot(dx, dy);
          if (d > 4 && d < sk.radius) { const step = Math.min(d, sk.speed * dt); it.x += dx / d * step; it.y += dy / d * step; }
        }
      }

      if (fx.dash) {
        const dash = fx.dash;
        dash.t -= dt;
        if (dash.kind === 'roll') { // Pig: fart trail
          dash.puffT -= dt;
          if (dash.puffT <= 0) {
            dash.puffT = sk.every;
            const c = sk.cloud;
            emit({ k: 'fan', ...cloudEvent(h.addClouds([{ x: p.x, y: p.y, r: c.radius }], c, p.id), c) });
          }
        } else { // Cow: knock aside everyone it runs into (once each)
          for (const v of S.players.values()) {
            if (v === p || !v.alive || dash.hit.has(v.id)) continue;
            const dx = v.x - p.x, dy = v.y - p.y, d = Math.hypot(dx, dy);
            if (d > PLAYER.radius * 2 + 6) continue;
            dash.hit.add(v.id);
            h.damage(v, sk.dmg, p.id);
            const ux = d > 0 ? dx / d : 1, uy = d > 0 ? dy / d : 0;
            const pdx = r1(ux * sk.push), pdy = r1(uy * sk.push);
            v.x = Math.max(PLAYER.radius, Math.min(h.WW - PLAYER.radius, v.x + pdx));
            v.y = Math.max(PLAYER.radius, Math.min(h.WH - PLAYER.radius, v.y + pdy));
            emit({ k: 'push', v: v.id, dx: pdx, dy: pdy, x: r1(v.x), y: r1(v.y) }); // the victim moves themselves
          }
        }
        if (dash.t <= 0) fx.dash = null;
      }

      if (fx.leap) { // Frog: splash on landing
        fx.leap.t -= dt;
        if (fx.leap.t <= 0) {
          const { x1, y1 } = fx.leap;
          fx.leap = null;
          hurtNear(x1, y1, sk.radius, sk.dmg, p.id);
          const puffs = h.addClouds(blobPuffs(x1, y1, sk.cloud), sk.cloud, p.id);
          emit({ k: 'skill', p: p.id, s: 'land', x: r1(x1), y: r1(y1), ...cloudEvent(puffs, sk.cloud) });
        }
      }
    }

    // Bunny carrots landing
    for (const c of carrots) {
      c.t -= dt;
      if (c.t > 0) continue;
      hurtNear(c.x, c.y, c.sk.radius, c.sk.dmg, c.owner);
      const puffs = h.addClouds(blobPuffs(c.x, c.y, c.sk.cloud), c.sk.cloud, c.owner);
      emit({ k: 'skill', p: c.owner, s: 'carrotHit', x: r1(c.x), y: r1(c.y), ...cloudEvent(puffs, c.sk.cloud) });
    }
    for (let i = carrots.length - 1; i >= 0; i--) if (carrots[i].t <= 0) carrots.splice(i, 1);
  }

  // Damage to player v, changed by their skill. Returns how much damage actually happens.
  function adjustDamage(v, amount) {
    const fx = v.fx, sk = skillOf(v);
    if (!sk) return amount;
    if (fx.leap) return 0;                       // Frog in the air
    if (fx.hib > 0) amount *= sk.taken;          // Bear hibernating
    if (fx.nine > 0 && v.hp - amount <= 0) {     // Cat: stay on 1 health
      fx.nine = 0;
      emit({ k: 'skill', p: v.id, s: 'saved', x: r1(v.x), y: r1(v.y) });
      return Math.max(0, v.hp - 1);
    }
    return amount;
  }

  return {
    useSkill, update, adjustDamage,
    canFire: p => !(p.fx.hib > 0),                          // Bear can't shoot while napping
    shotCost: (p, g) => (p.fx.free > 0 ? 0 : g.cost),       // Panda shoots for free
    bits: p => fxBits(p.fx),
  };
}
