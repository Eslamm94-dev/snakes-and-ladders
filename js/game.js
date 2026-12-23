/*
 * Pure game rules: no screen, no network. Only the HOST calls the functions that change state.
 * Works in the browser (window.SL) and in Node (for tests).
 */
(function (root) {
  const SL = (root.SL = root.SL || {});

  const MAX_PLAYERS = 4;
  const LADDERS = { 4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92 };
  const SNAKES = {
    27: { to: 5, mood: 'sleepy' },
    43: { to: 18, mood: 'laughing' },
    54: { to: 31, mood: 'scared' },
    66: { to: 45, mood: 'mischievous' },
    89: { to: 53, mood: 'angry' },
    99: { to: 41, mood: 'laughing' }
  };
  const CHAR_IDS = ['zizo', 'bondok', 'lulu', 'felfel', 'tika', 'mimi', 'batoota', 'gamal'];
  const EMOJIS = ['😂', '🤣', '😭', '😎', '😈', '🔥', '❤️', '💀', '👀', '🎉', '🤡', '🤯'];
  const SHOUTS = ['NO WAY!', 'HAHAHA!', 'OUCH!', 'LUCKY!', 'GET REKT!', "LET'S GOOO!", 'WHAT?!', 'BRUH!', 'UNBELIEVABLE!'];
  const QUICK = ['Good luck!', 'Not fair!', "You're going down!", 'LOL!', 'Nice move!', 'GG!', 'Stop cheating!', "I'm coming!", 'Seriously?!'];
  const NAME_MAX = 16;
  const CHAT_MAX = 140;
  /* Animation lengths in ms. The host uses them to refuse rolls while a move is still playing. */
  const TIMING = { dice: 950, step: 230, ladder: 1200, snake: 1700, bite: 550 };

  /* Removes control and text-direction override characters, then trims to max characters. */
  function cleanText(value, max) {
    if (typeof value !== 'string') return '';
    const s = value
      .slice(0, max * 4)
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return Array.from(s).slice(0, max).join('').trim();
  }

  function createState() {
    return { phase: 'lobby', players: [], turn: null, turnNo: 0, winner: null, round: 0, nextId: 1 };
  }

  const getPlayer = (state, id) => state.players.find((p) => p.id === id) || null;

  function freeChar(state, wanted, selfId) {
    const taken = new Set(state.players.filter((p) => p.id !== selfId).map((p) => p.char));
    if (CHAR_IDS.includes(wanted) && !taken.has(wanted)) return wanted;
    return CHAR_IDS.find((c) => !taken.has(c));
  }

  function uniqueName(state, name) {
    const base = cleanText(name, NAME_MAX) || 'Player';
    const names = new Set(state.players.map((p) => p.name.toLowerCase()));
    if (!names.has(base.toLowerCase())) return base;
    for (let n = 2; ; n++) {
      const candidate = Array.from(base).slice(0, NAME_MAX - 2).join('') + ' ' + n;
      if (!names.has(candidate.toLowerCase())) return candidate;
    }
  }

  function addPlayer(state, info) {
    if (state.players.length >= MAX_PLAYERS) return null;
    const player = {
      id: 'p' + state.nextId++,
      name: uniqueName(state, info.name),
      char: freeChar(state, info.char),
      pos: 0,
      ready: false,
      online: true,
      host: !!info.host
    };
    state.players.push(player);
    return player;
  }

  function setChar(state, id, char) {
    const p = getPlayer(state, id);
    if (!p || state.phase !== 'lobby' || !CHAR_IDS.includes(char)) return false;
    p.char = freeChar(state, char, id);
    return p.char === char;
  }

  function setReady(state, id, ready) {
    const p = getPlayer(state, id);
    if (!p || state.phase !== 'lobby') return false;
    p.ready = !!ready;
    return true;
  }

  const readyCount = (state) => state.players.filter((p) => p.ready && p.online).length;
  const canStart = (state) => state.phase === 'lobby' && readyCount(state) >= 2;

  /* Starts from the lobby, or starts a rematch from the victory screen. */
  function startGame(state) {
    const rematch = state.phase === 'over';
    if (!rematch && !canStart(state)) return false;
    const seated = state.players.filter((p) => p.online);
    if (seated.length < 2) return false;
    state.players = seated;
    state.players.forEach((p) => { p.pos = 0; });
    state.phase = 'playing';
    state.winner = null;
    state.round += 1;
    state.turnNo += 1;
    state.turn = state.players[(state.round - 1) % state.players.length].id;
    return true;
  }

  function toLobby(state) {
    state.phase = 'lobby';
    state.turn = null;
    state.winner = null;
    state.turnNo += 1;
    state.players.forEach((p) => { p.pos = 0; p.ready = false; });
  }

  function nextPlayerId(state, afterId) {
    const i = state.players.findIndex((p) => p.id === afterId);
    return state.players[(i + 1) % state.players.length].id;
  }

  function skipTurn(state) {
    if (state.phase !== 'playing') return false;
    state.turn = nextPlayerId(state, state.turn);
    state.turnNo += 1;
    return true;
  }

  function removePlayer(state, id) {
    if (!getPlayer(state, id)) return false;
    const wasTurn = state.turn === id;
    const following = state.players.length > 1 ? nextPlayerId(state, id) : null;
    state.players = state.players.filter((p) => p.id !== id);
    if (state.phase === 'playing') {
      if (state.players.length < 2) toLobby(state);
      else if (wasTurn) { state.turn = following; state.turnNo += 1; }
    }
    return true;
  }

  /* die comes from the host's random generator, never from a guest. */
  function move(state, id, die) {
    if (state.phase !== 'playing' || state.turn !== id) return null;
    if (!Number.isInteger(die) || die < 1 || die > 6) return null;
    const p = getPlayer(state, id);
    if (!p) return null;

    const from = p.pos;
    const overshoot = from + die > 100;
    const landed = overshoot ? from : from + die;
    const path = [];
    for (let s = from + 1; s <= landed; s++) path.push(s);

    let special = null;
    if (!overshoot && LADDERS[landed]) special = { type: 'ladder', from: landed, to: LADDERS[landed] };
    else if (!overshoot && SNAKES[landed]) special = { type: 'snake', from: landed, to: SNAKES[landed].to };
    const to = special ? special.to : landed;

    const overtaken = state.players
      .filter((o) => o.id !== id && o.pos > 0 && from <= o.pos && to > o.pos)
      .map((o) => o.id);

    p.pos = to;
    const win = to === 100;
    state.turnNo += 1;
    if (win) {
      state.phase = 'over';
      state.winner = id;
      state.turn = null;
    } else {
      state.turn = nextPlayerId(state, id);
    }
    return { playerId: id, die, from, path, landed, special, to, overshoot, overtaken, win, turnNo: state.turnNo };
  }

  function moveDuration(ev) {
    let ms = TIMING.dice + ev.path.length * TIMING.step;
    if (ev.special) ms += ev.special.type === 'snake' ? TIMING.snake + TIMING.bite : TIMING.ladder;
    return ms;
  }

  Object.assign(SL, {
    MAX_PLAYERS, LADDERS, SNAKES, CHAR_IDS, EMOJIS, SHOUTS, QUICK, NAME_MAX, CHAT_MAX, TIMING,
    cleanText,
    rules: {
      createState, getPlayer, addPlayer, removePlayer, setChar, setReady, readyCount, canStart,
      startGame, toLobby, skipTurn, move, moveDuration
    }
  });
  if (typeof module !== 'undefined') module.exports = SL;
})(typeof window !== 'undefined' ? window : globalThis);
