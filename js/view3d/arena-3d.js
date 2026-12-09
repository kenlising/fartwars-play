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

// The grass: two greens in mowing stripes, with a few darker flecks.
function grassTexture() {
  const tex = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#7cc25a'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#72b752'; c.fillRect(0, 0, w / 2, h);
    const rnd = seeded(3);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = rnd() < 0.5 ? '#68a94a' : '#8ccd68';
      c.fillRect(rnd() * w, rnd() * h, 2, 3 + rnd() * 3);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function buildArena(scene, ww, wh) {
  const sky = '#a9dcff';
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(sky, 1100, 2900); // far things fade into the sky, so the world feels endless
  const root = new THREE.Group(); // (everything in this arena, so it can be hidden when another is in use)
  scene.add(root);

  // light: a soft sky light (tints from above and below) and a sun for highlights
  root.add(new THREE.HemisphereLight('#eef8ff', '#5a7a3a', 1.7));
  const sun = new THREE.DirectionalLight('#fff1d0', 1.9);
  sun.position.set(-0.5, 1, 0.35);
  root.add(sun);

  // the ground: the arena's mown grass, and wilder fields all around
  const fields = part(root, new THREE.PlaneGeometry(9000, 9000), mat('#86b85c'), ww / 2, -1, wh / 2);
  fields.rotation.x = -Math.PI / 2;
  const tex = grassTexture();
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
  const rnd = seeded(2026);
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
  scatter(root, cylGeo(0.8, 6), mat('#7a5233', { flat: true }), trunks);
  scatter(root, coneGeo(7), mat('#3f8f3c', { flat: true }), crowns);
  scatter(root, geo('ico', () => new THREE.IcosahedronGeometry(0.6, 0)), mat('#4ea347', { flat: true }), crowns2);
  scatter(root, geo('ico1', () => new THREE.IcosahedronGeometry(1, 0)), mat('#5aa84a', { flat: true }), bushes);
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
  const flowers = [];
  for (let i = 0; i < 160; i++) flowers.push({ x: 20 + rnd() * (ww - 40), y: 1.5, z: 20 + rnd() * (wh - 40), sx: 2.2 + rnd() * 1.6, sy: 2, ry: rnd() * 6 });
  scatter(root, sphereGeo(6), mat('#fff6a8'), flowers.filter((f, i) => i % 3 === 0));
  scatter(root, sphereGeo(6), mat('#ffb3cf'), flowers.filter((f, i) => i % 3 === 1));
  scatter(root, sphereGeo(6), mat('#ffffff'), flowers.filter((f, i) => i % 3 === 2));

  // the Fart Storm: a see-through wall of gas round the safe circle, and green haze outside it
  const gas = { opacity: 0.32, side: THREE.DoubleSide };
  const wall = part(root, geo('stormwall', () => new THREE.CylinderGeometry(1, 1, 1, 96, 1, true)), mat('#9bc23a', gas));
  const haze = part(root, geo('stormhaze', () => new THREE.RingGeometry(1, 40, 96)), mat('#7f9a2a', { opacity: 0.38, side: THREE.DoubleSide }));
  haze.rotation.x = -Math.PI / 2;
  wall.renderOrder = haze.renderOrder = 2;
  wall.visible = haze.visible = false;
  return { root, wall, haze };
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
