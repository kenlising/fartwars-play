// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Game modes (MODES in config.js): what you're playing for, besides knocking each other out.
//   Battle Royale     the plain match, with the Fart Storm closing in (storm.js)
//   King of the Hill  a zone: everyone standing in it scores while nobody else (no other team) is
//                     in it too. It moves somewhere else every so often.
//   Capture the Bean  one giant bean: grab it and carry it to a pad (in teams, your team's pad)
//                     to score. The carrier is a bit slower; knock them out and they drop it. A
//                     dropped bean goes back to the middle after a while.
// Kills score as usual in every mode.
//
// Host side: createObjective(S, emit, WW, WH) -> { reset, update, onKill, carrying, snap }
// Everyone: the objective as the host sends it (checked in checks.js) is drawn here (2D) and in
// view3d/view.js (3D), with a line for the HUD and an arrow pointing the way.

function createObjective(S, emit, WW, WH) {
  let o = null; // the zone or the bean, or null in Battle Royale
  const side = p => (S.rules.teams ? 'T' + p.team : p.id); // who scores together
  const spot = edge => safeSpot(null, WW, WH, edge, S.obstacles);

  // Capture pads: one per team (at its end of the map), or (everyone for themselves) one pad
  // somewhere well away from the bean's home.
  function beanPads() {
    if (S.rules.teams) return [{ x: WW * 0.08, y: WH * 0.25, team: 0 }, { x: WW * 0.92, y: WH * 0.75, team: 1 }];
    let best = null, bestD = -1;
    for (let i = 0; i < 12; i++) {
      const s = spot(120), d = Math.hypot(s.x - WW / 2, s.y - WH / 2);
      if (d > bestD) { bestD = d; best = s; }
    }
    return [{ x: best.x, y: best.y, team: -1 }];
  }

  function reset() {
    const mode = S.rules.mode;
    if (mode === 'hill') { const z = spot(220); o = { kind: 'hill', x: z.x, y: z.y, r: MODES.hill.radius, moveT: MODES.hill.moveEvery, holder: '' }; }
    else if (mode === 'bean') o = { kind: 'bean', x: WW / 2, y: WH / 2, carrier: null, loose: 0, pads: beanPads() };
    else o = null;
  }

  function update(dt) {
    if (!o || S.phase !== 'play') return;
    if (o.kind === 'hill') {
      if ((o.moveT -= dt) <= 0) { // the zone moves
        const z = spot(220);
        Object.assign(o, { x: z.x, y: z.y, moveT: MODES.hill.moveEvery });
        emit({ k: 'zone', x: r1(o.x), y: r1(o.y) });
      }
      const inside = [...S.players.values()].filter(p => p.alive && !p.away && Math.hypot(p.x - o.x, p.y - o.y) < o.r);
      const sides = new Set(inside.map(side));
      o.holder = sides.size === 1 ? [...sides][0] : sides.size ? '!' : ''; // '!': contested
      if (sides.size === 1) for (const p of inside) { p.score += MODES.hill.perSecond * dt; p.objPts = (p.objPts || 0) + MODES.hill.perSecond * dt; }
      return;
    }
    // the bean
    const B = MODES.bean;
    const c = o.carrier && S.players.get(o.carrier);
    if (o.carrier && (!c || !c.alive)) { o.carrier = null; o.loose = 0; } // (left the match)
    if (c && c.alive) {
      o.x = c.x; o.y = c.y;
      const pad = o.pads.find(p => (p.team < 0 || p.team === c.team) && Math.hypot(p.x - c.x, p.y - c.y) < B.padRadius);
      if (pad) { // scored!
        c.score += B.capture; c.objPts = (c.objPts || 0) + B.capture;
        emit({ k: 'cap', p: c.id, x: r1(pad.x), y: r1(pad.y) });
        Object.assign(o, { x: WW / 2, y: WH / 2, carrier: null, loose: 0 });
        if (!S.rules.teams) o.pads = beanPads(); // (everyone for themselves: the pad moves)
      }
      return;
    }
    if (Math.hypot(o.x - WW / 2, o.y - WH / 2) > 1 && (o.loose += dt) > B.returnAfter) { // nobody picked it up: home it goes
      Object.assign(o, { x: WW / 2, y: WH / 2, loose: 0 });
      emit({ k: 'beanBack' });
    }
    for (const p of S.players.values()) {
      if (!p.alive || p.away || p.protect > 0 || Math.hypot(p.x - o.x, p.y - o.y) > PLAYER.radius + 22) continue;
      o.carrier = p.id; o.loose = 0;
      emit({ k: 'grab', p: p.id });
      break;
    }
  }

  // A player knocked out: if they had the bean, they drop it where they fell.
  function onKill(v) {
    if (!o || o.kind !== 'bean' || o.carrier !== v.id) return;
    Object.assign(o, { carrier: null, x: v.x, y: v.y, loose: 0 });
    emit({ k: 'drop', p: v.id, x: r1(v.x), y: r1(v.y) });
  }

  const carrying = p => !!o && o.kind === 'bean' && o.carrier === p.id;

  // For the snapshot: ['h', x, y, r, holder] or ['b', x, y, carrier, [[padX, padY, team], ...]]
  function snap() {
    if (!o) return null;
    if (o.kind === 'hill') return ['h', r1(o.x), r1(o.y), o.r, o.holder];
    return ['b', r1(o.x), r1(o.y), o.carrier || '', o.pads.map(p => [r1(p.x), r1(p.y), p.team])];
  }

  return { reset, update, onKill, carrying, snap, get state() { return o; } };
}

// ---------- everyone: reading and drawing the objective ----------

// The objective from a (checked) snapshot as { kind, x, y, r, holder, carrier, pads }, or null.
function objectiveOf(snap) {
  const ob = snap && snap.ob;
  if (!ob) return null;
  if (ob[0] === 'h') return { kind: 'hill', x: ob[1], y: ob[2], r: ob[3], holder: ob[4] };
  return { kind: 'bean', x: ob[1], y: ob[2], carrier: ob[3], pads: ob[4].map(([x, y, team]) => ({ x, y, team })) };
}

const teamColor = t => (TEAMS[t] ? TEAMS[t].color : '#ffe082');

// Who holds the zone, as a colour (a team's, a player's, white when nobody, grey when contested).
function holderColor(ob) {
  if (!ob.holder) return '#ffffff';
  if (ob.holder === '!') return '#9e9e9e';
  if (ob.holder[0] === 'T') return teamColor(+ob.holder.slice(1));
  const p = mp.snap.pl.find(q => q.id === ob.holder);
  return p ? (isMe(p) ? '#ffffff' : p.c) : '#ffffff';
}

// The giant bean, centred on (x, y) (in the 2D arena), lying at angle a.
function drawBean(x, y, size, a = -0.5) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  groundShadow(2, size * 0.9, size * 0.9, size * 0.3, 0.3);
  ellipse(0, 0, size, size * 0.62, '#9a4a2a');
  ellipse(-size * 0.15, -size * 0.25, size * 0.5, size * 0.16, 'rgba(255,255,255,0.35)', -0.1);
  ctx.restore();
}

// In the 2D arena (drawn with the camera, under the players).
function drawObjective2d(ob) {
  if (!ob) return;
  const t = performance.now() / 1000;
  if (ob.kind === 'hill') {
    const c = holderColor(ob);
    ctx.globalAlpha = 0.18; circle(ob.x, ob.y, ob.r, c); ctx.globalAlpha = 1;
    ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 30;
    ring(ob.x, ob.y, ob.r, c, 4);
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    textStyle(28, '#fff', { align: 'center', base: 'middle' });
    ctx.globalAlpha = 0.6; ctx.fillText('👑', ob.x, ob.y); ctx.globalAlpha = 1;
    return;
  }
  for (const p of ob.pads) { // capture pads
    const c = teamColor(p.team);
    ctx.globalAlpha = 0.25 + 0.1 * Math.sin(t * 4); circle(p.x, p.y, MODES.bean.padRadius, c); ctx.globalAlpha = 1;
    ring(p.x, p.y, MODES.bean.padRadius, c, 4);
    ring(p.x, p.y, MODES.bean.padRadius * 0.55, c, 2);
  }
  // the bean: on the ground bobbing, or held up over its carrier's head
  drawBean(ob.x, ob.y - (ob.carrier ? 34 : 6 + Math.sin(t * 3) * 4), ob.carrier ? 14 : 20, ob.carrier ? 0 : -0.5);
}

// The HUD's line about the objective, with its colour.
function objectiveLine(ob) {
  if (!ob) return null;
  const me = mp.snap.pl.find(isMe), teams = mp.snap.ru[1];
  if (ob.kind === 'hill') {
    if (!ob.holder) return ['👑 Get in the zone to score', '#ffe082'];
    if (ob.holder === '!') return ['👑 The zone is contested!', '#bbbbbb'];
    const mine = me && (ob.holder === me.id || (teams && ob.holder === 'T' + me.tm));
    if (mine) return ['👑 You\'re scoring! Hold the zone', '#c8e65a'];
    const who = ob.holder[0] === 'T' ? TEAMS[+ob.holder.slice(1)].name + ' team' : nameOf(ob.holder);
    return [`👑 ${who} holds the zone: push them out!`, '#ff8a65'];
  }
  if (!ob.carrier) return ['🫘 Grab the giant bean!', '#ffe082'];
  if (me && ob.carrier === me.id) return ['🫘 You have the bean! Take it to the pad', '#c8e65a'];
  const c = mp.snap.pl.find(p => p.id === ob.carrier);
  if (c && teams && me && c.tm === me.tm) return [`🫘 ${c.n} has the bean: cover them!`, '#9be06a'];
  return [`🫘 ${c ? c.n : 'Someone'} has the bean: stop them!`, '#ff8a65'];
}

// Where the objective arrow points: the zone (when you're outside it), the bean, or (carrying it) your pad.
function objectiveTarget(ob, me) {
  if (!ob) return null;
  if (ob.kind === 'hill') return Math.hypot(me.x - ob.x, me.y - ob.y) > ob.r ? ob : null;
  if (ob.carrier === mp.myId) {
    const myTeam = (mp.snap.pl.find(isMe) || {}).tm;
    return ob.pads.find(p => p.team < 0 || p.team === myTeam) || null;
  }
  return Math.hypot(me.x - ob.x, me.y - ob.y) > 120 ? ob : null;
}

// A small arrow near you pointing at `target`. toScreen: as for the storm warning (mp/draw.js).
function drawObjectiveArrow(target, me, toScreen) {
  if (!target) return;
  const a = Math.atan2(target.y - me.y, target.x - me.x);
  const from = toScreen(me.x, me.y), to = toScreen(me.x + Math.cos(a) * 75, me.y + Math.sin(a) * 75);
  ctx.save();
  ctx.translate(to.x, to.y); ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  ctx.globalAlpha = 0.85;
  tri(14, 0, -9, -10, -9, 10, '#ffe082');
  ctx.restore();
}

// ---------- which mode and teams to play (kept on this device) ----------
// 3D Brawl uses them, and so does a private room you host (quick play is always Battle Royale).
const MODE_KEY = 'fartwars-mode', TEAMS_KEY = 'fartwars-teams';
let modeChoice = MODES[store.get(MODE_KEY) || ''] && Object.hasOwn(MODES, store.get(MODE_KEY)) ? store.get(MODE_KEY) : 'royale';
let teamChoice = TEAM_SIZES.includes(+store.get(TEAMS_KEY)) ? +store.get(TEAMS_KEY) : 0;
const rulesChoice = () => ({ mode: modeChoice, teams: teamChoice });

function cycleMode() {
  modeChoice = MODE_ORDER[(MODE_ORDER.indexOf(modeChoice) + 1) % MODE_ORDER.length];
  store.set(MODE_KEY, modeChoice);
}
function cycleTeams() {
  teamChoice = TEAM_SIZES[(TEAM_SIZES.indexOf(teamChoice) + 1) % TEAM_SIZES.length];
  store.set(TEAMS_KEY, String(teamChoice));
}
const modeLabel = (mode = modeChoice) => '🎯 ' + MODES[mode].name;
const teamsLabel = (t = teamChoice) => '👥 ' + (t ? `Teams ${t}v${t}` : 'No teams');
