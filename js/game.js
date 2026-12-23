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
  const TIMING = { dice: 950, step: 230, ladder: 1200, snake: 1700, bite: 550, announce: 1700, hop: 950, portal: 1450, warp: 1000, surprise: 3200, shield: 900, land: 220 };

  /* ---------- chaos mode ---------- */
  /* Special squares. None of them is the start or end of a snake, ladder or portal. */
  const TILES = {
    6: 'lucky', 48: 'lucky',
    17: 'unlucky', 60: 'reverse',
    20: 'bonus', 76: 'bonus',
    10: 'mystery', 37: 'mystery', 80: 'mystery',
    28: 'shield', 71: 'shield',
    40: 'sticky', 55: 'tptrap', 96: 'snaketrap', 51: 'jail',
    26: 'swap', 98: 'golden'
  };
  /* Teleporters: entrance -> destination. */
  const PORTALS = { 8: 30, 57: 78, 91: 68 };
  const EVENTS = ['lucky', 'badluck', 'double', 'swap', 'everyone', 'snake', 'ladder', 'reverseorder', 'freeze', 'golden'];
  /* Defaults; js/config.js can override them. */
  const CHAOS = {
    EVENT_CHANCE: 0.18,   // chance of a random event after an ordinary move
    EVENT_COOLDOWN: 3,    // moves that must pass between two random events
    WEIGHTS: { lucky: 14, badluck: 12, double: 12, swap: 8, everyone: 9, snake: 10, ladder: 10, reverseorder: 7, freeze: 9, golden: 9 }
  };
  const MAX_EXTRA_ROLLS = 2;
  const JAIL_TRIES = 3;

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
    return { phase: 'lobby', players: [], turn: null, turnNo: 0, winner: null, round: 0, nextId: 1, chaos: true, pick: null, again: false, extras: 0, reverseLeft: 0, sinceEvent: 0 };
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
      shield: false,
      skip: 0,
      jail: 0,
      golden: false,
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
    resetBoard(state);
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
    resetBoard(state);
    state.players.forEach((p) => { p.ready = false; });
  }

  function resetBoard(state) {
    state.players.forEach((p) => { p.pos = 0; p.shield = false; p.skip = 0; p.jail = 0; p.golden = false; });
    Object.assign(state, { pick: null, again: false, extras: 0, reverseLeft: 0, sinceEvent: 0 });
  }

  function setChaos(state, on) {
    if (state.phase !== 'lobby') return false;
    state.chaos = !!on;
    return true;
  }

  function nextPlayerId(state, afterId, dir = 1) {
    const n = state.players.length;
    const i = state.players.findIndex((p) => p.id === afterId);
    return state.players[(i + dir + n) % n].id;
  }

  /* Hands the turn on. Returns the ids of players whose turn was skipped by a trap or freeze. */
  function advance(state) {
    const skipped = [];
    let id = state.turn;
    for (let guard = 0; guard < 12; guard++) {
      const dir = state.reverseLeft > 0 ? -1 : 1;
      if (state.reverseLeft > 0) state.reverseLeft -= 1;
      id = nextPlayerId(state, id, dir);
      const p = getPlayer(state, id);
      if (!p.skip) break;
      p.skip -= 1;
      skipped.push(id);
    }
    state.turn = id;
    state.extras = 0;
    state.again = false;
    return skipped;
  }

  /* Ends the current turn, or keeps it when the player earned another roll. */
  function finishTurn(state, player, extra) {
    state.turnNo += 1;
    if (extra && !player.skip && !player.jail && state.extras < MAX_EXTRA_ROLLS) {
      state.extras += 1;
      state.again = true;
      return { again: true, skipped: [] };
    }
    return { again: false, skipped: advance(state) };
  }

  function skipTurn(state) {
    if (state.phase !== 'playing') return false;
    state.pick = null;
    advance(state);
    state.turnNo += 1;
    return true;
  }

  function removePlayer(state, id) {
    if (!getPlayer(state, id)) return false;
    const wasTurn = state.turn === id;
    const following = state.players.length > 1 ? nextPlayerId(state, id, state.reverseLeft > 0 ? -1 : 1) : null;
    state.players = state.players.filter((p) => p.id !== id);
    if (state.phase === 'playing') {
      if (state.players.length < 2) toLobby(state);
      else if (wasTurn) {
        state.turn = following;
        state.pick = null;
        state.again = false;
        state.extras = 0;
        state.turnNo += 1;
      }
    }
    return true;
  }

  const dieFor = (state, id, rng) => {
    const p = getPlayer(state, id);
    return p && p.golden ? 4 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 6);
  };

  /* ---------- effects. ctx collects the steps every screen will animate, in order. ---------- */
  const between = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  /* Bonus moves never reach 100: only your own dice can win. */
  const forward = (pos, n) => (pos >= 99 ? pos : Math.min(99, pos + n));
  const backward = (pos, n) => (pos <= 1 ? pos : Math.max(1, pos - n));

  function shielded(ctx, p, code) {
    if (!p.shield) return false;
    p.shield = false;
    ctx.steps.push({ kind: 'shield', code, id: p.id, moves: [] });
    return true;
  }

  const moveOf = (p, to, how) => {
    const m = { id: p.id, from: p.pos, to, how };
    p.pos = to;
    return m;
  };

  /* A snake or ladder under a player who has just been moved there. */
  function jumps(ctx, p) {
    const at = p.pos;
    if (LADDERS[at]) ctx.steps.push({ kind: 'ladder', code: 'ladder', id: p.id, moves: [moveOf(p, LADDERS[at], 'ladder')] });
    else if (SNAKES[at] && !shielded(ctx, p, 'snake')) ctx.steps.push({ kind: 'snake', code: 'snake', id: p.id, moves: [moveOf(p, SNAKES[at].to, 'snake')] });
  }

  /* Moves one player as part of a tile or event step. */
  function push(ctx, step, p, to, how) {
    if (to === p.pos) return;
    step.moves.push(moveOf(p, to, how));
    jumps(ctx, p);
  }

  function swap(ctx, step, p) {
    const others = ctx.state.players.filter((o) => o.id !== p.id && o.pos !== p.pos);
    if (!others.length) return;
    const o = others[Math.floor(ctx.rng() * others.length)];
    const loser = p.pos > o.pos ? p : o;
    step.target = o.id;
    if (shielded(ctx, loser, 'swap')) return;
    const a = p.pos, b = o.pos;
    step.moves.push(moveOf(p, b, 'warp'), moveOf(o, a, 'warp'));
  }

  /* Applies one tile or event effect to player p. */
  function effect(ctx, kind, code, p) {
    const { state, rng } = ctx;
    const step = { kind, code, id: p.id, moves: [] };
    const harmful = ['unlucky', 'reverse', 'sticky', 'tptrap', 'snaketrap', 'jail', 'badluck', 'snake'];
    if (harmful.includes(code) && shielded(ctx, p, code)) return;
    ctx.steps.push(step);
    switch (code) {
      case 'lucky': push(ctx, step, p, forward(p.pos, 3), 'hop'); break;
      case 'unlucky':
      case 'badluck': push(ctx, step, p, backward(p.pos, 3), 'hop'); break;
      case 'reverse': push(ctx, step, p, backward(p.pos, 5), 'hop'); break;
      case 'bonus':
      case 'double': ctx.extra = true; break;
      case 'golden': ctx.extra = true; p.golden = true; break;
      case 'shield': p.shield = true; break;
      case 'sticky': p.skip = 1; break;
      case 'jail': p.jail = JAIL_TRIES; break;
      case 'swap': swap(ctx, step, p); break;
      case 'tptrap': {
        const spots = [];
        for (let n = Math.max(1, p.pos - 25); n < p.pos; n++) {
          if (!LADDERS[n] && !SNAKES[n] && !TILES[n] && !PORTALS[n]) spots.push(n);
        }
        if (spots.length) push(ctx, step, p, spots[Math.floor(rng() * spots.length)], 'portal');
        break;
      }
      case 'snaketrap':
      case 'snake': push(ctx, step, p, backward(p.pos, between(rng, 8, 15)), 'surprise-snake'); break;
      case 'ladder': push(ctx, step, p, forward(p.pos, between(rng, 8, 16)), 'surprise-ladder'); break;
      case 'everyone':
        for (const o of state.players) {
          const to = forward(o.pos, 2);
          if (to !== o.pos) step.moves.push(moveOf(o, to, 'hop'));
        }
        for (const m of step.moves.slice()) jumps(ctx, getPlayer(state, m.id));
        break;
      case 'reverseorder': ctx.reverse = true; break;
      case 'freeze': {
        const others = state.players.filter((o) => o.id !== p.id);
        if (others.length === 1) freeze(ctx, step, others[0]);
        else ctx.pick = true;
        break;
      }
      default: break;
    }
  }

  function freeze(ctx, step, target) {
    step.target = target.id;
    if (!shielded(ctx, target, 'freeze')) target.skip = 1;
  }

  function eligibleEvents(state, p) {
    return EVENTS.filter((code) => {
      if (code === 'reverseorder') return state.players.length > 2 && !state.reverseLeft;
      if (code === 'swap') return state.players.some((o) => o.pos !== p.pos);
      if (code === 'badluck' || code === 'snake') return p.pos > 1;
      if (code === 'lucky' || code === 'ladder') return p.pos < 99;
      return true;
    });
  }

  function randomEvent(ctx, p) {
    const weights = ctx.settings.WEIGHTS || {};
    const list = eligibleEvents(ctx.state, p).filter((c) => weights[c] > 0);
    if (!list.length) return;
    let roll = ctx.rng() * list.reduce((sum, c) => sum + weights[c], 0);
    const code = list.find((c) => (roll -= weights[c]) < 0) || list[list.length - 1];
    ctx.state.sinceEvent = 0;
    effect(ctx, 'event', code, p);
  }

  /* What happens on the square the dice took you to. */
  function arrive(ctx, p) {
    const { state } = ctx;
    const at = p.pos;
    if (LADDERS[at] || SNAKES[at]) return jumps(ctx, p);
    if (!state.chaos) return;
    if (PORTALS[at]) {
      if (PORTALS[at] < at && shielded(ctx, p, 'portal')) return;
      ctx.steps.push({ kind: 'portal', code: 'portal', id: p.id, moves: [moveOf(p, PORTALS[at], 'portal')] });
      return;
    }
    const tile = TILES[at];
    if (tile === 'mystery') {
      ctx.steps.push({ kind: 'tile', code: 'mystery', id: p.id, moves: [] });
      randomEvent(ctx, p);
    } else if (tile) {
      effect(ctx, 'tile', tile, p);
    } else if (at > 0 && state.sinceEvent >= ctx.settings.EVENT_COOLDOWN && ctx.rng() < ctx.settings.EVENT_CHANCE) {
      randomEvent(ctx, p);
    }
  }

  /*
   * die comes from the host's random generator, never from a guest.
   * opts.rng and opts.settings drive chaos mode (the host passes a secure generator).
   */
  function move(state, id, die, opts = {}) {
    if (state.phase !== 'playing' || state.turn !== id || state.pick) return null;
    if (!Number.isInteger(die) || die < 1 || die > 6) return null;
    const p = getPlayer(state, id);
    if (!p) return null;

    const golden = p.golden;
    p.golden = false;
    state.again = false;
    state.sinceEvent += 1;

    let jail = null;
    if (p.jail) {
      if (die === 6) { p.jail = 0; jail = 'six'; }
      else if (--p.jail === 0) jail = 'served';
      else jail = 'stuck';
    }

    const from = p.pos;
    const stuck = jail === 'stuck';
    const overshoot = !stuck && from + die > 100;
    const landed = overshoot || stuck ? from : from + die;
    const path = [];
    for (let s = from + 1; s <= landed; s++) path.push(s);
    const before = state.players.filter((o) => o.id !== id && o.pos > 0).map((o) => ({ id: o.id, pos: o.pos }));

    const ctx = { state, rng: opts.rng || Math.random, settings: Object.assign({}, CHAOS, opts.settings), steps: [], extra: false, pick: false, reverse: false };
    p.pos = landed;
    const win = landed === 100;
    if (!win && !overshoot && !stuck) arrive(ctx, p);

    const overtaken = before
      .filter((o) => { const now = getPlayer(state, o.id).pos; return from <= o.pos && p.pos > now; })
      .map((o) => o.id);
    const ev = { type: 'move', playerId: id, die, golden, jail, from, path, landed, steps: ctx.steps, to: p.pos, overshoot, overtaken, win, again: false, skipped: [] };

    if (win) {
      state.turnNo += 1;
      state.phase = 'over';
      state.winner = id;
      state.turn = null;
    } else if (ctx.pick) {
      /* The turn waits until the player chooses whom to freeze. */
      state.pick = { by: id, extra: ctx.extra };
      state.turnNo += 1;
    } else {
      Object.assign(ev, finishTurn(state, p, ctx.extra));
    }
    /* Set after the turn moves on, so the reversal starts with the next round. */
    if (ctx.reverse && !win) state.reverseLeft = state.players.length;
    ev.turnNo = state.turnNo;
    return ev;
  }

  function pick(state, id, targetId) {
    if (state.phase !== 'playing' || !state.pick || state.pick.by !== id || targetId === id) return null;
    const p = getPlayer(state, id), target = getPlayer(state, targetId);
    if (!p || !target) return null;
    const ctx = { state, steps: [] };
    const step = { kind: 'picked', code: 'freeze', id, moves: [] };
    ctx.steps.push(step);
    freeze(ctx, step, target);
    const extra = state.pick.extra;
    state.pick = null;
    const next = finishTurn(state, p, extra);
    return { type: 'pick', playerId: id, steps: ctx.steps, again: next.again, skipped: next.skipped, turnNo: state.turnNo };
  }

  function moveDuration(ev) {
    let ms = ev.type === 'pick' ? 0 : TIMING.dice + ev.path.length * TIMING.step + (ev.path.length ? TIMING.land : 0);
    for (const s of ev.steps) {
      if (s.kind === 'ladder') ms += TIMING.ladder + TIMING.land;
      else if (s.kind === 'snake') ms += TIMING.snake + TIMING.bite + TIMING.land;
      else if (s.kind === 'shield') ms += TIMING.shield;
      else if (s.kind === 'portal') ms += TIMING.portal;
      else {
        ms += TIMING.announce;
        const how = s.moves[0] && s.moves[0].how;
        if (how === 'hop') ms += TIMING.hop * s.moves.length;
        else if (how === 'portal') ms += TIMING.portal;
        else if (how === 'warp') ms += TIMING.warp;
        else if (how) ms += TIMING.surprise;
      }
    }
    return ms;
  }

  Object.assign(SL, {
    MAX_PLAYERS, LADDERS, SNAKES, TILES, PORTALS, EVENTS, CHAOS, CHAR_IDS, EMOJIS, SHOUTS, QUICK, NAME_MAX, CHAT_MAX, TIMING,
    cleanText,
    rules: {
      createState, getPlayer, addPlayer, removePlayer, setChar, setReady, readyCount, canStart,
      startGame, toLobby, skipTurn, move, pick, dieFor, setChaos, moveDuration
    }
  });
  if (typeof module !== 'undefined') module.exports = SL;
})(typeof window !== 'undefined' ? window : globalThis);
