// Multiplayer match simulation, run by whichever player is hosting the arena.
//
// The host is the referee: it decides every hit, kill and point, so all players
// agree on the score. Each player moves themselves (so movement feels instant)
// and sends the host their position, aim and trigger. The host fires their guns,
// moves the farts, applies damage and sends everyone:
//   - "ev"   events as they happen (shots, hits, explosions, kills, food eaten)
//   - "snap" a snapshot ~15 times a second (players, food, gun drops, the clock)
//
// Scoring: the killing blow = MULTIPLAYER.killPoints; everyone else who damaged
// the victim since their last respawn = MULTIPLAYER.assistPoints each.
//
// Phases: 'lobby' (players gather and can change name or animal; nobody can be hurt) -> 'play'
// (the 5-minute match) -> 'end' (results) -> back to 'lobby'. In a private room the
// host presses Start; in quick play a countdown starts once enough players are in.
//
// This file has no drawing or networking in it. createHost(out, opts) takes one
// function, out(toId, message), where toId null means "send to everyone", and
// opts { quick: boolean } (quick play starts by itself).
function createHost(out, opts = {}) {
  const M = MULTIPLAYER;
  const WW = M.world.w, WH = M.world.h;
  const COLORS = ['#4fc3f7', '#ff8a65', '#ba68c8', '#81c784', '#ffd54f', '#f06292', '#4dd0e1', '#e0e0e0'];

  const S = {
    players: new Map(),
    bullets: [], clouds: [], foods: [], guns: [],
    match: 0, phase: 'lobby', time: M.matchSeconds, endT: 0, lobbyT: null,
    nextId: 1, foodT: 0, gunT: 0, snapT: 0,
    events: [],
  };

  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
  const r1 = v => Math.round(v * 10) / 10;
  const emit = e => S.events.push(e);

  function cleanName(name) {
    const s = String(name || '').replace(/[^\p{L}\p{N} _\-!?.']/gu, '').trim().slice(0, 16);
    return s || 'Farter';
  }

  function freeColor() {
    const used = new Set([...S.players.values()].map(p => p.color));
    return COLORS.find(c => !used.has(c)) || COLORS[S.players.size % COLORS.length];
  }

  // Pick the spot (out of a few random tries) furthest from everyone else.
  function spawnPoint() {
    let best = null, bestD = -1;
    for (let i = 0; i < 12; i++) {
      const x = 80 + Math.random() * (WW - 160), y = 80 + Math.random() * (WH - 160);
      let d = Infinity;
      for (const p of S.players.values()) if (p.alive) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
      if (d > bestD) { bestD = d; best = { x, y }; }
    }
    return best;
  }

  function respawn(p) {
    const s = spawnPoint();
    Object.assign(p, {
      x: s.x, y: s.y, tx: s.x, ty: s.y,
      alive: true, hp: PLAYER.maxHp, gas: PLAYER.maxGas,
      gun: 0, owned: GUNS.map((g, i) => i === 0), cd: 0.3,
      protect: M.spawnProtection, respawnT: 0, rollT: 0,
    });
    p.damagers.clear();
    p.spawnSeq++;
  }

  const animalOf = v => (Number.isInteger(v) && v >= 0 && v < ANIMALS.length ? v : 0);

  function addPlayer(id, name, animal) {
    if (S.players.has(id)) return S.players.get(id);
    const p = {
      id, name: cleanName(name), color: freeColor(), animal: animalOf(animal),
      aim: 0, fire: false, score: 0, kills: 0, deaths: 0,
      damagers: new Set(), spawnSeq: 0, renamedAt: -Infinity, lookAt: -Infinity,
      skillSeq: 0, skillCd: 0, rollT: 0, puffT: 0, // animal skill (see useSkill)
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
    p.animal = animalOf(animal);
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
    // sk counts the player's skill presses; a higher number means a new press
    const sk = num(d.sk, p.skillSeq);
    if (Number.isInteger(sk) && sk > p.skillSeq) { p.skillSeq = sk; useSkill(p); }
    // ignore positions from before a respawn (they'd drag the player back to where they died)
    if (p.alive && d.sq === p.spawnSeq) {
      p.x = clampN(num(d.x, p.x), PLAYER.radius, WW - PLAYER.radius);
      p.y = clampN(num(d.y, p.y), PLAYER.radius, WH - PLAYER.radius);
    }
  }

  // ---------- combat ----------

  function damage(v, amount, attackerId) {
    if (!v.alive || v.protect > 0 || S.phase !== 'play' || v.id === attackerId) return;
    v.hp -= amount;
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

  function addClouds(puffs, cfg, owner) {
    for (const pf of puffs) S.clouds.push({ x: pf.x, y: pf.y, r: pf.r, life: cfg.duration, dps: cfg.dps, owner });
    return puffs.map(pf => [r1(pf.x), r1(pf.y), r1(pf.r)]);
  }

  function fire(p) {
    const g = GUNS[p.gun];
    if (p.gas < g.cost) return;
    p.gas -= g.cost;
    p.cd = g.delay;
    const ang = p.aim;
    const mx = p.x + Math.cos(ang) * 26, my = p.y + Math.sin(ang) * 26;
    const list = [];
    for (let i = 0; i < g.pellets; i++) {
      const a = ang + (Math.random() - 0.5) * g.spread;
      const sp = g.speed * (g.pellets > 1 ? 0.85 + Math.random() * 0.3 : 1);
      let life = g.life || 1.2;
      if (g.rocket) life = Math.min(life, Math.max(0.05, Math.hypot(p.tx - mx, p.ty - my) / sp));
      const b = { id: S.nextId++, owner: p.id, gun: p.gun, x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life };
      S.bullets.push(b);
      list.push([b.id, r1(b.x), r1(b.y), r1(b.vx), r1(b.vy), r1(life)]);
    }
    emit({ k: 'shot', p: p.id, g: p.gun, b: list });
    if (g.cloud && !g.rocket) {
      const puffs = addClouds(fanPuffs(mx, my, ang, g.spread * 1.4, g.cloud), g.cloud, p.id);
      emit({ k: 'fan', puffs, dur: g.cloud.duration, dps: g.cloud.dps });
    }
  }

  function explode(b) {
    const g = GUNS[b.gun];
    for (const v of S.players.values()) {
      if (!v.alive || v.id === b.owner) continue;
      const d = Math.hypot(v.x - b.x, v.y - b.y);
      if (d < g.rocket.blastRadius + PLAYER.radius) {
        damage(v, g.rocket.blastDmg * (1 - 0.5 * Math.min(1, d / g.rocket.blastRadius)), b.owner);
      }
    }
    const puffs = g.cloud ? addClouds(blobPuffs(b.x, b.y, g.cloud), g.cloud, b.owner) : [];
    emit({ k: 'boom', b: b.id, x: r1(b.x), y: r1(b.y), r: g.rocket.blastRadius, puffs,
           dur: g.cloud ? g.cloud.duration : 0, dps: g.cloud ? g.cloud.dps : 0 });
  }

  function updateBullets(dt) {
    for (const b of S.bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      const isRocket = !!GUNS[b.gun].rocket;
      for (const v of S.players.values()) {
        if (b.life <= 0) break;
        if (!v.alive || v.id === b.owner) continue;
        if (Math.hypot(v.x - b.x, v.y - b.y) < PLAYER.radius + 4) {
          if (isRocket) { explode(b); b.done = true; b.life = 0; break; }
          damage(v, GUNS[b.gun].dmg, b.owner);
          emit({ k: 'hit', b: b.id, v: v.id, x: r1(b.x), y: r1(b.y) });
          b.life = 0;
        }
      }
      const outside = b.x < -50 || b.x > WW + 50 || b.y < -50 || b.y > WH + 50;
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
      if (!v.alive) continue;
      let best = null;
      for (const c of S.clouds) {
        if (c.owner === v.id) continue;
        if (Math.hypot(v.x - c.x, v.y - c.y) < c.r + PLAYER.radius * 0.5 && (!best || c.dps > best.dps)) best = c;
      }
      if (best) damage(v, best.dps * dt, best.owner);
    }
  }

  // ---------- animal skills (settings in ANIMALS in config.js) ----------

  function useSkill(p) {
    const sk = (ANIMALS[p.animal] || {}).skill;
    // the cooldown is enforced here, not by players (with half a second of slack for network delay)
    if (!sk || !p.alive || p.skillCd > 0.5) return;
    p.skillCd = sk.cooldown;
    if (sk.kind === 'roll') {
      p.rollT = sk.dur; p.puffT = 0; // the player moves themselves; the trail is dropped in updateSkills
      emit({ k: 'skill', p: p.id, s: 'roll', x: r1(p.x), y: r1(p.y), puffs: [], dur: 0, dps: 0 });
    } else if (sk.kind === 'stink') {
      const puffs = addClouds(blobPuffs(p.x, p.y, sk), sk, p.id);
      emit({ k: 'skill', p: p.id, s: 'stink', x: r1(p.x), y: r1(p.y), puffs, dur: sk.duration, dps: sk.dps });
    }
  }

  // Cooldowns, and the Pig's fart trail while it rolls.
  function updateSkills(dt) {
    for (const p of S.players.values()) {
      p.skillCd -= dt;
      if (p.rollT <= 0) continue;
      p.rollT -= dt;
      p.puffT -= dt;
      const sk = ANIMALS[p.animal].skill;
      if (!p.alive || !sk || sk.kind !== 'roll') { p.rollT = 0; continue; }
      if (p.puffT <= 0) {
        p.puffT = sk.every;
        const puffs = addClouds([{ x: p.x, y: p.y, r: sk.radius }], sk, p.id);
        emit({ k: 'fan', puffs, dur: sk.duration, dps: sk.dps });
      }
    }
  }

  // ---------- pickups ----------

  function randomSpot() {
    return { x: 60 + Math.random() * (WW - 120), y: 60 + Math.random() * (WH - 120) };
  }

  function pickFoodIndex() {
    const total = FOODS.reduce((s, f) => s + f.weight, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < FOODS.length; i++) { roll -= FOODS[i].weight; if (roll < 0) return i; }
    return FOODS.length - 1;
  }

  function updatePickups(dt) {
    S.foodT -= dt;
    if (S.foodT <= 0) {
      S.foodT = M.foodEvery;
      if (S.foods.length < M.maxFood) S.foods.push({ ...randomSpot(), type: pickFoodIndex() });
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
    for (const p of S.players.values()) { p.score = 0; p.kills = 0; p.deaths = 0; respawn(p); }
    emit({ k: 'start', m: S.match });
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
        rl: p.rollT > 0 ? 1 : 0, sc: r1(Math.max(0, p.skillCd)), // rolling? skill cooldown
      })),
      fd: S.foods.map(f => [r1(f.x), r1(f.y), f.type]),
      gn: S.guns.map(g => [r1(g.x), r1(g.y), g.g]),
    };
  }

  function tick(dt) {
    if (S.phase === 'play') {
      S.time -= dt;
      if (S.time <= 0) { S.phase = 'end'; S.endT = M.endScreenSeconds; emit({ k: 'end', m: S.match }); }
    } else if (S.phase === 'end') {
      S.endT -= dt;
      if (S.endT <= 0) { S.phase = 'lobby'; S.lobbyT = null; }
    } else if (opts.quick) { // lobby, quick play: count down once enough players are in
      if (S.players.size < M.minPlayersToStart) S.lobbyT = null;
      else {
        if (S.lobbyT === null) S.lobbyT = M.quickStartSeconds;
        S.lobbyT -= dt;
        if (S.lobbyT <= 0) { S.lobbyT = null; startMatch(); }
      }
    }

    for (const p of S.players.values()) {
      p.cd -= dt;
      p.protect -= dt;
      if (!p.alive) {
        p.respawnT -= dt;
        if (p.respawnT <= 0) respawn(p);
      } else if (p.fire && p.cd <= 0) {
        fire(p);
      }
    }
    updateSkills(dt);
    updateBullets(dt);
    updateClouds(dt);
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
