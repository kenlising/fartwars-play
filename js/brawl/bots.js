// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// 3D Brawl's computer players. Each bot plays like a real player connected to the host:
// it moves itself and sends the host its position, aim, trigger and skill presses
// (host.input), so the host's rules treat bots and people exactly the same.
//
// createBots(host, count, level) adds the bots to the match and returns
//   setCount(n)  adds or removes bots to have n (filling teams' empty places)
//   think(dt)    every host tick, before host.tick: each bot decides what to do and sends it
//   hear(events) the host's events (a charging Cow's push moves a bot, as it would a player)
//
// What a bot does, in order of importance: get out of the Fart Storm, step out of
// someone else's gas, find food when low on gas, grab guns it hasn't got, and fight the
// nearest player it can see: circling them at its gun's best range, leading its shots,
// and using its animal's skill when it fits. On maps with cover (world/maps.js) it only shoots
// when nothing is in the way (or at a gas barrel next to its target), goes round cover to get a
// clear shot, ducks behind it to heal when hurt, and steps sideways when it gets stuck on it.

const BOT_NAMES = ['Gassy Gus', 'Lady Puff', 'Captain Toot', 'Baron Bean', 'Miss Whiff', 'Old Rumble',
                   'Tiny Toot', 'Duke Pong', 'Sir Stinks', 'Nana Breeze', 'Rocket Ron', 'Wind Wendy'];

// Each gun's best fighting distance, and how far its shots go.
const BOT_RANGE = GUNS.map(g => ({
  best: g.sniper ? 560 : g.bubble ? 240 : g.rocket ? 380 : g.pellets > 1 ? 130 : g.delay < 0.1 ? 260 : 320,
  reach: g.speed * (g.life || 1.2) * 0.85,
}));

function createBots(host, count, level = BRAWL.levels.normal) { // level: how good they are (BRAWL.levels)
  const S = host.state, WW = MULTIPLAYER.world.w, WH = MULTIPLAYER.world.h;
  const bots = [], seen = new Map(); // seen: everyone's last spot and speed (for leading shots)

  // different names, and animals other than yours where possible
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  const animals = ANIMALS.map((a, i) => i).filter(i => i !== myAnimal).sort(() => Math.random() - 0.5);
  let made = 0;
  // (ids start with '~', which real players' ids never do: see host.js addPlayer)
  function addBot() {
    const i = made++, id = '~bot' + made;
    host.addPlayer(id, names[i % names.length], animals[i % animals.length], true);
    bots.push({ id, x: 0, y: 0, sq: -1, aim: 0, fx: newFx(), skillSeq: 0, target: null, seeT: 0,
                strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 1, err: 0, errT: 0, burstT: 0, gunT: 0, wander: null, wanderT: 0 });
  }
  for (let i = 0; i < count; i++) addBot();

  function setCount(n) {
    while (bots.length < n) addBot();
    while (bots.length > n) host.removePlayer(bots.pop().id);
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const nearest = (b, list, ok = () => true) => {
    let best = null, bestD = Infinity;
    for (const o of list) { const d = dist(b, o); if (d < bestD && ok(o)) { best = o; bestD = d; } }
    return best;
  };

  // The player to fight: the nearest one it can see (not sneaking, not just respawned),
  // sticking with its current target unless someone is a lot closer.
  // At most level.onYou bots go after you at once: the rest look elsewhere unless you're
  // much closer than anyone else (being mobbed by everyone is no fun).
  // In teams it never picks a teammate; it goes hardest for whoever has the giant bean.
  function pickTarget(b, me, ob) {
    let best = null, bestD = level.sight;
    const onYou = bots.filter(q => q !== b && q.target === 'host').length;
    for (const o of S.players.values()) {
      if (o.id === b.id || !o.alive || o.away || o.protect > 0 || o.fx.sneak > 0) continue; // (not someone away: host.js)
      if (S.rules.teams && o.team === me.team) continue;
      const crowded = o.id === 'host' && b.target !== 'host' && onYou >= level.onYou;
      const carrier = ob && ob.kind === 'bean' && ob.carrier === o.id;
      const d = dist(b, o) * (o.id === b.target ? 0.75 : 1) * (crowded ? 2.5 : 1) * (carrier ? 0.5 : 1);
      if (d < bestD) { best = o; bestD = d; }
    }
    if (!best || best.id !== b.target) b.seeT = 0; // a new target: it takes a moment to react
    b.target = best ? best.id : null;
    return best;
  }

  // A platform worth climbing near bot b (within reach, not too far from the fight): { x, y, w, on }
  // (on: it's already standing on it), or null.
  function highGround(b, p) {
    let best = null, bestD = 420;
    for (const o of S.obstacles) {
      if (o.kind !== 'platform' || o.down) continue;
      const d = Math.hypot(o.x - b.x, o.y - b.y);
      if (d < bestD) { best = o; bestD = d; }
    }
    if (!best) return null;
    return { x: best.x, y: best.y, w: best.w, on: p.up && standingOn(b.x, b.y, S.obstacles) === best };
  }

  // The best gun it owns for this distance (and has the gas for).
  function chooseGun(p, d) {
    const can = i => p.owned[i] && p.gas >= GUNS[i].cost * 2;
    if (d < 210 && can(2)) return 2;
    if (d > 240 && d < 600 && can(3) && p.gas > 45) return 3;
    if (d > 420 && can(4)) return 4;    // the Fart Sniper for far away
    if (d < 340 && can(5)) return 5;    // bouncy bubbles up close
    if (can(1)) return 1;
    return 0;
  }

  // Uses the animal's skill when it would help. Returns true if it did.
  function useSkill(b, p, sk, foe, d) {
    if (!sk || p.skillCd > 0 || b.fx.dash || b.fx.leap || S.phase !== 'play') return false;
    const near = (list, r) => list.some(o => dist(b, o) < r);
    let ok = false;
    switch (sk.kind) {
      case 'roll': case 'stampede': ok = foe && d < 260; break;
      case 'stink': ok = foe && d < 170; break;
      case 'nine': ok = foe && p.hp < 45; break;
      case 'fetch': ok = p.gas < 60 && near([...S.foods, ...S.guns], sk.radius * 0.8); break;
      case 'hibernate': ok = p.hp < 35; break;
      case 'leap': ok = foe && d > 120 && d < sk.range; break;
      case 'bamboo': ok = foe && p.gas < 30; break;
      case 'sneak': ok = foe && p.hp < 40; break;
      case 'carrot': ok = foe && d > 100 && d < sk.range; break;
    }
    if (!ok || Math.random() > level.skill) return false; // (not instantly: like a person deciding)
    // the moves start on the bot's side straight away, as they do for a player (see client.js)
    if (sk.kind === 'roll' || sk.kind === 'stampede') {
      b.fx.dash = { t: sk.dur, puffT: 0, kind: sk.kind, hit: new Set(), dx: (foe.x - b.x) / (d || 1), dy: (foe.y - b.y) / (d || 1) };
    } else if (sk.kind === 'leap') b.fx.leap = startLeap(sk, b.x, b.y, foe.x, foe.y, WW, WH);
    else if (sk.kind === 'hibernate') b.fx.hib = sk.dur;
    else if (sk.kind === 'bamboo') b.fx.free = sk.dur;
    b.skillSeq++;
    return true;
  }

  function thinkOne(b, dt) {
    const p = S.players.get(b.id);
    if (!p) return;
    if (p.spawnSeq !== b.sq) { b.x = p.x; b.y = p.y; b.sq = p.spawnSeq; b.fx = newFx(); b.target = null; } // (re)spawned
    tickFx(b.fx, dt);
    const send = (extra = {}) => host.input(b.id, { x: r1(b.x), y: r1(b.y), aim: b.aim, fire: false, gun: p.gun,
                                                    tx: b.x, ty: b.y, sq: b.sq, sk: b.skillSeq, ...extra });
    if (!p.alive) return send();

    const playing = S.phase === 'play';
    const ob = host.objective ? host.objective() : null; // the zone or bean (mp/modes.js)
    const carrying = !!ob && ob.kind === 'bean' && ob.carrier === b.id;
    const foe = playing ? pickTarget(b, p, ob) : null;
    const d = foe ? dist(b, foe) : Infinity;
    b.seeT += dt;

    // ---------- where to go ----------
    let gx = 0, gy = 0;
    const toward = (x, y, w) => { const dx = x - b.x, dy = y - b.y, l = Math.hypot(dx, dy) || 1; gx += dx / l * w; gy += dy / l * w; };
    const st = S.storm;
    if (st) { // the Fart Storm: get inside, and don't hang around near its edge
      const ds = Math.hypot(b.x - st.x, b.y - st.y);
      if (ds > st.r - 90) toward(st.x, st.y, ds > st.r ? 4 : 2);
    }
    const gas = strongestCloud(b.x, b.y, PLAYER.radius + 24, S.clouds, c => c.owner === b.id);
    if (gas) toward(b.x * 2 - gas.x, b.y * 2 - gas.y, 2.5); // step out of other players' farts
    if (p.gas < 35) { const f = nearest(b, S.foods); if (f) toward(f.x, f.y, 2); }
    const g = nearest(b, S.guns, o => !p.owned[o.g] && dist(b, o) < 500);
    if (g && playing) toward(g.x, g.y, 1.6);
    const pu = nearest(b, S.powers, o => dist(b, o) < 450); // power-ups are worth a detour
    if (pu && playing) toward(pu.x, pu.y, 1.7);
    // the game mode's objective (mp/modes.js)
    if (ob && playing) {
      if (ob.kind === 'hill') { if (dist(b, ob) > ob.r * 0.6) toward(ob.x, ob.y, 2.2); } // into the zone
      else if (carrying) { const pad = ob.pads.find(q => q.team < 0 || q.team === p.team); if (pad) toward(pad.x, pad.y, 3.2); } // run it home
      else if (!ob.carrier) toward(ob.x, ob.y, 2.2); // go get the bean
      else {
        const c = S.players.get(ob.carrier);
        if (c && S.rules.teams && c.team === p.team) { if (dist(b, c) > 120) toward(c.x, c.y, 1.2); } // escort a teammate
        else if (c) toward(c.x, c.y, 2); // hunt the carrier
      }
    }
    // can it shoot them, or is cover in the way? (world/maps.js)
    const clear = !foe || lineClear(b.x, b.y, foe.x, foe.y, S.obstacles, p.up); // (up high: over low cover)
    // hurt: duck behind cover while resting between bursts, and heal up there (health comes back out of a fight)
    const hurt = p.hp < PLAYER.maxHp * 0.6;
    const cover = foe && hurt && b.burstT >= 1 && coverSpot(b.x, b.y, foe.x, foe.y, 240, S.obstacles);
    // the high ground: some bots (more on harder levels) climb a platform near the fight and shoot
    // down from it, shuffling along the top so they're not a sitting duck. They come down when hurt
    // (to hide and heal), for the Fart Storm, or when the game mode has a zone or bean to go for.
    if (b.likesHigh === undefined) b.likesHigh = Math.random() < (level.highGround ?? 0.5);
    const plat = foe && !cover && !hurt && !ob && b.likesHigh && highGround(b, p);
    if (plat && plat.on) toward(plat.x + b.strafe * plat.w * 0.3, plat.y, 1.4); // up there: stay on top
    else if (plat) toward(plat.x, plat.y, 2.2);                                // go and climb it
    if (plat) { if ((b.strafeT -= dt) <= 0) { b.strafe *= -1; b.strafeT = 1 + Math.random() * 1.5; } }
    else if (cover && !carrying) toward(cover.x, cover.y, 1.8);
    else if (foe && !carrying) { // (carrying the bean: just run for the pad, shooting on the way)
      const best = BOT_RANGE[p.gun].best, retreat = p.hp < 30 && p.fx.sneak > 0;
      // behind cover: close in and go round it to get a clear shot
      const radial = retreat ? -1.5 : !clear ? 1 : d > best + 40 ? 1.2 : d < best - 40 ? -1 : 0;
      toward(foe.x, foe.y, radial);
      const tx = -(foe.y - b.y) / (d || 1), ty = (foe.x - b.x) / (d || 1); // circling round them
      const circle = clear ? 0.9 : 1.4;
      gx += tx * circle * b.strafe; gy += ty * circle * b.strafe;
      // (switching sides now and then, but not while going round cover: that would just zigzag)
      if (clear && (b.strafeT -= dt) <= 0) { b.strafe *= -1; b.strafeT = 0.8 + Math.random() * 1.8; }
    } else {
      b.wanderT -= dt;
      if (!b.wander || b.wanderT <= 0 || dist(b, b.wander) < 40) { b.wander = safeSpot(st, WW, WH, 120, S.obstacles); b.wanderT = 3 + Math.random() * 3; }
      toward(b.wander.x, b.wander.y, playing ? 1 : 0.5);
    }
    for (const o of S.players.values()) { // don't stand on top of each other
      if (o.id !== b.id && o.alive && dist(b, o) < 44) toward(b.x * 2 - o.x, b.y * 2 - o.y, 1.2);
    }
    // stuck against an obstacle: head off sideways for a moment to get round it
    if (b.detourT > 0) { b.detourT -= dt; const ox = gx; gx += -gy * b.detour * 1.5; gy += ox * b.detour * 1.5; }
    const len = Math.hypot(gx, gy);
    if (len > 1) { gx /= len; gy /= len; }
    const bx = b.x, by = b.y;

    // ---------- moving (a skill move takes over, as it does for players) ----------
    const sk = skillOf(p.animal);
    const speed = PLAYER.speed * level.speed * (p.pw && p.pw.speed > 0 ? POWERUPS[0].mult : 1) * (carrying ? MODES.bean.carrySpeed : 1);
    if (b.fx.dash) { dashStep(b.fx.dash, b, sk, dt, WW, WH, null); if (b.fx.dash.t <= 0) b.fx.dash = null; }
    else if (b.fx.leap) { leapStep(b.fx.leap, b, dt); if (b.fx.leap.t <= 0) b.fx.leap = null; }
    else if (!(b.fx.hib > 0)) {
      moveBy(b, gx * speed * dt, gy * speed * dt, WW, WH);
      if (!carrying && !tryPads(b, b.fx)) tryTunnels(b, dt); // (jump pads and tunnels: world/maps.js; neither with the bean)
      const want = Math.hypot(gx, gy) * speed * dt;
      if (want > 1 && Math.hypot(b.x - bx, b.y - by) < want * 0.3 && !(b.detourT > 0)) { b.detourT = 0.8; b.detour = b.strafe; } // (the way it was circling)
    }

    // ---------- aiming and shooting ----------
    let tx = b.x + Math.cos(b.aim) * 300, ty = b.y + Math.sin(b.aim) * 300, fire = false, gun = p.gun;
    if (foe) {
      if ((b.gunT -= dt) <= 0) { b.gunT = 0.6; gun = chooseGun(p, d); }
      // lead the shot: aim where they'll be when the fart gets there
      const v = seen.get(foe.id) || { vx: 0, vy: 0 }, time = d / GUNS[gun].speed;
      tx = foe.x + v.vx * time * level.lead; ty = foe.y + v.vy * time * level.lead; // (not perfectly: dodging works)
      // a gas barrel right next to them? Smarter bots shoot that instead
      const barrel = level.barrels && S.obstacles.find(o => o.hp && !o.down && Math.hypot(o.x - foe.x, o.y - foe.y) < 80 &&
        Math.hypot(o.x - b.x, o.y - b.y) > BARREL.blastRadius + 30 && lineClear(b.x, b.y, o.x, o.y, S.obstacles.filter(q => q !== o)));
      if (barrel) { tx = barrel.x; ty = barrel.y; }
      if ((b.errT -= dt) <= 0) { b.err = (Math.random() * 2 - 1) * level.aimError; b.errT = 0.3 + Math.random() * 0.5; }
      b.aim = turnToward(b.aim, Math.atan2(ty - b.y, tx - b.x) + b.err, dt, 9);
      const lined = Math.abs(angleGap(b.aim, Math.atan2(ty - b.y, tx - b.x))) < 0.35;
      // shooting in bursts: a second on, then a rest (longer on easier levels; the SMG always rests
      // at least half a second, to save gas)
      b.burstT = (b.burstT + dt) % (1 + Math.max(level.rest, gun === 1 ? 0.5 : 0));
      fire = b.seeT > level.reaction && lined && d < BOT_RANGE[gun].reach && !(b.fx.hib > 0) && b.burstT < 1 && (clear || !!barrel);
      useSkill(b, p, sk, foe, d);
    } else if (len > 0.1) b.aim = turnToward(b.aim, Math.atan2(gy, gx), dt, 6);

    const extra = { aim: Math.round(b.aim * 100) / 100, fire, gun, tx: Math.round(tx), ty: Math.round(ty) };
    if (b.fx.leap) { extra.lx = Math.round(b.fx.leap.x1); extra.ly = Math.round(b.fx.leap.y1); } // where it'll land
    if (b.fx.leap && b.fx.leap.pad) extra.air = 1; // (flying off a jump pad)
    if (!foe && sk && sk.kind !== 'leap') useSkill(b, p, sk, null, Infinity); // (Dog's fetch, Bear's nap...)
    send(extra);
  }

  function think(dt) {
    if (dt <= 0) return;
    for (const o of S.players.values()) { // how fast everyone is moving (for leading shots)
      const s = seen.get(o.id);
      if (!s) { seen.set(o.id, { x: o.x, y: o.y, vx: 0, vy: 0 }); continue; }
      const k = Math.min(1, dt * 6);
      s.vx += ((o.x - s.x) / dt - s.vx) * k; s.vy += ((o.y - s.y) / dt - s.vy) * k;
      if (Math.hypot(o.x - s.x, o.y - s.y) > 200) { s.vx = 0; s.vy = 0; } // respawned: not really that fast
      s.x = o.x; s.y = o.y;
    }
    for (const b of bots) thinkOne(b, dt);
  }

  function hear(events) {
    for (const e of events) {
      if (!e || e.k !== 'push') continue;
      const b = bots.find(q => q.id === e.v);
      if (b && Number.isFinite(e.dx) && Number.isFinite(e.dy)) moveBy(b, e.dx, e.dy, WW, WH);
    }
  }

  return { think, hear, setCount, bots, level };
}
