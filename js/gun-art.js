// What the guns look like. Each is drawn pointing right (+x) with the hand at (0, 0),
// and its nozzle in the gun's colour (GUNS in config.js). Used for the gun each animal
// holds (animals.js), gun pickups on the ground (pickups.js) and the weapon buttons (ui.js).

function gunRect(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function gunPoly(points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
}

const METAL = '#5b5f66', DARK = '#2b2d31', MID = '#43464c', WOOD = '#8a5a30', OLIVE = '#5f6b3a', OLIVE_DARK = '#4a542d';

// Drawing for each gun, by its `sound` name in GUNS. len: how long it is (for fitting icons).
const GUN_ART = {
  pistol: { len: 26, draw(c) {
    gunPoly([[0, 0], [5, 0], [3, 9], [-2, 9]], DARK);   // grip
    gunRect(-2, -5, 19, 6, METAL);                      // slide
    gunRect(-2, -6, 19, 1.5, MID);                      // top edge
    gunRect(3, 1, 5, 1.5, DARK);                        // trigger
    gunRect(17, -5.5, 6, 7, c);                         // fart nozzle
  } },
  smg: { len: 42, draw(c) {
    gunRect(-11, -3, 9, 4, DARK);                        // stock
    gunRect(-3, -5, 22, 8, '#4a4e55');                   // body
    gunRect(0, -7, 14, 2, MID);                          // top rail
    gunPoly([[8, 3], [13, 3], [15, 13], [10, 13]], DARK); // magazine
    gunPoly([[0, 3], [5, 3], [3, 10], [-1, 10]], DARK);   // grip
    gunRect(19, -3.5, 8, 4, MID);                        // barrel
    gunRect(26, -4.5, 5, 6, c);                          // nozzle
  } },
  shotgun: { len: 52, draw(c) {
    gunPoly([[-14, -3], [-2, -4], [-2, 3], [-14, 5]], WOOD); // stock
    gunRect(-2, -4, 12, 7, '#4a4e55');                   // receiver
    gunPoly([[0, 3], [5, 3], [3, 9], [-1, 9]], WOOD);     // grip
    gunRect(10, -4, 24, 3, MID);                         // barrel
    gunRect(10, -1, 20, 2.5, DARK);                      // tube under it
    gunRect(14, -1.5, 9, 4, WOOD);                       // pump
    gunRect(33, -5, 5, 6, c);                            // nozzle
  } },
  zooka: { len: 58, draw(c) {
    gunPoly([[-12, -6], [-18, -8], [-18, 8], [-12, 6]], OLIVE_DARK); // back end
    gunRect(-12, -6, 44, 12, OLIVE);                     // tube
    gunRect(0, -6, 3, 12, OLIVE_DARK);                   // bands
    gunRect(20, -6, 3, 12, OLIVE_DARK);
    gunRect(8, -10, 7, 4, DARK);                         // sight
    gunPoly([[4, 6], [9, 6], [8, 13], [3, 13]], DARK);    // grip
    gunPoly([[32, -6], [40, -9], [40, 9], [32, 6]], c);   // flared fart horn
  } },
};

// Draws gun `index` (into GUNS) at the current origin, pointing right.
function drawGunShape(index) {
  const g = GUNS[index] || GUNS[0];
  (GUN_ART[g.sound] || GUN_ART.pistol).draw(g.color);
}

// A gun icon centred on (x, y), shrunk to fit `size` wide.
function drawGunIcon(index, x, y, size, angle = 0) {
  const g = GUNS[index] || GUNS[0];
  const art = GUN_ART[g.sound] || GUN_ART.pistol;
  const k = size / art.len;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(k, k);
  ctx.translate(-11, -1); // every drawing is centred about 11 units in front of the hand
  art.draw(g.color);
  ctx.restore();
}
