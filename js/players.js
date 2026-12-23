/* The eight cartoon characters: original SVG art, faces and personality lines. */
(function () {
  const SL = window.SL;
  const INK = '#241a3d';
  const line = `stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"`;
  const FACES = ['happy', 'joy', 'scared', 'nervous', 'sad', 'annoyed', 'win'];

  const eye = (x, y, r, dx = 0, dy = 0) =>
    `<g class="eye"><circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${line}/><circle cx="${x + dx}" cy="${y + dy}" r="${r * 0.48}" fill="${INK}"/><circle cx="${x + dx + r * 0.18}" cy="${y + dy - r * 0.2}" r="${r * 0.17}" fill="#fff"/></g>`;
  const stroke = (d) => `<path d="${d}" fill="none" ${line}/>`;
  const star = (x, y, r) => {
    let pts = '';
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const q = i % 2 ? r * 0.45 : r;
      pts += `${(x + Math.cos(a) * q).toFixed(1)},${(y + Math.sin(a) * q).toFixed(1)} `;
    }
    return `<polygon points="${pts}" fill="#ffd21f" ${line}/>`;
  };

  /* One group per expression; CSS shows the one named in data-face. */
  function faces(ex, ey, r, my) {
    const L = -ex, R = ex;
    const g = {
      happy: eye(L, ey, r, 1, 1) + eye(R, ey, r, -1, 1) + stroke(`M-10 ${my} Q0 ${my + 10} 10 ${my}`),
      joy: stroke(`M${L - r} ${ey + 2} Q${L} ${ey - r} ${L + r} ${ey + 2}`) + stroke(`M${R - r} ${ey + 2} Q${R} ${ey - r} ${R + r} ${ey + 2}`) +
        `<path d="M-12 ${my - 2} Q0 ${my + 20} 12 ${my - 2} Z" fill="#7a1f3d" ${line}/><path d="M-5 ${my + 6} q5 -5 10 0 q-5 5 -10 0z" fill="#ff7b9c"/>`,
      scared: eye(L, ey, r * 1.3) + eye(R, ey, r * 1.3) + `<ellipse cx="0" cy="${my + 5}" rx="7" ry="9" fill="#7a1f3d" ${line}/>`,
      nervous: eye(L, ey, r, 3, 0) + eye(R, ey, r, 3, 0) + stroke(`M-11 ${my + 3} q4 -5 7 0 t7 0 t7 0`) +
        `<path d="M${R + r + 4} ${ey - r - 2} q6 9 0 12 q-6 -3 0 -12z" fill="#7fd3ff" ${line}/>`,
      sad: eye(L, ey, r, 0, 3) + eye(R, ey, r, 0, 3) + stroke(`M-10 ${my + 8} Q0 ${my - 3} 10 ${my + 8}`) +
        stroke(`M${L - r} ${ey - r - 1} L${L + r} ${ey - r - 6}`) + stroke(`M${R + r} ${ey - r - 1} L${R - r} ${ey - r - 6}`),
      annoyed: eye(L, ey, r, 2, 0) + eye(R, ey, r, -2, 0) + stroke(`M-10 ${my + 5} L10 ${my + 2}`) +
        stroke(`M${L - r} ${ey - r - 6} L${L + r} ${ey - r + 1}`) + stroke(`M${R + r} ${ey - r - 6} L${R - r} ${ey - r + 1}`),
      win: star(L, ey, r * 1.5) + star(R, ey, r * 1.5) + `<path d="M-13 ${my} Q0 ${my + 21} 13 ${my} Z" fill="#7a1f3d" ${line}/>`
    };
    return FACES.map((f) => `<g class="f f-${f}">${g[f]}</g>`).join('');
  }

  const L = line;
  const CHARACTERS = [
    {
      id: 'zizo', name: 'Zizo', color: '#ff8a1f', trait: 'Cheeky cat. Believes every ladder was built for him.',
      body: () => `<path d="M-38 -8 L-36 -44 L-12 -30 Z M38 -8 L36 -44 L12 -30 Z" fill="#ff8a1f" ${L}/>
        <path d="M-31 -34 L-30 -22 L-20 -27 Z M31 -34 L30 -22 L20 -27 Z" fill="#ffc7d1"/>
        <ellipse cy="5" rx="41" ry="37" fill="#ff8a1f" ${L}/><ellipse cy="22" rx="24" ry="17" fill="#fff0da"/>
        <path d="M-6 -31 v11 M2 -32 v13 M10 -30 v9" stroke="#c75d00" stroke-width="4" stroke-linecap="round"/>
        <path d="M-43 12 h18 M-42 22 l17 -3 M43 12 h-18 M42 22 l-17 -3" stroke="${INK}" stroke-width="2"/>
        ${faces(16, -5, 9, 17)}<path d="M-4 9 h8 l-4 5z" fill="#e8476a"/>`,
      lines: { ladder: ['Obviously.', 'My ladder. All mine.'], snake: ['I meant to do that.', 'Rude!'], near: ['Smell that? Victory.'], lose: ['I was napping.'], win: ['Bow to the cat!'], overtaken: ['Excuse me?!'], six: ['Purrfect!'], one: ['One? ONE?'] }
    },
    {
      id: 'bondok', name: 'Bondok', color: '#35b34a', trait: 'Hyper frog. Has never once sat still.',
      body: () => `<circle cx="-21" cy="-27" r="17" fill="#35b34a" ${L}/><circle cx="21" cy="-27" r="17" fill="#35b34a" ${L}/>
        <ellipse cy="8" rx="43" ry="34" fill="#35b34a" ${L}/><ellipse cy="25" rx="27" ry="14" fill="#d9f7a6"/>
        <circle cx="-31" cy="12" r="6" fill="#ff9db0"/><circle cx="31" cy="12" r="6" fill="#ff9db0"/>${faces(21, -26, 10, 9)}`,
      lines: { ladder: ['BOING!', 'Frogs love up!'], snake: ['Snake?! I am lunch!', 'Ribb-nooo!'], near: ['So close so close!'], lose: ['My legs fell asleep.'], win: ['KING OF THE POND!'], overtaken: ['Hop off!'], six: ['Mega hop!'], one: ['Tiny hop.'] }
    },
    {
      id: 'lulu', name: 'Lulu', color: '#9b5de5', trait: 'Dramatic octopus. Everything is a soap opera.',
      body: () => `<path d="M-36 4 Q-52 34 -34 40 Q-26 43 -27 32 Q-24 46 -11 42 Q-6 40 -8 32 Q0 48 9 33 Q6 44 17 43 Q29 42 27 32 Q29 44 37 39 Q51 32 36 4 Z" fill="#9b5de5" ${L}/>
        <ellipse cy="-6" rx="39" ry="37" fill="#9b5de5" ${L}/><circle cx="-18" cy="-30" r="5" fill="#c49bf5"/><circle cx="-6" cy="-36" r="3" fill="#c49bf5"/>
        <path d="M20 -40 q18 -12 20 4 q-12 -6 -20 4 q-14 -6 -18 0 q4 -16 18 -8z" fill="#ff5d8f" ${L}/>${faces(15, -8, 9, 11)}`,
      lines: { ladder: ['I am ASCENDING!', 'Finally, my moment.'], snake: ['Betrayed! Again!', 'Tell my story...'], near: ['I cannot look!'], lose: ['The drama. The tragedy.'], win: ['I would like to thank me.'], overtaken: ['How DARE you.'], six: ['Magnificent!'], one: ['A single step... alas.'] }
    },
    {
      id: 'felfel', name: 'Felfel', color: '#e63946', trait: 'Hot-headed chili. Calm is not on the menu.',
      body: () => `<path d="M-34 -18 Q-36 -36 0 -34 Q40 -36 36 -6 Q34 28 6 40 Q-4 46 -18 44 Q-6 38 -10 32 Q-34 16 -34 -18Z" fill="#e63946" ${L}/>
        <path d="M-14 -33 Q0 -44 16 -33 Q6 -29 0 -33 Q-6 -27 -14 -33Z" fill="#3a9d3a" ${L}/><path d="M1 -37 q0 -10 11 -12" fill="none" stroke="#2f7d32" stroke-width="6" stroke-linecap="round"/>
        <path d="M24 -20 q6 10 3 20" fill="none" stroke="#ff8b93" stroke-width="5" stroke-linecap="round"/>${faces(13, -9, 9, 11)}`,
      lines: { ladder: ['HA! Too hot to stop!', 'Feel the burn!'], snake: ['I will FIGHT that snake!', 'ARGH!'], near: ['Out of my way!'], lose: ['This dice is rigged!'], win: ['SPICY VICTORY!'], overtaken: ['Oh it is ON.'], six: ['BOOM!'], one: ['Are you serious?!'] }
    },
    {
      id: 'tika', name: 'Tika', color: '#2f80ed', trait: 'Nervous robot. Has calculated the odds. Twice.',
      body: () => `<path d="M0 -30 v-13" ${L}/><circle cy="-45" r="6" fill="#ff4d6d" class="blink-light" ${L}/>
        <rect x="-46" y="-8" width="11" height="22" rx="4" fill="#9fc3ff" ${L}/><rect x="35" y="-8" width="11" height="22" rx="4" fill="#9fc3ff" ${L}/>
        <rect x="-37" y="-31" width="74" height="70" rx="17" fill="#2f80ed" ${L}/><rect x="-29" y="-22" width="58" height="50" rx="12" fill="#d8ecff" ${L}/>
        <circle cx="-22" cy="33" r="2.5" fill="#fff"/><circle cx="22" cy="33" r="2.5" fill="#fff"/>${faces(14, -5, 8.5, 11)}`,
      lines: { ladder: ['Probability: delightful.', 'Upgrade complete.'], snake: ['ERROR 404: progress.', 'Rebooting feelings.'], near: ['Overheating...'], lose: ['Does not compute.'], win: ['WINNING.EXE'], overtaken: ['Recalculating...'], six: ['Optimal!'], one: ['Low battery roll.'] }
    },
    {
      id: 'mimi', name: 'Mimi', color: '#0fb5a5', trait: 'Sleepy little mummy. 3,000 years late to everything.',
      body: () => `<ellipse cy="3" rx="39" ry="42" fill="#f3e6c4" ${L}/>
        <path d="M-37 -10 L30 -34 M-39 3 L-16 -5 M16 -3 L39 -12 M-34 26 L36 15 M-24 38 L27 33 M-20 -33 L24 -22" stroke="#c9b587" stroke-width="4" stroke-linecap="round" fill="none"/>
        <path d="M-33 -23 Q0 -52 33 -23 L27 -18 Q0 -38 -27 -18Z" fill="#0fb5a5" ${L}/><circle cy="-34" r="5" fill="#ffd21f" ${L}/>
        <path d="M32 24 q16 4 12 18 q-8 -2 -8 -10" fill="#f3e6c4" ${L}/>${faces(14, -6, 9, 14)}`,
      lines: { ladder: ['Up? Ok. Yawn.', 'Pyramid power!'], snake: ['Back to my tomb...', 'Five more minutes down here.'], near: ['Am I dreaming?'], lose: ['Zzz... my turn?'], win: ['Pharaoh of the board!'], overtaken: ['Kids these days.'], six: ['Now I am awake!'], one: ['Slow is ancient.'] }
    },
    {
      id: 'batoota', name: 'Batoota', color: '#ffc21a', trait: 'Sunny duck. Cheerful until the snakes.',
      body: () => `<path d="M-4 -34 q-6 -16 6 -15 q-4 7 3 9 q4 -9 11 -4 q-8 2 -8 10z" fill="#ffc21a" ${L}/>
        <circle cy="3" r="39" fill="#ffc21a" ${L}/><circle cx="-28" cy="9" r="6" fill="#ff8fa3"/><circle cx="28" cy="9" r="6" fill="#ff8fa3"/>
        ${faces(16, -12, 9, 22)}<path d="M-18 8 Q0 -3 18 8 Q9 19 0 18 Q-9 19 -18 8Z" fill="#ff7b00" ${L}/>`,
      lines: { ladder: ['Quack-tastic!', 'Ducks can fly-ish!'], snake: ['QUAAACK!', 'Not my feathers!'], near: ['Wak wak, almost!'], lose: ['Quack... no.'], win: ['Golden duck!'], overtaken: ['Hey! No cutting!'], six: ['Lucky ducky!'], one: ['One little waddle.'] }
    },
    {
      id: 'gamal', name: 'Gamal', color: '#a8672f', trait: 'Chill camel. Unbothered. Mostly.',
      body: () => `<ellipse cx="-33" cy="-22" rx="9" ry="14" fill="#c4854a" transform="rotate(-38 -33 -22)" ${L}/><ellipse cx="33" cy="-22" rx="9" ry="14" fill="#c4854a" transform="rotate(38 33 -22)" ${L}/>
        <rect x="-32" y="-38" width="64" height="78" rx="31" fill="#c4854a" ${L}/><ellipse cy="21" rx="29" ry="21" fill="#f0c893" ${L}/>
        <path d="M-12 -37 q3 -12 9 -3 q4 -11 9 -1 q8 -7 7 5" fill="#7a4a1e" ${L}/><circle cx="-8" cy="10" r="2.6" fill="${INK}"/><circle cx="8" cy="10" r="2.6" fill="${INK}"/>${faces(13, -13, 8.5, 22)}`,
      lines: { ladder: ['Smooth.', 'Yalla, going up.'], snake: ['Mashy, mashy.', 'I spit on this snake.'], near: ['No rush. Ok, some rush.'], lose: ['Patience, habibi.'], win: ['Told you: patience.'], overtaken: ['Enjoy it while it lasts.'], six: ['Yalla!'], one: ['A camel step.'] }
    }
  ];

  const byId = new Map(CHARACTERS.map((c) => [c.id, c]));
  const character = (id) => byId.get(id) || CHARACTERS[0];

  SL.CHARACTERS = CHARACTERS;
  SL.character = character;
  SL.charBody = (id) => character(id).body();
  SL.avatar = (id, face = 'happy', cls = '') =>
    `<svg class="ch ${cls}" data-face="${face}" viewBox="-54 -54 108 108" aria-hidden="true">${character(id).body()}</svg>`;
  SL.randomLine = (id, key) => {
    const list = character(id).lines[key] || ['!'];
    return list[Math.floor(Math.random() * list.length)];
  };
})();
