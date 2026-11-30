// The player: creation, movement, weapon switching and drawing.
let player;

function createPlayer() {
  return {
    x: CLASSIC_WORLD.w / 2, y: CLASSIC_WORLD.h / 2, // the middle of the arena
    r: PLAYER.radius, hp: PLAYER.maxHp, speed: PLAYER.speed,
    gas: PLAYER.maxGas,                  // shared ammo tank for every gun
    gun: 0,                              // index into GUNS
    cd: 0,                               // seconds until the next shot is allowed
    owned: GUNS.map((g, i) => i === 0),  // start with the Fart Pistol only
    hurt: 0,                             // seconds of white "got hit" flash left
    noGasCd: 0,                          // stops "OUT OF GAS" spamming every frame
    skillCd: 0,                          // seconds until the animal's skill is ready (skills.js)
    fx: newFx(),                         // the skill's timers and moves (skills.js)
    facing: Math.PI / 2,                 // the way the animal faces (it turns to where it walks)
  };
}

function updatePlayer(dt) {
  const px = player.x, py = player.y;
  // animal skill (skills-classic.js); while it rolls, charges, leaps or naps, it does the moving
  if (!updateSkillClassic(dt)) {
    // movement from keys or the left thumbstick (see input.js)
    const m = moveInput();
    player.x = clamp(player.x + m.x * player.speed * dt, player.r, CLASSIC_WORLD.w - player.r);
    player.y = clamp(player.y + m.y * player.speed * dt, player.r, CLASSIC_WORLD.h - player.r);
  }
  updateFacing(player, px, py, dt);
  updateTouchAim();

  // weapon switching with number keys
  for (let i = 0; i < GUNS.length; i++) {
    if (keys[String(i + 1)] && player.owned[i] && player.gun !== i) switchGun(i);
  }

  player.cd -= dt;
  player.hurt -= dt;
  player.noGasCd -= dt;

  if (mouse.down || keys[' '] || touch.firing) shoot();
}

function damagePlayer(amount) {
  amount = skillDamageClassic(amount); // skills can soften or block a hit
  if (amount <= 0) return;
  player.hp -= amount;
  addDamageNumber(player.x, player.y - player.r - 6, amount, '#ff5252');
  buzz(40);
  player.hurt = 0.2;
  addShake(12);
  sfx.hurt();
  burst(player.x, player.y, '#4fc3f7', 10);
}

// Where the mouse (or the fire stick's aim) points, in arena units (the mouse itself is in screen units).
const mouseWorld = () => ({ x: mouse.x / viewZoom() + cam.x, y: mouse.y / viewZoom() + cam.y });

function aimAngle() {
  const m = mouseWorld();
  return Math.atan2(m.y - player.y, m.x - player.x);
}

// your chosen animal holding the current gun, looking however its skill makes it look
function drawPlayer() {
  const fx = player.fx, bits = fxBits(fx), look = fxLook(bits, fx.leap, true);
  drawCharacter({ x: player.x, y: player.y, aim: aimAngle(), gun: player.gun, animal: myAnimal,
                  flash: player.hurt > 0, r: player.r, spin: fxSpin(myAnimal, fx.dash, bits),
                  alpha: look.alpha, lift: look.lift, facing: player.facing,
                  ring: '#fff' }); // a white ring so you can always spot yourself
  drawFxAura(bits, player.x, player.y - look.lift);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
