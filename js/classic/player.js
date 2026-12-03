// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Classic: you. Creating, moving, getting hurt, aiming and drawing.
let player;

function createPlayer() {
  return {
    ...newLoadout(),                     // health, gas and guns (shared/rules.js)
    x: CLASSIC_WORLD.w / 2, y: CLASSIC_WORLD.h / 2, // the middle of the arena
    r: PLAYER.radius,
    hurt: 0,                             // seconds of white "got hit" flash left
    noGasCd: 0,                          // stops "OUT OF GAS" spamming every frame
    skillCd: 0,                          // seconds until the animal's skill is ready
    fx: newFx(),                         // the skill's timers and moves (skills/skills.js)
    facing: Math.PI / 2,                 // the way the animal faces (it turns to where it walks)
  };
}

function updatePlayer(dt) {
  const px = player.x, py = player.y;
  // while a skill rolls, charges, leaps or naps, it does the moving (classic/skills.js)
  if (!updateSkillClassic(dt)) walk(player, dt, CLASSIC_WORLD.w, CLASSIC_WORLD.h);
  updateFacing(player, px, py, dt);
  updateTouchAim();
  gunKeys();

  player.cd -= dt;
  player.hurt -= dt;
  player.noGasCd -= dt;

  if (mouse.down || keys[' '] || touch.firing) shoot();
}

function damagePlayer(amount) {
  amount = skillDamage(player, mySkill(), amount, () => skillMoment('saved', player.x, player.y));
  if (amount <= 0) return;
  player.hp -= amount;
  player.hurt = 0.2;
  addDamageNumber(player.x, player.y - player.r - 6, amount, '#ff5252');
  addShake(12);
  buzz(40);
  sfx.hurt();
  burst(player.x, player.y, '#4fc3f7', 10);
}

// ---------- aiming ----------

// Where the mouse (or the fire stick's aim) points, in arena units (the mouse itself is in screen units).
const mouseWorld = () => ({ x: mouse.x / viewZoom() + cam.x, y: mouse.y / viewZoom() + cam.y });

function aimAngle() {
  const m = mouseWorld();
  return Math.atan2(m.y - player.y, m.x - player.x);
}

// The fire stick on touch screens: aims (and fires) at the enemies.
function updateTouchAim() {
  const a = touchAim(player.x, player.y, enemies, GUNS[player.gun].speed);
  touch.firing = !!a;
  if (a) { mouse.x = (a.x - cam.x) * viewZoom(); mouse.y = (a.y - cam.y) * viewZoom(); } // the mouse is in screen units
}

// Your animal holding the current gun, in a white outline so you can always spot yourself.
function drawPlayer() {
  drawPlayerBody({ x: player.x, y: player.y, aim: aimAngle(), gun: player.gun, animal: myAnimal,
                   facing: player.facing, flash: player.hurt > 0, outline: '#fff' }, fxBits(player.fx), player.fx);
}
