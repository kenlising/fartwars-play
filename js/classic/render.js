// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Draws each frame: the current screen, or Classic's arena (world/arena.js) and HUD (classic/hud.js).
function draw() {
  if (!showing3d()) view3d.show(false); // the 3D view: only while a game is played in 3D (view3d/play3d.js)
  if (fp.locked && !fpOn()) fpUnlock(); // (first person over, or paused: give the mouse back)
  cv.style.cursor = fpOn() && !touchMode && !fp.locked ? 'none' : ''; // (pointing in first person: the drawn crosshair is the pointer)
  if (state === 'menu3d') return drawMenu3d();                // the 3D menu (view3d/play3d.js)
  if (state === 'mp' || state === 'mpmenu') return mpDraw(); // multiplayer and 3D Brawl (mp/draw.js)
  if (state === 'look') return drawLook();                    // choosing an animal (screens/look.js)
  if (state === 'settings') return drawSettings();            // sound, shake, vibration, aim help (screens/settings.js)
  if (state === 'swarm') return drawSwarm();                  // Bean Swarm (swarm/draw.js)
  if (showing3d()) { draw3d(classicScene()); return drawClassicHud(); } // Classic in 3D (view3d/play3d.js)
  drawWorld(CLASSIC_WORLD.w, CLASSIC_WORLD.h, cam.x, cam.y, {
    empty: state === 'menu',
    under: drawEnemies,
    actors: () => { if (state === 'play') drawPlayer(); },
  });
  drawClassicHud();
}
