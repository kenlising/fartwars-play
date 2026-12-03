// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Pickups on the ground: hearts (health) and new guns.
//   { x, y, type: 'hp' | 'gun', gun (index into GUNS), t (seconds before it vanishes) }
// Classic drops and collects them in classic/items.js; in multiplayer the host does.
let pickups = [];

function drawPickups() {
  const t = performance.now() / 1000;
  for (const p of pickups) {
    if (p.t < 3 && (p.t * 6 | 0) % 2) continue; // flashes when about to vanish
    if (p.type === 'gun') { // the gun itself, floating over a glow in its colour
      glow(p.x, p.y, 34, GUNS[p.gun].color);
      groundShadow(p.x, p.y + 14, 14, 4);
      drawGunIcon(p.gun, p.x, p.y - 2 + Math.sin(t * 3 + p.x) * 3, 54, -0.3);
    } else { // health: a red heart that gently beats
      glow(p.x, p.y, 26, '#ff4d6d', '88');
      groundShadow(p.x, p.y + 15, 11, 3.5);
      drawHeart(p.x, p.y, 13 * (1 + Math.max(0, Math.sin(t * 6)) * 0.12));
    }
  }
}

// A heart centred on (x, y), `s` from the middle to each side.
function drawHeart(x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.95);                                            // bottom point
  ctx.bezierCurveTo(-s * 1.1, s * 0.2, -s * 1.1, -s * 0.75, -s * 0.5, -s * 0.8);
  ctx.bezierCurveTo(-s * 0.2, -s * 0.85, 0, -s * 0.55, 0, -s * 0.35); // left bump into the dip
  ctx.bezierCurveTo(0, -s * 0.55, s * 0.2, -s * 0.85, s * 0.5, -s * 0.8);
  ctx.bezierCurveTo(s * 1.1, -s * 0.75, s * 1.1, s * 0.2, 0, s * 0.95);
  ctx.closePath();
  ctx.fillStyle = '#e8304f'; ctx.fill();
  ctx.strokeStyle = '#8a1028'; ctx.lineWidth = Math.max(1, s * 0.1); ctx.stroke();
  ellipse(-s * 0.45, -s * 0.4, s * 0.18, s * 0.12, 'rgba(255,255,255,0.55)', -0.6); // shine
  ctx.restore();
}
