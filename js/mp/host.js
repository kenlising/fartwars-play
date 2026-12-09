// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Multiplayer match simulation, run by whichever player is hosting the arena.
//
// The host is the referee: it decides every hit, kill and point, so all players
// agree on the score. Each player moves themselves (so movement feels instant)
// and sends the host their position, aim and trigger. The host fires their guns,
// moves the farts, applies damage and sends everyone:
//   - "ev"   events as they happen (shots, hits, explosions, kills, food eaten)
//   - "snap" a snapshot ~15 times a second (players, food, gun drops, the clock, the storm)
//
// Scoring: the killing blow = MULTIPLAYER.killPoints; everyone else who damaged
// the victim since their last respawn = MULTIPLAYER.assistPoints each.
//
// Phases: 'lobby' (players gather and can change name or animal; nobody can be hurt) -> 'play'
// (the match, MULTIPLAYER.matchSeconds long) -> 'end' (results) -> back to 'lobby'. In a private room the
// host presses Start; in quick play a countdown starts once enough players are in.
//
// This file has no drawing or networking in it. createHost(out, opts) takes one
// function, out(toId, message), where toId null means "send to everyone", and
// opts { quick: boolean (quick play starts by itself), lobbySeconds: its countdown (3D Brawl: shorter) }.
// The gas clouds part of an event: puffs (as addClouds returns them) and how they hurt.
const cloudEvent = (puffs, cfg) => ({ puffs, dur: cfg.duration, dps: cfg.dps });

function createHost(out, opts = {}) {
  const M = MULTIPLAYER;
  const WW = M.world.w, WH = M.world.h;
  const COLORS = ['#4fc3f7', '#ff8a65', '#ba68c8', '#81c784', '#ffd54f', '#f06292', '#4dd0e1', '#e0e0e0'];

  const S = {
    players: new Map(),
    bullets: [], clouds: [], foods: [], guns: [],
    match: 0, phase: 'lobby', time: M.matchSeconds, endT: 0, lobbyT: null,
    nextId: 1, foodT: 0, gunT: 0, snapT: 0,
    storm: null, // the Fart Storm while a match is on (storm.js)
    map: 0, obstacles: [], // the map and its obstacles (world/maps.js), with each barrel's health
    events: [],
  };

  const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
  const emit = e => S.events.push(e);
  // animal skills (js/mp/host-skills.js); damage and addClouds are defined below
  const skills = createHostSkills({ S, emit, WW, WH, damage: (...a) => damage(...a), addClouds: (...a) => addClouds(...a) });
  const cleanName = name => cleanPlayerName(name) || 'Farter'; // the same cleaning as mp/names.js

  function freeColor() {
    const used = new Set([...S.players.values()].map(p => p.color));
    return COLORS.find(c => !used.has(c)) || COLORS[S.players.size % COLORS.length];
  }

  // Pick the spot (out of a few random tries, inside the storm's circle) furthest from everyone else.
  function spawnPoint() {
    let best = null, bestD = -1;
    for (let i = 0; i < 12; i++) {
      const { x, y } = safeSpot(S.storm, WW, WH, 80, S.obstacles);
      let d = Infinity;
      for (const p of S.players.values()) if (p.alive) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
      if (d > bestD) { bestD = d; best = { x, y }; }
    }
    return best;
  }

  function respawn(p) {
    const s = spawnPoint();
    Object.assign(p, newLoadout(), {
      x: s.x, y: s.y, tx: s.x, ty: s.y, alive: true, cd: 0.3,
      protect: M.spawnProtection, respawnT: 0, fx: newFx(),
    });
    p.damagers.clear();
    p.spawnSeq++;
  }

  function addPlayer(id, name, animal) {
    if (S.players.has(id)) return S.players.get(id);
    const p = {
      id, name: cleanName(name), color: freeColor(), animal: cleanAnimal(animal),
      aim: 0, fire: false, score: 0, kills: 0, deaths: 0,
      damagers: new Set(), spawnSeq: 0, renamedAt: -Infinity, lookAt: -Infinity,
      skillSeq: 0, skillCd: 0, fx: newFx(), // animal skill (see host-skills.js)
    };
    S.players.set(id, p);
    respawn(p);
    return p;
  }

  function removePlayer(id) {
    S.players.delete(id);
    for (const p of S.players.values()) p.damagers.delete(id);
  }

  // Name changes: only in the lobby, at most once a second per player.
  function rename(id, name) {
    const p = S.players.get(id);
    const now = Date.now();
    if (!p || S.phase !== 'lobby' || now - p.renamedAt < 1000) return false;
    p.renamedAt = now;
    p.name = cleanName(name);
    return true;
  }

  // Animal changes: only in the lobby, at most 4 a second per player.
  function setAnimal(id, animal) {
    const p = S.players.get(id);
    const now = Date.now();
    if (!p || S.phase !== 'lobby' || now - p.lookAt < 250) return false;
    p.lookAt = now;
    p.animal = cleanAnimal(animal);
    p.fx = newFx(); // a skill still going belongs to the old animal (a napping Bear mustn't become a napping Frog)
    return true;
  }

  // The host's Start button (private rooms), or the countdown (quick play).
  function startMatch() {
    if (S.phase !== 'lobby' || S.players.size < M.minPlayersToStart) return false;
    newMatch();
    return true;
  }

  // A player's latest controls. Their position is trusted (it's a casual game).
  function input(id, d) {
    const p = S.players.get(id);
    if (!p || !d) return;
    p.aim = num(d.aim, p.aim);
    p.fire = !!d.fire;
    p.tx = num(d.tx, p.x); p.ty = num(d.ty, p.y);
    const g = num(d.gun, p.gun) | 0;
    if (p.owned[g]) p.gun = g;
    // ignore positions from before a respawn (they'd drag the player back to where they died)
    if (p.alive && d.sq === p.spawnSeq) {
      p.x = inArenaX(num(d.x, p.x), WW);
      p.y = inArenaY(num(d.y, p.y), WH);
    }
    // sk counts the player's skill presses; a higher number means a new press.
    // lx/ly: where a leaping Frog says it will land (host-skills.js checks it's in range)
    p.leapTo = typeof d.lx === 'number' && typeof d.ly === 'number' && isFinite(d.lx) && isFinite(d.ly) ? { x: d.lx, y: d.ly } : null;
    const sk = num(d.sk, p.skillSeq);
    if (Number.isInteger(sk) && sk > p.skillSeq) { p.skillSeq = sk; skills.useSkill(p); }
  }

  // ---------- combat ----------

  function damage(v, amount, attackerId) {
    if (!v.alive || v.protect > 0 || S.phase !== 'play' || v.id === attackerId) return;
    amount = skills.adjustDamage(v, amount); // Frog in the air, Bear napping, Cat's Nine Lives
    if (amount <= 0) return;
    v.hp -= amount;
    v.calm = 0; // (no healing for a while: see regen)
    if (S.players.has(attackerId)) v.damagers.add(attackerId);
    if (v.hp <= 0) kill(v, attackerId);
  }

  function kill(v, killerId) {
    v.alive = false; v.hp = 0; v.fire = false;
    v.respawnT = M.respawnSeconds;
    v.deaths++;
    const killer = S.players.get(killerId);
    if (killer) { killer.score += M.killPoints; killer.kills++; }
    const assists = [...v.damagers].filter(id => id !== killerId && S.players.has(id));
    for (const id of assists) S.players.get(id).score += M.assistPoints;
    v.damagers.clear();
    emit({ k: 'kill', killer: killerId, victim: v.id, assists, x: r1(v.x), y: r1(v.y) });
  }

  // Gas puffs that hurt everyone but their owner. Returns them ready to send.
  function addClouds(puffs, cfg, owner) {
    for (const pf of puffs) S.clouds.push({ x: pf.x, y: pf.y, r: pf.r, life: cfg.duration, dps: cfg.dps, owner });
    return puffs.map(pf => [r1(pf.x), r1(pf.y), r1(pf.r)]);
  }

  function fire(p) {
    const g = GUNS[p.gun];
    const cost = skills.shotCost(p, g);
    if (!skills.canFire(p) || p.gas < cost) return;
    p.gas -= cost;
    p.cd = g.delay;
    const m = muzzle(p.x, p.y, p.aim);
    const list = makeShots(g, m, p.aim, p.tx, p.ty).map(s => {
      const b = { ...s, id: S.nextId++, owner: p.id, gun: p.gun };
      S.bullets.push(b);
      return [b.id, r1(b.x), r1(b.y), r1(b.vx), r1(b.vy), r1(b.life)];
    });
    emit({ k: 'shot', p: p.id, g: p.gun, b: list });
    if (g.cloud && !g.rocket) {
      emit({ k: 'fan', ...cloudEvent(addClouds(fanPuffs(m.x, m.y, p.aim, g.spread * 1.4, g.cloud), g.cloud, p.id), g.cloud) });
    }
  }

  function explode(b) {
    const g = GUNS[b.gun];
    blast(b.x, b.y, g.rocket, g.cloud, b.owner, b.id);
  }

  // A blast at (x, y) (a Fartzooka rocket, or a gas barrel): hurts everyone near but `owner`,
  // sets off barrels in reach, and leaves a fart cloud. bulletId: the rocket's, or -1.
  function blast(x, y, rocket, cloud, owner, bulletId) {
    for (const v of S.players.values()) {
      if (!v.alive || v.id === owner) continue;
      const d = Math.hypot(v.x - x, v.y - y);
      if (d < rocket.blastRadius + PLAYER.radius) damage(v, blastDamage(rocket, d), owner);
    }
    const c = cloud || { duration: 0, dps: 0 };
    emit({ k: 'boom', b: bulletId, x: r1(x), y: r1(y), r: rocket.blastRadius,
           ...cloudEvent(cloud ? addClouds(blobPuffs(x, y, c), c, owner) : [], c) });
    for (const o of S.obstacles) if (o.hp && !o.down && Math.hypot(o.x - x, o.y - y) < rocket.blastRadius + o.r) hurtBarrel(o, 999, owner);
  }

  // Gas barrels (world/maps.js): blow up when their health runs out; the shooter gets the credit.
  function hurtBarrel(o, dmg, owner) {
    if (!o.hp || o.down) return; // (only barrels can be hurt)
    o.hp -= dmg;
    if (o.hp > 0) return;
    o.down = true;
    o.back = BARREL.respawn;
    blast(o.x, o.y, BARREL, BARREL.cloud, owner, -1);
  }

  // ...and come back a while later, once nobody is standing where they go.
  function updateBarrels(dt) {
    for (const o of S.obstacles) {
      if (!o.down || (o.back -= dt) > 0) continue;
      if ([...S.players.values()].every(p => !p.alive || Math.hypot(p.x - o.x, p.y - o.y) > o.r + PLAYER.radius + 6)) {
        o.down = false; o.hp = BARREL.hp;
      }
    }
  }

  function setMap(i) { S.map = i; S.obstacles = mapObstacles(i, WW, WH); }
  setMap(pickMapIndex()); // (the hosting player's choice, world/maps.js)

  function updateBullets(dt) {
    for (const b of S.bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      const isRocket = !!GUNS[b.gun].rocket;
      for (const v of S.players.values()) {
        if (b.life <= 0) break;
        if (!v.alive || v.id === b.owner) continue;
        if (Math.hypot(v.x - b.x, v.y - b.y) < PLAYER.radius + PLAYER.hitPad) {
          if (isRocket) { explode(b); b.done = true; b.life = 0; break; }
          damage(v, GUNS[b.gun].dmg, b.owner);
          emit({ k: 'hit', b: b.id, v: v.id, x: r1(b.x), y: r1(b.y) });
          b.life = 0;
        }
      }
      // cover stops shots: rockets burst against it, other shots hurt barrels
      const wall = b.life > 0 && !b.done && obstacleAt(b.x, b.y, S.obstacles);
      if (wall) {
        if (isRocket) { explode(b); b.done = true; } else hurtBarrel(wall, GUNS[b.gun].dmg, b.owner);
        b.life = 0;
      }
      const outside = outsideArena(b.x, b.y, WW, WH);
      if (isRocket && !b.done && (b.life <= 0 || outside)) { explode(b); b.done = true; }
      if (outside) b.life = 0;
    }
    S.bullets = S.bullets.filter(b => b.life > 0);
  }

  // Gas: each player takes damage from the strongest enemy cloud they're standing in.
  function updateClouds(dt) {
    for (const c of S.clouds) c.life -= dt;
    S.clouds = S.clouds.filter(c => c.life > 0);
    for (const v of S.players.values()) {
      const c = v.alive && strongestCloud(v.x, v.y, PLAYER.radius, S.clouds, c => c.owner === v.id);
      if (c) damage(v, c.dps * dt, c.owner);
    }
  }

  // The Fart Storm: everyone outside the safe circle loses health (no one gets the kill).
  function stormDamage(dt) {
    if (!S.storm) return;
    const dps = closeStorm(S.storm, S.time);
    if (dps > 0 && !S.storm.on) { S.storm.on = true; emit({ k: 'storm' }); }
    for (const v of S.players.values()) if (v.alive && outsideStorm(S.storm, v.x, v.y)) damage(v, dps * dt, null);
  }

  // ---------- pickups ----------

  const randomSpot = () => safeSpot(S.storm, WW, WH, 60, S.obstacles); // food and guns drop inside the storm's circle (not in cover)

  function updatePickups(dt) {
    S.foodT -= dt;
    if (S.foodT <= 0) {
      S.foodT = M.foodEvery;
      if (S.foods.length < M.maxFood) S.foods.push({ ...randomSpot(), type: pickWeighted(FOODS) });
    }
    S.gunT -= dt;
    if (S.gunT <= 0) {
      S.gunT = M.gunEvery;
      if (S.guns.length < M.maxGunDrops) S.guns.push({ ...randomSpot(), g: 1 + (Math.random() * (GUNS.length - 1) | 0) });
    }
    for (const p of S.players.values()) {
      if (!p.alive) continue;
      for (const f of S.foods) {
        if (!f.gone && p.gas < PLAYER.maxGas && Math.hypot(f.x - p.x, f.y - p.y) < PLAYER.radius + 16) {
          f.gone = true;
          p.gas = Math.min(PLAYER.maxGas, p.gas + FOODS[f.type].gas);
          emit({ k: 'eat', p: p.id, f: f.type, x: r1(f.x), y: r1(f.y) });
        }
      }
      for (const g of S.guns) {
        if (!g.gone && !p.owned[g.g] && Math.hypot(g.x - p.x, g.y - p.y) < PLAYER.radius + 14) {
          g.gone = true;
          p.owned[g.g] = true;
          p.gun = g.g;
          emit({ k: 'gun', p: p.id, g: g.g });
        }
      }
    }
    S.foods = S.foods.filter(f => !f.gone);
    S.guns = S.guns.filter(g => !g.gone);
  }

  // ---------- match flow ----------

  function newMatch() {
    S.match++;
    S.phase = 'play';
    S.time = M.matchSeconds;
    S.bullets = []; S.clouds = []; S.foods = []; S.guns = [];
    S.storm = newStorm(WW, WH);
    setMap(S.match > 1 ? pickMapIndex(S.map) : S.map); // a new map each match if Random (the first keeps the lobby's); barrels all back
    for (const p of S.players.values()) { p.score = 0; p.kills = 0; p.deaths = 0; respawn(p); }
    emit({ k: 'start', m: S.match, map: S.map });
  }

  function snapshot() {
    return {
      t: 'snap', m: S.match, ph: S.phase,
      tl: r1(Math.max(0, S.time)), et: r1(Math.max(0, S.endT)),
      lt: S.lobbyT === null ? -1 : r1(Math.max(0, S.lobbyT)),
      // successor: who takes over if the host leaves (the longest-connected other player)
      nx: [...S.players.keys()].find(id => id !== 'host') || '',
      pl: [...S.players.values()].map(p => ({
        id: p.id, n: p.name, c: p.color, an: p.animal,
        x: r1(p.x), y: r1(p.y), a: Math.round(p.aim * 100) / 100,
        hp: Math.max(0, Math.round(p.hp)), gas: Math.round(p.gas), g: p.gun,
        o: p.owned.map(Number), al: p.alive ? 1 : 0, rt: r1(p.respawnT), pr: p.protect > 0 ? 1 : 0,
        s: p.score, k: p.kills, d: p.deaths, sq: p.spawnSeq,
        fx: skills.bits(p), sc: r1(Math.max(0, p.skillCd)), // skills going (see FX_BITS), skill cooldown
      })),
      fd: S.foods.map(f => [r1(f.x), r1(f.y), f.type]),
      gn: S.guns.map(g => [r1(g.x), r1(g.y), g.g]),
      st: S.storm ? [r1(S.storm.x), r1(S.storm.y), r1(S.storm.r)] : null,
      mp: S.map, od: S.obstacles.flatMap((o, i) => (o.down ? [i] : [])), // the map, and which barrels are blown up
    };
  }

  function tick(dt) {
    if (S.phase === 'play') {
      S.time -= dt;
      if (S.time <= 0) { S.phase = 'end'; S.storm = null; S.endT = M.endScreenSeconds; emit({ k: 'end', m: S.match }); }
    } else if (S.phase === 'end') {
      S.endT -= dt;
      if (S.endT <= 0) { S.phase = 'lobby'; S.lobbyT = null; }
    } else if (opts.quick) { // lobby, quick play: count down once enough players are in
      if (S.players.size < M.minPlayersToStart) S.lobbyT = null;
      else {
        if (S.lobbyT === null) S.lobbyT = opts.lobbySeconds || M.quickStartSeconds;
        S.lobbyT -= dt;
        if (S.lobbyT <= 0) { S.lobbyT = null; startMatch(); }
      }
    }

    for (const p of S.players.values()) {
      p.cd -= dt;
      p.protect -= dt;
      // out of the fight for a few seconds: health slowly comes back
      p.calm = (p.calm || 0) + dt;
      if (p.alive && p.calm > PLAYER.regenDelay) p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.regenRate * dt);
      if (!p.alive) {
        p.respawnT -= dt;
        if (p.respawnT <= 0) respawn(p);
      } else if (p.fire && p.cd <= 0) {
        fire(p);
      }
    }
    skills.update(dt);
    updateBarrels(dt);
    updateBullets(dt);
    updateClouds(dt);
    stormDamage(dt);
    updatePickups(dt);

    if (S.events.length) { out(null, { t: 'ev', e: S.events }); S.events = []; }
    S.snapT -= dt;
    if (S.snapT <= 0) { S.snapT = 1 / 15; out(null, snapshot()); }
  }

  return {
    addPlayer, removePlayer, input, tick, rename, setAnimal, startMatch,
    count: () => S.players.size,
    has: id => S.players.has(id),
    state: S, // for tests
  };
}
