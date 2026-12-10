// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Maps: the look of each arena and the obstacles in it, for Classic and multiplayer, 2D and 3D.
//
// Obstacles block walking and shots (gas clouds drift over them, and a leaping Frog or a thrown
// carrot sails over), so you can hide behind them and pop out to shoot. Red gas barrels blow up
// when shot (BARREL in config.js), wooden crates break after enough hits (CRATE), and both come
// back a while later, so cover keeps changing.
// Jump pads fling you across the map (over cover), and secret tunnels take you from one end
// of the map to the other (PADS, TUNNELS).
//
// Positions are fractions of the arena (0..1), so one layout fits both Classic's arena and the
// bigger multiplayer one; sizes are in arena units, so a crate is the same size in both.
// The middle is kept clear: it's where Classic starts you.
//   box:    { k: kind, x, y, w, h }      circle: { k: kind, x, y, r }

// climb: low enough to climb onto (walk into it and you go up on top: see `standingOn` below)
const OBSTACLE_KINDS = {
  //          2D/3D colours                               height in 3D
  crate:   { color: '#b07a3e', dark: '#7a5226',             h: 56, climb: true },
  hay:     { color: '#e2c165', dark: '#b8963c',             h: 46, climb: true },
  rock:    { color: '#9a9a92', dark: '#6e6e66',             h: 50, climb: true },
  wall:    { color: '#a8a39a', dark: '#77726a',             h: 62 },
  barrel:  { color: '#c0392b', dark: '#7d241b',             h: 44, boom: true },
  pine:    { color: '#2f7a3c', dark: '#5a3a22',             h: 150 },
  ice:     { color: '#bfe6ff', dark: '#86b8da',             h: 52, climb: true },
  snowman: { color: '#f7fbff', dark: '#c9d6e2',             h: 70 },
  cactus:  { color: '#4f9a4a', dark: '#336b30',             h: 80 },
  metal:   { color: '#7f8c99', dark: '#55606b',             h: 60, climb: true },
  // a wide raised platform to stand on (hay loft, rock ledge, snowy stage, catwalk: the colours
  // come from the map's theme), with steps up the front
  platform: { color: '#a0703f', dark: '#6e4a28',           h: 36, climb: true, platform: true },
};

// Each map's look. floor/grid/border: the 2D arena. The rest: the 3D world (sky and fog,
// mown ground in two stripes, the fields around it, trees and bushes, flowers or not).
const THEMES = {
  grass:   { platform: ['#a8774a', '#6e4a28'], floor: '#1b1d23', grid: '#23262e', border: '#c9b04a', sky: '#a9dcff', groundA: '#7cc25a', groundB: '#72b752',
             fleckA: '#68a94a', fleckB: '#8ccd68', fields: '#86b85c', trunk: '#7a5233', crown: '#3f8f3c', crown2: '#4ea347', bush: '#5aa84a', flowers: true },
  farm:    { platform: ['#9c6b3a', '#5e3e22'], floor: '#1d261c', grid: '#26301f', border: '#c9b04a', sky: '#b4e0ff', groundA: '#86c45e', groundB: '#7ab955',
             fleckA: '#6aa84a', fleckB: '#97d470', fields: '#90bf62', trunk: '#7a5233', crown: '#3f8f3c', crown2: '#57a84a', bush: '#5aa84a', flowers: true },
  desert:  { platform: ['#c9a070', '#8c6a42'], floor: '#2a2419', grid: '#342c1f', border: '#d9a441', sky: '#f7dcaa', groundA: '#e3c27f', groundB: '#d9b674',
             fleckA: '#c9a35f', fleckB: '#efd49a', fields: '#d8b878', trunk: '#8a6a3a', crown: '#5c9a48', crown2: '#6faa52', bush: '#a58a52', flowers: false },
  snow:    { platform: ['#d8e8f4', '#9fb8cc'], floor: '#232a33', grid: '#2c3540', border: '#9fc3ff', sky: '#dce8f4', groundA: '#f4f8fc', groundB: '#e6eef6',
             fleckA: '#d6e2ee', fleckB: '#ffffff', fields: '#eef3f8', trunk: '#5a3a22', crown: '#2f6b3c', crown2: '#3d7d48', bush: '#dfe8f0', flowers: false },
  factory: { platform: ['#7c8794', '#4e5864'], floor: '#202226', grid: '#2a2d33', border: '#e07b39', sky: '#d4c2ad', groundA: '#9a9a98', groundB: '#8f8f8d',
             fleckA: '#7f7f7d', fleckB: '#acacaa', fields: '#7d7b76', trunk: '#5e4a36', crown: '#55604a', crown2: '#66705a', bush: '#6b6f60', flowers: false },
};

// pads: [x, y, tx, ty] a jump pad at (x, y) flinging you to (tx, ty)   tunnels: [x1, y1, x2, y2] its two ends
const MAPS = [
  { id: 'field', name: 'Open Field', theme: 'grass', // no cover, just a wooden deck in two corners to climb
    obstacles: [{ k: 'platform', x: 0.15, y: 0.85, w: 180, h: 100 }, { k: 'platform', x: 0.85, y: 0.15, w: 180, h: 100 }],
    pads: [[0.2, 0.5, 0.55, 0.18], [0.8, 0.5, 0.45, 0.82]], tunnels: [[0.06, 0.08, 0.94, 0.92]] },
  { id: 'barnyard', name: 'Barnyard', theme: 'farm',
    pads: [[0.06, 0.5, 0.3, 0.1], [0.94, 0.5, 0.7, 0.9]], tunnels: [[0.25, 0.06, 0.75, 0.94]], obstacles: [
    { k: 'platform', x: 0.5, y: 0.08, w: 200, h: 90 }, { k: 'platform', x: 0.5, y: 0.92, w: 200, h: 90 }, // hay lofts
    { k: 'crate', x: 0.25, y: 0.25, w: 70, h: 70 }, { k: 'crate', x: 0.75, y: 0.25, w: 70, h: 70 },
    { k: 'crate', x: 0.25, y: 0.75, w: 70, h: 70 }, { k: 'crate', x: 0.75, y: 0.75, w: 70, h: 70 },
    { k: 'hay', x: 0.5, y: 0.17, r: 36 }, { k: 'hay', x: 0.5, y: 0.83, r: 36 },
    { k: 'hay', x: 0.13, y: 0.5, r: 36 }, { k: 'hay', x: 0.87, y: 0.5, r: 36 },
    { k: 'wall', x: 0.5, y: 0.33, w: 220, h: 24 }, { k: 'wall', x: 0.5, y: 0.67, w: 220, h: 24 },
    { k: 'crate', x: 0.33, y: 0.5, w: 44, h: 120 }, { k: 'crate', x: 0.67, y: 0.5, w: 44, h: 120 },
    { k: 'barrel', x: 0.38, y: 0.2, r: 18 }, { k: 'barrel', x: 0.62, y: 0.8, r: 18 },
    { k: 'barrel', x: 0.1, y: 0.14, r: 18 }, { k: 'barrel', x: 0.9, y: 0.86, r: 18 },
  ] },
  { id: 'canyon', name: 'Desert Canyon', theme: 'desert', // (the pads fling you over the canyon walls)
    pads: [[0.2, 0.38, 0.42, 0.42], [0.8, 0.62, 0.58, 0.58]], tunnels: [[0.06, 0.94, 0.94, 0.06]], obstacles: [
    { k: 'platform', x: 0.5, y: 0.2, w: 200, h: 110 }, { k: 'platform', x: 0.5, y: 0.8, w: 200, h: 110 }, // rock ledges
    { k: 'wall', x: 0.3, y: 0.38, w: 28, h: 260 }, { k: 'wall', x: 0.7, y: 0.62, w: 28, h: 260 },
    { k: 'rock', x: 0.18, y: 0.2, r: 58 }, { k: 'rock', x: 0.82, y: 0.8, r: 58 },
    { k: 'rock', x: 0.6, y: 0.2, r: 44 }, { k: 'rock', x: 0.4, y: 0.8, r: 44 },
    { k: 'rock', x: 0.88, y: 0.3, r: 36 }, { k: 'rock', x: 0.12, y: 0.7, r: 36 },
    { k: 'cactus', x: 0.45, y: 0.3, r: 15 }, { k: 'cactus', x: 0.55, y: 0.7, r: 15 },
    { k: 'cactus', x: 0.2, y: 0.5, r: 15 }, { k: 'cactus', x: 0.8, y: 0.5, r: 15 },
    { k: 'barrel', x: 0.32, y: 0.75, r: 18 }, { k: 'barrel', x: 0.68, y: 0.25, r: 18 }, { k: 'barrel', x: 0.5, y: 0.08, r: 18 },
  ] },
  { id: 'pines', name: 'Snowy Pines', theme: 'snow',
    pads: [[0.08, 0.28, 0.4, 0.13], [0.92, 0.72, 0.6, 0.87]], tunnels: [[0.05, 0.5, 0.95, 0.5]], obstacles: [
    { k: 'platform', x: 0.27, y: 0.27, w: 200, h: 110 }, { k: 'platform', x: 0.73, y: 0.73, w: 200, h: 110 }, // snowy stages
    ...[[0.15, 0.18], [0.3, 0.12], [0.7, 0.14], [0.86, 0.22], [0.12, 0.42], [0.88, 0.58], [0.14, 0.82],
        [0.32, 0.88], [0.68, 0.86], [0.85, 0.8], [0.4, 0.3], [0.6, 0.7]].map(([x, y]) => ({ k: 'pine', x, y, r: 22 })),
    { k: 'ice', x: 0.5, y: 0.28, w: 120, h: 40 }, { k: 'ice', x: 0.5, y: 0.72, w: 120, h: 40 },
    { k: 'ice', x: 0.27, y: 0.55, w: 40, h: 110 }, { k: 'ice', x: 0.73, y: 0.45, w: 40, h: 110 },
    { k: 'snowman', x: 0.62, y: 0.38, r: 26 }, { k: 'snowman', x: 0.38, y: 0.62, r: 26 },
    { k: 'barrel', x: 0.5, y: 0.12, r: 18 }, { k: 'barrel', x: 0.5, y: 0.88, r: 18 },
  ] },
  { id: 'factory', name: 'Bean Factory', theme: 'factory',
    pads: [[0.36, 0.5, 0.64, 0.12], [0.64, 0.5, 0.36, 0.88]], tunnels: [[0.04, 0.5, 0.96, 0.5]], obstacles: [
    { k: 'platform', x: 0.5, y: 0.08, w: 200, h: 90 }, { k: 'platform', x: 0.5, y: 0.92, w: 200, h: 90 }, // catwalks
    { k: 'wall', x: 0.5, y: 0.22, w: 30, h: 200 }, { k: 'wall', x: 0.5, y: 0.78, w: 30, h: 200 },
    { k: 'wall', x: 0.2, y: 0.5, w: 220, h: 30 }, { k: 'wall', x: 0.8, y: 0.5, w: 220, h: 30 },
    { k: 'metal', x: 0.3, y: 0.28, w: 80, h: 60 }, { k: 'metal', x: 0.7, y: 0.28, w: 80, h: 60 },
    { k: 'metal', x: 0.3, y: 0.72, w: 80, h: 60 }, { k: 'metal', x: 0.7, y: 0.72, w: 80, h: 60 },
    { k: 'barrel', x: 0.4, y: 0.35, r: 18 }, { k: 'barrel', x: 0.6, y: 0.65, r: 18 },
    { k: 'barrel', x: 0.12, y: 0.15, r: 18 }, { k: 'barrel', x: 0.14, y: 0.19, r: 18 },
    { k: 'barrel', x: 0.88, y: 0.85, r: 18 }, { k: 'barrel', x: 0.86, y: 0.81, r: 18 },
    { k: 'barrel', x: 0.88, y: 0.15, r: 18 }, { k: 'barrel', x: 0.12, y: 0.85, r: 18 },
  ] },
];

// ---------- the map being played ----------

let obstacles = [];                 // the current arena's obstacles, in arena units (see useMap)
let pads = [], tunnels = [];        // its jump pads { x, y, tx, ty } and tunnels { a, b } (ends { x, y, ex, ey })
let currentMap = { index: 0, w: 0, h: 0 };
const mapTheme = () => THEMES[(MAPS[currentMap.index] || MAPS[0]).theme];

// Map `index`'s obstacles for a ww x wh arena: [{ kind, x, y, w, h } or { kind, x, y, r }],
// barrels with their health (`hp`) and `down` (blown up) and `back` (seconds until they return).
function mapObstacles(index, ww, wh) {
  const m = MAPS[index] || MAPS[0];
  return m.obstacles.map(o => ({
    kind: o.k, x: o.x * ww, y: o.y * wh, ...(o.r ? { r: o.r } : { w: o.w, h: o.h }),
    ...(breakHp(o.k) ? { hp: breakHp(o.k), down: false, back: 0 } : {}),
  }));
}

// How much damage an obstacle of this kind takes before it blows up or breaks (0: it can't).
const breakHp = kind => (kind === 'barrel' ? BARREL.hp : kind === 'crate' ? CRATE.hp : 0);
// How long a blown-up barrel or broken crate takes to come back.
const comeBackAfter = o => (o.kind === 'barrel' ? BARREL.respawn : CRATE.respawn);

// Map `index`'s jump pads and tunnels for a ww x wh arena. A tunnel end's exit (ex, ey) is a
// step out of the hole towards the middle of the map, so you don't drop straight back in.
function mapPads(index, ww, wh) {
  const m = MAPS[index] || MAPS[0];
  return (m.pads || []).map(([x, y, tx, ty]) => ({ x: x * ww, y: y * wh, tx: tx * ww, ty: ty * wh }));
}
function mapTunnels(index, ww, wh) {
  const m = MAPS[index] || MAPS[0];
  const end = (x, y) => {
    const ax = ww / 2 - x * ww, ay = wh / 2 - y * wh, l = Math.hypot(ax, ay) || 1;
    return { x: x * ww, y: y * wh, ex: x * ww + ax / l * 44, ey: y * wh + ay / l * 44 };
  };
  return (m.tunnels || []).map(([x1, y1, x2, y2]) => ({ a: end(x1, y1), b: end(x2, y2) }));
}

// Switches the arena to map `index` (Classic at the start of a run, multiplayer from the host).
function useMap(index, world) {
  currentMap = { index: MAPS[index] ? index : 0, w: world.w, h: world.h };
  obstacles = mapObstacles(currentMap.index, world.w, world.h);
  pads = mapPads(currentMap.index, world.w, world.h);
  tunnels = mapTunnels(currentMap.index, world.w, world.h);
}

// ---------- jump pads and tunnels (whoever moves `body` calls these: you, or a bot) ----------

// Standing on a jump pad: starts a flight to where it points (a leap that isn't the Frog's skill,
// so it doesn't splash). Returns true if it did.
function tryPads(body, fx) {
  if (fx.leap || fx.dash) return false;
  for (const p of pads) {
    if (Math.hypot(body.x - p.x, body.y - p.y) >= PADS.radius) continue;
    fx.leap = { t: PADS.flight, dur: PADS.flight, x0: body.x, y0: body.y, x1: p.tx, y1: p.ty, pad: true };
    return true;
  }
  return false;
}

// Stepping into a tunnel's hole: out of the other end (then a moment before it works again).
function tryTunnels(body, dt) {
  body.tunnelCd = (body.tunnelCd || 0) - dt;
  if (body.tunnelCd > 0) return false;
  for (const t of tunnels) {
    for (const [a, b] of [[t.a, t.b], [t.b, t.a]]) {
      if (Math.hypot(body.x - a.x, body.y - a.y) >= TUNNELS.radius) continue;
      body.x = b.ex; body.y = b.ey;
      body.tunnelCd = TUNNELS.cooldown;
      pushOut(body, PLAYER.radius);
      return true;
    }
  }
  return false;
}

// ---------- which map to play (kept on this device) ----------
const MAP_KEY = 'fartwars-map';
let mapChoice = MAPS.some(m => m.id === store.get(MAP_KEY)) ? store.get(MAP_KEY) : 'random';

// The map for the next game: the one picked, or (Random) any map but the last one.
function pickMapIndex(last = -1) {
  const i = MAPS.findIndex(m => m.id === mapChoice);
  if (i >= 0) return i;
  const options = MAPS.map((m, j) => j).filter(j => j !== last);
  return options[Math.random() * options.length | 0];
}

// The menu's map button: Random -> each map in turn -> Random.
function cycleMap() {
  const order = ['random', ...MAPS.map(m => m.id)];
  mapChoice = order[(order.indexOf(mapChoice) + 1) % order.length];
  store.set(MAP_KEY, mapChoice);
}
const mapLabel = () => '🗺️ Map: ' + (mapChoice === 'random' ? 'Random' : MAPS.find(m => m.id === mapChoice).name);

// ---------- the rules: bumping into obstacles and shots hitting them ----------

// ---------- climbing ----------
// Low obstacles (climb: true) can be climbed: walk into one and you go up on top. Up there you
// shoot over low cover, but you're out in the open: a climbable obstacle with someone standing on
// it doesn't block shots (they hit the climber instead). Walls, trees and barrels can't be climbed.
const climbable = o => !o.down && !!OBSTACLE_KINDS[o.kind].climb;
const insideFootprint = (o, x, y, pad = 0) => (o.r ? Math.hypot(x - o.x, y - o.y) < o.r + pad
  : Math.abs(x - o.x) < o.w / 2 + pad && Math.abs(y - o.y) < o.h / 2 + pad);

// The climbable obstacle (x, y) is standing on, or null.
function standingOn(x, y, list = obstacles) {
  for (const o of list) if (climbable(o) && insideFootprint(o, x, y)) return o;
  return null;
}

// Marks which climbable obstacles have someone standing on them (o.occ). bodies: [{ x, y }]
function markClimbers(list, bodies) {
  for (const o of list) o.occ = climbable(o) && bodies.some(b => insideFootprint(o, b.x, b.y, -2));
}

// Does an obstacle block a shot at (x, y)? up: the shot was fired from on top of something
// (it flies over low cover). Climbable cover someone is standing on doesn't block either.
function shotBlocker(x, y, list = obstacles, up = false) {
  for (const o of list) {
    if (o.down || (climbable(o) && (up || o.occ))) continue;
    if (insideFootprint(o, x, y)) return o;
  }
  return null;
}

// Pushes a round body of radius r at (body.x, body.y) out of any obstacle it overlaps
// (sliding along it, so you can walk round cover). Climbable ones it walks up onto instead.
function pushOut(body, r, list = obstacles) {
  for (const o of list) {
    if (o.down || climbable(o)) continue;
    if (o.r) {
      const dx = body.x - o.x, dy = body.y - o.y, d = Math.hypot(dx, dy), m = o.r + r;
      if (d >= m) continue;
      if (d < 0.01) { body.x = o.x + m; continue; }
      body.x = o.x + dx / d * m; body.y = o.y + dy / d * m;
    } else {
      const hw = o.w / 2, hh = o.h / 2;
      const cx = clamp(body.x, o.x - hw, o.x + hw), cy = clamp(body.y, o.y - hh, o.y + hh);
      const dx = body.x - cx, dy = body.y - cy, d = Math.hypot(dx, dy);
      if (d >= r) continue;
      if (d > 0.01) { body.x = cx + dx / d * r; body.y = cy + dy / d * r; continue; }
      // the centre is inside the box: out through the nearest side
      const out = [[o.x - hw - r - body.x, 0], [o.x + hw + r - body.x, 0], [0, o.y - hh - r - body.y], [0, o.y + hh + r - body.y]]
        .sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0];
      body.x += out[0]; body.y += out[1];
    }
  }
}

// The obstacle at (x, y), if any (a shot there hits it). pad: count points this close as inside.
function obstacleAt(x, y, list = obstacles, pad = 0) {
  for (const o of list) {
    if (o.down) continue;
    if (o.r ? Math.hypot(x - o.x, y - o.y) < o.r + pad
            : Math.abs(x - o.x) < o.w / 2 + pad && Math.abs(y - o.y) < o.h / 2 + pad) return o;
  }
  return null;
}

// Can a shot fly straight from (ax, ay) to (bx, by) without hitting an obstacle?
// up: fired from on top of something (low cover doesn't get in the way).
function lineClear(ax, ay, bx, by, list = obstacles, up = false) {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
  for (const o of list) {
    if (o.down || (climbable(o) && (up || o.occ))) continue;
    if (o.r) { // closest point of the line to the circle's centre
      const t = clamp(((o.x - ax) * dx + (o.y - ay) * dy) / len2, 0, 1);
      if (Math.hypot(ax + dx * t - o.x, ay + dy * t - o.y) < o.r) return false;
    } else { // the line against the box's sides (slab method)
      let t0 = 0, t1 = 1;
      for (const [p, d, lo, hi] of [[ax, dx, o.x - o.w / 2, o.x + o.w / 2], [ay, dy, o.y - o.h / 2, o.y + o.h / 2]]) {
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { t0 = 2; break; } continue; }
        let a = (lo - p) / d, b = (hi - p) / d;
        if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        if (t0 > t1) break;
      }
      if (t0 <= t1) return false;
    }
  }
  return true;
}

// A good spot to hide from (fx, fy) near (x, y): just behind the nearest solid obstacle within
// `range`, on its far side from them (bots use this; barrels make bad cover). Or null.
function coverSpot(x, y, fx, fy, range, list = obstacles) {
  let best = null, bestD = range;
  for (const o of list) {
    if (o.down || OBSTACLE_KINDS[o.kind].boom) continue;
    const d = Math.hypot(o.x - x, o.y - y);
    if (d >= bestD) continue;
    const ax = o.x - fx, ay = o.y - fy, al = Math.hypot(ax, ay) || 1, size = o.r || Math.max(o.w, o.h) / 2;
    best = { x: o.x + ax / al * (size + PLAYER.radius + 10), y: o.y + ay / al * (size + PLAYER.radius + 10) };
    bestD = d;
  }
  return best;
}

// ---------- bouncing shots (the Bubble Blaster) ----------

// Shot b hit obstacle o (or, when o is null, went past the edge of a ww x wh arena): it bounces
// off like a ball, and has one bounce fewer left (b.bounce). The host and every player run
// this the same way, so everyone sees the same bounces.
function bounceShot(b, o, ww, wh) {
  if (o && o.r) { // off a round thing: mirror the direction in the line from its middle
    const dx = b.x - o.x, dy = b.y - o.y, l = Math.hypot(dx, dy) || 1, nx = dx / l, ny = dy / l;
    const dot = b.vx * nx + b.vy * ny;
    b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny;
    b.x = o.x + nx * (o.r + 5); b.y = o.y + ny * (o.r + 5);
  } else if (o) { // off a box: whichever side it went in through
    const px = (b.x - o.x) / (o.w / 2), py = (b.y - o.y) / (o.h / 2);
    if (Math.abs(px) > Math.abs(py)) { b.vx = -b.vx; b.x = o.x + Math.sign(px) * (o.w / 2 + 5); }
    else { b.vy = -b.vy; b.y = o.y + Math.sign(py) * (o.h / 2 + 5); }
  } else { // off the arena's edge
    if (b.x < 0 || b.x > ww) { b.vx = -b.vx; b.x = clamp(b.x, 0, ww); }
    if (b.y < 0 || b.y > wh) { b.vy = -b.vy; b.y = clamp(b.y, 0, wh); }
  }
  b.bounce--;
}
