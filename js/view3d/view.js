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
// view3d.render(dt, src)   copies one frame of the game into the scene and draws it. src (play3d.js):
//   { world: {w, h}, me: {x, y}, actors: players (see syncPlayers), enemies: Classic's,
//     storm: [x, y, r] or null, first: true for the first-person camera, yaw: where you look }
//   (shots, gas, food, pickups, carrots and sparks come from the shared world lists)
// view3d.show(on)          shows or hides the 3D canvas
// view3d.toScreen(x, y, h) where an arena spot (h above the ground) is on screen, in game units
// view3d.pick(sx, sy)      the arena spot under a screen point (the mouse), at gun height
const view3d = (() => {
  const AIM_HEIGHT = 20; // shots fly at gun height (the models are drawn 1.35 times life size)
  const EYE_HEIGHT = 36; // first person: your eyes (about where your animal's eyes are)
  let renderer = null, scene, camera, arena = null, canvas3d, ray, aimPlane;
  let bulletInst, cloudInst, sparkInst, tmp, tmpColor;
  let held = null; // first person: the gun in your paws, at the bottom right of the view
  const arenas = new Map();  // 'w x h' -> arena (Classic's arena is smaller than multiplayer's)
  const models = new Map();  // player id -> animal model
  const foes = new Map();    // Classic enemy -> gas monster model
  const pools = { rockets: [], rings: [], foods: [], guns: [], carrots: [] };
  const camAt = { x: 0, y: 0, ready: false };
  const last = { x: 0, y: 0 }; // where you were last frame (for aiming at the sky)
  let shown = false, firstPerson = false;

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
    camera.rotation.order = 'YXZ'; // (first person: turn left-right, then tilt)
    scene.add(camera);             // (so the gun you hold in first person, a child of it, gets drawn)
    held = new THREE.Group();
    held.position.set(7, -7.5, -26);
    held.scale.setScalar(0.45);
    camera.add(held);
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
    if (firstPerson) {
      // first person: a wide view, so you can see around you (wider still on upright phones)
      camera.fov = clamp(2 * Math.atan(Math.tan((95 / 2) * Math.PI / 180) / camera.aspect) * 180 / Math.PI, 60, 100);
      camera.near = 2;
    } else {
      // over the shoulder: keep about the same width of arena in view on any screen
      const vfov = 2 * Math.atan(Math.tan((62 / 2) * Math.PI / 180) / camera.aspect) * 180 / Math.PI;
      camera.fov = clamp(vfov, 42, 78);
      camera.near = 10;
    }
    camera.updateProjectionMatrix();
  }

  function show(on) {
    if (!renderer || shown === on) return;
    shown = on;
    canvas3d.style.display = on ? 'block' : 'none';
    if (!on) {
      for (const m of models.values()) scene.remove(m.root);
      for (const m of foes.values()) scene.remove(m.root);
      models.clear(); foes.clear(); camAt.ready = false;
    }
  }

  // The arena for this map in a world this size (built the first time it's needed).
  function useArena(world, map) {
    const key = map + ':' + world.w + 'x' + world.h;
    if (!arenas.has(key)) arenas.set(key, buildArena(scene, world.w, world.h, map));
    if (arena !== arenas.get(key)) {
      for (const [k, a] of arenas) a.root.visible = k === key;
      arena = arenas.get(key);
      scene.background = new THREE.Color(arena.sky);
      scene.fog = new THREE.Fog(arena.sky, 1100, 2900); // far things fade into the sky, so the world feels endless
    }
  }

  // ---------- the camera ----------
  function moveCamera(dt, src) {
    const me = src.me;
    // screen shake: none at all in first person (it threw your aim off), gentle over the shoulder
    const shakeK = src.first ? 0 : 0.3;
    const sx = (Math.random() - 0.5) * shake * shakeK, sy = (Math.random() - 0.5) * shake * shakeK;
    if (src.first) {
      // first person: at your eyes, looking where you look (tilted down a little, to see the ground)
      camera.position.set(me.x, (EYE_HEIGHT + (me.lift || 0)) * MODEL_SCALE * 0.8 + sy * 0.3, me.y);
      camera.rotation.set((src.pitch ?? -0.12) + sy * 0.004, -src.yaw - Math.PI / 2 + sx * 0.003, 0); // (pitch: looking up or down, fp.js)
      camAt.ready = false;
      return;
    }
    // over the shoulder: behind and above you, gliding after you
    const k = camAt.ready ? 1 - Math.exp(-dt * 7) : 1;
    camAt.x += (me.x - camAt.x) * k; camAt.y += (me.y - camAt.y) * k;
    camAt.ready = true;
    const far = camera.aspect < 1 ? 1.3 : 1; // upright phones: a bit further back
    camera.position.set(camAt.x + sx, 430 * far + sy, camAt.y + 320 * far);
    camera.rotation.set(0, 0, 0);
    camera.lookAt(camAt.x + sx, 0, camAt.y - 30);
  }

  // First person: the gun in your paws, bobbing as you walk and kicking back when you fire.
  function holdGun(src, dt) {
    const me = src.actors.find(p => p.me);
    held.visible = !!(src.first && me && me.al && !(me.fx & FX_BITS.hib));
    if (!held.visible) return;
    const g = GUNS[me.g] ? me.g : 0;
    if (held.userData.gun !== g) {
      if (held.userData.model) held.remove(held.userData.model);
      held.userData.model = buildGun(g);
      cartoonize(held.userData.model, 0.5);
      held.userData.model.rotation.y = Math.PI / 2; // (guns are built pointing along +x; the camera looks along -z)
      held.add(held.userData.model);
      held.userData.gun = g;
    }
    const m = models.get(me.id), t = performance.now() / 1000;
    const walk = m ? Math.min(1, m.speed / PLAYER.speed) : 0, kick = fp.kick;
    held.position.set(7 + Math.sin(t * 9) * 0.6 * walk, -7.5 + Math.abs(Math.cos(t * 9)) * 0.8 * walk, -26 + kick * 4);
    held.rotation.set(kick * 0.25, 0, 0);
  }

  // ---------- the players ----------
  // actors: [{ id, x, y, a (aim), an (animal), g (gun), facing, fx (FX_BITS), al (alive), pr (just
  //   respawned), gas, color, me (you), myFx (your own skill timers: smoother), hurt }]
  function syncPlayers(dt, actors, first) {
    const seen = new Set();
    for (const p of actors) {
      seen.add(p.id);
      let m = models.get(p.id);
      if (m && m.animal !== p.an) { scene.remove(m.root); m = null; } // changed animal in the lobby
      if (!m) { m = buildAnimal(p.an); m.px = p.x; m.py = p.y; m.speed = 0; m.lift = 0; scene.add(m.root); models.set(p.id, m); }
      const me = !!p.me, bits = p.fx | 0, own = me ? p.myFx : null;
      // how fast it's going (from how far it moved), smoothed so the legs don't twitch
      const moved = dt > 0 ? Math.hypot(p.x - m.px, p.y - m.py) / dt : 0;
      m.speed += (Math.min(moved, 900) - m.speed) * Math.min(1, dt * 10);
      m.px = p.x; m.py = p.y;
      // up in the air (a leap or a jump pad), or standing on top of something it climbed (world/maps.js)
      const on = bits & FX_BITS.up ? standingOn(p.x, p.y) : null;
      const lift = own && own.leap ? leapHeight(own.leap) * 70 : bits & FX_BITS.leap ? 40 : on ? OBSTACLE_KINDS[on.kind].h / MODEL_SCALE : 0;
      m.lift += (lift - m.lift) * (own && own.leap ? 1 : Math.min(1, dt * 10)); // (climbing up and down is smooth)
      const sneaking = !!(bits & FX_BITS.sneak);
      animateAnimal(m, {
        x: p.x, y: p.y, facing: p.facing ?? Math.PI / 2, aim: p.a || 0, gun: GUNS[p.g] ? p.g : 0,
        speed: m.speed, lift: m.lift, spin: fxSpin(p.an, own ? own.dash : null, bits), bits,
        ghost: me && sneaking, hidden: !p.al || (!me && sneaking) || (me && first), blink: !!p.pr,
        gas: clamp((p.gas ?? PLAYER.maxGas) / PLAYER.maxGas, 0, 1), hurt: !!p.hurt, color: p.color, pw: p.pw,
      }, dt);
    }
    for (const [id, m] of models) if (!seen.has(id)) { scene.remove(m.root); models.delete(id); }
  }

  // Classic's enemies: angry balls of gas hopping towards you.
  function syncEnemies(list) {
    const seen = new Set();
    for (const e of list) {
      seen.add(e);
      let m = foes.get(e);
      if (!m) { m = buildFoe(e); scene.add(m.root); foes.set(e, m); }
      animateFoe(m, e, last);
    }
    for (const [e, m] of foes) if (!seen.has(e)) { scene.remove(m.root); foes.delete(e); }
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
      // (shots from up high start at the shooter's height and dip down to gun height as they go)
      const dip = b.up ? 40 * Math.max(0, 1 - Math.hypot(b.x - (b.x0 ?? b.x), b.y - (b.y0 ?? b.y)) / 320) : 0;
      tmp.position.set(b.x, AIM_HEIGHT + dip, b.y); tmp.scale.setScalar(b.bubble ? 8 : b.sniper ? 3.2 : 4.5); tmp.rotation.set(0, 0, 0); tmp.updateMatrix();
      bulletInst.setMatrixAt(n, tmp.matrix);
      bulletInst.setColorAt(n++, tmpColor.set(b.color || '#c8e65a'));
    }
    for (const s of foeShots) { // the Bean King's beans (classic/boss.js)
      if (n >= 500) break;
      tmp.position.set(s.x, AIM_HEIGHT, s.y); tmp.scale.set(7, 4.5, 4.5); tmp.rotation.set(0, yaw(Math.atan2(s.vy, s.vx)), 0); tmp.updateMatrix();
      bulletInst.setMatrixAt(n, tmp.matrix);
      bulletInst.setColorAt(n++, tmpColor.set('#9a4a2a'));
    }
    bulletInst.count = n;
    bulletInst.instanceMatrix.needsUpdate = true; bulletInst.instanceColor.needsUpdate = true;
    hideFrom(pools.rockets, r);
  }

  // (first person: things right at your face would fill the screen, so they're left out: food,
  // drops, sparks and the gas puff you're standing in, which tints the screen green instead)
  const atFace = (x, y, r) => firstPerson && Math.hypot(x - last.x, y - last.y) < r;
  let inGas = false;

  function syncClouds() {
    const t = performance.now() / 1000;
    let n = 0;
    inGas = false;
    for (const c of clouds) {
      if (n >= 400) break;
      if (atFace(c.x, c.y, c.r * 0.85)) { inGas = true; continue; }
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
      if (atFace(p.x, p.y, 30)) continue;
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

  // ---------- the game mode's objective (mp/modes.js): the zone, or the bean and its pads ----------
  let obj = null;
  function syncObjective(ob) {
    if (!obj) {
      obj = { zone: part(scene, geo('zone', () => new THREE.CylinderGeometry(1, 1, 1, 64, 1, true)), mat('#ffffff', { opacity: 0.22, side: THREE.DoubleSide })),
              zoneRing: part(scene, ringGeo(0.94), mat('#ffffff', { opacity: 0.7 })),
              bean: new THREE.Group(), pads: [] };
      obj.zoneRing.rotation.x = -Math.PI / 2;
      part(obj.bean, capsuleGeo(), mat('#9a4a2a'), 0, 0, 0, 11, 7, 8).rotation.z = Math.PI / 2 - 0.4;
      part(obj.bean, sphereGeo(8), mat('#ffffff', { opacity: 0.35 }), -4, 6, -3, 6, 2.5, 3);
      obj.beanShadow = blobShadow(scene, 16);
      scene.add(obj.bean);
    }
    const t = performance.now() / 1000;
    const hill = ob && ob.kind === 'hill', bean = ob && ob.kind === 'bean';
    obj.zone.visible = obj.zoneRing.visible = !!hill;
    obj.bean.visible = obj.beanShadow.visible = !!bean;
    if (hill) {
      const c = holderColor(ob);
      obj.zone.position.set(ob.x, 22, ob.y); obj.zone.scale.set(ob.r, 44, ob.r);
      obj.zoneRing.position.set(ob.x, 1.5, ob.y); obj.zoneRing.scale.set(ob.r, ob.r, 1);
      obj.zone.material = mat(c, { opacity: 0.22, side: THREE.DoubleSide }); obj.zoneRing.material = mat(c, { opacity: 0.7 });
    }
    const padList = bean ? ob.pads : [];
    while (obj.pads.length < padList.length) {
      const p = part(scene, ringGeo(0.55), mat('#ffffff', { opacity: 0.8 }), 0, 1.6, 0, 1, 1, 1);
      p.rotation.x = -Math.PI / 2;
      obj.pads.push(p);
    }
    obj.pads.forEach((m, i) => {
      const p = padList[i];
      m.visible = !!p;
      if (!p) return;
      const s = MODES.bean.padRadius * (1 + 0.06 * Math.sin(t * 5));
      m.position.set(p.x, 1.6, p.y); m.scale.set(s, s, 1);
      m.material = mat(teamColor(p.team), { opacity: 0.85 });
    });
    if (bean) { // the bean: bobbing on the ground, or held up high by its carrier
      const up = ob.carrier ? 78 : 18 + Math.sin(t * 3) * 4;
      obj.bean.position.set(ob.x, up, ob.y);
      obj.bean.rotation.y = t * (ob.carrier ? 3 : 1);
      obj.bean.scale.setScalar(ob.carrier ? 1 : 1.4);
      obj.beanShadow.position.set(ob.x, 0.6, ob.y);
    }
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
      g.visible = !atFace(f.x, f.y, 50);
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
      const g = drop(i), heart = p.type === 'hp', power = p.type === 'power', kind = heart ? 'hp' : power ? 'p' + p.power : p.gun;
      g.visible = !(p.t < 3 && (p.t * 6 | 0) % 2) && !atFace(p.x, p.y, 50); // flashes when about to vanish (Classic)
      g.position.set(p.x, 0, p.y);
      if (g.userData.kind !== kind) { // a different thing than this slot showed last time
        if (g.userData.model) g.remove(g.userData.model);
        if (power) { // a power-up: its picture (config.js POWERUPS)
          g.userData.model = new THREE.Sprite(emojiMat(POWERUPS[p.power].icon));
          g.userData.model.scale.set(22, 22, 1);
        } else { g.userData.model = heart ? buildHeart() : buildGun(p.gun); cartoonize(g.userData.model, 0.6); }
        g.userData.model.scale.setScalar(1.5);
        g.add(g.userData.model);
        g.userData.kind = kind;
        g.userData.glow.material = mat(heart ? '#ff4d6d' : power ? POWERUPS[p.power].color : GUNS[p.gun].color, { opacity: 0.7 });
      }
      g.userData.model.position.set(heart || power ? 0 : -18, 20 + Math.sin(t * 3 + p.x) * 4, 0);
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

  function render(dt, src) {
    if (!renderer) return;
    show(true);
    if (firstPerson !== !!src.first) { firstPerson = !!src.first; fit(); }
    useArena(src.world, currentMap.index); // (the map being played: world/maps.js)
    last.x = src.me.x; last.y = src.me.y;
    moveCamera(dt, src);
    syncPlayers(dt, src.actors, src.first);
    syncEnemies(src.enemies || []);
    holdGun(src, dt);
    syncShots();
    syncClouds();
    syncSparks();
    syncItems();
    updateStorm3d(arena, src.storm || null);
    syncObjective(src.objective || null);
    updateObstacles3d(arena, obstacles, src.first ? null : src.me); // (blown-up barrels; cover in front of you fades)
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
    if (!renderer) return { x: last.x, y: last.y };
    ray.setFromCamera(new THREE.Vector2(sx / W * 2 - 1, 1 - sy / H * 2), camera);
    const hit = ray.ray.intersectPlane(aimPlane, new THREE.Vector3());
    if (hit) return { x: hit.x, y: hit.z };
    // (pointing at the sky: aim far away in that direction)
    const d = ray.ray.direction;
    return { x: last.x + d.x * 2000, y: last.y + d.z * 2000 };
  }

  // First person: how far left (-) or right (+) of straight ahead screen column sx looks, as an angle.
  const screenAngle = sx => (renderer ? Math.atan((sx / W * 2 - 1) * Math.tan(camera.fov * Math.PI / 360) * camera.aspect) : 0);

  return { init, render, show, toScreen, pick, screenAngle, get inGas() { return inGas; }, aimHeight: AIM_HEIGHT, models, get ready() { return !!renderer; }, get scene() { return scene; } };
})();
