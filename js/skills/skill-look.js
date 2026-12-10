// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// How animal skills look: the burst when one goes off, and how a player with a skill
// going is drawn (halo, Zzz, glow, see-through, lifted, tumbling). Classic and multiplayer.

// The effect for skill event `kind` at (x, y).
const SKILL_EFFECTS = {
  stink:     (x, y) => { addShake(10); addRing(x, y, 200, '#a8c040'); burst(x, y, '#a8c040', 40, 320); addFloater(x, y - 40, 'PSSSHHHHT!', '#c8e65a'); },
  roll:      (x, y) => { burst(x, y, '#f4a3b5', 12, 200); addFloater(x, y - 40, 'WHEEE!', '#fbd0da'); },
  nine:      (x, y) => { addRing(x, y, 50, '#ffd54f'); addFloater(x, y - 40, 'Nine Lives!', '#ffd54f'); },
  saved:     (x, y) => { addShake(8); addRing(x, y, 80, '#ffd54f'); burst(x, y, '#ffd54f', 30, 260); addFloater(x, y - 40, 'SAVED BY A WHISKER!', '#ffd54f'); },
  fetch:     (x, y) => { addRing(x, y, 120, '#ecd2ad'); addFloater(x, y - 40, 'Fetch!', '#ecd2ad'); },
  hibernate: (x, y) => { addFloater(x, y - 40, 'Zzz…', '#9fc3ff'); },
  leap:      (x, y) => { burst(x, y, '#6cc24a', 10, 150); addFloater(x, y - 40, 'BOING!', '#c6ec9f'); },
  land:      (x, y) => { addShake(9); addRing(x, y, 110, '#6cc24a'); burst(x, y, '#a8c040', 24, 260); addFloater(x, y - 30, 'SPLAT!', '#c6ec9f'); },
  bamboo:    (x, y) => { burst(x, y, '#7bd36a', 20, 200); addFloater(x, y - 40, 'Bamboo Bloat! Free farts!', '#c8e65a'); },
  sneak:     (x, y) => { burst(x, y, '#888', 16, 160); addFloater(x, y - 40, 'Poof!', '#bbb'); },
  carrot:    (x, y) => { addFloater(x, y - 40, 'Yeet!', '#f7b6c8'); },
  carrotHit: (x, y) => { addShake(7); addRing(x, y, 80, '#f08a24'); burst(x, y, '#f08a24', 20, 260); burst(x, y, '#a8c040', 20, 200); },
  stampede:  (x, y) => { addShake(8); burst(x, y, '#f5f5f0', 16, 220); addFloater(x, y - 40, 'MOOOO!', '#fff'); },
};
// (The multiplayer host can only announce these; anything else is ignored.)
const SKILL_EVENTS = Object.keys(SKILL_EFFECTS);

// A skill going off at (x, y): its effect and its sound.
function skillMoment(kind, x, y) {
  if (!Object.hasOwn(SKILL_EFFECTS, kind)) return; // only our own names (never 'constructor' and the like)
  SKILL_EFFECTS[kind](x, y);
  sfx.skill(kind);
}

// ---------- drawing a player's skill state ----------

// Extra things drawn around a player: halo (Nine Lives), Zzz (Hibernate), green glow (free shots).
function drawFxAura(bits, x, y) {
  const t = performance.now() / 1000, R = PLAYER.radius;
  if (bits & FX_BITS.nine) {
    ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(x, y, R + 7, t, t + TAU); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (bits & FX_BITS.free) ring(x, y, R + 4, `rgba(123, 211, 106, ${0.5 + 0.3 * Math.sin(t * 8)})`, 3);
  if (bits & FX_BITS.hib) {
    circle(x, y, R + 3, 'rgba(120, 160, 255, 0.35)');
    textStyle(14, '#cfe0ff', { bold: true, base: 'bottom' });
    ctx.fillText('z'.repeat(1 + (t * 2 | 0) % 3), x + 12, y - 12 - (t * 10 % 6));
  }
}

// How to draw a player with these skills going: see-through when sneaking, lifted when leaping.
// isMe: drawing yourself (a sneaking Fox vanishes completely for everyone else).
function fxLook(bits, leap, isMe) {
  const sneaking = bits & FX_BITS.sneak;
  return {
    alpha: sneaking ? (isMe ? 0.4 : 0) : 1, // invisible to everyone else (you see a ghost of yourself)
    hideLabel: !!(sneaking && !isMe),
    lift: leap ? leapHeight(leap) * 40 : (bits & FX_BITS.leap ? 25 : bits & FX_BITS.up ? 10 : 0), // (up: standing on top of something)
  };
}

// The Pig tumbles while it rolls (dash: our own roll; bits: someone else's).
function fxSpin(animal, dash, bits) {
  const sk = skillOf(animal);
  if (!sk || sk.kind !== 'roll') return 0;
  if (dash) return (sk.dur - dash.t) * 26;
  return bits & FX_BITS.dash ? performance.now() / 20 : 0;
}

// Draws a player as an animal with its gun, its skill look and aura.
// p: { x, y, aim, gun, animal, facing, flash, outline }   bits: FX_BITS
// fx: the player's own timers, if it's us (smoother than the bits)
// Returns the look, so the caller can skip the name tag of a hidden Fox.
function drawPlayerBody(p, bits, fx = null) {
  const look = fxLook(bits, fx ? fx.leap : null, !!fx);
  drawCharacter({ ...p, spin: fxSpin(p.animal, fx ? fx.dash : null, bits), alpha: look.alpha, lift: look.lift });
  if (!look.hideLabel) drawFxAura(bits, p.x, p.y - look.lift);
  return look;
}
