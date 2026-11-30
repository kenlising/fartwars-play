// Overall game flow: starting, waves, game over.
// state is 'menu', 'play' or 'dead' (classic mode), or 'mpmenu' / 'mp' (multiplayer, see js/mp/),
// or 'look' (choosing an animal, see look.js).
let state = 'menu';
let wave = 0;
let score = 0;
let waveTimer = 0;
let deadTimer = 0;   // short pause after dying so a stray tap doesn't instantly restart
let paused = false;  // Classic only: the pause button, P or Esc (or switching away from the game)

// ---------- best wave and score (kept on this device only) ----------
const BEST_KEY = 'fartwars-best';
const cleanCount = v => (Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), 1e9) : 0);
function loadBest() {
  try {
    const b = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
    return { wave: cleanCount(b && b.wave), score: cleanCount(b && b.score) };
  } catch (e) { return { wave: 0, score: 0 }; } // missing or damaged: start fresh
}
let best = loadBest();
let newBest = false; // did the last run beat the best score?
function saveBest() {
  newBest = score > best.score;
  best = { wave: Math.max(best.wave, wave), score: Math.max(best.score, score) };
  try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) {}
}

// ---------- pause ----------
function setPaused(on) {
  if (state !== 'play') return;
  paused = on;
  resetTouch(); mouse.down = false;
}
addEventListener('keydown', e => {
  if (state === 'play' && !e.repeat && (e.key === 'p' || e.key === 'P' || e.key === 'Escape')) setPaused(!paused);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); }); // phone call, app switch…

// Classic camera: the top-left corner of what's on screen, in arena units. It keeps you in
// the middle of the screen (or centres the whole arena if the screen is bigger than it).
const cam = { x: 0, y: 0 };
function updateCamera() {
  const WW = CLASSIC_WORLD.w, WH = CLASSIC_WORLD.h;
  const vw = viewW(), vh = viewH(); // the part of the arena on screen (less when zoomed in)
  cam.x = WW <= vw ? (WW - vw) / 2 : clamp(player.x - vw / 2, -30, WW - vw + 30);
  cam.y = WH <= vh ? (WH - vh) / 2 : clamp(player.y - vh / 2, -30, WH - vh + 30);
}

function canStart() {
  return state === 'menu' || deadTimer <= 0;
}

function start() {
  state = 'play';
  resetTouch();
  player = createPlayer();
  updateCamera();
  bullets = []; enemies = []; pickups = []; clouds = []; foods = []; carrots = [];
  paused = false; newBest = false;
  resetFeel();
  particles = []; rings = []; floaters = [];
  wave = 0; score = 0; shake = 0;
  waveTimer = WAVES.firstDelay;
  foodTimer = FOOD_SPAWN.every;
  for (let i = 0; i < FOOD_SPAWN.startCount; i++) spawnFood();
}

function spawnWave() {
  wave++;
  sfx.wave();
  const n = WAVES.baseCount + wave * WAVES.perWave;
  for (let i = 0; i < n; i++) spawnEnemy(wave);
}

function update(dt) {
  if (state === 'mp') return mpUpdate(dt); // multiplayer has its own loop (js/mp/client.js)
  // picking an animal in a room's lobby: go back to the room if the match starts or the connection drops
  if (state === 'look' && lookReturn === 'mp' && !(mp.status === 'playing' && mp.snap && mp.snap.ph === 'lobby')) closeLook();
  if (state === 'play' && paused) return;
  if (hitStop > 0) { hitStop -= dt; return; } // a split-second freeze on big hits (feel.js)
  updateEffects(dt);
  updateClouds(dt);
  deadTimer -= dt;
  if (state !== 'play') return;

  updatePlayer(dt);
  updateCamera();
  updateBullets(dt);
  updateEnemies(dt);
  applyGasDamage(dt);
  cleanupBullets();      // rockets explode here
  removeDeadEnemies();
  updatePickups(dt);
  updateFood(dt);

  // next wave once the screen is clear
  if (enemies.length === 0) {
    waveTimer -= dt;
    if (waveTimer <= 0) { spawnWave(); waveTimer = WAVES.betweenDelay; }
  }

  if (player.hp <= 0) {
    state = 'dead';
    deadTimer = 1;
    mouse.down = false;
    resetTouch();
    sfx.death();
    buzz(120);
    burst(player.x, player.y, '#4fc3f7', 40, 350);
    saveBest();
  }
}
