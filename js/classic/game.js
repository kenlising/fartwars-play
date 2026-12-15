// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The game's screens, and Classic's flow: starting, waves, pausing, game over, best score.
// state: 'menu', 'look' (choosing an animal), 'settings' (js/screens/settings.js), 'play' / 'dead' (Classic), 'swarm' (Bean Swarm, js/swarm/),
// 'mpmenu' / 'mp' (multiplayer and 3D Brawl, js/mp/), 'menu3d' (the 3D menu, js/view3d/play3d.js).
let state = 'menu';
let wave = 0;
let score = 0;
let waveTimer = 0;
let deadTimer = 0;   // short pause after dying so a stray tap doesn't instantly restart
let paused = false;  // the pause button, P or Esc (or switching away from the game)

// The Classic camera: the top-left corner of the screen in arena units, following you.
const cam = { x: 0, y: 0 };
const updateCamera = () => Object.assign(cam, followCamera(player.x, player.y, CLASSIC_WORLD.w, CLASSIC_WORLD.h));

// ---------- best wave and score (kept on this device only) ----------

const BEST_KEY = 'fartwars-best';
const loadBest = () => loadRecord(BEST_KEY);
let best = loadBest();
let newBest = false; // did the last run beat the best score?
function saveBest() {
  newBest = score > best.score;
  best = { wave: Math.max(best.wave, wave), score: Math.max(best.score, score) };
  store.set(BEST_KEY, JSON.stringify(best));
}

// ---------- pause ----------

function setPaused(on) {
  if (state !== 'play') return;
  paused = on;
  releaseAll();
}
addEventListener('keydown', e => {
  if (state === 'play' && !e.repeat && (e.key === 'p' || e.key === 'P' || (e.key === 'Escape' && !fpJustUnlocked()))) setPaused(!paused);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); }); // phone call, app switch…

// ---------- flow ----------

const canStart = () => state === 'menu' || deadTimer <= 0;

function start() {
  state = 'play';
  paused = false; newBest = false;
  releaseAll();
  clearWorld();
  useMap(pickMapIndex(currentMap.index), CLASSIC_WORLD); // (world/maps.js: the picked map, or a different one each run)
  callout = { text: '🗺️ ' + MAPS[currentMap.index].name, t: 1.6 };
  player = createPlayer();
  updateCamera();
  enemies = [];
  wave = 0; score = 0; bossesBeaten = 0;
  waveTimer = WAVES.firstDelay;
  foodTimer = FOOD_SPAWN.every;
  for (let i = 0; i < FOOD_SPAWN.startCount; i++) spawnFood();
}

function spawnWave() {
  wave++;
  sfx.wave();
  // every BOSS.every waves: the Bean King, with a smaller crowd (classic/boss.js)
  if (isBossWave(wave)) { spawnBoss(); for (let i = 0; i < WAVES.baseCount; i++) spawnEnemy(wave); return; }
  for (let i = 0; i < WAVES.baseCount + wave * WAVES.perWave; i++) spawnEnemy(wave);
}

function gameOver() {
  state = 'dead';
  deadTimer = 1;
  releaseAll();
  sfx.death();
  buzz(120);
  burst(player.x, player.y, '#4fc3f7', 40, 350);
  saveBest();
}

// Every frame (multiplayer runs its own, js/mp/client.js).
function update(dt) {
  if (state === 'mp') return mpUpdate(dt);
  if (state === 'swarm') return swarmUpdate(dt); // Bean Swarm (swarm/game.js)
  // picking an animal in a room's lobby: go back to the room if the match starts or the connection drops
  if (state === 'look' && lookReturn === 'mp' && !(mp.status === 'playing' && mp.snap && mp.snap.ph === 'lobby')) closeLook();
  if (state === 'play' && paused) return;
  if (hitStop > 0) { hitStop -= dt; return; } // a split-second freeze on big hits (effects/feel.js)
  updateEffects(dt);
  updateClouds(dt);
  deadTimer -= dt;
  if (state !== 'play') return;

  updatePlayer(dt);
  markClimbers(obstacles, [player, ...enemies]); // (climbed cover doesn't block shots: world/maps.js)
  updateCamera();
  updateBullets(dt);
  updateEnemies(dt);
  updateFoeShots(dt); // the boss's beans (classic/boss.js)
  applyGasDamage(dt);
  cleanupBullets();      // rockets explode here
  removeDeadEnemies();
  updateItems(dt);

  // next wave once the arena is clear
  if (enemies.length === 0 && (waveTimer -= dt) <= 0) { spawnWave(); waveTimer = WAVES.betweenDelay; }
  if (player.hp <= 0) gameOver();
}
