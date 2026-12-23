/* Screens, lobby, player cards, dice, toasts, victory scene and dialogs. */
(function () {
  const SL = window.SL;
  const $ = (id) => document.getElementById(id);

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function screen(name) {
    for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== 'screen-' + name;
    document.body.dataset.screen = name;
  }

  function toast(text, color, ms = 2400) {
    const t = el('div', 'toast', text);
    if (color) t.style.setProperty('--c', color);
    $('toasts').appendChild(t);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(() => t.remove(), ms);
  }

  function status(kind, text) {
    for (const s of document.querySelectorAll('.conn')) {
      s.dataset.kind = kind;
      s.textContent = text;
    }
  }

  /* Character picker. taken = ids chosen by other players. */
  function picker(container, selected, taken, onPick) {
    if (!container.children.length) {
      for (const c of SL.CHARACTERS) {
        const b = el('button', 'pick');
        b.type = 'button';
        b.dataset.id = c.id;
        b.style.setProperty('--c', c.color);
        b.setAttribute('role', 'radio');
        b.innerHTML = SL.avatar(c.id, 'happy', 'idle');
        b.appendChild(el('span', '', c.name));
        container.appendChild(b);
      }
    }
    for (const b of container.children) {
      const id = b.dataset.id;
      b.setAttribute('aria-checked', String(id === selected));
      b.disabled = taken.includes(id);
      b.querySelector('.ch').setAttribute('data-face', id === selected ? 'joy' : 'happy');
      b.onclick = () => { SL.audio.play('click'); onPick(id); };
    }
  }

  let seated = new Set();
  function lobby(state, myId, isHost) {
    const list = $('lobby-players');
    list.replaceChildren();
    const before = seated;
    seated = new Set(state.players.map((p) => p.id));
    for (let i = 0; i < SL.MAX_PLAYERS; i++) {
      const p = state.players[i];
      const li = el('li', p ? 'seat' : 'seat empty');
      if (p) {
        if (!before.has(p.id)) li.classList.add('new');
        li.style.setProperty('--c', SL.character(p.char).color);
        li.innerHTML = SL.avatar(p.char, p.ready ? 'joy' : 'happy', 'idle');
        const info = el('div', 'seat-info');
        info.appendChild(el('b', '', p.name + (p.id === myId ? ' (you)' : '')));
        info.appendChild(el('small', '', `${SL.character(p.char).name}${p.host ? ', host' : ''}, ${p.online ? 'connected' : 'reconnecting…'}`));
        li.appendChild(info);
        li.appendChild(el('span', p.ready ? 'tag ready' : 'tag', p.ready ? 'Ready ✓' : 'Not ready'));
      } else {
        li.appendChild(el('span', 'ghost', '?'));
        li.appendChild(el('div', 'seat-info', 'Waiting for a friend…'));
      }
      list.appendChild(li);
    }
    const me = state.players.find((p) => p.id === myId);
    if (me) {
      $('btn-ready').textContent = me.ready ? 'Not ready yet' : "I'm ready!";
      $('btn-ready').setAttribute('aria-pressed', String(me.ready));
    }
    const count = SL.rules.readyCount(state);
    $('btn-start').hidden = !isHost;
    $('btn-start').disabled = !SL.rules.canStart(state);
    const waiting = state.players.filter((p) => !p.ready).length;
    $('lobby-hint').textContent = count < 2
      ? `At least 2 players must be ready (${count} so far).`
      : isHost ? (waiting ? `You can start now. ${waiting} not ready will still be dealt in.` : 'Everyone is ready. Start the game!')
        : 'Waiting for the host to start…';
  }

  function hud(state, myId) {
    const box = $('hud');
    box.replaceChildren();
    box.style.setProperty('--n', state.players.length);
    for (const p of state.players) {
      const c = el('div', 'chip');
      if (p.id === state.turn) c.classList.add('turn');
      if (!p.online) c.classList.add('offline');
      c.style.setProperty('--c', SL.character(p.char).color);
      c.innerHTML = SL.avatar(p.char, p.pos >= 90 ? 'nervous' : 'happy', p.id === state.turn ? 'idle' : '');
      const t = el('div');
      t.appendChild(el('b', '', p.id === myId ? 'You' : p.name));
      t.appendChild(el('small', '', !p.online ? 'offline' : (p.pos === 0 ? 'at start' : 'on ' + p.pos) + (p.jail ? ' ⛓️' : p.skip ? ' 🍯' : p.golden ? ' ⭐' : p.shield ? ' 🛡️' : '')));
      c.appendChild(t);
      box.appendChild(c);
    }
  }

  /* The big centre-screen announcement. Never blocks taps. */
  let announceTimer = 0;
  function announce({ icon, title, text, color, tag }, ms) {
    const box = $('announce');
    box.style.setProperty('--c', color);
    box.replaceChildren();
    if (tag) box.appendChild(el('small', '', tag));
    box.append(el('i', '', icon), el('b', '', title), el('p', '', text));
    box.hidden = true;
    void box.offsetWidth;
    box.hidden = false;
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => { box.hidden = true; }, ms + 500);
    return new Promise((r) => setTimeout(r, ms));
  }

  /* 3D die. */
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const SHOW = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };
  let spins = 0;

  function buildDie() {
    const cube = $('cube');
    for (let n = 1; n <= 6; n++) {
      const face = el('div', 'face face-' + n);
      for (let i = 0; i < 9; i++) face.appendChild(el('i', PIPS[n].includes(i) ? 'pip' : ''));
      cube.appendChild(face);
    }
  }

  function rollDie(n, instant) {
    const cube = $('cube');
    const [x, y] = SHOW[n];
    spins += 2;
    cube.style.transitionDuration = instant ? '0ms' : '';
    cube.style.transform = `rotateX(${x + 360 * spins}deg) rotateY(${y + 360 * spins}deg)`;
    cube.dataset.value = n;
    $('die').setAttribute('aria-label', 'Dice shows ' + n);
    return instant ? Promise.resolve() : new Promise((r) => setTimeout(r, SL.TIMING.dice));
  }

  /* Confetti: a short-lived canvas loop that stops by itself. */
  let confettiFrame = 0;
  function confetti() {
    const canvas = $('confetti');
    cancelAnimationFrame(confettiFrame);
    const ctx = canvas.getContext('2d');
    const W = (canvas.width = window.innerWidth), H = (canvas.height = window.innerHeight);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#ffc531', '#ef4b4b', '#14b8a6', '#8b5cf6', '#ff5d8f', '#fff'];
    const bits = Array.from({ length: Math.min(160, Math.round(W / 6) + 60) }, () => ({
      x: Math.random() * W, y: -Math.random() * H, vy: 2 + Math.random() * 3, vx: Math.random() * 2 - 1,
      s: 6 + Math.random() * 8, a: Math.random() * 6, c: colors[Math.floor(Math.random() * colors.length)]
    }));
    const start = performance.now();
    const frame = (now) => {
      ctx.clearRect(0, 0, W, H);
      if (now - start > 7000 || $('victory').hidden) return;
      for (const b of bits) {
        b.x += b.vx + Math.sin(b.a) * 0.6; b.y += b.vy; b.a += 0.08;
        if (b.y > H && now - start < 4500) b.y = -10;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
        ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
        ctx.restore();
      }
      confettiFrame = requestAnimationFrame(frame);
    };
    confettiFrame = requestAnimationFrame(frame);
  }

  const WIN_LINES = [
    'Everyone else: it was luck. Definitely luck.',
    'The snakes have filed an official complaint.',
    'Frame this moment. Send it to the family group.',
    'Losers make the tea. Those are the rules.',
    'Ladders: 1. Dignity of the others: 0.',
    'A legend of the cardboard board is born.'
  ];

  function victory(state, myId, isHost) {
    const w = state.players.find((p) => p.id === state.winner);
    const box = $('victory');
    const fresh = box.hidden;
    if (w) {
      $('winner-art').innerHTML = SL.avatar(w.char, 'win', 'idle');
      $('winner-art').style.setProperty('--c', SL.character(w.char).color);
      $('winner-name').textContent = w.id === myId ? 'You win!' : `${w.name} wins!`;
      $('winner-say').textContent = `“${SL.character(w.char).lines.win[0]}”`;
    } else {
      $('winner-art').replaceChildren();
      $('winner-name').textContent = 'Game over';
      $('winner-say').textContent = 'The winner has left the party.';
    }
    $('winner-line').textContent = WIN_LINES[state.turnNo % WIN_LINES.length];
    $('winner-ranks').textContent = [...state.players].sort((a, b) => b.pos - a.pos).map((p, i) => `${i + 1}. ${p.name} (${p.pos})`).join('   ');
    $('btn-rematch').textContent = isHost ? 'Rematch' : 'Ask for a rematch';
    $('btn-rematch').disabled = isHost ? state.players.filter((p) => p.online).length < 2 : false;
    $('btn-again').hidden = !isHost;
    $('victory-hint').textContent = isHost
      ? 'Rematch starts right away. Play again goes back to the lobby.'
      : 'The host starts the next round.';
    box.hidden = false;
    if (fresh) { confetti(); SL.audio.play('win'); }
  }

  const hideVictory = () => { $('victory').hidden = true; };

  function fatal(title, message, { retry = false } = {}) {
    $('fatal-title').textContent = title;
    $('fatal-text').textContent = message;
    $('btn-retry').hidden = !retry;
    $('fatal').hidden = false;
  }
  const hideFatal = () => { $('fatal').hidden = true; };

  function initDialogs() {
    for (const b of document.querySelectorAll('[data-open]')) {
      b.addEventListener('click', () => { SL.audio.play('click'); $(b.dataset.open).showModal(); });
    }
    for (const b of document.querySelectorAll('dialog [data-close]')) {
      b.addEventListener('click', () => b.closest('dialog').close());
    }
    const prefs = SL.audio.prefs;
    for (const [id, key, prop] of [['set-music', 'music', 'checked'], ['set-sfx', 'sfx', 'checked'], ['vol-music', 'musicVol', 'value'], ['vol-sfx', 'sfxVol', 'value']]) {
      const input = $(id);
      input[prop] = prefs[key];
      input.addEventListener('input', () => SL.audio.set(key, prop === 'checked' ? input.checked : Number(input.value)));
      if (id === 'vol-sfx') input.addEventListener('change', () => SL.audio.play('join'));
    }
  }

  SL.ui = { $, el, announce, screen, toast, status, picker, lobby, hud, buildDie, rollDie, victory, hideVictory, fatal, hideFatal, initDialogs };
})();
