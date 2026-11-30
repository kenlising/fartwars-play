// Multiplayer battle royale: what each player runs.
//
// You move yourself locally (instant), send your controls to the host ~20 times a
// second, and draw what the host reports. If you are the host, your own messages
// go straight into the match simulation (host.js) instead of over the network.
//
// Reuses the classic game's visuals: `bullets`, `clouds`, `foods`, `pickups`,
// particles and the HUD all work on the same globals, filled from the host's messages.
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

function mpStart(mode) {
  hostClock.stop();
  state = 'mp';
  mp.mode = mode;
  resetTouch();
  mouse.down = false;
  bullets = []; clouds = []; foods = []; pickups = []; particles = []; rings = []; floaters = [];
  resetFeel();
  mp.others.clear(); mp.feed = []; mp.snap = null; mp.host = null; mp.myId = null; mp.toast = null; mp.kicked = false;
  mp.me = { x: MULTIPLAYER.world.w / 2, y: MULTIPLAYER.world.h / 2, alive: false, sq: -1, hp: PLAYER.maxHp, aim: 0, fx: newFx() };
  carrots = [];
  player = { x: mp.me.x, y: mp.me.y, r: PLAYER.radius, hp: PLAYER.maxHp, gas: PLAYER.maxGas, gun: 0,
             owned: GUNS.map((g, i) => i === 0), cd: 0, hurt: 0, noGasCd: 0, skillCd: 0 };
  mp.skillSeq = 0; // how many times we've used our skill (sent to the host with our controls)
  skillPressed = false;
  mp.status = 'connecting';
  mp.statusText = 'Connecting…';

  net.join(mode, { t: 'hello', name: playerName, an: myAnimal }, {
    status: text => { mp.statusText = text; },
    hosting: where => {
      mp.host = createHost(hostOut, { quick: where.quick });
      mp.myId = 'host';
      mp.host.addPlayer('host', playerName, myAnimal);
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
  state = 'mpmenu';
  resetTouch();
  bullets = []; clouds = []; foods = []; pickups = [];
}

addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (state === 'mp') mpLeave();
  else if (state === 'mpmenu') state = 'menu';
});

// ---------- every frame ----------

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
  const ta = touchAim(me.x, me.y, [...mp.others.values()].filter(o => o.al && !(o.fx & FX_BITS.sneak)), GUNS[player.gun].speed);
  if (ta) {
    tx = ta.x; ty = ta.y;
    aim = Math.atan2(ty - me.y, tx - me.x);
    firing = true;
  } else if (touchMode) { // fire stick let go: keep facing the same way
    aim = me.aim || 0;
    tx = me.x + Math.cos(aim) * 300; ty = me.y + Math.sin(aim) * 300;
    firing = false;
  } else {
    tx = mouse.x / viewZoom() + mp.camX; ty = mouse.y / viewZoom() + mp.camY;
    aim = Math.atan2(ty - me.y, tx - me.x);
    firing = mouse.down || keys[' '];
  }
  me.aim = aim;
  for (let i = 0; i < GUNS.length; i++) if (keys[String(i + 1)] && player.owned[i]) player.gun = i;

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
    }
  }

  // move ourselves (and turn to face the way we go)
  const px = me.x, py = me.y;
  if (me.alive && fx.dash) { dashStep(fx.dash, me, sk, dt, WW, WH, null); if (fx.dash.t <= 0) fx.dash = null; }
  else if (me.alive && fx.leap) { leapStep(fx.leap, me, dt); if (fx.leap.t <= 0) fx.leap = null; }
  else if (me.alive && !(fx.hib > 0)) { // (a hibernating Bear can't move)
    const m = moveInput();
    me.x = clamp(me.x + m.x * PLAYER.speed * dt, PLAYER.radius, WW - PLAYER.radius);
    me.y = clamp(me.y + m.y * PLAYER.speed * dt, PLAYER.radius, WH - PLAYER.radius);
  }
  if (me.alive) updateFacing(me, px, py, dt);
  player.x = me.x; player.y = me.y;
  if (fx.hib > 0) firing = false; // or shoot

  // camera follows us (centred if the arena is smaller than the screen)
  const vw = viewW(), vh = viewH(); // the part of the arena on screen (less when zoomed in)
  mp.camX = WW <= vw ? (WW - vw) / 2 : clamp(me.x - vw / 2, -30, WW - vw + 30);
  mp.camY = WH <= vh ? (WH - vh) / 2 : clamp(me.y - vh / 2, -30, WH - vh + 30);

  // tell the host (every frame if we are the host, otherwise ~20 times a second)
  const inp = { t: 'in', x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, aim: Math.round(aim * 100) / 100,
                fire: !!(firing && me.alive), gun: player.gun, tx: Math.round(tx), ty: Math.round(ty), sq: me.sq, sk: mp.skillSeq };
  if (fx.leap) { inp.lx = Math.round(fx.leap.x1); inp.ly = Math.round(fx.leap.y1); } // where we'll land
  if (mp.host) mp.host.input(mp.myId, inp);
  else {
    mp.sendT -= dt;
    if (mp.sendT <= 0) { mp.sendT = 1 / 20; net.send(inp); }
  }

  // out of gas warning
  if (firing && me.alive && player.gas < GUNS[player.gun].cost && player.noGasCd <= 0) {
    addFloater(me.x, me.y - 30, 'OUT OF GAS! Eat something!', '#ff8a65');
    sfx.empty();
    player.noGasCd = 1;
  }

  // visual-only projectiles and carrots (the host decides what they hit)
  updateBullets(dt);
  updateCarrots(dt);
  bullets = bullets.filter(b => b.life > 0);

  // smooth other players towards their reported positions
  for (const o of mp.others.values()) {
    const k = Math.min(1, dt * 12), ox = o.x, oy = o.y;
    o.x += (o.tx - o.x) * k;
    o.y += (o.ty - o.y) * k;
    updateFacing(o, ox, oy, dt);
  }
}
