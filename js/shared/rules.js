// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Game rules used by both Classic and the multiplayer host, so the two modes play the same.
// (The numbers themselves are in config.js.)

// A fresh player's health, gas and guns: full up, holding just the Fart Pistol.
const newLoadout = () => ({ hp: PLAYER.maxHp, gas: PLAYER.maxGas, gun: 0, cd: 0, owned: GUNS.map((g, i) => i === 0) });

// Where shots leave the gun: a little in front of the player, the way they aim.
const muzzle = (x, y, ang) => ({ x: x + Math.cos(ang) * 26, y: y + Math.sin(ang) * 26 });

// The projectiles one pull of gun g's trigger makes, from muzzle m at angle ang:
// [{ x, y, vx, vy, life }]. Rockets only fly as far as (tx, ty), then burst.
function makeShots(g, m, ang, tx, ty) {
  const shots = [];
  for (let i = 0; i < g.pellets; i++) {
    const a = ang + (Math.random() - 0.5) * g.spread;
    const sp = g.speed * (g.pellets > 1 ? 0.85 + Math.random() * 0.3 : 1);
    let life = g.life || 1.2;
    if (g.rocket) life = Math.min(life, Math.max(0.05, Math.hypot(tx - m.x, ty - m.y) / sp));
    shots.push({ x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life });
  }
  return shots;
}

// Shots move at most this far at a time when checking what they hit (so fast ones can't skip anything).
const SHOT_STEP = 10;

// Fartzooka damage at distance d from the blast: full in the middle, half at the edge.
const blastDamage = (rocket, d) => rocket.blastDmg * (1 - 0.5 * Math.min(1, d / rocket.blastRadius));

// Has (x, y) left a ww x wh arena by more than `margin`? (Shots that do are removed.)
const outsideArena = (x, y, ww, wh, margin = 50) => x < -margin || x > ww + margin || y < -margin || y > wh + margin;

// The strongest gas cloud touching something of radius r at (x, y), or null.
// Overlapping puffs don't add up, otherwise a shotgun fan would melt everything.
// skip(cloud): clouds that can't hurt it (your own, in multiplayer).
function strongestCloud(x, y, r, clouds, skip = null) {
  let best = null;
  for (const c of clouds) {
    if (skip && skip(c)) continue;
    if (Math.hypot(x - c.x, y - c.y) < c.r + r * 0.5 && (!best || c.dps > best.dps)) best = c;
  }
  return best;
}

// How close point (x, y) comes to the line from (ax, ay) to (bx, by): did a shot that moved along
// it pass within reach of something there?
function segDist(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const t = len2 ? clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1) : 0;
  return Math.hypot(ax + dx * t - x, ay + dy * t - y);
}
