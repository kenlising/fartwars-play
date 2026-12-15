// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Game balance lives here. Tweak these numbers to change how the game feels.

// Weapons, in slot order (keys 1-4). Every gun runs on the same gas tank.
//   delay: seconds between shots   dmg: damage per hit   speed: projectile speed (px/s)
//   spread: random aim wobble (radians)   pellets: projectiles per shot
//   cost: gas used per shot (the tank holds PLAYER.maxGas)
//   life: seconds a projectile flies before fading (default 1.2)
//   tag: short label shown on the gun's pickup   sound: which shot sound to play (see sounds.js)
//   cloud: leaves a fart cloud that hurts enemies standing in it
//     count: number of puffs   reach: how far the puffs spread (px)   radius: puff size (px)
//     duration: seconds the cloud lingers   dps: damage per second to enemies inside
//   rocket: the shot flies to where you aimed (or the first enemy it hits) and explodes
//     blastRadius: explosion size (px)   blastDmg: damage at the centre of the blast
const GUNS = [
  { name: 'Fart Pistol',  tag: 'P',  sound: 'pistol',  delay: 0.28, dmg: 25, speed: 900,  spread: 0.03, pellets: 1, cost: 2,   color: '#d4dc5a' },
  { name: 'Fart SMG',     tag: 'S',  sound: 'smg',     delay: 0.07, dmg: 9,  speed: 1000, spread: 0.10, pellets: 1, cost: 0.8, color: '#9be06a' },
  { name: 'Fart Shotgun', tag: 'SG', sound: 'shotgun', delay: 0.75, dmg: 12, speed: 800,  spread: 0.35, pellets: 8, cost: 7,   color: '#c9b04a',
    life: 0.35,
    cloud: { count: 8, reach: 170, radius: 34, duration: 3, dps: 18 } },
  { name: 'Fartzooka',    tag: 'Z',  sound: 'zooka',   delay: 1.2,  dmg: 0,  speed: 650,  spread: 0,    pellets: 1, cost: 22,  color: '#9a7440',
    life: 1.1,
    rocket: { blastRadius: 120, blastDmg: 110 },
    cloud: { count: 14, reach: 150, radius: 55, duration: 6, dps: 25 } },
  // slow, long range, hits hard: 2 hits knock out a healthy animal (still never one), and each shot
  // goes through the first animal it hits (`pierce`) to hit one behind it
  { name: 'Fart Sniper',  tag: 'SN', sound: 'sniper',  delay: 1.1,  dmg: 105, speed: 2200, spread: 0,   pellets: 1, cost: 9,   color: '#e8e8ff',
    life: 0.9, sniper: true, pierce: 1 },
  // bubbles that bounce off cover and the arena's edge (`bounce` times) before they pop
  { name: 'Bubble Blaster', tag: 'BB', sound: 'bubble', delay: 0.24, dmg: 16, speed: 520,  spread: 0.08, pellets: 1, cost: 3,   color: '#7fd0ff',
    life: 2.2, bounce: 3, bubble: true },
];

// Recorded sounds. Gun sounds are matched by the gun's `sound` name above; 'eat' plays when you eat food;
// 'skunk' and 'snore' are animal skills (which skill uses which recording: skill() in sounds.js).
// Anything not listed here uses the built-in synthesised sound from sounds.js.
//   file: path to the audio file   vol: volume (0-1)
//   maxVoices: most copies allowed to play at once (the oldest is cut off)
//   vary: random pitch change per play (0.05 = up to 5% higher/lower)
const SOUND_FILES = {
  pistol:  { file: 'sounds/fart-3.mp3',  vol: 0.9 },
  smg:     { file: 'sounds/fart-3.mp3',  vol: 0.55, maxVoices: 4, vary: 0.06 },
  shotgun: { file: 'sounds/fart-5.mp3',  vol: 1.0,  maxVoices: 2 },
  zooka:   { file: 'sounds/fart-29.mp3', vol: 1.0,  maxVoices: 2 },
  eat:     { file: 'sounds/nomnomnomnom.mp3', vol: 1.0, maxVoices: 1 },
  skunk:   { file: 'sounds/fart-11.mp3', vol: 1.0, maxVoices: 2 },
  // the first snore of sounds/snore.mp3 (the whole recording is 37 s, too big to download for a 2 s nap)
  // lazy: the biggest file the game uses, so it's only downloaded when a Bear is around (sfx.need)
  snore:   { file: 'sounds/snore-short.wav', vol: 1.0, maxVoices: 2, lazy: true },
};

// Animals players can choose to look like (drawn by js/animals.js).
//   fur: main colour   dark/light: colours for ears, snout, patches and so on
//   skill: the animal's special move (E / Shift / right-click, or the skill button on phones).
//     Classic: js/skills-classic.js   Multiplayer: js/mp/host-skills.js
//     cooldown: seconds before it can be used again   dur: how long it lasts (seconds)
//     dmg: damage dealt   radius: how far it reaches (px)
//     cloud: fart cloud it leaves (count/reach/radius like the guns' clouds,
//            duration: seconds it lingers, dps: damage per second to others inside)
const ANIMALS = [
  { id: 'pig',    name: 'Pig',   fur: '#f4a3b5', dark: '#e07b96', light: '#fbd0da',
    // roll the way you're moving (or aiming), dropping a puff every `every` seconds
    skill: { kind: 'roll', name: 'Hog Roll', desc: 'Roll forward, leaving a trail of farts',
             cooldown: 10, dur: 0.5, speed: 720, every: 0.05, cloud: { radius: 34, duration: 4, dps: 22 } } },
  { id: 'skunk',  name: 'Skunk', fur: '#2e2e33', dark: '#18181b', light: '#f5f5f5',
    // bigger than the Fartzooka's cloud (14 puffs, reach 150, radius 55)
    skill: { kind: 'stink', name: 'Stink Bomb', desc: 'A huge fart cloud all around you',
             cooldown: 15, cloud: { count: 20, reach: 200, radius: 62, duration: 6, dps: 25 } } },
  { id: 'cat',    name: 'Cat',   fur: '#f5a742', dark: '#d9822b', light: '#ffd9e0',
    // for `dur` seconds, a hit that would knock you out leaves you on 1 health instead
    skill: { kind: 'nine', name: 'Nine Lives', desc: 'Survive the next knockout on 1 health',
             cooldown: 20, dur: 8 } },
  { id: 'dog',    name: 'Dog',   fur: '#c98d4f', dark: '#7a4f2a', light: '#ecd2ad',
    // pulls food and gun pickups within `radius` towards you at `speed` for `dur` seconds
    skill: { kind: 'fetch', name: 'Fetch!', desc: 'Pull nearby food and guns to you',
             cooldown: 12, dur: 1, radius: 420, speed: 900 } },
  { id: 'bear',   name: 'Bear',  fur: '#8d5a3b', dark: '#5e3a24', light: '#d4a77a',
    // can't move or shoot; takes only `taken` of the damage and heals `heal` over the nap
    skill: { kind: 'hibernate', name: 'Hibernate', desc: 'Curl up: almost no damage, and heal',
             cooldown: 18, dur: 2, taken: 0.1, heal: 40 } },
  { id: 'frog',   name: 'Frog',  fur: '#6cc24a', dark: '#3f8f2c', light: '#c6ec9f',
    // jump up to `range` towards your aim; can't be hit in the air; splash on landing
    skill: { kind: 'leap', name: 'Leap', desc: 'Jump where you aim and land with a fart splash',
             cooldown: 10, dur: 0.45, range: 380, radius: 110, dmg: 40,
             cloud: { count: 6, reach: 60, radius: 40, duration: 3, dps: 15 } } },
  { id: 'panda',  name: 'Panda', fur: '#f2f2f2', dark: '#1e1e1e', light: '#ffffff',
    // fills your gas tank, and shooting costs no gas for `dur` seconds
    skill: { kind: 'bamboo', name: 'Bamboo Bloat', desc: 'Full gas, and free shots for a while',
             cooldown: 20, dur: 5 } },
  { id: 'fox',    name: 'Fox',   fur: '#e2642c', dark: '#3a2418', light: '#fff4e6',
    // invisible to other players (and enemies lose track of you) for `dur` seconds
    skill: { kind: 'sneak', name: 'Sly Sneak', desc: 'Turn invisible to enemies for a few seconds',
             cooldown: 16, dur: 4 } },
  { id: 'bunny',  name: 'Bunny', fur: '#c9c3d6', dark: '#9d95b0', light: '#f7b6c8',
    // throw a carrot up to `range` towards your aim; it lands after `dur` seconds and bursts
    skill: { kind: 'carrot', name: 'Carrot Toss', desc: 'Throw a carrot that bursts into a fart cloud',
             cooldown: 8, dur: 0.55, range: 450, radius: 80, dmg: 30,
             cloud: { count: 10, reach: 90, radius: 42, duration: 5, dps: 20 } } },
  { id: 'cow',    name: 'Cow',   fur: '#f5f5f0', dark: '#262626', light: '#f4a8b4',
    // charge the way you're moving (or aiming); anyone you hit takes `dmg` and is knocked `push` px
    skill: { kind: 'stampede', name: 'Stampede', desc: 'Charge and knock everyone aside',
             cooldown: 12, dur: 0.55, speed: 620, dmg: 20, push: 150,
             cloud: { count: 8, reach: 70, radius: 40, duration: 4, dps: 18 } } },
];

// Gassy food scattered around the map. Walk over it to refill your gas tank.
//   gas: how much it refills   weight: how often it spawns compared to the others
const FOODS = [
  { name: 'Canned Beans', icon: '🥫', gas: 45, weight: 1 },
  { name: 'Broccoli',     icon: '🥦', gas: 30, weight: 2 },
  { name: 'Ice Cream',    icon: '🍦', gas: 25, weight: 2 },
  { name: 'Oats',         icon: '🥣', gas: 20, weight: 3 },
  { name: 'Soda',         icon: '🥤', gas: 15, weight: 3 },
];

const FOOD_SPAWN = {
  startCount: 4,        // food on the map when a game starts
  max: 6,               // never more than this many on the map at once
  every: 3.5,           // seconds between new food spawns
};

// Enemy types.
//   minWave: first wave it can appear in   chance: odds of spawning (checked top to bottom)
//   The last entry is the fallback when no other type is picked.
const ENEMY_TYPES = [
  { kind: 'tank',   minWave: 3, chance: 0.15, r: 26, hp: 200, speed: 45,  dmg: 25, color: '#9b59b6', pts: 50 },
  { kind: 'runner', minWave: 2, chance: 0.25, r: 11, hp: 25,  speed: 100, dmg: 8,  color: '#fc9867', pts: 15 },
  { kind: 'grunt',  minWave: 1, chance: 1,    r: 16, hp: 50,  speed: 75,  dmg: 12, color: '#e74c3c', pts: 10 },
];

// Balance (checked so no gun knocks out a healthy player in one shot, and a fight lasts long
// enough to react): with 150 health the Pistol takes 6 hits, the SMG about a second of
// steady fire, the Shotgun two point-blank blasts, the Fartzooka a direct hit and then some.
//   regenDelay/regenRate: out of a fight this many seconds, you heal this much a second
//   hitPad: how close a shot has to pass a player's edge to hit (a little generous, so good aim pays)
const PLAYER = { radius: 16, maxHp: 150, speed: 260, maxGas: 100, regenDelay: 4, regenRate: 12, hitPad: 7 };

// Classic: the arena is bigger than the screen and the camera follows you around it.
const CLASSIC_WORLD = { w: 1600, h: 1100 };

// Classic boss rounds: every `every`th wave, the Bean King (js/classic/boss.js).
//   hp grows by hpGrowth for each boss you've already beaten
//   slam: every so often he stops, a red circle warns where he'll land, then BOOM (dodge out of it!)
//         after a slam he's dizzy for `dizzy` seconds and takes `weak` times the damage: hit him then
//   spit: a fan of `count` beans at you   summon: at `at` of his health, `count` gas monsters join in
const BOSS = {
  every: 5, name: 'The Bean King', r: 46, hp: 1400, hpGrowth: 0.3, speed: 40, dmg: 30, color: '#9a4a2a', pts: 500,
  slam: { every: 7, warn: 1.1, radius: 170, dmg: 35 }, dizzy: 2.6, weak: 2,
  spit: { every: 2.6, count: 5, spread: 0.7, speed: 330, dmg: 12 },
  summon: { at: 0.5, count: 4 },
};

const WAVES = {
  baseCount: 4,         // enemies in wave 0
  perWave: 2,           // extra enemies each wave
  hpGrowth: 0.08,       // enemies get 8% more health each wave
  firstDelay: 1.5,      // seconds before wave 1
  betweenDelay: 2.5,    // seconds between waves
};

// Bean Swarm: the arcade mode (js/swarm/). Foods fly in, line up and dive at you.
const SWARM = {
  lives: 3, maxLives: 5,
  speed: 360,            // how fast you slide left and right
  gasRegen: 5,           // gas a second you get back by yourself (guns cost gas as in Classic)
  // when things unlock: your animal's skill, and each gun (by wave; the Fart Pistol from the start)
  unlock: { skill: 2, guns: [1, 3, 4, 6, 8, 10] },
  foes: [                // rows of the formation, from the top: art, health (a pistol toot does 25),
    { kind: 'broc',  hp: 50, pts: 150, r: 18 },  // points (double while diving)
    { kind: 'chili', hp: 25, pts: 80,  r: 15 },
    { kind: 'chili', hp: 25, pts: 80,  r: 15 },
    { kind: 'bean',  hp: 25, pts: 50,  r: 14 },
    { kind: 'bean',  hp: 25, pts: 50,  r: 14 },
  ],
  maxCols: 10, gapX: 54, gapY: 42, top: 96, sway: 40, // the formation
  enterSpeed: 430,       // flying in to their places
  diveSpeed: 250, diveSpeedPerWave: 15,
  diveEvery: 3.0, diveEveryMin: 0.8, diveEveryPerWave: 0.25, // seconds between dives, shrinking each wave
  blobSpeed: 250, blobsPerDive: 1, // gas blobs dropped while diving (+1 every 3 waves)
  dropChance: 0.18,      // chance a foe shot mid-dive drops a power-up
  powerups: [            // what drops: weight, and how long it lasts (seconds)
    { kind: 'gas',    icon: '🥫', weight: 5, text: 'Full of beans! Full gas' },
    { kind: 'shield', icon: '🥦', weight: 4, text: 'Shield!' },
    { kind: 'life',   icon: '❤', weight: 1, text: 'Extra life!' },
  ],
  respawnDelay: 1.4, safeTime: 2, // after losing a life
  waveDelay: 2.2,        // between waves
  waveBonus: 100,        // per wave number, for clearing it
};

// Multiplayer battle royale.
// Who made the game (shown on the main menu; see LICENSE).
const AUTHOR = '© 2026 kenlising · All rights reserved';

const MULTIPLAYER = {
  siteUrl: 'https://kenlising.github.io/fartwars-play/', // the free public site (multiplayer can't run inside Claude)
  matchSeconds: 180,      // 3-minute matches
  killPoints: 1,          // for landing the killing blow
  assistPoints: 0.5,      // for anyone else who damaged the player who died
  world: { w: 1800, h: 1200 }, // arena size, the same for every player whatever their screen
  maxPlayers: 10,         // per room or quick-play arena
  minPlayersToStart: 2,
  quickStartSeconds: 20,  // quick play: lobby countdown once enough players are in
  arenas: 5,              // quick play: how many public arenas to look through
  respawnSeconds: 3,
  maxMoveSpeed: 1150,     // fastest a player can really move (jump pads, dashes): the host won't accept faster
  maxRewind: 0.25,        // lag compensation: the furthest back (seconds) the host checks a shot against
  moveSlack: 1.15,        // the speed check lets walkers go this much over their real speed (network jitter)
  moveCorrect: 90,        // ...and a player more than this far past it is put back where the host has them
  awaySeconds: 4,         // no word from a player for this long: away (can't be hurt, until they're back)
  spawnProtection: 3,     // seconds you can't be hurt after respawning (time to get your bearings)
  maxFood: 10, foodEvery: 2.5,
  maxGunDrops: 4, gunEvery: 6,
  endScreenSeconds: 15,   // results screen before going back to the lobby
  peerPrefix: 'fartwars-play-', // matchmaking names on the free PeerJS server
};

// 3D Brawl: a battle royale against computer players, drawn in 3D (js/brawl/, js/view3d/).
// The match itself runs on the multiplayer rules above (host.js), in your own browser.
const BRAWL = {
  bots: 5,              // computer players you fight
  lobbySeconds: 8,      // between matches: time to change animal before the next one
  // difficulty (picked in the 3D menu):
  //   speed: share of your walking speed   aimError: how far off their aim wanders (radians)
  //   reaction: seconds before shooting at someone just spotted   sight: how far they see
  //   skill: chance each moment that a bot uses its skill when it would help
  //   rest: seconds a bot stops shooting after each second of shooting (time for you to hit back)
  //   onYou: most bots that go after you at once (the rest pick someone else), so you never get mobbed
  //   lead: how well they aim ahead of a moving target (1 = perfectly; lower = dodging works)
  //   barrels: shoot gas barrels next to their target (world/maps.js)
  //   highGround: share of bots that climb onto a nearby platform to fight from up there
  levels: {
    easy:   { name: 'Easy',   speed: 0.7,  aimError: 0.4,  reaction: 1.0,  sight: 500, skill: 0.02, rest: 1.2, onYou: 1, lead: 0.3,  barrels: false, highGround: 0.25 },
    normal: { name: 'Normal', speed: 0.85, aimError: 0.26, reaction: 0.6,  sight: 650, skill: 0.04, rest: 0.9, onYou: 2, lead: 0.55, barrels: true,  highGround: 0.5 },
    hard:   { name: 'Hard',   speed: 0.95, aimError: 0.09, reaction: 0.25, sight: 900, skill: 0.1,  rest: 0.2, onYou: 3, lead: 0.85, barrels: true,  highGround: 0.8 },
  },
};

// Red gas barrels on the maps (js/world/maps.js): shoot one and it blows up, hurting everyone
// near it but the shooter (in Classic: only enemies) and leaving a fart cloud. Barrels next to it
// go off too. It comes back `respawn` seconds later.
//   hp: damage it takes   blastRadius/blastDmg: like the Fartzooka's (full in the middle, half at the edge)
const BARREL = { hp: 40, blastRadius: 115, blastDmg: 90, respawn: 20,
                 cloud: { count: 10, reach: 110, radius: 45, duration: 5, dps: 20 } };

// Wooden crates (js/world/maps.js) break after this much damage and come back `respawn` seconds later.
const CRATE = { hp: 150, respawn: 30 };

// Power-ups dropped on the map to fight over (multiplayer every `every` seconds, at most `max`
// at once; Classic: enemies sometimes drop one). Grab one to get it for `dur` seconds.
//   speed: walk this much faster   damage: everything you do hurts this much more
//   shield: a bubble that soaks up this much damage
const POWERUPS = [
  { id: 'speed',  name: 'Speed Boots',   icon: '👟', color: '#4fc3f7', dur: 8,  mult: 1.45 },
  { id: 'damage', name: 'Double Damage', icon: '💥', color: '#ff7043', dur: 8,  mult: 2 },
  { id: 'shield', name: 'Shield Bubble', icon: '🛡️', color: '#b388ff', dur: 12, amount: 75 },
];
const POWERUP_DROPS = { every: 16, max: 2, classicChance: 0.05, classicLifetime: 12 };

// Multiplayer and 3D Brawl game modes (picked in the 3D menu, or by a private room's host).
//   storm: the Fart Storm closes in   (the rest: see js/mp/modes.js)
const MODES = {
  royale: { name: 'Battle Royale', short: 'Royale', desc: 'Most points wins · the Fart Storm closes in', storm: true },
  hill:   { name: 'King of the Hill', short: 'Hill', desc: 'Stand in the zone to score', storm: false,
            radius: 150, moveEvery: 40, perSecond: 0.5 },   // points a second for each player holding it
  bean:   { name: 'Capture the Bean', short: 'Bean', desc: 'Carry the giant bean to the pad', storm: false,
            capture: 5, carrySpeed: 0.85, returnAfter: 10, padRadius: 55 },
};
const MODE_ORDER = ['royale', 'hill', 'bean'];

// Teams (2v2 or 3v3): friendly fire is off, and bots fill any empty places.
const TEAMS = [{ name: 'Red', color: '#ff5a5a' }, { name: 'Blue', color: '#4fa3ff' }];
const TEAM_SIZES = [0, 2, 3]; // 0: everyone for themselves

// Jump pads and secret tunnels on the maps (js/world/maps.js).
const PADS = { radius: 26, flight: 0.7, height: 90 };   // flight: seconds in the air
const TUNNELS = { radius: 20, cooldown: 1.5 };           // step in one end, pop out of the other

// The Fart Storm: gas closing in during a multiplayer match (js/mp/storm.js).
const STORM = {
  startAfter: 40,   // seconds into the match before it starts closing in
  holdLast: 30,     // the final circle: this many seconds at the end
  endRadius: 280,   // size of the final circle
  dps: 6, dpsMax: 16, // damage a second outside it, growing as it closes
  rumbleNear: 200,  // its rumble starts this close to the edge, inside
};

// What enemies drop when they die.
const DROPS = {
  healthChance: 0.12,   // chance an enemy drops a health pack
  gunChance: 0.06,      // chance an enemy drops a gun you don't have yet
  healAmount: 45,
  healthLifetime: 10,   // seconds before a drop disappears
  gunLifetime: 12,
};
