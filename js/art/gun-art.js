// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// What the guns look like. Each is drawn pointing right (+x) with the hand at (0, 0),
// and its nozzle in the gun's colour (GUNS in config.js). Used for the gun each animal
// holds (animals.js), gun pickups on the ground (pickups.js) and the weapon buttons (ui.js).

// Built from the shared shapes box() and poly() (shared/draw.js).
const METAL = '#5b5f66', DARK = '#2b2d31', MID = '#43464c', WOOD = '#8a5a30', OLIVE = '#5f6b3a', OLIVE_DARK = '#4a542d';

// Drawing for each gun, by its `sound` name in GUNS. len: how long it is (for fitting icons).
const GUN_ART = {
  pistol: { len: 26, draw(c) {
    poly([[0, 0], [5, 0], [3, 9], [-2, 9]], DARK);   // grip
    box(-2, -5, 19, 6, METAL);                      // slide
    box(-2, -6, 19, 1.5, MID);                      // top edge
    box(3, 1, 5, 1.5, DARK);                        // trigger
    box(17, -5.5, 6, 7, c);                         // fart nozzle
  } },
  smg: { len: 42, draw(c) {
    box(-11, -3, 9, 4, DARK);                        // stock
    box(-3, -5, 22, 8, '#4a4e55');                   // body
    box(0, -7, 14, 2, MID);                          // top rail
    poly([[8, 3], [13, 3], [15, 13], [10, 13]], DARK); // magazine
    poly([[0, 3], [5, 3], [3, 10], [-1, 10]], DARK);   // grip
    box(19, -3.5, 8, 4, MID);                        // barrel
    box(26, -4.5, 5, 6, c);                          // nozzle
  } },
  shotgun: { len: 52, draw(c) {
    poly([[-14, -3], [-2, -4], [-2, 3], [-14, 5]], WOOD); // stock
    box(-2, -4, 12, 7, '#4a4e55');                   // receiver
    poly([[0, 3], [5, 3], [3, 9], [-1, 9]], WOOD);     // grip
    box(10, -4, 24, 3, MID);                         // barrel
    box(10, -1, 20, 2.5, DARK);                      // tube under it
    box(14, -1.5, 9, 4, WOOD);                       // pump
    box(33, -5, 5, 6, c);                            // nozzle
  } },
  zooka: { len: 58, draw(c) {
    poly([[-12, -6], [-18, -8], [-18, 8], [-12, 6]], OLIVE_DARK); // back end
    box(-12, -6, 44, 12, OLIVE);                     // tube
    box(0, -6, 3, 12, OLIVE_DARK);                   // bands
    box(20, -6, 3, 12, OLIVE_DARK);
    box(8, -10, 7, 4, DARK);                         // sight
    poly([[4, 6], [9, 6], [8, 13], [3, 13]], DARK);    // grip
    poly([[32, -6], [40, -9], [40, 9], [32, 6]], c);   // flared fart horn
  } },
  sniper: { len: 64, draw(c) {
    poly([[-16, -3], [-3, -4], [-3, 3], [-16, 6]], WOOD); // stock
    box(-3, -4, 16, 7, '#4a4e55');                   // body
    poly([[0, 3], [5, 3], [3, 9], [-1, 9]], DARK);     // grip
    box(13, -2.5, 30, 3, MID);                       // long barrel
    box(2, -10, 13, 4, DARK);                        // scope
    box(0, -10.5, 3, 5, MID); box(13, -10.5, 3, 5, MID);
    box(42, -4, 6, 6, c);                            // nozzle
  } },
  bubble: { len: 40, draw(c) {
    poly([[0, 1], [5, 1], [3, 9], [-2, 9]], DARK);   // grip
    box(-6, -6, 16, 9, '#6d7fa8');                   // body
    ellipse(1, -10, 7, 6, c);                        // the bubble tank on top
    ellipse(-1, -12, 2.5, 2, 'rgba(255,255,255,0.7)');
    box(10, -3, 10, 3, MID);                         // pipe
    ring(25, -1.5, 5, c, 2.5);                       // bubble wand
  } },
};

// Draws gun `index` (into GUNS) at the current origin, pointing right.
const gunArt = index => GUN_ART[(GUNS[index] || GUNS[0]).sound] || GUN_ART.pistol;

function drawGunShape(index) {
  gunArt(index).draw((GUNS[index] || GUNS[0]).color);
}

// A gun icon centred on (x, y), shrunk to fit `size` wide.
function drawGunIcon(index, x, y, size, angle = 0) {
  const g = GUNS[index] || GUNS[0], art = gunArt(index);
  const k = size / art.len;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(k, k);
  ctx.translate(-11, -1); // every drawing is centred about 11 units in front of the hand
  art.draw(g.color);
  ctx.restore();
}
