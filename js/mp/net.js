// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Multiplayer networking: connects players' browsers directly (WebRTC), using the
// free PeerJS matchmaking service, so there's no game server to pay for.
//
// Three ways in:
//   quick  - public arenas (fartwars-play-arena-1, -2, ...): join the first one with
//            space, or host it if nobody is there
//   create - host a private room under a new random code (fartwars-play-room-ABCDE)
//   join   - join a room by its code
//
// The host's browser runs the match (see host.js); everyone else sends it their
// controls and receives what happens.
//
// Privacy: a direct connection means the host can see each player's IP address and
// every player can see the host's (that's how browsers find each other). Nothing
// else about a player is shared: just the name they pick.
const net = (() => {
  // PeerJS 1.5.4, bundled with the game (js/vendor) so no outside code host is involved.
  // The integrity hash makes the browser refuse the file if it is ever altered.
  const LIB = 'js/vendor/peerjs.min.js';
  const LIB_SRI = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
  const OPTS = {
    debug: 0,
    config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] },
  };
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I mix-ups
  const CODE_LEN = 5;

  let peer = null;         // our registration with the matchmaking service
  let hostConn = null;     // (player) our connection to the host
  const conns = new Map(); // (host) connections to each player, by their id
  let role = null;         // 'host' | 'client' | null
  let where = null;        // { quick: true, arena } or { quick: false, code }
  let cb = {};
  let joinToken = 0;       // bumped on leave(), so an old search stops

  const arenaId = n => `${MULTIPLAYER.peerPrefix}arena-${n}`;
  // A room's name on the matchmaking service. If the host leaves, the service keeps
  // the old name reserved for about a minute, so the next host takes the room's next
  // "generation" name instead (room-ABCDE, then room-ABCDE-1, room-ABCDE-2, ...).
  const MAX_GEN = 6;
  const roomId = (code, gen = 0) => `${MULTIPLAYER.peerPrefix}room-${code}${gen ? '-' + gen : ''}`;

  function newCode() {
    const a = new Uint32Array(CODE_LEN);
    crypto.getRandomValues(a);
    return [...a].map(v => CODE_CHARS[v % CODE_CHARS.length]).join('');
  }
  function cleanCode(s) {
    const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return c.length === CODE_LEN && [...c].every(ch => CODE_CHARS.includes(ch)) ? c : null;
  }

  function loadLib() {
    if (window.Peer) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = LIB;
      s.integrity = LIB_SRI;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Could not load the multiplayer library. Check your internet connection.'));
      document.head.appendChild(s);
    });
  }

  // Register with the matchmaking service, under `id` (to host) or a random id.
  function openPeer(id) {
    return new Promise((resolve, reject) => {
      const p = id ? new Peer(id, OPTS) : new Peer(OPTS);
      const timer = setTimeout(() => { done(); p.destroy(); reject({ type: 'timeout' }); }, 10000);
      const onOpen = () => { done(); resolve(p); };
      const onErr = e => { done(); p.destroy(); reject(e); };
      function done() { clearTimeout(timer); p.off('open', onOpen); p.off('error', onErr); }
      p.on('open', onOpen);
      p.on('error', onErr);
    });
  }

  // Try to join the host called `id`. Resolves {ok, conn, welcome} or {ok:false, why}.
  function tryJoin(p, id, hello, timeoutMs = 9000) {
    return new Promise(resolve => {
      const conn = p.connect(id, { reliable: true, serialization: 'json' });
      let finished = false;
      const finish = (why, welcome) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        p.off('error', onErr);
        if (why === 'ok') resolve({ ok: true, conn, welcome });
        else { try { conn.close(); } catch (e) {} resolve({ ok: false, why }); }
      };
      const timer = setTimeout(() => finish('timeout'), timeoutMs);
      // (several joins can be in flight at once, so only react to errors about this one)
      // (exact match: "room-ABCDE" must not match an error about "room-ABCDE-1")
      const onErr = e => { if (e.type === 'peer-unavailable' && String(e.message).trim().split(' ').pop() === id) finish('unavailable'); };
      p.on('error', onErr);
      conn.on('open', () => conn.send(hello));
      conn.on('data', d => {
        if (d && d.t === 'welcome' && typeof d.id === 'string') finish('ok', d);
        else if (d && d.t === 'full') finish('full');
      });
      conn.on('close', () => finish('closed'));
    });
  }

  function becomeHost(w) {
    role = 'host';
    where = w;
    peer.on('connection', conn => {
      const old = conns.get(conn.peer);
      if (!old && conns.size >= MULTIPLAYER.maxPlayers + 4) { conn.on('open', () => conn.close()); return; } // flood guard
      // One connection per player. A second one from the same player (a reconnect after a timeout)
      // replaces the first, keeping their place: only the newest one's data counts, and only its
      // closing means they left. (Otherwise extra connections could each send at the full rate,
      // and the old one closing would drop a player who is still connected.)
      conns.set(conn.peer, conn);
      if (old) { conn._rate = old._rate; try { old.close(); } catch (e) {} } // (reconnecting doesn't reset the flood count)
      const current = () => conns.get(conn.peer) === conn;
      // a connection that never says hello within 10 seconds is closed, so idle ones can't fill the room
      conn.on('open', () => setTimeout(() => { if (current() && !conn._hello) try { conn.close(); } catch (e) {} }, 10000));
      conn.on('data', d => { if (current() && cb.clientData) cb.clientData(conn, d); });
      conn.on('close', () => { if (!current()) return; conns.delete(conn.peer); cb.clientLeft && cb.clientLeft(conn.peer); });
      conn.on('error', () => {});
    });
    peer.on('disconnected', () => { if (peer && !peer.destroyed) peer.reconnect(); }); // stay findable
    cb.hosting && cb.hosting(w);
  }

  function becomeClient(w, conn, welcome) {
    role = 'client';
    where = w;
    hostConn = conn;
    conn.on('data', d => cb.hostData && cb.hostData(d));
    conn.on('close', () => { if (hostConn === conn) { hostConn = null; cb.hostLost && cb.hostLost(); } });
    cb.joined && cb.joined(w, welcome);
  }

  async function tryHost(id) {
    try { return await openPeer(id); }
    catch (e) { return e && e.type === 'unavailable-id' ? 'taken' : null; }
  }

  // mode: { type: 'quick' } | { type: 'create' } | { type: 'join', code }
  async function join(mode, hello, callbacks) {
    leave();
    const token = ++joinToken;
    const live = () => token === joinToken;
    cb = callbacks;
    const status = t => cb.status && cb.status(t);
    try {
      await loadLib();
      if (!live()) return;

      if (mode.type === 'create') {
        status('Creating your room…');
        for (let i = 0; i < 5; i++) {
          const code = newCode();
          const p = await tryHost(roomId(code));
          if (!live()) { if (p && p.destroy) p.destroy(); return; }
          if (p && p !== 'taken') { peer = p; return becomeHost({ quick: false, code, gen: 0 }); }
        }
        return cb.failed && cb.failed('Could not create a room. Check your connection and try again.');
      }

      if (mode.type === 'recover') {
        // first: maybe only OUR connection dropped and the host is still there
        const code = cleanCode(mode.code);
        status('Reconnecting…');
        peer = await openPeer(null);
        if (!live()) return;
        const back = code ? await tryJoin(peer, roomId(code, mode.gen - 1), hello, 4000) : { ok: false };
        if (!live()) return;
        if (back.ok) return becomeClient({ quick: false, code, gen: mode.gen - 1 }, back.conn, back.welcome);
        if (mode.iHost) { peer.destroy(); peer = null; }
      }

      if (mode.type === 'recover' && mode.iHost) {
        // the host left and picked us to take over: open the room's next generation
        const code = cleanCode(mode.code);
        status(`The host left. Taking over room ${code}…`);
        for (let gen = mode.gen; code && gen <= MAX_GEN; gen++) {
          const p = await tryHost(roomId(code, gen));
          if (!live()) { if (p && p.destroy) p.destroy(); return; }
          if (p && p !== 'taken') { peer = p; return becomeHost({ quick: false, code, gen }); }
        }
        return cb.failed && cb.failed(`Room ${code} closed when its host left.`);
      }

      if (!peer) peer = await openPeer(null);
      if (!live()) return;

      if (mode.type === 'recover') {
        // the host left: follow the player they picked to take over
        const code = cleanCode(mode.code);
        status(`The host left. Following room ${code} to its new host…`);
        for (let attempt = 0; code && attempt < 12; attempt++) {
          const r = await tryJoin(peer, roomId(code, mode.gen), hello, 4000);
          if (!live()) return;
          if (r.ok) return becomeClient({ quick: false, code, gen: mode.gen }, r.conn, r.welcome);
          if (r.why === 'full') break;
          await new Promise(res => setTimeout(res, 1500));
        }
        // the new host never showed up (maybe they left too): take over ourselves
        const p = await tryHost(roomId(code, mode.gen));
        if (!live()) { if (p && p.destroy) p.destroy(); return; }
        if (p && p !== 'taken') { peer.destroy(); peer = p; return becomeHost({ quick: false, code, gen: mode.gen }); }
        return cb.failed && cb.failed(`Room ${code} closed when its host left.`);
      }

      if (mode.type === 'join') {
        const code = cleanCode(mode.code);
        if (!code) return cb.failed && cb.failed('That room code is not valid. Codes are 5 letters and numbers.');
        status(`Joining room ${code}…`);
        // ask every generation of the room at once; the live one answers
        const tries = [];
        for (let gen = 0; gen <= MAX_GEN; gen++) tries.push(tryJoin(peer, roomId(code, gen), hello, 7000).then(r => ({ ...r, gen })));
        let sawFull = false;
        const firstOk = await new Promise(resolve => {
          let left = tries.length;
          tries.forEach(t => t.then(r => {
            if (r.why === 'full') sawFull = true;
            if (r.ok) resolve(r); else if (--left === 0) resolve(null);
          }));
        });
        // if more than one answered (shouldn't happen), keep the first and drop the rest
        tries.forEach(t => t.then(r => { if (r.ok && r !== firstOk) try { r.conn.close(); } catch (e) {} }));
        if (!live()) { if (firstOk) try { firstOk.conn.close(); } catch (e) {} return; }
        if (firstOk) return becomeClient({ quick: false, code, gen: firstOk.gen }, firstOk.conn, firstOk.welcome);
        return cb.failed && cb.failed(sawFull ? `Room ${code} is full (${MULTIPLAYER.maxPlayers} players).`
                                              : `Room ${code} was not found. It may have closed.`);
      }

      // quick play
      for (let n = 1; n <= MULTIPLAYER.arenas; n++) {
        if (!live()) return;
        status(`Looking for a battle in arena ${n}…`);
        let r = await tryJoin(peer, arenaId(n), hello);
        if (!live()) return;
        if (r.ok) return becomeClient({ quick: true, arena: n }, r.conn, r.welcome);
        if (r.why !== 'unavailable') continue; // full, or the host isn't answering: next arena

        status(`Starting a new battle in arena ${n}…`);
        const hp = await tryHost(arenaId(n));
        if (!live()) { if (hp && hp.destroy) hp.destroy(); return; }
        if (hp && hp !== 'taken') { peer.destroy(); peer = hp; return becomeHost({ quick: true, arena: n }); }
        if (hp === 'taken') { // someone beat us to it: join them instead
          r = await tryJoin(peer, arenaId(n), hello);
          if (!live()) return;
          if (r.ok) return becomeClient({ quick: true, arena: n }, r.conn, r.welcome);
        }
      }
      if (live()) cb.failed && cb.failed('Could not find or start a battle. Check your connection and try again.');
    } catch (e) {
      if (live()) cb.failed && cb.failed((e && e.message) || 'Could not connect to the matchmaking service.');
    }
  }

  function leave() {
    joinToken++;
    role = null;
    where = null;
    if (hostConn) { const c = hostConn; hostConn = null; try { c.close(); } catch (e) {} }
    for (const c of conns.values()) { try { c.close(); } catch (e) {} }
    conns.clear();
    if (peer) { try { peer.destroy(); } catch (e) {} peer = null; }
  }

  function send(msg) { if (hostConn && hostConn.open) hostConn.send(msg); }             // player -> host
  function sendTo(id, msg) { const c = conns.get(id); if (c && c.open) c.send(msg); }   // host -> one player
  function broadcast(msg) { for (const c of conns.values()) if (c.open) c.send(msg); }  // host -> everyone
  function kick(id) { const c = conns.get(id); if (c) setTimeout(() => { try { c.close(); } catch (e) {} }, 300); }

  return {
    join, leave, send, sendTo, broadcast, kick, cleanCode,
    get role() { return role; },
    get where() { return where; },
  };
})();
