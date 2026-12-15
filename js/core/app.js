// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// App mode: the game can be installed like an app (its own icon, full screen, no browser bars)
// and played offline (Classic, Bean Swarm and 3D vs bots; multiplayer needs the internet).
// The installing itself is the browser's: manifest.webmanifest describes the app and sw.js keeps
// the files. Settings (screens/settings.js) has the Install button.
const app = (() => {
  let prompt = null; // the browser's install offer, saved for the Install button (Chrome, Edge, Android)
  const standalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
  const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // (not inside claude.ai, where the game is a preview, and not opened straight from disk)
  const can = 'serviceWorker' in navigator && !window.claude && (location.protocol === 'https:' || location.hostname === 'localhost');

  // As an installed app, keep everything (the 3D library too), so every mode plays offline.
  const keepAll = () => navigator.serviceWorker.ready.then(r => r.active && r.active.postMessage('cache-all')).catch(() => {});

  if (can) {
    addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(() => { if (standalone()) keepAll(); }).catch(() => {});
    });
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; }); // (offered from Settings instead of a pop-up)
    addEventListener('appinstalled', () => { prompt = null; keepAll(); });
  }

  return {
    get installed() { return standalone(); },
    // what the Install button can do here: 'done' (playing as an app), 'prompt' (the browser will ask),
    // 'ios' (Safari: Share, then Add to Home Screen), 'menu' (the browser's own menu), or 'no'
    get how() { return standalone() ? 'done' : !can ? 'no' : prompt ? 'prompt' : iPhone ? 'ios' : 'menu'; },
    install() {
      if (!prompt) return Promise.resolve(false);
      const p = prompt; prompt = null;
      return p.prompt().then(() => p.userChoice).then(c => c && c.outcome === 'accepted').catch(() => false);
    },
  };
})();
