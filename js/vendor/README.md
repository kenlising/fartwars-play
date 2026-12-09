# Bundled libraries

- `peerjs.min.js`: [PeerJS](https://github.com/peers/peerjs) 1.5.4, MIT licence.
  Copied unchanged from the official npm release. Its fingerprint
  (`sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR`)
  is checked by the browser when it loads (see `js/mp/net.js`). To upgrade, download the
  new version, compute its new sha384 fingerprint and update both places.
- `three/`: [Three.js](https://threejs.org) r185 (npm `three@0.185.0`), MIT licence (`three/LICENSE`).
  `three.module.min.js` and `three.core.min.js`, copied unchanged from the official npm release
  (0.185 is the newest release that still ships minified files). Only loaded when 3D Brawl starts
  (see `js/view3d/kit.js`). Browsers can't check fingerprints on the way it is loaded (a module
  `import()`), so the tests check them instead (`tests/smoke.js`):
  - `three.core.min.js`: `sha384-hVJglfJ3ExjEf/gZlu5Oiq3Zi9zgxOs4Kut5eM2Ts9j5xj0UcGQ6Np1eU3Qpw/5c`
  - `three.module.min.js`: `sha384-QHQk1LzjJlJYNdthXjKCmffpDRZL3EqJ7LfqBzyKyvGgjAYM2ZVuYtFGg42NcAJ/`
