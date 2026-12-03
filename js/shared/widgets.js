// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Screen widgets shared by every menu and HUD: backgrounds, buttons, labels, titles,
// blocks of text and toasts. Sizes are in game units (core/canvas.js); r is { x, y, w, h }.

// A fresh screen: reset to game units and fill it with the background colour.
function clearScreen(color = '#121318') {
  applyViewTransform();
  box(0, 0, W, H, color);
}

// Darkens everything already drawn (behind menus and messages).
const dimScreen = (color = '#000a') => box(0, 0, W, H, color);

// A filled button with a dark label. With `sub`, a bold title and a smaller line under it.
function drawButton(r, label, color, { sub = null, enabled = true, size = 15 } = {}) {
  ctx.globalAlpha = enabled ? 1 : 0.4;
  box(r.x, r.y, r.w, r.h, color);
  const cx = r.x + r.w / 2;
  if (sub) {
    textStyle(20, '#111', { bold: true, align: 'center' });
    ctx.fillText(label, cx, r.y + 8, r.w - 10);
    textStyle(13, '#111', { align: 'center' });
    ctx.fillText(sub, cx, r.y + 34, r.w - 10);
  } else {
    textStyle(size, '#111', { bold: true, align: 'center', base: 'middle' });
    ctx.fillText(label, cx, r.y + r.h / 2, r.w - 10);
  }
  ctx.globalAlpha = 1;
}

// A dark box with an outline (Back, the animal and name buttons, the animal cards).
function drawFrame(r, { fill = null, stroke = '#555', width = 1.5 } = {}) {
  if (fill) box(r.x, r.y, r.w, r.h, fill);
  ctx.strokeStyle = stroke; ctx.lineWidth = width;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
}

// A text-only button along the right edge (Sound, Pause, Leave).
function drawEdgeLabel(r, text, color = '#aaa') {
  textStyle(15, color, { align: 'right', base: 'middle' });
  ctx.fillText(text, r.x + r.w - 10, r.y + r.h / 2);
}

// A big centred title starting at y, shrunk to fit narrow screens. Returns its size.
function drawTitle(text, y, size, color = '#fff') {
  const s = fitFont(text, size, W - 40, true);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText(text, W / 2, y);
  return s;
}

// Centred lines of text from y down, all shrunk together to fit. Returns where they end.
function drawLines(lines, y, size, color, spacing = 1.5) {
  const s = fitFont(lines, size, W - 40);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y + i * s * spacing));
  return y + lines.length * s * spacing;
}

// A full-screen message: big title with lines under it (YOU DIED, PAUSED).
function centerText(title, sub) {
  dimScreen();
  drawTitle(title, H / 2 - 130, 64);
  drawLines(sub.split('\n'), H / 2 - 40, 19, '#fff');
}

// A short message in a dark strip near the bottom (fades out as t runs down to 0).
function drawToast(text, t) {
  textStyle(16, '#c8e65a', { bold: true, align: 'center', base: 'middle' });
  const w = ctx.measureText(text).width + 30;
  ctx.globalAlpha = Math.min(1, t * 2);
  box(W / 2 - w / 2, H - 140, w, 36, '#000c');
  ctx.fillStyle = '#c8e65a'; ctx.fillText(text, W / 2, H - 122);
  ctx.globalAlpha = 1;
}
