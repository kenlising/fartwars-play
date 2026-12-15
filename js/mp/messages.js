// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Multiplayer: handling messages.
//   - host side: what players send the host (joining, controls, renames)
//   - every player: what the host sends (snapshots and events)
// Data from the host is cleaned by checks.js before it is used here.

// ---------- host only: messages from players ----------

// Each player may send at most ~60 messages a second (they normally send 20).
// Anyone flooding the host is disconnected.
function rateOk(conn) {
  const now = performance.now();
  const r = conn._rate || (conn._rate = { start: now, n: 0 });
  if (now - r.start > 1000) { r.start = now; r.n = 0; }
  r.n++;
  if (r.n > 300) { net.sendTo(conn.peer, { t: 'kicked' }); net.kick(conn.peer); return false; }
  return r.n <= 60;
}

function onClientData(conn, d) {
  if (!mp.host || !d || typeof d !== 'object' || !rateOk(conn)) return;
  const id = conn.peer;
  if (d.t === 'hello') {
    conn._hello = true; // (net.js closes connections that never say hello)
    if (mp.host.has(id)) { net.sendTo(id, { t: 'welcome', id }); return; } // (reconnected: same player, same place)
    if (mp.host.count() >= MULTIPLAYER.maxPlayers) { net.sendTo(id, { t: 'full' }); net.kick(id); return; }
    mp.host.addPlayer(id, typeof d.name === 'string' ? d.name.slice(0, 64) : '', d.an, false, d.rk); // (host.js checks the fingerprint)
    net.sendTo(id, { t: 'welcome', id });
    // back after the old host left: their secret must match the fingerprint they had (client.js rejoin)
    const old = typeof d.old === 'string' ? d.old.slice(0, 64) : '', want = old && mp.host.oldKey(old), h = mp.host;
    if (want && typeof d.rs === 'string' && /^[0-9a-f]{32}$/.test(d.rs)) {
      fingerprint(d.rs).then(k => { if (k === want && mp.host === h && h.has(id)) h.restore(id, old); }).catch(() => {});
    }
  } else if (d.t === 'in') {
    mp.host.input(id, d); // host.js checks every field
  } else if (d.t === 'name') {
    if (typeof d.name === 'string') mp.host.rename(id, d.name.slice(0, 64));
  } else if (d.t === 'look') {
    mp.host.setAnimal(id, d.an); // host.js checks it is a real animal
  }
  // anything else is ignored
}

// Host only: the simulation's outgoing messages go to every player, and to ourselves.
function hostOut(toId, msg) {
  if (toId === null) { net.broadcast(msg); mpReceive(msg); }
  else if (toId === 'host') mpReceive(msg);
  else net.sendTo(toId, msg);
}

// ---------- messages from the host ----------

function nameOf(id) {
  if (id === '') return 'the Fart Storm'; // (knockouts with no killer)
  const p = mp.snap && mp.snap.pl.find(q => q.id === id);
  return p ? p.n : 'Someone';
}

function mpReceive(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.t === 'kicked') { mp.kicked = true; return; }
  if (msg.t === 'snap') return onSnapshot(checkSnapshot(msg));
  if (msg.t === 'ev') for (const e of chk.list(msg.e, 200)) if (e && typeof e === 'object') onEvent(e);
}

function onSnapshot(s) {
  mp.snap = s;
  mp.snapAt = performance.now() / 1000; // (when it came: see viewTime in client.js)
  // the host's map (world/maps.js): switch to it if it changed, and show which barrels are blown up
  if (s.mp !== currentMap.index || currentMap.w !== MULTIPLAYER.world.w) useMap(s.mp, MULTIPLAYER.world);
  obstacles.forEach((o, i) => { if (o.hp !== undefined) o.down = s.od.includes(i); });
  const seen = new Set();
  for (const p of s.pl) {
    seen.add(p.id);
    needAnimalSounds(p.an); // (a Bear in the match: get its snore ready, art/animals.js)
    if (p.id === mp.myId) {
      const me = mp.me;
      if (p.sq !== me.sq) { // (re)spawned: jump to where the host put us
        me.x = p.x; me.y = p.y; me.sq = p.sq;
        player.gun = p.g;
      }
      if (p.al && me.alive && p.hp < me.hp && s.ph === 'play') { player.hurt = 0.2; addShake(4); sfx.hurt(); buzz(40); }
      me.alive = !!p.al; me.hp = p.hp;
      if (p.sc > player.skillCd + 1) player.skillCd = p.sc; // the host says our skill isn't ready yet
      player.hp = p.hp; player.gas = p.gas;
      player.owned = p.o;
      if (!player.owned[player.gun]) player.gun = 0;
      continue;
    }
    let o = mp.others.get(p.id);
    if (!o) { o = { x: p.x, y: p.y }; mp.others.set(p.id, o); }
    if (Math.hypot(p.x - o.x, p.y - o.y) > 250 || p.sq !== o.sq) { o.x = p.x; o.y = p.y; } // teleported/respawned
    Object.assign(o, p, { x: o.x, y: o.y, tx: p.x, ty: p.y }); // p is our own checked copy
  }
  for (const id of mp.others.keys()) if (!seen.has(id)) mp.others.delete(id);

  foods = s.fd.map(([x, y, t]) => ({ ...FOODS[t], x, y, bob: (x * 7 + y) % 10 }));
  pickups = s.gn.map(([x, y, g]) => ({ x, y, type: 'gun', gun: g, t: 99 }))
    .concat(s.pu.map(([x, y, t]) => ({ x, y, type: 'power', power: t, t: 99 }))); // power-ups (config.js)
}

// The gas clouds that come with an event (shotgun fan, explosion, skill), checked first.
function eventClouds(e) {
  addPuffs(checkPuffs(e.puffs), { duration: chk.num(e.dur, 0, 20), dps: chk.num(e.dps, 0, 500) }, false);
}

function onScreen(x, y) {
  if (mp.view3d) return Math.hypot(x - mp.me.x, y - mp.me.y) < 1000; // the 3D camera sees further ahead
  return x > mp.camX - 100 && x < mp.camX + viewW() + 100 && y > mp.camY - 100 && y < mp.camY + viewH() + 100;
}

function onEvent(e) {
  const mine = e.p === mp.myId;
  switch (e.k) {
    case 'shot': {
      const g = GUNS[GUN(e.g)];
      const list = chk.list(e.b, 16).filter(Array.isArray);
      for (const b of list) {
        bullets.push({ id: chk.num(b[0], 0, 1e12), x: WX(b[1]), y: WY(b[2]), x0: WX(b[1]), y0: WY(b[2]), pierce: g.pierce || 0, vx: chk.num(b[3], -3000, 3000), vy: chk.num(b[4], -3000, 3000),
                       life: chk.num(b[5], 0, 3), color: g.color, rocket: g.rocket || null, hit: new Set(),
                       bounce: g.bounce || 0, bubble: !!g.bubble, sniper: !!g.sniper, // (bubbles bounce: world/maps.js)
                       up: mine ? !!mp.me.up : !!((mp.others.get(chk.id(e.p)) || {}).fx & FX_BITS.up), // (fired from on top of something)
                       mine, dmg: g.dmg }); // for damage numbers
      }
      capList(bullets, 500);
      if (!list.length) break;
      if (mine) fpKick(); // first person: the gun kicks back (view3d/fp.js)
      const x = WX(list[0][1]), y = WY(list[0][2]);
      const now = performance.now();
      if (mine || (onScreen(x, y) && now - mp.lastOtherShot > 90)) { // don't let 10 SMGs drown everything
        if (!mine) mp.lastOtherShot = now;
        sfx.shot(g.sound);
      }
      break;
    }
    case 'hit': {
      const shot = bullets.find(b => b.id === e.b);
      if (shot && shot.pierce > 0) shot.pierce--; // (a sniper shot carries on through one animal)
      else bullets = bullets.filter(b => b.id !== e.b);
      const x = WX(e.x), y = WY(e.y);
      // damage numbers for your own hits (white) and hits on you (red)
      if (shot && shot.mine) { addDamageNumber(x, y - 20, shot.dmg); markHit(); } // (markHit: view3d/play3d.js)
      else if (shot && e.v === mp.myId) addDamageNumber(mp.me.x, mp.me.y - 26, shot.dmg, '#ff5252');
      burst(x, y, '#fff', 4, 150);
      if (e.v === mp.myId || onScreen(x, y)) sfx.hit();
      break;
    }
    case 'fan':
    case 'boom': {
      eventClouds(e);
      if (e.k === 'fan') break;
      bullets = bullets.filter(b => b.id !== e.b);
      const x = WX(e.x), y = WY(e.y);
      if (onScreen(x, y)) explosionEffects(x, y, chk.num(e.r, 10, 400, 120));
      break;
    }
    case 'kill': {
      const killer = chk.id(e.killer), victim = chk.id(e.victim);
      const assists = chk.list(e.assists, 20).map(chk.id);
      mp.feed.unshift({ killer: killer ? nameOf(killer) : '☠ Storm', victim: nameOf(victim), t: 5 });
      mp.feed.length = Math.min(mp.feed.length, 4);
      const x = WX(e.x), y = WY(e.y);
      const vp = mp.snap && mp.snap.pl.find(q => q.id === victim);
      burst(x, y, '#4fc3f7', 15, 260);
      deflate(x, y, PLAYER.radius, vp ? vp.c : '#cccccc'); // pffffft (feel.js)
      if (onScreen(x, y)) sfx.splat();
      if (victim === mp.myId) {
        mp.killedBy = nameOf(killer); sfx.death(); buzz(120);
        // the kill cam (mp/draw.js, view3d/play3d.js): who got you, from where, with what
        mp.killCam = killer && killer !== mp.myId ? { by: killer, x, y, kx: WX(e.kx), ky: WY(e.ky),
          gun: GUN(e.kg), hp: chk.num(e.kh, 0, PLAYER.maxHp), t: MULTIPLAYER.respawnSeconds } : null;
      }
      if (killer === mp.myId) registerKill(); // kill streaks (feel.js)
      if (killer === mp.myId) addFloater(mp.me.x, mp.me.y - 34, `Farted out ${nameOf(victim)}! +${MULTIPLAYER.killPoints}`, '#ffe082');
      else if (assists.includes(mp.myId)) addFloater(mp.me.x, mp.me.y - 34, `Assist! +${MULTIPLAYER.assistPoints}`, '#c8e65a');
      break;
    }
    case 'skill': { // an animal skill going off (the host has checked it)
      if (!SKILL_EVENTS.includes(e.s)) break;
      const kind = e.s, x = WX(e.x), y = WY(e.y);
      eventClouds(e);
      if (kind === 'carrot') throwCarrot(x, y, WX(e.tx), WY(e.ty), chk.num(e.t, 0.05, 3, 0.5)); // for show
      if (mine || onScreen(x, y)) skillMoment(kind, x, y);
      break;
    }
    case 'push': // a charging Cow knocked us aside (we move ourselves, so we apply it)
      if (e.v === mp.myId && mp.me.alive) {
        moveBy(mp.me, chk.num(e.dx, -400, 400), chk.num(e.dy, -400, 400), MULTIPLAYER.world.w, MULTIPLAYER.world.h);
        addShake(10); sfx.hurt();
      }
      break;
    case 'eat':
      eatEffects(WX(e.x), WY(e.y), FOODS[chk.int(e.f, 0, FOODS.length - 1)], mine);
      break;
    case 'gun':
      if (mine) {
        const g = GUN(e.g);
        player.owned[g] = true;
        player.gun = g;
        gotGunEffects(mp.me.x, mp.me.y, g);
      }
      break;
    case 'power': { // someone grabbed a power-up
      const P = POWERUPS[chk.int(e.t, 0, POWERUPS.length - 1)], x = WX(e.x), y = WY(e.y);
      burst(x, y, P.color, 16, 200);
      if (mine) { addFloater(mp.me.x, mp.me.y - 34, `${P.icon} ${P.name}!`, P.color); sfx.gunPickup(); }
      break;
    }
    case 'break': { // a crate smashed
      const x = WX(e.x), y = WY(e.y);
      burst(x, y, '#b07a3e', 24, 260); burst(x, y, '#7a5226', 12, 180);
      if (onScreen(x, y)) { addShake(5); sfx.hit(); }
      break;
    }
    case 'grab': // the giant bean (mp/modes.js)
      if (mine) { addFloater(mp.me.x, mp.me.y - 34, '🫘 Got the bean! To the pad!', '#ffe082'); sfx.gunPickup(); }
      else showToast(`🫘 ${nameOf(chk.id(e.p))} grabbed the bean!`);
      break;
    case 'drop':
      showToast(`🫘 ${nameOf(chk.id(e.p))} dropped the bean!`);
      break;
    case 'cap': {
      const x = WX(e.x), y = WY(e.y);
      burst(x, y, '#ffe082', 40, 320); addRing(x, y, 90, '#ffe082');
      showToast(`🫘 ${mine ? 'You' : nameOf(chk.id(e.p))} scored with the bean! +${MODES.bean.capture}`);
      sfx.wave();
      break;
    }
    case 'swap': { // someone joined or left, and the host moved a player across to keep the teams even
      const T = TEAMS[chk.int(e.tm, 0, TEAMS.length - 1)];
      showToast(`⚖️ ${mine ? 'You' : nameOf(chk.id(e.p))} moved to ${T.name} to keep the teams even`);
      break;
    }
    case 'resume': // a new host took over: the match carries on (host.js resume)
      showToast('🔁 New host: the match carries on');
      break;
    case 'beanBack':
      showToast('🫘 The bean went back to the middle');
      break;
    case 'zone':
      showToast('👑 The zone moved!');
      sfx.wave();
      break;
    case 'storm':
      showToast('💨 The Fart Storm is closing in!');
      sfx.wave();
      break;
    case 'start':
      mp.feed = [];
      sfx.wave();
      showToast(`🗺️ ${MAPS[chk.int(e.map, 0, MAPS.length - 1)].name} · ${MODES[MODE_ORDER[chk.int(e.mode, 0, MODE_ORDER.length - 1)]].name}` +
                (TEAM_SIZES.includes(e.teams) && e.teams ? ` · ${e.teams}v${e.teams}` : ''));
      break;
    case 'end':
      sfx.wave();
      break;
    // anything else is ignored
  }
}
