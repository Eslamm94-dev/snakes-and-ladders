/* Network settings. This is the only file you may ever need to edit. */
window.SL = window.SL || {};

SL.CONFIG = {
  /*
   * Signaling server (helps browsers find each other).
   * null = the free public PeerJS cloud server.
   * To use your own PeerServer:
   * PEER_SERVER: { host: 'my-peer.example.com', port: 443, path: '/', secure: true },
   */
  PEER_SERVER: null,

  /* STUN servers help two browsers discover a direct route. */
  STUN: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ],

  /*
   * TURN servers RELAY the data when a direct route is impossible
   * (some mobile carriers, school or office Wi-Fi).
   * Leave empty to use only PeerJS's shared free relay (no guarantee).
   * Example (put in the values your TURN provider gives you):
   * TURN: [{ urls: ['turn:relay.example.com:3478', 'turns:relay.example.com:443?transport=tcp'],
   *          username: 'USER', credential: 'PASSWORD' }],
   */
  TURN: [],

  /* The relay PeerJS ships with by default, kept as a fallback. Set to false to disable. */
  USE_PEERJS_PUBLIC_TURN: true,

  /* Set to true to force all traffic through TURN (only useful to test your TURN setup). */
  FORCE_RELAY: false
};
