// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Drawing kit: the basic shapes and text helpers every other drawing file builds on.
// Everything draws on the shared canvas context `ctx` (core/canvas.js).

// ---------- shapes ----------

function circle(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

function ring(x, y, r, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
}

function ellipse(x, y, rx, ry, color, rot = 0) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill();
}

function box(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// A filled shape through points [[x, y], ...].
function poly(points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
}

const tri = (x1, y1, x2, y2, x3, y3, color) => poly([[x1, y1], [x2, y2], [x3, y3]], color);

// The soft dark oval under things that float or fly (food, pickups, carrots, a leaping frog).
const groundShadow = (x, y, rx, ry, alpha = 0.35) => ellipse(x, y, rx, ry, `rgba(0,0,0,${alpha})`);

// A soft round glow fading out from `color` (#rrggbb) in the middle. alpha: 2 hex digits.
function glow(x, y, r, color, alpha = 'bb') {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color + alpha); g.addColorStop(1, color + '00');
  circle(x, y, r, g);
}

// A bar filled to `frac` (0..1) over a dark background, e.g. health. pad: background border.
function drawBar(x, y, w, h, frac, color, pad = 0) {
  box(x - pad, y - pad, w + pad * 2, h + pad * 2, '#000a');
  box(x, y, w * clamp(frac, 0, 1), h, color);
}
const hpColor = hp => (hp > PLAYER.maxHp * 0.3 ? '#2ecc71' : '#e74c3c'); // green, red when low (under 30%)

// ---------- text ----------

// The game's font, with colour emoji fallbacks so icons like 🥫 show on every device.
const font = (size, bold = false) =>
  `${bold ? 'bold ' : ''}${size}px system-ui, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;

// Sets the whole text style at once.
function textStyle(size, color, { bold = false, align = 'left', base = 'top' } = {}) {
  ctx.font = font(size, bold);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = base;
}

// Shrinks the font (from `size` down) so the widest of `lines` fits in maxW. Returns the size used.
function fitFont(lines, size, maxW, bold = false) {
  ctx.font = font(size, bold);
  const widest = Math.max(1, ...[].concat(lines).map(l => ctx.measureText(l).width));
  const fitted = Math.min(size, size * maxW / widest);
  ctx.font = font(fitted, bold);
  return fitted;
}

// Text with a dark drop shadow, readable over anything (pop-ups, names, damage numbers).
function shadowText(text, x, y, color) {
  ctx.fillStyle = '#000'; ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
