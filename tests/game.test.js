/* Rules tests. Run with:  node tests/game.test.js  (Node is only needed for testing, not for playing.) */
const assert = require('assert');
const SL = require('../js/game.js');
const R = SL.rules;

function game(n = 2) {
  const s = R.createState();
  for (let i = 0; i < n; i++) R.addPlayer(s, { name: 'P' + (i + 1), char: 'zizo' });
  s.players.forEach((p) => R.setReady(s, p.id, true));
  assert(R.startGame(s));
  return s;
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
    assert.deepStrictEqual([ev.landed, ev.to, ev.special.type], [4, 25, 'ladder']);
    s.turn = 'p2'; s.players[1].pos = 24;
    ev = R.move(s, 'p2', 3);
    assert.deepStrictEqual([ev.landed, ev.to, ev.special.type], [27, 5, 'snake']);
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
};
let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n' + e.stack); }
}
console.log(failed ? `${failed} failed` : `all ${Object.keys(tests).length} passed`);
process.exit(failed ? 1 : 0);
