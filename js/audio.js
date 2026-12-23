/*
 * All sound is synthesized with the Web Audio API: no audio files, nothing to license.
 * The music is an original loop with a darbuka-style "maqsum" beat.
 */
(function () {
  const SL = window.SL;
  const KEY = 'snl-audio';
  const prefs = { music: true, sfx: true, musicVol: 0.35, sfxVol: 0.8 };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k in prefs) if (typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  } catch (e) { /* storage unavailable */ }

  let ctx = null, sfxGain = null, musicGain = null, noiseBuffer = null, timer = null, step = 0, nextTime = 0;

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      sfxGain = ctx.createGain();
      musicGain = ctx.createGain();
      sfxGain.connect(ctx.destination);
      musicGain.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      apply();
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
  }

  function apply() {
    if (!ctx) return;
    sfxGain.gain.value = prefs.sfx ? prefs.sfxVol * 0.6 : 0;
    musicGain.gain.value = prefs.music ? prefs.musicVol * 0.35 : 0;
    if (prefs.music && !timer) {
      nextTime = ctx.currentTime + 0.1;
      timer = setInterval(schedule, 100);
    } else if (!prefs.music && timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function set(key, value) {
    prefs[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ }
    unlock();
    apply();
  }

  function tone(freq, at, dur, { type = 'sine', vol = 0.3, to = null, out = sfxGain } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + dur + 0.03);
  }

  function noise(at, dur, { vol = 0.3, freq = 2000, q = 1, to = null, out = sfxGain } = {}) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer;
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq, at);
    if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur);
    f.Q.value = q;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(out);
    s.start(at, Math.random() * 0.5);
    s.stop(at + dur + 0.02);
  }

  const seq = (notes, t, gap, dur, opts) => notes.forEach((n, i) => tone(n, t + i * gap, dur, opts));

  const SOUNDS = {
    click: (t) => tone(520, t, 0.07, { type: 'triangle', vol: 0.2, to: 760 }),
    dice: (t) => { for (let i = 0; i < 9; i++) noise(t + i * 0.075 + Math.random() * 0.025, 0.045, { vol: 0.5 - i * 0.03, freq: 1400 + Math.random() * 2200, q: 3 }); tone(180, t + 0.82, 0.12, { vol: 0.5, to: 90 }); },
    step: (t) => tone(300 + Math.random() * 120, t, 0.09, { type: 'triangle', vol: 0.25, to: 180 }),
    ladder: (t) => seq([392, 440, 523, 587, 659, 784, 880, 1047], t, 0.11, 0.16, { type: 'square', vol: 0.1 }),
    'snake-laughing': (t) => { slideWhistle(t); for (let i = 0; i < 6; i++) tone(600 - i * 40, t + 0.5 + i * 0.14, 0.1, { type: 'sawtooth', vol: 0.12, to: 420 - i * 30 }); },
    'snake-angry': (t) => { slideWhistle(t); tone(110, t + 0.2, 1.1, { type: 'sawtooth', vol: 0.22, to: 60 }); noise(t, 0.9, { vol: 0.25, freq: 5000, q: 2 }); },
    'snake-sleepy': (t) => { slideWhistle(t); tone(330, t + 0.3, 0.55, { vol: 0.25, to: 440 }); tone(440, t + 0.85, 0.7, { vol: 0.2, to: 180 }); },
    'snake-scared': (t) => { slideWhistle(t); for (let i = 0; i < 10; i++) tone(i % 2 ? 1100 : 900, t + 0.2 + i * 0.07, 0.07, { type: 'triangle', vol: 0.14 }); },
    'snake-mischievous': (t) => { slideWhistle(t); seq([622, 587, 554, 523, 494], t + 0.4, 0.16, 0.14, { type: 'square', vol: 0.1 }); },
    join: (t) => seq([523, 659, 784], t, 0.09, 0.18, { type: 'triangle', vol: 0.3 }),
    leave: (t) => seq([659, 494, 330], t, 0.11, 0.2, { type: 'triangle', vol: 0.3 }),
    chat: (t) => seq([880, 1175], t, 0.08, 0.14, { vol: 0.2 }),
    emoji: (t) => { tone(250 + Math.random() * 250, t, 0.16, { vol: 0.35, to: 900 + Math.random() * 500 }); noise(t + 0.13, 0.08, { vol: 0.2, freq: 3000 }); },
    shout: (t) => { tone(160, t, 0.25, { type: 'sawtooth', vol: 0.25, to: 70 }); seq([523, 784], t + 0.05, 0.1, 0.25, { type: 'square', vol: 0.12 }); },
    turn: (t) => seq([784, 1047], t, 0.12, 0.22, { type: 'triangle', vol: 0.25 }),
    event: (t) => { for (let i = 0; i < 10; i++) noise(t + i * 0.045, 0.04, { vol: 0.12 + i * 0.02, freq: 900 + i * 60, q: 2 }); seq([587, 740, 880, 1175], t + 0.48, 0.08, 0.3, { type: 'square', vol: 0.12 }); },
    good: (t) => seq([659, 831, 988, 1319], t, 0.08, 0.18, { type: 'triangle', vol: 0.28 }),
    bad: (t) => { tone(300, t, 0.25, { type: 'sawtooth', vol: 0.18, to: 180 }); tone(220, t + 0.25, 0.5, { type: 'sawtooth', vol: 0.18, to: 90 }); },
    portal: (t) => { for (let i = 0; i < 12; i++) tone(300 + i * 110, t + i * 0.05, 0.12, { vol: 0.14 }); tone(1600, t + 0.6, 0.55, { vol: 0.2, to: 220 }); noise(t, 1.1, { vol: 0.12, freq: 400, to: 5000, q: 6 }); },
    shield: (t) => { tone(1245, t, 0.5, { type: 'triangle', vol: 0.3 }); tone(1867, t, 0.35, { vol: 0.16 }); noise(t, 0.08, { vol: 0.3, freq: 6000 }); },
    jail: (t) => { [0, 0.22].forEach((d) => { noise(t + d, 0.14, { vol: 0.5, freq: 2200, q: 8 }); tone(196, t + d, 0.3, { type: 'square', vol: 0.14, to: 150 }); }); },
    sticky: (t) => { tone(420, t, 0.6, { vol: 0.35, to: 70 }); tone(120, t + 0.45, 0.4, { vol: 0.3, to: 300 }); },
    swap: (t) => { tone(300, t, 0.35, { type: 'triangle', vol: 0.25, to: 900 }); tone(900, t + 0.3, 0.35, { type: 'triangle', vol: 0.25, to: 300 }); },
    golden: (t) => { seq([1047, 1319, 1568, 2093, 2637], t, 0.07, 0.35, { vol: 0.18 }); noise(t + 0.3, 0.6, { vol: 0.08, freq: 8000, q: 4 }); },
    freeze: (t) => { for (let i = 0; i < 8; i++) tone(2400 - i * 200, t + i * 0.06, 0.15, { type: 'triangle', vol: 0.14 }); },
    lucky: (t) => seq([784, 988, 1175, 1568], t, 0.07, 0.2, { type: 'triangle', vol: 0.25 }),
    fail: (t) => { [311, 294, 277].forEach((f, i) => tone(f, t + i * 0.28, 0.26, { type: 'sawtooth', vol: 0.16, to: f * 0.96 })); tone(262, t + 0.84, 0.6, { type: 'sawtooth', vol: 0.16, to: 220 }); },
    win: (t) => {
      seq([523, 523, 523, 659, 784, 659, 784, 1047], t, 0.14, 0.2, { type: 'square', vol: 0.14 });
      [523, 659, 784].forEach((f) => tone(f, t + 1.15, 1.1, { type: 'triangle', vol: 0.2 }));
      for (let i = 0; i < 24; i++) noise(t + 1.15 + i * 0.05, 0.05, { vol: 0.18, freq: 4000 + Math.random() * 3000 });
    }
  };
  function slideWhistle(t) { tone(1200, t, 1.3, { vol: 0.22, to: 160 }); }

  function play(name) {
    if (!ctx || !prefs.sfx || ctx.state !== 'running' || !SOUNDS[name]) return;
    SOUNDS[name](ctx.currentTime + 0.01);
  }

  /* 8 bars of eighth notes in D hijaz. 0 is a rest. */
  const N = { D4: 293.66, Eb4: 311.13, Fs4: 369.99, G4: 392, A4: 440, Bb4: 466.16, C5: 523.25, D5: 587.33 };
  const MELODY = (
    'D4 0 Fs4 G4 A4 0 A4 0 ' + 'Bb4 A4 G4 Fs4 G4 0 A4 0 ' + 'D4 0 Fs4 G4 A4 0 D5 0 ' + 'C5 Bb4 A4 G4 A4 0 0 0 ' +
    'D5 0 D5 C5 Bb4 0 C5 0 ' + 'Bb4 0 Bb4 A4 G4 0 Bb4 0 ' + 'A4 G4 Fs4 Eb4 Fs4 0 G4 0 ' + 'Fs4 Eb4 D4 0 D4 0 0 0'
  ).split(' ').map((n) => N[n] || 0);
  const BASS = [146.83, 196, 146.83, 196, 196, 196, 155.56, 146.83];
  const BEAT = ['D', 'T', '', 'T', 'D', '', 'T', ''];
  const EIGHTH = 60 / 108 / 2;

  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.35) {
      const i = step % MELODY.length, bar = Math.floor(i / 8), inBar = i % 8;
      if (MELODY[i]) tone(MELODY[i], nextTime, 0.24, { type: 'triangle', vol: 0.32, out: musicGain });
      if (inBar === 0 || inBar === 4) tone(BASS[bar], nextTime, 0.4, { vol: 0.45, out: musicGain });
      if (BEAT[inBar] === 'D') tone(130, nextTime, 0.16, { vol: 0.5, to: 55, out: musicGain });
      if (BEAT[inBar] === 'T') noise(nextTime, 0.05, { vol: 0.22, freq: 3200, q: 2, out: musicGain });
      nextTime += EIGHTH;
      step++;
    }
  }

  ['pointerdown', 'keydown', 'touchend'].forEach((e) => window.addEventListener(e, unlock, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  });

  SL.audio = { prefs, set, play, unlock, get running() { return !!ctx && ctx.state === 'running'; } };
})();
