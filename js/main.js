/* Connects the screens to the multiplayer session and plays game events in order. */
(function () {
  const SL = window.SL;
  const ui = SL.ui, $ = ui.$, audio = SL.audio;

  const store = {
    get(area, key) { try { return window[area].getItem(key); } catch (e) { return null; } },
    set(area, key, value) { try { window[area].setItem(key, value); } catch (e) { /* ignore */ } }
  };

  let session = null;
  let board = null;
  let view = null;          // the state currently shown on screen
  let queue = [];
  let pumping = false;
  let epoch = 0;
  let pendingRoll = false;
  let pendingTimer = 0;
  let online = true;
  let myChar = store.get('localStorage', 'snl-char');
  if (!SL.CHAR_IDS.includes(myChar)) myChar = SL.CHAR_IDS[Math.floor(Math.random() * SL.CHAR_IDS.length)];

  function token() {
    let t = store.get('sessionStorage', 'snl-token');
    if (!t) {
      t = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      store.set('sessionStorage', 'snl-token', t);
    }
    return t;
  }

  /* ---------- home ---------- */
  function homePicker() {
    ui.picker($('home-picker'), myChar, [], (id) => {
      myChar = id;
      store.set('localStorage', 'snl-char', id);
      homePicker();
    });
    $('char-trait').textContent = SL.character(myChar).trait;
  }

  function nickname() {
    const name = SL.cleanText($('nick').value, SL.NAME_MAX);
    if (!name) {
      homeStatus('Type a nickname first.');
      $('nick').focus();
      return null;
    }
    store.set('localStorage', 'snl-name', name);
    return name;
  }

  function homeStatus(text) { $('home-status').textContent = text; }
  function busyHome(busy) { $('btn-create').disabled = $('btn-join').disabled = busy; $('btn-cancel').hidden = !busy; }

  const ERRORS = {
    signal: 'Could not reach the connection server. Check your internet and try again.',
    notfound: 'No room has that code. Check it, and make sure the host still has the game open.',
    timeout: 'Found the room but could not connect. One of your networks may be blocking direct connections. Try mobile data or another Wi-Fi.',
    full: 'That room is full (4 players).',
    started: 'That game has already started. Ask the host to go back to the lobby.',
    version: 'You and the host have different versions of the game. Both of you should reload the page.',
    unsupported: 'This browser cannot do peer-to-peer connections. Try an up-to-date Chrome, Safari or Firefox.'
  };

  async function create() {
    const name = nickname();
    if (!name) return;
    cleanup();
    busyHome(true);
    homeStatus('Opening your room…');
    const s = new SL.net.HostSession({ name, char: myChar });
    session = s;
    wire(s);
    try {
      await s.open();
      if (session !== s) { s.leave(); return; }
      enterRoom(s, s.state, []);
    } catch (e) {
      if (session !== s) return;
      session = null;
      homeStatus(ERRORS[e.message] || ERRORS.signal);
    }
    busyHome(false);
  }

  async function join() {
    const name = nickname();
    if (!name) return;
    const code = SL.net.normalizeCode($('code').value);
    if (code.length !== SL.net.CODE_LENGTH) { homeStatus('Room codes have 5 letters and numbers.'); $('code').focus(); return; }
    cleanup();
    busyHome(true);
    homeStatus('Connecting to the room…');
    const s = new SL.net.GuestSession({ code, name, char: myChar, token: token() });
    session = s;
    wire(s);
    try {
      const welcome = await s.join();
      if (session !== s) { s.leave(); return; }
      enterRoom(s, welcome.state, welcome.chat);
      audio.play('join');
    } catch (e) {
      if (session !== s) return;
      s.leave();
      session = null;
      homeStatus(ERRORS[e.message] || ERRORS.timeout);
    }
    busyHome(false);
  }

  function inviteLink() {
    return `${location.origin}${location.pathname}?room=${session.code}`;
  }

  function enterRoom(s, state, chat) {
    homeStatus('');
    ui.hideFatal();
    for (const n of document.querySelectorAll('.room-code')) n.textContent = s.code;
    history.replaceState(null, '', '?room=' + s.code);
    SL.chat.reset(s.myId, chat);
    online = true;
    ui.status('online', s.isHost ? 'Hosting' : 'Connected');
    applyState(JSON.parse(JSON.stringify(state)));
  }

  function cleanup() {
    epoch++;
    queue = [];
    pumping = false;
    pendingRoll = false;
    if (session) session.leave();
    session = null;
    view = null;
  }

  function toMenu(message) {
    cleanup();
    ui.hideFatal();
    ui.hideVictory();
    SL.chat.toggle(false);
    busyHome(false);
    history.replaceState(null, '', location.pathname);
    ui.screen('home');
    homePicker();
    homeStatus(message || '');
  }

  /* ---------- session events ---------- */
  function wire(s) {
    const mine = (fn) => (...args) => { if (session === s) fn(...args); };
    s.on('state', mine((state) => { if (view) enqueue({ state }); }));
    s.on('move', mine((ev, state) => { pendingRoll = false; if (view) enqueue({ ev, state }); }));
    s.on('nack', mine(() => { pendingRoll = false; controls(); }));
    s.on('chat', mine((c) => SL.chat.add(c)));
    s.on('react', mine((r) => {
      const who = { name: r.name, color: SL.character(r.char).color };
      if (r.kind === 'emoji') { SL.reactions.emoji(r.i, who); audio.play('emoji'); }
      else { SL.reactions.shout(r.i, who); audio.play('shout'); }
    }));
    s.on('notice', mine((n) => {
      const text = {
        join: `${n.name} joined the party 🎉`,
        back: `${n.name} is back!`,
        dropped: `${n.name} lost connection. Holding their seat…`,
        left: `${n.name} left the game 👋`,
        skipped: `${n.name} is offline, so their turn was skipped.`,
        again: `${n.name} wants a rematch!`,
        alone: 'Not enough players. Back to the lobby.'
      }[n.kind];
      if (!text) return;
      ui.toast(text, undefined, 3200);
      SL.chat.add({ system: true, text });
      if (n.kind === 'join' || n.kind === 'back') audio.play('join');
      if (n.kind === 'left' || n.kind === 'dropped') audio.play('leave');
    }));
    s.on('status', mine((kind) => {
      online = kind !== 'reconnecting';
      pendingRoll = false;
      const label = { online: s.isHost ? 'Hosting' : 'Connected', reconnecting: 'Reconnecting…', 'signal-lost': 'Server link lost, retrying' }[kind];
      ui.status(kind, label);
      $('reconnecting').hidden = kind !== 'reconnecting';
      controls();
    }));
    s.on('resync', mine((welcome) => {
      epoch++;
      queue = [];
      pumping = false;
      $('reconnecting').hidden = true;
      SL.chat.reset(s.myId, welcome.chat);
      applyState(welcome.state);
      ui.toast('Reconnected!');
    }));
    s.on('fatal', mine((reason) => {
      $('reconnecting').hidden = true;
      online = false;
      controls();
      ui.status('lost', 'Disconnected');
      ui.hideVictory();
      SL.chat.toggle(false);
      const text = {
        closed: ['The host closed the room', 'This game is over because the room lives in the host’s browser. Create a new room or join another one.', false],
        lost: ['Lost the host', 'The host’s connection is gone, so the game is frozen. If the host still has the page open, try again. Otherwise create a new room.', true],
        seat: ['Your seat is gone', 'The game moved on without you. Ask the host for a new round.', true]
      }[reason] || ['Disconnected', 'The connection ended.', true];
      ui.fatal(text[0], text[1], { retry: text[2] });
    }));
  }

  /* ---------- event queue: moves are animated one at a time, in order ---------- */
  function enqueue(item) {
    queue.push(item);
    pump();
  }

  async function pump() {
    if (pumping) return;
    pumping = true;
    const mine = epoch;
    while (queue.length) {
      const item = queue.shift();
      if (item.ev) {
        try { await playMove(item.ev, mine); }
        catch (e) { console.error(e); }
        if (mine !== epoch) return;
      }
      applyState(item.state);
    }
    pumping = false;
    controls();
  }

  async function playMove(ev, mine) {
    const alive = () => mine === epoch;
    const p = view && view.players.find((x) => x.id === ev.playerId);
    if (!p || !board.tokens.has(p.id)) return;
    const quick = document.hidden || queue.length > 2;
    const color = SL.character(p.char).color;
    const you = p.id === session.myId;
    const name = you ? 'You' : p.name;
    controls();
    $('turn-text').textContent = you ? 'Rolling…' : `${p.name} is rolling…`;
    board.setActive(p.id);
    audio.play('dice');
    await ui.rollDie(ev.die, quick);
    if (!alive()) return;
    $('turn-text').textContent = `${name} rolled ${ev.die}`;

    if (ev.die === 6) {
      ui.toast(`SIX! ${SL.randomLine(p.char, 'six')}`, color);
      audio.play('lucky');
      board.face(p.id, 'joy', 1500);
    } else if (ev.die === 1) {
      ui.toast(`A ONE. ${SL.randomLine(p.char, 'one')}`, color);
      board.face(p.id, 'sad', 1500);
    }

    if (ev.overshoot) {
      board.face(p.id, 'sad', 2200);
      board.say(p.id, SL.randomLine(p.char, 'lose'));
      audio.play('fail');
      ui.toast(`${name} needed exactly ${100 - ev.from}. Turn lost!`, color);
      if (!quick) await new Promise((r) => setTimeout(r, 700));
      return;
    }

    if (!quick) {
      for (const square of ev.path) {
        await board.hopTo(p.id, square, () => audio.play('step'));
        if (!alive()) return;
      }
      board.tokens.get(p.id).square = ev.landed;
      await board.land(p.id);
      if (!alive()) return;

      if (ev.special && ev.special.type === 'ladder') {
        board.face(p.id, 'joy', 2600);
        board.say(p.id, SL.randomLine(p.char, 'ladder'));
        audio.play('ladder');
        ui.toast(`${name} found a ladder! ${ev.special.from} → ${ev.special.to}`, '#0a8f4c');
        await board.climb(p.id, ev.special.from, ev.special.to);
      } else if (ev.special) {
        const mood = SL.SNAKES[ev.special.from].mood;
        const jokes = {
          sleepy: 'The sleepy snake woke up hungry.',
          laughing: 'The laughing snake cannot stop giggling.',
          scared: 'The scared snake screamed louder than you.',
          mischievous: 'The sneaky snake planned this all week.',
          angry: 'The angry snake was NOT in the mood.'
        };
        board.face(p.id, 'scared', 3200);
        board.say(p.id, SL.randomLine(p.char, 'snake'));
        audio.play('snake-' + mood);
        ui.toast(`${jokes[mood]} ${ev.special.from} → ${ev.special.to}`, '#c9184a', 3000);
        await board.slide(p.id, ev.special.from, ev.special.to);
        board.face(p.id, 'sad', 1800);
      }
      if (!alive()) return;
    }
    board.tokens.get(p.id).square = ev.to;
    board.layout();

    if (ev.overtaken.length) {
      const other = view.players.find((x) => x.id === ev.overtaken[0]);
      if (other) {
        ev.overtaken.forEach((id) => board.face(id, 'annoyed', 2200));
        board.say(other.id, SL.randomLine(other.char, 'overtaken'));
      }
    } else if (ev.to >= 90 && ev.from < 90 && !ev.win) {
      board.say(p.id, SL.randomLine(p.char, 'near'));
    }
    if (ev.win) {
      board.face(p.id, 'win');
      board.say(p.id, SL.randomLine(p.char, 'win'));
      board.particles(SL.boardCell(100).x, SL.boardCell(100).y, ['#ffc531', '#ff5d8f', '#14b8a6', '#8b5cf6'], 30);
      if (!quick) await new Promise((r) => setTimeout(r, 900));
    }
  }

  function applyState(state) {
    const before = view;
    view = state;
    const me = session.myId;
    if (!state.players.some((p) => p.id === me)) return;
    board.setPlayers(state.players);

    if (state.phase === 'lobby') {
      ui.hideVictory();
      ui.screen('lobby');
      ui.lobby(state, me, session.isHost);
      const taken = state.players.filter((p) => p.id !== me).map((p) => p.char);
      const mineNow = state.players.find((p) => p.id === me).char;
      ui.picker($('lobby-picker'), mineNow, taken, (id) => session.setChar(id));
    } else {
      ui.screen('game');
      ui.hud(state, me);
      board.setActive(state.turn || state.winner);
      if (state.phase === 'over') ui.victory(state, me, session.isHost);
      else {
        ui.hideVictory();
        const newTurn = !before || before.phase !== 'playing' || before.turnNo !== state.turnNo;
        if (newTurn && state.turn === me) {
          audio.play('turn');
          if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(60);
        }
        if (before && before.phase !== 'playing') ui.toast("Game on! Yalla 🎲");
      }
    }
    controls();
  }

  const canRoll = () => !!view && view.phase === 'playing' && view.turn === session.myId && !pumping && !queue.length && !pendingRoll && online;

  function controls() {
    if (!view || !session) return;
    const enabled = canRoll();
    $('btn-roll').disabled = !enabled;
    $('die').disabled = !enabled;
    $('controls').classList.toggle('my-turn', enabled);
    if (view.phase !== 'playing' || pumping) return;
    const p = view.players.find((x) => x.id === view.turn);
    if (!p) return;
    $('turn-text').textContent = view.turn === session.myId ? 'Your turn. Roll the dice!' : !p.online ? `Waiting for ${p.name} to reconnect…` : `${p.name}’s turn`;
  }

  function roll() {
    if (!canRoll()) return;
    pendingRoll = true;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => { pendingRoll = false; controls(); }, 4000);
    controls();
    session.roll();
  }

  /* ---------- reactions ---------- */
  let lastReact = 0;
  function react(kind, i) {
    if (!session || Date.now() - lastReact < 1500) return;
    lastReact = Date.now();
    document.body.classList.add('cooling');
    setTimeout(() => document.body.classList.remove('cooling'), 1500);
    session.react(kind, i);
  }

  function buildReactions() {
    for (const box of document.querySelectorAll('.emoji-row')) {
      SL.EMOJIS.forEach((e, i) => {
        const b = ui.el('button', '', e);
        b.type = 'button';
        b.setAttribute('aria-label', 'Send ' + e + ' to everyone');
        b.addEventListener('click', () => react('emoji', i));
        box.appendChild(b);
      });
    }
    for (const box of document.querySelectorAll('.shout-row')) {
      SL.SHOUTS.forEach((s, i) => {
        const b = ui.el('button', '', s);
        b.type = 'button';
        b.addEventListener('click', () => react('shout', i));
        box.appendChild(b);
      });
    }
  }

  async function copyInvite() {
    const link = inviteLink();
    try {
      await navigator.clipboard.writeText(link);
      ui.toast('Invitation link copied. Send it to your friends!');
    } catch (e) {
      window.prompt('Copy this invitation link:', link);
    }
  }

  function init() {
    board = new SL.Board($('board'));
    ui.buildDie();
    ui.initDialogs();
    SL.reactions.init($('fx'));
    SL.chat.init((text) => session && session.chat(text));
    buildReactions();

    $('nick').maxLength = SL.NAME_MAX;
    $('nick').value = store.get('localStorage', 'snl-name') || '';
    homePicker();
    const invited = SL.net.normalizeCode(new URLSearchParams(location.search).get('room'));
    if (invited) {
      $('code').value = invited;
      document.body.classList.add('invited');
      homeStatus(`You're invited to room ${invited}. Add a nickname and press Join room.`);
    }

    $('btn-create').addEventListener('click', create);
    $('join-form').addEventListener('submit', (e) => { e.preventDefault(); join(); });
    $('btn-cancel').addEventListener('click', () => toMenu());
    $('nick').addEventListener('keydown', (e) => { if (e.key === 'Enter') ($('code').value ? join() : create()); });

    $('btn-copy').addEventListener('click', copyInvite);
    $('btn-share').hidden = !navigator.share;
    $('btn-share').addEventListener('click', () => navigator.share({ title: 'Snakes & Ladders Party', text: `Come play! Room ${session.code}`, url: inviteLink() }).catch(() => {}));
    $('btn-ready').addEventListener('click', () => {
      const me = view && view.players.find((p) => p.id === session.myId);
      if (me) session.ready(!me.ready);
    });
    $('btn-start').addEventListener('click', () => session.start());
    $('btn-roll').addEventListener('click', roll);
    $('die').addEventListener('click', roll);

    $('btn-rematch').addEventListener('click', () => {
      if (session.isHost) return session.start();
      session.again();
      $('btn-rematch').disabled = true;
      $('btn-rematch').textContent = 'Rematch requested';
    });
    $('btn-again').addEventListener('click', () => session.toLobby());

    for (const b of document.querySelectorAll('[data-leave]')) {
      b.addEventListener('click', () => {
        const warning = session && session.isHost ? 'You are the host. Leaving closes the room for everyone. Leave?' : 'Leave this room?';
        if (window.confirm(warning)) toMenu();
      });
    }
    $('btn-menu').addEventListener('click', () => toMenu());
    $('btn-new-room').addEventListener('click', () => { toMenu(); create(); });
    $('btn-retry').addEventListener('click', () => {
      const code = session && session.code;
      toMenu();
      $('code').value = code || '';
      join();
    });

    document.addEventListener('click', (e) => { if (e.target.closest('button')) audio.play('click'); });
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !e.target.closest('input, button, dialog') && document.body.dataset.screen === 'game') { e.preventDefault(); roll(); }
      if (e.key === 'Escape') SL.chat.toggle(false);
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && session && session.wake) session.wake(); });
    window.addEventListener('online', () => session && session.wake && session.wake());
    window.addEventListener('beforeunload', (e) => {
      if (session && session.isHost && view && view.players.length > 1) { e.preventDefault(); e.returnValue = ''; }
    });
    window.addEventListener('pagehide', (e) => { if (!e.persisted && session && session.isHost) session.leave(); });

    ui.screen('home');
    if (!window.Peer || !window.RTCPeerConnection) {
      homeStatus(ERRORS.unsupported);
      $('btn-create').disabled = $('btn-join').disabled = true;
    }
  }

  init();
})();
