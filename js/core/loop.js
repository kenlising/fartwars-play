// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Main loop: update then draw, once per animation frame.
let last = performance.now();

function loop(t) {
  const dt = Math.min(0.033, (t - last) / 1000); // cap the step so a lag spike doesn't teleport things
  last = t;
  update(dt);
  draw();
  sfx.rumble(stormRumble()); // the Fart Storm's rumble (mp/storm.js)
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

console.info('Fart Wars ' + AUTHOR + '. Copying or reusing this code without permission is not allowed (see LICENSE).');
