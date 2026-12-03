# Fart Wars

A top-down browser shooter where every weapon is a fart. Play it at
https://kenlising.github.io/fartwars-play/

- **Classic**: survive waves of enemies on your own.
- **Bean Swarm**: an arcade shooter. Angry beans, chilis and broccoli fly in, line up and dive at
  you while you slide along the bottom farting upwards. Three lives; power-ups drop from divers.
  Your animal's skill unlocks at wave 2, and the SMG, Shotgun and Fartzooka at waves 3, 4 and 6.
- **10 animals to play as**, each with its own skill (E, Shift, right-click, or the skill button).
- **Multiplayer**: a 3-minute battle royale for up to 10 players. A kill is worth 1 point,
  and helping with a kill (an assist) is worth 0.5. After 40 seconds the **Fart Storm** closes in:
  a wall of gas that hurts anyone outside the shrinking safe circle.

No build step and no installs: open `index.html` in a browser to play Classic.
Multiplayer needs the page served over the web (for example on GitHub Pages).

## Where things are

The files are plain scripts that share globals (so the game also runs straight from disk),
loaded in the order listed in `index.html`. While it loads, a file only uses things from
files above it. Pieces used in more than one place live in `js/shared/`, so each thing is
written once.

| Folder | What's in it |
|---|---|
| `js/config.js` | **All the numbers to tweak**: guns, foods, animals, enemies, waves, sounds, multiplayer rules |
| `js/shared/` | Shared building blocks, used by everything else (below) |
| `js/core/` | Screen and scaling (`canvas.js`), keyboard, mouse and taps (`input.js`), thumbsticks and aim assist (`sticks.js`), the game loop (`loop.js`) |
| `js/effects/` | Particles, shake, pop-up text and common moments like explosions (`effects.js`); damage numbers, deflating knockouts, kill streaks, hit-pause, phone buzz (`feel.js`) |
| `js/audio/` | Fart sounds built from scratch (`fart-synth.js`) and playing everything, M mutes (`sounds.js`) |
| `js/art/` | The 10 animals and facing their way (`animals.js`), the guns (`gun-art.js`) |
| `js/world/` | What's in the arena in both modes: floor and draw order (`arena.js`), shots (`bullets.js`), gas clouds, food, pickups, carrots |
| `js/skills/` | Animal skills: controls, timers and shared rules (`skills.js`), how they look (`skill-look.js`) |
| `js/screens/` | The main menu (`menu.js`) and "Choose your animal" (`look.js`) |
| `js/swarm/` | Bean Swarm: the foes, their flight paths and formation (`foes.js`), the game (`game.js`), animal skills reworked for it (`skills.js`), drawing and taps (`draw.js`) |
| `js/classic/` | Classic mode: the game flow (`game.js`), you, guns, enemies, items, skills, HUD and drawing |
| `js/mp/` | Multiplayer (below) |

### Shared building blocks (`js/shared/`)

| File | What it does |
|---|---|
| `util.js` | Numbers and angles, tap areas (`inside`), weighted random picks, safe saved settings (`store`) |
| `draw.js` | Shapes (circle, ellipse, box, poly…), ground shadows, glows, bars, fonts and text that shrinks to fit |
| `widgets.js` | Screens and buttons: backgrounds, buttons, edge labels, titles, text blocks, toasts |
| `hud.js` | The HUD both modes show: health, gun slots, gas gauge, skill button, sound label |
| `motion.js` | Walking, staying in the arena, facing the way you walk, dash and leap |
| `rules.js` | Rules Classic and the multiplayer host share: starting loadout, shots, blast damage, gas |

### Multiplayer (`js/mp/`)

| File | What it does |
|---|---|
| `storm.js` | The Fart Storm: how the safe circle shrinks (host) and how it looks (everyone) |
| `host-skills.js` | What each animal skill does in multiplayer (the host decides) |
| `host.js` | The match referee. Runs only in the hosting player's browser and decides hits, kills and points |
| `net.js` | Connections between players, matchmaking, room codes, and taking over when a host leaves |
| `client.js` | Shared multiplayer state, joining and leaving, and the per-frame update |
| `names.js` | Player names, invite links |
| `checks.js` | Cleans everything that arrives from another player before the game uses it |
| `messages.js` | Handles messages on both the host side and the player side |
| `draw.js` | Draws the arena, players, scoreboard and results |
| `screens.js` | The multiplayer menu and the room lobby |

`js/vendor/` holds the PeerJS library that multiplayer uses (see its README).

### Tests and tools

| File | What it does |
|---|---|
| `tests/run.js` | Runs all the tests in a hidden Edge or Chrome window |
| `tests/smoke.js` | Quick checks: everything loads, Classic plays, nothing errors |
| `tests/multiplayer.js` | Four browser tabs play as four players: rooms, scoring, host takeover and attacks |
| `tests/browser.js` | Shared helpers the tests use to drive the browser |
| `tools/publish.js` | Publishes the game to the public site |

## Common changes

- **Balance** (damage, speed, gas cost, food value, match length, room size): `js/config.js`
- **Animals**: colours and skill settings (cooldown, size, damage) are in `ANIMALS` in `js/config.js`;
  the shapes are in `js/art/animals.js`. A new kind of skill needs code in `js/classic/skills.js`
  (Classic) and `js/mp/host-skills.js` (multiplayer), plus its look in `js/skills/skill-look.js`
- **Bean Swarm** (lives, speeds, rows of foes, power-ups, when guns and skills unlock): `SWARM` in `js/config.js`
- **Fart Storm** (when it starts, final size, damage): `STORM` in `js/config.js`
- **Something used in two places**: put it in `js/shared/` and call it from both
- **Sounds**: put the file in `sounds/` (no `#` in the name), then point to it in
  `SOUND_FILES` in `js/config.js`. Recordings not listed there are never published.

## Testing and publishing

Needs [Node.js](https://nodejs.org) 22 or newer, and Edge or Chrome.

```
node tests/run.js                                          # test this folder
node tools/publish.js "What changed"                       # publish to the public site
node tests/run.js https://kenlising.github.io/fartwars-play/  # test the live site (wait a minute after publishing)
```

The multiplayer tests use the real matchmaking service, so they need internet access
and take about two minutes. Publishing always commits with your private GitHub
"noreply" address, never your personal email.

## Privacy and security

- The game stores only the player's chosen name, animal, mute setting and best Classic score,
  on their own device.
- Multiplayer connects players' browsers directly, so the host can see each player's IP
  address and everyone can see the host's. The game warns about this in the multiplayer menu.
- Data from other players is never trusted: it is checked and size-limited
  (`js/mp/checks.js`, `host.js`), names are cleaned, text is only drawn on the canvas, and
  players who flood the host are disconnected.
- The page's security policy only allows the game's own files and the PeerJS
  matchmaking service.

## Copyright

© 2026 kenlising. All rights reserved. The code, artwork and design may not be copied,
changed or shared without permission: see [LICENSE](LICENSE). PeerJS (`js/vendor/`) keeps its own MIT licence.
