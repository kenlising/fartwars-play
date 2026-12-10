// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The 3D arena: a mown field with a fence round the edge, scenery outside it, the sky and
// lights, and the Fart Storm (a wall of green gas, and a green haze over the ground outside it).
// The arena is the same ww x wh rectangle the rules use: arena (x, y) is 3D (x, 0, y).

// Many copies of one shape in a single draw (fence posts, trees): fast even on phones. Added to `scene` (any group).
// list: [{ x, y, z, sx, sy, sz, ry }]
function scatter(scene, geometry, material, list) {
  const inst = new THREE.InstancedMesh(geometry, material, list.length);
  const o = new THREE.Object3D();
  list.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z);
    o.scale.set(p.sx, p.sy ?? p.sx, p.sz ?? p.sx);
    o.rotation.set(0, p.ry || 0, 0);
    o.updateMatrix();
    inst.setMatrixAt(i, o.matrix);
  });
  scene.add(inst);
  return inst;
}

// The ground (grass, sand, snow or concrete, by the map's theme): two shades in mowing stripes,
// with flecks.
function groundTexture(th) {
  const tex = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = th.groundA; c.fillRect(0, 0, w, h);
    c.fillStyle = th.groundB; c.fillRect(0, 0, w / 2, h);
    const rnd = seeded(3);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = rnd() < 0.5 ? th.fleckA : th.fleckB;
      c.fillRect(rnd() * w, rnd() * h, 2, 3 + rnd() * 3);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// The arena for map `mapIndex` (world/maps.js) in a ww x wh world. Returns { root, sky, wall, haze,
// obstacles: the obstacle models, in the map's order (barrels hide when blown up) }.
function buildArena(scene, ww, wh, mapIndex = 0) {
  const th = THEMES[(MAPS[mapIndex] || MAPS[0]).theme];
  const sky = th.sky; // (the view sets the sky and fog, which fade far things away, when this arena is shown)
  const root = new THREE.Group(); // (everything in this arena, so it can be hidden when another is in use)
  scene.add(root);

  // light: a soft sky light (tints from above and below) and a sun for highlights
  root.add(new THREE.HemisphereLight('#eef8ff', '#5a7a3a', 1.7));
  const sun = new THREE.DirectionalLight('#fff1d0', 1.9);
  sun.position.set(-0.5, 1, 0.35);
  root.add(sun);

  // the ground: the arena's mown grass, and wilder fields all around
  const fields = part(root, new THREE.PlaneGeometry(9000, 9000), mat(th.fields), ww / 2, -1, wh / 2);
  fields.rotation.x = -Math.PI / 2;
  const tex = groundTexture(th);
  tex.repeat.set(ww / 240, wh / 240);
  const floor = part(root, new THREE.PlaneGeometry(ww, wh), new THREE.MeshLambertMaterial({ map: tex }), ww / 2, 0, wh / 2);
  floor.rotation.x = -Math.PI / 2;

  // the fence round the edge: posts, and two rails along each side
  const posts = [], rails = [];
  const side = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 60);
    for (let i = 0; i <= n; i++) posts.push({ x: x0 + (x1 - x0) * i / n, y: 14, z: z0 + (z1 - z0) * i / n, sx: 4, sy: 28, sz: 4 });
    for (const y of [10, 22]) rails.push({ x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, sx: len, sy: 3, sz: 2.5, ry: -Math.atan2(z1 - z0, x1 - x0) });
  };
  const m = 24; // just outside the edge players can reach
  side(-m, -m, ww + m, -m); side(ww + m, -m, ww + m, wh + m); side(ww + m, wh + m, -m, wh + m); side(-m, wh + m, -m, -m);
  scatter(root, boxGeo(), mat('#a0703f', { flat: true }), posts);
  scatter(root, boxGeo(), mat('#c49056', { flat: true }), rails);

  // scenery outside the fence, the same every time (seeded): trees, bushes, rocks and hay bales
  const rnd = seeded(2026 + mapIndex);
  const outside = (gap, spread) => { // a random spot in a band around the arena
    for (;;) {
      const x = -spread + rnd() * (ww + spread * 2), z = -spread + rnd() * (wh + spread * 2);
      if (x < -gap || x > ww + gap || z < -gap || z > wh + gap) return { x, z };
    }
  };
  const trunks = [], crowns = [], crowns2 = [], bushes = [], rocks = [], bales = [];
  for (let i = 0; i < 170; i++) {
    const { x, z } = outside(110, 1300), s = 0.8 + rnd() * 0.7;
    trunks.push({ x, y: 16 * s, z, sx: 7 * s, sy: 32 * s, sz: 7 * s });
    (rnd() < 0.5 ? crowns : crowns2).push({ x, y: 62 * s, z, sx: 34 * s, sy: 70 * s, sz: 34 * s, ry: rnd() * 6 });
  }
  for (let i = 0; i < 90; i++) { const { x, z } = outside(50, 700), s = 10 + rnd() * 14; bushes.push({ x, y: s * 0.4, z, sx: s * 1.3, sy: s, sz: s * 1.1, ry: rnd() * 6 }); }
  for (let i = 0; i < 50; i++) { const { x, z } = outside(50, 800), s = 6 + rnd() * 12; rocks.push({ x, y: s * 0.3, z, sx: s * 1.2, sy: s * 0.8, sz: s, ry: rnd() * 6 }); }
  for (let i = 0; i < 14; i++) { const { x, z } = outside(80, 500); bales.push({ x, y: 12, z, sx: 15, sy: 26, sz: 15, ry: rnd() * 3 }); }
  scatter(root, cylGeo(0.8, 6), mat(th.trunk, { flat: true }), trunks);
  scatter(root, coneGeo(7), mat(th.crown, { flat: true }), crowns);
  scatter(root, geo('ico', () => new THREE.IcosahedronGeometry(0.6, 0)), mat(th.crown2, { flat: true }), crowns2);
  scatter(root, geo('ico1', () => new THREE.IcosahedronGeometry(1, 0)), mat(th.bush, { flat: true }), bushes);
  scatter(root, geo('dodeca', () => new THREE.DodecahedronGeometry(1, 0)), mat('#9a9a92', { flat: true }), rocks);
  scatter(root, cylGeo(1, 12), mat('#e2c165', { flat: true }), bales); // round hay bales standing on end

  // a red barn past the top-left corner
  const barn = new THREE.Group();
  barn.position.set(-260, 0, -230);
  barn.rotation.y = 0.5;
  root.add(barn);
  part(barn, boxGeo(), mat('#b8402f', { flat: true }), 0, 50, 0, 150, 100, 110);
  const roof = part(barn, cylGeo(1, 3), mat('#5b3a2a', { flat: true }), 0, 118, 0, 82, 150, 40);
  roof.rotation.set(0, 0, Math.PI / 2);
  part(barn, boxGeo(), mat('#f4efe6', { flat: true }), 0, 40, 56, 60, 80, 2);
  part(barn, boxGeo(), mat('#7a2a1f', { flat: true }), 0, 38, 57, 50, 72, 2);

  // flowers dotted over the arena's grass (only for show: they don't get in the way)
  if (th.flowers) {
    const flowers = [];
    for (let i = 0; i < 160; i++) flowers.push({ x: 20 + rnd() * (ww - 40), y: 1.5, z: 20 + rnd() * (wh - 40), sx: 2.2 + rnd() * 1.6, sy: 2, ry: rnd() * 6 });
    scatter(root, sphereGeo(6), mat('#fff6a8'), flowers.filter((f, i) => i % 3 === 0));
    scatter(root, sphereGeo(6), mat('#ffb3cf'), flowers.filter((f, i) => i % 3 === 1));
    scatter(root, sphereGeo(6), mat('#ffffff'), flowers.filter((f, i) => i % 3 === 2));
  }

  // jump pads (a springy disc with an arrow the way it flings you) and secret tunnel holes
  for (const p of mapPads(mapIndex, ww, wh)) {
    part(root, cylGeo(1, 20), mat('#2f4a6b'), p.x, 2, p.y, PADS.radius, 4, PADS.radius);
    part(root, cylGeo(1, 20), mat('#7fd0e0', { emissive: '#1d5a66' }), p.x, 4.5, p.y, PADS.radius * 0.75, 1.5, PADS.radius * 0.75);
    const turn = new THREE.Group(); // (pointing along +x, then turned the way the pad flings you)
    turn.position.set(p.x, 6, p.y);
    turn.rotation.y = yaw(Math.atan2(p.ty - p.y, p.tx - p.x));
    root.add(turn);
    part(turn, coneGeo(3), mat('#e0f7ff', { emissive: '#3a6a77' }), 0, 0, 0, 3, 18, 9).rotation.z = -Math.PI / 2; // (flat and wide)
  }
  for (const tn of mapTunnels(mapIndex, ww, wh)) for (const h of [tn.a, tn.b]) {
    const hole = part(root, discGeo(), mat('#0b0806'), h.x, 0.9, h.y, TUNNELS.radius, TUNNELS.radius, 1); hole.rotation.x = -Math.PI / 2;
    part(root, torusGeo(Math.PI * 2, 0.3), mat('#5a4030', { flat: true }), h.x, 1.5, h.y, TUNNELS.radius + 2, TUNNELS.radius + 2, 6).rotation.x = -Math.PI / 2;
  }

  // the map's obstacles: cover to hide behind (the same spots and sizes the rules use)
  const obs = mapObstacles(mapIndex, ww, wh).map(o => { const m = buildObstacle(o, th); root.add(m); return m; });

  // the Fart Storm: a see-through wall of gas round the safe circle, and green haze outside it
  const gas = { opacity: 0.32, side: THREE.DoubleSide };
  const wall = part(root, geo('stormwall', () => new THREE.CylinderGeometry(1, 1, 1, 96, 1, true)), mat('#9bc23a', gas));
  const haze = part(root, geo('stormhaze', () => new THREE.RingGeometry(1, 40, 96)), mat('#7f9a2a', { opacity: 0.38, side: THREE.DoubleSide }));
  haze.rotation.x = -Math.PI / 2;
  wall.renderOrder = haze.renderOrder = 2;
  wall.visible = haze.visible = false;
  return { root, sky, wall, haze, obstacles: obs };
}

// One obstacle in 3D, standing at its spot: o from mapObstacles (world/maps.js). th: the map's theme
// (platforms take its colours).
function buildObstacle(o, th = THEMES.grass) {
  const k = o.kind === 'platform' ? { ...OBSTACLE_KINDS.platform, color: th.platform[0], dark: th.platform[1] } : OBSTACLE_KINDS[o.kind];
  const g = new THREE.Group(), main = mat(k.color, { flat: true }), dark = mat(k.dark, { flat: true });
  g.position.set(o.x, 0, o.y);
  const h = k.h;
  switch (o.kind) {
    case 'crate': case 'metal': // a box with darker edges and a cross on each side
      part(g, boxGeo(), main, 0, h / 2, 0, o.w, h, o.h);
      for (const [sx, sz] of [[o.w + 1, 5], [5, o.h + 1]]) for (const y of [3, h - 3]) part(g, boxGeo(), dark, 0, y, 0, sx, 5, sz);
      for (const s of [-1, 1]) { const x1 = part(g, boxGeo(), dark, 0, h / 2, s * (o.h / 2 + 0.6), Math.hypot(o.w, h) * 0.9, 4, 1); x1.rotation.z = s * Math.atan2(h, o.w); }
      break;
    case 'platform': // a wide raised floor: planks on top, two steps up the front (towards the camera)
      part(g, boxGeo(), main, 0, h / 2, 0, o.w, h, o.h);
      for (let px = -o.w / 2 + 18; px < o.w / 2 - 4; px += 18) part(g, boxGeo(), dark, px, h + 0.3, 0, 1.2, 0.6, o.h - 4);
      part(g, boxGeo(), dark, 0, h * 0.33, o.h / 2 + 7, 64, h * 0.66, 14);
      part(g, boxGeo(), dark, 0, h * 0.16, o.h / 2 + 18, 48, h * 0.33, 10);
      break;
    case 'wall': case 'ice': // a long block with a cap
      part(g, boxGeo(), o.kind === 'ice' ? mat(k.color, { opacity: 0.85 }) : main, 0, h / 2, 0, o.w, h, o.h);
      part(g, boxGeo(), dark, 0, h + 2, 0, o.w + 4, 4, o.h + 4);
      break;
    case 'hay': // a round bale
      part(g, cylGeo(1, 16), main, 0, h / 2, 0, o.r, h, o.r);
      part(g, cylGeo(1, 16), dark, 0, h + 0.5, 0, o.r * 0.6, 1, o.r * 0.6);
      break;
    case 'rock':
      part(g, geo('dodeca', () => new THREE.DodecahedronGeometry(1, 0)), main, 0, o.r * 0.45, 0, o.r * 1.05, o.r * 0.95, o.r).rotation.y = o.x;
      break;
    case 'barrel': { // red, with dark bands and a green fart sign on top
      part(g, cylGeo(1, 16), main, 0, h / 2, 0, o.r, h, o.r);
      for (const y of [h * 0.25, h * 0.75]) part(g, cylGeo(1, 16), dark, 0, y, 0, o.r + 0.8, 3, o.r + 0.8);
      part(g, cylGeo(1, 16), mat('#a8c040', { emissive: '#3a5010' }), 0, h + 0.8, 0, o.r * 0.55, 1.5, o.r * 0.55);
      break;
    }
    case 'pine': // a trunk and three layers of branches
      part(g, cylGeo(0.8, 8), dark, 0, 20, 0, o.r * 0.45, 40, o.r * 0.45);
      for (const [y, s] of [[55, 2.6], [90, 2.1], [122, 1.5]]) part(g, coneGeo(8), main, 0, y, 0, o.r * s, 55, o.r * s);
      part(g, coneGeo(8), mat('#ffffff', { flat: true }), 0, 140, 0, o.r * 0.7, 20, o.r * 0.7); // snow on top
      break;
    case 'snowman':
      part(g, sphereGeo(14), main, 0, o.r, 0, o.r);
      part(g, sphereGeo(14), main, 0, o.r * 2.2, 0, o.r * 0.7);
      part(g, coneGeo(8), mat('#f08a24'), o.r * 0.7, o.r * 2.25, 0, 2.5, 9, 2.5).rotation.z = -Math.PI / 2;
      for (const z of [-1, 1]) part(g, sphereGeo(6), mat('#111111'), o.r * 0.6, o.r * 2.45, z * o.r * 0.25, 2);
      break;
    case 'cactus': // a tall stem with two arms
      part(g, capsuleGeo(), main, 0, h / 2, 0, o.r, h / 3.4, o.r);
      for (const s of [-1, 1]) {
        const arm = part(g, capsuleGeo(), main, s * o.r * 1.5, h * (s > 0 ? 0.55 : 0.45), 0, o.r * 0.55, 6, o.r * 0.55);
        arm.rotation.z = s * -0.25;
      }
      break;
  }
  // anything else you can climb: a little step on its front, so you can tell
  if (k.climb && o.kind !== 'platform') {
    const front = o.r ? o.r : o.h / 2, wide = o.r ? o.r * 0.9 : Math.min(o.w * 0.5, 36);
    part(g, boxGeo(), dark, 0, h * 0.18, front + 4, wide, h * 0.36, 9);
  }
  // a blown-up barrel leaves a scorch mark; a smashed crate, a few planks
  if (k.boom) { const s = part(g, discGeo(), mat('#000000', { opacity: 0.4 }), 0, 0.8, 0, o.r * 1.5, o.r * 1.5, 1); s.rotation.x = -Math.PI / 2; g.userData.scorch = s; s.visible = false; }
  else if (o.kind === 'crate') {
    const d = new THREE.Group();
    for (let i = 0; i < 6; i++) part(d, boxGeo(), main, Math.cos(i * 2.4) * o.w * 0.4, 2, Math.sin(i * 1.7) * o.h * 0.4, 26, 3, 7).rotation.y = i * 1.3;
    g.add(d); g.userData.scorch = d; d.visible = false;
  }
  return g;
}

// Shows which barrels are blown up and crates smashed: list is the obstacles in play (world/maps.js),
// in the same order.
// fadeFor: you ({x, y}) when the camera is over your shoulder: anything tall enough to hide you
// from the camera (between you and it) turns see-through.
const fadedMats = new Map();
function updateObstacles3d(arena, list, fadeFor = null) {
  arena.obstacles.forEach((g, i) => {
    const o = list[i];
    if (!o) return;
    if (g.userData.scorch) { g.children.forEach(c => { c.visible = c === g.userData.scorch ? o.down : !o.down; }); }
    const halfX = o.r || o.w / 2, halfY = o.r || o.h / 2, reach = OBSTACLE_KINDS[o.kind].h * 0.9 + 40;
    const hides = !!fadeFor && !insideFootprint(o, fadeFor.x, fadeFor.y) && Math.abs(o.x - fadeFor.x) < halfX + 30 && o.y + halfY > fadeFor.y - 10 && o.y - halfY < fadeFor.y + reach;
    if (g.userData.faded === hides) return;
    g.userData.faded = hides;
    g.traverse(m => {
      if (!m.isMesh || m === g.userData.scorch || m.parent === g.userData.scorch) return;
      const base = m.userData.base || (m.userData.base = m.material);
      if (hides && !fadedMats.has(base)) { const f = base.clone(); f.transparent = true; f.opacity = 0.28; f.depthWrite = false; fadedMats.set(base, f); }
      m.material = hides ? fadedMats.get(base) : base;
    });
  });
}

// Moves the storm to match the host's report: st = [x, y, radius], or null when there's none.
function updateStorm3d(arena, st) {
  const on = !!st;
  arena.wall.visible = arena.haze.visible = on;
  if (!on) return;
  const [x, y, r] = st, h = 170;
  arena.wall.position.set(x, h / 2, y);
  arena.wall.scale.set(r, h, r);
  arena.haze.position.set(x, 2, y);
  arena.haze.scale.set(r, r, 1);
  arena.wall.material.opacity = 0.26 + 0.08 * Math.sin(performance.now() / 400); // a slow, gassy pulse
}
