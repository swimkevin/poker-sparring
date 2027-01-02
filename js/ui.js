var UI = (function () {

  function quiet(e) { if (typeof window !== 'undefined' && window.__psDebug) console.error(e); }  function $(id) { return document.getElementById(id); }

  var screenListener = null;
  function setScreenListener(fn) { screenListener = fn; }

  function showScreen(name) {
    ['setup', 'table', 'pf', 'archetypes', 'exploit', 'hands', 'stats', 'learn', 'online'].forEach(function (s) {
      $('screen-' + s).hidden = (s !== name);
    });
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.nav === name || (name === 'pf' && b.dataset.nav === 'setup'));
    });
    window.scrollTo(0, 0);
    if (screenListener) { try { screenListener(name); } catch (e) { quiet(e); } }
  }

  var LEARN_BOOKS = [
    { title: 'The Theory of Poker', author: 'David Sklansky',
      blurb: 'The math bible: expected value, the Fundamental Theorem of Poker, and why every decision is a math problem.',
      url: 'https://en.wikipedia.org/wiki/The_Theory_of_Poker' },
    { title: "Harrington on Hold 'em", author: 'Dan Harrington & Bill Robertie',
      blurb: 'The tournament bible: surviving rising blinds, inflection points, and endgame play — from a world champion.',
      url: 'https://en.wikipedia.org/wiki/Harrington_on_Hold_%27em' },
    { title: 'Super/System', author: 'Doyle Brunson',
      blurb: 'The book that launched modern no-limit strategy — aggressive "power poker" from a two-time world champion.',
      url: 'https://en.wikipedia.org/wiki/Super/System' }
  ];
  var LEARN_SITES = [
    { title: 'Upswing Poker', author: 'Free articles + courses',
      blurb: 'Strategy content from elite pros — great free articles on fundamentals.',
      url: 'https://www.upswingpoker.com/' },
    { title: 'PokerCoaching', author: 'Jonathan Little',
      blurb: 'Free quizzes and hand reviews that drill exactly the spots this app trains.',
      url: 'https://pokercoaching.com/' },
    { title: 'PokerStrategy', author: 'Free since 2005',
      blurb: 'Beginner-friendly strategy articles covering every concept in the glossary below.',
      url: 'https://www.pokerstrategy.com/' }
  ];
  var GLOSSARY = [
    ['Nit / Rock', 'An extremely tight player who only plays premium hands. Easy to bluff, impossible to get paid by — when they bet, believe them.'],
    ['Calling Station', 'A loose-passive player who calls with almost anything and rarely raises. Never bluff them; value bet relentlessly.'],
    ['Maniac', 'An extremely loose-aggressive player who bets and raises constantly. Trap them with strong hands and call down lighter.'],
    ['TAG', 'Tight-Aggressive: plays few hands but plays them aggressively. The classic winning style — solid, disciplined, hard to exploit.'],
    ['LAG', 'Loose-Aggressive: plays many hands with constant pressure. Tricky and dangerous when skilled, spewy when not.'],
    ['VPIP', 'Voluntarily Put money In Pot: % of hands a player plays. ~15% is tight, ~25% is standard, 40%+ is loose.'],
    ['PFR', 'Pre-Flop Raise: % of hands a player raises before the flop. The gap between VPIP and PFR shows how passive someone is.'],
    ['Pot Odds', 'The price the pot offers you: a 150 call to win 600 means you need 20% equity to break even. The single most important math in poker.'],
    ['Implied Odds', 'What you might win on later streets if you hit your hand. Justifies some calls that pure pot odds reject — but only against players who pay off.'],
    ['Equity', 'Your share of the pot based on how often your hand wins right now. A flush draw on the flop has ~35% equity against top pair.'],
    ['Expected Value (EV)', 'The average outcome of a decision repeated many times. Winning poker = making +EV decisions, even when individual results sting.'],
    ['Bankroll Management', 'Only risking a small fraction of your poker money in any game, so bad luck (variance) can\'t wipe you out. Pros use 20-50 buy-ins.'],
    ['Variance', 'Short-term luck. You can play perfectly and lose for weeks; you can play badly and win tonight. Skill shows over thousands of hands.'],
    ['Tilt', 'Emotional play after bad beats — the #1 bankroll killer. Here the bots DO tilt (watch for the 🌡️ badge): bad beats and big losses make them play looser and call down lighter. Punish it with value bets, and keep your own cool.'],
    ['Position', 'Acting last is the biggest edge in poker: you see what everyone does first. Play tighter early, wider late.'],
    ['Blinds', 'Forced bets that start the action: the small blind and big blind. Stealing blinds is how tight players stay profitable.'],
    ['Ante', 'A small forced bet from everyone, used in later tournament stages to build pots and force action.'],
    ['3-Bet', 'The third bet preflop (re-raise). A 3-bet usually means real strength — or a player applying pressure.'],
    ['Continuation Bet', 'Betting the flop after raising preflop, whether you hit or not. Works because preflop raisers usually have the stronger range.'],
    ['Value Bet', 'Betting with a strong hand to get called by worse. Against calling stations, this is where all the money comes from.'],
    ['Bluff', 'Betting with a weak hand to make better hands fold. Works against tight players; lighting money on fire vs calling stations.'],
    ['Semi-Bluff', 'Betting with a draw: you win if they fold now OR if you hit later. The mathematically beautiful play.'],
    ['Slow Play', 'Checking a monster to trap. Great vs maniacs who bet for you; terrible vs passive players who\'ll never bet.'],
    ['Check-Raise', 'Checking to induce a bet, then raising. A power move that screams strength — use sparingly.'],
    ['Outs', 'Cards that improve your hand. A flush draw has 9 outs (~35% by the river). Rough rule: outs × 2 ≈ % per street.'],
    ['Draw', 'An unfinished hand needing one more card — flush draws, straight draws. A bare flush draw is about 35% against one pair; only combo draws are favorites.'],
    ['Push/Fold', 'Short-stack strategy (under ~12 big blinds): either shove all-in or fold. No calling, no small raises — the math demands it.'],
    ['ICM', 'Independent Chip Model: in tournaments, chips have diminishing value — survival near payouts matters more than accumulating.'],
    ['Bubble', 'The last spot before prize money. Medium stacks play terrified here; big stacks should attack relentlessly.'],
    ['Limp / Limper', 'Calling the big blind instead of raising — the weakest way to enter a pot. Strong players raise over limpers instead.'],
    ['Set', 'Three of a kind made with a pocket pair — you hold 7-7 and a 7 hits the board. A hidden monster: hard to spot, huge payoffs.'],
    ['Dead Money', 'Chips in the pot from players who already folded or just called weakly — free money for whoever wins the pot.'],
    ['Capped Range', 'A hand range with no monsters in it — someone who just called probably doesn\'t have aces. You can pressure a capped range.'],
    ['Overbet', 'A bet bigger than the pot. Usually a very strong hand or a big bluff — rarely anything in between.'],
    ['Air', 'A hand with no pair, no draw, nothing — pure bluffing material.'],
    ['The Nuts', 'The best possible hand on the current board. If you have the nuts, you cannot lose the hand.'],
    ['Bluff-Catch', 'Calling a bet with a medium hand, hoping the bettor is bluffing. Only works against players who bluff enough.']
  ];

  function renderLearn() {
    function cards(list, boxId) {
      var box = $(boxId);
      box.innerHTML = '';
      list.forEach(function (b) {
        var a = document.createElement('a');
        a.className = 'book-card';
        a.href = b.url; a.target = '_blank'; a.rel = 'noopener';
        a.innerHTML = '<div class="bk-title">' + escapeHtml(b.title) + '</div>' +
          '<div class="bk-author">' + escapeHtml(b.author) + '</div>' +
          '<div class="bk-blurb">' + escapeHtml(b.blurb) + '</div>' +
          '<div class="bk-link">Learn more ↗</div>';
        box.appendChild(a);
      });
    }
    cards(LEARN_BOOKS, 'book-list');
    cards(LEARN_SITES, 'site-list');
    var g = $('glossary');
    g.innerHTML = '';
    GLOSSARY.forEach(function (pair) {
      var d = document.createElement('details');
      d.className = 'gloss-card';
      d.innerHTML = '<summary class="gloss-term">' + escapeHtml(pair[0]) + '</summary>' +
        '<div class="gloss-def">' + escapeHtml(pair[1]) + '</div>';
      g.appendChild(d);
    });
  }

  function recordForHand(handNo) {
    if (typeof loadHandRecords !== 'function') return null;
    var recs = loadHandRecords() || [];
    for (var i = 0; i < recs.length; i++) if (recs[i].handNo === handNo) return recs[i];
    return null;
  }

  function renderLeaks() {
    var box = $('leak-list');
    box.innerHTML = '';
    var leaks = loadStats().leaks || [];
    if (!leaks.length) {
      box.innerHTML = '<p class="subtitle">No leaks spotted yet. Play some hands — the coach is watching. 👀</p>';
      return;
    }
    var byType = {};
    leaks.forEach(function (l) {
      byType[l.type] = byType[l.type] || { title: l.title, n: 0 };
      byType[l.type].n++;
    });
    var sum = document.createElement('div');
    sum.className = 'leak-summary';
    sum.innerHTML = Object.keys(byType).map(function (t) {
      return '<span class="leak-chip">' + escapeHtml(byType[t].title) + ' ×' + byType[t].n + '</span>';
    }).join('');
    box.appendChild(sum);
    leaks.slice(0, 12).forEach(function (l) {
      var d = document.createElement('div');
      d.className = 'leak-card';
      var rec = recordForHand(l.hand);
      var replayBtn = rec ? '<button class="ghost leak-replay" data-rec="' + escapeHtml(rec.id) + '">▶ Replay hand</button>' : '';
      d.innerHTML = '<div class="leak-head"><span class="leak-title">🩹 ' + escapeHtml(l.title) + '</span>' +
        '<span class="leak-meta">Hand #' + l.hand + ' · ' + escapeHtml(l.street) + ' · ' + escapeHtml(l.hole) + '</span></div>' +
        '<div class="leak-spot">' + escapeHtml(l.spot) + '</div>' + replayBtn +
        '<details class="leak-why"><summary>Why this matters</summary><div>' + escapeHtml(l.why) + '</div></details>';
      var rb = d.querySelector('.leak-replay');
      if (rb) rb.onclick = function () { if (typeof window.__openReplay === 'function') window.__openReplay(rb.dataset.rec); };
      box.appendChild(d);
    });
  }

  function cardEl(c, small) {
    var d = document.createElement('div');
    d.className = 'card' + (small ? ' small' : '') + (isRed(c) ? ' red' : '');

    try { d.setAttribute('role', 'img'); d.setAttribute('aria-label', rankName(c.r) + ' of ' + SUIT_NAMES[c.s]); } catch (e) { quiet(e); }
    var crank = document.createElement('div');
    crank.className = 'crank'; crank.textContent = rankChar(c.r);
    var csuit = document.createElement('div');
    csuit.className = 'csuit'; csuit.textContent = SUITS[c.s];
    d.appendChild(crank); d.appendChild(csuit);
    return d;
  }
  function cardBackEl(small) {
    var d = document.createElement('div');
    d.className = 'card back' + (small ? ' small' : '');
    try { d.setAttribute('role', 'img'); d.setAttribute('aria-label', 'Face-down card'); } catch (e) { quiet(e); }
    return d;
  }

  function dispName(a) {
    if (!a) return '';
    if (typeof NamePrefs !== 'undefined' && NamePrefs) return NamePrefs.displayName(a);
    return a.name || a.id || '';
  }

  function renderRoster(allBots, selected, max, onHint, onChange) {
    max = max || 5;
    var box = $('bot-roster');
    box.innerHTML = '';
    box._bots = allBots;
    box._selected = selected;
    box._max = max;
    box._onHint = onHint;
    var overrides = (typeof NamePrefs !== 'undefined' && NamePrefs) ? NamePrefs.getBotOverrides() : {};

    var order = [];
    allBots.forEach(function (b) { if (selected.has(b.id)) order.push(b.id); });
    allBots.forEach(function (b) {
      var btn = document.createElement('button');
      var isSel = selected.has(b.id);
      btn.className = 'roster-card' + (isSel ? ' selected' : '');
      var renamed = !!overrides[b.id];
      var badge = isSel ? '<span class="sel-num">' + (order.indexOf(b.id) + 1) + '</span>' : '';
      btn.innerHTML = badge +
        '<span class="emoji">' + escapeHtml(b.emoji) + '</span>' +
        '<span><div class="nm"><span class="nm-row"><span class="nm-text">' + escapeHtml(dispName(b)) + '</span>' +
        (renamed ? '<span class="renamed-tag" title="Default name: ' + escapeHtml(b.name) + '">renamed</span>' : '') +
        '<span class="rename-btn" role="button" tabindex="0" title="Rename ' + escapeHtml(b.name) + '">✎</span>' +
        '</span></div>' +
        '<div class="tg">' + escapeHtml(b.tagline) + '</div></span>' +
        '<span class="check">✓</span>';
      btn.onclick = function () {
        if (selected.has(b.id)) {
          if (selected.size <= 1) { if (onHint) onHint('Pick at least 1 opponent'); return; }
          selected.delete(b.id);
        } else {
          if (selected.size >= max) {
            if (onHint) onHint(max === 1 ? 'Heads-up is you vs 1 bot — deselect to swap' : 'Only ' + max + ' opponents for this mode — deselect one first');
            return;
          }
          selected.add(b.id);
        }
        renderRoster(allBots, selected, max, onHint, onChange);
        if (onChange) onChange();
      };
      var rbtn = btn.querySelector('.rename-btn');
      rbtn.onclick = function (e) { e.stopPropagation(); openRename(btn, b); };
      rbtn.onkeydown = function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openRename(btn, b); }
      };
      box.appendChild(btn);
    });
  }

  function openRename(cardBtn, b) {
    var nmRow = cardBtn.querySelector('.nm-row');
    if (!nmRow || nmRow.querySelector('input')) return;
    nmRow.innerHTML = '';
    var input = document.createElement('input');
    input.className = 'rename-input';
    input.value = dispName(b);
    input.maxLength = 18;
    input.setAttribute('aria-label', 'Rename ' + b.name + ' (empty resets)');
    var done = false;
    function nameTaken(v) {
      var low = v.trim().toLowerCase();
      if (!low) return false;
      var bots = ($('bot-roster') && $('bot-roster')._bots) || [];
      for (var i = 0; i < bots.length; i++) {
        if (bots[i].id !== b.id && dispName(bots[i]).toLowerCase() === low) return true;
      }
      if (typeof NamePrefs !== 'undefined' && NamePrefs) {
        var un = (NamePrefs.getUsername() || '').trim().toLowerCase();
        if (un && un === low) return true;
      }
      return false;
    }
    function finish(save) {
      if (done) return; done = true;
      if (save && typeof NamePrefs !== 'undefined' && NamePrefs) {
        if (nameTaken(input.value)) {
          done = false;
          input.classList.add('rename-dup');
          input.setAttribute('aria-invalid', 'true');
          input.title = 'That name is already taken at this table';
          input.focus();
          return;
        }
        NamePrefs.setBotOverride(b.id, input.value);
      }
      var box = $('bot-roster');
      renderRoster(box._bots || [], box._selected || new Set(), box._max || 5, box._onHint);
    }
    input.onclick = function (e) { e.stopPropagation(); };
    input.onkeydown = function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      else if (e.key === 'Escape') finish(false);
    };
    input.onblur = function () { finish(true); };
    nmRow.appendChild(input);
    input.focus();
    input.select();
  }

  var SEAT_COUNT = 8;
  function seatPos(i, n) {

    var narrow = (typeof window !== 'undefined' && window.innerWidth < 640);
    if (narrow) {

      var mobilePos = [
        { x: 50, y: 52 },
        { x: 24.2, y: 45.6 },
        { x: 13.5, y: 30 },
        { x: 24.2, y: 14.4 },
        { x: 50, y: 8 },
        { x: 75.8, y: 14.4 },
        { x: 86.5, y: 30 },
        { x: 75.8, y: 45.6 },
      ];
      return mobilePos[i] || { x: 50, y: 50 };
    }

    var desktopPos = [
      { x: 50, y: 82 },
      { x: 18, y: 68 },
      { x: 8, y: 45 },
      { x: 22, y: 26 },
      { x: 50, y: 18 },
      { x: 78, y: 26 },
      { x: 92, y: 45 },
      { x: 82, y: 68 },
    ];
    return desktopPos[i] || { x: 50, y: 50 };
  }

  function buildSeats() {

    var box = $('seats');
    box.innerHTML = '';
    for (var i = 0; i < SEAT_COUNT; i++) {
      var pos = seatPos(i, SEAT_COUNT);
      var s = document.createElement('div');
      s.className = 'seat'; s.id = 'seat-' + i;
      s.style.left = pos.x + '%'; s.style.top = pos.y + '%';
      s.innerHTML = '<div class="who"><span class="avatar"></span><span class="pname"></span></div>' +
        '<div class="pstack"></div><div class="pcards"></div>' +
        '<div class="pbet"></div><div class="pact"></div>';
      box.appendChild(s);
    }
  }

  var lastPact = {};

  function cardKey(c, faceUp) { return (faceUp ? 'U' : 'D') + c.r + '-' + c.s; }

  function syncCards(el, cards, faceUp, small) {
    var want = cards.map(function (c) { return cardKey(c, faceUp); });
    var p = 0;
    while (p < want.length && p < el.children.length && el.children[p]._ckey === want[p]) p++;
    while (el.children.length > p) el.removeChild(el.lastChild);
    for (var j = p; j < cards.length; j++) {
      var n = faceUp ? cardEl(cards[j], small) : cardBackEl(small);
      n._ckey = want[j];
      el.appendChild(n);
    }
  }

  function setTextFx(el, txt) {
    var s = String(txt);
    if (!el || el.textContent === s) return;
    el.textContent = s;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  function setPact(el, seatIdx, txt) {
    var s = txt || '';
    if (lastPact[seatIdx] === s) { if (el.textContent !== s) el.textContent = s; return; }
    lastPact[seatIdx] = s;
    el.textContent = s;
    el.classList.remove('pop');
    void el.offsetWidth;
    if (s) el.classList.add('pop');
  }

  function chipFly(seatIdx) {
    try {
      var seat = $('seat-' + seatIdx);
      var pot = $('pot-display');
      if (!seat || !pot) return;
      var a = seat.getBoundingClientRect(), b = pot.getBoundingClientRect();
      if (!a.width || !b.width) return;
      var chip = document.createElement('div');
      chip.className = 'chip-fly';
      chip.setAttribute('aria-hidden', 'true');
      chip.style.left = (a.left + a.width / 2) + 'px';
      chip.style.top = (a.top + a.height / 2) + 'px';
      document.body.appendChild(chip);
      void chip.offsetWidth;
      var dx = (b.left + b.width / 2) - (a.left + a.width / 2);
      var dy = (b.top + b.height / 2) - (a.top + a.height / 2);
      chip.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(0.55)';
      chip.style.opacity = '0.85';
      setTimeout(function () { if (chip.parentNode) chip.parentNode.removeChild(chip); }, 650);
    } catch (e) { quiet(e); }
  }

  function resetTableFx() {
    lastPact = {};
    try {
      var dead = document.querySelectorAll('.chip-fly');
      for (var i = 0; i < dead.length; i++) dead[i].parentNode.removeChild(dead[i]);
    } catch (e) { quiet(e); }
  }

  function renderTable(table, opts) {
    opts = opts || {};
    var n = table.players.length;

    setTextFx($('pot-display'), 'Pot: ' + fmt(table.potTotal()));
    syncCards($('community'), table.community, true, false);
    $('street-label').textContent = table.street === 'preflop' ? '' : table.street;

    var db = $('dealer-btn');
    if (!db) {
      db = document.createElement('div');
      db.id = 'dealer-btn'; db.className = 'dealer-btn'; db.textContent = 'D';
    }
    var bs = $('seat-' + table.button);
    if (bs && db.parentNode !== bs) bs.appendChild(db);

    table.players.forEach(function (p, i) {
      var s = $('seat-' + i);
      if (!s) return;
      s.classList.remove('empty');
      var heroEmoji = '🧑';
      try { heroEmoji = localStorage.getItem('ps_player_emoji') || '🧑'; } catch (e) { quiet(e); }
      s.querySelector('.avatar').textContent = p.isHero ? heroEmoji : (p.archetype ? p.archetype.emoji : '🤖');
      s.querySelector('.pname').textContent = p.name;

      var badges = '';
      if ((p.rebuys || 0) > 0) badges += '<span class="seat-badge rb" title="' + p.rebuys + ' rebuys">×' + p.rebuys + '</span>';
      if ((p.tilt || 0) > 0.55) badges += '<span class="seat-badge tilt" title="On tilt — playing looser">🌡️</span>';
      if (table.sbIdx === i) badges += '<span class="pos-badge sb" title="Small blind">SB</span>';
      if (table.bbIdx === i) badges += '<span class="pos-badge bb" title="Big blind">BB</span>';
      var who = s.querySelector('.who');
      var bg = who.querySelector('.badges');
      if (!bg) { bg = document.createElement('span'); bg.className = 'badges'; who.appendChild(bg); }
      bg.innerHTML = badges;
      setTextFx(s.querySelector('.pstack'), fmt(p.stack));
      setTextFx(s.querySelector('.pbet'), p.bet > 0 ? 'bet ' + fmt(p.bet) : '');
      setPact(s.querySelector('.pact'), i, (opts.lastActions && opts.lastActions[i]) || '');
      if (p.isHero) {

        var hpc = s.querySelector('.pcards');
        if (hpc.children.length) hpc.innerHTML = '';
        s.classList.remove('cards-up');
      } else {

        var reveal = opts.revealed && opts.revealed[i];
        if (reveal && !p.sittingOut && p.hole.length === 2) {
          syncCards(s.querySelector('.pcards'), p.hole, true, true);
          s.classList.add('cards-up');
        } else {
          var opc = s.querySelector('.pcards');
          if (opc.children.length) opc.innerHTML = '';
          s.classList.remove('cards-up');
        }
      }
      s.classList.toggle('folded', p.folded);
      s.classList.toggle('to-act', opts.acting === i && !table.handOver);
      s.classList.toggle('thinking', opts.acting === i && !p.isHero && !table.handOver);
      s.classList.toggle('winner', !!(opts.winners && opts.winners.indexOf(i) !== -1));
      s.classList.toggle('out', p.sittingOut || p.stack === 0);
    });

    for (var e = n; e < SEAT_COUNT; e++) {
      var es = $('seat-' + e);
      if (!es) continue;
      es.classList.add('empty');
      es.classList.remove('to-act', 'thinking', 'winner', 'folded', 'out', 'cards-up');
      es.querySelector('.avatar').textContent = '💺';
      es.querySelector('.pname').textContent = 'Open';
      es.querySelector('.pstack').textContent = '';
      es.querySelector('.pbet').textContent = '';
      es.querySelector('.pact').textContent = '';
      var ebg = es.querySelector('.who .badges');
      if (ebg) ebg.innerHTML = '';
      es.querySelector('.pcards').innerHTML = '';
    }

    var hero = null;
    for (var h = 0; h < table.players.length; h++) {
      if (table.players[h].isHero) { hero = table.players[h]; break; }
    }
    hero = hero || table.players[0];
    var hc = $('hero-cards');
    if (hc) {
      if (hero && !hero.sittingOut && hero.hole && hero.hole.length === 2) {
        syncCards(hc, hero.hole, true, false);
      } else {
        syncCards(hc, [], true, false);
      }
    }
    var hi = $('hero-info');
    if (hi && hero) {
      var hb = '';
      if (table.sbIdx === 0) hb += ' <span class="pos-badge sb">SB</span>';
      if (table.bbIdx === 0) hb += ' <span class="pos-badge bb">BB</span>';
      hi.innerHTML = escapeHtml(hero.name) + ' · ' + fmt(hero.stack) + hb;
    }

    var hd = $('hero-hand-desc');
    if (hd) {
      var desc = '';
      if (hero && !hero.sittingOut && !hero.folded && hero.hole && hero.hole.length === 2) {
        var comm = table.community || [];
        if (comm.length >= 3) {
          try { desc = describeHand(evaluate(hero.hole.concat(comm))); } catch { desc = ''; }
        } else if (hero.hole[0].r === hero.hole[1].r) {
          desc = 'Pair of ' + rankName(hero.hole[0].r) + 's';
        } else {
          var sh = hero.hole.slice().sort(function (a, b) { return b.r - a.r; });
          desc = rankName(sh[0].r) + ' ' + rankName(sh[1].r) + (sh[0].s === sh[1].s ? ' suited' : '');
        }
      }
      hd.textContent = desc;
    }
  }

  function setControls(cfg) {
    $('btn-fold').disabled = !cfg.fold;
    var cc = $('btn-checkcall');
    cc.textContent = cfg.checkCall.label; cc.disabled = !cfg.checkCall.enabled;
    var br = $('btn-betraise');
    br.textContent = cfg.betRaise.label; br.disabled = !cfg.betRaise.enabled;
    $('btn-allin').disabled = !cfg.allin.enabled;

    cc.classList.remove('is-check', 'is-call');
    if (cfg.checkCall.label.indexOf('Check') === 0) cc.classList.add('is-check');
    else if (cfg.checkCall.label.indexOf('Call') === 0) cc.classList.add('is-call');
    br.classList.remove('is-raise');
    if (cfg.betRaise.label === 'Bet' || cfg.betRaise.label === 'Raise') br.classList.add('is-raise');
  }
  function disableControls() {
    ['btn-fold', 'btn-checkcall', 'btn-betraise', 'btn-allin'].forEach(function (id) { $(id).disabled = true; });
    $('bet-panel').hidden = true;
  }

  function openBetPanel(minTo, maxTo, pot, isRaise, cb, opts) {
    opts = opts || {};
    var roundBets = !!opts.roundBets;

    var currentBet = opts.currentBet || 0;
    function snap(v) { return roundBets ? Math.round(v / 5) * 5 : Math.round(v); }
    function clamp(v) { return Math.max(minTo, Math.min(maxTo, snap(v))); }
    var panel = $('bet-panel');
    panel.hidden = false;
    var slider = $('bet-slider'), amtInput = $('bet-amount');
    function syncSlider(v) {
      slider.value = maxTo === minTo ? 0 : Math.round(1000 * (v - minTo) / (maxTo - minTo));
    }
    function setFromFrac(f) {

      var target = isRaise ? (currentBet + (pot * f)) : (pot * f);
      target = clamp(Math.round(target));
      syncSlider(target);
      paint(target);
    }
    function paint(v) { amtInput.value = String(v); }
    function typedAmount() {
      var raw = parseInt(String(amtInput.value).replace(/[^0-9]/g, ''), 10);
      return clamp(isNaN(raw) ? minTo : raw);
    }
    slider.oninput = function () {
      var t = minTo + (maxTo - minTo) * (slider.value / 1000);
      paint(clamp(t));
    };
    amtInput.onchange = function () {
      var v = typedAmount();
      paint(v);
      syncSlider(v);
    };
    amtInput.onkeydown = function (e) {
      if (e.key === 'Enter') { e.preventDefault(); $('btn-bet-confirm').click(); }
    };
    panel.querySelectorAll('.chip-btn').forEach(function (b) {
      b.onclick = function () { setFromFrac(parseFloat(b.dataset.frac)); };
    });

    var defTo = clamp(Math.round(isRaise ? (currentBet + pot * 0.25) : (pot * 0.25)));
    syncSlider(defTo); paint(defTo);
    $('btn-bet-confirm').onclick = function () {
      var t = typedAmount();
      panel.hidden = true;
      cb(t);
    };
    $('btn-bet-cancel').onclick = function () { panel.hidden = true; };
  }

  function log(html, cls) {
    var box = $('hand-log');
    var div = document.createElement('div');
    if (cls) div.className = cls;
    div.innerHTML = html;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }
  function clearLog() { $('hand-log').innerHTML = ''; }

  function coachTip(html, opts) {
    var c = $('coach-tip');
    var ct = document.querySelector('.mtab[data-tab="coach"]');
    if (!html) {
      c.hidden = true;
      if (ct) ct.classList.remove('has-new');
      return;
    }
    c.hidden = false;
    c.innerHTML = '<div class="coach-head">Coach</div>' + html;
    var panel = document.getElementById('mobile-panel');
    var coachOpen = panel && !panel.hidden && document.querySelector('.mtab.active[data-tab="coach"]');
    if (ct && !coachOpen && opts && opts.fresh) ct.classList.add('has-new');
  }

  function highlightWin(table, results) {
    var all = document.querySelectorAll('.card-win, .card-dim');
    for (var i = 0; i < all.length; i++) all[i].classList.remove('card-win', 'card-dim');
    var showdown = (results || []).filter(function (w) { return !w.uncalled && !w.byFold && w.best5; });
    if (!showdown.length || !table) return;
    function key(c) { return 'U' + c.r + '-' + c.s; }
    var boardKeys = {};
    table.community.forEach(function (c) { boardKeys[key(c)] = true; });
    var winBoard = {}, winHole = {};
    showdown.forEach(function (w) {
      var inBoard = {}, inHole = {};
      w.best5.forEach(function (c) {
        if (boardKeys[key(c)]) inBoard[key(c)] = true; else inHole[key(c)] = true;
      });
      Object.keys(inBoard).forEach(function (k) { winBoard[k] = true; });
      (w.winners || [w.idx]).forEach(function (idx) {
        winHole[idx] = winHole[idx] || {};
        Object.keys(inHole).forEach(function (k) { winHole[idx][k] = true; });
      });
    });
    var comm = $('community');
    if (comm) for (var b = 0; b < comm.children.length; b++) {
      comm.children[b].classList.add(winBoard[comm.children[b]._ckey] ? 'card-win' : 'card-dim');
    }
    table.players.forEach(function (p, idx) {
      var box = p.isHero ? $('hero-cards') : (function () { var s = $('seat-' + idx); return s ? s.querySelector('.pcards') : null; })();
      if (!box) return;
      var mine = winHole[idx] || {};
      for (var j = 0; j < box.children.length; j++) {
        box.children[j].classList.add(mine[box.children[j]._ckey] ? 'card-win' : 'card-dim');
      }
    });
  }

  function handWinAmount(e) {
    var total = 0;
    (e.winners || []).forEach(function (w) {
      var ids = w.winners || [w.idx];
      if (ids.indexOf(0) !== -1 && !w.uncalled) total += (w.each || w.amount);
    });
    return total || e.pot;
  }

  function firstWinnersTotal(e) {
    var winners = (e.winners || []).filter(function (w) { return !w.uncalled; });
    var w0 = winners[0] || (e.winners || [])[0];
    if (!w0) return 0;
    var key = (w0.winners || [w0.idx]).slice().sort().join(',');
    var total = 0, same = true;
    winners.forEach(function (w) {
      var k = (w.winners || [w.idx]).slice().sort().join(',');
      if (k !== key) same = false;
      else total += (w.each || w.amount);
    });
    return same ? total : (w0.each || w0.amount);
  }

  var splashTimer = null;
  function winnerBanner(html) {
    var w = $('winner-banner');
    hideHandEndControls();
    if (splashTimer) { clearTimeout(splashTimer); splashTimer = null; }
    if (!html) {
      w.hidden = true;
      w.classList.remove('win-splash');
      return;
    }

    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    var titleEl = tmp.querySelector('.wtitle');
    var title = titleEl ? titleEl.innerHTML : html;
    w.hidden = false;
    w.className = 'winner-banner win-splash';
    w.innerHTML = '<div class="wtitle">' + title + '</div>';
    splashTimer = setTimeout(function () {
      splashTimer = null;
      w.hidden = true;
      w.classList.remove('win-splash');
    }, 3200);
  }

  var handEndTimer = null;
  function showHandEndControls(o) {
    hideHandEndControls();

    var w = $('winner-banner');
    var bar = document.querySelector('#screen-table .hero-bar .controls');
    var host = bar || w;
    if (!host) { o.onNext(); return; }
    var row = document.createElement('div');
    row.id = 'handend-row';
    if (bar) row.style.cssText = 'display:flex;gap:0.5rem;width:100%;margin-top:0.5rem;';
    if (o.onShowHero) {
      var sh = document.createElement('button');
      sh.className = 'ghost'; sh.id = 'btn-show-hero';
      sh.textContent = '👁 Show my hand';
      if (bar) sh.style.flex = '1';
      sh.onclick = function () { sh.disabled = true; sh.textContent = 'Hand shown'; o.onShowHero(); };
      row.appendChild(sh);
    }
    if (o.onShowAll) {
      var sa = document.createElement('button');
      sa.className = 'ghost'; sa.id = 'btn-show-hands';
      sa.textContent = '👀 Show hands';
      if (bar) sa.style.flex = '1';
      sa.onclick = function () { sa.disabled = true; sa.textContent = 'Hands shown'; o.onShowAll(); };
      row.appendChild(sa);
    }
    var btn = document.createElement('button');
    btn.className = 'primary'; btn.id = 'btn-next-hand';
    btn.textContent = 'Next hand ▸';
    if (bar) btn.style.flex = '2';
    row.appendChild(btn);
    var hint = document.createElement('span');
    hint.className = 'fineprint';
    row.appendChild(hint);
    host.appendChild(row);

    var pauseBtn = document.createElement('button');
    pauseBtn.className = 'ghost'; pauseBtn.id = 'btn-pause-auto';
    pauseBtn.textContent = '\u23F8 Pause';
    if (bar) pauseBtn.style.flex = '1';
    row.appendChild(pauseBtn);
    var ms = o.autoMs || 8000;
    var remaining = ms, lastTick = Date.now(), paused = false;

    var away = false;
    handEndAwayCtl = {
      setAway: function (b) {
        if (b === away) return;
        away = b;
        if (!away) lastTick = Date.now();
      }
    };
    function tick() {
      if (paused || away) return;
      var now = Date.now();
      remaining -= (now - lastTick);
      lastTick = now;
      var s = Math.ceil(remaining / 1000);
      if (s <= 0) { hideHandEndControls(); o.onNext(); return; }
      hint.textContent = 'auto-dealing in ' + s + 's';
    }
    pauseBtn.onclick = function () {
      paused = !paused;
      if (paused) {
        pauseBtn.textContent = '\u25B6 Resume';
        hint.textContent = 'paused \u2014 review as long as you like';
      } else {
        pauseBtn.textContent = '\u23F8 Pause';
        lastTick = Date.now();
        tick();
      }
    };
    btn.onclick = function () { hideHandEndControls(); o.onNext(); };
    tick();
    handEndTimer = setInterval(tick, 500);
  }
  function hideHandEndControls() {
    if (handEndTimer) { clearInterval(handEndTimer); handEndTimer = null; }
    handEndAwayCtl = null;
    var row = $('handend-row');
    if (row && row.parentNode) row.parentNode.removeChild(row);
  }
  var handEndAwayCtl = null;
  function setHandEndAway(b) { if (handEndAwayCtl) handEndAwayCtl.setAway(b); }

  function modal(o) {

    var root = $('modal-root');
    root.innerHTML = '';
    var back = document.createElement('div');
    back.className = 'modal-back';
    var m = document.createElement('div');
    m.className = 'modal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', o.title);
    m.innerHTML = '<h3>' + o.title + '</h3><p>' + o.body + '</p>';
    var row = document.createElement('div');
    row.className = 'mrow';
    o.buttons.forEach(function (b) {
      var btn = document.createElement('button');
      btn.className = b.primary ? 'primary' : 'ghost';
      btn.textContent = b.label;
      btn.onclick = function () { root.innerHTML = ''; if (b.cb) b.cb(); };
      row.appendChild(btn);
    });
    m.appendChild(row);
    back.appendChild(m);
    root.appendChild(back);
  }

  function renderArchetypes(customs, onDelete) {
    var box = $('preset-list');
    box.innerHTML = '';
    ARCHETYPES.forEach(function (a) { box.appendChild(archCard(a, false, null)); });
    var cbox = $('custom-list');
    cbox.innerHTML = '';
    if (!customs.length) cbox.innerHTML = '<p class="subtitle">None yet — build one above.</p>';
    customs.forEach(function (a) { cbox.appendChild(archCard(a, true, onDelete)); });
  }
  function archCard(a, custom, onDelete) {
    var d = document.createElement('div');
    d.className = 'arch-card';
    var tourneyOnly = a.modes && a.modes.length === 1 && a.modes[0] === 'tourney';
    d.innerHTML = '<div class="ah"><span class="aemoji">' + escapeHtml(a.emoji) + '</span>' +
      '<span class="aname">' + escapeHtml(dispName(a)) + '</span>' +
      (tourneyOnly ? '<span class="beta-tag">Tournament only</span>' : '') + '</div>' +
      '<div class="atag">' + escapeHtml(a.tagline || '') + '</div>' +
      '<div class="adesc">' + escapeHtml(a.desc || '') + '</div>' +
      (a.beat ? '<div class="abeat"><b>How to beat:</b> ' + escapeHtml(a.beat) + '</div>' : '');
    if (custom && onDelete) {
      var del = document.createElement('button');
      del.className = 'ghost danger-text adel'; del.textContent = 'Delete';
      del.onclick = function () { onDelete(a.id); };
      d.appendChild(del);
    }
    return d;
  }

  var STAT_INFO = {
    'Hands': 'Total hands played. Everything else is built on this sample — bigger sample, more trustworthy.',
    'Win %': 'Hands won ÷ hands played. Short-term luck dominates this one; bb/100 measures skill better.',
    'bb / 100': 'Big blinds won per 100 hands = (profit in BB ÷ hands) × 100. The standard poker win-rate; 0–5 is solid. Needs hundreds of hands to mean anything — 20 is just when the number starts showing.',
    'VPIP %': 'Voluntarily Put money In Pot: % of hands you played preflop by calling or raising (posted blinds don\'t count). ~15% is tight, ~25% standard, 40%+ loose.',
    'PFR %': 'Pre-Flop Raise: % of hands you raised preflop. The VPIP–PFR gap measures passivity — tight-aggressive players keep it small.',
    'Aggr. factor': 'Aggression Factor = (postflop bets + raises) ÷ postflop calls. Under 1 is passive, 1.5–3 is solid tight-aggressive play, 3+ is maniac territory.',
    'Biggest pot': 'The largest pot you\'ve won, shown in chips.'
  };
  function closeStatTips() {
    Array.prototype.forEach.call(document.querySelectorAll('.stat-tip.show'),
      function (t) { t.classList.remove('show'); });
  }
  function renderStats() {
    var s = loadStats(), d = derivedStats(s);

    var bb100 = d.hands >= 20 ? d.bbPer100.toFixed(1) : '—';
    var noHands = d.hands === 0;
    var cards = [
      ['Hands', d.hands], ['Win %', noHands ? '—' : d.winRate.toFixed(1)],
      ['bb / 100', bb100], ['VPIP %', noHands ? '—' : d.vpip.toFixed(1)],
      ['PFR %', noHands ? '—' : d.pfr.toFixed(1)],
      ['Aggr. factor', noHands ? '—' : (d.af >= 99 ? '∞' : d.af.toFixed(2))],
      ['Biggest pot', noHands ? '—' : (d.biggestPotChips ? fmt(d.biggestPotChips) : d.biggestPotBB.toFixed(0) + ' bb')]
    ];
    var box = $('stat-cards');
    box.innerHTML = '';
    cards.forEach(function (c) {
      var el = document.createElement('div');
      el.className = 'stat-card';
      var title = c[0] === 'bb / 100' && d.hands < 20 ? ' title="Play hundreds of hands for a meaningful win rate"' : '';
      var info = STAT_INFO[c[0]]
        ? '<button class="stat-info" aria-label="What does ' + c[0] + ' mean?">ⓘ</button>' : '';
      el.innerHTML = '<div class="sk"' + title + '>' + c[0] + info + '</div>' +
        '<div class="sv"' + title + '>' + c[1] + '</div>' +
        (STAT_INFO[c[0]] ? '<div class="stat-tip" role="note">' + STAT_INFO[c[0]] + '</div>' : '');
      var btn = el.querySelector('.stat-info');
      if (btn) btn.onclick = function (e) {
        e.stopPropagation();
        var tip = el.querySelector('.stat-tip');
        var was = tip.classList.contains('show');
        closeStatTips();
        if (!was) tip.classList.add('show');
      };
      box.appendChild(el);
    });

    if (!closeStatTips._wired) {
      closeStatTips._wired = true;
      document.addEventListener('click', function () { closeStatTips(); });
    }
    drawSparkline(s.graph);
    renderLeaks();
    var at = $('arch-table');
    at.innerHTML = '';
    var ids = Object.keys(s.perArchetype);
    if (!ids.length) at.innerHTML = '<p class="subtitle">Play some hands to build your record.</p>';
    ids.forEach(function (id) {
      var a = s.perArchetype[id];
      var row = document.createElement('div');
      row.className = 'arch-table-row';
      var wr = a.hands ? Math.round(100 * a.won / a.hands) : 0;
      var handWord = a.hands === 1 ? 'hand' : 'hands';
      row.innerHTML = '<span class="ae">' + (a.emoji || '🤖') + '</span>' +
        '<span class="an">' + escapeHtml(dispName(a) || id) + '</span>' +
        '<span class="as">' + a.hands + ' ' + handWord + ' · won ' + a.won + ' (' + wr + '%)</span>';
      at.appendChild(row);
    });
    var hl = $('history-list');
    hl.innerHTML = '';
    if (!s.history.length) hl.innerHTML = '<p class="subtitle">No hands yet.</p>';

    s.history.slice(0, 10).forEach(function (h) {
      var row = document.createElement('div');
      row.className = 'hist-row expandable';
      var p = h.profitChips != null ? (h.profitChips > 0 ? 'pos' : h.profitChips < 0 ? 'neg' : '') : (h.profitBB >= 0 ? 'pos' : 'neg');
      var modeLabel = { cash: 'Cash', hu: 'Heads-up', tourney: 'Tournament', pushfold: 'Push/Fold' }[h.mode] || h.mode || '';
      row.innerHTML =
        '<button class="hist-main" aria-expanded="false">' +
          '<span>#' + h.n + '</span><span class="hc">' + h.hole.join(' ') + '</span>' +
          '<span>' + escapeHtml(h.result || '') + '</span>' +
          '<span class="' + p + '">' + chipDelta(h.profitChips, h.profitBB) + '</span>' +
          '<span class="wchevron" aria-hidden="true">▾</span>' +
        '</button>' +
        '<div class="hist-details" hidden>' +
          '<div class="hist-meta">' + escapeHtml(modeLabel) +
            (h.board ? ' · saw ' + (h.board >= 5 ? 'river' : h.board >= 4 ? 'turn' : h.board >= 3 ? 'flop' : 'preflop') : '') +
          '</div>' +
          (h.recId ? '<button class="ghost hist-replay" data-rec="' + escapeHtml(h.recId) + '">▶ Replay hand</button>' : '') +
        '</div>';
      var main = row.querySelector('.hist-main');
      var det = row.querySelector('.hist-details');
      main.onclick = function () {
        var exp = row.classList.toggle('expanded');
        main.setAttribute('aria-expanded', exp ? 'true' : 'false');
        det.hidden = !exp;
      };
      var rp = row.querySelector('.hist-replay');
      if (rp) rp.onclick = function (e) {
        e.stopPropagation();
        if (typeof window.__openReplay === 'function') window.__openReplay(rp.dataset.rec);
      };
      hl.appendChild(row);
    });
    if (s.history.length > 10) {
      var more = document.createElement('p');
      more.className = 'subtitle';
      more.textContent = 'Showing last 10 of ' + s.history.length + ' — full list in the Hands tab.';
      hl.appendChild(more);
    }
  }

  function drawSparkline(data) {
    var cv = $('sparkline');
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    if (!data.length) {
      ctx.fillStyle = '#8b96a5'; ctx.font = '14px sans-serif';
      ctx.fillText('Play hands to see your graph.', 20, H / 2);
      return;
    }
    var min = Math.min.apply(null, data.concat([0])), max = Math.max.apply(null, data.concat([0]));
    var range = (max - min) || 1;
    function X(i) { return 10 + (W - 20) * (i / Math.max(1, data.length - 1)); }
    function Y(v) { return H - 12 - (H - 24) * ((v - min) / range); }

    ctx.strokeStyle = '#2b3547'; ctx.beginPath();
    ctx.moveTo(0, Y(0)); ctx.lineTo(W, Y(0)); ctx.stroke();
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 2; ctx.beginPath();
    data.forEach(function (v, i) { if (i === 0) ctx.moveTo(X(i), Y(v)); else ctx.lineTo(X(i), Y(v)); });
    ctx.stroke();
    ctx.fillStyle = '#8b96a5'; ctx.font = '12px sans-serif';
    ctx.fillText(max.toFixed(0) + ' bb', 6, 14);
    ctx.fillText(min.toFixed(0) + ' bb', 6, H - 6);
  }

  function renderPFScenario(scn) {
    var sit = $('pf-situation');
    sit.innerHTML =
      pfItem('Your stack', scn.stackBB + ' bb') +
      pfItem('Position', scn.pos) +
      pfItem('Blinds', '1 / 2 bb') +
      pfItem('Opponents', scn.opponents.length);
    var opp = $('pf-opponents');
    opp.innerHTML = '';
    scn.opponents.forEach(function (o) {
      var d = document.createElement('div');
      d.className = 'pf-opp';
      d.innerHTML = o.emoji + ' ' + escapeHtml(o.name) +
        ' <span class="stack">' + o.stackBB + 'bb</span>' +
        (o.shoving ? ' <b>SHOVES</b>' : '');
      opp.appendChild(d);
    });
    var hc = $('pf-hero-cards');
    hc.innerHTML = '';
    scn.heroHole.forEach(function (c) { hc.appendChild(cardEl(c)); });
    $('pf-shove').textContent = scn.facingShove ? 'CALL' : 'SHOVE';
    $('pf-shove').id = 'pf-shove';
    $('pf-fold').style.display = '';
    $('pf-actions').style.display = '';
    $('pf-feedback').hidden = true;
    $('pf-next').hidden = true;
  }
  function pfItem(k, v) {
    return '<div class="pf-sit-item"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>';
  }
  function renderPFFeedback(fb) {
    $('pf-actions').style.display = 'none';
    var box = $('pf-feedback');
    box.hidden = false;
    box.className = 'pf-feedback ' + (fb.right ? 'correct' : 'wrong');
    box.innerHTML = '<div class="verdict">' + (fb.right ? '✓ Correct' : '✗ Off the mark') + '</div>' +
      '<div>' + escapeHtml(fb.explain) + '</div>';
    $('pf-next').hidden = false;
  }

  function fmtReplayDate(iso) {
    try {
      var d = new Date(iso);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' +
        d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    } catch { return ''; }
  }

  function openHandsModal(records) {
    var ov = $('hands-modal'), list = $('hands-modal-list');
    list.innerHTML = '';
    if (!records.length) {
      list.innerHTML = '<p class="subtitle">No saved hands yet — play a few and they will appear here.</p>';
    }
    records.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'hrow';
      var net = chipDelta(r.heroNet, r.heroNetBB);
      var netCls = r.heroNet > 0 ? 'pos' : r.heroNet < 0 ? 'neg' : '';
      var left = document.createElement('div');
      left.className = 'hrow-main';
      left.innerHTML = '<span class="hnum">Hand #' + r.handNo + '</span>' +
        '<span class="hdate">' + escapeHtml(fmtReplayDate(r.date)) + ' · ' + escapeHtml(r.mode) + '</span>' +
        '<span class="hres ' + netCls + '">' + escapeHtml(net) + '</span>';
      var hc = document.createElement('span');
      hc.className = 'hcards';
      (r.heroHole || []).forEach(function (c) { hc.appendChild(cardEl(c, true)); });
      left.appendChild(hc);
      row.appendChild(left);
      var story = document.createElement('div');
      story.className = 'rp-story hm-story';
      story.hidden = true;
      row.appendChild(story);
      row.style.cursor = 'pointer';
      row.onclick = function () {
        var open = story.hidden;
        story.hidden = !open;
        if (open && !story.innerHTML) story.innerHTML = handStoryHtml(r);
      };
      list.appendChild(row);
    });
    ov.hidden = false;
  }

  function closeHandsModal() { $('hands-modal').hidden = true; }

  var fbType = 'general';
  function openFeedbackModal() {
    var ov = $('feedback-modal');
    if (!ov) return;
    fbType = 'general';
    ov.querySelectorAll('.fb-type').forEach(function (b) {
      b.classList.toggle('sel', b.dataset.fbtype === fbType);
      b.onclick = function () {
        fbType = b.dataset.fbtype;
        ov.querySelectorAll('.fb-type').forEach(function (x) { x.classList.toggle('sel', x === b); });
      };
    });
    $('fb-title').value = '';
    $('fb-body').value = '';
    var err0 = $('fb-error');
    if (err0) { err0.textContent = ''; err0.hidden = true; }
    ov.hidden = false;
    setTimeout(function () { $('fb-title').focus(); }, 50);
  }
  function closeFeedbackModal() { var ov = $('feedback-modal'); if (ov) ov.hidden = true; }
  function submitFeedback() {
    var title = ($('fb-title').value || '').trim();
    var body = ($('fb-body').value || '').trim();
    if (!title) {
      var err = $('fb-error');
      if (err) { err.textContent = 'Add a short title first.'; err.hidden = false; }
      $('fb-title').focus(); return;
    }
    var prefix = fbType === 'bug' ? '[Bug] ' : fbType === 'idea' ? '[Idea] ' : '[Feedback] ';
    var lines = [
      body,
      '',
      '---',
      'App version: ' + (window.APP_VERSION || 'unknown'),
      'Browser: ' + navigator.userAgent,
      'Screen: ' + window.innerWidth + 'x' + window.innerHeight
    ];
    var url = 'https://github.com/swimkevin/poker-sparring/issues/new' +
      '?title=' + encodeURIComponent(prefix + title) +
      '&body=' + encodeURIComponent(lines.join('\n'));
    window.open(url, '_blank', 'noopener');
    closeFeedbackModal();
  }

  function renderHandList(records, onOpen) {
    var list = $('hand-list'), view = $('replay-view');
    view.hidden = true; view.innerHTML = '';
    list.hidden = false; list.innerHTML = '';
    if (!records.length) {
      list.innerHTML = '<p class="subtitle">No saved hands yet — play a few and they will appear here for replay.</p>';
      return;
    }
    records.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'hrow';
      var net = chipDelta(r.heroNet, r.heroNetBB);
      var netCls = r.heroNet > 0 ? 'pos' : r.heroNet < 0 ? 'neg' : '';
      var left = document.createElement('div');
      left.className = 'hrow-main';
      left.innerHTML = '<span class="hnum">Hand #' + r.handNo + '</span>' +
        '<span class="hdate">' + escapeHtml(fmtReplayDate(r.date)) + ' · ' + escapeHtml(r.mode) + '</span>' +
        '<span class="hres ' + netCls + '">' + escapeHtml(net) + '</span>';
      var hc = document.createElement('span');
      hc.className = 'hcards';
      (r.heroHole || []).forEach(function (c) { hc.appendChild(cardEl(c, true)); });
      left.appendChild(hc);
      var btn = document.createElement('button');
      btn.className = 'ghost rp-open';
      btn.textContent = 'Replay →';
      btn.setAttribute('aria-label', 'Replay hand ' + r.handNo);
      btn.onclick = function () { onOpen(r.id); };
      row.appendChild(left);
      row.appendChild(btn);
      list.appendChild(row);
    });
  }

  function describeReplayAction(a) {
    var who = a.name + (a.emoji ? ' ' + a.emoji : '');
    switch (a.action) {
      case 'fold': return who + ' folds';
      case 'check': return who + ' checks';
      case 'call': return who + ' calls ' + fmt(a.bet);
      case 'bet': return who + ' bets ' + fmt(a.amount);
      case 'raise': return who + ' raises to ' + fmt(a.amount);
      case 'sb': return who + ' posts small blind ' + fmt(a.amount);
      case 'bb': return who + ' posts big blind ' + fmt(a.amount);
      case 'ante': return who + ' posts ante ' + fmt(a.amount);
      default: return who + ' ' + a.action;
    }
  }

  function cardText(c) { return rankChar(c.r) + SUITS[c.s]; }

  function handStoryHtml(rec) {
    var html = '';

    var hands = rec.allHands || [];
    if (!hands.length && rec.heroHole && rec.heroHole.length === 2) {
      hands = [{ name: 'You', hole: rec.heroHole, isHero: true }];
    }
    if (hands.length) {
      html += '<div class="rp-hands-grid">';
      hands.forEach(function (h) {
        html += '<div class="rp-hand-cell' + (h.isHero ? ' hero' : '') + '">' +
          '<div class="rp-hand-who">' + (h.emoji ? escapeHtml(h.emoji) + ' ' : '') + escapeHtml(h.name) + '</div>' +
          '<div class="rp-hand-cards">';
        if (h.hole && h.hole.length === 2) {
          h.hole.forEach(function (c) {

            var rank = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J' }[c.r] || String(c.r);
            var suit = ['♠', '♥', '♦', '♣'][c.s] || '';
            var red = (c.s === 1 || c.s === 2) ? ' red' : '';
            html += '<span class="mini-card' + red + '">' + escapeHtml(rank) + escapeHtml(suit) + '</span>';
          });
        } else {
          html += '<span class="hint">—</span>';
        }
        html += '</div></div>';
      });
      html += '</div>';
    }
    var streetNames = { preflop: 'Pre-flop', flop: 'Flop', turn: 'Turn', river: 'River' };
    var sections = [], sec = null;
    (rec.timeline || []).forEach(function (e) {
      if (e.t === 'street') {
        sec = { street: e.street, board: e.community || [], pot: e.pot || 0, lines: [] };
        sections.push(sec);
      } else if (e.t === 'action') {
        var st = e.street || 'preflop';
        if (!sec || sec.street !== st) { sec = { street: st, board: null, pot: e.pot || 0, lines: [] }; sections.push(sec); }
        sec.lines.push(describeReplayAction(e));
        if (e.pot) sec.pot = e.pot;
      }
    });
    sections.forEach(function (s) {
      html += '<div class="rp-story-sec"><div class="rp-story-street">' +
        escapeHtml(streetNames[s.street] || s.street);
      if (s.board && s.board.length) {
        html += ' ' + s.board.map(function (c) { return escapeHtml(cardText(c)); }).join(' ');
      }
      html += ' <span class="hint">· pot ' + fmt(s.pot) + '</span></div>';
      s.lines.forEach(function (ln) {
        html += '<div class="rp-story-line">' + escapeHtml(ln) + '</div>';
      });
      html += '</div>';
    });

    var end = (rec.timeline || []).filter(function (e) { return e.t === 'end'; })[0];
    if (end && end.winners && end.winners.length) {
      html += '<div class="rp-story-result">' + end.winners.map(function (w) {
        var nm = w.names.map(escapeHtml).join(' & ');
        var label = w.uncalled ? ' takes back (uncalled)' : ' wins';
        return '<div>' + nm + escapeHtml(label) + ' <b>' + fmt(w.amount) + '</b>' +
          (w.hand ? ' <span class="hint">' + escapeHtml(w.hand) + '</span>' : '') + '</div>';
      }).join('') + '</div>';
    }
    if (rec.heroNet != null) {
      var hn = rec.heroNet;
      html += '<div class="rp-story-net ' + (hn > 0 ? 'pos' : hn < 0 ? 'neg' : '') + '">You ' +
        chipDelta(hn, rec.heroNetBB) + '</div>';
    }

    if (rec.coachNotes && rec.coachNotes.length) {
      html += '<div class="rp-coach"><div class="rp-coach-title">💡 Coach recap</div>';
      rec.coachNotes.forEach(function (ln) {
        var good = ln.charAt(0) === '+';
        html += '<div class="coach-recap-' + (good ? 'good' : 'bad') + '">' +
          escapeHtml(ln.slice(2)) + '</div>';
      });
      html += '</div>';
    }
    if (!html) html = '<p class="hint">No actions recorded for this hand.</p>';
    return html;
  }

  function renderHandStory(rec) {
    var list = $('hand-list'), view = $('replay-view');
    list.hidden = true; view.hidden = false; view.innerHTML = '';
    var head = document.createElement('div');
    head.className = 'rp-head';
    head.innerHTML = '<div><div class="rp-title">Hand #' + rec.handNo + '</div>' +
      '<div class="fineprint">' + escapeHtml(fmtReplayDate(rec.date)) + ' · ' + escapeHtml(rec.mode) +
      ' · blinds ' + fmt(rec.sb) + '/' + fmt(rec.bb) + '</div></div>';
    var back = document.createElement('button');
    back.className = 'ghost'; back.id = 'rp-back'; back.textContent = '← Hands';
    head.appendChild(back);
    view.appendChild(head);

    var toggle = document.createElement('div');
    toggle.className = 'rp-controls';
    toggle.innerHTML = '<button class="ghost" id="rp-steps">▶️ Step through</button>' +
      '<span class="fineprint">story view</span>';
    view.appendChild(toggle);

    var story = document.createElement('div');
    story.className = 'rp-story';
    story.innerHTML = handStoryHtml(rec);
    view.appendChild(story);
  }

  function renderReplay(rec, idx) {
    var list = $('hand-list'), view = $('replay-view');
    list.hidden = true; view.hidden = false; view.innerHTML = '';
    var st = replayState(rec, idx);
    var streetNames = { preflop: 'Pre-flop', flop: 'Flop', turn: 'Turn', river: 'River' };

    var head = document.createElement('div');
    head.className = 'rp-head';
    head.innerHTML = '<div><div class="rp-title">Hand #' + rec.handNo + '</div>' +
      '<div class="fineprint">' + escapeHtml(fmtReplayDate(rec.date)) + ' · ' + escapeHtml(rec.mode) +
      ' · blinds ' + fmt(rec.sb) + '/' + fmt(rec.bb) + (rec.ante ? ' (ante ' + fmt(rec.ante) + ')' : '') + '</div></div>';
    var back = document.createElement('button');
    back.className = 'ghost'; back.id = 'rp-back'; back.textContent = '← Hands';
    head.appendChild(back);
    view.appendChild(head);

    var board = document.createElement('div');
    board.className = 'rp-board';
    var heroRow = document.createElement('div');
    heroRow.className = 'rp-hero';
    var yl = document.createElement('span');
    yl.className = 'rp-you'; yl.textContent = 'You';
    heroRow.appendChild(yl);
    (rec.heroHole || []).forEach(function (c) { heroRow.appendChild(cardEl(c, true)); });
    board.appendChild(heroRow);
    var comm = document.createElement('div');
    comm.className = 'rp-community';
    if (!st.community.length) comm.innerHTML = '<span class="hint">no community cards yet</span>';
    st.community.forEach(function (c) { comm.appendChild(cardEl(c, true)); });
    board.appendChild(comm);
    var potLine = document.createElement('div');
    potLine.className = 'rp-pot';
    potLine.innerHTML = 'Pot: <b>' + fmt(st.pot) + '</b> <span class="hint">· ' +
      escapeHtml(streetNames[st.street] || st.street) + '</span>';
    board.appendChild(potLine);
    view.appendChild(board);

    var acts = document.createElement('div');
    acts.className = 'rp-actions';
    acts.setAttribute('aria-live', 'polite');
    if (!st.actions.length) {
      acts.innerHTML = '<div class="hint">No actions yet — step forward.</div>';
    } else {
      st.actions.forEach(function (a) {
        var line = document.createElement('div');
        line.className = 'rp-act';
        line.innerHTML = '<span class="rp-street">' + escapeHtml(a.street) + '</span> ' +
          escapeHtml(describeReplayAction(a));
        acts.appendChild(line);
      });
      acts.scrollTop = acts.scrollHeight;
    }
    view.appendChild(acts);

    if (st.done && st.winners && st.winners.length) {
      var res = document.createElement('div');
      res.className = 'rp-result';
      res.innerHTML = st.winners.map(function (w) {
        var nm = w.names.map(escapeHtml).join(' &amp; ');
        var label = w.uncalled ? ' takes back (uncalled)' : w.byFold ? ' win' : ' win';
        return '<div>' + nm + escapeHtml(label) + ' <b>' + fmt(w.amount) + '</b>' +
          (w.hand ? ' <span class="hint">' + escapeHtml(w.hand) + '</span>' : '') + '</div>';
      }).join('');
      view.appendChild(res);
    }

    var ctl = document.createElement('div');
    ctl.className = 'rp-controls';
    function mkBtn(id, label, disabled, title) {
      var b = document.createElement('button');
      b.className = 'ghost'; b.id = id; b.textContent = label;
      b.disabled = !!disabled;
      if (title) b.title = title;
      return b;
    }
    ctl.appendChild(mkBtn('rp-start', '⏮ Start', idx <= 0));
    ctl.appendChild(mkBtn('rp-prev', '◀ Prev', idx <= 0));
    ['preflop', 'flop', 'turn', 'river'].forEach(function (s) {
      var b = mkBtn('rp-street-' + s, streetNames[s], false, 'Jump to ' + streetNames[s]);
      b.dataset.street = s;
      ctl.appendChild(b);
    });
    ctl.appendChild(mkBtn('rp-next', 'Next ▶', st.done));
    ctl.appendChild(mkBtn('rp-end', 'End ⏭', st.done));
    ctl.appendChild(mkBtn('rp-story', '📖 Story', false, 'Read the full hand as a story'));
    view.appendChild(ctl);

    var prog = document.createElement('div');
    prog.className = 'fineprint rp-progress';
    prog.textContent = 'Step ' + st.idx + ' of ' + st.total;
    view.appendChild(prog);
  }

  function fmt(n) {
    n = Math.round(n);
    return n.toLocaleString('en-US');
  }

  function chipDelta(chips, bb) {
    if (chips == null || isNaN(chips)) {
      var b = Math.round((bb || 0) * 10) / 10;
      return (b >= 0 ? '+' : '') + b + ' bb';
    }
    var c = Math.round(chips);
    return (c > 0 ? '+' : '') + fmt(c);
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function setBankroll(chips) {
    var el = $('bankroll-chip');
    var c = Math.round(chips);
    el.textContent = (c > 0 ? '+' : '') + fmt(c);
    el.className = 'bankroll ' + (c > 0 ? 'pos' : c < 0 ? 'neg' : '');
  }

  return {
    showScreen: showScreen, renderRoster: renderRoster, setScreenListener: setScreenListener,
    buildSeats: buildSeats, seatPos: seatPos, renderTable: renderTable,
    cardEl: cardEl, cardBackEl: cardBackEl,
    setControls: setControls, disableControls: disableControls, openBetPanel: openBetPanel,
    log: log, clearLog: clearLog, coachTip: coachTip, winnerBanner: winnerBanner, modal: modal,
    highlightWin: highlightWin,
    showHandEndControls: showHandEndControls, hideHandEndControls: hideHandEndControls,
    setHandEndAway: setHandEndAway,
    handWinAmount: handWinAmount, firstWinnersTotal: firstWinnersTotal,
    renderArchetypes: renderArchetypes, renderStats: renderStats, renderLearn: renderLearn,
    renderPFScenario: renderPFScenario, renderPFFeedback: renderPFFeedback,
    renderHandList: renderHandList, renderReplay: renderReplay,
    openHandsModal: openHandsModal, closeHandsModal: closeHandsModal,
    openFeedbackModal: openFeedbackModal, closeFeedbackModal: closeFeedbackModal,
    submitFeedback: submitFeedback,
    renderHandStory: renderHandStory,
    dispName: dispName,
    chipFly: chipFly, resetTableFx: resetTableFx,
    fmt: fmt, escapeHtml: escapeHtml, setBankroll: setBankroll
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = UI;

(function initMobileTabs() {
  if (typeof document === 'undefined') return;
  var tabs = document.getElementById('mobile-tabs');
  var panel = document.getElementById('mobile-panel');
  var panelTitle = document.getElementById('mp-title');
  var panelBody = document.getElementById('mp-body');
  var closeBtn = document.getElementById('mp-close');
  if (!tabs || !panel) return;

  function syncTabBar() {
    var t = document.getElementById('screen-table');
    var o = document.getElementById('screen-online');
    var onGame = (t && !t.hidden) || (o && !o.hidden);
    tabs.style.display = onGame ? '' : 'none';
    if (!onGame) closePanel();
    var chatTab = tabs.querySelector('.mtab[data-tab="chat"]');
    if (chatTab) {
      var onOnline = !!(o && !o.hidden);
      chatTab.style.display = onOnline ? '' : 'none';
      if (!onOnline && !panel.hidden) {
        var active = tabs.querySelector('.mtab.active');
        if (active && active.dataset.tab === 'chat') closePanel();
      }
    }
  }

  function lockScroll() {
    var t = document.getElementById('screen-table');
    var o = document.getElementById('screen-online');
    var onOfflineGame = t && !t.hidden;

    var onOnlineGame = o && !o.hidden && !!document.querySelector('#online-view .online-felt');
    var onGame = onOfflineGame || onOnlineGame;
    document.body.style.overflow = onGame ? 'hidden' : '';
    document.body.style.position = onGame ? 'fixed' : '';
    document.body.style.width = onGame ? '100%' : '';
  }
  if (typeof MutationObserver !== 'undefined') {
    var scrollObs = new MutationObserver(function () { syncTabBar(); lockScroll(); });
    ['screen-table', 'screen-online'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) scrollObs.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    });
  }
  syncTabBar();
  lockScroll();

  function setActive(name) {
    tabs.querySelectorAll('.mtab').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === name);
    });
  }

  function closePanel() {
    restoreChat();
    panel.hidden = true;
    setActive('table');
  }

  function openPanel(name, title, fill) {
    panelTitle.textContent = title;
    panelBody.innerHTML = '';
    fill(panelBody);
    panel.hidden = false;
    setActive(name);
  }

  function fillCoach(body) {
    var src = document.getElementById('coach-tip');
    if (src && src.innerHTML.trim()) {
      body.innerHTML = src.innerHTML;
      var dupHead = body.querySelector('.coach-head');
      if (dupHead) dupHead.remove();
    } else {
      body.innerHTML = '<p class="fineprint">No tip right now — coach speaks up on your turn.</p>';
    }
  }

  function fillHistory(body) {

    var online = document.getElementById('screen-online') && !document.getElementById('screen-online').hidden;
    var src = online ? document.getElementById('on-feed') : document.getElementById('hand-log');
    body.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'hand-log';
    if (src) wrap.innerHTML = src.innerHTML;
    if (!wrap.innerHTML.trim()) wrap.innerHTML = '<p class="fineprint">No hands yet.</p>';
    body.appendChild(wrap);
    var replay = document.createElement('button');
    replay.className = 'ghost'; replay.style.marginTop = '0.75rem';
    replay.textContent = '📖 Open full hand replayer';
    replay.onclick = function () { closePanel(); if (UI.openHandList) UI.openHandList(); else UI.showScreen('hands'); };
    body.appendChild(replay);
  }

  var chatHome = null, chatNode = null;
  function fillChat(body) {
    body.innerHTML = '';
    var chat = document.querySelector('#screen-online .online-chat');
    if (chat) {
      if (!chatHome) { chatHome = chat.parentNode; chatNode = chat; }
      chat.style.display = 'block';
      body.appendChild(chat);
    } else {
      body.innerHTML = '<p class="fineprint">Chat is available in online games.</p>';
    }
  }
  function restoreChat() {
    if (chatNode && chatHome && chatNode.parentNode !== chatHome) {
      chatHome.appendChild(chatNode);
      chatNode.style.display = '';
    }
  }

  function fillMenu(body) {
    var mk = function (label, fn) {
      var b = document.createElement('button');
      b.className = 'ghost'; b.style.display = 'block';
      b.style.width = '100%'; b.style.marginBottom = '0.5rem'; b.style.textAlign = 'left';
      b.textContent = label; b.onclick = function () { closePanel(); fn(); };
      body.appendChild(b);
    };
    var online = document.getElementById('screen-online') && !document.getElementById('screen-online').hidden;
    if (online) {
      mk('⏸ Sit out / back in', function () { var b = document.getElementById('on-sitout'); if (b) b.click(); });
      mk('💰 Rebuy', function () { var b = document.getElementById('on-rebuy'); if (b) b.click(); });
      mk('← Leave table', function () { var b = document.getElementById('on-tleave'); if (b) b.click(); });
    } else {
      mk('⏩ Skip to next hand', function () { var b = document.getElementById('btn-skip'); if (b) b.click(); });
      mk('📊 View stats', function () { UI.showScreen('stats'); if (UI.renderStats) UI.renderStats(); });
      mk('← Leave table', function () { var b = document.getElementById('btn-leave'); if (b) b.click(); });
    }
  }

  tabs.addEventListener('click', function (e) {
    var btn = e.target.closest('.mtab');
    if (!btn) return;
    var tab = btn.dataset.tab;

    var isActive = btn.classList.contains('active') && !panel.hidden && tab !== 'table';
    if (tab === 'table' || isActive) { closePanel(); return; }
    if (tab === 'coach') {
      btn.classList.remove('has-new');
      if (UI.markCoachIntroSeen) UI.markCoachIntroSeen();
      openPanel('coach', '💡 Coach', fillCoach); return;
    }
    if (tab === 'history') { openPanel('history', '📖 History', fillHistory); return; }
    if (tab === 'chat') { openPanel('chat', '💬 Table chat', fillChat); return; }
    if (tab === 'menu') { openPanel('menu', '☰ Menu', fillMenu); return; }
  });
  if (closeBtn) closeBtn.onclick = closePanel;

  setInterval(function () {
    if (panel.hidden) return;
    var active = tabs.querySelector('.mtab.active');
    if (!active) return;
    if (active.dataset.tab === 'coach') fillCoach(panelBody);
    if (active.dataset.tab === 'history') fillHistory(panelBody);
    if (active.dataset.tab === 'chat') fillChat(panelBody);
  }, 1500);
})();
