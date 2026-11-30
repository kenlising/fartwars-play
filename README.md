# Fart Wars

A top-down browser shooter where every weapon is a fart. Play it at
https://kenlising.github.io/fartwars-play/

- **Classic**: survive waves of enemies on your own.
- **10 animals to play as**, each with its own skill (E, Shift, right-click, or the skill button).
- **Multiplayer**: a 3-minute battle royale for up to 10 players. A kill is worth 1 point,
  and helping with a kill (an assist) is worth 0.5.

No build step and no installs: open `index.html` in a browser to play Classic.
Multiplayer needs the page served over the web (for example on GitHub Pages).

## Where things are

The files are plain scripts that share globals, loaded in the order listed in
`index.html`. Each file only uses things from files above it when it loads.

| File | What it does |
|---|---|
| `index.html` | The page, its security policy, and the script load order |
| `css/style.css` | Full-screen canvas, no scrolling or zooming on phones |
| `js/canvas.js` | Screen size and scaling (the game always sees at least 520×520 units) |
| `js/input.js` | Keyboard, mouse, and the on-screen thumbsticks on phones |
| `js/config.js` | **All the numbers to tweak**: guns, foods, animals, enemies, waves, sounds, multiplayer rules |
| `js/effects.js` | Particles, screen shake, pop-up text |
| `js/feel.js` | Damage numbers, deflating knockouts, kill-streak callouts, hit-pause, phone buzz |
| `js/fart-synth.js` | Builds fart sounds from scratch |
| `js/sounds.js` | Plays the recordings in `sounds/` plus the built farts; M mutes |
| `js/player.js` | Classic: moving the player, switching weapons, drawing them |
| `js/gun-art.js` | What the guns look like (held, on the ground, and on the weapon buttons) |
| `js/weapons.js` | Firing, bullets and the Fartzooka's rockets |
| `js/enemies.js` | Classic: enemy types and how they chase you |
| `js/pickups.js` | Health packs and new guns that enemies drop |
| `js/clouds.js` | Fart clouds and the damage they deal over time |
| `js/food.js` | Gassy food that refills your gas gauge |
| `js/animals.js` | Draws the 10 animals players can be, holding their gun |
| `js/look.js` | The "Choose your animal" screen |
| `js/skills.js` | Animal skills: controls (E / Shift / right-click / skill button), timers, moves, carrots, effects |
| `js/skills-classic.js` | What each animal skill does in Classic |
| `js/game.js` | The game's states (menu, playing, dead, multiplayer) and the main update |
| `js/render.js` | Draws the classic game each frame |
| `js/ui.js` | Main menu, HUD, weapon slots and the gas gauge |
| `js/main.js` | Starts the game loop |

### Multiplayer (`js/mp/`)

| File | What it does |
|---|---|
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
  the shapes are in `js/animals.js`. A new kind of skill needs code in `js/skills-classic.js`
  (Classic) and `js/mp/host-skills.js` (multiplayer), plus its look in `js/skills.js`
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
