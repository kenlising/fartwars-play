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
  };
}

function updatePlayer(dt) {
  // movement from keys or the left thumbstick (see input.js)
  const m = moveInput();
  player.x = clamp(player.x + m.x * player.speed * dt, player.r, W - player.r);
  player.y = clamp(player.y + m.y * player.speed * dt, player.r, H - player.r);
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
  const g = GUNS[player.gun];
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(aimAngle());
  // gun: the Fartzooka is a fat tube, the others a barrel with a coloured nozzle
  if (g.rocket) {
    ctx.fillStyle = '#5a4a30'; ctx.fillRect(-6, -7, 40, 14);
    ctx.fillStyle = g.color;   ctx.fillRect(30, -9, 8, 18);
  } else {
    ctx.fillStyle = '#555';    ctx.fillRect(4, -4, 22, 8);
    ctx.fillStyle = g.color;   ctx.fillRect(22, -5, 6, 10);
  }
  // body
  ctx.fillStyle = player.hurt > 0 ? '#fff' : '#4fc3f7';
  ctx.beginPath(); ctx.arc(0, 0, player.r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
