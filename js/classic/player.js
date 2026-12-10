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
    pw: { speed: 0, damage: 0, shield: 0, shieldT: 0 }, // power-ups going (config.js POWERUPS)
  };
}

function updatePlayer(dt) {
  const px = player.x, py = player.y;
  // while a skill rolls, charges, leaps or naps, it does the moving (classic/skills.js)
  player.speedMul = player.pw.speed > 0 ? POWERUPS[0].mult : 1; // Speed Boots
  if (!updateSkillClassic(dt)) {
    walk(player, dt, CLASSIC_WORLD.w, CLASSIC_WORLD.h);
    // jump pads and secret tunnels (world/maps.js)
    if (tryPads(player, player.fx)) skillMoment('leap', player.x, player.y); // BOING!
    else tryTunnels(player, dt);
  }
  // power-ups wearing off
  player.pw.speed -= dt; player.pw.damage -= dt;
  if ((player.pw.shieldT -= dt) <= 0) player.pw.shield = 0;
  updateFacing(player, px, py, dt);
  player.up = player.fx.up = !!standingOn(player.x, player.y); // on top of something? (world/maps.js)
  updateTouchAim();
  if (fpOn()) { fpAim = fpUpdate(dt, player, inSight(), GUNS[player.gun].speed); player.facing = fp.yaw; } // first person (view3d/fp.js)
  gunKeys();

  // out of the fight for a few seconds: health slowly comes back
  player.calm = (player.calm || 0) + dt;
  if (player.calm > PLAYER.regenDelay) player.hp = Math.min(PLAYER.maxHp, player.hp + PLAYER.regenRate * dt);

  player.cd -= dt;
  player.hurt -= dt;
  player.noGasCd -= dt;

  if (fpOn() ? fpFiring() : mouse.down || keys[' '] || touch.firing) shoot();
}

// Double Damage: how much harder your shots hit right now.
const dmgMult = () => (player.pw.damage > 0 ? POWERUPS[1].mult : 1);

function damagePlayer(amount) {
  amount = skillDamage(player, mySkill(), amount, () => skillMoment('saved', player.x, player.y));
  if (amount > 0 && player.pw.shield > 0) { // the Shield Bubble soaks it up first
    const soak = Math.min(player.pw.shield, amount);
    player.pw.shield -= soak; amount -= soak;
    if (amount <= 0) { burst(player.x, player.y, POWERUPS[2].color, 6, 140); return; }
  }
  if (amount <= 0) return;
  player.hp -= amount;
  player.hurt = 0.2;
  player.calm = 0; // (no healing for a while: see updatePlayer)
  addDamageNumber(player.x, player.y - player.r - 6, amount, '#ff5252');
  addShake(5); // (a small jolt: a big shake makes it hard to aim back)
  buzz(40);
  sfx.hurt();
  burst(player.x, player.y, '#4fc3f7', 10);
}

// ---------- aiming ----------

// Enemies you can shoot at: not hidden behind cover (aim help only locks onto these).
const inSight = () => (obstacles.length ? enemies.filter(e => lineClear(player.x, player.y, e.x, e.y, obstacles, player.up)) : enemies);

// Where the mouse (or the fire stick's aim) points, in arena units (the mouse itself is in screen units).
// In 3D: through the 3D camera; in first person, wherever you look (view3d/).
let fpAim = null; // first person: this frame's aim, from fpUpdate
const mouseWorld = () => (view3dMode === 'first' && fpAim ? { x: fpAim.x, y: fpAim.y }
  : view3dMode && view3d.ready ? aimAssist3d(player, view3d.pick(mouse.x, mouse.y), inSight(), GUNS[player.gun].speed)
  : { x: mouse.x / viewZoom() + cam.x, y: mouse.y / viewZoom() + cam.y });

function aimAngle() {
  const m = mouseWorld();
  return Math.atan2(m.y - player.y, m.x - player.x);
}

// The fire stick on touch screens: aims (and fires) at the enemies.
function updateTouchAim() {
  if (fpOn()) { touch.firing = false; return; } // (first person: the stick turns you instead, view3d/fp.js)
  const a = touchAim(player.x, player.y, inSight(), GUNS[player.gun].speed);
  touch.firing = !!a;
  if (!a) return;
  // the mouse is in screen units
  const s = view3dMode && view3d.ready ? screen3d(a.x, a.y) : { x: (a.x - cam.x) * viewZoom(), y: (a.y - cam.y) * viewZoom() };
  mouse.x = s.x; mouse.y = s.y;
}

// Your animal holding the current gun, in a white outline so you can always spot yourself.
function drawPlayer() {
  drawPowerAura(powerBits(player.pw), player.x, player.y); // (world/pickups.js)
  drawPlayerBody({ x: player.x, y: player.y, aim: aimAngle(), gun: player.gun, animal: myAnimal,
                   facing: player.facing, flash: player.hurt > 0, outline: '#fff' }, fxBits(player.fx), player.fx);
}
