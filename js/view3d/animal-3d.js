// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The animals and their fart guns in 3D, built from simple shapes like modelling clay
// (no model files). Colours come from ANIMALS and GUNS in config.js, so they match the 2D game.
//
// buildAnimal(index) -> a model; animateAnimal(model, look, dt) poses it every frame.
// Sizes are in arena units (a player's radius is 16). Models face +x; kit.js's yaw() turns them.
//
// The look is a cute cartoon: a big head on a small round body with stubby legs, big shiny eyes,
// rosy cheeks and a little smile, toon shading and dark outlines (kit.js cartoonize).

// ---------- shared parts ----------

// Two big shiny eyes on the front of the head. white: white eyeballs (for dark faces).
// iris: the coloured ring round the pupil, like a real animal's (null: a plain dot, the panda)
function eyes3d(head, { x = 8.4, y = 2.8, apart = 4.5, size = 2.5, white = false, pupil = '#111111', iris = '#5a3420' } = {}) {
  const g = new THREE.Group();
  head.add(g);
  for (const s of [-1, 1]) {
    if (white) part(g, sphereGeo(10), mat('#ffffff'), x - 0.6, y, s * apart, size * 1.4);
    if (iris) {
      part(g, sphereGeo(12), mat(iris), x + (white ? 0.5 : 0), y, s * apart, size, size * 1.15, size);
      part(g, sphereGeo(10), mat(pupil), x + (white ? 0.5 : 0) + size * 0.55, y, s * apart, size * 0.55, size * 0.65, size * 0.55);
    } else part(g, sphereGeo(12), mat(pupil), x + (white ? 0.5 : 0), y, s * apart, size, size * 1.15, size);
    // two sparkles: a big one up high, a little one below (the cartoon "shiny eyes")
    part(g, sphereGeo(6), mat('#ffffff', { emissive: '#666666' }), x + size * 0.8, y + size * 0.5, s * apart - size * 0.3, size * 0.38);
    part(g, sphereGeo(6), mat('#ffffff', { emissive: '#666666' }), x + size * 0.85, y - size * 0.35, s * apart + size * 0.25, size * 0.18);
  }
  return g;
}

// An ear on a hinge at its base (so it can twitch and flop: animateAnimal). Returns the hinge;
// the ear's parts go in it, standing up from (0, 0, 0). side: -1 or 1.
function earHinge(head, x, y, z, side, tiltX = 0, tiltZ = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.set(side * tiltX, 0, tiltZ);
  g.userData.side = side;
  head.add(g);
  (head.userData.ears || (head.userData.ears = [])).push(g);
  return g;
}

// Cone ears (pointy), standing up from the top of the head, each tilted outwards.
// inner: a paler cone in front; tip: a darker tip (the fox).
function pointyEars(head, color, { x = 0.5, y = 10, z = 5.5, w = 5, h = 9, tilt = 0.3, inner = null, tip = null } = {}) {
  for (const s of [-1, 1]) {
    const e = earHinge(head, x, y - h * 0.45, s * z, s, tilt);
    part(e, coneGeo(10), mat(color), 0, h * 0.5, 0, w, h, w * 0.6);
    if (inner) part(e, coneGeo(10), mat(inner), w * 0.32, h * 0.42, 0, w * 0.6, h * 0.72, w * 0.3);
    if (tip) part(e, coneGeo(10), mat(tip), 0, h * 0.82, 0, w * 0.42, h * 0.38, w * 0.3);
  }
}

// Round ears (bear, panda, skunk) on the top corners of the head. inner: the colour inside them.
function roundEars(head, color, inner, { y = 9, z = 7.5, r = 5 } = {}) {
  for (const s of [-1, 1]) {
    const e = earHinge(head, -0.5, y - r * 0.5, s * z, s, 0.35);
    part(e, sphereGeo(12), mat(color), 0, r * 0.5, 0, r, r, r * 0.6);
    if (inner) part(e, sphereGeo(10), mat(inner), 1.7, r * 0.45, 0, r * 0.55, r * 0.55, r * 0.3);
  }
}

// A snout sticking out of the face: a squashed ball, with a nose on the end.
function snout3d(head, color, { x = 9.5, y = -2.5, sx = 5, sy = 4, sz = 5.5, nose = '#111111', noseR = 1.8 } = {}) {
  part(head, sphereGeo(14), mat(color), x, y, 0, sx, sy, sz);
  if (nose) part(head, sphereGeo(10), mat(nose), x + sx * 0.9, y + sy * 0.45, 0, noseR, noseR * 0.8, noseR * 1.25);
}

// ---------- each animal's own parts (3D versions of ANIMAL_PARTS in art/animals.js) ----------
// k: { head, torso (the spinning body group), tail (a group at the back), fur, dark, light }
// Ears and snouts are sized like the real animal's (a fox's tall ears, a bunny's long ones, a
// bear's round ones), just softer and rounder. Each returns the eyes (so they can blink).
const ANIMAL_3D = {
  pig(k) {
    const snout = part(k.head, cylGeo(1, 16), mat(k.dark), 10.6, -1.8, 0, 4.6, 3.2, 4);
    snout.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) part(k.head, sphereGeo(8), mat('#8a3a55'), 12.3, -1.6, s * 1.6, 0.8, 1.2, 0.9);
    for (const s of [-1, 1]) { // big floppy ears, folded forwards, pink inside
      const e = earHinge(k.head, 1.5, 9.5, s * 6.5, s, 0.5, -0.85);
      part(e, coneGeo(4), mat(k.dark), 0, 0, 0, 6, 9, 2.6);
      part(e, coneGeo(4), mat(k.light), 0.7, -0.3, 0, 3.8, 6, 1.2);
    }
    const curl = part(k.tail, torusGeo(Math.PI * 1.6, 0.32), mat(k.fur), -1.5, 2, 0, 3);
    curl.rotation.y = Math.PI / 2;
    return eyes3d(k.head, { y: 3.4 });
  },
  skunk(k) {
    roundEars(k.head, k.fur, '#555555', { r: 3.8, y: 9.2, z: 6.5 });  // small round ears
    part(k.head, sphereGeo(12), mat(k.light), 1.5, 10.2, 0, 8, 1.4, 1.8);   // a thin white stripe over the head...
    part(k.head, sphereGeo(12), mat(k.light), 8.8, 4.8, 0, 2.2, 3.6, 1.3);  // ...down to its nose
    for (const s of [-1, 1]) part(k.torso, sphereGeo(12), mat(k.light), -1, 10.6, s * 3, 12, 1.8, 1.6); // two stripes down the back
    part(k.head, sphereGeo(10), mat('#f08aa5'), 11.3, -1.2, 0, 1.4, 1.1, 1.6);
    part(k.tail, sphereGeo(), mat(k.fur), -5, 11, 0, 6.5, 12, 7);           // big fluffy tail, standing up
    part(k.tail, sphereGeo(), mat(k.light), -6.8, 14, 0, 2.6, 10, 3);
    return eyes3d(k.head, { white: true, size: 2.1, y: 2.6 });
  },
  cat(k) {
    pointyEars(k.head, k.fur, { inner: k.light, w: 5.2, h: 8.5, y: 10, z: 5.6 });
    for (const s of [-1, 1]) part(k.head, sphereGeo(10), mat(k.light), 9.6, -2.6, s * 1.8, 2.4, 2, 2.4); // muzzle puffs
    const nose = part(k.head, coneGeo(4), mat('#e0607e'), 11.4, -0.6, 0, 1.4, 1.5, 1.4);
    nose.rotation.z = Math.PI;
    for (const s of [-1, 1]) for (const tilt of [-0.15, 0.15]) { // whiskers
      const w = part(k.head, cylGeo(1, 4), mat('#333333'), 10, -2, s * 6.5, 0.15, 8, 0.15);
      w.rotation.x = s * (Math.PI / 2 - 0.2); w.rotation.z = tilt;
    }
    const t1 = part(k.tail, capsuleGeo(), mat(k.fur), -2, 5, 0, 1.8, 3.4, 1.8);
    t1.rotation.z = 0.7;
    const t2 = part(k.tail, capsuleGeo(), mat(k.fur), -5, 12, 0, 1.8, 3, 1.8);
    t2.rotation.z = -0.2;
    return eyes3d(k.head, { iris: '#7cb342' }); // green cat eyes
  },
  dog(k) {
    snout3d(k.head, k.light, { x: 10, y: -2.6, sx: 6, sy: 4.4, sz: 5.4, noseR: 2 });
    for (const s of [-1, 1]) { // long floppy ears hanging down the sides (hinged at the top)
      const e = earHinge(k.head, 0.5, 7, s * 9.6, s, 0.22);
      part(e, sphereGeo(12), mat(k.dark), 0, -5, 0, 2.6, 8.5, 4.4);
    }
    const t = part(k.tail, capsuleGeo(), mat(k.fur), -2, 6, 0, 1.8, 3.4, 1.8);
    t.rotation.z = 0.8;
    return eyes3d(k.head, { y: 3.6 });
  },
  bear(k) {
    roundEars(k.head, k.fur, k.dark);
    snout3d(k.head, k.light, { sx: 6, sy: 4.6, sz: 6, noseR: 2.2 });
    part(k.tail, sphereGeo(10), mat(k.fur), 0, 2, 0, 3.2);
    return eyes3d(k.head, { y: 3.6 });
  },
  frog(k) {
    for (const s of [-1, 1]) part(k.head, sphereGeo(14), mat(k.fur), 4, 8, s * 5.2, 4.4);   // eye bumps on top
    const mouth = part(k.head, torusGeo(Math.PI, 0.12), mat(k.dark), 8.6, -1, 0, 7.5);
    mouth.rotation.set(0, Math.PI / 2, Math.PI);
    return eyes3d(k.head, { x: 6.6, y: 9, apart: 5.2, size: 2.3, white: true, iris: '#c9a227' });
  },
  panda(k) {
    part(k.torso, sphereGeo(), mat(k.dark), 4, 0.5, 0, 6.5, 12.4, 12.9); // the black band over its shoulders
    roundEars(k.head, k.dark, null);
    for (const s of [-1, 1]) { // the black eye patches, drooping outwards
      const p = part(k.head, sphereGeo(12), mat(k.dark), 8.4, 2.2, s * 4.4, 1.8, 3.4, 2.6);
      p.rotation.x = s * -0.5;
    }
    part(k.head, sphereGeo(12), mat(k.light), 9.6, -2.6, 0, 3.6, 3, 4.2); // muzzle
    part(k.head, sphereGeo(10), mat(k.dark), 12.6, -1.4, 0, 1.6, 1.2, 2);
    part(k.tail, sphereGeo(10), mat(k.light), 0, 2, 0, 3);
    return eyes3d(k.head, { x: 9.6, y: 2.4, apart: 4.4, size: 1.2, pupil: '#ffffff', iris: null });
  },
  fox(k) {
    pointyEars(k.head, k.fur, { w: 6, h: 12, y: 11, z: 5, tilt: 0.25, inner: k.light, tip: k.dark });
    for (const s of [-1, 1]) part(k.head, sphereGeo(12), mat(k.light), 7, -3.6, s * 3.4, 4, 3.4, 3.6); // white cheeks
    const snout = part(k.head, coneGeo(12), mat(k.light), 12.4, -2.4, 0, 3.8, 9, 3.8);
    snout.rotation.z = -Math.PI / 2;
    part(k.head, sphereGeo(10), mat('#111111'), 16.6, -2.3, 0, 1.6);
    const t = part(k.tail, sphereGeo(), mat(k.fur), -8, 5, 0, 11, 5.5, 5.5); // big bushy tail
    t.rotation.z = 0.35;
    part(k.tail, sphereGeo(12), mat(k.light), -17.5, 8.6, 0, 4.2);
    return eyes3d(k.head, { y: 3.4, iris: '#c8862a' }); // amber fox eyes
  },
  bunny(k) {
    for (const s of [-1, 1]) { // long ears, pink inside
      const e = earHinge(k.head, -1, 8, s * 3.4, s, 0.2);
      part(e, capsuleGeo(), mat(k.fur), 0, 10.5, 0, 2.6, 7.2, 1.6);
      part(e, capsuleGeo(), mat(k.light), 1.3, 10.5, 0, 1.3, 5.8, 0.9);
    }
    for (const s of [-1, 1]) part(k.head, sphereGeo(10), mat('#f4f0f8'), 9.6, -2.4, s * 1.8, 2.4, 2, 2.4); // muzzle puffs
    part(k.head, sphereGeo(10), mat(k.light), 11.4, -0.6, 0, 1.4, 1.1, 1.6);
    part(k.head, boxGeo(), mat('#ffffff'), 10.6, -4.6, 0, 0.7, 2.2, 2.2); // buck teeth
    part(k.tail, sphereGeo(12), mat('#ffffff'), 0, 3, 0, 4);
    return eyes3d(k.head, { y: 3.2 });
  },
  cow(k) {
    for (const [x, y, z, s] of [[-4, 6, 8, 5], [5, 4, -9, 4], [-8, -2, -8, 4.5], [2, 9, 2, 3.5]]) {
      part(k.torso, sphereGeo(12), mat(k.dark), x, y, z, s, s * 0.8, s * 0.8); // spots (poking out of the body)
    }
    for (const s of [-1, 1]) {
      const h = part(k.head, coneGeo(10), mat('#efe2b8'), 0, 10.5, s * 5.6, 1.8, 6, 1.8);  // horns
      h.rotation.x = s * 0.55;
      const e = earHinge(k.head, -0.5, 5, s * 8, s, 0.3);                                     // ears, sticking out sideways
      part(e, sphereGeo(12), mat(k.fur), 0, 0, s * 3.5, 2.8, 2, 5.5);
      part(e, sphereGeo(10), mat(k.light), 0.9, -0.1, s * 3.8, 1.6, 1.2, 3.6);
    }
    part(k.head, sphereGeo(12), mat(k.dark), 3, 5, 7.5, 3, 3, 2);
    snout3d(k.head, k.light, { x: 9.8, y: -3.4, sx: 5.4, sy: 4.6, sz: 7, nose: null });
    for (const s of [-1, 1]) part(k.head, sphereGeo(8), mat('#8a3a55'), 14.8, -2.2, s * 2.4, 0.8, 1.2, 1);
    const t = part(k.tail, capsuleGeo(), mat(k.fur), -2, -2, 0, 0.8, 4, 0.8);
    t.rotation.z = -0.35;
    part(k.tail, sphereGeo(10), mat(k.dark), -4.5, -8, 0, 1.6, 2.4, 1.6);
    return eyes3d(k.head, { white: true, size: 2.3, y: 3 });
  },
};

// ---------- guns (3D versions of art/gun-art.js), pointing along +x, muzzle near x = 24 ----------
function buildGun(i) {
  const g = new THREE.Group(), color = (GUNS[i] || GUNS[0]).color;
  const metal = mat('#8a8f99'), wood = mat('#7a5a30'), main = mat(color);
  const tube = (m, x, y, z, r, len, top = 1) => { const t = part(g, cylGeo(top), m, x, y, z, r, len, r); t.rotation.z = -Math.PI / 2; return t; };
  if (i === 1) {        // SMG: a long box, a magazine and a thin barrel
    part(g, boxGeo(), main, 7, 0, 0, 14, 5, 4);
    part(g, boxGeo(), metal, 8, -5, 0, 3, 6, 2.6).rotation.z = 0.2;
    tube(metal, 19, 1, 0, 1.3, 9);
    part(g, boxGeo(), main, -1, -2, 0, 4, 6, 3);
  } else if (i === 2) { // shotgun: two fat barrels over a wooden pump
    for (const z of [-1.7, 1.7]) tube(metal, 13, 1.5, z, 1.7, 20);
    part(g, boxGeo(), wood, 9, -1.6, 0, 9, 3, 4.6);
    tube(main, 1, 0, 0, 3.6, 8);
    part(g, boxGeo(), wood, -4, -2.5, 0, 6, 4, 3);
  } else if (i === 3) { // Fartzooka: a big tube on the shoulder with a flared end
    tube(main, 8, 3, 0, 4.6, 26);
    tube(main, 22, 3, 0, 6.5, 4, 0.7).rotation.z = Math.PI / 2;
    part(g, boxGeo(), wood, 6, -3, 0, 3, 7, 3);
    part(g, boxGeo(), metal, 6, 8.5, 0, 4, 2, 1.5);
  } else if (i === 4) { // sniper: a long thin barrel with a scope on top
    part(g, boxGeo(), main, 4, 0, 0, 14, 5, 4);
    tube(metal, 22, 1, 0, 1.2, 26);
    tube(mat('#2b2d31'), 6, 5.5, 0, 1.8, 11);
    part(g, boxGeo(), wood, -6, -1, 0, 9, 5, 3);
    tube(main, 35.5, 1, 0, 2, 3);
  } else if (i === 5) { // Bubble Blaster: a round bubble tank and a bubble wand
    part(g, boxGeo(), mat('#6d7fa8'), 4, 0, 0, 12, 6, 5);
    part(g, sphereGeo(14), mat(color, { opacity: 0.75 }), 4, 7, 0, 5.5);
    tube(metal, 14, 0.5, 0, 1.2, 8);
    part(g, torusGeo(Math.PI * 2, 0.22), main, 21, 0.5, 0, 4).rotation.y = Math.PI / 2;
  } else {              // pistol: a gas tank with a short nozzle
    tube(main, 5, 0, 0, 3.6, 9);
    tube(metal, 13.5, 0.5, 0, 1.5, 9);
    tube(metal, 18.6, 0.5, 0, 2.6, 2, 0.6);
    part(g, boxGeo(), main, 2.5, -4.5, 0, 3, 6, 2.6).rotation.z = -0.25;
  }
  return g;
}

// ---------- a whole animal ----------

// Animals are drawn a bit bigger than their real size (radius 16) so they're easy to see.
// (Only the picture: shots hit at the same distance as ever.)
const MODEL_SCALE = 1.35;

// Returns { root (put it on the map), ...the parts animateAnimal moves }.
function buildAnimal(index) {
  const a = ANIMALS[index] || ANIMALS[0];
  const root = new THREE.Group();          // stands on the ground at the player's spot
  root.scale.setScalar(MODEL_SCALE);
  const shadow = blobShadow(root, 17);
  const ring = part(root, ringGeo(0.82), mat('#ffffff', { opacity: 0.85 }), 0, 0.8, 0, 21, 21, 1); // the player's colour
  ring.rotation.x = -Math.PI / 2;
  const body = new THREE.Group();          // turned to face the way it walks; lifted in a leap
  body.rotation.order = 'YXZ';             // (turn first, then the waddle rolls it side to side)
  root.add(body);
  const torso = new THREE.Group();         // spins when the Pig rolls; squashes when the Bear naps
  torso.position.y = 16;
  body.add(torso);

  const frog = a.id === 'frog';
  // a small, round, squishy body
  part(torso, sphereGeo(24), mat(a.fur), 0, 0, 0, 14.5, frog ? 10 : 12, 12.5);
  const belly = part(torso, sphereGeo(20), mat(a.light), 3.5, -2.5, 0, 10.5, 8.5, 10);
  // a chest up to the head, and rounded haunches over the back legs: a real animal's shape, not a ball
  if (!frog) part(torso, sphereGeo(16), mat(a.fur), 8.5, 3.5, 0, 8, 8.5, 9);
  for (const s of [-1, 1]) part(torso, sphereGeo(14), mat(a.id === 'panda' ? a.dark : a.fur), -7.5, -2.5, s * 5.5, 6.5, 7, 5.5);
  const legs = [];
  for (const [lx, lz] of [[8, 6.8], [8, -6.8], [-8, 6.8], [-8, -6.8]]) { // short legs
    const leg = new THREE.Group();
    leg.position.set(lx, -7, lz);
    torso.add(leg);
    const color = a.id === 'panda' ? a.dark : a.fur;
    part(leg, capsuleGeo(), mat(color), 0, -3.2, 0, frog && lx < 0 ? 4.4 : 3.4, 2.2, 3.4);
    if (lx > 0) part(leg, sphereGeo(8), mat('#ffb3c6'), 2.4, -5.4, 0, 1.5, 1, 1.9); // pink toe beans on the front paws
    legs.push(leg);
  }
  const head = new THREE.Group();          // a big (but not too big) head, turning towards the aim
  head.position.set(11, frog ? 7.5 : 12, 0);
  head.scale.setScalar(1.12);
  head.rotation.z = 0.18; // tipped up a little, so its face looks up at the camera
  torso.add(head);
  part(head, sphereGeo(20), mat(a.fur), 0, 0, 0, 11, frog ? 9 : 10.5, 11);
  const tail = new THREE.Group();
  tail.position.set(-14.5, 2, 0);
  torso.add(tail);
  const eyesGroup = (ANIMAL_3D[a.id] || ANIMAL_3D.pig)({ head, torso, tail, fur: a.fur, dark: a.dark, light: a.light });
  // rosy cheeks and a little smile (under a snout, where there is one)
  for (const s of [-1, 1]) part(head, sphereGeo(10), mat('#ff8fab'), 8.3, -1.6, s * 6.8, 2, 1.3, 0.7).rotation.y = s * -0.7;
  if (!frog) { const smile = part(head, torusGeo(Math.PI, 0.16), mat('#3a2020'), 10.4, -3.6, 0, 1.9); smile.rotation.set(0, Math.PI / 2, Math.PI); }

  // the gun: on its own pivot so it points where you aim, whichever way the body faces
  const gunPivot = new THREE.Group();
  gunPivot.position.y = 15;
  body.add(gunPivot);

  // skill looks: Nine Lives halo, Hibernate bubble, Bamboo Bloat glow
  const halo = part(body, torusGeo(Math.PI * 2, 0.18), mat('#ffd54f', { emissive: '#7a5a00' }), 10, 42, 0, 8, 8, 8);
  halo.rotation.x = Math.PI / 2;
  const bubble = part(torso, sphereGeo(16), mat('#78a0ff', { opacity: 0.3 }), 0, 0, 0, 24);
  const glowRing = part(root, ringGeo(0.7), mat('#7bd36a', { opacity: 0.6 }), 0, 1, 0, 26, 26, 1);
  glowRing.rotation.x = -Math.PI / 2;
  // power-ups (config.js POWERUPS): a purple Shield Bubble, a red Double Damage ring, blue Speed Boots streaks
  const pwShield = part(body, sphereGeo(16), mat('#b388ff', { opacity: 0.25 }), 0, 20, 0, 27);
  const pwDamage = part(root, ringGeo(0.8), mat('#ff7043', { opacity: 0.8 }), 0, 1.4, 0, 24, 24, 1);
  pwDamage.rotation.x = -Math.PI / 2;
  const pwSpeed = part(root, torusGeo(Math.PI * 0.5, 0.12), mat('#4fc3f7', { emissive: '#0d4a66' }), 0, 8, 0, 25, 25, 25);
  pwSpeed.rotation.x = -Math.PI / 2;
  cartoonize(body, 0.9, new Set([halo])); // toon shading and outlines (kit.js)

  const model = { root, body, torso, head, tail, legs, belly, eyes: eyesGroup, gunPivot, gun: null, gunIndex: -1,
                  shadow, ring, halo, bubble, glowRing, pwShield, pwDamage, pwSpeed, animal: index, headY: head.position.y, earT: Math.random() * 3, earWho: 0, walk: 0, blinkT: 1 + Math.random() * 3, look: 'normal',
                  ringColor: null };
  setModelGun(model, 0);
  return model;
}

function setModelGun(m, i) {
  if (m.gunIndex === i) return;
  if (m.gun) m.gunPivot.remove(m.gun);
  m.gun = buildGun(i);
  cartoonize(m.gun, 0.6);
  m.gun.position.set(3, 0, 10); // held at its right side
  m.gunPivot.add(m.gun);
  m.gunIndex = i;
  m.look = null; // (the new gun needs the current look too)
}

// Switches every part between its own colours, see-through (a sneaking Fox) and flashing (hurt).
const lookMats = new Map();
function setModelLook(m, look) {
  if (m.look === look) return;
  m.look = look;
  m.body.traverse(o => {
    if (!o.isMesh || o === m.bubble) return;
    if (o.userData.outline) { o.visible = look !== 'ghost'; return; } // (a sneaking ghost has no outline)
    const base = o.userData.base || (o.userData.base = o.material);
    if (look === 'normal') { o.material = base; return; }
    const key = look + base.uuid;
    let v = lookMats.get(key);
    if (!v) {
      v = base.clone();
      if (look === 'ghost') { v.transparent = true; v.opacity = 0.35; v.depthWrite = false; }
      else v.emissive = new THREE.Color('#ff6060');
      lookMats.set(key, v);
    }
    o.material = v;
  });
}

// Poses model `m` for this frame. s: { x, y, facing, aim, gun, speed (how fast it moved),
//   lift, spin, bits (FX_BITS), ghost, hidden, blink (spawn protection), gas (0-1), hurt, color, pw (power-ups) }
function animateAnimal(m, s, dt) {
  const t = performance.now() / 1000;
  m.root.visible = !s.hidden && !(s.blink && (t * 8 | 0) % 2);
  if (!m.root.visible) return;
  m.root.position.set(s.x, 0, s.y);
  m.body.rotation.y = yaw(s.facing);
  m.body.position.y = s.lift;
  m.shadow.scale.setScalar(17 * Math.max(0.4, 1 - s.lift / 110));
  if (s.color !== m.ringColor) { m.ringColor = s.color; m.ring.material = mat(s.color || '#ffffff', { opacity: 0.85 }); }
  m.ring.visible = !!s.color && !s.ghost;

  // the head turns towards the aim (as far as a neck can), and the gun points right at it
  const turn = Math.atan2(Math.sin(s.aim - s.facing), Math.cos(s.aim - s.facing));
  m.head.rotation.y = -clamp(turn, -1.1, 1.1);
  m.gunPivot.rotation.y = -turn;
  setModelGun(m, s.gun);

  // walking: legs swing and the body bobs, faster the faster it goes
  const move = Math.min(1, s.speed / PLAYER.speed);
  m.walk += s.speed * dt * 0.09;
  m.legs.forEach((leg, i) => { leg.rotation.z = Math.sin(m.walk + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.7 * move; });
  const napping = !!(s.bits & FX_BITS.hib);
  m.torso.position.y = (napping ? 11 : 16) + Math.abs(Math.sin(m.walk)) * 1.6 * move;
  // breathing in and out when standing still; a little side-to-side waddle when walking
  const breathe = 1 + Math.sin(t * 3 + m.root.id) * 0.035 * (1 - move);
  m.torso.scale.set(1 / Math.sqrt(breathe), (napping ? 0.75 : 1) * breathe, 1 / Math.sqrt(breathe));
  m.body.rotation.x = Math.sin(m.walk) * 0.14 * move;
  m.head.position.y = m.headY + Math.sin(t * 3 + m.root.id) * 0.35;
  m.torso.rotation.z = -s.spin; // the Pig rolling forwards
  m.legs.forEach(leg => { leg.visible = !napping; });
  // the tail: a lazy sway standing still, a happy wag on the move
  m.tail.rotation.y = Math.sin(t * (move > 0.1 ? 14 : 3)) * (move > 0.1 ? 0.5 : 0.25);
  m.tail.rotation.z = Math.sin(t * 2.3 + m.root.id) * 0.12;
  // the ears: one twitches now and then, and they flop a little as it walks
  const ears = m.head.userData.ears || [];
  if ((m.earT -= dt) < -0.3) { m.earT = 1.5 + Math.random() * 3.5; m.earWho = Math.random() * ears.length | 0; }
  ears.forEach((e, i) => {
    const b = e.userData.base || (e.userData.base = { x: e.rotation.x, z: e.rotation.z });
    const twitch = m.earT < 0 && i === m.earWho ? Math.sin(-m.earT * 45) * 0.3 : 0;
    e.rotation.x = b.x + e.userData.side * (twitch + Math.sin(m.walk * 2 + i) * 0.14 * move);
    e.rotation.z = b.z + Math.sin(t * 2 + i * 1.7) * 0.05;
  });

  // a full tank of gas makes a round tummy
  const tummy = 0.82 + 0.36 * s.gas;
  m.belly.scale.set(11 * tummy, 9 * tummy, 10.5 * tummy);

  // blinking now and then
  m.blinkT -= dt;
  if (m.blinkT < -0.12) m.blinkT = 2 + Math.random() * 3;
  m.eyes.scale.y = m.blinkT < 0 || napping ? 0.15 : 1;

  // skill looks
  m.halo.visible = !!(s.bits & FX_BITS.nine);
  m.halo.rotation.z = t * 2;
  m.bubble.visible = napping;
  m.glowRing.visible = !!(s.bits & FX_BITS.free);
  m.glowRing.material.opacity = 0.4 + 0.3 * Math.sin(t * 8);
  const pw = s.pw | 0; // power-ups: 1 speed, 2 damage, 4 shield
  m.pwShield.visible = !!(pw & 4);
  m.pwShield.scale.setScalar(27 + Math.sin(t * 5));
  m.pwDamage.visible = !!(pw & 2);
  m.pwDamage.material.opacity = 0.5 + 0.35 * Math.sin(t * 10);
  m.pwSpeed.visible = !!(pw & 1);
  m.pwSpeed.rotation.z = t * 8;
  setModelLook(m, s.ghost ? 'ghost' : s.hurt ? 'hurt' : 'normal');
}

// ---------- Classic's enemies: angry balls of gas, hopping towards you ----------

// e: an enemy (classic/enemies.js): its size r and colour.
function buildFoe(e) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const s = e.r * MODEL_SCALE;
  blobShadow(root, s * 1.05);
  const blob = part(body, sphereGeo(16), mat(e.color), 0, s, 0, s, s * 0.9, s);
  const dark = mat('#2a1a1a');
  for (const z of [-1, 1]) {
    part(body, sphereGeo(10), mat('#ffffff'), s * 0.72, s * 1.15, z * s * 0.34, s * 0.24);
    part(body, sphereGeo(8), mat('#111111'), s * 0.9, s * 1.13, z * s * 0.32, s * 0.12);
    const brow = part(body, boxGeo(), dark, s * 0.78, s * 1.42, z * s * 0.32, s * 0.1, s * 0.08, s * 0.42);
    brow.rotation.x = z * 0.45; // slanted down in the middle: angry
    part(body, sphereGeo(8), mat(e.color), 0, s * 0.15, z * s * 0.45, s * 0.3, s * 0.2, s * 0.3); // feet
  }
  part(body, boxGeo(), dark, s * 0.86, s * 0.72, 0, s * 0.1, s * 0.1, s * 0.55); // a cross little mouth
  const gas = part(body, sphereGeo(12), mat('#96c83c', { opacity: 0.45 }), 0, s, 0, s * 1.12);
  // the Bean King (classic/boss.js): a gold crown, a red ring where his slam will land, dizzy stars
  let warn = null, stars = null;
  if (e.kind === 'boss') {
    const crown = new THREE.Group();
    crown.position.y = s * 1.85;
    body.add(crown);
    const gold = mat('#ffd54f', { emissive: '#5a4000' });
    part(crown, cylGeo(1, 16), gold, 0, 0, 0, s * 0.42, s * 0.2, s * 0.42);
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5; part(crown, coneGeo(6), gold, Math.cos(a) * s * 0.34, s * 0.22, Math.sin(a) * s * 0.34, s * 0.1, s * 0.26, s * 0.1); }
    warn = part(root, ringGeo(0.9), mat('#ff3b3b', { opacity: 0.7 }), 0, 1.5, 0, 1, 1, 1);
    warn.rotation.x = -Math.PI / 2;
    stars = new THREE.Group();
    stars.position.y = s * 2.3;
    for (let i = 0; i < 3; i++) part(stars, sphereGeo(6), mat('#ffe082', { emissive: '#7a6000' }), Math.cos(i * TAU / 3) * s * 0.6, 0, Math.sin(i * TAU / 3) * s * 0.6, s * 0.1);
    body.add(stars);
  }
  cartoonize(body, e.kind === 'boss' ? 1.4 : 0.9, new Set(warn ? [warn] : []));
  return { root, body, blob, gas, warn, stars, color: e.color, seed: Math.random() * 10 };
}

// Hops along after `target` ({x, y}), flashing white when hit and green when gassed.
function animateFoe(m, e, target) {
  const t = performance.now() / 1000;
  m.root.position.set(e.x, 0, e.y);
  const hop = Math.abs(Math.sin(t * 9 + m.seed));
  m.body.position.y = hop * e.r * 0.45;
  m.body.scale.set(1 + (1 - hop) * 0.12, 1 - (1 - hop) * 0.15, 1 + (1 - hop) * 0.12); // squashes as it lands
  m.body.rotation.y = yaw(Math.atan2(target.y - e.y, target.x - e.x));
  m.blob.material = toonMat(e.flash > 0 ? mat('#ffffff') : mat(m.color)); // (toon shaded: kit.js)
  m.gas.visible = e.gassed > 0;
  if (e.boss) { // the Bean King: his slam warning and dizzy stars
    const b = e.boss, k = b.warnT > 0 ? 1 - b.warnT / BOSS.slam.warn : 0;
    m.warn.visible = b.warnT > 0;
    m.warn.scale.set(BOSS.slam.radius * Math.max(0.1, k), BOSS.slam.radius * Math.max(0.1, k), 1);
    m.stars.visible = b.dizzy > 0;
    m.stars.rotation.y = t * 4;
    if (b.warnT > 0 || b.dizzy > 0) m.body.position.y = 0; // (standing still, not hopping)
  }
}

// A health pack (Classic): a fat red heart.
function buildHeart() {
  const g = new THREE.Group(), red = mat('#e8304f');
  for (const z of [-1, 1]) part(g, sphereGeo(12), red, 0, 3, z * 3.6, 5);
  const tip = part(g, coneGeo(12), red, 0, -4.5, 0, 7.2, 10, 4.2);
  tip.rotation.z = Math.PI;
  return g;
}
