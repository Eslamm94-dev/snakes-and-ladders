/* Rules tests. Run with:  node tests/game.test.js  (Node is only needed for testing, not for playing.) */
const assert = require('assert');
const SL = require('../js/game.js');
const R = SL.rules;

/* chaos = false gives the classic rules; the chaos tests switch it on. */
function game(n = 2, chaos = false) {
  const s = R.createState();
  s.chaos = chaos;
  for (let i = 0; i < n; i++) R.addPlayer(s, { name: 'P' + (i + 1), char: 'zizo' });
  s.players.forEach((p) => R.setReady(s, p.id, true));
  assert(R.startGame(s));
  return s;
}
const calm = { rng: () => 0.999, settings: { EVENT_CHANCE: 0 } };
/* Put player 1 just before a square and roll them onto it. */
function landOn(square, { n = 3, rng = () => 0, before } = {}) {
  const s = game(n, true);
  s.players[0].pos = square - 1;
  s.players[1].pos = 45; if (n > 2) s.players[2].pos = 12;
  if (before) before(s);
  const ev = R.move(s, 'p1', 1, { rng, settings: { EVENT_CHANCE: 0 } });
  return { s, ev, me: s.players[0], codes: ev.steps.map((x) => x.kind + ':' + x.code) };
}
function eventOnMystery(code, { n = 3, extra = 0, before } = {}) {
  const s = game(n, true);
  s.players[0].pos = 36; s.players[1].pos = 45; if (n > 2) s.players[2].pos = 12;
  if (before) before(s);
  const eligible = SL.EVENTS.filter((c) => !(c === 'reverseorder' && n < 3));
  let first = true;
  const rng = () => { if (first) { first = false; return (eligible.indexOf(code) + 0.5) / eligible.length; } return extra; };
  const weights = Object.fromEntries(SL.EVENTS.map((c) => [c, 1]));
  const ev = R.move(s, 'p1', 1, { rng, settings: { WEIGHTS: weights, EVENT_CHANCE: 0 } });
  return { s, ev, me: s.players[0], step: ev.steps.find((x) => x.kind === 'event') };
}

const tests = {
  'seats are limited to 4, with unique characters and names': () => {
    const s = R.createState();
    const added = [1, 2, 3, 4, 5].map(() => R.addPlayer(s, { name: 'Sam', char: 'lulu' }));
    assert.strictEqual(added[4], null);
    assert.strictEqual(new Set(s.players.map((p) => p.char)).size, 4);
    assert.strictEqual(new Set(s.players.map((p) => p.name)).size, 4);
  },
  'cannot start with fewer than two ready players': () => {
    const s = R.createState();
    R.addPlayer(s, { name: 'a' }); R.addPlayer(s, { name: 'b' });
    R.setReady(s, 'p1', true);
    assert(!R.startGame(s));
  },
  'no rolling out of turn or with an impossible die': () => {
    const s = game();
    assert.strictEqual(R.move(s, 'p2', 3), null);
    for (const bad of [0, 7, 2.5, '3']) assert.strictEqual(R.move(s, 'p1', bad), null);
    assert(R.move(s, 'p1', 3));
    assert.strictEqual(R.move(s, 'p1', 3), null, 'duplicate roll');
  },
  'ladders go up and snakes go down': () => {
    const s = game();
    let ev = R.move(s, 'p1', 4);
    assert.deepStrictEqual([ev.landed, ev.to, ev.steps[0].kind], [4, 25, 'ladder']);
    s.turn = 'p2'; s.players[1].pos = 24;
    ev = R.move(s, 'p2', 3);
    assert.deepStrictEqual([ev.landed, ev.to, ev.steps[0].kind], [27, 5, 'snake']);
  },
  'exact roll needed to finish': () => {
    const s = game();
    s.players[0].pos = 98;
    let ev = R.move(s, 'p1', 5);
    assert(ev.overshoot); assert.strictEqual(s.players[0].pos, 98); assert.strictEqual(s.turn, 'p2');
    s.turn = 'p1';
    ev = R.move(s, 'p1', 2);
    assert(ev.win); assert.strictEqual(s.phase, 'over'); assert.strictEqual(s.winner, 'p1');
    assert.strictEqual(R.move(s, 'p2', 1), null, 'nothing moves after a win');
  },
  'rematch resets positions and lets someone else start': () => {
    const s = game();
    s.players[0].pos = 99; R.move(s, 'p1', 1);
    assert(R.startGame(s));
    assert(s.players.every((p) => p.pos === 0));
    assert.strictEqual(s.turn, 'p2');
  },
  'overtaking is detected': () => {
    const s = game();
    s.players[0].pos = 10; s.players[1].pos = 12;
    assert.deepStrictEqual(R.move(s, 'p1', 6).overtaken, ['p2']);
  },
  'leaving passes the turn, and one player left goes back to the lobby': () => {
    const s = game(3);
    R.removePlayer(s, 'p1');
    assert.strictEqual(s.turn, 'p2');
    R.removePlayer(s, 'p3');
    assert.strictEqual(s.phase, 'lobby');
  },
  'board layout has no chained or overlapping jumps': () => {
    const ends = [];
    for (const [a, b] of Object.entries(SL.LADDERS)) { assert(b > +a); ends.push(+a, b); }
    for (const [a, v] of Object.entries(SL.SNAKES)) { assert(v.to < +a); ends.push(+a, v.to); }
    assert.strictEqual(new Set(ends).size, ends.length);
    assert(!ends.includes(100));
  },
  'text is cleaned and limited': () => {
    assert.strictEqual(SL.cleanText('  a\u202e\u0000b\n c  ', 10), 'a b c');
    assert.strictEqual(SL.cleanText('😂😂😂', 2), '😂😂');
    assert.strictEqual(SL.cleanText(42, 5), '');
  },
  '2000 random games all finish with a legal winner': () => {
    for (let g = 0; g < 2000; g++) {
      const s = game(2 + (g % 3));
      let n = 0;
      while (s.phase === 'playing') { assert(R.move(s, s.turn, 1 + Math.floor(Math.random() * 6))); assert(++n < 5000); }
      assert.strictEqual(R.getPlayer(s, s.winner).pos, 100);
    }
  }
,
  'special squares never overlap snakes, ladders or portals': () => {
    const jumpEnds = [...Object.entries(SL.LADDERS).flatMap(([a, b]) => [+a, b]), ...Object.entries(SL.SNAKES).flatMap(([a, v]) => [+a, v.to])];
    const all = [...jumpEnds, ...Object.keys(SL.TILES).map(Number), ...Object.entries(SL.PORTALS).flatMap(([a, b]) => [+a, b])];
    assert.strictEqual(new Set(all).size, all.length);
    assert(all.every((n) => n > 3 && n < 100));
  },
  'classic mode ignores tiles, portals and events': () => {
    for (const square of [6, 8, 37, 51]) {
      const s = game(2, false);
      s.players[0].pos = square - 1;
      const ev = R.move(s, 'p1', 1, { rng: () => 0 });
      assert.deepStrictEqual([ev.steps.length, ev.to], [0, square]);
    }
  },
  'lucky, unlucky and reverse tiles move the player': () => {
    assert.strictEqual(landOn(6).me.pos, 9);
    assert.strictEqual(landOn(17).me.pos, 14);
    assert.strictEqual(landOn(60).me.pos, 55);
  },
  'bonus roll keeps the turn, at most twice in a row': () => {
    const { s, ev } = landOn(20);
    assert.deepStrictEqual([ev.again, s.turn], [true, 'p1']);
    s.players[0].pos = 75; assert(R.move(s, 'p1', 1, calm).again);
    s.players[0].pos = 19; assert(!R.move(s, 'p1', 1, calm).again);
    assert.strictEqual(s.turn, 'p2');
  },
  'golden tile gives a bonus roll of 4 to 6': () => {
    const { s, me } = landOn(98);
    assert(me.golden && s.turn === 'p1');
    for (const r of [0, 0.5, 0.999]) assert([4, 5, 6].includes(R.dieFor(s, 'p1', () => r)));
    assert.strictEqual(R.dieFor(s, 'p2', () => 0), 1);
  },
  'sticky trap skips exactly one turn': () => {
    const { s } = landOn(40, { n: 2 });
    let ev = R.move(s, 'p2', 2, calm);
    assert.deepStrictEqual([ev.skipped, s.turn], [['p1'], 'p2']);
    ev = R.move(s, 'p2', 2, calm);
    assert.strictEqual(s.turn, 'p1');
  },
  'jail: a 6 frees at once, otherwise the third try releases': () => {
    let { s, me } = landOn(51, { n: 2 });
    assert.strictEqual(me.jail, 3);
    R.move(s, 'p2', 2, calm);
    let ev = R.move(s, 'p1', 6, calm);
    assert.deepStrictEqual([ev.jail, me.jail, ev.path.length], ['six', 0, 6]);
    ({ s, me } = landOn(51, { n: 2 }));
    const seen = [];
    for (let i = 0; i < 3; i++) { R.move(s, 'p2', 2, calm); ev = R.move(s, 'p1', 2, calm); seen.push(ev.jail); }
    assert.deepStrictEqual(seen, ['stuck', 'stuck', 'served']);
    assert.strictEqual(me.pos, 53);
  },
  'shield blocks the next harm once, including a board snake': () => {
    let { s, me } = landOn(28);
    assert(me.shield);
    s.turn = 'p1'; me.pos = 42;
    let ev = R.move(s, 'p1', 1, calm);
    assert.deepStrictEqual([me.pos, me.shield, ev.steps[0].kind], [43, false, 'shield']);
    ({ me } = landOn(40, { before: (st) => { st.players[0].shield = true; } }));
    assert.deepStrictEqual([me.skip, me.shield], [0, false]);
    ({ me } = landOn(91, { before: (st) => { st.players[0].shield = true; } }));
    assert.strictEqual(me.pos, 91, 'backward portal blocked');
  },
  'portals move to the paired square': () => {
    for (const [a, b] of Object.entries(SL.PORTALS)) assert.strictEqual(landOn(+a).me.pos, b);
  },
  'teleport trap lands on an ordinary lower square; snake trap goes back 8 to 15': () => {
    for (const r of [0, 0.3, 0.7, 0.999]) {
      const t = landOn(55, { rng: () => r });
      assert(t.me.pos < 55 && t.me.pos >= 30 && !SL.TILES[t.me.pos] && !SL.PORTALS[t.me.pos]);
      const k = landOn(96, { rng: () => r });
      assert(k.ev.steps[0].moves[0].to >= 81 && k.ev.steps[0].moves[0].to <= 88);
    }
  },
  'swap tile exchanges places with an opponent': () => {
    const { s } = landOn(26, { rng: () => 0 });
    assert.deepStrictEqual([s.players[0].pos, s.players[1].pos], [45, 26]);
  },
  'bonus moves cannot win the game': () => {
    const t = eventOnMystery('everyone', { before: (st) => { Object.assign(st.players[1], { pos: 98, shield: true }); st.players[2].pos = 99; } });
    assert.deepStrictEqual([t.s.players[1].pos, t.s.players[2].pos, t.s.phase], [99, 99, 'playing']);
  },
  'every random event can happen and does what it says': () => {
    assert.strictEqual(eventOnMystery('lucky').me.pos, 40);
    assert.strictEqual(eventOnMystery('badluck').me.pos, 34);
    assert(eventOnMystery('double').ev.again);
    let t = eventOnMystery('golden'); assert(t.ev.again && t.me.golden);
    t = eventOnMystery('swap'); assert.deepStrictEqual([t.me.pos, t.s.players[1].pos], [45, 37]);
    t = eventOnMystery('everyone'); assert.deepStrictEqual(t.s.players.map((p) => p.pos), [39, 47, 14]);
    t = eventOnMystery('snake'); assert.strictEqual(t.step.moves[0].how, 'surprise-snake');
    t = eventOnMystery('ladder'); assert.strictEqual(t.step.moves[0].how, 'surprise-ladder');
    t = eventOnMystery('freeze', { n: 2 });
    assert.deepStrictEqual([t.ev.skipped, t.s.turn, t.s.players[1].skip], [['p2'], 'p1', 0]);
  },
  'freeze lets the player choose, and only that player': () => {
    const t = eventOnMystery('freeze');
    assert.deepStrictEqual([t.s.pick.by, t.s.turn], ['p1', 'p1']);
    assert.strictEqual(R.move(t.s, 'p1', 3), null, 'no rolling while choosing');
    assert.strictEqual(R.pick(t.s, 'p2', 'p3'), null);
    assert.strictEqual(R.pick(t.s, 'p1', 'p1'), null);
    const ev = R.pick(t.s, 'p1', 'p2');
    assert.deepStrictEqual([ev.skipped, t.s.turn, t.s.pick], [['p2'], 'p3', null]);
  },
  'reverse order turns the next round around, then returns to normal': () => {
    const t = eventOnMystery('reverseorder');
    const order = [t.s.turn];
    for (let i = 0; i < 5; i++) { R.move(t.s, t.s.turn, 1, calm); order.push(t.s.turn); }
    assert.deepStrictEqual(order, ['p2', 'p1', 'p3', 'p2', 'p3', 'p1']);
  },
  'random events respect the cooldown': () => {
    const s = game(2, true);
    const always = { rng: () => 0, settings: { EVENT_CHANCE: 1, EVENT_COOLDOWN: 3, WEIGHTS: { double: 1 } } };
    const at = [];
    for (let i = 0; i < 9; i++) {
      s.players.forEach((p) => { p.pos = 34; });
      if (R.move(s, s.turn, 1, always).steps.some((x) => x.kind === 'event')) at.push(i);
    }
    assert.deepStrictEqual(at, [2, 5, 8]);
  },
  '3000 random chaos games all finish legally': () => {
    let events = 0, moves = 0, longest = 0;
    for (let g = 0; g < 3000; g++) {
      const s = game(2 + (g % 3), true);
      let n = 0;
      while (s.phase === 'playing') {
        if (s.pick) {
          const others = s.players.filter((p) => p.id !== s.pick.by);
          assert(R.pick(s, s.pick.by, others[0].id));
          continue;
        }
        const ev = R.move(s, s.turn, R.dieFor(s, s.turn, Math.random));
        assert(ev);
        assert(ev.steps.length <= 24);
        events += ev.steps.filter((x) => x.kind === 'event').length;
        s.players.forEach((p) => assert(p.pos >= 0 && p.pos <= 100 && (p.pos < 100 || s.winner === p.id)));
        assert(++n < 6000);
      }
      moves += n; longest = Math.max(longest, n);
      assert.strictEqual(R.getPlayer(s, s.winner).pos, 100);
    }
    console.log(`     chaos: ${Math.round(moves / 3000)} rolls per game on average (longest ${longest}), one random event every ${(moves / events).toFixed(1)} rolls`);
  }
};
let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n' + e.stack); }
}
console.log(failed ? `${failed} failed` : `all ${Object.keys(tests).length} passed`);
process.exit(failed ? 1 : 0);
