window.Online = (function () {
  'use strict';

  function quiet(e) { if (typeof window !== 'undefined' && window.__psDebug) console.error(e); }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return UI.escapeHtml(String(s == null ? '' : s)); }
  function fmt(n) { n = Math.round(n); return n.toLocaleString('en-US'); }

  function chatHtml() {
    return '<div class="online-chat"><div class="chat-head">💬 Table chat</div>' +
      '<div class="chat-msgs" id="on-chat-msgs"></div>' +
      '<div class="chat-input-row"><input id="on-chat-input" maxlength="200" placeholder="Say something…" autocomplete="off">' +
      '<button id="on-chat-send" class="ghost">Send</button></div></div>';
  }
  function renderChat(s) {
    var box = $('on-chat-msgs');
    if (!box || !s) return;
    var msgs = s.chat || [];
    box.innerHTML = msgs.length ? '' : '<div class="hint">No messages yet — say hi!</div>';
    msgs.forEach(function (m) {
      var div = document.createElement('div');
      div.className = 'chat-msg';
      var who = document.createElement('b');
      who.textContent = m.from + ': ';
      var txt = document.createElement('span');
      txt.textContent = m.text;
      div.appendChild(who);
      div.appendChild(txt);
      box.appendChild(div);
    });
    box.scrollTop = box.scrollHeight;
  }
  function wireChat() {
    var input = $('on-chat-input'), btn = $('on-chat-send');
    if (!input || !btn) return;
    var send = function () {
      var t = input.value.trim();
      if (!t) return;
      client.send({ t: 'chat', text: t });
      input.value = '';
    };
    btn.onclick = send;
    input.onkeydown = function (e) { if (e.key === 'Enter') send(); };
  }

  var inited = false;
  var view = 'home';
  var mode = 'mock';
  var server = null;
  var client = null;
  var wsUrl = '';
  var WSURL_KEY = 'ps_wsurl_v1';

  var DEFAULT_WS_URL = 'https://poker-sparring-relay.swimkevin1735.workers.dev';
  var EMOJI_CHOICES = ['🧑','👩','👨','🧔','👵','👴','🐶','🐱','🦊','🐼','🦁','🐯','🦄','🐸','👻','🤖','👽','🎃','😎','🤠','🥷','🧙','🦸','👑','💀','🔥','⚡','🌊','🍀','🎲'];
  var EMOJI_KEY = 'ps_player_emoji';
  function loadEmoji() {
    try {
      var v = localStorage.getItem(EMOJI_KEY);
      if (v && EMOJI_CHOICES.indexOf(v) >= 0) return v;
    } catch (e) { quiet(e); }
    return '🧑';
  }
  function saveEmoji(e) { try { localStorage.setItem(EMOJI_KEY, e); } catch (e) { quiet(e); } }
  function fillEmojiPick(sel) {
    if (!sel) return;
    sel.innerHTML = '';
    var cur = loadEmoji();
    EMOJI_CHOICES.forEach(function (em) {
      var o = document.createElement('option');
      o.value = em; o.textContent = em;
      if (em === cur) o.selected = true;
      sel.appendChild(o);
    });
    sel.onchange = function () { saveEmoji(sel.value); };
  }
  function normalizeWsUrl(u) {
    u = (u || '').trim().replace(/\/+$/, '');
    var low = u.toLowerCase();
    if (low.indexOf('https://') === 0) return 'wss://' + u.slice(8);
    if (low.indexOf('http://') === 0) return 'ws://' + u.slice(7);
    return u;
  }

  var _wsMem = '';
  function loadWsUrl() {
    try {

      if (typeof localStorage !== 'undefined') {
        var v = localStorage.getItem(WSURL_KEY);
        return v == null ? null : v;
      }
    } catch {  }
    return _wsMem;
  }
  function saveWsUrl(u) {
    try {
      if (typeof localStorage !== 'undefined') { localStorage.setItem(WSURL_KEY, u); return; }
    } catch {  }
    _wsMem = u;
  }
  var mySeat = -1, isHost = false;
  var pendingAway = false;
  var roomCode = '';
  var lastState = null, lastLobby = null;
  function freshestChat() {
    var a = (lastLobby && lastLobby.chat) || [];
    var b = (lastState && lastState.chat) || [];
    if (!a.length) return b;
    if (!b.length) return a;
    var aTs = a[a.length - 1].ts || 0, bTs = b[b.length - 1].ts || 0;
    if (bTs !== aTs) return bTs > aTs ? b : a;
    return b.length >= a.length ? b : a;
  }

  function show() {
    if (!inited) { inited = true; buildSkeleton(); wireNavAway(); }
    document.querySelectorAll('main .screen').forEach(function (s) { s.hidden = true; });
    $('screen-online').hidden = false;
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.nav === 'online');
    });
    window.scrollTo(0, 0);
    render();
  }

  function wireNavAway() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      var b = t && t.closest ? t.closest('.nav-btn') : null;
      if (b && b.dataset.nav !== 'online') {
        var sc = $('screen-online');
        if (sc) sc.hidden = true;
      }
    }, true);
  }

  function buildSkeleton() {
    $('online-root').innerHTML =
      '<div class="online-wrap">' +
      '<h1>Play online <span class="beta-tag">BETA</span></h1>' +
      '<p class="subtitle">Host a table, share the room code, and play real hands with friends — up to 8 players. ' +
      'Turn timers and host pause included.</p>' +
      '<div class="conn-pill"><span class="dot">●</span> <span id="online-conn-text"></span></div>' +
      '<div id="online-view"></div>' +
      '</div>';
  }

  function updateHomeConn() {
    var wu = $('on-wsurl');
    var live = !wu || wu.value.trim() !== '';
    var txt = $('online-conn-text');
    if (txt) txt.textContent = live ? 'Live relay — friends join over the internet' : 'Local mock — this page only';
    var pill = txt && txt.closest('.conn-pill');
    if (pill) pill.classList.toggle('mock', !live);
  }

  function setConn(text) {
    var el = $('online-conn-text');
    if (el) el.textContent = text;
  }

  function ensureMock() {
    if (!server) server = new MockRoomServer();
    return server;
  }

  function attachClient(c) {
    client = c;
    c.onmessage = onServerMessage;

    if (c.last) onServerMessage(c.last);
  }

  function onServerMessage(m) {
    if (!m) return;
    if (m.t === 'lobby') {
      var lobbyChat = freshestChat();
      lastLobby = m;
      if (lobbyChat.length > ((m.chat || []).length)) lastLobby.chat = lobbyChat;
      if (typeof m.you === 'number') mySeat = m.you;
      isHost = !!m.isHost;
      if (view !== 'table' || m.state === 'lobby') view = 'lobby';
      render();
    } else if (m.t === 'state') {
      lastState = m;
      if (lastLobby && m.chat) lastLobby.chat = m.chat;
      if (m.state === 'lobby' && !lastLobby) {
        lastLobby = { t: 'lobby', code: m.code, state: m.state, config: m.config,
          champion: m.champion, players: m.players, chat: m.chat || [] };
      }
      mySeat = m.mySeat;
      isHost = !!m.isHost;
      view = (m.state === 'lobby') ? 'lobby' : 'table';

      if (pendingAway && client) {
        pendingAway = false;
        client.send({ t: 'sitout', out: true });
      }
      render();
    } else if (m.t === 'timer') {
      updateTimerBar(m.msLeft);
    } else if (m.t === 'error') {
      showError(m.message);
    }
  }

  var lastAction = null;
  function showError(msg) {

    var el = $(lastAction === 'join' ? 'online-error2' : 'online-error') || $('online-error');
    if (el) { el.textContent = msg; el.hidden = false; }
  }
  function clearErrors() {
    ['online-error', 'online-error2'].forEach(function (id) {
      var el = $(id);
      if (el) { el.textContent = ''; el.hidden = true; }
    });
  }

  function leave() {
    if (client) { try { client.close(); } catch (e) { quiet(e); } client = null; }
    view = 'home'; lastState = null; lastLobby = null;
    mySeat = -1; isHost = false; roomCode = '';
    render();
  }

  function fieldVal(id, dflt) {
    var el = $(id);
    return el ? el.value : dflt;
  }

  function renderHome() {
    var v = $('online-view');
    v.classList.add('online-scroll');
    v.innerHTML =
      '<div class="online-cards">' +
      '<div class="online-card"><h3>Host a table</h3>' +
      '<label>Your name<input type="text" id="on-host-name" maxlength="18" placeholder="e.g. Kevin"></label>' +
      '<label>Your emoji <select id="on-host-emoji" class="emoji-pick"></select></label>' +
      '<label>Table name<input id="on-table-name" maxlength="30" value="Poker Night"></label>' +
      '<div class="online-row">' +
      '<label>Players (2–8)<input id="on-max" type="number" min="2" max="8" value="8"></label>' +
      '<label>Starting stack<input id="on-stack" type="number" min="200" step="100" value="1000"></label>' +
      '</div><div class="online-row">' +
      '<label>Small blind<input id="on-sb" type="number" min="1" value="5"></label>' +
      '<label>Big blind<input id="on-bb" type="number" min="2" value="10"></label>' +
      '<label>Turn timer<select id="on-timer">' +
      '<option value="0">Off</option><option value="15">15s</option>' +
      '<option value="30" selected>30s</option><option value="45">45s</option>' +
      '<option value="60">60s</option></select></label>' +
      '</div>' +
      '<button id="on-create" class="primary">Create table →</button>' +
      '<div id="online-error" class="on-error" hidden></div>' +
      '<p class="hint">You\'ll get a 6-letter room code to share. You\'re the host: you start the game and can pause it.</p>' +
      '</div>' +
      '<div class="online-card"><h3>Join a table</h3>' +
      '<label>Room code<input id="on-code" class="code-input" maxlength="6" placeholder="A3F9K2" autocapitalize="characters"></label>' +
      '<label>Your name<input type="text" id="on-join-name" maxlength="18" placeholder="e.g. Sam"></label>' +
      '<label>Your emoji <select id="on-join-emoji" class="emoji-pick"></select></label>' +
      '<label class="check-row"><input type="checkbox" id="on-join-away"> Join sitting out (watch first)</label>' +
      '<button id="on-join" class="primary">Join →</button>' +
      '<div id="online-error2" class="on-error" hidden></div>' +
      '<details class="settings-details"><summary>Advanced: live server</summary>' +
      '<label>WebSocket URL<input id="on-wsurl" placeholder="wss://your-worker.workers.dev"></label>' +
      '<p class="hint">Prefilled with the public relay — clear the field for local mock mode (this page only).</p>' +
      '</details>' +
      '</div></div>';

    $('on-create').onclick = hostGame;
    $('on-join').onclick = joinGame;

    if (typeof NamePrefs !== 'undefined' && NamePrefs) {
      var un = NamePrefs.getUsername();
      if (un) {
        var hn = $('on-host-name'), jn = $('on-join-name');
        if (hn && !hn.value) hn.value = un;
        if (jn && !jn.value) jn.value = un;
      }
    }
    var wu = $('on-wsurl'), savedWu = loadWsUrl();
    if (wu && !wu.value) wu.value = savedWu == null ? DEFAULT_WS_URL : savedWu;
    fillEmojiPick($('on-host-emoji'));
    fillEmojiPick($('on-join-emoji'));
    updateHomeConn();
    if (wu) wu.addEventListener('input', updateHomeConn);
  }

  function readConfig() {
    return {
      tableName: fieldVal('on-table-name', 'Poker Night'),
      maxPlayers: parseInt(fieldVal('on-max', '8'), 10),
      startingStack: parseInt(fieldVal('on-stack', '1000'), 10),
      sb: parseInt(fieldVal('on-sb', '5'), 10),
      bb: parseInt(fieldVal('on-bb', '10'), 10),
      turnTimerSec: parseInt(fieldVal('on-timer', '30'), 10)
    };
  }

  function hostGame() {
    var name = fieldVal('on-host-name', '').trim();
    var errBox = $('online-error');
    clearErrors();
    lastAction = 'host';
    if (!name) { errBox.textContent = 'Enter your name to host.'; errBox.hidden = false; return; }
    wsUrl = normalizeWsUrl(fieldVal('on-wsurl', ''));
    saveWsUrl(fieldVal('on-wsurl', '').trim().replace(/\/+$/, ''));
    if (wsUrl) { hostLive(readConfig(), name); return; }
    mode = 'mock';
    setConn('Local mock — no server needed');
    var res = ensureMock().createRoom(readConfig(), name, loadEmoji());
    if (res.error) { errBox.textContent = res.error; errBox.hidden = false; return; }
    roomCode = res.code;
    attachClient(res.client);
    mySeat = res.client.seat;
    view = 'lobby';
    render();
  }

  function joinGame() {
    var code = fieldVal('on-code', '').toUpperCase().trim();
    var name = fieldVal('on-join-name', '').trim();
    var errBox = $('online-error2');
    clearErrors();
    lastAction = 'join';
    if (!isValidRoomCode(code)) { errBox.textContent = 'Enter the 6-letter room code.'; errBox.hidden = false; return; }
    if (!name) { errBox.textContent = 'Enter your name to join.'; errBox.hidden = false; return; }
    wsUrl = normalizeWsUrl(fieldVal('on-wsurl', ''));
    saveWsUrl(fieldVal('on-wsurl', '').trim().replace(/\/+$/, ''));

    pendingAway = !!($('on-join-away') && $('on-join-away').checked);
    if (wsUrl) { joinLive(code, name); return; }
    mode = 'mock';
    setConn('Local mock — no server needed');
    var res = ensureMock().connect(code, name);
    if (res.error) { errBox.textContent = res.error; errBox.hidden = false; return; }
    roomCode = code;
    attachClient(res.client);
    mySeat = res.client.seat;
    view = 'lobby';
    render();
  }

  function liveAdapter(url, code, name, firstMsg, emoji) {
    var nc = new NetClient();
    var relayHost = url.indexOf('wss://') === 0 ? url.slice(6)
      : url.indexOf('ws://') === 0 ? url.slice(5) : url;
    var everConnected = false;
    var adapter = {
      send: function (m) { nc.send(m); },
      close: function () { nc.close(); },
      onmessage: null, seat: -1
    };

    nc.onopen = function () {
      everConnected = true;
      nc.send(firstMsg);
      setConn('Live relay — ' + relayHost);
      clearErrors();
    };
    nc.onmessage = function (m) { if (adapter.onmessage) adapter.onmessage(m); };
    nc.onerror = function () {  };
    nc.onreconnecting = function () { setConn('Reconnecting…'); };
    nc.onclose = function () {

      setConn('Disconnected');
      showError(everConnected
        ? 'Connection lost. Leave and rejoin to get back in.'
        : 'Could not reach the relay. Check the URL.');
    };
    nc.connect(url + '/room/' + code + '/ws?name=' + encodeURIComponent(name) + (emoji ? '&emoji=' + encodeURIComponent(emoji) : ''),
               { autoReconnect: true, maxTries: 12 });

    if (!window.__psVisHandler) {
      window.__psVisHandler = true;
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && mode === 'live' && client && client.reconnect) {
          try { client.reconnect(); } catch (e) { quiet(e); }
        }
      });
    }
    mode = 'live';
    setConn('Live relay — ' + relayHost);
    roomCode = code;
    attachClient(adapter);
    view = 'lobby';
    render();
  }

  function hostLive(config, name) {
    var code = makeRoomCode();
    var emoji = loadEmoji();
    liveAdapter(wsUrl, code, name, { t: 'create', config: config, name: name, emoji: emoji }, emoji);
  }

  function joinLive(code, name) {
    var emoji = loadEmoji();
    liveAdapter(wsUrl, code, name, { t: 'join', name: name, emoji: emoji }, emoji);
  }

  function renderLobby() {
    var v = $('online-view');
    v.classList.add('online-scroll');
    var lob = lastLobby;
    if (!lob) { renderHome(); return; }
    var cfg = lob.config;
    var players = lob.players.slice().sort(function (a, b) { return a.seat - b.seat; });
    var rows = players.map(function (p) {
      return '<div class="player-row"><span class="avatar">' + esc(p.emoji || (p.seat === mySeat ? loadEmoji() : '👤')) + '</span>' +
        '<span class="pname">' + esc(p.name) + '</span>' +
        (p.isHost ? '<span class="host-crown" title="Host">👑</span>' : '') +
        (!p.connected ? '<span class="hint">reconnecting…</span>' : '') +
        '<span class="seat-tag">Seat ' + (p.seat + 1) + '</span></div>';
    }).join('');

    v.innerHTML =
      '<h2>' + esc(cfg.tableName) + ' <span class="beta-tag">BETA</span></h2>' +
      (lob.champion ? '<p class="subtitle">🏆 Last game won by <b>' + esc(lob.champion) + '</b></p>' : '') +
      '<div class="lobby-code-row"><div class="lobby-code" id="on-code-big">' + esc(lob.code) + '</div>' +
      '<button id="on-copy" class="ghost">Copy invite</button></div>' +
      '<p class="hint">Share the code — friends open the <b>Online</b> tab here and join. ' +
      (mode === 'mock' ? 'Prototype runs in this page only; cross-device play needs the worker relay.' : 'Connected via live relay.') + '</p>' +
      '<div class="settings-summary">' + cfg.maxPlayers + ' max · ' + fmt(cfg.startingStack) + ' starting stack · ' +
      'blinds ' + fmt(cfg.sb) + '/' + fmt(cfg.bb) +
      (cfg.turnTimerSec > 0 ? ' · ' + cfg.turnTimerSec + 's turn timer' : ' · no turn timer') + '</div>' +
      '<h3>Players (' + players.length + '/' + cfg.maxPlayers + ')</h3>' +
      '<div class="player-list">' + rows + '</div>' +
      '<div class="online-row">' +
      (isHost ? '<button id="on-start" class="primary"' + (players.length < 2 ? ' disabled' : '') + '>Start game →</button>' : '<span class="hint">Waiting for the host to start…</span>') +
      (isHost && players.length < 2 ? '<span class="hint">Waiting for at least 1 more player.</span>' : '') +
      (isHost && mode === 'mock' ? '<button id="on-addbot" class="ghost">+ Add demo bot</button>' : '') +
      '<button id="on-leave" class="ghost">Leave</button>' +
      '</div>' +
      chatHtml() +
      '<div id="online-error" class="on-error" hidden></div>';

    $('on-copy').onclick = function () {
      var code = lob.code;
      var done = function () { $('on-copy').textContent = 'Copied ✓'; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(done, function () { window.prompt('Copy room code:', code); });
      } else { window.prompt('Copy room code:', code); }
    };
    var startBtn = $('on-start');
    if (startBtn) startBtn.onclick = function () { client.send({ t: 'start' }); };
    var botBtn = $('on-addbot');
    if (botBtn) botBtn.onclick = function () {
      var r = server.addDemoBot(roomCode);
      if (r.error) showError(r.error);
    };
    $('on-leave').onclick = leave;
    wireChat();
    renderChat({ chat: freshestChat() });
  }

  function seatSlot(relativeIndex, n) {
    if (!(n > 1)) return 0;
    return Math.round(relativeIndex * 8 / n) % 8;
  }
  function seatPos(relativeIndex, n) {
    return UI.seatPos(seatSlot(relativeIndex, n), 8);
  }

  function renderTableView() {
    var v = $('online-view');
    v.classList.remove('online-scroll');
    var s = lastState;
    if (!s) { renderHome(); return; }

    var html =
      '<div class="online-table-top">' +
      '<div class="conn-pill"><span class="dot">●</span> ' + (mode === 'mock' ? 'Local mock' : 'Live') + '</div>' +
      '<div class="hand-info">' + esc(s.config.tableName) + (s.handNo ? ' · Hand #' + s.handNo : '') + '</div>' +
      '<div class="blinds-info">' + fmt(s.config.sb) + '/' + fmt(s.config.bb) + '</div>' +
      (roomCode ? '<button id="on-code-chip" class="ghost" title="Tap to copy room code">Room ' + esc(roomCode) + '</button>' : '') +
      (s.isHost && s.state === 'playing' ? '<button id="on-pause" class="ghost">' + (s.paused ? 'Resume' : 'Pause') + '</button>' : '') +
      (s.state === 'playing' ? '<button id="on-sitout" class="ghost">' + (meSittingOut(s) ? 'Back in' : 'Sit out') + '</button>' : '') +
      (s.state === 'playing' && meCanRebuy(s) ? '<button id="on-rebuy" class="ghost">Rebuy ' + fmt(s.config.startingStack) + '</button>' : '') +
      '<button id="on-ledger-toggle" class="ghost">📊</button>' +
      '<button id="on-tleave" class="ghost">Leave</button>' +
      '</div>' +
      '<div class="online-ledger" id="on-ledger" hidden></div>' +
      '<div class="felt online-felt" id="online-felt">' +
      '<div class="board-area"><div class="pot" id="on-pot"></div>' +
      '<div class="community" id="on-community"></div>' +
      '<div class="street-label" id="on-street"></div></div>' +
      '<div id="online-seats"></div>' +
      '<div class="online-paused" id="on-paused" hidden><div>⏸ Paused<span class="hint" id="on-paused-by"></span></div></div>' +
      '<div class="winner-banner" id="on-banner" hidden></div>' +
      '<button class="ghost" id="on-show-btn" hidden>👁 Show my cards</button>' +
      '</div>' +
      '<div class="hero-bar"><div class="hero-cards" id="on-hero"></div>' +
      '<div class="controls online-controls-row" id="on-controls"></div></div>' +
      '<div class="online-feed" id="on-feed"></div>' +
      chatHtml() +
      '<div id="online-error" class="on-error" hidden></div>';

    v.innerHTML = html;
    updateTableState(s);

    $('on-tleave').onclick = leave;
    var ccb = $('on-code-chip');
    if (ccb) ccb.onclick = function () {
      var code = roomCode;
      var done = function () { ccb.textContent = 'Copied ✓'; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(done, function () { window.prompt('Copy room code:', code); });
      } else { window.prompt('Copy room code:', code); }
    };
    var sob = $('on-sitout');
    if (sob) sob.onclick = function () { client.send({ t: 'sitout', out: !meSittingOut(lastState) }); };
    var pb = $('on-pause');
    if (pb) pb.onclick = function () { client.send({ t: s.paused ? 'resume' : 'pause' }); };
    wireChat();
    var rb = $('on-rebuy');
    if (rb) rb.onclick = function () { client.send({ t: 'rebuy' }); };
    var lg = $('on-ledger-toggle');
    if (lg) lg.onclick = function () {
      var p = $('on-ledger');
      if (p) p.hidden = !p.hidden;
    };
  }

  function updateTableState(s) {

    $('on-pot').textContent = 'Pot: ' + fmt(s.pot);
    var comm = $('on-community');
    comm.innerHTML = '';
    s.community.forEach(function (c) { comm.appendChild(UI.cardEl(c, true)); });
    $('on-street').textContent = s.street === 'preflop' ? '' : (s.street || '');

    var wrap = $('online-seats');
    wrap.innerHTML = '';
    var n = s.players.length;

    var winSet = {};
    (s.winners || []).forEach(function (w) { winSet[w.idx] = true; });
    var seatElsBySeat = {};
    var orderedPlayers = s.players.slice().sort(function (a, b) { return a.seat - b.seat; });
    var myIndex = 0;
    orderedPlayers.forEach(function (p, i) { if (p.seat === s.mySeat) myIndex = i; });
    orderedPlayers.forEach(function (p, i) {
      var pos = seatPos((i - myIndex + n) % n, n);
      var d = document.createElement('div');
      seatElsBySeat[p.seat] = d;
      d.className = 'seat' + (p.folded ? ' folded' : '') + (s.acting === p.seat ? ' to-act' : '') +
        (winSet[p.seat] ? ' winner' : '');
      d.style.left = pos.x + '%';
      d.style.top = pos.y + '%';
      var avatarEmoji = p.emoji || (p.seat === s.mySeat ? '🧑' : '👤');
      var badges = '';
      if (s.button === p.seat) badges += '<span class="pos-badge dealer" title="Dealer">D</span>';
      if (s.sbIdx === p.seat) badges += '<span class="pos-badge sb" title="Small blind">SB</span>';
      if (s.bbIdx === p.seat) badges += '<span class="pos-badge bb" title="Big blind">BB</span>';
      var who = '<div class="who"><span class="avatar">' + esc(avatarEmoji) + '</span>' +
        '<span class="pname">' + esc(p.name) + '</span>' +
        (p.isHost ? '<span class="host-crown">👑</span>' : '') + badges + '</div>';
      d.innerHTML = who +
        '<div class="pstack">' + fmt(p.stack) + '</div>' +
        '<div class="pbet">' + (p.bet > 0 ? 'bet ' + fmt(p.bet) : '') + '</div>' +
        '<div class="pcards"></div><div class="pact"></div>' +
        '<div class="timer-bar"><div class="timer-fill"></div></div>' +
        '<div class="timer-secs"></div>';
      var pc = d.querySelector('.pcards');
      if (p.hasCards) {

        var sdEntry = s.showdown && s.showdown.filter(function (r) { return r.seat === p.seat; })[0];
        var sd = (sdEntry && winSet[p.seat]) ? sdEntry : null;

        var sh = !sd && s.shown && s.shown.filter(function (r) { return r.seat === p.seat; })[0];

        if (sd) { sd.hole.forEach(function (c) { pc.appendChild(UI.cardEl(c, true)); }); }
        else if (sh) { sh.hole.forEach(function (c) { pc.appendChild(UI.cardEl(c, true)); }); }
        else if (p.seat !== s.mySeat) { pc.appendChild(UI.cardBackEl(true)); pc.appendChild(UI.cardBackEl(true)); }
      }
      if (!p.connected) d.classList.add('disconnected');
      if (p.sittingOut) {
        d.classList.add('sitting-out');
        var so = document.createElement('div');
        so.className = 'sitout-badge';
        so.textContent = 'Sitting out';
        d.appendChild(so);
      }
      wrap.appendChild(d);
    });

    var hero = $('on-hero');
    hero.innerHTML = '';
    if (s.hole && s.hole.length === 2) {
      s.hole.forEach(function (c) { hero.appendChild(UI.cardEl(c, true)); });
    }

    try {
      var sdWinners = (s.winners || []).filter(function (w) { return w.hand && !w.byFold; });
      if (sdWinners.length && s.community.length >= 3 && typeof evaluate7 === 'function') {
        var keyOf = function (c) { return c.r + '-' + c.s; };
        var boardWinKeys = {};
        sdWinners.forEach(function (w) {
          var holeW = null;
          var sdE = s.showdown && s.showdown.filter(function (r) { return r.seat === w.idx; })[0];
          if (sdE) holeW = sdE.hole;
          else if (w.idx === s.mySeat && s.hole) holeW = s.hole;
          if (!holeW) return;
          var best5 = evaluate7(holeW.concat(s.community)).best5 || [];
          var bestKeys = {};
          best5.forEach(function (c) { bestKeys[keyOf(c)] = true; });
          s.community.forEach(function (c) { if (bestKeys[keyOf(c)]) boardWinKeys[keyOf(c)] = true; });

          var seatEl = seatElsBySeat[w.idx] || null;
          var boxes = [];
          if (seatEl) boxes.push(seatEl.querySelector('.pcards'));
          if (w.idx === s.mySeat) boxes.push(hero);
          boxes.forEach(function (box) {
            if (!box) return;

            for (var cj = 0; cj < box.children.length && cj < holeW.length; cj++) {
              box.children[cj].classList.add(bestKeys[keyOf(holeW[cj])] ? 'card-win' : 'card-dim');
            }
          });
        });
        for (var bi = 0; bi < comm.children.length && bi < s.community.length; bi++) {
          comm.children[bi].classList.add(boardWinKeys[keyOf(s.community[bi])] ? 'card-win' : 'card-dim');
        }
      }
    } catch (e) { quiet(e); }

    updateTimerBar(s.timerMsLeft);

    var pausedEl = $('on-paused');
    pausedEl.hidden = !s.paused;
    if (s.paused) $('on-paused-by').textContent = 'by ' + s.pausedBy;

    if (s.hole && s.hole.length === 2) {
      try { window.__lastHole = JSON.stringify(s.hole); } catch (e) { quiet(e); }
    }
    var cachedHole = null;
    try { cachedHole = window.__lastHole ? JSON.parse(window.__lastHole) : null; } catch (e) { quiet(e); }
    var showBtn = $('on-show-btn');
    var handComplete = !!(s.winners && s.winners.length);
    var canShow = s.state === 'playing' && cachedHole && cachedHole.length === 2 &&
      !winSet[s.mySeat] &&
      !(s.shown && s.shown.some(function (r) { return r.seat === s.mySeat; })) &&
      handComplete;
    if (showBtn) {
      showBtn.hidden = !canShow;
      showBtn.onclick = function () {
        client.send({ t: 'show', hole: cachedHole });
        showBtn.hidden = true;
      };
    }

    var banner = $('on-banner');
    if (s.winners && s.winners.length) {

      var seenIdx = {};
      var wNames = [];
      s.winners.forEach(function (w) {
        if (seenIdx[w.idx]) return;
        seenIdx[w.idx] = true;
        var pl = s.players.filter(function (p) { return p.seat === w.idx; })[0];
        wNames.push(pl ? pl.name : 'Seat ' + w.idx);
      });
      var wTotal = s.winners.reduce(function (sum, w) { return sum + (w.amount || 0); }, 0);
      var wHand = (s.winners.filter(function (w) { return w.hand; })[0] || {}).hand || '';
      var sig = s.winners.map(function (w) { return w.idx + ':' + w.amount; }).join('|') + ':' + wHand;
      if (banner.dataset.sig !== sig) {
        banner.dataset.sig = sig;
        if (banner._splashT) { clearTimeout(banner._splashT); banner._splashT = null; }
        banner.className = 'winner-banner win-splash';
        banner.innerHTML = '<div class="wtitle">' +
          esc(wNames.join(' & ')) + (wNames.length > 1 ? ' win ' : ' wins ') + fmt(wTotal) +
          (wHand ? ' · ' + esc(wHand) : '') + '</div>';
        banner.hidden = false;
        banner._splashT = setTimeout(function () {
          banner._splashT = null;
          banner.hidden = true;
          banner.classList.remove('win-splash');
        }, 3200);
      }
    } else {
      if (banner._splashT) { clearTimeout(banner._splashT); banner._splashT = null; }
      banner.hidden = true;
      banner.classList.remove('win-splash');
      banner.dataset.sig = '';
    }

    var feed = $('on-feed');
    feed.innerHTML = '';
    s.recent.forEach(function (line) {
      var div = document.createElement('div');
      div.textContent = line;
      feed.appendChild(div);
    });

    renderChat(s);
    renderLedger(s);
    renderControls(s);
  }

  function updateTimerBar(msLeft) {
    var s = lastState;
    if (!s || s.turnTimerSec <= 0) return;
    var total = s.turnTimerSec * 1000;
    var pct = msLeft == null ? 0 : Math.max(0, Math.min(1, msLeft / total));
    var fills = document.querySelectorAll('#online-seats .seat.to-act .timer-fill');
    for (var i = 0; i < fills.length; i++) {
      fills[i].style.width = (pct * 100) + '%';
      fills[i].classList.toggle('low', pct < 0.25);
    }
    var secs = document.querySelectorAll('#online-seats .seat.to-act .timer-secs');
    for (var j = 0; j < secs.length; j++) {
      secs[j].textContent = msLeft == null ? '' : Math.ceil(msLeft / 1000) + 's';
    }
  }

  function meSittingOut(s) {
    if (!s || s.mySeat == null) return false;
    var me = s.players.filter(function (p) { return p.seat === s.mySeat; })[0];
    return !!(me && me.sittingOut);
  }
  function meCanRebuy(s) {
    if (!s || s.state !== 'playing' || s.mySeat == null) return false;
    var me = s.players.filter(function (p) { return p.seat === s.mySeat; })[0];
    return !!(me && me.stack < s.config.startingStack);
  }

  function renderLedger(s) {
    var box = $('on-ledger');
    if (!box || !s) return;
    var rows = s.players.slice().sort(function (a, b) { return a.seat - b.seat; }).map(function (p) {
      var invested = (p.buyins || 1) * s.config.startingStack;
      var net = p.stack - invested;
      var cls = net > 0 ? 'pos' : net < 0 ? 'neg' : '';
      return '<div class="ledger-row"><span>' + esc(p.name) + '</span>' +
        '<span class="hint">' + (p.buyins || 1) + '×in</span>' +
        '<span>' + fmt(p.stack) + '</span>' +
        '<span class="' + cls + '">' + (net >= 0 ? '+' : '') + fmt(net) + '</span></div>';
    }).join('');
    box.innerHTML = '<div class="ledger-head ledger-row"><span>Player</span><span>Buy-ins</span><span>Stack</span><span>Net</span></div>' + rows;
  }

  function renderControls(s) {
    var c = $('on-controls');
    c.innerHTML = '';
    function status(text) {
      var d = document.createElement('div');
      d.className = 'online-status';
      d.textContent = text;
      c.appendChild(d);
    }
    if (s.paused) { status('Paused by ' + s.pausedBy + ' — hang tight.'); return; }
    if (s.state !== 'playing') { status('Waiting…'); return; }
    if (meSittingOut(s)) { status('You are sitting out — tap "Back in" up top to rejoin.'); return; }
    if (!s.legal) {
      if (s.acting >= 0) {
        var ap = s.players.filter(function (p) { return p.seat === s.acting; })[0];
        status(ap && ap.seat === s.mySeat ? 'Your turn…' : 'Waiting for ' + (ap ? ap.name : 'player') + '…');
      } else {
        status(s.winners ? 'Hand complete.' : 'Dealing…');
      }
      return;
    }
    var legal = s.legal;
    function btn(label, cls, fn) {
      var b = document.createElement('button');
      b.className = 'ctl ' + cls;
      b.textContent = label;
      b.onclick = fn;
      c.appendChild(b);
      return b;
    }
    btn('Fold', 'danger', function () { client.send({ t: 'action', action: 'fold' }); });
    if (legal.canCheck) btn('Check', 'is-check', function () { client.send({ t: 'action', action: 'check' }); });
    else btn('Call ' + fmt(legal.callAmount), 'is-call', function () { client.send({ t: 'action', action: 'call' }); });
    var canBet = !!legal.canBet, canRaise = !!legal.canRaise;
    if (canBet || canRaise) {
      btn(canBet ? 'Bet' : 'Raise', 'is-raise', function () { openBetRow(s, canBet ? 'bet' : 'raise'); });
    }
  }

  function openBetRow(s, kind) {
    var c = $('on-controls');
    var legal = s.legal;
    var lo = legal.minBetTo || legal.minRaiseTo;
    var hi = legal.maxRaiseTo;
    var pot = s.pot;

    function targetFor(frac) {
      return Math.max(lo, Math.min(hi, Math.round(lo + frac * pot)));
    }
    c.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'bet-inline';
    var slider = document.createElement('input');
    slider.type = 'range'; slider.min = lo; slider.max = hi; slider.value = lo; slider.step = 1;
    var amt = document.createElement('span');
    amt.className = 'bet-amount';
    function refresh() { amt.textContent = fmt(parseInt(slider.value, 10)); }
    slider.oninput = refresh;
    refresh();
    wrap.appendChild(slider);
    wrap.appendChild(amt);
    [['Min', 0], ['½ Pot', 0.5], ['Pot', 1], ['Max', 99]].forEach(function (q) {
      var b = document.createElement('button');
      b.className = 'chip-btn';
      b.textContent = q[0];
      b.onclick = function () {
        slider.value = q[1] === 99 ? hi : targetFor(q[1]);
        refresh();
      };
      wrap.appendChild(b);
    });
    var okB = document.createElement('button');
    okB.className = 'ctl primary';
    okB.textContent = 'Confirm';
    okB.onclick = function () {
      client.send({ t: 'action', action: kind, amount: parseInt(slider.value, 10) });
    };
    var cancel = document.createElement('button');
    cancel.className = 'ctl ghost';
    cancel.textContent = 'Cancel';
    cancel.onclick = function () { renderControls(s); };
    c.appendChild(wrap);
    c.appendChild(okB);
    c.appendChild(cancel);
  }

  function render() {
    var oldInput = $('on-chat-input');
    var draft = oldInput ? oldInput.value : '';
    var hadFocus = !!(oldInput && document.activeElement === oldInput);
    var selStart = hadFocus ? oldInput.selectionStart : null;
    var selEnd = hadFocus ? oldInput.selectionEnd : null;
    if (view === 'lobby') renderLobby();
    else if (view === 'table') renderTableView();
    else renderHome();
    var newInput = $('on-chat-input');
    if (newInput && draft) newInput.value = draft;
    if (newInput && hadFocus) {
      newInput.focus();
      try { newInput.setSelectionRange(selStart, selEnd); } catch (e) { quiet(e); }
    }
  }

  return { show: show };
})();
