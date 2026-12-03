// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The arena and everything in it, as both Classic and multiplayer draw it.
// Classic fills the world lists itself; multiplayer fills them from the host's messages.

// Empties the arena (a new game or match, or leaving one).
function clearWorld() {
  bullets = []; clouds = []; foods = []; pickups = []; carrots = [];
  clearEffects();
}

// The arena floor: a grid with a gold border, ww x wh, seen from camera (camX, camY).
// Only the part on screen is drawn.
function drawFloor(ww, wh, camX, camY) {
  box(0, 0, ww, wh, '#1b1d23');
  ctx.strokeStyle = '#23262e'; ctx.lineWidth = 1;
  const x0 = Math.max(0, Math.floor(camX / 50) * 50), x1 = Math.min(ww, camX + viewW() + 50);
  const y0 = Math.max(0, Math.floor(camY / 50) * 50), y1 = Math.min(wh, camY + viewH() + 50);
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 50) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
  for (let y = y0; y <= y1; y += 50) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
  ctx.stroke();
  ctx.strokeStyle = '#c9b04a'; ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, ww, wh);
}

// Draws the arena from camera (camX, camY), in layers from the ground up:
//   floor, food, pickups, under(), bullets, carrots, actors(), gas clouds, effects.
// under/actors: the mode's own things (Classic: enemies, then you; multiplayer: the players).
// empty: just the floor and effects (behind the main menu).
function drawWorld(ww, wh, camX, camY, { under = null, actors = null, over = null, empty = false } = {}) {
  clearScreen(); // outside the arena
  ctx.save();
  ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); // screen shake
  ctx.scale(viewZoom(), viewZoom()); // closer on sideways phones (core/canvas.js)
  ctx.translate(-camX, -camY);
  drawFloor(ww, wh, camX, camY);
  if (!empty) {
    drawFood();
    drawPickups();
    if (under) under();
    drawBullets();
    drawCarrots();
    if (actors) actors();
    drawClouds(); // gas goes on top, so things look like they're inside it
    if (over) over();
  }
  drawParticles();
  drawFeel();    // damage numbers and deflating knockouts (effects/feel.js)
  drawFloaters();
  ctx.restore();
}
