// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Multiplayer: checking data that arrives from the host.
// A host could be modified to send anything, so every value is checked for type
// and range, lists are capped, and unknown fields are dropped.

const chk = {
  num: (v, lo, hi, d = 0) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d),
  int: (v, lo, hi, d = 0) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d),
  id: v => (typeof v === 'string' ? v.slice(0, 64) : ''),
  color: v => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : '#cccccc'),
  list: (v, max) => (Array.isArray(v) ? v.slice(0, max) : []),
};
const WX = v => chk.num(v, -300, MULTIPLAYER.world.w + 300);
const WY = v => chk.num(v, -300, MULTIPLAYER.world.h + 300);
const GUN = v => chk.int(v, 0, GUNS.length - 1);

function checkSnapshot(s) {
  return {
    ph: ['lobby', 'play', 'end'].includes(s.ph) ? s.ph : 'lobby',
    nx: chk.id(s.nx), ck: chk.num(s.ck, 0, 1e9), // (the host's clock, for lag compensation)
    tl: chk.num(s.tl, 0, 3600), et: chk.num(s.et, 0, 600), lt: chk.num(s.lt, -1, 600, -1),
    pl: chk.list(s.pl, MULTIPLAYER.maxPlayers + 2).filter(p => p && typeof p === 'object' && typeof p.id === 'string').map(p => ({
      id: chk.id(p.id), n: cleanPlayerName(p.n) || 'Farter', c: chk.color(p.c), an: chk.int(p.an, 0, ANIMALS.length - 1),
      x: WX(p.x), y: WY(p.y), a: chk.num(p.a, -7, 7),
      hp: chk.num(p.hp, 0, PLAYER.maxHp), gas: chk.num(p.gas, 0, PLAYER.maxGas), g: GUN(p.g),
      o: GUNS.map((g, i) => i === 0 || !!(Array.isArray(p.o) && p.o[i])),
      al: p.al ? 1 : 0, rt: chk.num(p.rt, 0, 60), pr: p.pr ? 1 : 0, fx: chk.int(p.fx, 0, 127), sc: chk.num(p.sc, 0, 600),
      s: chk.num(p.s, 0, 1e6), k: chk.int(p.k, 0, 1e6), d: chk.int(p.d, 0, 1e6), sq: chk.int(p.sq, 0, 1e9),
      as: chk.int(p.as, 0, 1e6), op: chk.num(p.op, 0, 1e6), // assists, points from the zone or bean
      tm: chk.int(p.tm, -1, TEAMS.length - 1, -1), pw: chk.int(p.pw, 0, 7), sh: chk.num(p.sh, 0, 500), // team, power-ups
      aw: p.aw ? 1 : 0, // away (gone quiet)
      rk: typeof p.rk === 'string' && /^[0-9a-f]{16}$/.test(p.rk) ? p.rk : '', // rejoin fingerprint (host.js restore)
    })),
    fd: chk.list(s.fd, 60).filter(Array.isArray).map(f => [WX(f[0]), WY(f[1]), chk.int(f[2], 0, FOODS.length - 1)]),
    gn: chk.list(s.gn, 20).filter(Array.isArray).map(g => [WX(g[0]), WY(g[1]), chk.int(g[2], 1, GUNS.length - 1, 1)]),
    st: Array.isArray(s.st) ? [WX(s.st[0]), WY(s.st[1]), chk.num(s.st[2], 0, 5000)] : null, // the storm's safe circle
    mp: chk.int(s.mp, 0, MAPS.length - 1), // the map (world/maps.js), and which of its barrels are blown up
    od: chk.list(s.od, 64).filter(i => Number.isInteger(i) && i >= 0 && i < 64),
    ru: Array.isArray(s.ru) ? [chk.int(s.ru[0], 0, MODE_ORDER.length - 1), TEAM_SIZES.includes(s.ru[1]) ? s.ru[1] : 0] : [0, 0], // mode, team size
    ob: checkObjective(s.ob), // the zone or the bean (mp/modes.js)
    pu: chk.list(s.pu, 10).filter(Array.isArray).map(p => [WX(p[0]), WY(p[1]), chk.int(p[2], 0, POWERUPS.length - 1)]),
  };
}

// King of the Hill's zone ['h', x, y, r, holder] or the bean ['b', x, y, carrier, pads], or null.
function checkObjective(ob) {
  if (!Array.isArray(ob)) return null;
  if (ob[0] === 'h') return ['h', WX(ob[1]), WY(ob[2]), chk.num(ob[3], 20, 600, 150), chk.id(ob[4])];
  if (ob[0] === 'b') {
    const pads = chk.list(ob[4], 4).filter(Array.isArray).map(p => [WX(p[0]), WY(p[1]), chk.int(p[2], -1, TEAMS.length - 1, -1)]);
    return ['b', WX(ob[1]), WY(ob[2]), chk.id(ob[3]), pads];
  }
  return null;
}

// Gas puffs [[x, y, r], ...] as [{ x, y, r }].
const checkPuffs = v => chk.list(v, 40).filter(Array.isArray).map(p => ({ x: WX(p[0]), y: WY(p[1]), r: chk.num(p[2], 1, 200, 30) }));
