// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Multiplayer battle royale: what each player runs.
//
// You move yourself locally (instant), send your controls to the host ~20 times a
// second, and draw what the host reports. If you are the host, your own messages
// go straight into the match simulation (host.js) instead of over the network.
//
// Reuses the shared world (js/world/) and HUD (js/shared/hud.js): `bullets`, `clouds`,
// `foods`, `pickups` and `player` are filled from the host's messages.
//
// The multiplayer files (js/mp/), in load order:
//   host.js      the match referee (only runs on the hosting player's browser)
//   net.js       connections, matchmaking and room codes
//   client.js    this file: shared state, joining/leaving, the per-frame update
//   names.js     player names and invite links
//   checks.js    cleaning everything that arrives from the host
//   messages.js  handling messages, on both the host and player side
//   draw.js      drawing the arena, HUD and results
//   screens.js   the multiplayer menu and room lobby
//
// SECURITY: everything that arrives from another player is untrusted. It is checked
// and cleaned (checks.js) before the game uses it, it is only ever drawn on the
// canvas as text (never as HTML), and hosts limit how fast each player can send.
const mp = {
  status: 'idle',   // idle | connecting | playing | lost | failed
  statusText: '',
  mode: null,       // how we joined: { type: 'quick' | 'create' | 'join', code? }
  host: null,       // the match simulation, if we're hosting
  myId: null,
  me: null,         // our own player, moved locally
  others: new Map(),// everyone else, smoothed towards the host's positions
  snap: null,       // latest snapshot from the host (already checked)
  feed: [],         // recent kills, shown top-centre
  toast: null,      // short message, e.g. "Invite link copied"
  camX: 0, camY: 0,
  sendT: 0,
  lastOtherShot: 0,
  rejoinT: 0,
  view3d: null,     // 3D Brawl: the 3D view (view3d/view.js) drawing the match instead of the 2D arena
  bots: null,       // 3D Brawl: the computer players (brawl/bots.js)
};

// ---------- the host's match clock ----------
// The match must keep running even if the host switches to another tab, but
// browsers pause a hidden tab's animation frames and slow its timers. A tiny
// background worker's timer isn't slowed the same way, so it drives the match.
const hostClock = (() => {
  let worker = null, last = 0;
  function tick() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (mp.host && dt > 0) mp.host.tick(dt);
  }
  return {
    start() {
      last = performance.now();
      try {
        const src = 'setInterval(() => postMessage(0), 1000 / 30);';
        worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
        worker.onmessage = tick;
      } catch (e) {
        worker = { terminate: (id => () => clearInterval(id))(setInterval(tick, 1000 / 30)) }; // fallback
      }
    },
    stop() { if (worker) { worker.terminate(); worker = null; } },
  };
})();

// ---------- joining and leaving ----------

// Carrying on after the host leaves (host.js resume and restore): this game makes up a secret and
// shares only its fingerprint (in the snapshots, so whoever takes over has everyone's). Coming back
// to the new host, it shows the secret, proving it's really us, and gets its points back. A shown
// secret is never used again.
const rejoin = { secret: '', key: '' };
async function fingerprint(secret) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return [...new Uint8Array(h)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}
function newRejoinSecret(then) {
  try {
    const a = new Uint8Array(16);
    crypto.getRandomValues(a);
    rejoin.secret = [...a].map(b => b.toString(16).padStart(2, '0')).join(''); rejoin.key = '';
    const mine = rejoin.secret;
    fingerprint(mine).then(k => { if (rejoin.secret === mine) { rejoin.key = k; if (then) then(k); } }).catch(() => {});
  } catch (e) {} // (no secure crypto here, e.g. a page not on https: no carrying on, that's all)
}
newRejoinSecret();

function mpStart(mode) {
  hostClock.stop();
  state = 'mp';
  mp.mode = mode;
  releaseAll();
  clearWorld();
  if (mode.type !== 'recover') mp.carry = null; // (the last match, to carry on: see hostLost)
  mp.others.clear(); mp.feed = []; mp.snap = null; mp.host = null; mp.myId = null; mp.toast = null; mp.kicked = false; mp.killCam = null;
  mp.me = { x: MULTIPLAYER.world.w / 2, y: MULTIPLAYER.world.h / 2, alive: false, sq: -1, hp: PLAYER.maxHp, aim: 0, fx: newFx() };
  // what the HUD shows (shared/hud.js); the host sends the real numbers
  player = { ...newLoadout(), x: mp.me.x, y: mp.me.y, r: PLAYER.radius, hurt: 0, noGasCd: 0, skillCd: 0, fx: newFx() };
  mp.skillSeq = 0; // how many times we've used our skill (sent to the host with our controls)
  skillPressed = false;
  mp.status = 'connecting';
  mp.statusText = 'Connecting…';
  mp.view3d = null; mp.bots = null; // (3D Brawl's, brawl/brawl.js)
  if (mode.type === 'bots') return; // 3D Brawl: no one to connect to, it hosts its own match (brawl/brawl.js)
  if (view3dMode) { // an online battle from the 3D menu: the 3D view takes over the drawing once it's loaded
    view3d.init().then(() => { if (state === 'mp' && mp.mode === mode) mp.view3d = view3d; })
      .catch(() => {}); // (no 3D graphics: it stays the normal 2D view)
  }

  const hello = { t: 'hello', name: playerName, an: myAnimal, rk: rejoin.key };
  if (mode.type === 'recover' && mp.carry && rejoin.secret) { // show our secret, then make a new one
    Object.assign(hello, { old: mp.oldId, rs: rejoin.secret });
    newRejoinSecret(k => { hello.rk = k; });
  }
  net.join(mode, hello, {
    status: text => { mp.statusText = text; },
    hosting: where => {
      // a private room plays the host's chosen mode and teams (quick play: always Battle Royale),
      // and bots fill any empty places in the teams (brawl/bots.js)
      let bots = null;
      mp.host = createHost((to, msg) => { if (bots && msg.t === 'ev') bots.hear(msg.e); hostOut(to, msg); },
        { quick: where.quick, rules: where.quick ? null : rulesChoice(), fill: n => bots && bots.setCount(n) });
      mp.myId = 'host';
      mp.host.addPlayer('host', playerName, myAnimal, false, rejoin.key);
      bots = mp.bots = createBots(mp.host, 0, BRAWL.levels[botLevel]);
      // taking over from a host who left mid-match: carry on with it (host.js resume)
      if (mode.type === 'recover' && mp.carry) mp.host.resume(mp.carry, mp.oldId);
      mp.carry = null;
      const tick = mp.host.tick;
      mp.host.tick = dt => { bots.think(dt); tick(dt); };
      mp.status = 'playing';
      hostClock.start();
      if (!where.quick) mp.mode = { type: 'join', code: where.code }; // so we can come back to it
    },
    joined: (where, welcome) => {
      mp.myId = String(welcome.id).slice(0, 64);
      mp.status = 'playing';
      if (!where.quick) mp.mode = { type: 'join', code: where.code };
    },
    hostData: mpReceive,
    hostLost: () => {
      if (mp.kicked) { mp.status = 'failed'; mp.statusText = 'The host disconnected you for sending too much data.'; return; }
      const w = net.where;
      if (w && !w.quick) {
        mp.carry = mp.snap; mp.oldId = mp.myId; // (the match so far, and who we were in it)
        // private room: the host's chosen successor reopens it, everyone else follows
        const iHost = !!(mp.snap && mp.snap.nx && mp.snap.nx === mp.myId);
        mp.recover = { type: 'recover', code: w.code, gen: (w.gen || 0) + 1, iHost };
        mp.rejoinT = iHost ? 0.2 : 1;
      } else {
        mp.recover = { type: 'quick' };
        mp.rejoinT = 1 + Math.random();
      }
      mp.status = 'lost';
      mp.statusText = 'The host left. Reconnecting…';
      // a plain timer (not the animation loop) so background tabs reconnect too
      const token = mp.recover;
      setTimeout(() => { if (mp.status === 'lost' && mp.recover === token) mpStart(mp.recover); }, mp.rejoinT * 1000);
    },
    clientData: onClientData,
    clientLeft: id => { if (mp.host) mp.host.removePlayer(id); },
    failed: msg => { mp.status = 'failed'; mp.statusText = msg; },
  });
}

function mpLeave() {
  hostClock.stop();
  net.leave();
  mp.host = null;
  mp.status = 'idle';
  const brawl = !!(mp.mode && mp.mode.type === 'bots');
  state = brawl ? 'menu3d' : 'mpmenu'; // (3D Brawl started from the 3D menu, view3d/play3d.js)
  fpUnlock();
  if (mp.view3d) mp.view3d.show(false);
  mp.view3d = null; mp.bots = null;
  releaseAll();
  clearWorld();
}

addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (fpJustUnlocked()) return; // (first person: that Esc let go of the mouse, view3d/fp.js)
  if (state === 'mp') mpLeave(); // (3D Brawl: back to the 3D menu)
  else if (state === 'mpmenu') state = view3dMode ? 'menu3d' : 'menu';
  else if (state === 'menu3d') state = 'menu'; // (the 3D menu, view3d/play3d.js)
});

// ---------- every frame ----------

// Lag compensation: the host time of the picture we're looking at. The latest snapshot's clock,
// plus the time since it came, minus how far the smoothing below keeps others behind it.
const SMOOTH_RATE = 12; // (others close 12x the gap each second: about 1/12 s behind)
function viewTime() {
  if (!mp.snap || !mp.snapAt) return null; // (nothing seen yet: the host uses no rewind)
  return Math.round((mp.snap.ck + (performance.now() / 1000 - mp.snapAt) - 1 / SMOOTH_RATE) * 1000) / 1000;
}

function mpUpdate(dt) {
  updateEffects(dt);
  updateClouds(dt);
  player.hurt -= dt;
  player.noGasCd -= dt;
  player.skillCd -= dt;
  for (const f of mp.feed) f.t -= dt;
  mp.feed = mp.feed.filter(f => f.t > 0);
  if (mp.toast && (mp.toast.t -= dt) <= 0) mp.toast = null;

  if (mp.status !== 'playing') return; // (reconnecting after a host leaves runs on a timer, see hostLost)

  const me = mp.me;
  const WW = MULTIPLAYER.world.w, WH = MULTIPLAYER.world.h;

  // aim and trigger: right thumbstick on touch screens, otherwise the mouse
  let aim, tx, ty, firing;
  // fire stick: auto-aims at the nearest other player you can see (not sneaking Foxes)
  // players the aim help may lock onto: visible (not sneaking) and not behind cover (world/maps.js)
  const seen = [...mp.others.values()].filter(o => o.al && !(o.fx & FX_BITS.sneak) && lineClear(me.x, me.y, o.x, o.y, obstacles, me.up));
  const first = view3dMode === 'first' && mp.view3d; // first person (view3d/fp.js): you aim where you look
  const ta = first ? null : touchAim(me.x, me.y, seen, GUNS[player.gun].speed);
  if (first) {
    const f = fpUpdate(dt, me, seen, GUNS[player.gun].speed);
    aim = f.aim; tx = f.x; ty = f.y;
    firing = fpFiring();
  } else if (ta) {
    tx = ta.x; ty = ta.y;
    aim = Math.atan2(ty - me.y, tx - me.x);
    firing = true;
  } else if (touchMode) { // fire stick let go: keep facing the same way
    aim = me.aim || 0;
    tx = me.x + Math.cos(aim) * 300; ty = me.y + Math.sin(aim) * 300;
    firing = false;
  } else {
    // the arena spot under the mouse (in 3D Brawl, found through the 3D camera)
    // (in 3D, a player near the mouse pulls the aim onto them: aimAssist3d, view3d/play3d.js)
    const at = mp.view3d ? aimAssist3d(me, mp.view3d.pick(mouse.x, mouse.y), seen, GUNS[player.gun].speed)
      : { x: mouse.x / viewZoom() + mp.camX, y: mouse.y / viewZoom() + mp.camY };
    tx = at.x; ty = at.y;
    aim = Math.atan2(ty - me.y, tx - me.x);
    firing = mouse.down || keys[' '];
  }
  me.aim = aim;
  gunKeys();

  // animal skill: tell the host (it checks the cooldown, makes the clouds, deals the damage).
  // Moves (roll, charge, leap) and the Bear's nap start here straight away so they feel instant.
  const sk = mySkill(), fx = me.fx;
  tickFx(fx, dt);
  if (!me.alive) me.fx = newFx();
  else if (takeSkillPress() && sk) {
    if (player.skillCd > 0) skillNotReady(me.x, me.y, player.skillCd);
    else {
      player.skillCd = sk.cooldown;
      mp.skillSeq++;
      if (sk.kind === 'roll' || sk.kind === 'stampede') fx.dash = startDash(sk, aim);
      else if (sk.kind === 'leap') fx.leap = startLeap(sk, me.x, me.y, tx, ty, WW, WH);
      else if (sk.kind === 'hibernate') fx.hib = sk.dur;
      else if (sk.kind === 'bamboo') fx.free = sk.dur; // (so we don't warn about gas during free shots)
    }
  }

  // move ourselves (and turn to face the way we go)
  const px = me.x, py = me.y;
  if (me.alive && fx.dash) { dashStep(fx.dash, me, sk, dt, WW, WH, null); if (fx.dash.t <= 0) fx.dash = null; }
  else if (me.alive && fx.leap) { leapStep(fx.leap, me, dt); if (fx.leap.t <= 0) fx.leap = null; }
  else if (me.alive && !(fx.hib > 0)) {
    // Speed Boots make you quicker, carrying the giant bean slower (config.js, mp/modes.js)
    const meSnap = mp.snap && mp.snap.pl.find(isMe), ob = objectiveOf(mp.snap);
    me.speedMul = (meSnap && meSnap.pw & 1 ? POWERUPS[0].mult : 1) * (ob && ob.carrier === mp.myId ? MODES.bean.carrySpeed : 1);
    walk(me, dt, WW, WH); // (a hibernating Bear can't move)
    // jump pads and secret tunnels (world/maps.js)
    if (!(ob && ob.carrier === mp.myId) && !tryPads(me, fx)) tryTunnels(me, dt); // (no pads or tunnels with the bean: no shortcuts)
    if (fx.leap && fx.leap.pad) skillMoment('leap', me.x, me.y); // BOING!
  }
  if (me.alive) updateFacing(me, px, py, dt);
  me.up = fx.up = me.alive && !!standingOn(me.x, me.y); // on top of something? (world/maps.js)
  if (first) me.facing = fp.yaw; // (first person: your body faces where you look, for everyone else)
  player.x = me.x; player.y = me.y;
  if (fx.hib > 0) firing = false; // or shoot

  // the camera follows us; when we've been knocked out, the kill cam follows whoever got us
  if (mp.killCam && (mp.killCam.t -= dt) <= 0 || me.alive) mp.killCam = null;
  const kc = mp.killCam && mp.others.get(mp.killCam.by);
  const c = kc ? followCamera(kc.x, kc.y, WW, WH) : followCamera(me.x, me.y, WW, WH);
  mp.camX = c.x; mp.camY = c.y;

  // tell the host (every frame if we are the host, otherwise ~20 times a second)
  const inp = { t: 'in', x: r1(me.x), y: r1(me.y), aim: Math.round(aim * 100) / 100,
                fire: !!(firing && me.alive), gun: player.gun, tx: Math.round(tx), ty: Math.round(ty), sq: me.sq, sk: mp.skillSeq,
                vt: viewTime() }; // (the moment we're seeing: the host checks our shots against it)
  if (fx.leap) { inp.lx = Math.round(fx.leap.x1); inp.ly = Math.round(fx.leap.y1); } // where we'll land
  if (fx.leap && fx.leap.pad) inp.air = 1; // (off a jump pad: everyone sees us fly)
  if (mp.host) mp.host.input(mp.myId, inp);
  else {
    mp.sendT -= dt;
    if (mp.sendT <= 0) { mp.sendT = 1 / 20; net.send(inp); }
  }

  if (firing && me.alive && player.gas < shotCost(fx, GUNS[player.gun])) outOfGas(me.x, me.y);

  // visual-only projectiles and carrots (the host decides what they hit)
  markClimbers(obstacles, [...(me.alive ? [me] : []), ...[...mp.others.values()].filter(o => o.al)]); // (climbed cover doesn't block shots)
  updateBullets(dt);
  updateCarrots(dt);
  bullets = bullets.filter(b => b.life > 0);

  // smooth other players towards their reported positions
  for (const o of mp.others.values()) {
    const k = Math.min(1, dt * SMOOTH_RATE), ox = o.x, oy = o.y;
    o.x += (o.tx - o.x) * k;
    o.y += (o.ty - o.y) * k;
    updateFacing(o, ox, oy, dt);
  }
}
