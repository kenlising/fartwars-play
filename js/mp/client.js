// Multiplayer battle royale: what each player runs.
//
// You move yourself locally (instant), send your controls to the host ~20 times a
// second, and draw what the host reports. If you are the host, your own messages
// go straight into the match simulation (host.js) instead of over the network.
//
// Reuses the classic game's visuals: `bullets`, `clouds`, `foods`, `pickups`,
// particles and the HUD all work on the same globals, filled from the host's messages.
//
// SECURITY: everything that arrives from another player is untrusted. It is checked
// and cleaned (see "checking incoming data") before the game uses it, it is only
// ever drawn on the canvas as text (never as HTML), and hosts limit how fast each
// player can send messages.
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

// ---------- names ----------

const MP_NAME_KEY = 'fartwars-name';
function randomName() {
  const a = ['Gassy', 'Toot', 'Stinky', 'Windy', 'Beany', 'Puffy', 'Rumbly', 'Squeaky', 'Smelly', 'Fizzy'];
  const b = ['Bandit', 'Captain', 'Ninja', 'Wizard', 'Goblin', 'Pirate', 'Knight', 'Duck', 'Badger', 'Llama'];
  return a[Math.random() * a.length | 0] + ' ' + b[Math.random() * b.length | 0] + ' ' + (10 + Math.random() * 90 | 0);
}

// Letters (any language), digits, spaces and a little punctuation, max 16.
// Invisible and direction-changing characters are dropped, so names can't be used to spoof.
function cleanPlayerName(s) {
  return String(s || '').replace(/[^\p{L}\p{N} _\-!?.']/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}

let playerName = cleanPlayerName((() => { try { return localStorage.getItem(MP_NAME_KEY) || ''; } catch (e) { return ''; } })()) || randomName();

function changeName() {
  let n = null;
  try { n = prompt('Your name in multiplayer (up to 16 letters).\nTip: pick a nickname, not your real name.', playerName); } catch (e) {}
  if (n === null) return false;
  n = cleanPlayerName(n);
  if (!n) return false;
  playerName = n;
  try { localStorage.setItem(MP_NAME_KEY, n); } catch (e) {} // stays on this device only
  return true;
}

// Rename while in a room's lobby: tell the host (or rename ourselves if we are the host).
function changeNameInLobby() {
  if (!changeName()) return;
  if (mp.host) mp.host.rename(mp.myId, playerName);
  else net.send({ t: 'name', name: playerName });
  showToast('Name changed');
}

function showToast(text) { mp.toast = { text, t: 2 }; }

// ---------- invite links ----------

// A link like https://.../fartwars-play/#ABCDE opens the game ready to join room ABCDE.
let pendingCode = net.cleanCode(location.hash.slice(1));
if (pendingCode) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }

function inviteLink(code) {
  const base = insideClaude ? MULTIPLAYER.siteUrl : location.href.split('#')[0];
  return base + '#' + code;
}

function copyInvite(code) {
  const link = inviteLink(code);
  const fallback = () => { try { prompt('Copy this invite link:', link); } catch (e) {} };
  try {
    navigator.clipboard.writeText(link).then(() => showToast('Invite link copied!'), fallback);
  } catch (e) { fallback(); }
}

// Multiplayer needs direct browser connections, which Claude's page viewer blocks,
// so inside Claude we point people to the public site instead.
const insideClaude = !!window.claude;

function showSiteLink() {
  if (document.getElementById('mp-link')) return;
  const box = document.createElement('div');
  box.id = 'mp-link';
  box.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.75);z-index:10;font:16px system-ui,sans-serif;color:#eee;padding:16px';
  const card = document.createElement('div');
  card.style.cssText = 'background:#23262e;border-radius:12px;padding:20px;max-width:360px;text-align:center;line-height:1.5';
  const p = document.createElement('p');
  p.textContent = 'Multiplayer runs on the free Fart Wars site, where anyone can join without signing in.';
  const a = document.createElement('a');
  a.href = MULTIPLAYER.siteUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.textContent = 'Open multiplayer';
  a.style.cssText = 'display:inline-block;margin:8px 0;padding:10px 18px;border-radius:8px;background:#c9b04a;color:#111;font-weight:700;text-decoration:none';
  const url = document.createElement('p');
  url.textContent = MULTIPLAYER.siteUrl;
  url.style.cssText = 'font-size:13px;color:#aaa;user-select:all;word-break:break-all';
  const close = document.createElement('button');
  close.textContent = 'Back';
  close.style.cssText = 'margin-top:6px;padding:8px 16px;border-radius:8px;border:1px solid #555;background:transparent;color:#eee;font:inherit;cursor:pointer';
  close.onclick = () => box.remove();
  box.onclick = e => { if (e.target === box) box.remove(); };
  card.append(p, a, url, close);
  box.append(card);
  document.body.append(box);
}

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

// ---------- multiplayer menu (Quick play / Create room / Join room) ----------

function mpMenuLayout() {
  const w = Math.min(340, W - 40), h = 54, x = W / 2 - w / 2, gap = 12;
  const top = Math.max(120, H / 2 - 150);
  return {
    quick: { x, y: top, w, h },
    create: { x, y: top + (h + gap), w, h },
    join: { x, y: top + 2 * (h + gap), w, h },
    back: { x, y: top + 3 * (h + gap), w, h: 40 },
    name: { x, y: top + 3 * (h + gap) + 52, w, h: 30 },
    textY: top + 3 * (h + gap) + 96,
  };
}

function drawMpMenu() {
  applyViewTransform();
  ctx.fillStyle = '#121318'; ctx.fillRect(0, 0, W, H);
  drawSoundIndicator();
  const L = mpMenuLayout();
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px system-ui';
  ctx.font = `bold ${Math.min(40, 40 * (W - 40) / ctx.measureText('MULTIPLAYER').width)}px system-ui`;
  ctx.fillText('MULTIPLAYER', W / 2, L.quick.y - 70);

  drawMenuButton(L.quick, 'Quick play', 'Jump into a public battle with anyone', '#9be06a');
  drawMenuButton(L.create, 'Create room', `Get a code to share · up to ${MULTIPLAYER.maxPlayers} players`, '#d4dc5a');
  drawMenuButton(L.join, 'Join room', "Enter a friend's room code", '#c9b04a');
  ctx.strokeStyle = '#666'; ctx.lineWidth = 2; ctx.strokeRect(L.back.x, L.back.y, L.back.w, L.back.h);
  ctx.fillStyle = '#ccc'; ctx.font = 'bold 16px system-ui'; ctx.textBaseline = 'middle';
  ctx.fillText('Back', W / 2, L.back.y + L.back.h / 2);

  ctx.font = '15px system-ui'; ctx.fillStyle = '#ccc';
  ctx.fillText(`You are: ${playerName}  ✏️`, W / 2, L.name.y + L.name.h / 2);

  const lines = [
    'Online play connects you directly to the other players,',
    'so the host can see your IP address (rough location).',
    'Use a nickname, and play with people you trust.',
  ];
  ctx.font = '13px system-ui';
  const size = Math.min(13, 13 * (W - 40) / Math.max(...lines.map(l => ctx.measureText(l).width)));
  ctx.font = `${size}px system-ui`; ctx.fillStyle = '#999'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, L.textY + i * size * 1.5));
}

function mpMenuTap(x, y) {
  const L = mpMenuLayout();
  if (inside(x, y, L.quick)) mpStart({ type: 'quick' });
  else if (inside(x, y, L.create)) mpStart({ type: 'create' });
  else if (inside(x, y, L.join)) {
    let code = null;
    try { code = prompt('Enter the 5-character room code:'); } catch (e) {}
    if (code === null) return;
    const clean = net.cleanCode(code);
    if (clean) mpStart({ type: 'join', code: clean });
    else { mp.status = 'failed'; mp.statusText = 'That room code is not valid. Codes are 5 letters and numbers.'; state = 'mp'; }
  }
  else if (inside(x, y, L.back)) state = 'menu';
  else if (inside(x, y, L.name)) changeName();
  else if (inside(x, y, soundRect())) sfx.toggleMute();
}

// Main menu's Multiplayer button.
function openMultiplayer() {
  if (insideClaude) return showSiteLink();
  if (pendingCode) { const c = pendingCode; pendingCode = null; return mpStart({ type: 'join', code: c }); }
  state = 'mpmenu';
}

// ---------- joining and leaving ----------

function mpStart(mode) {
  hostClock.stop();
  state = 'mp';
  mp.mode = mode;
  resetTouch();
  mouse.down = false;
  bullets = []; clouds = []; foods = []; pickups = []; particles = []; rings = []; floaters = [];
  mp.others.clear(); mp.feed = []; mp.snap = null; mp.host = null; mp.myId = null; mp.toast = null; mp.kicked = false;
  mp.me = { x: MULTIPLAYER.world.w / 2, y: MULTIPLAYER.world.h / 2, alive: false, sq: -1, hp: PLAYER.maxHp, aim: 0 };
  player = { x: mp.me.x, y: mp.me.y, r: PLAYER.radius, hp: PLAYER.maxHp, gas: PLAYER.maxGas, gun: 0,
             owned: GUNS.map((g, i) => i === 0), cd: 0, hurt: 0, noGasCd: 0 };
  mp.status = 'connecting';
  mp.statusText = 'Connecting…';

  net.join(mode, { t: 'hello', name: playerName }, {
    status: text => { mp.statusText = text; },
    hosting: where => {
      mp.host = createHost(hostOut, { quick: where.quick });
      mp.myId = 'host';
      mp.host.addPlayer('host', playerName);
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
    mp.host.addPlayer(id, typeof d.name === 'string' ? d.name.slice(0, 64) : '');
    net.sendTo(id, { t: 'welcome', id });
  } else if (d.t === 'in') {
    mp.host.input(id, d); // host.js checks every field
  } else if (d.t === 'name') {
    if (typeof d.name === 'string') mp.host.rename(id, d.name.slice(0, 64));
  }
  // anything else is ignored
}

// Host only: the simulation's outgoing messages go to every player, and to ourselves.
function hostOut(toId, msg) {
  if (toId === null) { net.broadcast(msg); mpReceive(msg); }
  else if (toId === 'host') mpReceive(msg);
  else net.sendTo(toId, msg);
}

// ---------- checking incoming data (from the host) ----------
// A host could be modified to send anything, so every value is checked for type
// and range, lists are capped, and unknown fields are dropped.

const chk = {
  num: (v, lo, hi, d = 0) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d),
  int: (v, lo, hi, d = 0) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d),
  id: v => (typeof v === 'string' ? v.slice(0, 64) : ''),
  color: v => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : '#cccccc'),
  list: (v, max) => (Array.isArray(v) ? v.slice(0, max) : []),
};
const WX = v => chk.num(v, -300, MULTIPLAYER.world.w + 300);
const WY = v => chk.num(v, -300, MULTIPLAYER.world.h + 300);
const GUN = v => chk.int(v, 0, GUNS.length - 1);

function checkSnapshot(s) {
  return {
    ph: ['lobby', 'play', 'end'].includes(s.ph) ? s.ph : 'lobby',
    nx: chk.id(s.nx),
    tl: chk.num(s.tl, 0, 3600), et: chk.num(s.et, 0, 600), lt: chk.num(s.lt, -1, 600, -1),
    pl: chk.list(s.pl, MULTIPLAYER.maxPlayers + 2).filter(p => p && typeof p === 'object' && typeof p.id === 'string').map(p => ({
      id: chk.id(p.id), n: cleanPlayerName(p.n) || 'Farter', c: chk.color(p.c),
      x: WX(p.x), y: WY(p.y), a: chk.num(p.a, -7, 7),
      hp: chk.num(p.hp, 0, PLAYER.maxHp), gas: chk.num(p.gas, 0, PLAYER.maxGas), g: GUN(p.g),
      o: GUNS.map((g, i) => i === 0 || !!(Array.isArray(p.o) && p.o[i])),
      al: p.al ? 1 : 0, rt: chk.num(p.rt, 0, 60), pr: p.pr ? 1 : 0,
      s: chk.num(p.s, 0, 1e6), k: chk.int(p.k, 0, 1e6), d: chk.int(p.d, 0, 1e6), sq: chk.int(p.sq, 0, 1e9),
    })),
    fd: chk.list(s.fd, 60).filter(Array.isArray).map(f => [WX(f[0]), WY(f[1]), chk.int(f[2], 0, FOODS.length - 1)]),
    gn: chk.list(s.gn, 20).filter(Array.isArray).map(g => [WX(g[0]), WY(g[1]), chk.int(g[2], 1, GUNS.length - 1, 1)]),
  };
}

const checkPuffs = v => chk.list(v, 40).filter(Array.isArray).map(p => [WX(p[0]), WY(p[1]), chk.num(p[2], 1, 200, 30)]);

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
      if (p.al && me.alive && p.hp < me.hp && s.ph === 'play') { player.hurt = 0.2; addShake(8); sfx.hurt(); }
      me.alive = !!p.al; me.hp = p.hp;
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
  return x > mp.camX - 100 && x < mp.camX + W + 100 && y > mp.camY - 100 && y < mp.camY + H + 100;
}

function onEvent(e) {
  const mine = e.p === mp.myId;
  switch (e.k) {
    case 'shot': {
      const g = GUNS[GUN(e.g)];
      const list = chk.list(e.b, 16).filter(Array.isArray);
      for (const b of list) {
        bullets.push({ id: chk.num(b[0], 0, 1e12), x: WX(b[1]), y: WY(b[2]), vx: chk.num(b[3], -3000, 3000), vy: chk.num(b[4], -3000, 3000),
                       life: chk.num(b[5], 0, 3), color: g.color, rocket: g.rocket || null, hit: new Set() });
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
      bullets = bullets.filter(b => b.id !== e.b);
      const x = WX(e.x), y = WY(e.y);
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
      }
      break;
    }
    case 'kill': {
      const killer = chk.id(e.killer), victim = chk.id(e.victim);
      const assists = chk.list(e.assists, 20).map(chk.id);
      mp.feed.unshift({ killer: nameOf(killer), victim: nameOf(victim), t: 5 });
      mp.feed.length = Math.min(mp.feed.length, 4);
      const x = WX(e.x), y = WY(e.y);
      burst(x, y, '#4fc3f7', 30, 300);
      if (onScreen(x, y)) sfx.splat();
      if (victim === mp.myId) { mp.killedBy = nameOf(killer); sfx.death(); }
      if (killer === mp.myId) addFloater(mp.me.x, mp.me.y - 34, `Farted out ${nameOf(victim)}! +${MULTIPLAYER.killPoints}`, '#ffe082');
      else if (assists.includes(mp.myId)) addFloater(mp.me.x, mp.me.y - 34, `Assist! +${MULTIPLAYER.assistPoints}`, '#c8e65a');
      break;
    }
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

// ---------- every frame ----------

function mpUpdate(dt) {
  updateEffects(dt);
  updateClouds(dt);
  player.hurt -= dt;
  player.noGasCd -= dt;
  for (const f of mp.feed) f.t -= dt;
  mp.feed = mp.feed.filter(f => f.t > 0);
  if (mp.toast && (mp.toast.t -= dt) <= 0) mp.toast = null;

  if (mp.status !== 'playing') return; // (reconnecting after a host leaves runs on a timer, see hostLost)

  const me = mp.me;
  const WW = MULTIPLAYER.world.w, WH = MULTIPLAYER.world.h;

  // move ourselves
  if (me.alive) {
    const m = moveInput();
    me.x = clamp(me.x + m.x * PLAYER.speed * dt, PLAYER.radius, WW - PLAYER.radius);
    me.y = clamp(me.y + m.y * PLAYER.speed * dt, PLAYER.radius, WH - PLAYER.radius);
  }
  player.x = me.x; player.y = me.y;

  // camera follows us (centred if the arena is smaller than the screen)
  mp.camX = WW <= W ? (WW - W) / 2 : clamp(me.x - W / 2, -30, WW - W + 30);
  mp.camY = WH <= H ? (WH - H) / 2 : clamp(me.y - H / 2, -30, WH - H + 30);

  // aim and trigger: right thumbstick on touch screens, otherwise the mouse
  let aim, tx, ty, firing;
  const s = stickVector(touch.aim);
  if (touch.aim) {
    aim = s.mag > 0 ? Math.atan2(s.y, s.x) : (me.aim || 0);
    const dist = 80 + s.mag * 420;
    tx = me.x + Math.cos(aim) * dist; ty = me.y + Math.sin(aim) * dist;
    firing = s.mag > 0;
  } else {
    tx = mouse.x + mp.camX; ty = mouse.y + mp.camY;
    aim = Math.atan2(ty - me.y, tx - me.x);
    firing = mouse.down || keys[' '];
  }
  me.aim = aim;
  for (let i = 0; i < GUNS.length; i++) if (keys[String(i + 1)] && player.owned[i]) player.gun = i;

  // tell the host (every frame if we are the host, otherwise ~20 times a second)
  const inp = { t: 'in', x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, aim: Math.round(aim * 100) / 100,
                fire: !!(firing && me.alive), gun: player.gun, tx: Math.round(tx), ty: Math.round(ty), sq: me.sq };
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

  // visual-only projectiles (the host decides what they hit)
  updateBullets(dt);
  bullets = bullets.filter(b => b.life > 0);

  // smooth other players towards their reported positions
  for (const o of mp.others.values()) {
    const k = Math.min(1, dt * 12);
    o.x += (o.tx - o.x) * k;
    o.y += (o.ty - o.y) * k;
  }
}

// ---------- drawing ----------

function mpDraw() {
  if (state === 'mpmenu') return drawMpMenu();
  applyViewTransform();
  ctx.fillStyle = '#121318';
  ctx.fillRect(0, 0, W, H);

  if (mp.status === 'playing' && mp.snap) {
    ctx.save();
    ctx.translate(-mp.camX + (Math.random() - 0.5) * shake, -mp.camY + (Math.random() - 0.5) * shake);
    drawArena();
    drawFood();
    drawPickups();
    drawBullets();
    drawMpPlayers();
    drawClouds();
    drawParticles();
    drawFloaters();
    ctx.restore();
    drawMpHud();
  } else {
    drawMpStatus();
  }
  if (mp.toast) {
    ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(mp.toast.text).width + 30;
    ctx.globalAlpha = Math.min(1, mp.toast.t * 2);
    ctx.fillStyle = '#000c'; ctx.fillRect(W / 2 - w / 2, H - 140, w, 36);
    ctx.fillStyle = '#c8e65a'; ctx.fillText(mp.toast.text, W / 2, H - 122);
    ctx.globalAlpha = 1;
  }
}

function drawArena() {
  const WW = MULTIPLAYER.world.w, WH = MULTIPLAYER.world.h;
  ctx.fillStyle = '#1b1d23';
  ctx.fillRect(0, 0, WW, WH);
  ctx.strokeStyle = '#23262e';
  ctx.lineWidth = 1;
  const x0 = Math.max(0, Math.floor(mp.camX / 50) * 50), x1 = Math.min(WW, mp.camX + W + 50);
  const y0 = Math.max(0, Math.floor(mp.camY / 50) * 50), y1 = Math.min(WH, mp.camY + H + 50);
  for (let x = x0; x <= x1; x += 50) { ctx.beginPath(); ctx.moveTo(x, Math.max(0, y0)); ctx.lineTo(x, y1); ctx.stroke(); }
  for (let y = y0; y <= y1; y += 50) { ctx.beginPath(); ctx.moveTo(Math.max(0, x0), y); ctx.lineTo(x1, y); ctx.stroke(); }
  ctx.strokeStyle = '#c9b04a';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, WW, WH);
}

function drawMpPlayers() {
  const list = [...mp.others.values()];
  const meSnap = mp.snap.pl.find(p => p.id === mp.myId);
  if (meSnap) list.push({ ...meSnap, x: mp.me.x, y: mp.me.y, a: mp.me.aim, al: mp.me.alive ? 1 : 0, isMe: true, g: player.gun });
  const blink = (performance.now() / 120 | 0) % 2;

  for (const p of list) {
    if (!p.al) continue;
    ctx.globalAlpha = p.pr && blink ? 0.45 : 1; // spawn protection: flicker
    const g = GUNS[p.g] || GUNS[0];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a || 0);
    if (g.rocket) {
      ctx.fillStyle = '#5a4a30'; ctx.fillRect(-6, -7, 40, 14);
      ctx.fillStyle = g.color;   ctx.fillRect(30, -9, 8, 18);
    } else {
      ctx.fillStyle = '#555';    ctx.fillRect(4, -4, 22, 8);
      ctx.fillStyle = g.color;   ctx.fillRect(22, -5, 6, 10);
    }
    ctx.fillStyle = p.isMe && player.hurt > 0 ? '#fff' : p.c;
    ctx.beginPath(); ctx.arc(0, 0, PLAYER.radius, 0, Math.PI * 2); ctx.fill();
    if (p.isMe) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
    ctx.restore();

    // name and health above the player
    ctx.globalAlpha = 1;
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#000';
    ctx.fillText(p.isMe ? 'You' : p.n, p.x + 1, p.y - 25);
    ctx.fillStyle = p.isMe ? '#fff' : p.c;
    ctx.fillText(p.isMe ? 'You' : p.n, p.x, p.y - 26);
    ctx.fillStyle = '#000a';
    ctx.fillRect(p.x - 18, p.y - 24, 36, 4);
    ctx.fillStyle = p.hp > 30 ? '#2ecc71' : '#e74c3c';
    ctx.fillRect(p.x - 18, p.y - 24, 36 * Math.max(0, p.hp) / PLAYER.maxHp, 4);
  }
  ctx.globalAlpha = 1;
}

const fmtPts = s => (Number.isInteger(s) ? String(s) : s.toFixed(1));

function ranking() {
  return [...mp.snap.pl].sort((a, b) => b.s - a.s || b.k - a.k || a.d - b.d);
}

function leaveRect() {
  return { x: W - 150, y: 44, w: 140, h: 30 };
}

function placeName() {
  const w = net.where;
  if (!w) return '';
  return w.quick ? `Quick play · arena ${w.arena}` : `Room ${w.code}`;
}

function drawMpHud() {
  const s = mp.snap;
  const me = s.pl.find(p => p.id === mp.myId);
  if (s.ph === 'end') return drawResults();

  drawSoundIndicator();
  const lr = leaveRect();
  ctx.font = '15px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#aaa';
  ctx.fillText(touchMode ? '✕ Leave' : '✕ Leave (Esc)', lr.x + lr.w - 10, lr.y + lr.h / 2);

  drawHealthBar();
  if (me) {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px system-ui';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(s.ph === 'lobby' ? 'Lobby: practice (no damage)' : `${fmtPts(me.s)} pts   ${me.k} kills   ${me.d} deaths`, 20, 48);
  }
  drawWeaponSlots();
  drawGasGauge();
  drawTouchControls();

  if (s.ph === 'lobby') return drawLobby();

  // clock
  const t = Math.ceil(s.tl), mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
  ctx.font = 'bold 28px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = t <= 30 && (performance.now() / 400 | 0) % 2 ? '#ff5252' : '#fff';
  ctx.fillText(`${mm}:${ss}`, W / 2, 14);

  // kill feed
  ctx.font = '14px system-ui';
  mp.feed.forEach((f, i) => {
    ctx.globalAlpha = Math.min(1, f.t);
    ctx.fillStyle = '#ddd';
    ctx.fillText(`${f.killer} 💨 ${f.victim}`, W / 2, 50 + i * 20);
  });
  ctx.globalAlpha = 1;

  // scoreboard (top 6)
  const rows = ranking().slice(0, 6);
  const x = W - 210, y0 = touchMode ? 130 : 84;
  ctx.fillStyle = '#000a';
  ctx.fillRect(x, y0, 200, 24 + rows.length * 20);
  ctx.font = 'bold 13px system-ui'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#c9b04a'; ctx.textAlign = 'left';
  ctx.fillText(`${placeName()} · ${s.pl.length}`, x + 8, y0 + 5, 184);
  rows.forEach((p, i) => {
    const yy = y0 + 24 + i * 20;
    ctx.fillStyle = p.id === mp.myId ? '#fff' : p.c;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${p.id === mp.myId ? 'You' : p.n}`, x + 8, yy, 150);
    ctx.textAlign = 'right';
    ctx.fillText(fmtPts(p.s), x + 192, yy);
  });

  // dead: respawn countdown
  if (me && !me.al) {
    ctx.fillStyle = '#000a'; ctx.fillRect(0, H / 2 - 60, W, 110);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.font = 'bold 30px system-ui';
    ctx.fillText(`Farted out${mp.killedBy ? ' by ' + mp.killedBy : ''}!`, W / 2, H / 2 - 45, W - 20);
    ctx.font = '18px system-ui';
    ctx.fillText(`Respawning in ${Math.max(1, Math.ceil(me.rt))}…`, W / 2, H / 2 + 5);
  }
}

// ---------- the room lobby ----------

function lobbyLayout() {
  const s = mp.snap;
  const w = Math.min(380, W - 32), x = W / 2 - w / 2;
  const y = touchMode ? 135 : 90;
  const listH = s.pl.length * 22;
  const btnY = y + 74 + listH + 8;
  const room = net.where && !net.where.quick;
  const half = (w - 30) / 2;
  return {
    panel: { x, y, w, h: btnY - y + (room && mp.host ? 104 : 58) },
    listY: y + 74,
    name: { x: x + 10, y: btnY, w: room ? half : w - 20, h: 40 },
    invite: room ? { x: x + 20 + half, y: btnY, w: half, h: 40 } : null,
    start: room && mp.host ? { x: x + 10, y: btnY + 50, w: w - 20, h: 44 } : null,
  };
}

function drawButton(r, label, color, enabled = true) {
  ctx.globalAlpha = enabled ? 1 : 0.4;
  ctx.fillStyle = color; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = '#111'; ctx.font = 'bold 15px system-ui';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2, r.w - 10);
  ctx.globalAlpha = 1;
}

function drawLobby() {
  const s = mp.snap, L = lobbyLayout(), P = L.panel;
  const room = net.where && !net.where.quick;
  const enough = s.pl.length >= MULTIPLAYER.minPlayersToStart;
  ctx.fillStyle = '#000c'; ctx.fillRect(P.x, P.y, P.w, P.h);
  ctx.strokeStyle = '#c9b04a'; ctx.lineWidth = 2; ctx.strokeRect(P.x, P.y, P.w, P.h);

  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui';
  ctx.fillText(placeName(), W / 2, P.y + 12, P.w - 20);
  ctx.font = '14px system-ui'; ctx.fillStyle = '#c8e65a';
  let sub;
  if (room) sub = mp.host ? (enough ? 'Press Start when everyone is in' : 'Share the code or invite link with friends')
                          : 'Waiting for the host to start…';
  else sub = s.lt >= 0 ? `Match starts in ${Math.ceil(s.lt)}…` : `Waiting for ${MULTIPLAYER.minPlayersToStart}+ players…`;
  ctx.fillText(sub, W / 2, P.y + 44, P.w - 20);

  // players
  ctx.font = '15px system-ui'; ctx.textAlign = 'left';
  s.pl.forEach((p, i) => {
    const yy = L.listY + i * 22;
    ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(P.x + 22, yy + 9, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.id === mp.myId ? '#fff' : '#ddd';
    const tags = (p.id === mp.myId ? ' (you)' : '') + (p.id === 'host' ? '  👑 host' : '');
    ctx.fillText(p.n + tags, P.x + 36, yy, P.w - 50);
  });
  ctx.textAlign = 'right'; ctx.fillStyle = '#999'; ctx.font = '13px system-ui';
  ctx.fillText(`${s.pl.length}/${MULTIPLAYER.maxPlayers}`, P.x + P.w - 12, L.listY - 20);

  drawButton(L.name, '✏️ Change name', '#d4dc5a');
  if (L.invite) drawButton(L.invite, '🔗 Copy invite link', '#9be06a');
  if (L.start) drawButton(L.start, enough ? '▶ Start match' : `Need ${MULTIPLAYER.minPlayersToStart}+ players to start`, '#c9b04a', enough);
}

// End of match: winner and final standings (drawn instead of the normal HUD).
function drawResults() {
  const s = mp.snap;
  const rows = ranking();
  ctx.fillStyle = '#000d'; ctx.fillRect(0, 0, W, H);
  drawSoundIndicator();
  const y0 = Math.max(30, H / 2 - 230);

  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px system-ui';
  ctx.font = `bold ${Math.min(44, 44 * (W - 40) / ctx.measureText('MATCH OVER').width)}px system-ui`;
  ctx.fillText('MATCH OVER', W / 2, y0);

  const top = rows[0];
  if (!top) return;
  const tied = rows[1] && rows[1].s === top.s;
  const winner = tied ? `It's a tie at ${fmtPts(top.s)} points!`
    : `🏆 ${top.id === mp.myId ? 'You win' : top.n + ' wins'} with ${fmtPts(top.s)} points!`;
  ctx.font = 'bold 22px system-ui';
  ctx.font = `bold ${Math.min(22, 22 * (W - 40) / Math.max(1, ctx.measureText(winner).width))}px system-ui`;
  ctx.fillStyle = '#ffe082';
  ctx.fillText(winner, W / 2, y0 + 60);

  // table: name on the left, three number columns on the right
  const colW = Math.min(420, W - 40), x = W / 2 - colW / 2, right = x + colW;
  const cols = [['Kills', right - 120, p => p.k], ['Deaths', right - 60, p => p.d], ['Points', right, p => fmtPts(p.s)]];
  let yy = y0 + 110;
  ctx.font = 'bold 14px system-ui'; ctx.fillStyle = '#aaa';
  ctx.textAlign = 'left'; ctx.fillText('Player', x, yy);
  ctx.textAlign = 'right'; for (const [label, cx] of cols) ctx.fillText(label, cx, yy);
  ctx.font = '16px system-ui';
  for (const [i, p] of rows.slice(0, MULTIPLAYER.maxPlayers).entries()) {
    yy += 26;
    ctx.fillStyle = p.id === mp.myId ? '#fff' : p.c;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${p.id === mp.myId ? 'You' : p.n}`, x, yy, colW - 170); // squeeze long names
    ctx.textAlign = 'right';
    for (const [, cx, val] of cols) ctx.fillText(String(val(p)), cx, yy);
  }
  ctx.textAlign = 'center'; ctx.fillStyle = '#c8e65a'; ctx.font = '16px system-ui';
  ctx.fillText(`Back to the lobby in ${Math.max(1, Math.ceil(s.et))}…`, W / 2, yy + 46);
}

function drawMpStatus() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.font = 'bold 28px system-ui';
  const title = mp.status === 'failed' ? 'Could not connect' : 'Multiplayer';
  ctx.fillText(title, W / 2, H / 2 - 50);
  ctx.font = '17px system-ui'; ctx.fillStyle = '#ccc';
  const text = mp.statusText || 'Connecting…';
  ctx.font = `${Math.min(17, 17 * (W - 40) / Math.max(1, ctx.measureText(text).width))}px system-ui`;
  ctx.fillText(text, W / 2, H / 2);
  ctx.font = '15px system-ui'; ctx.fillStyle = '#888';
  ctx.fillText(touchMode ? 'Tap to go back' : 'Click or press Esc to go back', W / 2, H / 2 + 45);
}

// Taps/clicks while in multiplayer. Returns true if used.
function mpTap(x, y) {
  if (mp.status !== 'playing') { mpLeave(); return true; }
  if (!mp.snap) return true;
  if (mp.snap.ph === 'end') return true;
  if (inside(x, y, leaveRect())) { mpLeave(); return true; }
  if (mp.snap.ph === 'lobby') {
    const L = lobbyLayout();
    if (inside(x, y, L.name)) { changeNameInLobby(); return true; }
    if (L.invite && inside(x, y, L.invite)) { copyInvite(net.where.code); return true; }
    if (L.start && inside(x, y, L.start)) { if (!mp.host.startMatch()) showToast(`Need ${MULTIPLAYER.minPlayersToStart}+ players to start`); return true; }
  }
  return hudTap(x, y);
}
