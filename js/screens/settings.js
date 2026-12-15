// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The Settings screen, opened from the main menu: sound on or off, the volume, screen shake,
// phone vibration and aim help, and installing the game as an app (core/app.js).
// Each setting is kept on this device (shared/util.js store).
// Screen shake is read by addShake (effects/effects.js), vibration by buzz (effects/feel.js).
const settings = {
  shake: store.get('fartwars-shake') !== '0', // (on unless turned off: some people feel sick from it)
  buzz: store.get('fartwars-buzz') !== '0',
};
const canBuzz = () => touchMode && typeof navigator.vibrate === 'function'; // (phones: computers don't vibrate)

// The Settings button on the main menu (top left, across from Sound).
const settingsRect = () => ({ x: 10, y: 10, w: 140, h: 34 });

function drawSettingsButton() {
  textStyle(15, '#aaa', { base: 'middle' });
  const r = settingsRect();
  ctx.fillText('⚙️ Settings', r.x + 10, r.y + r.h / 2);
}

function openSettings() {
  releaseAll();
  state = 'settings';
}
function closeSettings() { state = 'menu'; }

function settingsLayout() {
  const w = Math.min(340, W - 40), h = 44, gap = 10, x = W / 2 - w / 2;
  const rows = SETTING_ROWS;
  const total = 50 + rows.length * (h + gap) + 10 + 46;
  const y0 = Math.max(60, H / 2 - total / 2);
  const L = { titleY: y0, back: { x: W / 2 - 100, y: y0 + 50 + rows.length * (h + gap) + 10, w: 200, h: 46 } };
  rows.forEach((k, i) => { L[k] = { x, y: y0 + 50 + i * (h + gap), w, h }; });
  return L;
}

const SETTING_ROWS = ['sound', 'volume', 'shake', 'buzz', 'aim', 'install'];
const onOff = v => (v ? 'On' : 'Off');
// what the Install button says for a few seconds after a tap (how to install in this browser)
let installTip = null;
const INSTALL_TIPS = {
  ios: 'Tap Share ⬆️ then "Add to Home Screen"',
  menu: 'Use your browser menu: "Install" or "Add to Home Screen"',
  no: 'Open kenlising.github.io/fartwars-play to install',
};
function settingsLabels() {
  return {
    sound: `${sfx.muted ? '🔇' : '🔊'} Sound: ${onOff(!sfx.muted)}`,
    volume: `🔉 Volume: ${Math.round(sfx.volume * 100)}%`,
    shake: `💥 Screen shake: ${onOff(settings.shake)}`,
    buzz: canBuzz() ? `📳 Vibration: ${onOff(settings.buzz)}` : '📳 Vibration: not on this device',
    aim: aimHelpLabel(), // (core/sticks.js)
    install: installTip && performance.now() < installTip.until ? installTip.text
      : app.how === 'done' ? '📲 Playing as an app ✓' : '📲 Install as an app',
  };
}

function drawSettings() {
  clearScreen();
  const L = settingsLayout(), labels = settingsLabels();
  ctx.save();
  ctx.translate((Math.random() - 0.5) * shake * 0.5, (Math.random() - 0.5) * shake * 0.5); // (a taste of screen shake when it's turned on)
  textStyle(30, '#fff', { bold: true, align: 'center', base: 'top' });
  ctx.fillText('Settings', W / 2, L.titleY, W - 20);
  for (const k of SETTING_ROWS) drawMapButton(L[k], labels[k]); // (screens/menu.js)
  drawButton(L.back, 'Done', '#d4dc5a', { size: 18 });
  ctx.restore();
}

function settingsTap(x, y) {
  const L = settingsLayout();
  if (inside(x, y, L.sound)) sfx.toggleMute();
  else if (inside(x, y, L.volume)) { sfx.nextVolume(); sfx.gunPickup(); } // (a little jingle at the new volume)
  else if (inside(x, y, L.shake)) {
    settings.shake = !settings.shake;
    store.set('fartwars-shake', settings.shake ? '1' : '0');
    if (settings.shake) addShake(12); // (shows what it looks like)
  } else if (inside(x, y, L.buzz) && canBuzz()) {
    settings.buzz = !settings.buzz;
    store.set('fartwars-buzz', settings.buzz ? '1' : '0');
    buzz(60);
  } else if (inside(x, y, L.aim)) cycleAimHelp();
  else if (inside(x, y, L.install)) {
    const how = app.how;
    if (how === 'prompt') app.install(); // (the browser asks: Install Fart Wars?)
    else if (INSTALL_TIPS[how]) installTip = { text: INSTALL_TIPS[how], until: performance.now() + 5000 };
  }
  else if (inside(x, y, L.back)) closeSettings();
}

addEventListener('keydown', e => {
  if (state === 'settings' && (e.key === 'Escape' || e.key === 'Enter')) {
    e.stopImmediatePropagation();
    closeSettings();
  }
});
