/*
 * Real peer-to-peer multiplayer over PeerJS / WebRTC data channels.
 * HostSession owns the game. GuestSession only sends requests and shows what the host says.
 * Both expose the same methods and events so the interface does not care which one it has.
 */
(function () {
  const SL = window.SL;
  const R = SL.rules;
  const PREFIX = 'snlparty-v1-';
  const PROTOCOL = 2;
  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const CODE_LENGTH = 5;

  const PING_MS = 2000;
  const SILENCE_MS = 14000;
  const LOBBY_HOLD_MS = 30000;
  const GAME_HOLD_MS = 90000;
  const SKIP_OFFLINE_MS = 12000;
  const PICK_MS = 15000;
  const RETRY_DELAYS = [500, 1500, 3000, 4000, 5000, 6000, 6000];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const isInt = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

  function randomInt(n) {
    const limit = Math.floor(0x100000000 / n) * n;
    const buf = new Uint32Array(1);
    do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }
  const randomCode = () => Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  const normalizeCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);

  function peerOptions() {
    const c = SL.CONFIG;
    const iceServers = [...c.STUN, ...c.TURN];
    if (c.USE_PEERJS_PUBLIC_TURN) {
      iceServers.push({ urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' });
    }
    return Object.assign({ debug: 0, config: { iceServers, sdpSemantics: 'unified-plan', iceTransportPolicy: c.FORCE_RELAY ? 'relay' : 'all' } }, c.PEER_SERVER || {});
  }

  function safeSend(conn, msg) {
    try { if (conn && conn.open) conn.send(msg); } catch (e) { /* the heartbeat will notice */ }
  }

  class Emitter {
    constructor() { this.handlers = {}; }
    on(name, fn) { (this.handlers[name] = this.handlers[name] || []).push(fn); }
    emit(name, ...args) { (this.handlers[name] || []).forEach((fn) => fn(...args)); }
    off() { this.handlers = {}; }
  }

  /* ------------------------------------------------------------------ HOST */
  class HostSession extends Emitter {
    constructor({ name, char }) {
      super();
      this.isHost = true;
      this.state = R.createState();
      this.me = R.addPlayer(this.state, { name, char, host: true });
      this.myId = this.me.id;
      this.links = new Map();      // playerId -> { conn, lastSeen }
      this.tokens = new Map();     // secret reconnect token -> playerId
      this.limits = new Map();     // playerId -> rate limit data
      this.offlineSince = new Map();
      this.chatLog = [];
      this.seq = 0;
      this.lockUntil = 0;
      this.turnSince = Date.now();
      this.moves = 0;
      this.pending = 0;
      this.ended = false;
    }

    open(attempt = 0) {
      return new Promise((resolve, reject) => {
        const code = randomCode();
        const peer = new window.Peer(PREFIX + code, peerOptions());
        let opened = false;
        const timer = setTimeout(() => { if (!opened) { peer.destroy(); reject(new Error('signal')); } }, 15000);

        peer.on('open', () => {
          this.emit('status', 'online');
          this.retry = 0;
          if (opened) return;
          opened = true;
          clearTimeout(timer);
          this.peer = peer;
          this.code = code;
          this.lastTick = Date.now();
          this.interval = setInterval(() => this.tick(), PING_MS);
          peer.on('connection', (conn) => this.accept(conn));
          resolve(code);
        });
        peer.on('error', (err) => {
          if (opened) return;
          clearTimeout(timer);
          peer.destroy();
          if (err.type === 'unavailable-id' && attempt < 3) resolve(this.open(attempt + 1));
          else reject(new Error(err.type === 'browser-incompatible' ? 'unsupported' : 'signal'));
        });
        /* Lost the signaling server: players already connected keep playing, newcomers cannot join. */
        peer.on('disconnected', () => {
          if (this.ended || !opened) return;
          this.emit('status', 'signal-lost');
          this.retry = Math.min((this.retry || 0) + 1, 6);
          clearTimeout(this.retryTimer);
          this.retryTimer = setTimeout(() => this.wake(), 1500 * this.retry);
        });
      });
    }

    wake() {
      if (!this.ended && this.peer && this.peer.disconnected && !this.peer.destroyed) {
        try { this.peer.reconnect(); } catch (e) { /* next disconnected event retries */ }
      }
    }

    accept(conn) {
      if (this.pending >= 8) { conn.on('open', () => conn.close()); return; }
      this.pending++;
      let playerId = null;
      let counted = true;
      const uncount = () => { if (counted) { counted = false; this.pending--; } };
      const hello = setTimeout(() => { uncount(); conn.close(); }, 12000);
      let windowStart = 0, inWindow = 0;

      conn.on('data', (msg) => {
        if (this.ended || !msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
        const now = Date.now();
        if (now - windowStart > 2000) { windowStart = now; inWindow = 0; }
        if (++inWindow > 30) return;
        if (!playerId) {
          if (msg.t !== 'hello') return;
          clearTimeout(hello);
          uncount();
          playerId = this.join(conn, msg);
          return;
        }
        const link = this.links.get(playerId);
        if (!link || link.conn !== conn) return;
        link.lastSeen = now;
        this.act(playerId, msg);
      });
      const gone = () => {
        clearTimeout(hello);
        uncount();
        const link = playerId && this.links.get(playerId);
        if (link && link.conn === conn) this.drop(playerId);
      };
      conn.on('close', gone);
      conn.on('error', gone);
    }

    join(conn, msg) {
      const reject = (reason) => {
        safeSend(conn, { t: 'reject', reason });
        setTimeout(() => conn.close(), 800);
        return null;
      };
      if (msg.v !== PROTOCOL) return reject('version');
      if (typeof msg.token !== 'string' || msg.token.length < 8 || msg.token.length > 64) return reject('bad');

      let id = this.tokens.get(msg.token);
      let player = id && R.getPlayer(this.state, id);
      const returning = !!player;
      if (!player) {
        if (this.state.phase !== 'lobby') return reject('started');
        player = R.addPlayer(this.state, { name: msg.name, char: msg.char });
        if (!player) return reject('full');
        id = player.id;
        this.tokens.set(msg.token, id);
      } else {
        const old = this.links.get(id);
        if (old && old.conn !== conn) { this.links.delete(id); old.conn.close(); }
      }
      player.online = true;
      this.offlineSince.delete(id);
      this.links.set(id, { conn, lastSeen: Date.now() });
      safeSend(conn, { t: 'welcome', you: id, seq: this.seq, state: copy(this.state), chat: this.chatLog });
      this.publish();
      this.notice(returning ? 'back' : 'join', player, id);
      return id;
    }

    broadcast(msg, except) {
      msg.seq = ++this.seq;
      for (const [id, link] of this.links) if (id !== except) safeSend(link.conn, msg);
    }

    publish() {
      this.broadcast({ t: 'state', state: copy(this.state) });
      this.emit('state', copy(this.state));
    }

    notice(kind, player, except) {
      const n = { kind, name: player.name, id: player.id };
      this.broadcast({ t: 'notice', notice: n }, except);
      if (player.id !== this.myId || kind === 'again') this.emit('notice', n);
    }

    drop(id) {
      const link = this.links.get(id);
      if (!link) return;
      this.links.delete(id);
      try { link.conn.close(); } catch (e) { /* already closed */ }
      const p = R.getPlayer(this.state, id);
      if (!p) return;
      p.online = false;
      p.ready = false;
      this.offlineSince.set(id, Date.now());
      this.publish();
      this.notice('dropped', p);
    }

    remove(id) {
      const p = R.getPlayer(this.state, id);
      if (!p) return;
      const link = this.links.get(id);
      this.links.delete(id);
      if (link) setTimeout(() => link.conn.close(), 300);
      for (const [token, pid] of this.tokens) if (pid === id) this.tokens.delete(token);
      this.offlineSince.delete(id);
      this.limits.delete(id);
      const wasPlaying = this.state.phase === 'playing';
      const wasTurn = this.state.turn === id;
      R.removePlayer(this.state, id);
      if (wasTurn) this.turnSince = Date.now();
      this.publish();
      this.notice('left', p);
      if (wasPlaying && this.state.phase === 'lobby') {
        this.broadcast({ t: 'notice', notice: { kind: 'alone' } });
        this.emit('notice', { kind: 'alone' });
      }
    }

    tick() {
      const now = Date.now();
      /* If this tab was frozen, do not blame the guests for the silence. */
      if (now - this.lastTick > 7000) for (const link of this.links.values()) link.lastSeen = now;
      this.lastTick = now;
      for (const [id, link] of this.links) {
        if (now - link.lastSeen > SILENCE_MS) this.drop(id);
        else safeSend(link.conn, { t: 'ping' });
      }
      const hold = this.state.phase === 'lobby' ? LOBBY_HOLD_MS : GAME_HOLD_MS;
      for (const [id, since] of this.offlineSince) if (now - since > hold) this.remove(id);

      if (this.state.phase === 'playing' && this.state.pick && now > this.lockUntil) {
        /* Nobody chose in time (or the chooser dropped): pick a victim at random. */
        const by = R.getPlayer(this.state, this.state.pick.by);
        if (now - this.turnSince > (by && by.online ? PICK_MS : 4000)) {
          const others = this.state.players.filter((o) => o.id !== by.id);
          const ev = R.pick(this.state, by.id, others[randomInt(others.length)].id);
          if (ev) this.playOut(ev, now);
        }
        return;
      }

      if (this.state.phase === 'playing' && now > this.lockUntil) {
        const p = R.getPlayer(this.state, this.state.turn);
        if (p && !p.online && now - Math.max(this.offlineSince.get(p.id) || now, this.turnSince) > SKIP_OFFLINE_MS) {
          R.skipTurn(this.state);
          this.turnSince = now;
          this.publish();
          this.notice('skipped', p);
        }
      }
    }

    limit(id) {
      let l = this.limits.get(id);
      if (!l) this.limits.set(id, (l = { chat: 4, chatAt: Date.now(), react: 0 }));
      return l;
    }

    /* Every request, from the host's own buttons or from a guest, goes through here. */
    act(id, msg) {
      const s = this.state;
      const p = R.getPlayer(s, id);
      if (!p) return;
      const now = Date.now();
      switch (msg.t) {
        case 'ready':
          if (R.setReady(s, id, msg.ready === true)) this.publish();
          break;
        case 'char':
          R.setChar(s, id, msg.char);
          this.publish();
          break;
        case 'roll': {
          const rng = () => randomInt(0x40000000) / 0x40000000;
          const die = R.dieFor(s, id, rng);
          const ev = msg.turn === s.turnNo && now >= this.lockUntil && R.move(s, id, die, { rng, settings: SL.CONFIG.CHAOS });
          if (!ev) return this.nack(id);
          this.moves++;
          this.playOut(ev, now);
          break;
        }
        case 'pick': {
          const ev = msg.turn === s.turnNo && R.pick(s, id, msg.target);
          if (!ev) return this.nack(id);
          this.playOut(ev, Math.max(now, this.lockUntil));
          break;
        }
        case 'chat': {
          const text = SL.cleanText(msg.text, SL.CHAT_MAX);
          const l = this.limit(id);
          l.chat = Math.min(4, l.chat + (now - l.chatAt) / 900);
          l.chatAt = now;
          if (!text || l.chat < 1) return;
          l.chat -= 1;
          const chat = { from: id, name: p.name, char: p.char, text, time: now, turn: s.phase === 'playing' ? this.moves + 1 : 0 };
          this.chatLog.push(chat);
          if (this.chatLog.length > 40) this.chatLog.shift();
          this.broadcast({ t: 'chat', chat });
          this.emit('chat', chat);
          break;
        }
        case 'react': {
          const list = msg.kind === 'shout' ? SL.SHOUTS : msg.kind === 'emoji' ? SL.EMOJIS : null;
          const l = this.limit(id);
          if (!list || !isInt(msg.i, 0, list.length - 1) || now - l.react < 1200) return;
          l.react = now;
          const react = { kind: msg.kind, i: msg.i, from: id, name: p.name, char: p.char };
          this.broadcast({ t: 'react', react });
          this.emit('react', react);
          break;
        }
        case 'again': {
          const l = this.limit(id);
          if (s.phase !== 'over' || now - (l.again || 0) < 5000) return;
          l.again = now;
          this.notice('again', p);
          break;
        }
        case 'leave':
          if (id !== this.myId) this.remove(id);
          break;
        default:
          break;
      }
    }

    nack(id) {
      if (id === this.myId) return this.emit('nack');
      const link = this.links.get(id);
      if (link) safeSend(link.conn, { t: 'nack' });
    }

    /* Sends a finished move to every screen and holds new rolls while it is being animated. */
    playOut(ev, startAt) {
      this.lockUntil = startAt + R.moveDuration(ev) - 250;
      this.turnSince = this.lockUntil;
      this.broadcast({ t: 'move', ev, state: copy(this.state) });
      this.emit('move', copy(ev), copy(this.state));
    }

    /* Only the host's own lobby switch calls this; there is no message for it. */
    setChaos(on) { if (R.setChaos(this.state, on)) this.publish(); }

    ready(ready) { this.act(this.myId, { t: 'ready', ready }); }
    setChar(char) { this.act(this.myId, { t: 'char', char }); }
    roll() { this.act(this.myId, { t: 'roll', turn: this.state.turnNo }); }
    pick(target) { this.act(this.myId, { t: 'pick', target, turn: this.state.turnNo }); }
    chat(text) { this.act(this.myId, { t: 'chat', text }); }
    react(kind, i) { this.act(this.myId, { t: 'react', kind, i }); }

    start() {
      if (Date.now() < this.lockUntil) return;
      /* Seats of players who are offline are released when a new game starts. */
      const offline = this.state.players.filter((p) => !p.online).map((p) => p.id);
      if (!R.startGame(this.state)) return;
      for (const id of offline) {
        this.offlineSince.delete(id);
        for (const [token, pid] of this.tokens) if (pid === id) this.tokens.delete(token);
      }
      this.turnSince = Date.now();
      this.moves = 0;
      this.publish();
    }

    toLobby() {
      if (this.state.phase !== 'over') return;
      R.toLobby(this.state);
      this.publish();
    }

    leave() {
      if (this.ended) return;
      this.broadcast({ t: 'closed' });
      this.ended = true;
      clearInterval(this.interval);
      clearTimeout(this.retryTimer);
      const peer = this.peer;
      setTimeout(() => peer && peer.destroy(), 400);
      this.off();
    }
  }

  /* ----------------------------------------------------------------- GUEST */

  /* The host is trusted to run the game, but its data is still checked before it is drawn. */
  function cleanState(s) {
    if (!s || !['lobby', 'playing', 'over'].includes(s.phase) || !Array.isArray(s.players) || s.players.length > SL.MAX_PLAYERS) return null;
    const players = [];
    for (const p of s.players) {
      if (!p || !/^p\d{1,6}$/.test(p.id) || !SL.CHAR_IDS.includes(p.char) || !isInt(p.pos, 0, 100)) return null;
      players.push({ id: p.id, name: SL.cleanText(p.name, SL.NAME_MAX) || 'Player', char: p.char, pos: p.pos, ready: !!p.ready, online: !!p.online, host: !!p.host,
        shield: !!p.shield, golden: !!p.golden, skip: p.skip ? 1 : 0, jail: isInt(p.jail, 0, 3) ? p.jail : 0 });
    }
    const ref = (id) => (players.some((p) => p.id === id) ? id : null);
    const pick = s.pick && ref(s.pick.by) ? { by: s.pick.by } : null;
    return { phase: s.phase, players, turn: ref(s.turn), turnNo: s.turnNo | 0, winner: ref(s.winner), round: s.round | 0,
      chaos: !!s.chaos, pick, again: !!s.again, reverseLeft: isInt(s.reverseLeft, 0, SL.MAX_PLAYERS) ? s.reverseLeft : 0 };
  }

  const isId = (id) => typeof id === 'string' && /^p\d{1,6}$/.test(id);
  const HOWS = ['ladder', 'snake', 'hop', 'portal', 'warp', 'surprise-snake', 'surprise-ladder'];
  const KINDS = ['ladder', 'snake', 'tile', 'event', 'picked', 'shield', 'portal'];
  const CODES = ['ladder', 'snake', 'portal', 'swap', 'freeze', ...Object.values(SL.TILES), ...SL.EVENTS];

  function validStep(s) {
    return !!s && KINDS.includes(s.kind) && CODES.includes(s.code) && isId(s.id) && (s.target === undefined || isId(s.target)) &&
      Array.isArray(s.moves) && s.moves.length <= SL.MAX_PLAYERS &&
      s.moves.every((m) => m && isId(m.id) && isInt(m.from, 0, 100) && isInt(m.to, 0, 100) && HOWS.includes(m.how) &&
        (m.how !== 'ladder' || SL.LADDERS[m.from] === m.to) && (m.how !== 'snake' || (!!SL.SNAKES[m.from] && SL.SNAKES[m.from].to === m.to)));
  }

  function validMove(e) {
    if (!e || !isId(e.playerId) || !Array.isArray(e.steps) || e.steps.length > 24 || !e.steps.every(validStep) ||
      !Array.isArray(e.skipped) || !e.skipped.every(isId)) return false;
    if (e.type === 'pick') return true;
    return e.type === 'move' && isInt(e.die, 1, 6) && isInt(e.from, 0, 100) && isInt(e.to, 0, 100) && isInt(e.landed, 0, 100) &&
      Array.isArray(e.path) && e.path.length <= 6 && e.path.every((n) => isInt(n, 1, 100)) && Array.isArray(e.overtaken);
  }

  function cleanChat(c) {
    if (!c || !SL.CHAR_IDS.includes(c.char)) return null;
    const text = SL.cleanText(c.text, SL.CHAT_MAX);
    return text ? { from: String(c.from), name: SL.cleanText(c.name, SL.NAME_MAX), char: c.char, text, time: Number(c.time) || Date.now(), turn: c.turn | 0 } : null;
  }

  class GuestSession extends Emitter {
    constructor({ code, name, char, token }) {
      super();
      this.isHost = false;
      this.code = normalizeCode(code);
      this.profile = { name, char, token };
      this.state = null;
      this.myId = null;
      this.generation = 0;
      this.lastSeq = 0;
      this.ended = false;
      this.reconnecting = false;
    }

    join() {
      return this.connect(25000).then((welcome) => {
        this.interval = setInterval(() => this.tick(), PING_MS);
        return welcome;
      });
    }

    /* One connection attempt with a brand new Peer. Rejects with a short reason code. */
    connect(timeout) {
      this.teardown();
      const generation = ++this.generation;
      return new Promise((resolve, reject) => {
        const peer = new window.Peer(peerOptions());
        this.peer = peer;
        let done = false, signaled = false;
        const fail = (reason) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (generation === this.generation) this.teardown();
          reject(new Error(reason));
        };
        const timer = setTimeout(() => fail(signaled ? 'timeout' : 'signal'), timeout);
        this.abort = () => fail('cancelled');

        peer.on('open', () => {
          if (done || signaled) return;
          signaled = true;
          const conn = peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
          this.conn = conn;
          conn.on('open', () => conn.send({ t: 'hello', v: PROTOCOL, token: this.profile.token, name: this.profile.name, char: this.profile.char }));
          conn.on('data', (msg) => {
            if (generation !== this.generation || !msg || typeof msg.t !== 'string') return;
            this.lastSeen = Date.now();
            if (!done) {
              if (msg.t === 'reject') return fail(['full', 'started', 'version'].includes(msg.reason) ? msg.reason : 'timeout');
              if (msg.t !== 'welcome') return;
              const state = cleanState(msg.state);
              if (!state) return fail('version');
              done = true;
              clearTimeout(timer);
              this.state = state;
              this.myId = msg.you;
              this.lastSeq = msg.seq | 0;
              resolve({ state, chat: (Array.isArray(msg.chat) ? msg.chat : []).map(cleanChat).filter(Boolean) });
              return;
            }
            this.receive(msg);
          });
          const closed = () => {
            if (generation !== this.generation) return;
            if (!done) fail('timeout');
            else this.lost();
          };
          conn.on('close', closed);
          conn.on('error', closed);
        });
        peer.on('error', (err) => {
          if (err.type === 'peer-unavailable') fail('notfound');
          else if (err.type === 'browser-incompatible') fail('unsupported');
          else if (!done) fail(signaled ? 'timeout' : 'signal');
        });
      });
    }

    receive(msg) {
      if (msg.t === 'ping') return safeSend(this.conn, { t: 'pong' });
      if (msg.t === 'nack') return this.emit('nack');
      if (!Number.isInteger(msg.seq) || msg.seq <= this.lastSeq) return; // duplicate or stale
      this.lastSeq = msg.seq;
      if (msg.t === 'state' || msg.t === 'move') {
        const state = cleanState(msg.state);
        if (!state) return;
        this.state = state;
        if (msg.t === 'move') { if (validMove(msg.ev)) this.emit('move', msg.ev, copy(state)); else this.emit('state', copy(state)); }
        else this.emit('state', copy(state));
      } else if (msg.t === 'chat') {
        const chat = cleanChat(msg.chat);
        if (chat) this.emit('chat', chat);
      } else if (msg.t === 'react') {
        const r = msg.react;
        if (r && SL.CHAR_IDS.includes(r.char) && (r.kind === 'emoji' || r.kind === 'shout') && Number.isInteger(r.i)) {
          this.emit('react', { kind: r.kind, i: r.i, from: String(r.from), name: SL.cleanText(r.name, SL.NAME_MAX), char: r.char });
        }
      } else if (msg.t === 'notice' && msg.notice) {
        this.emit('notice', { kind: String(msg.notice.kind), name: SL.cleanText(msg.notice.name, SL.NAME_MAX), id: String(msg.notice.id) });
      } else if (msg.t === 'closed') {
        this.end('closed');
      }
    }

    tick() {
      if (this.ended || this.reconnecting) return;
      const now = Date.now();
      if (this.lastTick && now - this.lastTick > 7000) this.lastSeen = now;
      this.lastTick = now;
      if (now - this.lastSeen > SILENCE_MS) this.lost();
    }

    wake() {
      if (!this.ended && !this.reconnecting && this.state && (!this.conn || !this.conn.open)) this.lost();
    }

    async lost() {
      if (this.ended || this.reconnecting) return;
      this.reconnecting = true;
      this.emit('status', 'reconnecting');
      let reason = 'lost';
      for (const delay of RETRY_DELAYS) {
        this.teardown();
        await sleep(delay);
        if (this.ended) return;
        try {
          const welcome = await this.connect(9000);
          if (this.ended) return;
          this.reconnecting = false;
          this.lastTick = Date.now();
          this.emit('resync', welcome);
          this.emit('status', 'online');
          return;
        } catch (e) {
          if (this.ended) return;
          if (['started', 'full', 'version'].includes(e.message)) { reason = 'seat'; break; }
        }
      }
      this.reconnecting = false;
      this.end(reason);
    }

    end(reason) {
      if (this.ended) return;
      this.ended = true;
      clearInterval(this.interval);
      this.teardown();
      this.emit('fatal', reason);
    }

    teardown() {
      this.generation++;
      const peer = this.peer;
      this.peer = null;
      this.conn = null;
      if (peer) { try { peer.destroy(); } catch (e) { /* ignore */ } }
    }

    send(msg) { if (!this.ended) safeSend(this.conn, msg); }
    ready(ready) { this.send({ t: 'ready', ready }); }
    setChar(char) { this.profile.char = char; this.send({ t: 'char', char }); }
    roll() { this.send({ t: 'roll', turn: this.state.turnNo }); }
    pick(target) { this.send({ t: 'pick', target, turn: this.state.turnNo }); }
    chat(text) { this.send({ t: 'chat', text }); }
    react(kind, i) { this.send({ t: 'react', kind, i }); }
    again() { this.send({ t: 'again' }); }

    leave() {
      if (this.ended) return;
      this.send({ t: 'leave' });
      this.ended = true;
      clearInterval(this.interval);
      if (this.abort) this.abort();
      const peer = this.peer;
      this.peer = null;
      setTimeout(() => peer && peer.destroy(), 300);
      this.off();
    }
  }

  SL.net = { HostSession, GuestSession, normalizeCode, CODE_LENGTH };
})();
