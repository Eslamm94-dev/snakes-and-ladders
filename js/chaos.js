/* Names, icons, colours and funny lines for special squares and random events. */
(function () {
  const SL = window.SL;

  /* title and lines are shown in the big announcement. {who} and {target} become player names. */
  const INFO = {
    lucky: { name: 'Lucky tile', icon: '🍀', color: '#2fbf62', help: 'Move forward 3.', title: 'LUCKY!', lines: ['{who} found a four-leaf shortcut. +3', 'The universe likes {who} today. +3'], sound: 'good' },
    unlucky: { name: 'Unlucky tile', icon: '🌧️', color: '#7f8ba3', help: 'Move back 3.', title: 'NOT YOUR DAY!', lines: ['A tiny cloud follows {who}. Back 3.', '{who} stepped on bad luck. Back 3.'], sound: 'bad' },
    reverse: { name: 'Reverse trap', icon: '⏪', color: '#f77f00', help: 'Move back 5.', title: 'OOPS!', lines: ['{who} put it in reverse. Back 5.', 'Beep, beep, beep. {who} backs up 5.'], sound: 'bad' },
    bonus: { name: 'Bonus roll tile', icon: '🎲', color: '#3a86ff', help: 'Roll again.', title: 'BONUS ROLL!', lines: ['{who} is not done yet.', 'The dice missed {who} already.'], sound: 'good' },
    mystery: { name: 'Mystery tile', icon: '❓', color: '#9d4edd', help: 'Triggers a random event.', title: 'MYSTERY!', lines: ['{who} opened the box...', '{who} just had to press the button.'], sound: 'event' },
    shield: { name: 'Shield tile', icon: '🛡️', color: '#1fb6d9', help: 'Blocks the next bad thing, snakes included.', title: 'SHIELD UP!', lines: ['{who} is untouchable. Once.', '{who} wears the pot lid of justice.'], sound: 'shield' },
    sticky: { name: 'Sticky trap', icon: '🍯', color: '#e09100', help: 'Miss your next turn.', title: 'YOU’RE TRAPPED!', lines: ['{who} is stuck in molasses. Next turn missed.', 'Honey everywhere. {who} skips a turn.'], sound: 'sticky' },
    tptrap: { name: 'Teleport trap', icon: '🕳️', color: '#c9006b', help: 'Thrown to a random lower square.', title: 'OOPS!', lines: ['The floor swallowed {who}.', '{who} fell through a suspicious hole.'], sound: 'bad' },
    snaketrap: { name: 'Snake trap', icon: '🐍', color: '#5a8a3c', help: 'A surprise snake drags you back.', title: 'BAD DECISION!', lines: ['That was no rope, {who}.', 'A snake was waiting just for {who}.'], sound: 'bad' },
    jail: { name: 'Jail', icon: '⛓️', color: '#4a5058', help: 'Stuck until you roll a 6. Your third try always frees you.', title: 'WELCOME TO JAIL!', lines: ['{who} is under arrest for being too lucky. Roll a 6!', 'Bread and water for {who}. Roll a 6!'], sound: 'jail' },
    swap: { name: 'Swap tile', icon: '🔀', color: '#ff4d8d', help: 'Swap places with a random opponent.', title: 'SWAP!', lines: ['{who} and {target} trade places.', '{target}, meet your new square. Love, {who}.'], sound: 'swap' },
    golden: { name: 'Golden tile', icon: '⭐', color: '#e8a800', help: 'Bonus roll with a golden die (4, 5 or 6).', title: 'GOLDEN DICE!', lines: ['{who} rolls again, and only 4, 5 or 6.', 'Shiny! {who} gets a golden roll.'], sound: 'golden' },
    portal: { name: 'Teleporter', icon: '🌀', color: '#7b2cbf', help: 'Jumps you to its twin. One of them goes backwards.' }
  };

  /* Random events reuse a tile's look where they match. */
  const EVENT_INFO = {
    lucky: { title: 'LUCKY DAY!', icon: '🌞', color: '#2fbf62', lines: ['{who} woke up on the right side. +3'], sound: 'good' },
    badluck: { title: 'BAD LUCK!', icon: '🐈‍⬛', color: '#5b6478', lines: ['A black cat crossed {who}. Back 3.', '{who} broke a mirror. Back 3.'], sound: 'bad' },
    double: { title: 'DOUBLE TROUBLE!', icon: '🎲', color: '#3a86ff', lines: ['{who} rolls again. Hide your snacks.'], sound: 'good' },
    swap: { title: 'SWAP POSITIONS!', icon: '🔀', color: '#ff4d8d', lines: ['{who} and {target} trade places. No refunds.'], sound: 'swap' },
    everyone: { title: 'EVERYONE MOVES!', icon: '🚌', color: '#14b8a6', lines: ['All aboard! Everybody forward 2.', 'Group trip! Everybody forward 2.'], sound: 'event' },
    snake: { title: 'SNAKE ATTACK!', icon: '🐍', color: '#d62839', lines: ['Out of nowhere, straight at {who}!'], sound: 'bad' },
    ladder: { title: 'LADDER SURPRISE!', icon: '🪜', color: '#d98324', lines: ['A ladder falls from the sky for {who}.'], sound: 'good' },
    reverseorder: { title: 'REVERSE ORDER!', icon: '🔄', color: '#8b5cf6', lines: ['The next round goes the other way.'], sound: 'event' },
    freeze: { title: 'FREEZE!', icon: '🧊', color: '#38a3e8', lines: ['{target} is an ice cube and misses a turn.'], waiting: '{who} gets to freeze someone...', sound: 'freeze' },
    golden: { title: 'GOLDEN DICE!', icon: '⭐', color: '#e8a800', lines: ['{who} gets a golden roll: 4, 5 or 6.'], sound: 'golden' }
  };

  const fill = (text, names) => text.replace('{who}', names.who).replace('{target}', names.target || 'nobody');

  /* Every screen builds the same words from the same step, picked by the turn number. */
  SL.chaosText = function (step, turnNo, names) {
    if (step.kind === 'shield') return { icon: '🛡️', title: 'BLOCKED!', text: `${names.who}’s shield took the hit.`, color: '#1fb6d9', sound: 'shield', short: true };
    const info = step.kind === 'event' || step.kind === 'picked' ? EVENT_INFO[step.code] : INFO[step.code];
    if (!info || !info.title) return null;
    let text = fill(info.lines[turnNo % info.lines.length], names);
    if (step.code === 'freeze' && !step.target) text = fill(info.waiting, names);
    else if (step.code === 'swap' && !step.moves.length) text = 'Nothing happens this time.';
    return { icon: info.icon, title: info.title, text, color: info.color, sound: info.sound, tag: step.kind === 'event' ? 'Random event' : '' };
  };
  SL.TILE_INFO = INFO;
})();
