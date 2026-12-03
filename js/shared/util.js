// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Small helpers used all over the game: numbers, angles, tap areas, random picks, saved settings.

const TAU = Math.PI * 2;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// Rounds to one decimal place (keeps network messages short).
const r1 = v => Math.round(v * 10) / 10;

// How far apart two angles are (0..PI), going the short way round.
const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// Is (x, y) inside rectangle r = { x, y, w, h }? Used for every button and tap area.
const inside = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

// A random index into `list`, where each item's chance is item.weight.
function pickWeighted(list) {
  let roll = Math.random() * list.reduce((s, it) => s + it.weight, 0);
  for (let i = 0; i < list.length; i++) if ((roll -= list[i].weight) < 0) return i;
  return list.length - 1;
}

// Keeps at most `max` items, dropping the oldest (the front of the list).
function capList(list, max) {
  if (list.length > max) list.splice(0, list.length - max);
}

// Saved settings, kept on this device only. Never throws: private browsing can block storage.
const store = {
  get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch (e) {} },
};

// A best wave and score saved under `key` (Classic and Bean Swarm). A damaged save starts fresh.
const cleanCount = v => (Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), 1e9) : 0);
function loadRecord(key) {
  try {
    const b = JSON.parse(store.get(key) || '{}');
    return { wave: cleanCount(b && b.wave), score: cleanCount(b && b.score) };
  } catch (e) { return { wave: 0, score: 0 }; }
}
