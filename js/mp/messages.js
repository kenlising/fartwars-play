// Multiplayer: handling messages.

// The skill effects the host can announce (anything else is ignored).
const SKILL_EVENTS = ['roll', 'stampede', 'stink', 'nine', 'saved', 'fetch', 'hibernate', 'leap', 'land', 'bamboo', 'sneak', 'carrot', 'carrotHit'];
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
    if (mp.host.has(id)) return;
    if (mp.host.count() >= MULTIPLAYER.maxPlayers) { net.sendTo(id, { t: 'full' }); net.kick(id); return; }
    mp.host.addPlayer(id, typeof d.name === 'string' ? d.name.slice(0, 64) : '', d.an);
    net.sendTo(id, { t: 'welcome', id });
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
  const seen = new Set();
  for (const p of s.pl) {
    seen.add(p.id);
    if (p.id === mp.myId) {
      const me = mp.me;
      if (p.sq !== me.sq) { // (re)spawned: jump to where the host put us
        me.x = p.x; me.y = p.y; me.sq = p.sq;
        player.gun = p.g;
      }
      if (p.al && me.alive && p.hp < me.hp && s.ph === 'play') { player.hurt = 0.2; addShake(8); sfx.hurt(); buzz(40); }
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
  pickups = s.gn.map(([x, y, g]) => ({ x, y, type: 'gun', gun: g, t: 99 }));
}

function onScreen(x, y) {
  return x > mp.camX - 100 && x < mp.camX + viewW() + 100 && y > mp.camY - 100 && y < mp.camY + viewH() + 100;
}

function onEvent(e) {
  const mine = e.p === mp.myId;
  switch (e.k) {
    case 'shot': {
      const g = GUNS[GUN(e.g)];
      const list = chk.list(e.b, 16).filter(Array.isArray);
      for (const b of list) {
        bullets.push({ id: chk.num(b[0], 0, 1e12), x: WX(b[1]), y: WY(b[2]), vx: chk.num(b[3], -3000, 3000), vy: chk.num(b[4], -3000, 3000),
                       life: chk.num(b[5], 0, 3), color: g.color, rocket: g.rocket || null, hit: new Set(),
                       mine, dmg: g.dmg }); // for damage numbers
      }
      if (bullets.length > 500) bullets.splice(0, bullets.length - 500);
      if (!list.length) break;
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
      bullets = bullets.filter(b => b.id !== e.b);
      const x = WX(e.x), y = WY(e.y);
      // damage numbers for your own hits (white) and hits on you (red)
      if (shot && shot.mine) addDamageNumber(x, y - 20, shot.dmg);
      else if (shot && e.v === mp.myId) addDamageNumber(mp.me.x, mp.me.y - 26, shot.dmg, '#ff5252');
      burst(x, y, '#fff', 4, 150);
      if (e.v === mp.myId || onScreen(x, y)) sfx.hit();
      break;
    }
    case 'fan':
    case 'boom': {
      const dur = chk.num(e.dur, 0, 20), dps = chk.num(e.dps, 0, 500);
      for (const [x, y, r] of checkPuffs(e.puffs)) spawnCloud(x, y, r, { duration: dur, dps }, false);
      if (clouds.length > 400) clouds.splice(0, clouds.length - 400);
      if (e.k === 'fan') break;
      bullets = bullets.filter(b => b.id !== e.b);
      const x = WX(e.x), y = WY(e.y);
      if (onScreen(x, y)) {
        addShake(18);
        addRing(x, y, chk.num(e.r, 10, 400, 120), '#d8c060');
        burst(x, y, '#ffcc55', 30, 400);
        burst(x, y, '#8a6a3a', 30, 300);
        burst(x, y, '#a8c040', 30, 250);
        addFloater(x, y - 20, 'BRAAAP!', '#ffe082');
        sfx.explosion();
        buzz(50);
      }
      break;
    }
    case 'kill': {
      const killer = chk.id(e.killer), victim = chk.id(e.victim);
      const assists = chk.list(e.assists, 20).map(chk.id);
      mp.feed.unshift({ killer: nameOf(killer), victim: nameOf(victim), t: 5 });
      mp.feed.length = Math.min(mp.feed.length, 4);
      const x = WX(e.x), y = WY(e.y);
      const vp = mp.snap && mp.snap.pl.find(q => q.id === victim);
      burst(x, y, '#4fc3f7', 15, 260);
      deflate(x, y, PLAYER.radius, vp ? vp.c : '#cccccc'); // pffffft (feel.js)
      if (onScreen(x, y)) sfx.splat();
      if (victim === mp.myId) { mp.killedBy = nameOf(killer); sfx.death(); buzz(120); }
      if (killer === mp.myId) registerKill(); // kill streaks (feel.js)
      if (killer === mp.myId) addFloater(mp.me.x, mp.me.y - 34, `Farted out ${nameOf(victim)}! +${MULTIPLAYER.killPoints}`, '#ffe082');
      else if (assists.includes(mp.myId)) addFloater(mp.me.x, mp.me.y - 34, `Assist! +${MULTIPLAYER.assistPoints}`, '#c8e65a');
      break;
    }
    case 'skill': { // an animal skill going off (the host has checked it)
      if (!SKILL_EVENTS.includes(e.s)) break;
      const kind = e.s, x = WX(e.x), y = WY(e.y);
      const dur = chk.num(e.dur, 0, 20), dps = chk.num(e.dps, 0, 500);
      for (const [px, py, r] of checkPuffs(e.puffs)) spawnCloud(px, py, r, { duration: dur, dps }, false);
      if (clouds.length > 400) clouds.splice(0, clouds.length - 400);
      if (kind === 'carrot') throwCarrot(x, y, WX(e.tx), WY(e.ty), chk.num(e.t, 0.05, 3, 0.5)); // for show
      if (mine || onScreen(x, y)) { skillEffects(kind, x, y); sfx.skill(kind); }
      break;
    }
    case 'push': // a charging Cow knocked us aside (we move ourselves, so we apply it)
      if (e.v === mp.myId && mp.me.alive) {
        mp.me.x = clamp(mp.me.x + chk.num(e.dx, -400, 400), PLAYER.radius, MULTIPLAYER.world.w - PLAYER.radius);
        mp.me.y = clamp(mp.me.y + chk.num(e.dy, -400, 400), PLAYER.radius, MULTIPLAYER.world.h - PLAYER.radius);
        addShake(10); sfx.hurt();
      }
      break;
    case 'eat': {
      const x = WX(e.x), y = WY(e.y), f = FOODS[chk.int(e.f, 0, FOODS.length - 1)];
      burst(x, y, '#a8c040', 14, 160);
      if (mine) { sfx.eat(); addFloater(x, y - 20, `${f.name}! +gas`, '#c8e65a'); }
      break;
    }
    case 'gun':
      if (mine) {
        const g = GUN(e.g);
        player.gun = g;
        player.owned[g] = true;
        sfx.gunPickup();
        addFloater(mp.me.x, mp.me.y - 30, `Got the ${GUNS[g].name}!`, GUNS[g].color);
      }
      break;
    case 'start':
      mp.feed = [];
      sfx.wave();
      break;
    case 'end':
      sfx.wave();
      break;
    // anything else is ignored
  }
}
