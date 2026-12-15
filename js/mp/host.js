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
// opts { quick: boolean (quick play starts by itself), lobbySeconds: its countdown (3D Brawl: shorter),
//        rules: { mode, teams } (MODES, TEAM_SIZES in config.js; the host can change them in the lobby),
//        fill(n): called as a match starts, with how many bots are needed to fill the teams }.
// The gas clouds part of an event: puffs (as addClouds returns them) and how they hurt.
const cloudEvent = (puffs, cfg) => ({ puffs, dur: cfg.duration, dps: cfg.dps });

function createHost(out, opts = {}) {
  const M = MULTIPLAYER;
  const WW = M.world.w, WH = M.world.h;
  const COLORS = ['#4fc3f7', '#ff8a65', '#ba68c8', '#81c784', '#ffd54f', '#f06292', '#4dd0e1', '#e0e0e0'];

  const S = {
    players: new Map(),
    bullets: [], clouds: [], foods: [], guns: [],
    clock: 0, // the host's own clock (seconds): the speed check, and lag compensation
    match: 0, phase: 'lobby', time: M.matchSeconds, endT: 0, lobbyT: null,
    nextId: 1, foodT: 0, gunT: 0, snapT: 0,
    storm: null, // the Fart Storm while a match is on (storm.js)
    map: 0, obstacles: [], cores: [], // the map and its obstacles (world/maps.js), with each barrel's and crate's health
    rules: { mode: MODES[(opts.rules || {}).mode] ? opts.rules.mode : 'royale', teams: TEAM_SIZES.includes((opts.rules || {}).teams) ? opts.rules.teams : 0 },
    powers: [], powerT: POWERUP_DROPS.every, // power-ups lying on the map
    events: [],
  };

  const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
  const emit = e => S.events.push(e);
  // animal skills (js/mp/host-skills.js); damage and addClouds are defined below
  const skills = createHostSkills({ S, emit, WW, WH, damage: (...a) => damage(...a), addClouds: (...a) => addClouds(...a) });
  const cleanName = name => cleanPlayerName(name) || 'Farter'; // the same cleaning as mp/names.js
  const objective = createObjective(S, emit, WW, WH); // King of the Hill's zone, or the bean (modes.js)
  const foes = (a, b) => !S.rules.teams || a.team !== b.team; // (no friendly fire in teams)

  function freeColor() {
    const used = new Set([...S.players.values()].map(p => p.color));
    return COLORS.find(c => !used.has(c)) || COLORS[S.players.size % COLORS.length];
  }

  // Pick the spot (out of a few random tries, inside the storm's circle) furthest from everyone else
  // (in teams: on your team's side of the map, furthest from the other team).
  function spawnPoint(me) {
    let best = null, bestD = -1;
    const teamSide = S.rules.teams && me && me.team >= 0;
    for (let i = 0; i < 12; i++) {
      let { x, y } = safeSpot(S.storm, WW, WH, 80, S.obstacles);
      if (teamSide && (x < WW / 2) !== (me.team === 0)) x = WW - x; // (mirrored onto your side)
      if (obstacleAt(x, y, S.obstacles, PLAYER.radius + 14)) continue;
      let d = Infinity;
      for (const p of S.players.values()) if (p.alive && p !== me && (!teamSide || foes(p, me))) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
      if (d > bestD) { bestD = d; best = { x, y }; }
    }
    return best || safeSpot(S.storm, WW, WH, 80, S.obstacles);
  }

  function respawn(p) {
    const s = spawnPoint(p);
    Object.assign(p, newLoadout(), {
      x: s.x, y: s.y, tx: s.x, ty: s.y, alive: true, cd: 0.3,
      protect: M.spawnProtection, respawnT: 0, fx: newFx(), budget: 50, padT: 0, fastT: 0, flyT: 0, air: false, // (budget: the speed check's, see input)
      pw: { speed: 0, damage: 0, shield: 0, shieldT: 0 }, // power-ups (none after a respawn)
    });
    p.damagers.clear();
    p.spawnSeq++;
  }

  // bot: a computer player (brawl/bots.js). Bots' ids start with '~', which the matchmaking
  // service never gives a real player, so nobody can pose as one.
  // rk: the fingerprint of the player's rejoin secret (see restore), shared in snapshots
  function addPlayer(id, name, animal, bot = false, rk = '') {
    if (S.players.has(id)) return S.players.get(id);
    const color = freeColor();
    const p = {
      id, name: cleanName(name), color, ownColor: color, animal: cleanAnimal(animal), bot: !!bot, team: -1,
      rk: typeof rk === 'string' && /^[0-9a-f]{16}$/.test(rk) ? rk : '',
      aim: 0, fire: false, score: 0, kills: 0, deaths: 0, assists: 0, objPts: 0, // (objPts: points from the zone or the bean)
      damagers: new Set(), spawnSeq: 0, renamedAt: -Infinity, lookAt: -Infinity,
      skillSeq: 0, skillCd: 0, fx: newFx(), // animal skill (see host-skills.js)
    };
    // joining a team match that's already on: the smaller team (so nobody is teamless)
    if (S.phase === 'play' && S.rules.teams) {
      const count = teamCount();
      p.team = count[0] <= count[1] ? 0 : 1; p.color = TEAMS[p.team].color;
    }
    S.players.set(id, p);
    respawn(p);
    evenTeams();
    return p;
  }

  function removePlayer(id) {
    S.players.delete(id);
    for (const p of S.players.values()) p.damagers.delete(id);
    evenTeams();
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

  // The host's game settings (a private room's lobby buttons, or 3D Brawl): only between matches.
  function setRules(r) {
    if (S.phase === 'play' || !r) return false;
    if (MODES[r.mode]) S.rules.mode = r.mode;
    if (TEAM_SIZES.includes(r.teams)) S.rules.teams = r.teams;
    return true;
  }

  // The host's Start button (private rooms), or the countdown (quick play).
  function startMatch() {
    // (teams with bots filling the gaps can start with just the host)
    if (S.phase !== 'lobby' || (S.players.size < M.minPlayersToStart && !(S.rules.teams && opts.fill))) return false;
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
    // sk counts the player's skill presses; a higher number means a new press (handled before the
    // move below, so the first step of a dash counts as dash speed).
    // lx/ly: where a leaping Frog says it will land (host-skills.js checks it's in range)
    p.leapTo = typeof d.lx === 'number' && typeof d.ly === 'number' && isFinite(d.lx) && isFinite(d.ly) ? { x: d.lx, y: d.ly } : null;
    const sk = num(d.sk, p.skillSeq);
    if (Number.isInteger(sk) && sk > p.skillSeq) { p.skillSeq = sk; skills.useSkill(p); }
    // flying off a jump pad (world/maps.js): believed only if they were on a pad as it began,
    // and never while carrying the bean (no shortcuts with it)
    if (d.air && !p.air && !objective.carrying(p) && S.pads.some(pd => Math.hypot(p.x - pd.x, p.y - pd.y) < PADS.radius + 50)) p.padT = PADS.flight + 0.3;
    p.air = !!d.air && p.padT > 0; // (others see them in the air)
    // ignore positions from before a respawn (they'd drag the player back to where they died)
    if (p.alive && d.sq === p.spawnSeq) {
      let nx = inArenaX(num(d.x, p.x), WW), ny = inArenaY(num(d.y, p.y), WH);
      // speed check: each player has a movement allowance that fills up as fast as they can really
      // move right now (walking, Speed Boots, carrying the bean, dashing, flying: see moveRate), so
      // messages arriving in a bunch after a lag spike are fine, but a modified game can't speed up
      // or teleport. Secret tunnels are the exception.
      const dx = nx - p.x, dy = ny - p.y, dd = Math.hypot(dx, dy);
      const viaTunnel = !objective.carrying(p) && S.tunnels.some(t => [[t.a, t.b], [t.b, t.a]].some(([a, b]) =>
        Math.hypot(p.x - a.x, p.y - a.y) < TUNNELS.radius + 80 && Math.hypot(nx - b.ex, ny - b.ey) < 60));
      if (dd > p.budget && !viaTunnel) {
        // too far: cut short. Well over (not just a hiccup), and their game is put back where we
        // have them (a new spawnSeq: it jumps to our spot and its older messages are ignored).
        if (dd - p.budget > M.moveCorrect) p.spawnSeq++;
        nx = p.x + dx / dd * p.budget; ny = p.y + dy / dd * p.budget;
        p.budget = 0;
      } else if (!viaTunnel) p.budget -= dd;
      // walls: on foot, nobody goes through a solid obstacle or stands inside one (shots stop at
      // walls, so someone inside one couldn't be hit). Leaps and pad flights sail over them.
      // The check is against each obstacle's core (a little smaller), so sliding round a corner
      // between two messages is fine; going through, and their game is put back where we have them.
      if (!viaTunnel && !(p.fx.leap || p.padT > 0 || p.flyT > 0)) {
        if (!obstacleAt(p.x, p.y, S.cores) && !lineClear(p.x, p.y, nx, ny, S.cores)) { nx = p.x; ny = p.y; p.spawnSeq++; }
        const b = { x: nx, y: ny };
        pushOut(b, PLAYER.radius, S.obstacles);
        if (Math.hypot(b.x - nx, b.y - ny) > 6) p.spawnSeq++;
        nx = inArenaX(b.x, WW); ny = inArenaY(b.y, WH);
      }
      p.x = nx; p.y = ny;
    }
    p.lastIn = S.clock;
    if (p.away) { p.away = false; evenTeams(); } // (they're back: their stand-in bot makes way)
    // lag compensation: vt is the host time of the picture the player is looking at (their copy of
    // our clock, minus the smoothing). Their shots are checked against where everyone was then,
    // so what they see is what they hit; capped at M.maxRewind so a slow (or lying) game can't
    // hit people long gone behind cover.
    if (typeof d.vt === 'number' && isFinite(d.vt)) p.lag = Math.max(0, Math.min(M.maxRewind, (S.clock || 0) - d.vt));
  }

  // How fast player p can really move right now (units a second), for the speed check: walking
  // (quicker in Speed Boots, slower with the bean, a little slack for the network), or flat out
  // while dashing, leaping or flying off a pad (and a moment after, as late messages come in).
  function moveRate(p) {
    const fx = p.fx || {};
    if (fx.dash || fx.leap || p.padT > 0) p.fastT = 0.4;
    if (fx.leap || p.padT > 0) p.flyT = 0.4; // (over walls: late messages from the flight still count)
    if (p.fastT > 0) return M.maxMoveSpeed;
    if (fx.hib > 0) return 20; // (a napping Bear stays put)
    return PLAYER.speed * (p.pw.speed > 0 ? POWERUPS[0].mult : 1) * (objective.carrying(p) ? MODES.bean.carrySpeed : 1) * M.moveSlack;
  }

  // ---------- combat ----------

  function damage(v, amount, attackerId) {
    if (!v.alive || v.protect > 0 || v.away || S.phase !== 'play' || v.id === attackerId) return;
    const attacker = S.players.get(attackerId);
    if (attacker && !foes(attacker, v)) return; // (teammates can't hurt each other)
    if (attacker && attacker.pw && attacker.pw.damage > 0) amount *= POWERUPS[1].mult; // Double Damage
    amount = skills.adjustDamage(v, amount); // Frog in the air, Bear napping, Cat's Nine Lives
    // no single hit knocks out a healthy player, whatever the power-up: they're left on 1
    if (attacker && v.hp >= PLAYER.maxHp && amount >= v.hp) amount = v.hp - 1;
    if (amount > 0 && v.pw && v.pw.shield > 0) { // the Shield Bubble soaks it up first
      const soak = Math.min(v.pw.shield, amount);
      v.pw.shield -= soak; amount -= soak;
    }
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
    for (const id of assists) { const a = S.players.get(id); a.score += M.assistPoints; a.assists++; }
    v.damagers.clear();
    objective.onKill(v); // (drops the bean)
    // for the kill cam: where the killer was, with which gun, and how much health they had left
    const cam = killer ? { kx: r1(killer.x), ky: r1(killer.y), kg: killer.gun, kh: Math.max(0, Math.round(killer.hp)) } : {};
    emit({ k: 'kill', killer: killerId, victim: v.id, assists, x: r1(v.x), y: r1(v.y), ...cam });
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
    p.protect = 0; // (shooting ends your spawn protection: no free hits while you can't be hurt)
    p.gas -= cost;
    p.cd = g.delay;
    const m = muzzle(p.x, p.y, p.aim);
    const list = makeShots(g, m, p.aim, p.tx, p.ty).map(s => {
      const b = { ...s, id: S.nextId++, owner: p.id, gun: p.gun, bounce: g.bounce || 0, up: !!p.up, // (up: fired from on top of something)
                  lag: p.lag || 0, // (how far back the shooter's picture is: see input)
                  pierce: g.pierce || 0, hitIds: new Set() }; // (the sniper's shot goes through one animal)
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
    // barrels and crates caught in it: barrels go off too (a chain reaction), crates take a beating
    for (const o of S.obstacles) {
      if (!o.hp || o.down) continue;
      const d = Math.hypot(o.x - x, o.y - y), size = o.r || Math.max(o.w, o.h) / 2;
      if (d < rocket.blastRadius + size) hurtObstacle(o, o.kind === 'barrel' ? 999 : blastDamage(rocket, Math.max(0, d - size)), owner);
    }
  }

  // Barrels and crates (world/maps.js) take damage: at 0 a barrel blows up (the shooter gets the
  // credit) and a crate breaks.
  function hurtObstacle(o, dmg, owner) {
    if (!o.hp || o.down) return; // (only barrels and crates can be hurt)
    const attacker = S.players.get(owner);
    if (attacker && attacker.pw && attacker.pw.damage > 0) dmg *= POWERUPS[1].mult;
    o.hp -= dmg;
    if (o.hp > 0) return;
    o.down = true;
    o.back = comeBackAfter(o);
    if (o.kind === 'barrel') blast(o.x, o.y, BARREL, BARREL.cloud, owner, -1);
    else emit({ k: 'break', x: r1(o.x), y: r1(o.y), o: S.obstacles.indexOf(o) });
  }

  // ...and come back a while later, once nobody is standing where they go.
  function updateObstacles(dt) {
    for (const o of S.obstacles) {
      if (!o.down || (o.back -= dt) > 0) continue;
      if ([...S.players.values()].every(p => !p.alive || obstacleAt(p.x, p.y, [{ ...o, down: false }], PLAYER.radius + 6) === null)) {
        o.down = false; o.hp = breakHp(o.kind);
      }
    }
  }

  function setMap(i) {
    S.map = i; S.obstacles = mapObstacles(i, WW, WH); S.tunnels = mapTunnels(i, WW, WH); S.pads = mapPads(i, WW, WH);
    // the solid obstacles' cores, for the walls check in input (each one sees its obstacle's .down)
    S.cores = S.obstacles.filter(o => !OBSTACLE_KINDS[o.kind].climb).map(o => {
      const s = Math.min(8, (o.r || Math.min(o.w, o.h) / 2) - 2);
      return Object.assign(Object.create(o), o.r ? { r: o.r - s } : { w: o.w - 2 * s, h: o.h - 2 * s });
    });
  }
  setMap(pickMapIndex()); // (the hosting player's choice, world/maps.js)

  // Shots move in small steps (SHOT_STEP units at most), so a fast one can't skip past an animal or
  // through a thin wall between two ticks (a sniper shot covers ~73 units a tick; an animal is ~46 across).
  function updateBullets(dt) {
    for (const b of S.bullets) {
      const steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / SHOT_STEP));
      for (let i = 0; i < steps && b.life > 0 && !b.done; i++) stepBullet(b, dt / steps);
    }
    S.bullets = S.bullets.filter(b => b.life > 0);
  }

  // Lag compensation: every tick each player's spot is written down (p.trail, the last
  // M.maxRewind seconds or so), and posAt(p, t) reads where they were at host time t, between
  // two of those. A respawn or a tunnel isn't smoothed over (they were really there or here).
  function recordTrail(p) {
    const tr = p.trail || (p.trail = []);
    tr.push({ t: S.clock, x: p.x, y: p.y, sq: p.spawnSeq });
    while (tr.length > 2 && tr[1].t < S.clock - M.maxRewind - 0.1) tr.shift();
  }

  function posAt(p, t) {
    const tr = p.trail;
    if (!tr || !tr.length || t >= tr[tr.length - 1].t) return p;
    for (let i = tr.length - 1; i > 0; i--) {
      const a = tr[i - 1], b = tr[i];
      if (a.t > t) continue;
      if (a.sq !== p.spawnSeq) return b.sq === p.spawnSeq ? b : p; // (from before they last respawned)
      if (Math.hypot(b.x - a.x, b.y - a.y) > 150) return t - a.t < b.t - t ? a : b; // (a jump: no in-between)
      const k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    return tr[0].sq === p.spawnSeq ? tr[0] : p; // (further back than we remember: the oldest spot)
  }

  function stepBullet(b, dt) {
    {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      const isRocket = !!GUNS[b.gun].rocket;
      for (const v of S.players.values()) {
        if (b.life <= 0) break;
        if (!v.alive || v.away || v.id === b.owner || (b.hitIds && b.hitIds.has(v.id))) continue; // (shots pass through someone away)
        const at = posAt(v, S.clock - (b.lag || 0)); // (where the shooter saw them)
        if (Math.hypot(at.x - b.x, at.y - b.y) < PLAYER.radius + PLAYER.hitPad) {
          if (isRocket) { explode(b); b.done = true; b.life = 0; break; }
          damage(v, GUNS[b.gun].dmg, b.owner);
          emit({ k: 'hit', b: b.id, v: v.id, x: r1(b.x), y: r1(b.y) });
          if (b.pierce > 0) { b.pierce--; b.hitIds.add(v.id); } else b.life = 0; // (a sniper shot carries on through)
        }
      }
      // cover stops shots: rockets burst against it, other shots hurt barrels
      const wall = b.life > 0 && !b.done && shotBlocker(b.x, b.y, S.obstacles, b.up); // (world/maps.js: low cover is no use against someone up high)
      if (wall && b.bounce > 0) bounceShot(b, wall); // (bubbles bounce off cover...)
      else if (wall) {
        if (isRocket) { explode(b); b.done = true; } else hurtObstacle(wall, GUNS[b.gun].dmg, b.owner);
        b.life = 0;
      }
      if (b.bounce > 0 && outsideArena(b.x, b.y, WW, WH, 0)) bounceShot(b, null, WW, WH); // (...and off the edge)
      const outside = outsideArena(b.x, b.y, WW, WH);
      if (isRocket && !b.done && (b.life <= 0 || outside)) { explode(b); b.done = true; }
      if (outside) b.life = 0;
    }
  }

  // Gas: each player takes damage from the strongest enemy cloud they're standing in.
  function updateClouds(dt) {
    for (const c of S.clouds) c.life -= dt;
    S.clouds = S.clouds.filter(c => c.life > 0);
    for (const v of S.players.values()) {
      const c = v.alive && strongestCloud(v.x, v.y, PLAYER.radius, S.clouds, c => c.owner === v.id || (S.players.has(c.owner) && !foes(S.players.get(c.owner), v)));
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

    // power-ups: one now and then (only during a match), to fight over
    if (S.phase === 'play' && (S.powerT -= dt) <= 0) {
      S.powerT = POWERUP_DROPS.every;
      if (S.powers.length < POWERUP_DROPS.max) S.powers.push({ ...randomSpot(), t: Math.random() * POWERUPS.length | 0 });
    }
    for (const pu of S.powers) {
      const p = [...S.players.values()].find(q => q.alive && Math.hypot(q.x - pu.x, q.y - pu.y) < PLAYER.radius + 18);
      if (!p) continue;
      pu.gone = true;
      const P = POWERUPS[pu.t];
      if (P.id === 'shield') { p.pw.shield = P.amount; p.pw.shieldT = P.dur; } else p.pw[P.id] = P.dur;
      emit({ k: 'power', p: p.id, t: pu.t, x: r1(pu.x), y: r1(pu.y) });
    }
    S.powers = S.powers.filter(pu => !pu.gone);
  }

  // ---------- teams ----------

  // Shares everyone between the two teams: people first (shuffled), then bots, evening them up.
  function assignTeams() {
    const list = [...S.players.values()];
    if (!S.rules.teams) { for (const p of list) { p.team = -1; p.color = p.ownColor; } return; }
    const count = [0, 0];
    const people = list.filter(p => !p.bot).sort(() => Math.random() - 0.5), bots = list.filter(p => p.bot);
    for (const p of [...people, ...bots]) {
      const t = count[0] <= count[1] ? 0 : 1;
      p.team = t; p.color = TEAMS[t].color; count[t]++;
    }
  }

  // Someone joined or left mid-match: keep the teams even. Bots fill (or give up) the places
  // first; if one team is still 2+ bigger, someone moves across (a bot if there is one, otherwise
  // the person with the fewest points), starting again on their new side, and everyone is told.
  let evening = false; // (opts.fill adds and removes bots, which comes back here)
  // (players who are away don't count: a bot stands in for them until they're back)
  const teamCount = () => [0, 1].map(t => [...S.players.values()].filter(q => q.team === t && !q.away).length);
  function evenTeams() {
    if (evening || S.phase !== 'play' || !S.rules.teams) return;
    evening = true;
    try {
      if (opts.fill) opts.fill(Math.max(0, S.rules.teams * 2 - [...S.players.values()].filter(p => !p.bot && !p.away).length));
      for (let n = 0; n < 8; n++) {
        const c = teamCount();
        if (Math.abs(c[0] - c[1]) < 2) break;
        const big = c[0] > c[1] ? 0 : 1;
        const side = [...S.players.values()].filter(q => q.team === big && !q.away);
        const p = side.find(q => q.bot) || side.reduce((a, q) => (q.score < a.score ? q : a));
        objective.onKill(p); // (they drop the bean if they had it)
        p.team = 1 - big; p.color = TEAMS[p.team].color;
        respawn(p);
        emit({ k: 'swap', p: p.id, tm: p.team });
      }
    } finally { evening = false; }
  }

  // ---------- match flow ----------

  // (map, bots: when carrying on after the host left, the old match's map and number of bots)
  function newMatch(map, bots) {
    S.match++;
    S.phase = 'play';
    S.time = M.matchSeconds;
    S.bullets = []; S.clouds = []; S.foods = []; S.guns = []; S.powers = []; S.powerT = POWERUP_DROPS.every;
    S.storm = MODES[S.rules.mode].storm ? newStorm(WW, WH) : null; // (the Fart Storm is Battle Royale's)
    setMap(map !== undefined ? map : S.match > 1 ? pickMapIndex(S.map) : S.map); // a new map each match if Random (the first keeps the lobby's); barrels all back
    if (opts.fill) { // bots fill the teams' empty places (or, in 3D Brawl, make up the numbers)
      const people = [...S.players.values()].filter(p => !p.bot).length;
      evening = true; // (assignTeams shares everyone out just below)
      try { opts.fill(bots !== undefined ? bots : S.rules.teams ? Math.max(0, S.rules.teams * 2 - people) : 0); } finally { evening = false; }
    }
    assignTeams();
    for (const p of S.players.values()) { p.score = 0; p.kills = 0; p.deaths = 0; p.assists = 0; p.objPts = 0; respawn(p); }
    objective.reset();
    emit({ k: 'start', m: S.match, map: S.map, mode: MODE_ORDER.indexOf(S.rules.mode), teams: S.rules.teams });
  }

  // ---------- carrying on after the host leaves ----------
  // The player who takes over a private room starts a new host, which carries on the match from
  // the last snapshot they had (c, already checked): the time left, the rules, the map, the storm,
  // and everyone's points. myOld: our id in it. Bots take their old places; people get theirs back
  // as they come back in (restore).
  let carried = null; // the old snapshot's players, by their old ids
  const claimed = new Set();
  function resume(c, myOld) {
    if (!c || c.ph !== 'play' || c.tl < 5 || S.phase !== 'lobby') return false;
    S.rules.mode = MODE_ORDER[c.ru[0]] || 'royale'; S.rules.teams = c.ru[1];
    const oldBots = c.pl.filter(e => e.id.startsWith('~'));
    newMatch(c.mp, oldBots.length); // (as many bots as there were)
    S.time = Math.min(c.tl, M.matchSeconds); // (no longer than a match: the old snapshot could be from a modified game)
    if (S.storm && c.st) {
      const [x, y, r] = c.st;
      S.storm = { x, y, r0: Math.hypot(Math.max(x, WW - x), Math.max(y, WH - y)), r };
    }
    carried = new Map(c.pl.map(e => [e.id, e]));
    restore('host', myOld, true);
    // the bots carry on with the old bots' points and teams
    [...S.players.values()].filter(p => p.bot).forEach((b, i) => oldBots[i] && restore(b.id, oldBots[i].id, true));
    evenTeams();
    emit({ k: 'resume' });
    return true;
  }

  // Player `id` was `oldId` before the host left: their points, and their team, back. Only once per
  // old player; a person must have proved it's them (messages.js checks their secret against oldKey).
  function restore(id, oldId, trusted = false) {
    const p = S.players.get(id), e = carried && carried.get(oldId);
    if (!p || !e || claimed.has(oldId) || S.phase !== 'play') return false;
    claimed.add(oldId);
    Object.assign(p, { score: e.s, kills: e.k, deaths: e.d, assists: e.as, objPts: e.op });
    if (S.rules.teams && e.tm >= 0) { p.team = e.tm; p.color = TEAMS[e.tm].color; respawn(p); }
    if (!trusted) evenTeams();
    return true;
  }
  // the fingerprint a returning player's secret must match ('' if there's nothing to claim)
  const oldKey = oldId => (carried && carried.has(oldId) && !claimed.has(oldId) && !oldId.startsWith('~') ? carried.get(oldId).rk : '');

  function snapshot() {
    return {
      t: 'snap', m: S.match, ph: S.phase, ck: Math.round(S.clock * 1000) / 1000, // (our clock: players send back which moment they see)
      tl: r1(Math.max(0, S.time)), et: r1(Math.max(0, S.endT)),
      lt: S.lobbyT === null ? -1 : r1(Math.max(0, S.lobbyT)),
      // successor: who takes over if the host leaves (the longest-connected other person who is here:
      // never a bot, which lives only in our game, and someone away only if nobody else is)
      nx: (() => { const ps = [...S.players.values()].filter(p => p.id !== 'host' && !p.bot);
                   return (ps.find(p => !p.away) || ps[0] || {}).id || ''; })(),
      pl: [...S.players.values()].map(p => ({
        id: p.id, n: p.name, c: p.color, an: p.animal,
        x: r1(p.x), y: r1(p.y), a: Math.round(p.aim * 100) / 100,
        hp: Math.max(0, Math.round(p.hp)), gas: Math.round(p.gas), g: p.gun,
        o: p.owned.map(Number), al: p.alive ? 1 : 0, rt: r1(p.respawnT), pr: p.protect > 0 ? 1 : 0,
        s: Math.round(p.score * 10) / 10, k: p.kills, d: p.deaths, sq: p.spawnSeq,
        as: p.assists, op: Math.round(p.objPts * 10) / 10, // assists, and points from the zone or bean (so everyone sees where points came from)
        fx: skills.bits(p) | (p.air ? FX_BITS.leap : 0) | (p.up ? FX_BITS.up : 0), sc: r1(Math.max(0, p.skillCd)), // skills going (see FX_BITS), skill cooldown
        tm: p.team, // team (-1: none)
        rk: p.rk, // their rejoin fingerprint (see restore)
        aw: p.away ? 1 : 0, // away (gone quiet: can't be hurt)
        pw: (p.pw.speed > 0 ? 1 : 0) | (p.pw.damage > 0 ? 2 : 0) | (p.pw.shield > 0 ? 4 : 0), sh: Math.round(p.pw.shield), // power-ups
      })),
      fd: S.foods.map(f => [r1(f.x), r1(f.y), f.type]),
      gn: S.guns.map(g => [r1(g.x), r1(g.y), g.g]),
      st: S.storm ? [r1(S.storm.x), r1(S.storm.y), r1(S.storm.r)] : null,
      mp: S.map, od: S.obstacles.flatMap((o, i) => (o.down ? [i] : [])), // the map, and which barrels/crates are down
      ru: [MODE_ORDER.indexOf(S.rules.mode), S.rules.teams], ob: objective.snap(), // the game mode and its zone or bean
      pu: S.powers.map(pu => [r1(pu.x), r1(pu.y), pu.t]),
    };
  }

  function tick(dt) {
    S.clock += dt;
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
      // the speed check's movement allowance fills up (see input), a short burst's worth at most
      p.padT -= dt; p.fastT -= dt; p.flyT -= dt;
      const rate = moveRate(p);
      p.budget = Math.min(rate * 0.5 + 50, p.budget + rate * dt);
      // gone quiet (switched tabs, connection stalled): away. Nobody can hurt them (no free
      // points), they don't shoot, hold the zone or keep the bean, until they're back.
      if (!p.bot && p.lastIn !== undefined && S.clock - p.lastIn > M.awaySeconds && !p.away) {
        p.away = true; p.fire = false;
        objective.onKill(p); // (they drop the bean)
        evenTeams(); // (a bot stands in for them)
      }
      // out of the fight for a few seconds: health slowly comes back
      p.calm = (p.calm || 0) + dt;
      if (p.alive && p.calm > PLAYER.regenDelay) p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.regenRate * dt);
      // power-ups wearing off
      p.pw.speed -= dt; p.pw.damage -= dt;
      if ((p.pw.shieldT -= dt) <= 0) p.pw.shield = 0;
      if (!p.alive) {
        p.respawnT -= dt;
        if (p.respawnT <= 0) respawn(p);
      } else if (p.fire && p.cd <= 0) {
        fire(p);
      }
    }
    skills.update(dt);
    // who's standing on top of something (worked out here, so nobody can pretend), and so which
    // climbable cover has someone on it (world/maps.js)
    for (const p of S.players.values()) { p.up = p.alive && !!standingOn(p.x, p.y, S.obstacles); recordTrail(p); }
    markClimbers(S.obstacles, [...S.players.values()].filter(p => p.alive));
    updateObstacles(dt);
    objective.update(dt);
    updateBullets(dt);
    updateClouds(dt);
    stormDamage(dt);
    updatePickups(dt);

    if (S.events.length) { out(null, { t: 'ev', e: S.events }); S.events = []; }
    S.snapT -= dt;
    if (S.snapT <= 0) { S.snapT = 1 / 15; out(null, snapshot()); }
  }

  return {
    addPlayer, removePlayer, input, tick, rename, setAnimal, startMatch, setRules, resume, restore, oldKey,
    carrying: id => objective.carrying(S.players.get(id) || {}),
    objective: () => objective.state, // (for bots: the zone or the bean, mp/modes.js)
    count: () => S.players.size,
    has: id => S.players.has(id),
    state: S, // for tests
  };
}
