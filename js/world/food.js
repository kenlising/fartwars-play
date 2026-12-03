// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Gassy food lying around the arena; eating it refills the gas tank.
// Each item is a copy of an entry in FOODS (config.js) plus where it is: { ...food, x, y, bob }.
// Classic spawns and eats it in classic/items.js; in multiplayer the host does.
let foods = [];

// Food of a random kind (by FOODS weight) at (x, y).
const makeFood = (x, y, type = pickWeighted(FOODS)) => ({ ...FOODS[type], x, y, bob: Math.random() * 10 });

function drawFood() {
  const t = performance.now() / 1000;
  textStyle(28, '#fff', { align: 'center', base: 'middle' });
  for (const f of foods) {
    groundShadow(f.x, f.y + 16, 13, 4);
    ctx.fillText(f.icon, f.x, f.y + Math.sin(t * 3 + f.bob) * 3); // bobbing
  }
}
