/* Draws the 10x10 board as one SVG and animates tokens, ladders and snakes. */
(function () {
  const SL = window.SL;
  const INK = '#241a3d';
  const NS = 'http://www.w3.org/2000/svg';
  const TILES = ['#ffe58f', '#ffab9b', '#9be7d8', '#c3cdff'];
  const SKINS = {
    sleepy: ['#7a8cff', '#c9d1ff'],
    laughing: ['#3fbf5a', '#d8ff8a'],
    scared: ['#22b8c9', '#c2f6ff'],
    mischievous: ['#a64dd6', '#ffb3f0'],
    angry: ['#e5383b', '#ffc14d']
  };

  /* Centre of a square. 1 is bottom-left and the rows zigzag. 0 is the start strip below the board. */
  function cell(n) {
    if (n <= 0) return { x: 50, y: 1045 };
    const row = Math.floor((n - 1) / 10);
    const inRow = (n - 1) % 10;
    const col = row % 2 === 0 ? inRow : 9 - inRow;
    return { x: col * 100 + 50, y: (9 - row) * 100 + 50 };
  }

  const PORTAL_COLORS = ['#ff006e', '#0096c7', '#7b2cbf'];
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Runs fn(0..1). Jumps straight to the end in a hidden tab so the game never stalls. */
  function tween(ms, fn) {
    return new Promise((resolve) => {
      if (document.hidden) { fn(1); resolve(); return; }
      const start = performance.now();
      let done = false;
      const finish = () => { if (!done) { done = true; clearTimeout(guard); fn(1); resolve(); } };
      const guard = setTimeout(finish, ms + 400);
      const frame = (now) => {
        if (done) return;
        const t = Math.min(1, (now - start) / ms);
        if (t >= 1) return finish();
        fn(Math.max(0, t));
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }

  function svg(tag, attrs = {}, parent) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }

  /* A point t (0 = head, 1 = tail) along a wiggly snake body. */
  function snakeCurve(from, to, waves, amp) {
    const a = cell(from), b = cell(to);
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;
    return (t) => {
      const w = Math.sin(t * Math.PI * waves) * amp;
      return { x: a.x + dx * t + nx * w, y: a.y + dy * t + ny * w, nx, ny };
    };
  }

  function snakeBody(curve) {
    const N = 48;
    const pts = [];
    for (let i = 0; i <= N; i++) pts.push(curve(i / N));
    const left = [], right = [];
    pts.forEach((p, i) => {
      const q = pts[Math.min(N, i + 1)], o = pts[Math.max(0, i - 1)];
      const tx = q.x - o.x, ty = q.y - o.y, l = Math.hypot(tx, ty) || 1;
      const w = 21 * (1 - i / N) + 4;
      left.push(`${(p.x - (ty / l) * w).toFixed(1)} ${(p.y + (tx / l) * w).toFixed(1)}`);
      right.push(`${(p.x + (ty / l) * w).toFixed(1)} ${(p.y - (tx / l) * w).toFixed(1)}`);
    });
    return { d: `M${left.join(' L')} L${right.reverse().join(' L')} Z`, pts };
  }

  function snakeFace(mood) {
    const l = `stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="none"`;
    const eyes = (r, py = 1) =>
      `<circle cx="-15" cy="-13" r="${r}" fill="#fff" stroke="${INK}" stroke-width="3.5"/><circle cx="15" cy="-13" r="${r}" fill="#fff" stroke="${INK}" stroke-width="3.5"/><circle cx="-14" cy="${-13 + py}" r="${r * 0.45}" fill="${INK}"/><circle cx="14" cy="${-13 + py}" r="${r * 0.45}" fill="${INK}"/>`;
    const tongue = `<path class="tongue" d="M0 20 v17 l-7 9 M0 37 l7 9" stroke="#ff2e63" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    const idle = {
      sleepy: `<path d="M-24 -13 q9 8 18 0 M6 -13 q9 8 18 0" ${l}/><ellipse cx="0" cy="14" rx="7" ry="6" fill="${INK}"/><text class="zzz" x="26" y="-28" font-size="30" font-weight="800" fill="#fff" stroke="${INK}" stroke-width="5" paint-order="stroke">z</text>`,
      laughing: `<path d="M-24 -10 q9 -12 18 0 M6 -10 q9 -12 18 0" ${l}/><path d="M-19 5 q19 30 38 0z" fill="#7a1f3d" stroke="${INK}" stroke-width="3.5"/>`,
      scared: `${eyes(13, 0)}<ellipse cx="0" cy="15" rx="8" ry="10" fill="#7a1f3d" stroke="${INK}" stroke-width="3.5"/><path class="sweat" d="M31 -24 q9 13 0 17 q-9 -4 0 -17z" fill="#fff"/>`,
      mischievous: `${tongue}${eyes(11, 2)}<path d="M-27 -19 h24 M3 -25 l23 7" ${l}/><path d="M-17 9 q20 16 36 -6" ${l}/>`,
      angry: `${tongue}${eyes(11, 2)}<path d="M-30 -29 L-5 -17 M30 -29 L5 -17" ${l}/><path d="M-19 17 q19 -15 38 0" ${l}/><path d="M-10 11 l4 9 l4 -10 M2 10 l4 10 l4 -9" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`
    };
    const bite = `<g class="s-bite">${eyes(14, 0)}<ellipse cx="0" cy="17" rx="24" ry="19" fill="#7a1f3d" stroke="${INK}" stroke-width="4"/><path d="M-17 4 l5 12 l6 -13 M6 3 l6 13 l5 -12" fill="#fff" stroke="${INK}" stroke-width="2.5"/></g>`;
    return `<g class="s-idle">${idle[mood]}</g>${bite}`;
  }

  class Board {
    constructor(host) {
      this.tokens = new Map();
      this.snakes = new Map();
      this.root = svg('svg', { viewBox: '-6 -6 1012 1102', class: 'board', role: 'img', 'aria-label': 'Snakes and ladders board, squares 1 to 100' }, host);
      this.host = host;
      this.drawTiles();
      this.under = svg('g', { class: 'chaos' }, this.root);
      this.drawSpecialSquares();
      this.drawLadders();
      this.drawSnakes();
      this.badges = svg('g', { class: 'chaos' }, this.root);
      this.drawBadges();
      this.root.appendChild(this.numbers);
      this.halo = svg('ellipse', { class: 'halo', rx: 46, ry: 20, visibility: 'hidden' }, this.root);
      this.tokenLayer = svg('g', {}, this.root);
      this.fxLayer = svg('g', { class: 'fx-layer' }, this.root);
    }

    drawTiles() {
      svg('rect', { x: -6, y: -6, width: 1012, height: 1012, rx: 22, fill: INK }, this.root);
      for (let n = 1; n <= 100; n++) {
        const c = cell(n);
        const col = (c.x - 50) / 100, row = (c.y - 50) / 100;
        const ladder = SL.LADDERS[n], snake = SL.SNAKES[n];
        svg('rect', { x: c.x - 48.5, y: c.y - 48.5, width: 97, height: 97, rx: 12, fill: n === 100 ? '#ffc531' : TILES[(col + 2 * row) % 4] }, this.root);
        if (ladder || snake) {
          svg('rect', { x: c.x - 44, y: c.y - 44, width: 88, height: 88, rx: 10, fill: 'none', stroke: ladder ? '#0a8f4c' : '#c9184a', 'stroke-width': 6, 'stroke-dasharray': '14 9' }, this.root);
        }
        if (n === 100) svg('text', { x: c.x, y: c.y + 36, 'text-anchor': 'middle', 'font-size': 52 }, this.root).textContent = '🏆';
      }
      const numbers = svg('g', { class: 'numbers' }, this.root);
      for (let n = 1; n <= 100; n++) {
        const c = cell(n);
        svg('text', { x: c.x - 39, y: c.y - 19 }, numbers).textContent = n;
      }
      this.numbers = numbers;
      svg('rect', { x: -6, y: 1008, width: 1012, height: 82, rx: 22, fill: '#fff6dc', stroke: INK, 'stroke-width': 6 }, this.root);
      svg('text', { x: 985, y: 1061, 'text-anchor': 'end', class: 'start-label' }, this.root).textContent = 'Start here · roll to jump on';
    }

    drawSpecialSquares() {
      const tint = (n, color) => {
        const c = cell(n);
        svg('rect', { x: c.x - 48.5, y: c.y - 48.5, width: 97, height: 97, rx: 12, fill: color }, this.under);
        svg('rect', { class: 'glow', x: c.x - 43, y: c.y - 43, width: 86, height: 86, rx: 10, fill: 'none', stroke: '#fff', 'stroke-width': 6 }, this.under);
      };
      for (const n in SL.TILES) tint(+n, SL.TILE_INFO[SL.TILES[n]].color);
      Object.entries(SL.PORTALS).forEach(([from, to], i) => {
        const color = PORTAL_COLORS[i % PORTAL_COLORS.length];
        const a = cell(+from), b = cell(to);
        tint(+from, color);
        tint(to, '#fff');
        /* a dotted arc shows which two squares are twins */
        const bend = (i % 2 ? -1 : 1) * 90;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const mx = (a.x + b.x) / 2 - ((b.y - a.y) / len) * bend, my = (a.y + b.y) / 2 + ((b.x - a.x) / len) * bend;
        const d = `M${a.x} ${a.y} Q${mx} ${my} ${b.x} ${b.y}`;
        svg('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': 13, 'stroke-linecap': 'round', opacity: 0.8 }, this.under);
        svg('path', { class: 'link', d, fill: 'none', stroke: color, 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-dasharray': '2 22' }, this.under);
      });
    }

    drawBadges() {
      const badge = (n, icon, color, code, square) => {
        const c = cell(n);
        const g = svg('g', { class: 'badge', transform: `translate(${c.x + 7} ${c.y + 11})` }, this.badges);
        const inner = svg('g', {}, g);
        svg('circle', { r: 31, fill: color, stroke: '#fff', 'stroke-width': 5 }, inner);
        svg('text', { y: 13, 'text-anchor': 'middle', 'font-size': 36 }, inner).textContent = icon;
        g.addEventListener('click', () => this.onTile && this.onTile(code, square));
        return g;
      };
      for (const n in SL.TILES) {
        const info = SL.TILE_INFO[SL.TILES[n]];
        badge(+n, info.icon, info.color, SL.TILES[n], +n);
      }
      Object.entries(SL.PORTALS).forEach(([from, to], i) => {
        const color = PORTAL_COLORS[i % PORTAL_COLORS.length];
        badge(+from, '🌀', color, 'portal', +from).classList.add('portal');
        const c = cell(+from);
        svg('text', { class: 'dest', x: c.x + 46, y: c.y - 22, 'text-anchor': 'end', fill: color }, this.badges).textContent = '→' + to;
        const out = cell(to);
        const ring = svg('g', { transform: `translate(${out.x} ${out.y + 6})` }, this.badges);
        svg('circle', { class: 'link', r: 34, fill: 'none', stroke: color, 'stroke-width': 9, 'stroke-dasharray': '14 8' }, ring);
      });
    }

    setChaos(on) {
      for (const g of [this.under, this.badges]) g.style.display = on ? '' : 'none';
    }

    makeLadder(from, to, parent) {
      const g = svg('g', { class: 'ladders' }, parent);
      const a = cell(from), b = cell(to);
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      const nx = (-dy / len) * 22, ny = (dx / len) * 22;
      const rails = `M${a.x + nx} ${a.y + ny} L${b.x + nx} ${b.y + ny} M${a.x - nx} ${a.y - ny} L${b.x - nx} ${b.y - ny}`;
      let rungs = '';
      const count = Math.max(3, Math.round(len / 40));
      for (let i = 1; i < count; i++) {
        const x = a.x + (dx * i) / count, y = a.y + (dy * i) / count;
        rungs += `M${x + nx} ${y + ny} L${x - nx} ${y - ny}`;
      }
      for (const [d, color, width] of [[rails + rungs, INK, 17], [rungs, '#ffbe55', 8], [rails, '#d98324', 9]]) {
        svg('path', { d, stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', fill: 'none' }, g);
      }
      return g;
    }

    drawLadders() {
      for (const from in SL.LADDERS) this.makeLadder(+from, SL.LADDERS[from], this.root);
    }

    makeSnake(from, to, mood, i) {
      const [skin, belly] = SKINS[mood];
      const curve = snakeCurve(from, to, 2 + (i % 2), 34);
      const { d, pts } = snakeBody(curve);
      const g = svg('g', { class: `snake snake-${mood}` }, this.root);
      svg('path', { d, fill: skin, stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' }, g);
      for (let k = 6; k < 44; k += 5) svg('circle', { cx: pts[k].x, cy: pts[k].y, r: 10 * (1 - k / 48) + 2, fill: belly }, g);
      const headAt = svg('g', { transform: `translate(${pts[0].x} ${pts[0].y})` }, g);
      const head = svg('g', { class: 'head' }, headAt);
      head.style.animationDelay = `${-i * 0.7}s`;
      head.innerHTML = `<ellipse rx="37" ry="33" fill="${skin}" stroke="${INK}" stroke-width="5"/>${snakeFace(mood)}`;
      return { g, curve, mood };
    }

    drawSnakes() {
      Object.keys(SL.SNAKES).forEach((from, i) => {
        const { to, mood } = SL.SNAKES[from];
        this.snakes.set(+from, this.makeSnake(+from, to, mood, i));
      });
    }

    /* Creates or refreshes one token per player. */
    setPlayers(players) {
      const ids = new Set(players.map((p) => p.id));
      for (const [id, t] of this.tokens) if (!ids.has(id)) { t.g.remove(); this.tokens.delete(id); }
      for (const p of players) {
        let t = this.tokens.get(p.id);
        if (!t || t.char !== p.char) {
          if (t) t.g.remove();
          const g = svg('g', { class: 'token' }, this.tokenLayer);
          svg('ellipse', { cy: 40, rx: 36, ry: 13, fill: SL.character(p.char).color, stroke: INK, 'stroke-width': 4 }, g);
          const hop = svg('g', {}, g);
          const art = svg('g', { class: 'ch idle', 'data-face': 'happy' }, hop);
          art.innerHTML = SL.charBody(p.char);
          art.style.animationDelay = `${-Math.random() * 3}s`;
          const mark = svg('text', { class: 'mark', x: 28, y: -30, 'text-anchor': 'middle' }, g);
          t = { g, hop, art, mark, char: p.char, square: p.pos, x: 0, y: 0, scale: 1 };
          this.tokens.set(p.id, t);
        }
        t.square = p.pos;
        t.g.classList.toggle('offline', !p.online);
        t.mark.textContent = p.jail ? '⛓️' : p.skip ? '🍯' : p.golden ? '⭐' : p.shield ? '🛡️' : '';
      }
      this.layout();
      for (const p of players) this.restFace(p.id);
    }

    /* Where a token rests; tokens sharing a square shrink and spread out. */
    spot(id) {
      const t = this.tokens.get(id);
      const same = [...this.tokens].filter(([, o]) => o.square === t.square).map(([k]) => k);
      const i = same.indexOf(id);
      const c = cell(t.square);
      if (t.square === 0) return { x: 55 + i * 95, y: c.y - 8, scale: 0.78 };
      if (same.length === 1) return { x: c.x, y: c.y, scale: 0.98 };
      const off = [[-22, -18], [22, 18], [22, -18], [-22, 18]][i % 4];
      return { x: c.x + off[0], y: c.y + off[1], scale: 0.68 };
    }

    put(t, x, y, scale, lift = 0, tilt = 0) {
      t.x = x; t.y = y; t.scale = scale;
      t.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale})`);
      t.hop.setAttribute('transform', `translate(0 ${-lift.toFixed(1)}) rotate(${tilt.toFixed(1)})`);
    }

    layout() {
      for (const [id, t] of this.tokens) {
        const s = this.spot(id);
        this.put(t, s.x, s.y, s.scale);
      }
      this.placeHalo();
    }

    setActive(id) {
      this.active = id;
      for (const [k, t] of this.tokens) t.g.classList.toggle('active', k === id);
      const t = this.tokens.get(id);
      if (t) this.tokenLayer.appendChild(t.g);
      this.placeHalo();
    }

    placeHalo() {
      const t = this.tokens.get(this.active);
      this.halo.setAttribute('visibility', t ? 'visible' : 'hidden');
      if (!t) return;
      this.halo.setAttribute('cx', t.x);
      this.halo.setAttribute('cy', t.y + 40 * t.scale);
    }

    face(id, face, ms) {
      const t = this.tokens.get(id);
      if (!t) return;
      t.art.setAttribute('data-face', face);
      clearTimeout(t.faceTimer);
      if (ms) t.faceTimer = setTimeout(() => this.restFace(id), ms);
    }

    restFace(id) {
      const t = this.tokens.get(id);
      if (t) t.art.setAttribute('data-face', t.square === 100 ? 'win' : t.square >= 90 ? 'nervous' : 'happy');
    }

    say(id, text, ms = 1900) {
      const t = this.tokens.get(id);
      if (!t) return;
      const g = svg('g', { class: 'bubble' }, this.fxLayer);
      const w = Math.min(560, Array.from(text).length * 21 + 44);
      const x = Math.max(w / 2 + 4, Math.min(996 - w / 2, t.x));
      const y = t.y < 170 ? t.y + 95 : t.y - 88;
      const inner = svg('g', {}, g);
      svg('rect', { x: x - w / 2, y: y - 32, width: w, height: 62, rx: 30, fill: '#fff', stroke: INK, 'stroke-width': 5 }, inner);
      svg('text', { x, y: y + 11, 'text-anchor': 'middle' }, inner).textContent = text;
      setTimeout(() => g.remove(), ms);
    }

    particles(x, y, colors, count = 14) {
      if (document.hidden || reducedMotion()) return;
      const bits = [];
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        bits.push({ el: svg('circle', { r: 7 + Math.random() * 7, fill: colors[i % colors.length] }, this.fxLayer), dx: Math.cos(a), dy: Math.sin(a), d: 60 + Math.random() * 80 });
      }
      tween(700, (k) => {
        for (const b of bits) {
          b.el.setAttribute('cx', x + b.dx * b.d * k);
          b.el.setAttribute('cy', y + b.dy * b.d * k + 70 * k * k);
          b.el.setAttribute('opacity', 1 - k);
        }
      }).then(() => bits.forEach((b) => b.el.remove()));
    }

    shake() {
      if (reducedMotion()) return;
      this.host.classList.remove('shake');
      void this.host.offsetWidth;
      this.host.classList.add('shake');
      setTimeout(() => this.host.classList.remove('shake'), 500);
    }

    async hopTo(id, square, onStep, ms = SL.TIMING.step) {
      const t = this.tokens.get(id);
      const from = { x: t.x, y: t.y, scale: t.scale };
      const c = cell(square);
      this.tokenLayer.appendChild(t.g);
      await tween(ms, (k) => {
        this.put(t, from.x + (c.x - from.x) * k, from.y + (c.y - from.y) * k, from.scale + (0.98 - from.scale) * k, Math.sin(k * Math.PI) * 42);
        this.placeHalo();
      });
      t.square = square;
      if (onStep) onStep();
    }

    async land(id) {
      const t = this.tokens.get(id);
      const s = this.spot(id);
      const from = { x: t.x, y: t.y, scale: t.scale };
      await tween(SL.TIMING.land, (k) => {
        const squash = Math.sin(k * Math.PI);
        this.put(t, from.x + (s.x - from.x) * k, from.y + (s.y - from.y) * k, from.scale + (s.scale - from.scale) * k, squash * 16);
      });
      this.layout();
    }

    async climb(id, from, to) {
      const t = this.tokens.get(id);
      const a = cell(from), b = cell(to);
      this.particles(a.x, a.y, ['#ffd21f', '#35b34a', '#fff']);
      await tween(SL.TIMING.ladder, (k) => {
        const step = Math.sin(k * Math.PI * 14);
        this.put(t, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, 0.98, Math.abs(step) * 12, step * 9);
        this.placeHalo();
      });
      t.square = to;
      this.particles(b.x, b.y, ['#ffd21f', '#ff5d8f', '#2f80ed'], 18);
      await this.land(id);
    }

    async slide(id, from, to, snake = this.snakes.get(from)) {
      const t = this.tokens.get(id);
      this.root.appendChild(snake.g);
      this.root.appendChild(this.tokenLayer);
      this.root.appendChild(this.fxLayer);
      snake.g.classList.add('biting');
      this.shake();
      await tween(SL.TIMING.bite, (k) => {
        const a = cell(from);
        this.put(t, a.x, a.y, 0.98 - 0.4 * k, 0, Math.sin(k * 20) * 18);
      });
      await tween(SL.TIMING.snake, (k) => {
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const p = snake.curve(e);
        this.put(t, p.x, p.y, 0.62, 0, Math.sin(k * 26) * 25);
        this.placeHalo();
      });
      snake.g.classList.remove('biting');
      t.square = to;
      const b = cell(to);
      this.particles(b.x, b.y, ['#c9184a', '#ffbe55', '#fff']);
      await this.land(id);
    }

    /* Short forced moves (lucky, unlucky, everyone) hop square by square, either way. */
    async walk(id, from, to, onStep) {
      const dir = to > from ? 1 : -1;
      const ms = Math.min(SL.TIMING.step, 700 / Math.abs(to - from));
      for (let s = from + dir; s !== to + dir; s += dir) await this.hopTo(id, s, onStep, ms);
      await this.land(id);
    }

    swirl(at, color) {
      const g = svg('g', { transform: `translate(${at.x} ${at.y})` }, this.fxLayer);
      const ring = svg('g', {}, g);
      for (const [r, c, dash] of [[58, color, '30 18'], [40, '#fff', '18 14'], [22, color, '10 9']]) {
        svg('circle', { r, fill: 'none', stroke: c, 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-dasharray': dash }, ring);
      }
      tween(SL.TIMING.portal, (k) => {
        ring.setAttribute('transform', `rotate(${k * 720}) scale(${Math.sin(k * Math.PI) * 1.25})`);
      }).then(() => g.remove());
    }

    /* Spin into one portal, pop out of the other. */
    async portal(id, from, to) {
      const t = this.tokens.get(id);
      const a = cell(from), b = cell(to);
      this.tokenLayer.appendChild(t.g);
      this.swirl(a, '#7b2cbf');
      await tween(SL.TIMING.portal * 0.45, (k) => this.put(t, a.x, a.y, Math.max(0.02, 0.98 * (1 - k)), 0, k * 720));
      this.particles(a.x, a.y, ['#7b2cbf', '#ff006e', '#fff'], 16);
      this.swirl(b, '#00b4d8');
      await tween(SL.TIMING.portal * 0.45, (k) => {
        this.put(t, b.x, b.y, Math.max(0.02, 0.98 * k), 0, (1 - k) * -720);
        this.placeHalo();
      });
      t.square = to;
      this.particles(b.x, b.y, ['#00b4d8', '#ffd21f', '#fff'], 18);
      await this.land(id);
    }

    /* Both players fly past each other. */
    async warp(moves) {
      const flights = moves.map((m, i) => ({ t: this.tokens.get(m.id), a: cell(m.from), b: cell(m.to), to: m.to, side: i ? -1 : 1 })).filter((f) => f.t);
      await tween(SL.TIMING.warp, (k) => {
        for (const f of flights) {
          const e = k * k * (3 - 2 * k);
          this.put(f.t, f.a.x + (f.b.x - f.a.x) * e, f.a.y + (f.b.y - f.a.y) * e, 0.98, Math.sin(k * Math.PI) * 130 * f.side, k * 360 * f.side);
        }
        this.placeHalo();
      });
      flights.forEach((f) => { f.t.square = f.to; this.particles(f.b.x, f.b.y, ['#ff4d8d', '#fff'], 10); });
      this.layout();
    }

    /* A temporary snake or ladder appears, is used once and fades away. */
    async surprise(id, from, to, kind) {
      const temp = kind === 'surprise-snake' ? this.makeSnake(from, to, from % 2 ? 'angry' : 'mischievous', from) : { g: this.makeLadder(from, to, this.root) };
      temp.g.classList.add('temp');
      this.root.appendChild(this.tokenLayer);
      this.root.appendChild(this.fxLayer);
      this.particles(cell(from).x, cell(from).y, ['#fff', '#ffd21f'], 14);
      await tween(350, (k) => temp.g.setAttribute('opacity', k));
      if (kind === 'surprise-snake') await this.slide(id, from, to, temp);
      else await this.climb(id, from, to);
      await tween(350, (k) => temp.g.setAttribute('opacity', 1 - k));
      temp.g.remove();
    }
  }

  SL.Board = Board;
  SL.boardCell = cell;
  SL.tween = tween;
})();
