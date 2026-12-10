// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The arena and everything in it, as both Classic and multiplayer draw it.
// Classic fills the world lists itself; multiplayer fills them from the host's messages.

// Empties the arena (a new game or match, or leaving one).
function clearWorld() {
  bullets = []; clouds = []; foods = []; pickups = []; carrots = [];
  obstacles = []; pads = []; tunnels = []; // (no cover until a map is picked: world/maps.js)
  foeShots = [];
  clearEffects();
}

// The arena floor: a grid with a gold border, ww x wh, seen from camera (camX, camY).
// Only the part on screen is drawn.
function drawFloor(ww, wh, camX, camY) {
  const th = mapTheme(); // the map's colours (world/maps.js)
  box(0, 0, ww, wh, th.floor);
  ctx.strokeStyle = th.grid; ctx.lineWidth = 1;
  const x0 = Math.max(0, Math.floor(camX / 50) * 50), x1 = Math.min(ww, camX + viewW() + 50);
  const y0 = Math.max(0, Math.floor(camY / 50) * 50), y1 = Math.min(wh, camY + viewH() + 50);
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 50) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
  for (let y = y0; y <= y1; y += 50) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
  ctx.stroke();
  ctx.strokeStyle = th.border; ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, ww, wh);
}

// Jump pads (a springy ring with an arrow the way it flings you) and secret tunnels (holes in
// the ground: step in one, pop out of the other).
function drawMapFeatures() {
  const t = performance.now() / 1000;
  for (const h of tunnels.flatMap(tn => [tn.a, tn.b])) {
    ellipse(h.x, h.y, TUNNELS.radius + 4, TUNNELS.radius, '#3b2a1e');
    ellipse(h.x, h.y + 2, TUNNELS.radius - 3, TUNNELS.radius - 6, '#0b0806');
  }
  for (const p of pads) {
    const a = Math.atan2(p.ty - p.y, p.tx - p.x), pulse = 1 + 0.08 * Math.sin(t * 6);
    circle(p.x, p.y, PADS.radius * pulse, '#2f4a6b');
    ring(p.x, p.y, PADS.radius * pulse, '#7fd0e0', 4);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
    tri(14, 0, -8, -10, -8, 10, '#e0f7ff');
    ctx.restore();
  }
}

// Little step marks (two chevrons) on the near edge of anything you can climb, so you can tell.
function drawClimbHint(x, y) {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (const dy of [0, 6]) { ctx.moveTo(x - 6, y + dy + 4); ctx.lineTo(x, y + dy); ctx.lineTo(x + 6, y + dy + 4); }
  ctx.stroke();
}

// The map's obstacles, seen from above (world/maps.js), each with a shadow.
function drawObstacles() {
  const t = performance.now() / 1000;
  for (const o of obstacles) {
    const k = o.kind === 'platform' ? { ...OBSTACLE_KINDS.platform, color: mapTheme().platform[0], dark: mapTheme().platform[1] } : OBSTACLE_KINDS[o.kind];
    if (o.down && o.kind === 'crate') { // a smashed crate: scattered planks
      for (let i = 0; i < 5; i++) { ctx.save(); ctx.translate(o.x + Math.cos(i * 2.4) * o.w * 0.35, o.y + Math.sin(i * 1.7) * o.h * 0.35); ctx.rotate(i * 1.3); box(-12, -3, 24, 6, k.dark); ctx.restore(); }
      continue;
    }
    if (o.down) { ellipse(o.x, o.y, o.r * 1.4, o.r * 1.1, 'rgba(0, 0, 0, 0.35)'); continue; } // a blown-up barrel's scorch mark
    if (o.r) {
      groundShadow(o.x + 5, o.y + 7, o.r, o.r * 0.9, 0.3);
      circle(o.x, o.y, o.r, k.color);
      ring(o.x, o.y, o.r, k.dark, 3);
      if (o.kind === 'hay') { ring(o.x, o.y, o.r * 0.6, k.dark, 2); ring(o.x, o.y, o.r * 0.25, k.dark, 2); }
      else if (o.kind === 'rock') ellipse(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.35, o.r * 0.22, 'rgba(255,255,255,0.25)', -0.6);
      if (k.climb) drawClimbHint(o.x, o.y + o.r * 0.45);
      else if (o.kind === 'pine') { for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3; tri(o.x, o.y, o.x + Math.cos(a) * o.r * 1.5, o.y + Math.sin(a) * o.r * 1.5, o.x + Math.cos(a + 0.5) * o.r, o.y + Math.sin(a + 0.5) * o.r, k.color); } circle(o.x, o.y, o.r * 0.4, '#3f8f4a'); }
      else if (o.kind === 'snowman') { circle(o.x, o.y, o.r * 0.6, '#ffffff'); circle(o.x + o.r * 0.25, o.y, 2.5, '#f08a24'); }
      else if (o.kind === 'cactus') { for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.strokeStyle = k.dark; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(o.x + Math.cos(a) * o.r, o.y + Math.sin(a) * o.r); ctx.lineTo(o.x + Math.cos(a) * (o.r + 5), o.y + Math.sin(a) * (o.r + 5)); ctx.stroke(); } }
      else if (o.kind === 'barrel') { // a red gas barrel: shoot it!
        ring(o.x, o.y, o.r * 0.6, k.dark, 2);
        textStyle(o.r, '#fff', { align: 'center', base: 'middle' });
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 4); ctx.fillText('💨', o.x, o.y + 1); ctx.globalAlpha = 1;
      }
    } else {
      const x = o.x - o.w / 2, y = o.y - o.h / 2;
      box(x + 6, y + 8, o.w, o.h, 'rgba(0, 0, 0, 0.3)');
      box(x, y, o.w, o.h, k.color);
      if (o.hp && o.hp < breakHp(o.kind) * 0.5) { ctx.globalAlpha = 0.25; box(x, y, o.w, o.h, '#000'); ctx.globalAlpha = 1; } // a beaten-up crate darkens
      ctx.strokeStyle = k.dark; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, o.w - 3, o.h - 3);
      ctx.lineWidth = 2; ctx.beginPath();
      if (o.kind === 'crate' || o.kind === 'metal') { ctx.moveTo(x, y); ctx.lineTo(x + o.w, y + o.h); ctx.moveTo(x + o.w, y); ctx.lineTo(x, y + o.h); }
      else if (o.kind === 'wall') { for (let i = 1; i * 20 < Math.max(o.w, o.h); i++) { if (o.w > o.h) { ctx.moveTo(x + i * 20, y); ctx.lineTo(x + i * 20, y + o.h); } else { ctx.moveTo(x, y + i * 20); ctx.lineTo(x + o.w, y + i * 20); } } }
      else if (o.kind === 'ice') { ctx.moveTo(x + 6, y + o.h - 6); ctx.lineTo(x + Math.min(o.w, o.h) * 0.6, y + 6); }
      else if (o.kind === 'platform') { for (let px = x + 18; px < x + o.w - 4; px += 18) { ctx.moveTo(px, y + 4); ctx.lineTo(px, y + o.h - 4); } } // planks
      ctx.stroke();
      if (o.kind === 'platform') { // steps up the front
        box(o.x - 30, y + o.h - 1, 60, 8, k.dark);
        box(o.x - 20, y + o.h + 7, 40, 7, k.dark);
      }
      if (k.climb) drawClimbHint(o.x, y + o.h - 16);
    }
  }
}

// Draws the arena from camera (camX, camY), in layers from the ground up:
//   floor, food, pickups, under(), bullets, carrots, actors(), gas clouds, effects.
// under/actors: the mode's own things (Classic: enemies, then you; multiplayer: the players).
// empty: just the floor and effects (behind the main menu).
function drawWorld(ww, wh, camX, camY, { under = null, actors = null, over = null, empty = false } = {}) {
  clearScreen(); // outside the arena
  ctx.save();
  ctx.translate((Math.random() - 0.5) * shake * 0.5, (Math.random() - 0.5) * shake * 0.5); // screen shake (gentle: big moments only)
  ctx.scale(viewZoom(), viewZoom()); // closer on sideways phones (core/canvas.js)
  ctx.translate(-camX, -camY);
  drawFloor(ww, wh, camX, camY);
  if (!empty) {
    drawMapFeatures();
    drawFood();
    drawPickups();
    drawObstacles();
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
