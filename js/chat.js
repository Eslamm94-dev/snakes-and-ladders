/* Chat panel. Text is always inserted with textContent, never as HTML. */
(function () {
  const SL = window.SL;
  const $ = (id) => document.getElementById(id);
  let onSend = () => {};
  let unread = 0;
  let lastSent = 0;
  let myId = null;

  const wide = () => window.matchMedia('(min-width: 1100px)').matches;
  const visible = () => wide() || $('chat').classList.contains('open');

  function badge() {
    for (const el of document.querySelectorAll('.unread')) {
      el.textContent = unread > 9 ? '9+' : String(unread);
      el.hidden = unread === 0;
    }
  }

  function toggle(open) {
    const panel = $('chat');
    const next = open === undefined ? !panel.classList.contains('open') : open;
    panel.classList.toggle('open', next);
    document.body.classList.toggle('chat-open', next);
    if (next) {
      unread = 0;
      badge();
      window.scrollTo(0, 0);
      $('chat-log').scrollTop = $('chat-log').scrollHeight;
    }
  }

  function add(msg, silent) {
    const log = $('chat-log');
    const li = document.createElement('li');
    if (msg.system) {
      li.className = 'sys';
      li.textContent = msg.text;
    } else {
      li.className = 'msg' + (msg.from === myId ? ' mine' : '');
      li.style.setProperty('--c', SL.character(msg.char).color);
      const head = document.createElement('div');
      head.className = 'meta';
      const name = document.createElement('b');
      name.textContent = msg.name;
      const when = document.createElement('span');
      const time = new Date(msg.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      when.textContent = msg.turn ? `${time}, turn ${msg.turn}` : time;
      head.append(name, when);
      const body = document.createElement('div');
      body.dir = 'auto';
      body.textContent = msg.text;
      li.append(head, body);
    }
    log.appendChild(li);
    while (log.children.length > 80) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    if (!silent && !msg.system && msg.from !== myId) {
      SL.audio.play('chat');
      if (!visible()) {
        unread++;
        badge();
        SL.ui.toast(`${msg.name}: ${msg.text}`, SL.character(msg.char).color, 2600);
      }
    }
  }

  function send(text) {
    const clean = SL.cleanText(text, SL.CHAT_MAX);
    if (!clean) return false;
    if (Date.now() - lastSent < 900) return false;
    lastSent = Date.now();
    onSend(clean);
    return true;
  }

  function init(handler) {
    onSend = handler;
    $('chat-input').maxLength = SL.CHAT_MAX;
    $('chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (send($('chat-input').value)) $('chat-input').value = '';
    });
    for (const text of SL.QUICK) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.addEventListener('click', () => send(text));
      $('chat-quick').appendChild(b);
    }
    for (const e of SL.EMOJIS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = e;
      b.setAttribute('aria-label', 'Insert ' + e);
      b.addEventListener('click', () => {
        const input = $('chat-input');
        if (input.value.length + e.length <= SL.CHAT_MAX) input.value += e;
      });
      $('chat-emoji').appendChild(b);
    }
    $('chat-smile').addEventListener('click', () => { $('chat-emoji').hidden = !$('chat-emoji').hidden; });
    for (const b of document.querySelectorAll('[data-chat]')) b.addEventListener('click', () => toggle());
    $('chat-close').addEventListener('click', () => toggle(false));
  }

  function reset(id, history = []) {
    myId = id;
    unread = 0;
    badge();
    $('chat-log').replaceChildren();
    history.forEach((m) => add(m, true));
  }

  SL.chat = { init, add, reset, toggle };
})();
