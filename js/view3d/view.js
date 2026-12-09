// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The 3D view: a picture of the flat game, redrawn every frame.
//
// The game itself is 2D. Every frame this copies it into the 3D scene:
//   a player's 3D spot = (x, height of a hop, y)      its turn = the way it faces
// Height is only for show (leaps, bobbing food, arcing carrots). The rules never see it.
//
// It draws on its own canvas underneath the game's 2D canvas, which stays on top for the
// HUD and buttons (and keeps getting every tap and click).
//
// view3d.init()            loads Three.js and builds the scene (rejects if there's no 3D graphics)
// view3d.render(dt)        copies the multiplayer state (mp, bullets, clouds...) and draws
// view3d.show(on)          shows or hides the 3D canvas
// view3d.toScreen(x, y, h) where an arena spot (h above the ground) is on screen, in game units
// view3d.pick(sx, sy)      the arena spot under a screen point (the mouse), at gun height
const view3d = (() => {
  const AIM_HEIGHT = 20; // shots fly at gun height (the models are drawn 1.35 times life size)
  let renderer = null, scene, camera, arena, canvas3d, ray, aimPlane;
  let bulletInst, cloudInst, sparkInst, tmp, tmpColor;
  const models = new Map(); // player id -> animal model
  const pools = { rockets: [], rings: [], foods: [], guns: [], carrots: [] };
  const camAt = { x: 0, y: 0, ready: false };
  let shown = false;

  // Instanced shapes: up to `max` copies, each with its own spot, size and colour.
  function instances(geometry, material, max) {
    const inst = new THREE.InstancedMesh(geometry, material, max);
    inst.setColorAt(0, new THREE.Color('#ffffff')); // (creates the colour list)
    inst.count = 0;
    inst.frustumCulled = false; // (they move around: don't let a stale bounding box hide them)
    scene.add(inst);
    return inst;
  }

  // A pool of meshes made on demand: item(i) returns the i-th, building it the first time.
  function pooled(list, make) {
    return i => { while (list.length <= i) { const m = make(); scene.add(m); list.push(m); } return list[i]; };
  }
  const hideFrom = (list, n) => { for (let i = n; i < list.length; i++) list[i].visible = false; };

  async function init() {
    await loadThree();
    if (renderer) return;
    canvas3d = document.createElement('canvas');
    canvas3d.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:0;display:none';
    cv.style.position = 'relative'; cv.style.zIndex = '1'; // the 2D canvas (HUD, buttons, input) stays on top
    document.body.insertBefore(canvas3d, cv);
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: (window.devicePixelRatio || 1) < 2, powerPreference: 'high-performance' });
    } catch (e) {
      canvas3d.remove();
      throw new Error("This browser can't show 3D graphics.");
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); // (sharper costs phones too much)
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(50, 1, 10, 6000);
    arena = buildArena(scene, MULTIPLAYER.world.w, MULTIPLAYER.world.h);
    ray = new THREE.Raycaster();
    aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -AIM_HEIGHT);
    tmp = new THREE.Object3D(); tmpColor = new THREE.Color();

    bulletInst = instances(sphereGeo(8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 500);
    cloudInst = instances(sphereGeo(12), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.34, depthWrite: false }), 400);
    sparkInst = instances(boxGeo(), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 1500);
    cloudInst.renderOrder = 3;
    addEventListener('resize', fit);
    fit();
  }

  function fit() {
    if (!renderer) return;
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    // keep about the same width of arena in view on any screen (wider view on upright phones)
    const vfov = 2 * Math.atan(Math.tan((62 / 2) * Math.PI / 180) / camera.aspect) * 180 / Math.PI;
    camera.fov = clamp(vfov, 42, 78);
    camera.updateProjectionMatrix();
  }

  function show(on) {
    if (!renderer || shown === on) return;
    shown = on;
    canvas3d.style.display = on ? 'block' : 'none';
    if (!on) { for (const m of models.values()) scene.remove(m.root); models.clear(); camAt.ready = false; }
  }

  // ---------- the camera: behind and above you, gliding after you ----------
  function moveCamera(dt) {
    const me = mp.me;
    const k = camAt.ready ? 1 - Math.exp(-dt * 7) : 1;
    camAt.x += (me.x - camAt.x) * k; camAt.y += (me.y - camAt.y) * k;
    camAt.ready = true;
    const far = camera.aspect < 1 ? 1.3 : 1; // upright phones: a bit further back
    const sx = (Math.random() - 0.5) * shake * 0.8, sy = (Math.random() - 0.5) * shake * 0.8; // screen shake
    camera.position.set(camAt.x + sx, 430 * far + sy, camAt.y + 320 * far);
    camera.lookAt(camAt.x + sx, 0, camAt.y - 30);
  }

  // ---------- the players ----------
  function syncPlayers(dt) {
    const s = mp.snap, seen = new Set();
    const list = [...mp.others.values()];
    const meSnap = s.pl.find(isMe);
    if (meSnap) list.push({ ...meSnap, x: mp.me.x, y: mp.me.y, a: mp.me.aim, al: mp.me.alive ? 1 : 0, an: myAnimal,
                            g: player.gun, facing: mp.me.facing, fx: meSnap.fx | fxBits(mp.me.fx), gas: player.gas });
    for (const p of list) {
      seen.add(p.id);
      let m = models.get(p.id);
      if (m && m.animal !== p.an) { scene.remove(m.root); m = null; } // changed animal in the lobby
      if (!m) { m = buildAnimal(p.an); m.px = p.x; m.py = p.y; m.speed = 0; m.lift = 0; scene.add(m.root); models.set(p.id, m); }
      const me = isMe(p), bits = p.fx | 0;
      // how fast it's going (from how far it moved), smoothed so the legs don't twitch
      const moved = dt > 0 ? Math.hypot(p.x - m.px, p.y - m.py) / dt : 0;
      m.speed += (Math.min(moved, 900) - m.speed) * Math.min(1, dt * 10);
      m.px = p.x; m.py = p.y;
      const lift = me && mp.me.fx.leap ? leapHeight(mp.me.fx.leap) * 70 : bits & FX_BITS.leap ? 40 : 0;
      m.lift += (lift - m.lift) * (me ? 1 : Math.min(1, dt * 12));
      const sneaking = !!(bits & FX_BITS.sneak);
      animateAnimal(m, {
        x: p.x, y: p.y, facing: p.facing ?? Math.PI / 2, aim: p.a || 0, gun: GUNS[p.g] ? p.g : 0,
        speed: m.speed, lift: m.lift, spin: fxSpin(p.an, me ? mp.me.fx.dash : null, bits), bits,
        ghost: me && sneaking, hidden: !p.al || (!me && sneaking), blink: !!p.pr,
        gas: clamp((p.gas ?? PLAYER.maxGas) / PLAYER.maxGas, 0, 1), hurt: me && player.hurt > 0, color: shownColor(p),
      }, dt);
    }
    for (const [id, m] of models) if (!seen.has(id)) { scene.remove(m.root); models.delete(id); }
  }

  // ---------- shots, gas, sparks ----------
  function syncShots() {
    let n = 0, r = 0;
    const rocket = pooled(pools.rockets, () => {
      const g = new THREE.Group();
      const body = part(g, cylGeo(1, 10), mat('#7a5a30'), 0, 0, 0, 5, 18, 5);
      body.rotation.z = -Math.PI / 2;
      const tip = part(g, coneGeo(10), mat('#c9b04a'), 12, 0, 0, 5, 7, 5);
      tip.rotation.z = -Math.PI / 2;
      return g;
    });
    for (const b of bullets) {
      if (b.rocket) {
        const m = rocket(r++);
        m.visible = true;
        m.position.set(b.x, AIM_HEIGHT, b.y);
        m.rotation.y = yaw(Math.atan2(b.vy, b.vx));
        continue;
      }
      if (n >= 500) continue;
      tmp.position.set(b.x, AIM_HEIGHT, b.y); tmp.scale.setScalar(4.5); tmp.rotation.set(0, 0, 0); tmp.updateMatrix();
      bulletInst.setMatrixAt(n, tmp.matrix);
      bulletInst.setColorAt(n++, tmpColor.set(b.color || '#c8e65a'));
    }
    bulletInst.count = n;
    bulletInst.instanceMatrix.needsUpdate = true; bulletInst.instanceColor.needsUpdate = true;
    hideFrom(pools.rockets, r);
  }

  function syncClouds() {
    const t = performance.now() / 1000;
    let n = 0;
    for (const c of clouds) {
      if (n >= 400) break;
      const fade = Math.min(1, c.life / 1.2) * Math.min(1, (c.maxLife - c.life) * 5 + 0.3); // as in world/clouds.js
      const wob = Math.sin(t * 1.3 + c.seed) * 0.08;
      const r = c.r * (0.55 + 0.45 * fade);
      tmp.position.set(c.x, r * 0.35, c.y);
      tmp.scale.set(r * (1 + wob), r * 0.6, r * (1 - wob));
      tmp.rotation.set(0, c.seed, 0);
      tmp.updateMatrix();
      cloudInst.setMatrixAt(n, tmp.matrix);
      cloudInst.setColorAt(n++, tmpColor.set(c.seed % 2 < 1 ? '#a9c04a' : '#93ad3c'));
    }
    cloudInst.count = n;
    cloudInst.instanceMatrix.needsUpdate = true; cloudInst.instanceColor.needsUpdate = true;
  }

  function syncSparks() {
    let n = 0;
    for (const p of particles) {
      if (n >= 1500) break;
      const s = 4.5 * Math.min(1, p.life * 2.5);
      tmp.position.set(p.x, 10 + (1 - Math.min(1, p.life * 1.6)) * 18, p.y); // sparks drift up as they fade
      tmp.scale.setScalar(s); tmp.rotation.set(p.life * 9, p.life * 7, 0); tmp.updateMatrix();
      sparkInst.setMatrixAt(n, tmp.matrix);
      sparkInst.setColorAt(n++, tmpColor.set(p.color || '#ffffff'));
    }
    sparkInst.count = n;
    sparkInst.instanceMatrix.needsUpdate = true; sparkInst.instanceColor.needsUpdate = true;

    // explosion shockwaves: flat rings spreading over the ground
    const ringAt = pooled(pools.rings, () => {
      const m = part(null, ringGeo(0.86), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      return m;
    });
    rings.forEach((r, i) => {
      const m = ringAt(i);
      m.visible = true;
      m.position.set(r.x, 3, r.y);
      m.scale.set(Math.max(1, r.r), Math.max(1, r.r), 1);
      m.material.color.set(r.color);
      m.material.opacity = r.life / r.maxLife;
    });
    hideFrom(pools.rings, rings.length);
  }

  // ---------- food, gun drops, carrots ----------
  function syncItems() {
    const t = performance.now() / 1000;
    const food = pooled(pools.foods, () => {
      const g = new THREE.Group();
      blobShadow(g, 11);
      const s = new THREE.Sprite(emojiMat('🥫'));
      s.scale.set(34, 34, 1);
      g.add(s);
      g.userData.sprite = s;
      return g;
    });
    foods.forEach((f, i) => {
      const g = food(i);
      g.visible = true;
      g.position.set(f.x, 0, f.y);
      g.userData.sprite.material = emojiMat(f.icon);
      g.userData.sprite.position.y = 22 + Math.sin(t * 3 + f.bob) * 4; // bobbing
    });
    hideFrom(pools.foods, foods.length);

    const drop = pooled(pools.guns, () => {
      const g = new THREE.Group();
      blobShadow(g, 14);
      const glow = part(g, ringGeo(0.6), mat('#ffffff', { opacity: 0.7 }), 0, 1.2, 0, 26, 26, 1);
      glow.rotation.x = -Math.PI / 2;
      g.userData.glow = glow;
      return g;
    });
    pickups.forEach((p, i) => {
      const g = drop(i);
      g.visible = true;
      g.position.set(p.x, 0, p.y);
      if (g.userData.gun !== p.gun) { // a different gun than this slot showed last time
        if (g.userData.model) g.remove(g.userData.model);
        g.userData.model = buildGun(p.gun);
        g.userData.model.scale.setScalar(1.5);
        g.add(g.userData.model);
        g.userData.gun = p.gun;
        g.userData.glow.material = mat(GUNS[p.gun].color, { opacity: 0.7 });
      }
      g.userData.model.position.set(-18, 20 + Math.sin(t * 3 + p.x) * 4, 0);
      g.userData.model.rotation.y = 0;
      g.rotation.y = t * 1.5; // turning slowly on the spot
    });
    hideFrom(pools.guns, pickups.length);

    const carrot = pooled(pools.carrots, () => {
      const g = new THREE.Group();
      const root = part(g, coneGeo(8), mat('#f08a24'), 0, 0, 0, 5, 20, 5);
      root.rotation.z = Math.PI;
      part(g, coneGeo(5), mat('#5cb83a'), 0, 13, 0, 3, 8, 3);
      return g;
    });
    carrots.forEach((c, i) => {
      const g = carrot(i), k = Math.min(1, c.t / c.dur);
      g.visible = true;
      g.position.set(c.x0 + (c.x1 - c.x0) * k, 15 + Math.sin(Math.PI * k) * 90, c.y0 + (c.y1 - c.y0) * k); // arcs up and down
      g.rotation.set(0, yaw(Math.atan2(c.y1 - c.y0, c.x1 - c.x0)), -c.t * 14);
    });
    hideFrom(pools.carrots, carrots.length);
  }

  function render(dt) {
    if (!renderer || !mp.snap) return;
    show(true);
    moveCamera(dt);
    syncPlayers(dt);
    syncShots();
    syncClouds();
    syncSparks();
    syncItems();
    updateStorm3d(arena, mp.snap.st);
    renderer.render(scene, camera);
  }

  // ---------- between the screen and the arena ----------
  function toScreen(x, y, h = 0) {
    if (!renderer) return { x: 0, y: 0, s: 1, behind: true };
    const p = new THREE.Vector3(x, h, y);
    const dist = p.distanceTo(camera.position);
    p.project(camera);
    return {
      x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H,
      s: (H / 2) / (Math.tan(camera.fov * Math.PI / 360) * dist), // game units on screen per arena unit there
      behind: p.z > 1,
    };
  }

  function pick(sx, sy) {
    if (!renderer) return { x: mp.me.x, y: mp.me.y };
    ray.setFromCamera(new THREE.Vector2(sx / W * 2 - 1, 1 - sy / H * 2), camera);
    const hit = ray.ray.intersectPlane(aimPlane, new THREE.Vector3());
    if (hit) return { x: hit.x, y: hit.z };
    // (pointing at the sky: aim far away in that direction)
    const d = ray.ray.direction;
    return { x: mp.me.x + d.x * 2000, y: mp.me.y + d.z * 2000 };
  }

  return { init, render, show, toScreen, pick, aimHeight: AIM_HEIGHT, models, get ready() { return !!renderer; }, get scene() { return scene; } };
})();
