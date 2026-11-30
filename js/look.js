// "Choose your animal" screen. Opened from the main menu, the multiplayer menu and
// a room's lobby. Tapping an animal picks it (and saves it); Done goes back.
let lookReturn = 'menu';   // the state to go back to
let lookOnClose = null;    // extra work when the screen closes (the lobby tells the host)

function openLook(returnTo, onClose = null) {
  lookReturn = returnTo;
  lookOnClose = onClose;
  resetTouch();
  mouse.down = false;
  state = 'look';
}

function closeLook() {
  state = lookReturn;
  if (lookOnClose) { const f = lookOnClose; lookOnClose = null; f(myAnimal); }
}

function lookLayout() {
  const cols = W >= H ? 5 : 2; // phones held upright get 2 big columns
  const rows = Math.ceil(ANIMALS.length / cols);
  const gap = 10;
  const size = Math.min(150, (W - 40 - gap * (cols - 1)) / cols, (H - 260 - gap * (rows - 1)) / rows);
  const gridW = cols * size + (cols - 1) * gap;
  const x0 = W / 2 - gridW / 2;
  const y0 = Math.max(90, H / 2 - (rows * (size + gap) + 70) / 2);
  const cards = ANIMALS.map((a, i) => ({
    x: x0 + (i % cols) * (size + gap), y: y0 + Math.floor(i / cols) * (size + gap), w: size, h: size,
  }));
  const bottom = y0 + rows * (size + gap);
  return { cards, size, y0, skillY: bottom + 4, done: { x: W / 2 - 100, y: bottom + 40, w: 200, h: 46 } };
}

function drawLook() {
  applyViewTransform();
  ctx.fillStyle = '#121318'; ctx.fillRect(0, 0, W, H);
  drawSoundIndicator();
  const L = lookLayout();
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui';
  ctx.fillText('Choose your animal', W / 2, L.y0 - 20, W - 20);

  const t = performance.now() / 1000;
  L.cards.forEach((c, i) => {
    const picked = i === myAnimal;
    ctx.fillStyle = picked ? '#3a3d26' : '#1e2027';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.strokeStyle = picked ? '#d4dc5a' : '#333';
    ctx.lineWidth = picked ? 3 : 1;
    ctx.strokeRect(c.x, c.y, c.w, c.h);
    const r = c.w * 0.22;
    ctx.save();
    ctx.translate(c.x + c.w / 2, c.y + c.h * 0.5);
    drawAnimal(i, r, picked ? t * 2 : Math.PI / 2); // the picked one looks around
    ctx.restore();
    ctx.fillStyle = picked ? '#fff' : '#bbb';
    ctx.font = `${picked ? 'bold ' : ''}${Math.max(11, Math.min(15, c.w * 0.14))}px system-ui`;
    ctx.textBaseline = 'bottom';
    ctx.fillText(ANIMALS[i].name, c.x + c.w / 2, c.y + c.h - 4, c.w - 6);
  });

  // what the chosen animal's skill does
  const sk = ANIMALS[myAnimal].skill;
  ctx.textBaseline = 'top'; ctx.font = '15px system-ui';
  ctx.fillStyle = sk ? '#c8e65a' : '#888';
  ctx.fillText(sk ? `Skill: ${sk.name}. ${sk.desc} (every ${sk.cooldown}s)` : 'No special skill yet',
               W / 2, L.skillY, W - 20);

  ctx.fillStyle = '#d4dc5a'; ctx.fillRect(L.done.x, L.done.y, L.done.w, L.done.h);
  ctx.fillStyle = '#111'; ctx.font = 'bold 18px system-ui'; ctx.textBaseline = 'middle';
  ctx.fillText(`Done: play as ${ANIMALS[myAnimal].name}`, W / 2, L.done.y + L.done.h / 2, L.done.w - 10);
}

function lookTap(x, y) {
  const L = lookLayout();
  const i = L.cards.findIndex(c => inside(x, y, c));
  if (i >= 0) { setMyAnimal(i); return; }
  if (inside(x, y, L.done)) closeLook();
  else if (inside(x, y, soundRect())) sfx.toggleMute();
}

addEventListener('keydown', e => {
  if (state === 'look' && (e.key === 'Escape' || e.key === 'Enter')) {
    e.stopImmediatePropagation(); // so Esc doesn't also leave the room behind this screen
    closeLook();
  }
});
