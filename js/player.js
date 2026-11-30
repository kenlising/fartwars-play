// The player: creation, movement, weapon switching and drawing.
let player;

function createPlayer() {
  return {
    x: W / 2, y: H / 2,
    r: PLAYER.radius, hp: PLAYER.maxHp, speed: PLAYER.speed,
    gas: PLAYER.maxGas,                  // shared ammo tank for every gun
    gun: 0,                              // index into GUNS
    cd: 0,                               // seconds until the next shot is allowed
    owned: GUNS.map((g, i) => i === 0),  // start with the Fart Pistol only
    hurt: 0,                             // seconds of white "got hit" flash left
    noGasCd: 0,                          // stops "OUT OF GAS" spamming every frame
    skillCd: 0,                          // seconds until the animal's skill is ready (skills.js)
    roll: null,                          // the Pig's roll while it's happening
  };
}

function updatePlayer(dt) {
  // animal skill; while the Pig rolls, the roll does the moving
  if (!updateSkillClassic(dt)) {
    // movement from keys or the left thumbstick (see input.js)
    const m = moveInput();
    player.x = clamp(player.x + m.x * player.speed * dt, player.r, W - player.r);
    player.y = clamp(player.y + m.y * player.speed * dt, player.r, H - player.r);
  }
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
  player.hp -= amount;
  player.hurt = 0.2;
  addShake(12);
  sfx.hurt();
  burst(player.x, player.y, '#4fc3f7', 10);
}

function aimAngle() {
  return Math.atan2(mouse.y - player.y, mouse.x - player.x);
}

function drawPlayer() {
  // your chosen animal holding the current gun (see animals.js)
  drawCharacter({ x: player.x, y: player.y, aim: aimAngle(), gun: player.gun, animal: myAnimal,
                  flash: player.hurt > 0, r: player.r, spin: rollSpin(player.roll, mySkill()) });
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
