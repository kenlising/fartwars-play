// Draws the game world each frame (the HUD is in ui.js).
function drawBackground() {
  ctx.fillStyle = '#1b1d23';
  ctx.fillRect(-20, -20, W + 40, H + 40);
  ctx.strokeStyle = '#23262e';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
}

function draw() {
  if (state === 'mp' || state === 'mpmenu') return mpDraw(); // multiplayer draws its own screens (js/mp/client.js)
  if (state === 'look') return drawLook(); // choosing an animal (look.js)
  applyViewTransform(); // draw in game units, scaled for the screen
  ctx.save();
  ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); // screen shake

  drawBackground();
  if (state !== 'menu') {
    drawFood();
    drawPickups();
    drawEnemies();
    drawBullets();
    drawCarrots();      // the Bunny's carrots in the air
    if (state === 'play') drawPlayer();
    drawClouds();       // gas goes on top so things look like they're inside it
  }
  drawParticles();
  drawFloaters();

  ctx.restore();
  drawUI();
}
