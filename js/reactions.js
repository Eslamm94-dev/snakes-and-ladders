/* Full-screen emoji bombs and shouts. The layer never blocks taps. */
(function () {
  const SL = window.SL;
  const MAX_LIVE = 70;
  const PATTERNS = ['rise', 'fly', 'bounce', 'boom', 'rain'];
  let layer = null;
  let live = 0;
  let turn = 0;

  const rand = (a, b) => a + Math.random() * (b - a);
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function add(cls, text, style, frames, options) {
    if (live >= MAX_LIVE || document.hidden) return;
    const el = document.createElement('div');
    el.className = cls;
    el.textContent = text;
    Object.assign(el.style, style);
    layer.appendChild(el);
    live++;
    const anim = el.animate(frames, Object.assign({ fill: 'both', easing: 'ease-out' }, options));
    let gone = false;
    const remove = () => { if (!gone) { gone = true; el.remove(); live--; } };
    anim.onfinish = remove;
    setTimeout(remove, options.duration + (options.delay || 0) + 500);
  }

  function sender(who) {
    add('fx-who', who.name, { borderColor: who.color }, [
      { opacity: 0, transform: 'translate(-50%,-10px)' },
      { opacity: 1, transform: 'translate(-50%,0)', offset: 0.15 },
      { opacity: 1, transform: 'translate(-50%,0)', offset: 0.8 },
      { opacity: 0, transform: 'translate(-50%,0)' }
    ], { duration: 1800 });
  }

  function emoji(index, who) {
    const e = SL.EMOJIS[index];
    if (!e || !layer) return;
    sender(who);
    const w = window.innerWidth, h = window.innerHeight;
    const size = Math.min(150, Math.max(64, w * 0.2));
    const at = (x, y, s = 1, r = 0) => `translate(${x}px, ${y}px) scale(${s}) rotate(${r}deg)`;
    const base = (s = size) => ({ fontSize: s + 'px', left: '0', top: '0' });

    if (reduced()) {
      add('fx-emoji', e, base(), [{ opacity: 0, transform: at(w / 2 - size / 2, h / 3) }, { opacity: 1, transform: at(w / 2 - size / 2, h / 3), offset: 0.3 }, { opacity: 0, transform: at(w / 2 - size / 2, h / 3) }], { duration: 1600 });
      return;
    }
    const pattern = PATTERNS[turn++ % PATTERNS.length];
    if (pattern === 'rise') {
      for (let i = 0; i < 10; i++) {
        const x = rand(0, w - size), drift = rand(-80, 80);
        add('fx-emoji', e, base(size * rand(0.5, 1.1)), [
          { opacity: 0, transform: at(x, h, 0.5) },
          { opacity: 1, transform: at(x + drift, h * 0.55, 1.1, rand(-30, 30)), offset: 0.35 },
          { opacity: 0, transform: at(x - drift, -size, 1, rand(-60, 60)) }
        ], { duration: rand(1800, 2600), delay: i * 70 });
      }
    } else if (pattern === 'fly') {
      for (let i = 0; i < 7; i++) {
        const dir = i % 2 ? 1 : -1, y = rand(0, h - size);
        add('fx-emoji', e, base(size * rand(0.6, 1.2)), [
          { transform: at(dir > 0 ? -size * 1.5 : w + size, y, 1, 0) },
          { transform: at(dir > 0 ? w + size : -size * 1.5, y + rand(-200, 200), 1, dir * 720) }
        ], { duration: rand(1300, 2100), delay: i * 110, easing: 'linear' });
      }
    } else if (pattern === 'bounce') {
      for (let i = 0; i < 6; i++) {
        const x = rand(0, w - size), dx = rand(-120, 120), floor = h - size * 1.3;
        add('fx-emoji', e, base(), [
          { transform: at(x, -size), easing: 'ease-in' },
          { transform: at(x + dx * 0.3, floor, 1.15, -15), offset: 0.3 },
          { transform: at(x + dx * 0.5, floor - h * 0.35, 1, 10), offset: 0.5, easing: 'ease-in' },
          { transform: at(x + dx * 0.7, floor, 1.1, -8), offset: 0.7 },
          { transform: at(x + dx * 0.85, floor - h * 0.14, 1, 5), offset: 0.83, easing: 'ease-in' },
          { opacity: 0, transform: at(x + dx, h + size) }
        ], { duration: 2400, delay: i * 90, easing: 'ease-out' });
      }
    } else if (pattern === 'boom') {
      const big = Math.min(w, h) * 0.6;
      add('fx-emoji', e, base(big), [
        { opacity: 0, transform: at((w - big) / 2, (h - big) / 2, 0.1, -180) },
        { opacity: 1, transform: at((w - big) / 2, (h - big) / 2, 1.2, 10), offset: 0.3 },
        { transform: at((w - big) / 2, (h - big) / 2, 0.85, -8), offset: 0.55 },
        { opacity: 0.95, transform: at((w - big) / 2, (h - big) / 2, 1.05, 4), offset: 0.75 },
        { opacity: 0, transform: at((w - big) / 2, (h - big) / 2, 2, 0) }
      ], { duration: 1700 });
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        add('fx-emoji', e, base(size * 0.5), [
          { opacity: 1, transform: at(w / 2, h / 2, 0.4) },
          { opacity: 0, transform: at(w / 2 + Math.cos(a) * w * 0.5, h / 2 + Math.sin(a) * h * 0.4, 1.3, 360) }
        ], { duration: 1300, delay: 350 });
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const x = rand(0, w - size * 0.6);
        add('fx-emoji', e, base(size * rand(0.35, 0.75)), [
          { transform: at(x, -size, 1, 0) },
          { opacity: 0.9, transform: at(x + rand(-60, 60), h + size, 1, rand(-360, 360)) }
        ], { duration: rand(1500, 2400), delay: i * 60, easing: 'ease-in' });
      }
    }
  }

  function shout(index, who) {
    const text = SL.SHOUTS[index];
    if (!text || !layer) return;
    sender(who);
    const y = rand(28, 52), tilt = rand(-10, 10);
    const t = (s, r) => `translate(-50%,-50%) scale(${s}) rotate(${r}deg)`;
    add('fx-shout', text, { top: y + '%', color: who.color }, reduced()
      ? [{ opacity: 0, transform: t(1, 0) }, { opacity: 1, transform: t(1, 0), offset: 0.2 }, { opacity: 0, transform: t(1, 0) }]
      : [
        { opacity: 0, transform: t(4, tilt * 3) },
        { opacity: 1, transform: t(1, tilt), offset: 0.18 },
        { transform: t(1.15, -tilt), offset: 0.3 },
        { opacity: 1, transform: t(1, tilt), offset: 0.75 },
        { opacity: 0, transform: t(0.5, tilt) }
      ], { duration: 1700 });
  }

  SL.reactions = { init: (el) => { layer = el; }, emoji, shout };
})();
