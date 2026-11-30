# Bundled libraries

- `peerjs.min.js`: [PeerJS](https://github.com/peers/peerjs) 1.5.4, MIT licence.
  Copied unchanged from the official npm release. Its fingerprint
  (`sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR`)
  is checked by the browser when it loads (see `js/mp/net.js`). To upgrade, download the
  new version, compute its new sha384 fingerprint and update both places.
