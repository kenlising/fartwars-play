// Multiplayer: player names, invite links and the "play on the public site" box.
//
// SECURITY: names come from other players, so cleanPlayerName() keeps only letters,
// numbers and a little punctuation, and names are only ever drawn on the canvas.

// ---------- names ----------

const MP_NAME_KEY = 'fartwars-name';
function randomName() {
  const a = ['Gassy', 'Toot', 'Stinky', 'Windy', 'Beany', 'Puffy', 'Rumbly', 'Squeaky', 'Smelly', 'Fizzy'];
  const b = ['Bandit', 'Captain', 'Ninja', 'Wizard', 'Goblin', 'Pirate', 'Knight', 'Duck', 'Badger', 'Llama'];
  return a[Math.random() * a.length | 0] + ' ' + b[Math.random() * b.length | 0] + ' ' + (10 + Math.random() * 90 | 0);
}

// Letters (any language), digits, spaces and a little punctuation, max 16.
// Invisible and direction-changing characters are dropped, so names can't be used to spoof.
function cleanPlayerName(s) {
  return String(s || '').replace(/[^\p{L}\p{N} _\-!?.']/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}

let playerName = cleanPlayerName((() => { try { return localStorage.getItem(MP_NAME_KEY) || ''; } catch (e) { return ''; } })()) || randomName();

function changeName() {
  let n = null;
  try { n = prompt('Your name in multiplayer (up to 16 letters).\nTip: pick a nickname, not your real name.', playerName); } catch (e) {}
  if (n === null) return false;
  n = cleanPlayerName(n);
  if (!n) return false;
  playerName = n;
  try { localStorage.setItem(MP_NAME_KEY, n); } catch (e) {} // stays on this device only
  return true;
}

// Rename while in a room's lobby: tell the host (or rename ourselves if we are the host).
function changeNameInLobby() {
  if (!changeName()) return;
  if (mp.host) mp.host.rename(mp.myId, playerName);
  else net.send({ t: 'name', name: playerName });
  showToast('Name changed');
}

function showToast(text) { mp.toast = { text, t: 2 }; }

// ---------- invite links ----------

// A link like https://.../fartwars-play/#ABCDE opens the game ready to join room ABCDE.
let pendingCode = net.cleanCode(location.hash.slice(1));
if (pendingCode) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }

function inviteLink(code) {
  const base = insideClaude ? MULTIPLAYER.siteUrl : location.href.split('#')[0];
  return base + '#' + code;
}

function copyInvite(code) {
  const link = inviteLink(code);
  const fallback = () => { try { prompt('Copy this invite link:', link); } catch (e) {} };
  try {
    navigator.clipboard.writeText(link).then(() => showToast('Invite link copied!'), fallback);
  } catch (e) { fallback(); }
}

// Multiplayer needs direct browser connections, which Claude's page viewer blocks,
// so inside Claude we point people to the public site instead.
const insideClaude = !!window.claude;

function showSiteLink() {
  if (document.getElementById('mp-link')) return;
  const box = document.createElement('div');
  box.id = 'mp-link';
  box.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.75);z-index:10;font:16px system-ui,sans-serif;color:#eee;padding:16px';
  const card = document.createElement('div');
  card.style.cssText = 'background:#23262e;border-radius:12px;padding:20px;max-width:360px;text-align:center;line-height:1.5';
  const p = document.createElement('p');
  p.textContent = 'Multiplayer runs on the free Fart Wars site, where anyone can join without signing in.';
  const a = document.createElement('a');
  a.href = MULTIPLAYER.siteUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.textContent = 'Open multiplayer';
  a.style.cssText = 'display:inline-block;margin:8px 0;padding:10px 18px;border-radius:8px;background:#c9b04a;color:#111;font-weight:700;text-decoration:none';
  const url = document.createElement('p');
  url.textContent = MULTIPLAYER.siteUrl;
  url.style.cssText = 'font-size:13px;color:#aaa;user-select:all;word-break:break-all';
  const close = document.createElement('button');
  close.textContent = 'Back';
  close.style.cssText = 'margin-top:6px;padding:8px 16px;border-radius:8px;border:1px solid #555;background:transparent;color:#eee;font:inherit;cursor:pointer';
  close.onclick = () => box.remove();
  box.onclick = e => { if (e.target === box) box.remove(); };
  card.append(p, a, url, close);
  box.append(card);
  document.body.append(box);
}
