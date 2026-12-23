# السلم والثعبان: Snakes & Ladders Party

A colorful online Snakes & Ladders game for 2 to 4 friends. No accounts, no downloads, no server of your own.
It is plain HTML, CSS and JavaScript, with no build step.

## How to play

1. Open the website and type a nickname.
2. Pick one of eight characters.
3. One person taps **Create room** and sends the invite link to friends.
4. Friends open the link, type a nickname and tap **Join room**. (Or type the 5-character code.)
5. Everyone taps **I'm ready!**, then the host taps **Start game**.

Take turns rolling. Ladders take you up, snakes take you down. You need the exact number to land on 100:
if the roll is too big, you stay where you are. First to 100 wins.

While playing: tap an emoji or a shout to throw it across everyone's screen, or open 💬 to chat.
On the victory screen the host can press **Rematch** (start again now) or **Play again** (back to the lobby).

## Chaos mode

On by default. The host can switch it off in the lobby for a classic game.

| Square | What it does |
|---|---|
| 🍀 6, 48 | Lucky: forward 3 |
| 🌧️ 17 | Unlucky: back 3 |
| ⏪ 60 | Reverse trap: back 5 |
| 🎲 20, 76 | Bonus roll |
| ❓ 10, 37, 80 | Mystery: a random event |
| 🛡️ 28, 71 | Shield: blocks the next bad thing, snakes included |
| 🍯 40 | Sticky trap: miss your next turn |
| 🕳️ 55 | Teleport trap: a random lower square |
| 🐍 96 | Snake trap: a surprise snake |
| ⛓️ 51 | Jail: roll a 6 to leave; the third try always frees you |
| 🔀 26 | Swap places with a random opponent |
| ⭐ 98 | Golden die: roll again for 4, 5 or 6 |
| 🌀 8 → 30, 57 → 78, 91 → 68 | Teleporters (the last one goes backwards) |

**Random events** can also strike after an ordinary move: Lucky Day, Bad Luck, Double Trouble, Swap Positions,
Everyone Moves, Snake Attack, Ladder Surprise, Reverse Order, Freeze and Golden Dice.

Two rules keep it fair: a bonus move can drop you onto a snake or ladder but never sets off another special square,
and only your own dice can reach 100.

The host's browser decides everything, so all screens see the same result. To change how often events happen,
edit `CHAOS` in `js/config.js`: `EVENT_CHANCE` (0 to 1), `EVENT_COOLDOWN` (moves between events) and `WEIGHTS`
(how likely each event is; 0 removes it). Only the host's copy counts, which matters if you run your own version.

## Put it online with GitHub Pages (free)

Do this on a computer, because uploading folders from a phone is difficult.

1. Unzip the game.
2. Sign in at <https://github.com> and create a **new repository**, for example `snakes-and-ladders`. Choose **Public**.
3. On the repository page choose **uploading an existing file** (or **Add file → Upload files**).
4. Open the unzipped `snakes-and-ladders` folder, select **everything inside it** and drag it into the page.
   `index.html` must end up at the top level of the repository, not inside another folder.
5. Press **Commit changes**.
6. Go to **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**,
   choose branch **main** and folder **/ (root)**, then press **Save**.
7. Wait a few minutes and reload that page. It shows your address, like
   `https://YOUR-NAME.github.io/snakes-and-ladders/`.

Send that address to your friends, or create a room first and send the invite link.

To try it on your own computer before uploading, run a small web server inside the folder
(for example `python3 -m http.server`) and open `http://localhost:8000`.

## How multiplayer works

* **GitHub Pages** only hands out the files. It cannot connect players to each other.
* A **signaling server** introduces the browsers. By default this is the free public PeerJS cloud (`0.peerjs.com`).
* After that, game data goes **directly between browsers** over WebRTC (chat, emojis, dice, moves).
* The **host's browser is the referee**. It rolls the dice, checks turns and moves, and sends the result to everyone.
  Guests only send requests.
* The room exists only while the host keeps the page open. If the host leaves, the game ends for everyone.
* A guest who drops (or reloads the same tab) gets the same seat back. In a game their seat is held for
  90 seconds and their turns are skipped; in the lobby the seat is held for 30 seconds.

The public PeerJS service is free and shared, with no uptime promise.

## STUN and TURN

**STUN** helps two browsers find a direct route, and is already configured.
Some networks (certain mobile carriers, school and office Wi-Fi) block direct routes. Then the data must be
**relayed by a TURN server**. The game includes PeerJS's shared public relay as a fallback, with no guarantee.

For reliable play on difficult networks, get TURN credentials from a provider and put them in `js/config.js`:

```js
TURN: [{ urls: ['turn:YOUR-SERVER:3478', 'turns:YOUR-SERVER:443?transport=tcp'],
         username: 'YOUR-USER', credential: 'YOUR-PASSWORD' }],
```

Anything in a static website is visible to visitors, including these credentials.
Use credentials with a usage limit, and never a paid account password or API secret.

To check that your relay works, set `FORCE_RELAY: true`, play a test game, then set it back to `false`.

To use your own signaling server ([PeerServer](https://github.com/peers/peerjs-server)), set `PEER_SERVER` in the same file.

## Troubleshooting

| Problem | What to try |
|---|---|
| "Could not reach the connection server" | Check the internet. The PeerJS cloud may be down, or the network blocks it. Try later or another network. |
| "No room has that code" | Check the code. The host must still have the game open and on screen. |
| "Found the room but could not connect" | A firewall is blocking the direct route. Switch from Wi-Fi to mobile data (or the reverse), or set up TURN. |
| Friends drop when the host switches apps | Phones pause background pages. The host should come back quickly, ideally after sharing the link. |
| No sound | Tap the page once, check 🔊 settings, and check that an iPhone is not on silent. |
| Old version still showing after an update | Reload the page. Everyone in a room should be on the same version. |

## What was tested

Tested automatically in desktop Google Chrome, with several separate browser sessions on **one computer**,
a **local** PeerServer in place of the public one, and the site served from a subfolder like GitHub Pages does.
Phone and tablet tests used emulated screen sizes and touch.

| Requirement | Status |
|---|---|
| Create a room, join by code or invite link | Tested |
| Four players; fifth refused; late joiner refused; wrong code message | Tested |
| Unique characters; HTML in names and chat shown as plain text | Tested |
| Ready and start rules; only the player on turn can roll; forged rolls ignored by the host | Tested |
| Dice, ladder, snake and position sync on every screen | Tested |
| Exact roll to finish | Tested (rules test) |
| Chat, quick messages, unread badge | Tested |
| Emoji bombs and shouts on every screen | Tested |
| Winner announcement, rematch request, rematch | Tested |
| Guest reload keeps the seat; dropped guest's turn is skipped | Tested |
| Host leaves, or host freezes | Tested |
| Chaos: every special square, teleporter and random event, with the same result on four screens | Tested |
| Chaos: freeze choice by host and by guest, and the automatic choice if nobody picks | Tested |
| Chaos: a full four-player game to the winner, then rematch | Tested |
| Sound settings saved; audio starts after a tap | Tested (not listened to by a person) |
| Screen sizes 320×568, 390×740, 844×390, 768×1024, desktop | Tested (emulated) |
| Public PeerJS cloud server | **Not tested** |
| Real phones, Safari / iPhone, Firefox | **Not tested** |
| Two different networks, TURN relay | **Not tested** |
| Live GitHub Pages deployment | **Not tested** |

**Your first real test:** publish it, open it on your computer, and join from a phone with Wi-Fi switched off.
That covers the public server, a real phone and two networks in one go.

Run the rule tests with `node tests/game.test.js` (Node is only needed for this).

## Limitations

* The host cannot reload or close the page without ending the room, and nobody else can take over.
* Guests trust the host. A host who edits the code could cheat, so play with friends.
* Anyone who has the room code can join while the room is in the lobby. There is no kick button.
* Closing a guest's tab and opening a new one during a game does not restore the seat (reloading does).
* Updating a published copy: everyone should reload, because old and new versions cannot play together.
* Very strict networks need your own TURN server.

## Files

```
index.html           screens
css/style.css        look and animations
js/config.js         signaling, STUN and TURN settings
js/game.js           rules (no screen, no network)
js/chaos.js          names, icons and funny lines for chaos mode
js/multiplayer.js    host and guest connections
js/board.js          board, snakes, ladders, movement
js/players.js        the eight characters
js/audio.js          synthesized sound effects and music
js/reactions.js      emoji bombs and shouts
js/chat.js           chat
js/ui.js, main.js    lobby, dice, victory, wiring
js/vendor/           PeerJS 1.5.5 (MIT license)
assets/              fonts (Baloo Bhaijaan 2, SIL Open Font License) and icon
tests/               rule tests
```

All artwork, sounds and music are drawn or generated by the code itself, so there are no image or audio files to manage.
