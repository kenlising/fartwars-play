// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Draws each frame: the current screen, or Classic's arena (world/arena.js) and HUD (classic/hud.js).
function draw() {
  if (state === 'mp' || state === 'mpmenu') return mpDraw(); // multiplayer (mp/draw.js)
  if (state === 'look') return drawLook();                    // choosing an animal (screens/look.js)
  if (state === 'swarm') return drawSwarm();                  // Bean Swarm (swarm/draw.js)
  drawWorld(CLASSIC_WORLD.w, CLASSIC_WORLD.h, cam.x, cam.y, {
    empty: state === 'menu',
    under: drawEnemies,
    actors: () => { if (state === 'play') drawPlayer(); },
  });
  drawClassicHud();
}
