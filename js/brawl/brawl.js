// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// 3D Brawl: you against computer players, drawn in 3D.
//
// The trick: the game itself is still flat (2D). It's a multiplayer match (the same
// rules, js/mp/host.js) hosted in your own browser, with bots (bots.js) instead of people.
// The multiplayer client (js/mp/client.js) moves you, reads your controls and handles what
// happens, exactly as online. Only the picture is different: instead of the 2D arena, the
// 3D view (js/view3d/) draws the same match every frame, over the shoulder or in first
// person, and the usual HUD goes on top (view3d/play3d.js).
// Nothing is sent over the internet.

// The 3D menu's Brawl button (view3d/play3d.js).
function startBrawl() {
  mpStart({ type: 'bots' }); // (stops before connecting: see client.js)
  mp.statusText = 'Loading the 3D arena…';
  const mode = mp.mode;
  view3d.init().then(() => {
    if (mp.mode !== mode || state !== 'mp' || mp.status !== 'connecting') return; // left while it loaded
    let bots = null;
    // the host's messages go to us as usual (hostOut), and its events to the bots too
    // the game mode and teams picked in the 3D menu (mp/modes.js); in teams, bots fill every other
    // place (you and 1 or 2 bots against 2 or 3), otherwise it's you against BRAWL.bots of them
    const rules = rulesChoice();
    const botsFor = n => (rules.teams ? n : BRAWL.bots);
    const host = createHost((to, msg) => { if (bots && msg.t === 'ev') bots.hear(msg.e); hostOut(to, msg); },
                            { quick: true, lobbySeconds: BRAWL.lobbySeconds, rules, fill: n => bots && bots.setCount(botsFor(n)) });
    mp.myId = 'host';
    host.addPlayer('host', playerName, myAnimal);
    bots = createBots(host, botsFor(rules.teams * 2 - 1), BRAWL.levels[botLevel]); // (difficulty: the 3D menu, view3d/play3d.js)
    const tick = host.tick;
    host.tick = dt => { bots.think(dt); tick(dt); }; // the bots decide, then the rules run
    mp.host = host; mp.bots = bots; mp.view3d = view3d;
    host.startMatch();
    mp.status = 'playing';
    hostClock.start();
  }).catch(e => {
    if (mp.mode !== mode || state !== 'mp') return;
    mp.status = 'failed';
    mp.statusText = /3D/.test(String(e && e.message)) ? e.message : 'Could not load the 3D arena. Check your connection and try again.';
  });
}

// Switching to another tab or app pauses the bots (online, the match has to keep going for
// everyone else; here it's only you, so nothing happens while you're away).
document.addEventListener('visibilitychange', () => {
  if (!(mp.mode && mp.mode.type === 'bots') || mp.status !== 'playing') return; // (only 3D Brawl: an online match must keep going)
  if (document.hidden) hostClock.stop();
  else hostClock.start();
});
