// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Animal skills: the parts shared by Classic and multiplayer.
// Each animal's skill and its numbers are in ANIMALS in config.js.
//
//   Pig    Hog Roll      roll forward leaving a fart trail
//   Skunk  Stink Bomb    huge fart cloud around you
//   Cat    Nine Lives    survive the next knockout on 1 health
//   Dog    Fetch!        pull nearby food and guns to you
//   Bear   Hibernate     curl up: almost no damage, and heal
//   Frog   Leap          jump where you aim, splash on landing
//   Panda  Bamboo Bloat  full gas and free shots
//   Fox    Sly Sneak     invisible to enemies
//   Bunny  Carrot Toss   a carrot that bursts into a fart cloud
//   Cow    Stampede      charge and knock everyone aside
//
// This file: the controls (E / Shift / right-click / the skill button), the timers every
// player carries, and the skill rules both modes follow. Using a skill: Classic in
// classic/skills.js, multiplayer in mp/host-skills.js. Moves (dash, leap): shared/motion.js.
// How skills look: skill-look.js.

const skillOf = animal => (ANIMALS[animal] || {}).skill || null;
const mySkill = () => skillOf(myAnimal);

// ---------- controls ----------

let skillPressed = false; // set by a key, right-click or the button; used once by the game

function requestSkill() {
  if (state === 'play' || state === 'mp' || state === 'swarm') skillPressed = true;
}
function takeSkillPress() {
  const p = skillPressed;
  skillPressed = false;
  return p;
}

addEventListener('keydown', e => {
  if (!e.repeat && (e.key.toLowerCase() === 'e' || e.key === 'Shift')) requestSkill();
});

// "Not ready yet" message, at most once a second.
let skillNagT = 0;
function skillNotReady(x, y, cd, text = null) {
  const now = performance.now();
  if (now - skillNagT < 1000) return;
  skillNagT = now;
  addFloater(x, y - 34, text || `${mySkill().name} ready in ${Math.ceil(cd)}s`, '#aaa');
}

// ---------- the timers each player carries ----------
// nine/hib/free/sneak: seconds left of Nine Lives, Hibernate, Bamboo Bloat (free shots), Sly Sneak
// fetch: seconds of the Dog's Fetch left   dash: a Pig roll or Cow charge in progress
// leap: a Frog jump in progress
const newFx = () => ({ nine: 0, hib: 0, free: 0, sneak: 0, fetch: 0, dash: null, leap: null });

function tickFx(fx, dt) {
  fx.nine -= dt; fx.hib -= dt; fx.free -= dt; fx.sneak -= dt; fx.fetch -= dt;
}

// The same timers as one number, for sending over the network (and drawing other players).
const FX_BITS = { nine: 1, hib: 2, free: 4, sneak: 8, leap: 16, dash: 32, up: 64 }; // (up: standing on top of something, world/maps.js)
function fxBits(fx) {
  return (fx.nine > 0 ? 1 : 0) | (fx.hib > 0 ? 2 : 0) | (fx.free > 0 ? 4 : 0) |
         (fx.sneak > 0 ? 8 : 0) | (fx.leap ? 16 : 0) | (fx.dash ? 32 : 0) | (fx.up ? 64 : 0);
}

// ---------- the rules (the same in Classic and on the multiplayer host) ----------

// Every frame, for a player `body` with skill sk: the timers run down, a napping Bear
// heals, and a fetching Dog pulls nearby `items` (food and guns) towards itself.
function skillTick(body, sk, dt, items) {
  body.skillCd -= dt;
  tickFx(body.fx, dt);
  if (!sk) return;
  // (each rule checks the skill is the right kind, in case timers outlive a change of animal)
  if (body.fx.hib > 0 && sk.kind === 'hibernate') body.hp = Math.min(PLAYER.maxHp, body.hp + sk.heal / sk.dur * dt);
  if (body.fx.fetch > 0 && sk.kind === 'fetch') {
    for (const it of items) {
      const dx = body.x - it.x, dy = body.y - it.y, d = Math.hypot(dx, dy);
      if (d > 4 && d < sk.radius) { const step = Math.min(d, sk.speed * dt); it.x += dx / d * step; it.y += dy / d * step; }
    }
  }
}

// Damage to `body` after its skill has its say: none in mid-leap, a fraction while
// hibernating, and Nine Lives leaves it on 1 health (then calls onSaved).
// Returns how much damage actually happens.
function skillDamage(body, sk, amount, onSaved) {
  const fx = body.fx;
  if (!sk) return amount;
  if (fx.leap) return 0;
  if (fx.hib > 0 && sk.kind === 'hibernate') amount *= sk.taken;
  if (fx.nine > 0 && body.hp - amount <= 0) {
    fx.nine = 0;
    onSaved();
    return Math.max(0, body.hp - 1);
  }
  return amount;
}

const canFire = fx => !(fx.hib > 0);                   // a napping Bear can't shoot
const shotCost = (fx, g) => (fx.free > 0 ? 0 : g.cost); // the Panda shoots for free
