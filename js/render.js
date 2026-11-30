// Draws the game world each frame (the HUD is in ui.js).
// The arena floor: a grid with a gold border, ww x wh, seen from camera (camX, camY).
// Only the part on screen is drawn. Used by Classic and multiplayer.
function drawFloor(ww, wh, camX, camY) {
  ctx.fillStyle = '#1b1d23';
  ctx.fillRect(0, 0, ww, wh);
  ctx.strokeStyle = '#23262e';
  ctx.lineWidth = 1;
  const x0 = Math.max(0, Math.floor(camX / 50) * 50), x1 = Math.min(ww, camX + viewW() + 50);
  const y0 = Math.max(0, Math.floor(camY / 50) * 50), y1 = Math.min(wh, camY + viewH() + 50);
  for (let x = x0; x <= x1; x += 50) { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); }
  for (let y = y0; y <= y1; y += 50) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
  ctx.strokeStyle = '#c9b04a';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, ww, wh);
}

function draw() {
  if (state === 'mp' || state === 'mpmenu') return mpDraw(); // multiplayer draws its own screens (js/mp/client.js)
  if (state === 'look') return drawLook(); // choosing an animal (look.js)
  applyViewTransform(); // draw in game units, scaled for the screen
  ctx.fillStyle = '#121318'; ctx.fillRect(0, 0, W, H); // outside the arena
  ctx.save();
  ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); // screen shake
  ctx.scale(viewZoom(), viewZoom());          // closer on sideways phones (canvas.js)
  if (player) ctx.translate(-cam.x, -cam.y); // the camera follows you (game.js)

  drawFloor(CLASSIC_WORLD.w, CLASSIC_WORLD.h, cam.x, cam.y);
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
  drawFeel();          // damage numbers and deflating knockouts (feel.js)
  drawFloaters();

  ctx.restore();
  drawUI();
}
