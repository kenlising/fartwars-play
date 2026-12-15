# Fart Wars

A top-down browser shooter where every weapon is a fart. Play it at
https://kenlising.github.io/fartwars-play/

- **Classic**: survive waves of enemies on your own.
- **Bean Swarm**: an arcade shooter. Angry beans, chilis and broccoli fly in, line up and dive at
  you while you slide along the bottom farting upwards. Three lives; power-ups drop from divers.
  Your animal's skill unlocks at wave 2, and the SMG, Shotgun and Fartzooka at waves 3, 4 and 6.
- **3D**: play in 3D, over the shoulder or in **first person**:
  - **Brawl vs bots**: the battle royale against 5 computer players (Easy, Normal or Hard).
    Works offline, with nothing sent over the internet.
  - **Classic waves** and **Online battle**: the same Classic and multiplayer games, in 3D.
  - First person: click, then move the mouse to look; WASD walks the way you look; Esc frees
    the mouse. On phones the right thumb turns and fires. A radar shows who's around you.
- **5 maps** (Open Field, Barnyard, Desert Canyon, Snowy Pines, Bean Factory) for Classic and
  multiplayer, in 2D and 3D. Pick one with the 🗺️ Map button, or Random for a new one each game.
  Crates, walls, rocks, hay, pines and ice are **cover**: they block walking and shots, so you can
  hide behind them and pop out to shoot. Red **gas barrels** blow up when shot, hurting everyone
  nearby but the shooter (who gets the credit), setting off other barrels, and come back later.
- **6 guns**: Fart Pistol, SMG, Shotgun, Fartzooka, the long-range **Fart Sniper** and the
  **Bubble Blaster**, whose bubbles bounce off cover and walls (keys 1-6).
- **Boss rounds** in Classic: every 5th wave, **the Bean King**. He spits beans, calls for help at
  half health, and slams the ground (get out of the red circle!). After a slam he's dizzy and
  takes double damage. Beat him for big points and prizes.
- **Game modes** (3D Brawl, and private rooms, where the host picks): **Battle Royale** (the Fart
  Storm closes in), **King of the Hill** (stand in the zone to score; it moves now and then) and
  **Capture the Bean** (carry the giant bean to the pad; knock out the carrier to make them drop it).
- **Teams**: 2v2 or 3v3, with friendly fire off. Bots fill any empty places, so you can play
  teams with just a friend, or on your own. If someone joins or leaves mid-match, the teams are
  evened up again: bots make way or fill in, and if that isn't enough, a player (a bot first,
  otherwise the lowest scorer) moves across and everyone is told.
- **Lag compensation**: online, the host checks your shots against where everyone was on *your*
  screen when you fired (up to a quarter of a second back), so a hit you see is a hit you get.
- **Fair movement**: the host knows how fast each animal can really go (walking, Speed Boots,
  carrying the bean, dashing, flying off a jump pad), so a modified game can't speed up. A burst
  of late messages after a lag spike is fine, and a game that gets badly out of step is put back.
  No jump pads (or tunnels) while carrying the bean. On foot, nobody can walk through a wall or hide inside
  one either (leaps, jump pads and tunnels still take you over or under).
- **Away**: a player who goes quiet for a few seconds (switched tabs, connection stalled) is shown
  as 💤 away. They can't be hurt, shoot, hold the zone or keep the bean until they're back, so
  nobody farms free points off them. In a team match a bot stands in for them, and makes way when
  they're back.
- **The host leaving doesn't end the match**: in a private room, the player who takes over carries
  on from where it was (the time left, the map, the storm and everyone's points). As people come
  back in they get their points and team back. Each player's game proves who it was with a secret
  only it knows (only a fingerprint of it is ever shared), so nobody can take someone else's points.
- **Power-ups** to fight over: 👟 Speed Boots, 💥 Double Damage and 🛡️ Shield Bubble.
- **Kill cam**: when you're knocked out, the camera shows who got you and from where, with the
  gun they used and the health they had left.
- **Climbing**: every map has two raised **platforms** (wooden decks, hay lofts, rock ledges, snowy
  stages, factory catwalks) with steps up the front, and step marks show everything else you can
  climb. Walk into a platform, crate, hay bale, rock or ice block to climb on top. Bots climb
  them too, to fight from the high ground (more of them on harder levels). Up there you shoot
  over low cover, but you're out in the open. Walls, trees and barrels can't be climbed.
- **Changing cover**: wooden crates break after enough hits (and come back later). **Jump pads**
  fling you across the map, over cover, and **secret tunnels** take you from one end to the other.
- **Health**: 150, and it slowly comes back after 4 seconds out of a fight. No gun knocks out a
  healthy player in one shot. Bots (Easy, Normal, Hard) rest between bursts, don't all gang up on
  you, and can be dodged by moving. The numbers are in `js/config.js` (`PLAYER`, `GUNS`, `BRAWL`).
- **10 animals to play as**, each with its own skill (E, Shift, right-click, or the skill button).
- **Multiplayer**: a 3-minute battle royale for up to 10 players. A kill is worth 1 point,
  and helping with a kill (an assist) is worth 0.5. After 40 seconds the **Fart Storm** closes in:
  a wall of gas that hurts anyone outside the shrinking safe circle.

No build step and no installs: open `index.html` in a browser to play Classic.
Multiplayer and 3D Brawl need the page served over the web (for example on GitHub Pages).

## Where things are

The files are plain scripts that share globals (so the game also runs straight from disk),
loaded in the order listed in `index.html`. While it loads, a file only uses things from
files above it. Pieces used in more than one place live in `js/shared/`, so each thing is
written once.

| Folder | What's in it |
|---|---|
| `js/config.js` | **All the numbers to tweak**: guns, foods, animals, enemies, waves, sounds, multiplayer rules |
| `js/shared/` | Shared building blocks, used by everything else (below) |
| `js/core/` | App mode: installing and playing offline (`app.js`, with `manifest.webmanifest`, `sw.js` and `icons/` at the top), screen and scaling (`canvas.js`), keyboard, mouse and taps (`input.js`), thumbsticks and aim assist (`sticks.js`), the game loop (`loop.js`) |
| `js/effects/` | Particles, shake, pop-up text and common moments like explosions (`effects.js`); damage numbers, deflating knockouts, kill streaks, hit-pause, phone buzz (`feel.js`) |
| `js/audio/` | Fart sounds built from scratch (`fart-synth.js`) and playing everything, M mutes; the volume, and the Bear's snore downloaded only when a Bear is around (`sounds.js`) |
| `js/art/` | The 10 animals and facing their way (`animals.js`), the guns (`gun-art.js`) |
| `js/world/` | What's in the arena in both modes: the maps, their cover and barrels (`maps.js`), floor, obstacles and draw order (`arena.js`), shots (`bullets.js`), gas clouds, food, pickups, carrots |
| `js/skills/` | Animal skills: controls, timers and shared rules (`skills.js`), how they look (`skill-look.js`) |
| `js/screens/` | The main menu (`menu.js`), "Choose your animal" (`look.js`) and Settings: sound, volume, screen shake, vibration, aim help (`settings.js`) |
| `js/swarm/` | Bean Swarm: the foes, their flight paths and formation (`foes.js`), the game (`game.js`), animal skills reworked for it (`skills.js`), drawing and taps (`draw.js`) |
| `js/classic/` | Classic mode: the game flow (`game.js`), you, guns, enemies, items, skills, HUD and drawing |
| `js/mp/` | Multiplayer (below) |
| `js/brawl/` | 3D Brawl: starting it and drawing its labels (`brawl.js`), the computer players (`bots.js`) |
| `js/view3d/` | The 3D picture (below) |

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
| `modes.js` | King of the Hill and Capture the Bean: the zone and the bean (host), drawing them, the HUD line and arrow, and which mode and teams to play |
| `host-skills.js` | What each animal skill does in multiplayer (the host decides) |
| `host.js` | The match referee. Runs only in the hosting player's browser and decides hits, kills and points |
| `net.js` | Connections between players, matchmaking, room codes, and taking over when a host leaves |
| `client.js` | Shared multiplayer state, joining and leaving, and the per-frame update |
| `names.js` | Player names, invite links |
| `checks.js` | Cleans everything that arrives from another player before the game uses it |
| `messages.js` | Handles messages on both the host side and the player side |
| `draw.js` | Draws the arena, players, scoreboard and results |
| `screens.js` | The multiplayer menu and the room lobby |

`js/vendor/` holds the PeerJS library that multiplayer uses, and the Three.js 3D library (see its README).

### 3D Brawl and the 3D view (`js/brawl/`, `js/view3d/`)

The trick: **the game itself is still 2D**, in every mode. Classic and online battles keep their
own rules; the 3D view only draws them. 3D Brawl is a multiplayer match hosted in your own
browser (by `host.js`'s rules), with bots instead of people. Each bot moves itself and sends its
controls to the host, just as a connected player would. The 3D is a picture drawn on a second
canvas underneath the normal one, which stays on top for the HUD, the buttons and every tap.
Each frame the view copies the flat game across: a player's 3D spot is (x, height of a hop, y)
and its turn is the way it faces. Height is only for show. First person changes only the camera
and the controls: looking around turns one angle (the way you face on the map), and you aim
straight out from the middle of the screen.

| File | What it does |
|---|---|
| `kit.js` | Loads Three.js (only when a 3D game starts), shared materials and shapes, emoji pictures |
| `animal-3d.js` | The 10 animals and 4 guns built from spheres, cones and capsules (no model files), in a cute cartoon style (big heads, shiny eyes, rosy cheeks, toon shading and outlines), and animating them: walking, wagging, blinking, a tummy that grows with gas, rolls, leaps, naps and sneaking |
| `arena-3d.js` | The mown field, fence, trees, barn, sky and lights, and the Fart Storm's wall of gas |
| `view.js` | The camera (over the shoulder, or at your eyes with your gun in view), copying players, Classic's enemies, shots, gas, food and sparks into the scene, and finding the arena spot under the mouse |
| `fp.js` | First person: grabbing the mouse to look around, walking the way you look, aiming down the middle (with a nudge onto targets by the crosshair), the crosshair, radar and red hurt flash |
| `play3d.js` | The 3D menu (camera, bot difficulty, which game), and turning Classic or a multiplayer match into what the view draws, with names and floating numbers on top |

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

- App mode (`sw.js`) keeps a copy of the game's own files on the device for offline play; it
  never stores anything from other websites, and online it always uses the latest files.
- The game stores only the player's chosen name, animal, settings (sound, volume, shake,
  vibration, aim help, map, 3D choices) and best Classic score, on their own device.
- Multiplayer connects players' browsers directly, so the host can see each player's IP
  address and everyone can see the host's. The game warns about this in the multiplayer menu.
- Data from other players is never trusted: it is checked and size-limited
  (`js/mp/checks.js`, `host.js`), names are cleaned, text is only drawn on the canvas, and
  players who flood the host are disconnected.
- The page's security policy only allows the game's own files and the PeerJS
  matchmaking service. 3D Brawl only uses the game's own files: its bots run in your browser,
  and the 3D library is bundled (the tests check it matches the official release).

## Copyright

© 2026 kenlising. All rights reserved. The code, artwork and design may not be copied,
changed or shared without permission: see [LICENSE](LICENSE). PeerJS (`js/vendor/`) keeps its own MIT licence.
