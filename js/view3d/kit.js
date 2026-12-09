// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// 3D toolkit: loading Three.js, and the shapes and materials every 3D model is built from.
//
// The 3D files (js/view3d/) only draw. The game itself stays flat (2D x, y): the rules in
// host.js decide everything, and each frame the 3D view copies where things are.
//   kit.js       this file: loading the library, materials, simple shapes
//   animal-3d.js the animals and their guns, built from spheres and capsules (no model files)
//   arena-3d.js  the ground, fence, scenery, sky and the Fart Storm's wall
//   view.js      the camera, and copying the game into the 3D scene every frame
//
// Three.js (free, MIT licence) is bundled in js/vendor/three/ and only downloaded when
// 3D Brawl starts, so the other modes stay quick to load.

let THREE = null; // the library, once loaded

let threeLoading = null;
function loadThree() {
  if (!threeLoading) {
    // (an address relative to the page, so it works wherever the game is hosted)
    const src = new URL('js/vendor/three/three.module.min.js', document.baseURI).href;
    threeLoading = import(src).then(lib => { THREE = lib; return lib; })
      .catch(e => { threeLoading = null; throw e; }); // (so it can be tried again)
  }
  return threeLoading;
}

// A repeatable random number generator: the same seed gives the same scenery every time.
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------- materials ----------
// Animals are smooth (soft and cute); scenery is flat-shaded (low-poly, toy-like).
// Matching colours share one material, which keeps phones fast.
const matCache = new Map();
function mat(color, { flat = false, opacity = 1, emissive = null, side = null } = {}) {
  const key = `${color}|${flat}|${opacity}|${emissive}|${side}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: flat });
    if (opacity < 1) { m.transparent = true; m.opacity = opacity; m.depthWrite = false; }
    if (emissive) m.emissive = new THREE.Color(emissive);
    if (side) m.side = side;
    matCache.set(key, m);
  }
  return m;
}

// ---------- shapes (geometries are shared too) ----------
const geoCache = new Map();
function geo(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
const sphereGeo = (detail = 16) => geo('sphere' + detail, () => new THREE.SphereGeometry(1, detail, Math.round(detail * 0.75)));
const boxGeo = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const cylGeo = (top = 1, sides = 12) => geo(`cyl${top}|${sides}`, () => new THREE.CylinderGeometry(top, 1, 1, sides));
const coneGeo = (sides = 10) => geo('cone' + sides, () => new THREE.ConeGeometry(1, 1, sides));
const capsuleGeo = () => geo('capsule', () => new THREE.CapsuleGeometry(1, 1.4, 4, 10));
const torusGeo = (arc = Math.PI * 2, tube = 0.25) => geo(`torus${arc}|${tube}`, () => new THREE.TorusGeometry(1, tube, 8, 20, arc));
const discGeo = () => geo('disc', () => new THREE.CircleGeometry(1, 24));
const ringGeo = (inner = 0.8) => geo('ring' + inner, () => new THREE.RingGeometry(inner, 1, 32));

// A mesh of `geometry` in `material`, at (x, y, z), stretched by (sx, sy, sz), added to `parent`.
function part(parent, geometry, material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  if (parent) parent.add(m);
  return m;
}

// A picture drawn with the 2D canvas, used as a texture (emoji food, the grass).
function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The look of a flat picture that always faces the camera, showing `text` (an emoji).
const spriteCache = new Map();
function emojiMat(text) {
  let m = spriteCache.get(text);
  if (!m) {
    const tex = canvasTexture(128, 128, (c, w, h) => {
      c.font = '96px system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(text, w / 2, h / 2 + 6);
    });
    m = new THREE.SpriteMaterial({ map: tex, depthWrite: false });
    spriteCache.set(text, m);
  }
  return m;
}

// A soft dark disc on the ground under something, so you can tell how high it is.
function blobShadow(parent, r) {
  const s = part(parent, discGeo(), mat('#000000', { opacity: 0.28 }), 0, 0.6, 0, r, r, 1);
  s.rotation.x = -Math.PI / 2;
  s.renderOrder = 1;
  return s;
}

// Game angle (2D, y down the screen) to a 3D turn about the up axis. Models are built facing +x.
const yaw = ang => -ang;

// ---------- the cartoon look (characters: the animals, their guns, Classic's gas monsters) ----------
// Toon shading (light in a few flat bands, like a cartoon) and a dark outline round each part.

let toonRamp = null;
const toonCache = new Map();
function toonMat(m) {
  let t = toonCache.get(m);
  if (!t) {
    if (!toonRamp) { // three bands: shadow, mid, lit
      toonRamp = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
      toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter;
      toonRamp.needsUpdate = true;
    }
    t = new THREE.MeshToonMaterial({ color: m.color, gradientMap: toonRamp });
    if (m.emissive) t.emissive = m.emissive.clone();
    toonCache.set(m, t);
  }
  return t;
}
const outlineMat = () => mat('#241c1c', { side: THREE.BackSide });

// Gives every solid part of `group` toon shading, and the bigger ones an outline about `width`
// arena units thick (a slightly larger copy, drawn inside out, so only its edge shows).
// skip: parts to leave alone (see-through bubbles, rings on the ground).
function cartoonize(group, width = 0.9, skip = new Set()) {
  const parts = [];
  group.traverse(o => { if (o.isMesh && !skip.has(o) && !o.userData.outline) parts.push(o); });
  for (const o of parts) {
    if (o.material.transparent || !(o.material instanceof THREE.MeshLambertMaterial)) continue;
    o.material = toonMat(o.material);
    const s = o.scale, smallest = Math.min(s.x, s.y, s.z);
    if (Math.max(s.x, s.y, s.z) < 2.2 || smallest < 0.5) continue; // (tiny bits like pupils: no outline)
    const line = new THREE.Mesh(o.geometry, outlineMat());
    line.scale.set(1 + width / s.x, 1 + width / s.y, 1 + width / s.z);
    line.userData.outline = true;
    o.add(line);
  }
}
