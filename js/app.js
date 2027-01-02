(function () {
  'use strict';

  function quiet(e) { if (typeof window !== 'undefined' && window.__psDebug) console.error(e); }

  var APP_VERSION = '1.8.455';
  try { if (/[?&]psdebug=1/.test(location.search)) window.__psDebug = true; } catch (e) { quiet(e); }

  var COACH_INTRO_KEY = 'ps_coach_intro_seen';
  function coachIntroSeen() {
    try { return !!localStorage.getItem(COACH_INTRO_KEY); } catch (e) { quiet(e); return true; }
  }
  function markCoachIntroSeen() {
    try { localStorage.setItem(COACH_INTRO_KEY, '1'); } catch (e) { quiet(e); }
  }
  function coachIntroVisible() {
    try {
      var mobile = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
      if (!mobile) return true;
      var mp = document.getElementById('mobile-panel');
      return !!(mp && !mp.hidden && document.querySelector('.mtab.active[data-tab="coach"]'));
    } catch (e) { quiet(e); return true; }
  }
  try { if (typeof UI !== 'undefined') UI.markCoachIntroSeen = markCoachIntroSeen; } catch (e) { quiet(e); }
  function maybeCoachIntro() {
    if (coachIntroSeen()) return;
    UI.coachTip('New here? This is your <b>coach</b> — it explains every spot in plain English before you act. ' +
      'Tap <b>Learn</b> anytime for hand rankings. ' +
      '<button id="coach-intro-ok" class="ghost">Got it</button>');
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'coach-intro-ok') { markCoachIntroSeen(); UI.coachTip(null); }
    });
  }

  try { window.APP_VERSION = APP_VERSION; } catch (e) { quiet(e); }

  function updateReloadURL(pathname, v, hash) {
    return pathname + hash;
  }

  try { window.updateReloadURL = updateReloadURL; } catch (e) { quiet(e); }

  var DEFAULT_FLAGS = {
    headsUpMode: false,
    pushFoldTrainer: false,
    customBots: true
  };
  var PS_FLAGS = Object.assign({}, DEFAULT_FLAGS);

  try {
    var flagParam = new URLSearchParams(window.location.search).get('flags');
    if (flagParam) {
      flagParam.split(',').forEach(function (f) {
        f = f.trim();
        if (f in PS_FLAGS) PS_FLAGS[f] = true;
      });
    }

    var savedFlags = JSON.parse(localStorage.getItem('ps_feature_flags') || '{}');
    Object.keys(savedFlags).forEach(function (f) {
      if (f in PS_FLAGS && savedFlags[f]) PS_FLAGS[f] = true;
    });
  } catch (e) { quiet(e); }

  window.PS_FLAGS = PS_FLAGS;
  window.enableFlag = function (name) {
    if (!(name in PS_FLAGS)) return 'Unknown flag: ' + name;
    PS_FLAGS[name] = true;
    try {
      var s = JSON.parse(localStorage.getItem('ps_feature_flags') || '{}');
      s[name] = true;
      localStorage.setItem('ps_feature_flags', JSON.stringify(s));
    } catch (e) { quiet(e); }
    return name + ' enabled — refresh to see it.';
  };

  window.addEventListener('error', function (ev) {
    try {
      if (typeof UI !== 'undefined' && UI.log && document.getElementById('hand-log')) {
        UI.log('⚠️ Something glitched, but the table is safe and your stats are saved.', 'hl-leak');
      }
    } catch {  }
  });

  function $(id) { return document.getElementById(id); }

  var CUSTOM_KEY = 'ps_custom_bots_v1';
  function loadCustomBots() {
    try {
      var raw = localStorage.getItem(CUSTOM_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }
  function saveCustomBots(list) {
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(list)); } catch (e) { quiet(e); }
  }
  function allBots() { return ARCHETYPES.concat(loadCustomBots()); }
  function botById(id) { return getArchetype(id, loadCustomBots()); }

  function rosterBots() {
    var customs = loadCustomBots();
    var listed = ARCHETYPES.filter(function (b) {
      return !b.modes || b.modes.indexOf(mode) !== -1;
    });
    var alice = listed.filter(function (b) { return b.id === 'alice'; });
    var rest = listed.filter(function (b) { return b.id !== 'alice'; });
    return alice.concat(customs, rest);
  }

  var mode = 'cash';

  function rosterKey() { return 'ps_roster_' + mode + '_v1'; }
  function loadRoster() {
    try {
      var raw = localStorage.getItem(rosterKey());
      if (!raw) return null;
      var ids = JSON.parse(raw).filter(function (id) { return botById(id); });
      return ids.length ? ids : null;
    } catch { return null; }
  }
  function saveRoster() {
    try { localStorage.setItem(rosterKey(), JSON.stringify(Array.from(selectedBots))); }
    catch (e) { quiet(e); }
  }
  var selectedBots = new Set(loadRoster() || ['alice', 'donald', 'lag', 'rohan', 'amogh', 'nathan', 'shark']);
  var preHuSelection = null;

  function pruneSelection() {
    var available = rosterBots().map(function (b) { return b.id; });
    selectedBots = new Set(Array.from(selectedBots).filter(function (id) {
      return available.indexOf(id) !== -1;
    }));
    if (!selectedBots.size) selectedBots = new Set([available[0] || 'lag']);
  }

  function topUpRoster() {
    if (mode === 'hu') return;
    var defaults = mode === 'tourney'
      ? ['alice', 'donald', 'lag', 'rohan', 'amogh', 'nathan', 'pro']
      : ['alice', 'donald', 'lag', 'rohan', 'amogh', 'nathan', 'shark'];
    var before = selectedBots.size;

    var missing = defaults.filter(function (id) {
      return !selectedBots.has(id) && botById(id);
    });
    missing.forEach(function (id) {

      if (selectedBots.size >= 7) {
        var nonDefault = Array.from(selectedBots).filter(function (x) {
          return defaults.indexOf(x) === -1;
        })[0];
        if (nonDefault) selectedBots.delete(nonDefault);
      }
      if (selectedBots.size < 7) selectedBots.add(id);
    });
    if (selectedBots.size !== before) saveRoster();
  }

  function loadModeRoster() {
    var ids = loadRoster();
    if (ids) selectedBots = new Set(ids);
    else selectedBots = new Set(mode === 'tourney'
      ? ['alice', 'donald', 'lag', 'rohan', 'amogh', 'nathan', 'pro']
      : ['alice', 'donald', 'lag', 'rohan', 'amogh', 'nathan', 'shark']);
    pruneSelection();
    topUpRoster();
  }
  pruneSelection();
  topUpRoster();
  function maxOpp() { return mode === 'hu' ? 1 : 7; }
  function rosterOrderIds() { return rosterBots().map(function (b) { return b.id; }); }

  var rosterHintTimer = null;
  function rosterHint(msg) {
    var el = $('roster-hint');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (rosterHintTimer) clearTimeout(rosterHintTimer);
    rosterHintTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  var table = null;
  var evtQueue = [];
  var pumping = false;

  var awayFromTable = false;
  var pendingNextHand = false;

  function setAwayFromTable(away) {
    if (!table) away = false;
    if (away === awayFromTable) return;
    awayFromTable = away;
    try { UI.setHandEndAway(away); } catch (e) { quiet(e); }
    if (away) return;

    try {
      UI.renderTable(table, { lastActions: lastActions, button: table.button });
    } catch (e) { quiet(e); }
    if (pendingNextHand) {
      pendingNextHand = false;
      prepareNextHand();
      return;
    }
    if (waitingForHero) {
      setTurnStatus('Your turn', true);
      enableHeroControls();
    }
    pump();
  }
  var fastForward = false;
  var waitingForHero = false;
  var lastActions = {};
  var botThinkTimer = null;
  var pendingBot = null;
  var handCtx = null;
  var handRec = null;
  var coachDecisions = [];
  var pendingAdvice = null;
  var replay = null;
  var sessionStartChips = 0;

  var lastHeroEndStack;

  function refreshBankroll() {
    try {
      var st = (typeof loadStats === 'function') ? loadStats() : null;
      UI.setBankroll(st ? (st.profitChips || 0) : 0);
    } catch { UI.setBankroll(0); }
  }
  var tourney = null;
  var gameMode = 'cash';
  var cfg = { stack: 10000, sb: 50, bb: 100 };

  function tourLevels() {
    var sb0 = Math.max(1, cfg.sb || 5), bb0 = Math.max(2, cfg.bb || 10);

    var levels = [];
    for (var i = 0; i < 10; i++) {
      var mult = Math.pow(2, i);
      var sb = sb0 * mult, bb = bb0 * mult;
      var ante = i >= 3 ? Math.round(bb / 8 / 5) * 5 : 0;
      levels.push({ sb: sb, bb: bb, ante: ante });
    }
    return levels;
  }
  var TOUR_LEVELS = null;

  function onTableEvent(e) {
    evtQueue.push(e);
    pump();
  }

  function pump() {
    if (pumping || waitingForHero || awayFromTable || !evtQueue.length) return;
    pumping = true;
    var e = evtQueue.shift();
    var delay = handleEvent(e);
    if (fastForward) delay = Math.min(delay, 60);
    setTimeout(function () {
      pumping = false;
      pump();
    }, delay);
  }

  function pauseForHero() { waitingForHero = true; }
  function resumeFromHero() { waitingForHero = false; pump(); }

  function setTurnStatus(text, yours) {
    var el = $('turn-status');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('yours', !!yours);
  }

  function handleEvent(e) {
    switch (e.t) {
      case 'handStart': onHandStart(e); return 700;
      case 'action': onAction(e); return 200;
      case 'actionTaken': onActionTaken(e); return 450;
      case 'street': onStreet(e); return 1100;
      case 'handEnd': onHandEnd(e); return 3200;
      case 'tableBroken': onTableBroken(); return 500;
      default: return 200;
    }
  }

  function onHandStart(e) {
    lastActions = {};
    fastForward = false;
    setTurnStatus('', false);
    UI.resetTableFx();
    var skipBtn = $('btn-skip');
    if (skipBtn) skipBtn.hidden = false;
    UI.winnerBanner(null);
    UI.coachTip(null);
    maybeCoachIntro();
    UI.clearLog();
    var hero = table.players[0];
    handCtx = {
      startStack: (typeof lastHeroEndStack === 'number') ? lastHeroEndStack
        : (sessionStartChips || hero.stack),
      vpip: false, pfr: false,
      postBet: 0, postCall: 0, preflopActed: false
    };
    coachDecisions = [];
    pendingAdvice = null;
    handRec = startHandRecord(table, e, gameMode);
    $('hand-info').textContent = 'Hand #' + e.handNo + (gameMode === 'tourney' ? ' · Level ' + (tourney.levelIdx + 1) : '');
    updateBlindsInfo();
    UI.log('— Hand #' + e.handNo + ' · blinds ' + UI.fmt(e.sb) + '/' + UI.fmt(e.bb) +
      (e.ante ? ' (ante ' + UI.fmt(e.ante) + ')' : '') + ' —', 'hl-pot');
    disableHeroControls();
    UI.renderTable(table, { acting: -1, button: table.button });
  }

  function onAction(e) {
    var p = table.players[e.player];
    if (p.isHero) {
      pauseForHero();
      enableHeroControls();
      setTurnStatus('Your turn — action is on you.', true);
      var vd = coachVerdict();
      if (coachIntroVisible()) markCoachIntroSeen();
      UI.coachTip(vd.html, { fresh: true });

      pendingAdvice = vd.advice ? {
        advice: vd.advice, strength: vd.strength, lesson: vd.lesson, street: table.street
      } : null;
      UI.renderTable(table, { lastActions: lastActions, acting: e.player, button: table.button });
    } else {

      pumping = true;
      setTurnStatus('Waiting for ' + p.name + '…', false);
      UI.renderTable(table, { lastActions: lastActions, acting: e.player, button: table.button });
      syncHeroControlLabels();
      if (botThinkTimer) clearTimeout(botThinkTimer);
      pendingBot = { player: p, idx: e.player };
      var botActNow = function () {
        botThinkTimer = null;

        if (awayFromTable) { botThinkTimer = setTimeout(botActNow, 400); return; }
        var pb = pendingBot; pendingBot = null;
        if (!pb || !table) { pumping = false; pump(); return; }
        var mv = botDecide(table, pb.player);
        pumping = false;
        if (mv) table.act(pb.idx, mv.a, mv.amount);
        else pump();
      };
      botThinkTimer = setTimeout(botActNow, fastForward ? 0 : 650 + Math.random() * 750);
    }
  }

  function describeAction(e, p) {
    var who = p.isHero ? 'You' : (p.archetype ? p.archetype.emoji + ' ' : '') + p.name;
    switch (e.action) {
      case 'fold': return p.isHero ? 'You fold' : who + ' folds';
      case 'check': return p.isHero ? 'You check' : who + ' checks';
      case 'call': return (p.isHero ? 'You call ' : who + ' calls ') + UI.fmt(e.bet || p.bet);
      case 'bet': return (p.isHero ? 'You bet ' : who + ' bets ') + UI.fmt(e.amount);
      case 'raise': return (p.isHero ? 'You raise to ' : who + ' raises to ') + UI.fmt(e.amount);
      default: return who + ' ' + e.action;
    }
  }

  function onActionTaken(e) {
    var p = table.players[e.player];
    lastActions[e.player] = describeAction(e, p);
    if (p.isHero) {
      trackHeroAction(e);
      if (pendingAdvice) {
        coachDecisions.push({
          street: pendingAdvice.street, advice: pendingAdvice.advice,
          strength: pendingAdvice.strength, lesson: pendingAdvice.lesson,
          action: e.action, followed: adviceFollowed(pendingAdvice.advice, e.action),

          pot: (function () { try { return table.potTotal(); } catch { return 0; } })(),

          hc: (typeof handClass === 'function')
            ? handClass(table.players[0].hole, table.community) : null
        });
        pendingAdvice = null;
      }
    }
    if (handRec) recordHandAction(handRec, table, e);

    if (e.action === 'bet' || e.action === 'raise' || e.action === 'call') UI.chipFly(e.player);
    UI.log(UI.escapeHtml(describeAction(e, p)), p.isHero ? 'hl-hero' : '');
    UI.renderTable(table, { lastActions: lastActions, acting: table.acting, button: table.button });
  }

  function trackHeroAction(e) {
    if (table.street === 'preflop' && !handCtx.preflopActed) {
      handCtx.preflopActed = true;
      if (e.action === 'call' || e.action === 'raise' || e.action === 'bet') handCtx.vpip = true;
      if (e.action === 'raise' || e.action === 'bet') handCtx.pfr = true;
    }
    if (table.street !== 'preflop') {
      if (e.action === 'bet' || e.action === 'raise') handCtx.postBet++;
      if (e.action === 'call') handCtx.postCall++;
    }
  }

  function onStreet(e) {
    lastActions = {};
    if (handRec) recordHandStreet(handRec, table, e);
    var names = { flop: 'Flop', turn: 'Turn', river: 'River' };
    UI.log((names[e.street] || e.street) + ': ' +
      e.community.map(function (c) { return cardName(c); }).join(' ') +
      ' <span class="hl-pot">(pot ' + UI.fmt(e.pot) + ')</span>');
    UI.renderTable(table, { lastActions: lastActions, acting: table.acting, button: table.button });
  }

  function heroWon(e) {

    var ids = [];
    e.winners.forEach(function (w) {
      if (w.uncalled) return;
      if (w.idx !== undefined) ids.push(w.idx);
      else (w.winners || []).forEach(function (i) { ids.push(i); });
    });
    return ids.indexOf(0) !== -1;
  }

  function onHandEnd(e) {
    disableHeroControls();

    var won = heroWon(e);
    var wonByFold = e.winners.some(function (w) {
      if (!w.byFold) return false;
      var ids = (w.idx !== undefined) ? [w.idx] : (w.winners || []);
      return ids.indexOf(0) !== -1;
    });
    var recap = null;
    try { recap = coachRecap(e.handNo, won, wonByFold); } catch (e) { quiet(e); }
    UI.coachTip(recap ? recap.html : null);
    setTurnStatus('', false);
    var hero = table.players[0];
    var revealed = {};
    (e.revealed || []).forEach(function (r) { revealed[r.idx] = true; });
    var winnerIdx = [];
    e.winners.forEach(function (w) {
      if (w.uncalled) return;
      (w.winners || [w.idx]).forEach(function (i) { if (winnerIdx.indexOf(i) === -1) winnerIdx.push(i); });
    });
    var contestedTotal = 0;
    e.winners.forEach(function (w) { if (!w.uncalled) contestedTotal += w.amount; });
    if (!winnerIdx.length) {
      e.winners.forEach(function (w) {
        (w.winners || [w.idx]).forEach(function (i) { if (winnerIdx.indexOf(i) === -1) winnerIdx.push(i); });
      });
      contestedTotal = e.pot;
    }

    var bits = [];
    e.winners.forEach(function (w) {
      var names = (w.winners || [w.idx]).map(function (i) {
        return table.players[i].isHero ? 'You' : table.players[i].name;
      }).join(' & ');
      var potLabel = (w.potIndex == null || w.potIndex === 0) ? 'Main pot' : 'Side pot ' + w.potIndex;
      var verb = names === 'You' ? 'win' : (names.indexOf('You') === 0 ? 'win' : 'wins');
      var takeVerb = names.indexOf('You') === 0 ? 'take' : 'takes';
      if (w.uncalled) bits.push(names + ' ' + takeVerb + ' ' + UI.fmt(w.amount) + ' back (uncalled bet)');
      else if (w.byFold) bits.push(names + ' ' + verb + ' ' + UI.fmt(w.amount));
      else bits.push(potLabel + ': ' + names + ' ' + verb + ' ' + UI.fmt(w.each || w.amount) +
        ' <span class="wsub"> ' + UI.escapeHtml(w.hand || '') + '</span>');
    });
    var title;
    if (won) {

      title = '🏆 You win ' + UI.fmt(UI.handWinAmount(e)) + '!';
    } else {
      title = '😤 ' + winnerIdx.map(function (i) { return table.players[i].isHero ? 'You' : table.players[i].name; }).join(' & ') + ' take' + (winnerIdx.length > 1 ? '' : 's') + ' ' + UI.fmt(contestedTotal);
    }
    UI.winnerBanner('<div class="wtitle">' + title + '</div><div class="wsub">' + bits.join('<br>') + '</div>');
    UI.log('<span class="hl-win">' + bits.join(' · ') + '</span>');

    var winnerLine = null;
    var mainWin = e.winners.filter(function (w) { return !w.uncalled; })[0];
    if (mainWin) {
      var mwNames = (mainWin.winners || [mainWin.idx]).map(function (i) {
        return table.players[i].isHero ? 'You' : table.players[i].name;
      }).join(' & ');
      if (mainWin.hand) winnerLine = '🏆 ' + mwNames + ' won with ' + mainWin.hand;
      else if (mainWin.byFold) winnerLine = '🏆 ' + mwNames + ' won ' + UI.fmt(mainWin.amount) + ' — everyone else folded';
    }

    try {
      var lr = $('last-result');
      if (lr && e.winners.length) {
        var w0 = e.winners[0];
        var wn = (w0.winners || [w0.idx]).map(function (i) {
          return table.players[i].isHero ? 'You' : table.players[i].name;
        }).join(' & ');
        lr.textContent = w0.uncalled
          ? 'Last: ' + wn + ' ' + (wn.indexOf('You') === 0 ? 'take' : 'takes') + ' back ' + UI.fmt(w0.amount)
          : 'Last: ' + wn + ' +' + UI.fmt(UI.firstWinnersTotal(e)) + (w0.hand ? ' · ' + w0.hand : '');
      }
    } catch (e) { quiet(e); }

    var heroShow = false;
    var showAll = false;
    function renderEndTable() {
      if (!table) return;
      var displayRevealed = {};
      table.players.forEach(function (p, i) {
        if (revealed[i] || (showAll && p.hole.length === 2)) displayRevealed[i] = true;
      });
      UI.renderTable(table, {
        lastActions: {}, winners: winnerIdx, revealed: displayRevealed,
        acting: -1, button: table.button, handEnd: true, heroShow: heroShow
      });

      try { UI.highlightWin(table, e.winners); } catch (e) { quiet(e); }

      var hdEl = document.getElementById('hero-hand-desc');
      if (hdEl && winnerLine) hdEl.textContent = winnerLine;
    }
    renderEndTable();

    try {
      var wonSet = {};
      winnerIdx.forEach(function (i) { wonSet[i] = true; });
      var showdown = !e.winners.some(function (w) { return w.byFold; });
      table.players.forEach(function (p, i) {
        if (p.isHero) return;
        var arch = p.archetype || {};
        var prone = (typeof arch.tiltProne === 'number') ? arch.tiltProne : 0.5;
        var t = p.tilt || 0;
        t = Math.max(0, t - 0.12);
        if (wonSet[i]) t = Math.max(0, t - 0.25);
        else {
          if (showdown && revealed[i] && p.hole.length === 2) {

            var ms = madeStrength(p.hole, table.community);
            if (ms >= 0.72) t += 0.38 * prone;
            else if (ms >= 0.55) t += 0.15 * prone;
          }
          if (e.pot >= table.bb * 30) t += 0.15 * prone;
          if (p.stack <= 0) t += 0.30 * prone;
        }
        p.tilt = Math.max(0, Math.min(1, t));
      });
    } catch (e) { quiet(e); }

    try { botThinkingNotes(e); } catch (e) { quiet(e); }

    var profit = hero.stack - handCtx.startStack;
    lastHeroEndStack = hero.stack;
    var endedRecId = handRec ? handRec.id : null;
    if (handRec) {
      if (recap) handRec.coachNotes = recap.lines;
      finishHandRecord(handRec, table, e, profit);
      saveHandRecord(handRec);
      handRec = null;
    }

    var resultText = won ? ('Won ' + UI.fmt(UI.handWinAmount(e))) : 'Lost';
    if (!won && e.winners.length && e.winners[0].hand) resultText = e.winners[0].hand;

    var allHands = table.players.map(function (p, idx) {
      var show = idx === 0 || revealed[idx];
      return {
        name: idx === 0 ? 'You' : p.name,
        emoji: idx === 0 ? null : (p.archetype ? p.archetype.emoji : '🤖'),
        hole: show && p.hole.length === 2 ? p.hole.map(function (c) { return { r: c.r, s: c.s }; }) : null,
        isHero: idx === 0
      };
    });
    recordHand({
      mode: gameMode, bb: table.bb, heroHole: hero.hole, community: table.community,
      recId: endedRecId,
      allHands: allHands,
      profitChips: profit, wonHand: won, vpip: handCtx.vpip, pfr: handCtx.pfr,
      postBet: handCtx.postBet, postCall: handCtx.postCall,
      opponents: table.players.slice(1)
        .filter(function (p) { return !p.sittingOut && p.hole.length === 2; })
        .map(function (p) {
          var a = p.archetype || { id: 'unknown', name: p.name, emoji: '🤖' };
          return { id: a.id, name: p.name, emoji: a.emoji };
        }),
      heroStackBB: hero.stack / table.bb, potBB: e.pot / table.bb, resultText: resultText
    });
    refreshBankroll();

    saveSession();

    if (fastForward) {
      setTimeout(function () {
        if (!table) return;
        if (awayFromTable) { pendingNextHand = true; return; }
        prepareNextHand();
      }, 600);
    } else {

      var anyMucked = table.players.some(function (p, i) {
        return !p.isHero && p.hole.length === 2 && !revealed[i];
      });
      UI.showHandEndControls({
        autoMs: 13000,
        onNext: function () { if (table) prepareNextHand(); },
        onShowHero: hero.folded ? function () { heroShow = true; renderEndTable(); } : null,
        onShowAll: anyMucked ? function () { showAll = true; renderEndTable(); } : null
      });
    }
  }

  function skipHand() {
    if (!table) return;
    var hero = table.players[0];
    if (waitingForHero && hero && !hero.folded && hero.hole.length === 2) {
      try { table.act(0, 'fold'); } catch {  }
      waitingForHero = false;
      disableHeroControls();
      UI.coachTip(null);
    }

    var nx = document.getElementById('btn-next-hand');
    if (nx) { nx.click(); return; }
    fastForward = true;

    if (botThinkTimer && pendingBot) {
      clearTimeout(botThinkTimer);
      botThinkTimer = null;
      var pb = pendingBot; pendingBot = null;
      try {
        var mv = botDecide(table, pb.player);
        pumping = false;
        if (mv) table.act(pb.idx, mv.a, mv.amount);
        else pump();
      } catch {
        pumping = false;
        pump();
      }
      return;
    }
    pump();
  }

  function onTableBroken() {
    UI.modal({
      title: 'Table broke', body: 'Not enough players left.',
      buttons: [{ label: 'Back to lobby', primary: true, cb: leaveToLobby }]
    });
  }

  function prepareNextHand() {
    if (gameMode === 'tourney') {

      table.players.forEach(function (p, i) {
        if (i !== 0 && !p.isHero && p.stack === 0 && !p.sittingOut) {
          if (cfg.tourneyRebuys) {
            p.stack = 1000; p.rebuys = (p.rebuys || 0) + 1;
            UI.log('🔄 ' + UI.escapeHtml(p.name) + ' rebuys (1000 chips)');
          } else {
            p.sittingOut = true;
            if (tourney && tourney.placements) tourney.placements.push(p.name);
            UI.log('💀 ' + UI.escapeHtml(p.name) + ' is eliminated!');
          }
        }
      });
      var hero = table.players[0];
      var alive = table.players.filter(function (p) { return !p.sittingOut && p.stack > 0; });
      if (hero.stack === 0) {
        var place = alive.length + 1;
        if (tourney && tourney.placements) tourney.placements.push(hero.name || 'You');
        var buttons = [
          { label: 'View stats', cb: function () { UI.showScreen('stats'); UI.renderStats(); } },
          { label: 'New tournament', primary: true, cb: startGame }
        ];
        if (cfg.tourneyRebuys) {
          buttons.unshift({
            label: '🔄 Rebuy (1000 chips)', primary: true,
            cb: function () {
              hero.stack = 1000; hero.rebuys = (hero.rebuys || 0) + 1;
              sessionStartChips = 1000; lastHeroEndStack = 1000;
              UI.log('🔄 You rebuy (1000 chips)');
              prepareNextHand();
            }
          });

          buttons[2].primary = false;
        }
        UI.modal({
          title: 'Eliminated — ' + ordinal(place) + ' place',
          body: 'Tough run. ' + alive.length + ' players remain.' +
            (cfg.tourneyRebuys ? ' Rebuy to stay in, or start fresh.' : ' Review your stats and run it back!'),
          buttons: buttons
        });
        return;
      }
      if (alive.length === 1) {
        var payoutHtml = tourneyPayoutHtml();
        UI.modal({
          title: '🏆 Champion!',
          body: 'You outlasted the whole table. Tournament winner!' + payoutHtml,
          buttons: [
            { label: 'View stats', cb: function () { UI.showScreen('stats'); UI.renderStats(); } },
            { label: 'New tournament', primary: true, cb: startGame }
          ]
        });
        return;
      }

      var blindEvery = Math.max(2, cfg.blindInterval || 8);
      if (table.handNo % blindEvery === 0) {
        tourney.levelIdx = Math.min(tourney.levelIdx + 1, TOUR_LEVELS.length - 1);
        var lv = TOUR_LEVELS[tourney.levelIdx];
        table.setBlinds(lv.sb, lv.bb, lv.ante);
        UI.log('⏫ Blinds up! Now ' + UI.fmt(lv.sb) + '/' + UI.fmt(lv.bb) + (lv.ante ? ' ante ' + lv.ante : ''), 'hl-pot');
      }
    } else {

      table.players.forEach(function (p, i) {
        if (i === 0 || p.sittingOut) return;
        if (p.stack <= 0) {
          if (cfg.botRebuys === false) { p.sittingOut = true; return; }
          var arch = p.archetype || {};
          var rp = (typeof arch.rebuy === 'number') ? arch.rebuy : 0.7;
          if (Math.random() < rp) {
            p.stack = cfg.stack;
            p.rebuys = (p.rebuys || 0) + 1;
            p.tilt = Math.min(1, (p.tilt || 0) + 0.25);
            UI.log(UI.escapeHtml(p.archetype ? p.archetype.emoji : '🤖') + ' ' +
              UI.escapeHtml(p.name) + ' rebuys to ' + UI.fmt(cfg.stack) +
              ' (' + ordinal(p.rebuys) + ' rebuy) — and is steaming');
          } else {
            p.sittingOut = true;
            UI.log(UI.escapeHtml(p.name) + ' busts out and leaves the table');
          }
        } else if (cfg.botRebuys !== false && p.stack < cfg.stack * 0.5) {

          p.stack = cfg.stack;
          UI.log(UI.escapeHtml(p.name) + ' tops up to ' + UI.fmt(cfg.stack));
        }
      });
      var h = table.players[0];
      if (h.stack < table.bb) {
        UI.modal({
          title: 'You are felted!',
          body: 'Rebuy to ' + UI.fmt(cfg.stack) + ' and keep training?',
          buttons: [
            { label: 'Leave', cb: leaveToLobby },

            { label: 'Rebuy', primary: true, cb: function () { h.stack = cfg.stack; h.rebuys = (h.rebuys || 0) + 1; sessionStartChips = cfg.stack; lastHeroEndStack = cfg.stack; refreshBankroll(); dealNext(); } }
          ]
        });
        return;
      }
    }
    dealNext();
  }

  function dealNext() {
    UI.winnerBanner(null);
    if (!table.startHand()) onTableBroken();
  }

  function ordinal(n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function tourneyPayoutHtml() {
    if (!tourney || !tourney.placements) return '';
    var total = table.players.length;
    var pool = total * (cfg.stack || 1000);

    var standings = [];
    var alive = table.players.filter(function (p) { return !p.sittingOut && p.stack > 0; });
    if (alive.length === 1) standings.push(alive[0].name);
    for (var i = tourney.placements.length - 1; i >= 0; i--) {
      standings.push(tourney.placements[i]);
    }
    if (standings.length < 3) return '';
    var prizes = [0.5, 0.3, 0.2];
    var medals = ['🥇', '🥈', '🥉'];
    var html = '<div class="tourney-payout"><div class="payout-title">Prize pool: ' + UI.fmt(pool) + '</div>';
    for (var j = 0; j < 3 && j < standings.length; j++) {
      var nm = standings[j] === table.players[0].name ? 'You' : UI.escapeHtml(standings[j]);
      html += '<div>' + medals[j] + ' ' + ordinal(j + 1) + ': ' + nm + ' — ' + UI.fmt(Math.round(pool * prizes[j])) + '</div>';
    }
    return html + '</div>';
  }

  function updateBlindsInfo() {
    var t = 'Blinds ' + UI.fmt(table.sb) + '/' + UI.fmt(table.bb);
    if (table.ante) t += ' (ante ' + UI.fmt(table.ante) + ')';
    if (gameMode === 'tourney') t = 'Level ' + (tourney.levelIdx + 1) + ' · ' + t;
    $('blinds-info').textContent = t;
  }

  function syncHeroControlLabels() {
    if (!table) return;
    var legal;
    try { legal = table.legalActions(0); } catch { return; }
    var toCall = legal.toCall;
    UI.setControls({
      fold: false,
      checkCall: toCall > 0
        ? { label: 'Call ' + UI.fmt(legal.callAmount), enabled: false }
        : { label: 'Check', enabled: false },
      betRaise: { label: table.currentBet === 0 ? 'Bet' : 'Raise', enabled: false },
      allin: { enabled: false }
    });
  }

  function disableHeroControls() {
    UI.disableControls();
    syncHeroControlLabels();
  }

  function enableHeroControls() {
    var legal = table.legalActions(0);
    var toCall = legal.toCall;
    var cfgCtl = {
      fold: true,
      checkCall: toCall > 0
        ? { label: 'Call ' + UI.fmt(legal.callAmount), enabled: true }
        : { label: 'Check', enabled: true },
      betRaise: (legal.canBet || legal.canRaise)
        ? { label: table.currentBet === 0 ? 'Bet' : 'Raise', enabled: true }
        : { label: 'Bet', enabled: false },
      allin: { enabled: table.players[0].stack > 0 }
    };

    UI.setControls(cfgCtl);

    $('btn-fold').onclick = function () { heroAct('fold'); };
    $('btn-checkcall').onclick = function () { heroAct(toCall > 0 ? 'call' : 'check'); };
    $('btn-betraise').onclick = function () {
      var isRaise = table.currentBet > 0;
      var minTo = isRaise ? legal.minRaiseTo : legal.minBetTo;
      UI.openBetPanel(minTo, legal.maxRaiseTo, table.potTotal(), isRaise, function (amt) {
        heroAct(isRaise ? 'raise' : 'bet', amt);
      }, { roundBets: !!(cfg && cfg.roundBets), currentBet: table.currentBet });
    };
    $('btn-allin').onclick = function () {
      var p = table.players[0];
      var to = p.bet + p.stack;
      if (to <= table.currentBet) heroAct('call');
      else heroAct(table.currentBet === 0 ? 'bet' : 'raise', to);
    };
  }

  function heroAct(a, amount) {
    if (!waitingForHero) return;
    var leak = detectLeak(a, amount);
    if (leak) {
      recordLeak(leak);
      UI.log('🩹 <b>Leak spotted:</b> ' + UI.escapeHtml(leak.title) + ' — ' + UI.escapeHtml(leak.spot) + ' <span class="hl-leak-more">(see Stats → Leak tracker)</span>', 'hl-leak');
    }
    disableHeroControls();
    UI.coachTip(null);
    resumeFromHero();

    try {
      table.act(0, a, amount);
    } catch (err) {
      UI.log('⚠️ That amount didn\'t go through (' + UI.escapeHtml(err.message) + ') — try again.', 'hl-leak');
      waitingForHero = true;
      enableHeroControls();
    }
  }

  function detectSizeLeak(a, amount, hero, hole, legal, pot, V, hc) {
    if (amount == null || !V) return null;
    var street = table.street;
    var foldy = villainFoldy(V.archetype);
    var vIdx = table.players.indexOf(V);
    function sizeBase(type, title, spot, why) {
      return { hand: table.handNo, hole: hole, street: street, type: type, title: title, spot: spot, why: why };
    }
    if (a === 'raise' && legal.canRaise && (hc === 'nut' || hc === 'madehand')) {
      var tell = villainSizingTell(vIdx);
      var smallBet = tell && tell.unit === 'pot' && tell.size === 'small' &&
        !isMultiway() && !villainShowedStrength(vIdx);
      var trapper = V.archetype && V.archetype.neverRaise && villainBluffy(V.archetype) <= 0.10;
      if (trapper && smallBet) return null;
      var mult = smallBet ? 3 : (foldy < 0.25 ? 4 : 3);
      var to = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(table.currentBet * mult)));
      if (amount < 0.9 * to) {
        return sizeBase('missed-value', 'Under-raised the nuts',
          'Raised to ' + UI.fmt(amount) + ' with ' + handClassName(hc) + ' against ' + V.name + ' — the coach raises to ~' + UI.fmt(to) + ' (' + mult + '× their bet)',
          'Against a player who calls everything, a bigger raise gets paid by the same worse hands — every chip you leave behind is a chip you never win back.');
      }
    }
    if (a === 'bet' && legal.toCall === 0 && (hc === 'nut' || hc === 'madehand' || hc === 'overpair' ||
        hc === 'toppair' || hc === 'trips' || hc === 'twopair') &&
        foldy < 0.25 && liveOpponents().length === 1) {
      var sprV = spr(effStackChips(vIdx), pot);
      var streetsLeft = street === 'river' ? 0 : (street === 'turn' ? 1 : 2);
      var commit = sprVerdict(sprV, hc, { multiway: false, streetsLeft: streetsLeft });
      var betSize = Math.min(hero.stack, Math.round(pot));
      var allIn = commit === 'commit' && (betSize >= hero.stack || (betSize < hero.stack * 0.7 && street !== 'river'));
      var advised = allIn ? hero.stack : Math.min(hero.stack, pot);
      if (amount < 0.85 * advised) {
        return sizeBase('missed-value', 'Under-bet for value',
          'Bet ' + UI.fmt(amount) + ' with ' + handClassName(hc) + ' against ' + V.name + ' — the coach bets ' + (allIn ? 'all-in (' + UI.fmt(advised) + ')' : 'the full pot (' + UI.fmt(advised) + ')') + ' for value',
          'They never fold, so the same worse hands call a full-pot bet — a smaller bet just leaves their money on the table.');
      }
    }
    return null;
  }

  function detectLeak(a, amount) {
    try {
      var hero = table.players[0];
      var hole = hero.hole.map(function (c) { return cardName(c); }).join(' ');
      var street = table.street;
      var legal = table.legalActions(0);
      var pot = table.potTotal();
      var V = pickVillain();
      var vGate = (V && V.archetype && V.archetype.neverRaise) ? (V.archetype.bluffThrough || 0) : undefined;
      var hc = handClass(hero.hole, table.community);
      function base(type, title, spot, why) {
        return { hand: table.handNo, hole: hole, street: street, type: type, title: title, spot: spot, why: why };
      }
      var sizeLeak = detectSizeLeak(a, amount, hero, hole, legal, pot, V, hc);
      if (sizeLeak) return sizeLeak;
      if (pendingAdvice && adviceFollowed(pendingAdvice.advice, a)) {
        return null;
      }
      if (street === 'preflop') {

        var tier = holeTier(hero.hole);
        if (a === 'call' && V && V.archetype && V.archetype.id === 'amogh' &&
            V.stack <= 0 && table.currentBet >= table.bb * 20) {
          var amoghEqL = estimateEquityVsRange(hero.hole, 1, 5000);
          var amoghNeedL = legal.callAmount / (pot + legal.callAmount);
          if (amoghEqL < amoghNeedL - 0.12) {
            return base('loose-call', 'Calling Amogh\'s shove too loose',
              'Called ' + UI.fmt(legal.callAmount) + ' with ' + hole + ' against Amogh\'s all-in',
              'Amogh only shoves deep with queens or better and ace-king suited — ' + hole + ' wins about ' + Math.round(amoghEqL * 100) + '% against that range, but the call needs ' + Math.round(amoghNeedL * 100) + '%. Even queens are a fold here.');
          }
        }
        if (a === 'call' && table.currentBet > table.bb &&
            (tier >= 6 || (tier >= 5 && table.currentBet >= 4 * table.bb))) {
          return base('loose-call', 'Calling too loose preflop',
            'Called ' + UI.fmt(legal.callAmount) + ' with ' + hole,
            'This hand only wins about 1 in 3 times against a raise. Calling once is no big deal, but doing it every time slowly drains your chips. Save your money for better hands.');
        }
        if (a === 'call' && V && V.archetype && tier >= 3 && legal.callAmount > 0 &&
            !(gameMode === 'tourney' && hero.stack <= 12 * table.bb)) {
          var vIdxL = table.players.indexOf(V);
          var spotL = preflopSpot();
          var pushTierL = shortShovePushTier(V, spotL !== 'facing-open');
          var eqL = null;
          if (pushTierL != null) {
            eqL = estimateEquityVsPushRange(hero.hole, pushTierL);
          } else if (spotL === 'facing-open') {
            var callersL = table.currentBet < 7 * table.bb ? preflopCallersInfo() : null;
            if (callersL) {
              var nJustL = 0, raisedL = false;
              if (handRec && handRec.timeline) handRec.timeline.forEach(function (t) {
                if (t.t !== 'action' || t.street !== 'preflop') return;
                if (t.action === 'raise' || t.action === 'bet') raisedL = true;
                else if (t.action === 'call' && !raisedL) nJustL++;
              });
              eqL = estimateEquityVsOpenAndCallers(hero.hole, {
                openTier: V.archetype.openTier || 3,
                openTierLate: V.archetype.openTierLate, limp: V.archetype.limp,
                villainId: V.archetype.id,
                late: positionScore(table, vIdxL) >= 0.75,
                nJustCalled: nJustL
              }, callersL);
            } else if (table.currentBet < 6 * table.bb || V.archetype.id === 'alice') {
              eqL = estimateEquityVsOpenRange(hero.hole, V.archetype.openTier || 3,
                V.archetype.openTierLate, V.archetype.limp, V.archetype.id,
                positionScore(table, vIdxL) >= 0.75);
            } else {
              eqL = estimateEquityVsThreeBetRange(hero.hole, V.archetype.aggression,
                V.archetype.threeBetTier || 3, V.archetype.id);
            }
          } else if (spotL === 'facing-3bet' || spotL === 'facing-4bet+') {
            var kindL = spotL === 'facing-3bet' ? 'threeBet' : 'fourBet';
            var othersL = preflopOthersInfo(vIdxL);
            if (othersL && othersL.length) {
              eqL = estimateEquityVsPreflopRanges(hero.hole, [{
                kind: kindL, aggression: V.archetype.aggression,
                threeBetTier: V.archetype.threeBetTier || 3, villainId: V.archetype.id
              }].concat(othersL), 429000 + othersL.length * 977 +
                (V.archetype.id ? V.archetype.id.length : 0));
            } else if (spotL === 'facing-3bet') {
              eqL = estimateEquityVsThreeBetRange(hero.hole, V.archetype.aggression,
                V.archetype.threeBetTier || 3, V.archetype.id);
            } else {
              eqL = estimateEquityVsFourBetRange(hero.hole, V.archetype.aggression,
                V.archetype.threeBetTier || 3, V.archetype.id);
            }
          }
          var smallPairL = hero.hole[0].r === hero.hole[1].r && hero.hole[0].r <= 9 &&
            legal.callAmount * 15 <= hero.stack + (hero.bet || 0);
          if (eqL != null && !smallPairL) {
            var suitedL = isSuited(hero.hole);
            var creditL2 = impliedCredit({ draw: suitedL && tier <= 4, smallPair: false,
              effStackBB: effStackBB(vIdxL),
              villainStubborn: typeof V.archetype.stubborn === 'number' ? V.archetype.stubborn : 0.5,
              inPosition: positionScore(table, 0) > 0.6 }) * 0.5;
            var debitL2 = (tier === 3 && !suitedL && villainTighty(V.archetype) > 0.6) ? 0.05 : 0;
            var needL = legal.callAmount / (pot + legal.callAmount);
            if (eqL + creditL2 - debitL2 < needL - 0.08) {
              return base('loose-call', 'Calling too loose preflop',
                'Called ' + UI.fmt(legal.callAmount) + ' with ' + hole +
                ' against ' + (V.name || 'a raise'),
                hole + ' wins about ' + Math.round(eqL * 100) +
                '% against the range that raise represents, but the call needs about ' +
                Math.round(needL * 100) + '% to break even. That gap is the leak: ' +
                'fold hands that are dominated by the raising range instead of paying to find out.');
            }
          }
        }
        return null;
      }
      var rangeTier = 0;
      if (V) {
        var vRange = estimateVillainRange(table.players.indexOf(V));
        var vTight = villainTighty(V.archetype);
        var vBluffy = villainBluffy(V.archetype);
        if (vRange.label === 'polarized' && (vTight > 0.6 || vBluffy < 0.25)) rangeTier = 2;
        else if (vRange.label === 'strong') rangeTier = 3;
        else rangeTier = (V.archetype && V.archetype.openTier) || 0;
      }
      var eq;
      var anyDrawL = V && (hc === 'draw-strong' || hc === 'draw' || hc === 'draw-weak');
      var huDrawNetL = 0;
      var bigBetL = pot > legal.toCall && legal.toCall / (pot - legal.toCall) >= 0.75;
      if (anyDrawL) {
        var rankSeenL = {};
        var boardPairedL = table.community.some(function (cc) {
          if (rankSeenL[cc.r]) return true;
          rankSeenL[cc.r] = true;
          return false;
        });
        var creditL = impliedCredit({ draw: true, smallPair: false,
          effStackBB: effStackBB(table.players.indexOf(V)),
          villainStubborn: (V.archetype && typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5,
          inPosition: positionScore(table, 0) > 0.6 });
        var debitL = rioPenalty({ nutDraw: isNutFlushDraw(hero.hole, table.community),
          villainTight: vTight, multiway: isMultiway(),
          nonNutDraw: (hc === 'draw' || hc === 'draw-weak') && !isNutFlushDraw(hero.hole, table.community),
          vulnerableMade: boardPairedL });
        huDrawNetL = hc === 'draw-weak' ? creditL * 0.5 : creditL;
      }
      if (rangeTier && liveOpponents().length >= 2) {
        var nOppL = Math.min(3, liveOpponents().length);
        var tiersL = [rangeTier];
        var callersAheadL = countCallersAhead();
        for (var oL = 1; oL < nOppL; oL++) tiersL.push(oL <= callersAheadL ? 3 : 0);
        eq = estimateEquityVsRanges(hero.hole, table.community, tiersL, 5000);
        var vIdxM = table.players.indexOf(V);
        var rangeTierOrigM = (vRange.label === 'polarized' && (vTight > 0.6 || vBluffy < 0.25)) ? 2 : (vRange.label === 'strong' ? 3 : 0);
        var narrowedM = !rangeTierOrigM && villainCalledBig(vIdxM);
        var genericM = V.archetype && !(V.archetype.neverRaise && villainBluffy(V.archetype) <= 0.10) &&
          ['alice', 'amogh', 'donald', 'nathan'].indexOf(V.archetype.id) === -1;
        var customM = V.archetype &&
          ['alice', 'amogh', 'donald', 'nathan'].indexOf(V.archetype.id) !== -1;
        if (genericM && !narrowedM) {
          var vAggrM = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
          var tellM = villainSizingTell(vIdxM);
          var raiseInfoM = villainRaiseInfo(vIdxM);
          var multiEqM = raiseInfoM && raiseInfoM.deep && V.archetype.id === 'rohan'
            ? estimateEquityVsRaiseRangeCustomMulti(hero.hole, table.community,
              V.archetype.id, vAggrM, villainBluffy(V.archetype),
              (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5,
              raiseInfoM.needV, V.stack === 0, tiersL.slice(1),
              raiseInfoM.stackFrac, !!(V.archetype && V.archetype.friendly),
              raiseInfoM.checkedFirst)
            : raiseInfoM && raiseInfoM.deep
            ? estimateEquityVsRaiseRangeMulti(hero.hole, table.community,
              vAggrM, villainBluffy(V.archetype),
              (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5,
              raiseInfoM.needV, V.archetype.id === 'station', tiersL.slice(1),
              raiseInfoM.stackFrac, !!(V.archetype && V.archetype.friendly),
              raiseInfoM.checkedFirst)
            : raiseInfoM && !raiseInfoM.deep && V.stack === 0 && V.archetype.id === 'rohan'
            ? estimateEquityVsRaiseShoveShortCustomMulti(hero.hole, table.community,
              V.archetype.id, vAggrM, villainBluffy(V.archetype),
              (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5,
              raiseInfoM.needV, tiersL.slice(1), raiseInfoM.stackFrac,
              !!(V.archetype && V.archetype.friendly),
              raiseInfoM.raiseTo / (raiseInfoM.heroPot + raiseInfoM.heroBet),
              raiseInfoM.checkedFirst)
            : raiseInfoM && !raiseInfoM.deep && V.stack === 0
            ? estimateEquityVsRaiseShoveShortMulti(hero.hole, table.community,
              vAggrM, villainBluffy(V.archetype),
              (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5,
              raiseInfoM.needV, V.archetype.id === 'station', tiersL.slice(1),
              raiseInfoM.stackFrac, !!(V.archetype && V.archetype.friendly),
              raiseInfoM.raiseTo / (raiseInfoM.heroPot + raiseInfoM.heroBet),
              raiseInfoM.checkedFirst)
            : tellM && tellM.unit === 'pot' && tellM.ratio > 1.0
            ? estimateEquityVsBettingRangeOverMulti(hero.hole, table.community,
              vAggrM, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiersL.slice(1), vGate,
              villainPriorActions(vIdxM))
            : tellM && tellM.unit === 'pot' && tellM.ratio >= 0.7
            ? estimateEquityVsBettingRangeBigMulti(hero.hole, table.community,
              vAggrM, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiersL.slice(1), vGate,
              villainPriorActions(vIdxM))
            : tellM && tellM.unit === 'pot' && tellM.ratio < 0.7
            ? estimateEquityVsBettingRangeSmallMulti(hero.hole, table.community,
              vAggrM, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiersL.slice(1), vGate,
              villainPriorActions(vIdxM))
            : estimateEquityVsBettingRangeMulti(hero.hole, table.community,
              vAggrM, villainBluffy(V.archetype), tiersL.slice(1), vGate,
              villainPriorActions(vIdxM));
          if (multiEqM == null) multiEqM = estimateEquityVsBettingRangeMulti(hero.hole, table.community,
            vAggrM, villainBluffy(V.archetype), tiersL.slice(1), vGate,
            villainPriorActions(vIdxM));
          if (multiEqM != null) eq = multiEqM;
        } else if (customM && !narrowedM) {
          var vAggrMC = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
          var tellMC = villainSizingTell(vIdxM);
          var raiseInfoMC = villainRaiseInfo(vIdxM);
          var multiEqMC = raiseInfoMC && raiseInfoMC.deep
            ? estimateEquityVsRaiseRangeCustomMulti(hero.hole, table.community,
              V.archetype.id, vAggrMC, villainBluffy(V.archetype),
              (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5,
              raiseInfoMC.needV, V.stack === 0, tiersL.slice(1),
              raiseInfoMC.stackFrac, !!(V.archetype && V.archetype.friendly),
              raiseInfoMC.checkedFirst)
            : raiseInfoMC && !raiseInfoMC.deep && V.stack === 0
            ? estimateEquityVsRaiseShoveShortCustomMulti(hero.hole, table.community,
              V.archetype.id, vAggrMC, villainBluffy(V.archetype),
              (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5,
              raiseInfoMC.needV, tiersL.slice(1), raiseInfoMC.stackFrac,
              !!(V.archetype && V.archetype.friendly),
              raiseInfoMC.raiseTo / (raiseInfoMC.heroPot + raiseInfoMC.heroBet),
              raiseInfoMC.checkedFirst)
            : tellMC && tellMC.unit === 'pot' && tellMC.ratio > 1.0
            ? estimateEquityVsBettingRangeCustomOverMulti(hero.hole, table.community,
              V.archetype.id, vAggrMC, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiersL.slice(1),
              villainPriorActions(table.players.indexOf(V)))
            : tellMC && tellMC.unit === 'pot' && tellMC.ratio >= 0.7 && tellMC.ratio <= 1.0
            ? estimateEquityVsBettingRangeCustomBigMulti(hero.hole, table.community,
              V.archetype.id, vAggrMC, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiersL.slice(1),
              villainPriorActions(table.players.indexOf(V)))
            : tellMC && tellMC.unit === 'pot' && tellMC.ratio < 0.7
            ? estimateEquityVsBettingRangeCustomSmallMulti(hero.hole, table.community,
              V.archetype.id, vAggrMC, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiersL.slice(1),
              villainPriorActions(table.players.indexOf(V)))
            : estimateEquityVsBettingRangeCustomMulti(hero.hole, table.community,
              V.archetype.id, vAggrMC, villainBluffy(V.archetype), tiersL.slice(1),
              villainPriorActions(table.players.indexOf(V)));
          if (multiEqMC == null) multiEqMC = estimateEquityVsBettingRangeCustomMulti(hero.hole, table.community,
            V.archetype.id, vAggrMC, villainBluffy(V.archetype), tiersL.slice(1),
            villainPriorActions(table.players.indexOf(V)));
          if (multiEqMC != null) eq = multiEqMC;
        }
      } else if (rangeTier) {
        eq = estimateEquityVsRangePostflop(hero.hole, table.community, rangeTier, 5000);
      } else {
        eq = estimateEquity(hero.hole, table.community, Math.min(3, liveOpponents().length), 500, cardSeed(hero.hole.concat(table.community), Math.min(3, liveOpponents().length)));
      }
      if (a === 'call' && legal.toCall > 0) {
        var need = legal.callAmount / (pot + legal.callAmount);
        var chaseEq = eq;
        if (V && (hc === 'air' || hc === 'weakpair' || hc === 'secondpair' || hc === 'trips' || hc === 'twopair' || hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && liveOpponents().length < 2) {
          var rangeEqTierL = (vRange && vRange.label === 'polarized' && (vTight > 0.6 || vBluffy < 0.25)) ? 2 : (vRange && vRange.label === 'strong' ? 3 : 0);
          var narrowedL = !rangeEqTierL && villainCalledBig(table.players.indexOf(V));
          if (!narrowedL) {
            var genericL = V.archetype && !(V.archetype.neverRaise && villainBluffy(V.archetype) <= 0.10) &&
              ['alice', 'amogh', 'donald', 'nathan'].indexOf(V.archetype.id) === -1;
            var customL = V.archetype &&
              ['alice', 'amogh', 'donald', 'nathan'].indexOf(V.archetype.id) !== -1;
            var betEqL = null;
            if (genericL || customL) {
              var vAggrL = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
              var raiseInfoL = villainRaiseInfo(table.players.indexOf(V));
              var vStubbornL = (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5;
              var vStationL = V.archetype.id === 'station';
              var raiseL = raiseInfoL && raiseInfoL.deep;
              if (genericL && V.archetype.id !== 'rohan' && raiseL && table.street === 'river') {
                betEqL = estimateEquityVsRaiseRange(hero.hole, table.community,
                  vAggrL, villainBluffy(V.archetype), vStubbornL, raiseInfoL.needV, vStationL,
                  raiseInfoL.checkedFirst);
              } else if (genericL && V.archetype.id !== 'rohan' && raiseL) {
                betEqL = estimateEquityVsRaiseRangePostflop(hero.hole, table.community,
                  vAggrL, villainBluffy(V.archetype), vStubbornL, raiseInfoL.needV, vStationL,
                  raiseInfoL.checkedFirst);
              } else if ((customL || V.archetype.id === 'rohan') && raiseL && table.street === 'river') {
                betEqL = estimateEquityVsRaiseRangeCustom(hero.hole, table.community,
                  V.archetype.id, vAggrL, villainBluffy(V.archetype), vStubbornL, raiseInfoL.needV, V.stack === 0,
                  raiseInfoL.checkedFirst);
              } else if ((customL || V.archetype.id === 'rohan') && raiseL) {
                betEqL = estimateEquityVsRaiseRangeCustomPostflop(hero.hole, table.community,
                  V.archetype.id, vAggrL, villainBluffy(V.archetype), vStubbornL, raiseInfoL.needV, V.stack === 0,
                  raiseInfoL.checkedFirst);
              } else if ((customL || V.archetype.id === 'rohan') && raiseInfoL && !raiseInfoL.deep && V.stack === 0) {
                betEqL = estimateEquityVsRaiseShoveShortCustom(hero.hole, table.community,
                  V.archetype.id, vAggrL, villainBluffy(V.archetype), vStubbornL, raiseInfoL.needV,
                  raiseInfoL.stackFrac, !!(V.archetype && V.archetype.friendly),
                  raiseInfoL.raiseTo / (raiseInfoL.heroPot + raiseInfoL.heroBet),
                  raiseInfoL.checkedFirst);
              } else if (genericL && V.archetype.id !== 'rohan' && raiseInfoL && !raiseInfoL.deep && V.stack === 0) {
                betEqL = estimateEquityVsRaiseShoveShort(hero.hole, table.community,
                  vAggrL, villainBluffy(V.archetype), vStubbornL, raiseInfoL.needV, vStationL,
                  raiseInfoL.stackFrac, !!(V.archetype && V.archetype.friendly),
                  raiseInfoL.raiseTo / (raiseInfoL.heroPot + raiseInfoL.heroBet),
                  raiseInfoL.checkedFirst);
              } else if (customL && !raiseInfoL) {
                var tellL = villainSizingTell(table.players.indexOf(V));
                var leadShoveL = V.stack === 0 && tellL && tellL.unit === 'pot' &&
                  ((V.archetype.id === 'amogh' && tellL.ratio > 2.5) ||
                   (V.archetype.id === 'alice' && tellL.ratio > 2.0));
                var customOverL = tellL && tellL.unit === 'pot' &&
                  (table.street === 'river' ? tellL.ratio > 1.0 : tellL.size === 'overbet');
                var sliceL = tellL && tellL.unit === 'pot'
                  ? (tellL.ratio >= 0.7 && tellL.ratio <= 1.0 ? 'big' : tellL.ratio < 0.7 ? 'small' : null)
                  : null;
                betEqL = leadShoveL
                  ? (table.street === 'river'
                    ? estimateEquityVsBettingRangeCustomShove(hero.hole, table.community, V.archetype.id,
                      vAggrL, villainBluffy(V.archetype), villainPriorActions(table.players.indexOf(V)))
                    : estimateEquityVsBettingRangeCustomShovePostflop(hero.hole, table.community, V.archetype.id,
                      vAggrL, villainBluffy(V.archetype), villainPriorActions(table.players.indexOf(V))))
                  : customOverL
                  ? (table.street === 'river'
                    ? estimateEquityVsBettingRangeCustomOver(hero.hole, table.community,
                      V.archetype.id, vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly),
                      villainPriorActions(table.players.indexOf(V)))
                    : estimateEquityVsBettingRangeCustomOverPostflop(hero.hole, table.community,
                      V.archetype.id, vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly),
                      villainPriorActions(table.players.indexOf(V))))
                  : sliceL === 'big'
                  ? (table.street === 'river'
                    ? estimateEquityVsBettingRangeCustomBig(hero.hole, table.community,
                      V.archetype.id, vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly),
                      villainPriorActions(table.players.indexOf(V)))
                    : estimateEquityVsBettingRangeCustomBigPostflop(hero.hole, table.community,
                      V.archetype.id, vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly),
                      villainPriorActions(table.players.indexOf(V))))
                  : sliceL === 'small'
                  ? (table.street === 'river'
                    ? estimateEquityVsBettingRangeCustomSmall(hero.hole, table.community,
                      V.archetype.id, vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly),
                      villainPriorActions(table.players.indexOf(V)))
                    : estimateEquityVsBettingRangeCustomSmallPostflop(hero.hole, table.community,
                      V.archetype.id, vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly),
                      villainPriorActions(table.players.indexOf(V))))
                  : null;
                if (betEqL == null && !customOverL && !leadShoveL) {
                  betEqL = table.street === 'river'
                    ? estimateEquityVsBettingRangeCustom(hero.hole, table.community,
                      V.archetype.id, vAggrL, villainBluffy(V.archetype),
                      villainPriorActions(table.players.indexOf(V)))
                    : estimateEquityVsBettingRangeCustomPostflop(hero.hole, table.community,
                      V.archetype.id, vAggrL, villainBluffy(V.archetype),
                      villainPriorActions(table.players.indexOf(V)));
                }
              } else if (genericL) {
                var tellGL = villainSizingTell(table.players.indexOf(V));
                var overGL = tellGL && tellGL.unit === 'pot' && tellGL.ratio > 1.0;
                var bigGL = tellGL && tellGL.unit === 'pot' && tellGL.ratio >= 0.7 && tellGL.ratio <= 1.0;
                var smallGL = tellGL && tellGL.unit === 'pot' && tellGL.ratio < 0.7;
                betEqL = overGL
                  ? (table.street === 'river'
                    ? estimateEquityVsBettingRangeOver(hero.hole, table.community,
                      vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
                      villainPriorActions(table.players.indexOf(V)))
                    : estimateEquityVsBettingRangeOverPostflop(hero.hole, table.community,
                      vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
                      villainPriorActions(table.players.indexOf(V))))
                  : bigGL
                  ? (table.street === 'river'
                    ? estimateEquityVsBettingRangeBig(hero.hole, table.community,
                      vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
                      villainPriorActions(table.players.indexOf(V)))
                    : estimateEquityVsBettingRangeBigPostflop(hero.hole, table.community,
                      vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
                      villainPriorActions(table.players.indexOf(V))))
                  : smallGL
                  ? (table.street === 'river'
                    ? estimateEquityVsBettingRangeSmall(hero.hole, table.community,
                      vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
                      villainPriorActions(table.players.indexOf(V)))
                    : estimateEquityVsBettingRangeSmallPostflop(hero.hole, table.community,
                      vAggrL, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
                      villainPriorActions(table.players.indexOf(V))))
                  : (hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && table.street !== 'river'
                  ? estimateEquityVsBettingRangePostflop(hero.hole, table.community,
                    vAggrL, villainBluffy(V.archetype), vGate,
                    villainPriorActions(table.players.indexOf(V)))
                  : estimateEquityVsBettingRange(hero.hole, table.community,
                    vAggrL, villainBluffy(V.archetype), 1, vGate,
                    villainPriorActions(table.players.indexOf(V)));
                if (betEqL == null && (hc === 'air' || hc === 'weakpair' || hc === 'secondpair' || hc === 'trips' || hc === 'twopair' || hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && table.street !== 'river') {
                  betEqL = estimateEquityVsBettingRangePostflop(hero.hole, table.community,
                    vAggrL, villainBluffy(V.archetype), vGate,
                    villainPriorActions(table.players.indexOf(V)));
                }
              }
            }
            if (betEqL != null) chaseEq = Math.max(0, Math.min(1, betEqL + huDrawNetL - (bigBetL ? drawRealizationDiscount(hc) + (hc === 'draw-strong' && !isMultiway() ? (debitL || 0) : 0) : 0)));
            else if (hc !== 'secondpair' || table.street === 'river') {
              var eqMadeL = hc === 'air'
                ? estimateEquityVsMadeRange(hero.hole, table.community, 2000)
                : estimateEquityVsMadePairPlus(hero.hole, table.community, 2000);
              if (eqMadeL != null) chaseEq = eqMadeL;
            }
          }
        }
        if (chaseEq < need - 0.12) {
          return base('bad-chase', 'Chasing without the odds',
            'Called ' + UI.fmt(legal.callAmount) + ' but only win about ' + Math.round(chaseEq * 100) + ' out of 100 here',
            'You paid ' + UI.fmt(legal.callAmount) + ' but this hand only wins about ' + Math.round(chaseEq * 100) + ' times out of 100. That\'s not often enough to make the call worth it. It\'s tempting to chase, but only call when you\'re likely enough to win.');
        }
      }
      if (a === 'call' && legal.toCall > 0 && legal.canRaise && V &&
          (hc === 'nut' || hc === 'madehand')) {
        var vIdxN = table.players.indexOf(V);
        var sprVN = spr(effStackChips(vIdxN), pot);
        var streetsLeftN = street === 'river' ? 0 : (street === 'turn' ? 1 : 2);
        var commitN = sprVerdict(sprVN, hc, { multiway: isMultiway(), streetsLeft: streetsLeftN });
        var polarN = vRange && vRange.label === 'polarized' && (vTight > 0.6 || vBluffy < 0.25);
        var commitCallN = commitN === 'commit' && sprVN <= 1 && hc === 'nut' &&
          legal.toCall <= 0.5 * pot && !polarN;
        var vetoN = null;
        if (hc === 'madehand') {
          vetoN = riverMonsterVeto({ V: V, vIdx: vIdxN, toCall: legal.toCall, pot: pot, hero: hero });
        }
        if (!commitCallN && !vetoN) {
          var foldyN = villainFoldy(V.archetype);
          var tellN = villainSizingTell(vIdxN);
          var trapperN = V.archetype && V.archetype.neverRaise && villainBluffy(V.archetype) <= 0.10;
          var trapperBetN = null;
          if (street === 'river' && trapperN && V.archetype &&
              ['alice', 'amogh', 'donald', 'nathan'].indexOf(V.archetype.id) !== -1)
            trapperBetN = estimateEquityVsBettingRangeCustom(hero.hole, table.community,
              V.archetype.id, (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5, villainBluffy(V.archetype),
              villainPriorActions(table.players.indexOf(V)));
          var trapperExactN = street === 'river' && rangeTier
            ? estimateEquityVsRangePostflopExact(hero.hole, table.community, rangeTier)
            : null;
          var trapperValueN = trapperN && foldyN <= 0.25 &&
            (trapperBetN != null ? trapperBetN > 0.50 : (trapperExactN == null ? eq : trapperExactN) >= 0.90);
          var smallBetN = tellN && tellN.unit === 'pot' && tellN.size === 'small' &&
            !isMultiway() && !villainShowedStrength(vIdxN) && (!trapperN || trapperValueN);
          var multN = smallBetN ? 3 : (foldyN < 0.25 ? 4 : 3);
          var nutToN = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(table.currentBet * multN)));
          if (trapperN && trapperBetN != null && trapperBetN <= 0.50) return null;
          return base('missed-value', 'Didn\'t raise the nuts',
            'Called ' + UI.fmt(legal.callAmount) + ' with ' + handClassName(hc) + ' against ' + V.name + ' instead of raising to ~' + UI.fmt(nutToN) + ' (' + multN + '× their bet)',
            'With the near-nuts, every street you don\'t build the pot costs money — raise to about ' + UI.fmt(nutToN) + ' (' + multN + '× their bet) and charge the worse hands now.');
        }
      }
      if (a === 'check' && (street === 'river' || street === 'turn' || street === 'flop') && hc !== 'board' && madeStrength(hero.hole, table.community) >= 0.80) {
        return base('missed-value', 'Missed value bet',
          'Checked the ' + street + ' with a monster (' + hole + ')',
          'You had one of the best possible hands but didn\'t bet! When you\'re almost sure to win, bet about ' + UI.fmt(Math.round(pot * 2 / 3)) + ' (two-thirds pot) to make the pot bigger.');
      }
      if (a === 'check' && (street === 'river' || street === 'turn' || street === 'flop') && V &&
          liveOpponents().length === 1 && handClass(hero.hole, table.community) === 'secondpair' &&
          (positionScore(table, 0) > 0.6 || scareCardRank() || villainFoldy(V.archetype) > 0.5 || villainFoldy(V.archetype) < 0.25)) {
        return base('missed-value', 'Missed value bet',
          'Checked the ' + street + ' with second pair against ' + V.name,
          'Bet second pair for thin value and protection — about ' + UI.fmt(Math.round(pot / 3)) + ' (a third of the pot) keeps the pot small.');
      }
      if (a === 'check' && V && villainFoldy(V.archetype) >= 0.25 &&
          liveOpponents().length === 1 && handClass(hero.hole, table.community) === 'draw-strong') {
        return base('missed-value', 'Missed semi-bluff',
          'Checked with a strong draw against ' + V.name,
          'A strong draw wins two ways — they fold now, or you hit your hand. A half-pot semi-bluff (~' + UI.fmt(Math.round(pot / 2)) + ') takes the pot whenever they fold and still has outs when they call; checking gives up the fold equity.');
      }
      var needFold = legal.callAmount / (pot + legal.callAmount);
      var foldEq = eq;
      var raiseInfoF = V ? villainRaiseInfo(table.players.indexOf(V)) : null;
      var raiseF = raiseInfoF && raiseInfoF.deep;
      var customF = V && V.archetype &&
        ['alice', 'amogh', 'donald', 'nathan'].indexOf(V.archetype.id) !== -1;
      var genericF = V && V.archetype && !(V.archetype.neverRaise && villainBluffy(V.archetype) <= 0.10) && !customF;
      if (V && table.street === 'river' && liveOpponents().length === 1 &&
          (hc === 'air' || hc === 'weakpair' || hc === 'secondpair' || hc === 'toppair' || hc === 'overpair' || hc === 'trips' || hc === 'twopair' || hc === 'madehand' || hc === 'nut') &&
          (genericF || customF)) {
        var vAggrF = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
        var vStubbornF = (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5;
        var betEqF = null;
        var tellF = V ? villainSizingTell(table.players.indexOf(V)) : null;
        if (genericF && V.archetype.id === 'rohan' && raiseF)
          betEqF = estimateEquityVsRaiseRangeCustom(hero.hole, table.community,
            V.archetype.id, vAggrF, villainBluffy(V.archetype), vStubbornF, raiseInfoF.needV, V.stack === 0,
            raiseInfoF.checkedFirst);
        else if (genericF && raiseF)
          betEqF = estimateEquityVsRaiseRange(hero.hole, table.community,
            vAggrF, villainBluffy(V.archetype), vStubbornF, raiseInfoF.needV, V.archetype.id === 'station',
            raiseInfoF.checkedFirst);
        else if ((customF || V.archetype.id === 'rohan') && raiseInfoF && !raiseInfoF.deep && V.stack === 0)
          betEqF = estimateEquityVsRaiseShoveShortCustom(hero.hole, table.community,
            V.archetype.id, vAggrF, villainBluffy(V.archetype), vStubbornF, raiseInfoF.needV,
            raiseInfoF.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfoF.raiseTo / (raiseInfoF.heroPot + raiseInfoF.heroBet),
            raiseInfoF.checkedFirst);
        else if (genericF && V.archetype.id !== 'rohan' && raiseInfoF && !raiseInfoF.deep && V.stack === 0)
          betEqF = estimateEquityVsRaiseShoveShort(hero.hole, table.community,
            vAggrF, villainBluffy(V.archetype), vStubbornF, raiseInfoF.needV, V.archetype.id === 'station',
            raiseInfoF.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfoF.raiseTo / (raiseInfoF.heroPot + raiseInfoF.heroBet),
            raiseInfoF.checkedFirst);
        else if (genericF && tellF && tellF.unit === 'pot' && tellF.ratio < 0.7)
          betEqF = estimateEquityVsBettingRangeSmall(hero.hole, table.community,
            vAggrF, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
            villainPriorActions(table.players.indexOf(V)));
        else if (genericF)
          betEqF = estimateEquityVsBettingRange(hero.hole, table.community,
            vAggrF, villainBluffy(V.archetype), 1, vGate,
            villainPriorActions(table.players.indexOf(V)));
        else if (customF && !raiseInfoF && tellF && tellF.unit === 'pot' && tellF.ratio < 0.7)
          betEqF = estimateEquityVsBettingRangeCustomSmall(hero.hole, table.community,
            V.archetype.id, vAggrF, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly),
            villainPriorActions(table.players.indexOf(V)));
        else if (!raiseInfoF)
          betEqF = estimateEquityVsBettingRangeCustom(hero.hole, table.community,
            V.archetype.id, vAggrF, villainBluffy(V.archetype),
            villainPriorActions(table.players.indexOf(V)));
        if (betEqF != null) foldEq = betEqF;
      }
      if (V && table.street !== 'river' && liveOpponents().length === 1 &&
          (hc === 'air' || hc === 'weakpair' || hc === 'secondpair' || hc === 'toppair' || hc === 'overpair' || hc === 'trips' || hc === 'twopair' || hc === 'madehand' || hc === 'nut' || hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') &&
          (genericF || customF) &&
          !villainCalledBig(table.players.indexOf(V))) {
        var vAggrF2 = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
        var vStubbornF2 = (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5;
        var betEqF2 = null;
        var tellF2 = V ? villainSizingTell(table.players.indexOf(V)) : null;
        if (genericF && V.archetype.id === 'rohan' && raiseF)
          betEqF2 = estimateEquityVsRaiseRangeCustomPostflop(hero.hole, table.community,
            V.archetype.id, vAggrF2, villainBluffy(V.archetype), vStubbornF2, raiseInfoF.needV, V.stack === 0,
            raiseInfoF.checkedFirst);
        else if (genericF && raiseF)
          betEqF2 = estimateEquityVsRaiseRangePostflop(hero.hole, table.community,
            vAggrF2, villainBluffy(V.archetype), vStubbornF2, raiseInfoF.needV, V.archetype.id === 'station',
            raiseInfoF.checkedFirst);
        else if ((customF || V.archetype.id === 'rohan') && raiseInfoF && !raiseInfoF.deep && V.stack === 0)
          betEqF2 = estimateEquityVsRaiseShoveShortCustom(hero.hole, table.community,
            V.archetype.id, vAggrF2, villainBluffy(V.archetype), vStubbornF2, raiseInfoF.needV,
            raiseInfoF.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfoF.raiseTo / (raiseInfoF.heroPot + raiseInfoF.heroBet),
            raiseInfoF.checkedFirst);
        else if (genericF && V.archetype.id !== 'rohan' && raiseInfoF && !raiseInfoF.deep && V.stack === 0)
          betEqF2 = estimateEquityVsRaiseShoveShort(hero.hole, table.community,
            vAggrF2, villainBluffy(V.archetype), vStubbornF2, raiseInfoF.needV, V.archetype.id === 'station',
            raiseInfoF.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfoF.raiseTo / (raiseInfoF.heroPot + raiseInfoF.heroBet),
            raiseInfoF.checkedFirst);
        else if (genericF && tellF2 && tellF2.unit === 'pot' && tellF2.ratio < 0.7)
          betEqF2 = estimateEquityVsBettingRangeSmallPostflop(hero.hole, table.community,
            vAggrF2, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
            villainPriorActions(table.players.indexOf(V)));
        else if (genericF)
          betEqF2 = estimateEquityVsBettingRangePostflop(hero.hole, table.community,
            vAggrF2, villainBluffy(V.archetype), vGate,
            villainPriorActions(table.players.indexOf(V)));
        else if (customF && !raiseInfoF && tellF2 && tellF2.unit === 'pot' && tellF2.ratio < 0.7)
          betEqF2 = estimateEquityVsBettingRangeCustomSmallPostflop(hero.hole, table.community,
            V.archetype.id, vAggrF2, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly),
            villainPriorActions(table.players.indexOf(V)));
        else if (!raiseInfoF)
          betEqF2 = estimateEquityVsBettingRangeCustomPostflop(hero.hole, table.community,
            V.archetype.id, vAggrF2, villainBluffy(V.archetype),
            villainPriorActions(table.players.indexOf(V)));
        if (betEqF2 != null) foldEq = Math.max(0, Math.min(1, betEqF2 + huDrawNetL - (bigBetL ? drawRealizationDiscount(hc) + (hc === 'draw-strong' && !isMultiway() ? (debitL || 0) : 0) : 0)));
      }
      if (a === 'fold' && legal.toCall > 0 && legal.toCall < pot * 0.35 && foldEq > needFold + 0.10) {
        return base('weak-fold', 'Folding too often',
          'Folded to a small bet of ' + UI.fmt(legal.toCall),
          'That was a tiny bet — you don\'t need a great hand to call it. If you always fold to small bets, other players will keep bluffing you.');
      }
    } catch {  }
    return null;
  }

  function pct(x) { return Math.round(x * 100) + '%'; }

  function liveOpponents() {
    var live = [];
    for (var i = 1; i < table.players.length; i++) {
      var pl = table.players[i];
      if (!pl.folded && !pl.sittingOut) live.push(pl);
    }
    return live;
  }

  function heroPositionName() {
    var n = table.players.length, order = [], s = table.button;
    for (var k = 0; k < n; k++) {
      s = (s + 1) % n;
      var p = table.players[s];
      if (!p.sittingOut) order.push(s);
    }
    var pos = order.indexOf(0), m = order.length;
    if (m <= 2) return pos === m - 1 ? 'button' : 'big blind';
    if (pos === m - 1) return 'button';
    if (pos === m - 2) return 'cutoff';
    if (pos === 0) return 'small blind';
    if (pos === 1) return 'big blind';
    if (pos <= 2) return 'early position';
    return 'middle position';
  }

  function opponentReads() {

    var live = liveOpponents();
    if (!live.length) return '';
    var ranked = live.slice().sort(function (a, b) {
      var ba = (a.bet || 0), bb = (b.bet || 0);
      if (bb !== ba) return bb - ba;
      return (b.stack || 0) - (a.stack || 0);
    });
    var top = ranked.slice(0, 3);
    var reads = top.map(function (p) {
      var A = p.archetype, name = UI.escapeHtml(p.name);
      var tag = (A && A.tagline) ? String(A.tagline) : 'unknown style';
      return '<b>' + name + '</b> — ' + UI.escapeHtml(tag);
    });

    return '<div class="coach-opps">🎯 Table:<br>• ' + reads.join('<br>• ') +
      (live.length > 3 ? '<br>… +' + (live.length - 3) + ' more at the table' : '') + '</div>';
  }

  function isSuited(hole) {
    return hole.length === 2 && hole[0].s === hole[1].s;
  }
  function isMultiway() {
    return liveOpponents().length >= 2;
  }

  function pickVillain() {
    var live = [];
    for (var i = 1; i < table.players.length; i++) {
      var pl = table.players[i];
      if (!pl.folded && !pl.sittingOut) live.push(pl);
    }
    if (!live.length) return null;
    if (live.length === 1) return live[0];
    var best = -1;
    live.forEach(function (p) { var b = p.bet || 0; if (b > best) best = b; });
    if (!(best > 0)) return live[0];
    var tied = live.filter(function (p) { return (p.bet || 0) === best; });
    if (tied.length === 1) return tied[0];
    var aggressor = null;
    if (handRec && handRec.timeline) handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.street !== table.street) return;
      if (t.action !== 'bet' && t.action !== 'raise') return;
      var pl = table.players[t.player];
      if (pl && tied.indexOf(pl) !== -1) aggressor = pl;
    });
    return aggressor || tied[0];
  }

  function villainLine(V) {
    if (!V) return '';
    return ' <span class="coach-v">vs ' + UI.escapeHtml(V.name) + ': ' +
      UI.escapeHtml(exploitLine(V.archetype)) + '.</span>';
  }

  function scareCardRank() {
    var c = table.community;
    if (!c.length) return null;
    var last = c[c.length - 1], prevMax = 0;
    for (var i = 0; i < c.length - 1; i++) prevMax = Math.max(prevMax, c[i].r);
    return (last.r >= 11 && last.r > prevMax) ? rankName(last.r) : null;
  }

  function botThinkingNotes(e) {
    if (!handRec || !handRec.timeline) return;
    var cands = [];
    handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.player === 0) return;
      if (t.action !== 'bet' && t.action !== 'raise') return;
      var p = table.players[t.player];
      if (!p || !p.archetype) return;
      var size = t.bet || t.amount || 0;
      if (!(size > 0) || !(t.pot > 0)) return;
      cands.push({ t: t, p: p, ratio: size / t.pot });
    });
    if (!cands.length) return;

    cands.sort(function (a, b) {
      var sa = a.ratio + (a.t.street === 'preflop' && a.t.action === 'raise' ? 0.5 : 0);
      var sb = b.ratio + (b.t.street === 'preflop' && b.t.action === 'raise' ? 0.5 : 0);
      return sb - sa;
    });
    var seen = {}, notes = [];
    cands.forEach(function (c) {
      if (notes.length >= 2) return;
      var id = c.p.archetype.id;
      if (seen[id]) return;
      seen[id] = true;
      var why = thinkingWhy(c.p.archetype, c.t);
      if (why) notes.push('💭 ' + UI.escapeHtml(c.p.archetype.emoji || '🤖') + ' <b>' +
        UI.escapeHtml(c.p.name) + '</b> ' + why);
    });
    notes.forEach(function (n) { UI.log(n, 'hl-think'); });
  }

  function thinkingWhy(A, t) {
    var verb = t.action === 'raise' ? 'raised' : 'bet';
    var where = t.street === 'preflop' ? 'preflop' : 'on the ' + t.street;
    var base = verb + ' ' + UI.fmt(t.bet || t.amount) + ' ' + where;
    switch (A.id) {
      case 'maniac': return base + ' — with ~65% of hands in range, any two cards qualify. Your exploit: trap with strong hands, never bluff.';
      case 'station': return base + ' — they almost never raise, so this is real strength. Believe it; fold your marginal hands.';
      case 'rock': return base + ' — they play ~10% of hands. This is premiums only.';
      case 'nathan': return base + ' — the trap springs. They never raise before the river without a monster.';
      case 'amogh': return base + ' — sizing is the weapon. Big bets mean big hands; don\'t bluff-catch light.';
      case 'nit': return base + ' — they fold everything but the best hands. Respect their bets.';
      case 'pro': return base + ' — a strong tournament player. When they re-raise, they usually have it. Don\'t fight back without a good hand.';
      case 'lag': return base + ' — plays lots of hands aggressively. Could have anything; re-raise your strong hands.';
      case 'shark': return base + ' — strong tight-aggressive player, balanced between value and bluffs. Don\'t get fancy.';
      default:
        var lo = Math.round(((A.openTier || 3) / 6) * 100);
        return base + ' — fits a ~' + lo + '%-range profile. Play your standard exploit.';
    }
  }

  function preflopRaiseCount() {
    var raises = 0;
    if (handRec && handRec.timeline) handRec.timeline.forEach(function (t) {
      if (t.t === 'action' && t.street === 'preflop' &&
          (t.action === 'bet' || t.action === 'raise')) raises++;
    });
    return raises;
  }
  function streetRaiseCount() {
    var raises = 0;
    if (handRec && handRec.timeline && table) handRec.timeline.forEach(function (t) {
      if (t.t === 'action' && t.street === table.street &&
          (t.action === 'bet' || t.action === 'raise')) raises++;
    });
    return raises;
  }
  function preflopSpot() {
    var legal = table.legalActions(0);
    if (legal.toCall === 0) return 'open';
    var raises = preflopRaiseCount();
    if (raises <= 1) return 'facing-open';
    if (raises === 2) return 'facing-3bet';
    return 'facing-4bet+';
  }

  function villainTighty(A) {
    A = A || {};
    var t = A.openTier || 3;
    return 1 - (t - 1) / 5;
  }

  function effStackChips(villainIdx) {
    var eff = table.players[0].stack;
    table.players.forEach(function (p, i) {
      if (i === 0 || p.folded || p.sittingOut) return;
      if (villainIdx == null || i === villainIdx) eff = Math.min(eff, p.stack);
    });
    return eff;
  }
  function effStackBB(villainIdx) {
    return table.bb > 0 ? effStackChips(villainIdx) / table.bb : 99;
  }

  function estimateVillainRange(idx) {
    var p = table.players[idx];
    var A = (p && p.archetype) || {};
    var label = 'unknown', strength = 0.5, actions = 0;
    var neverRaises = (A.id === 'nathan' || A.id === 'rohan');
    if (handRec && handRec.timeline) handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.player !== idx) return;
      actions++;
      var size = t.bet || t.amount || 0, pot = t.pot || 1;

      var ratio = size / Math.max(1, pot - size);
      if (t.street === 'preflop') {
        if (t.action === 'raise' || t.action === 'bet') {
          label = 'strong'; strength = Math.max(strength, 0.75);
        } else if (t.action === 'call') {

          if (label !== 'strong') { label = 'capped'; strength = Math.min(strength, 0.45); }
        }
      } else if (t.action === 'bet' || t.action === 'raise') {
        if (neverRaises && villainBluffy(A) <= 0.10) { label = 'strong'; strength = 0.85; }
        else if (neverRaises && ratio >= 0.7) { label = 'polarized'; strength = 0.7; }
        else if (ratio > 1.0) { label = 'polarized'; strength = 0.7; }
        else if (ratio >= 0.7) { label = 'strong'; strength = Math.max(strength, 0.7); }
        else if (ratio <= 0.35) {
          if (label !== 'strong' && label !== 'polarized') { label = 'capped'; strength = Math.min(strength, 0.4); }
        } else if (label === 'unknown') label = 'wide';
      } else if (t.action === 'check' && label === 'strong') {
        label = 'capped'; strength = 0.45;
      }
    });

    return { label: label, strength: strength, actions: actions };
  }

  function concreteRangeRead(V, range) {
    if (!V || !range || range.label === 'unknown') return '';
    var name = V.isHero ? 'You' : V.name;
    var A = V.archetype || {};
    var wet = false;
    try { wet = boardTexture(table.community) === 'wet'; } catch { wet = false; }
    var bluffy = villainBluffy(A), tight = villainTighty(A);
    switch (range.label) {
      case 'capped':
        return wet
          ? name + "'s range is capped: mostly one pair or a draw — a monster would usually raise on this draw-heavy board."
          : name + "'s range is capped: medium pairs and decent hands, no monster — premiums would have re-raised.";
      case 'strong':
        if (A.id === 'lag')
          return name + ' shows strength, but his big raises are wide — pressure plays are in there too, not just monsters.';
        return tight > 0.6
          ? name + ' shows strength — and from a tight player that almost always means a big hand: a strong pair or better.'
          : name + ' shows strength: likely a strong pair, two pair, or a big draw.';
      case 'polarized':
        return bluffy > 0.5
          ? name + "'s range is either a monster or a bluff — and he bluffs enough that you can't fold everything."
          : name + "'s range is either a monster or a bluff — but he rarely bluffs, so weight it heavily toward a monster.";
      case 'wide':
        return tight > 0.6
          ? name + ' bet a medium size, so this barely narrows him down: pairs and draws are in there.'
          : name + ' plays a wide range, so this barely narrows him down: pairs, draws, and some air are all in there.';
    }
    return '';
  }

  function villainRaiseInfo(idx) {
    if (!handRec || !handRec.timeline) return null;
    var entries = [];
    handRec.timeline.forEach(function (t) {
      if (t.t === 'action' && t.street === table.street) entries.push(t);
    });
    var ri = -1;
    for (var i = entries.length - 1; i >= 0; i--) {
      if (entries[i].player === idx && entries[i].action === 'raise') { ri = i; break; }
      if (entries[i].player === idx && (entries[i].action === 'bet' || entries[i].action === 'call')) break;
    }
    if (ri < 0) return null;
    var raiseTo = entries[ri].bet || 0;
    var villainPrev = 0, faced = 0, facedPlayer = -1, facedIdx = -1;
    var checkIdx = -1, villainAggroBeforeCheck = false;
    for (var j = 0; j < ri; j++) {
      if (entries[j].player === idx && typeof entries[j].bet === 'number')
        villainPrev = entries[j].bet;
      if (entries[j].player === idx && checkIdx < 0 &&
          (entries[j].action === 'bet' || entries[j].action === 'raise'))
        villainAggroBeforeCheck = true;
      if (entries[j].player === idx && entries[j].action === 'check' && checkIdx < 0)
        checkIdx = j;
      if (entries[j].player !== idx &&
          (entries[j].action === 'bet' || entries[j].action === 'raise') &&
          (entries[j].bet || 0) > faced) {
        faced = entries[j].bet || 0;
        facedPlayer = entries[j].player;
        facedIdx = j;
      }
    }
    var checkedFirst = checkIdx >= 0 && !villainAggroBeforeCheck &&
      facedIdx > checkIdx && !(villainPrev > 0);
    if (!(faced > villainPrev) || !(raiseTo > faced)) return null;
    var toCallV = faced - villainPrev;
    var potBefore = (entries[ri].pot || 0) - (raiseTo - villainPrev);
    if (!(potBefore > 0)) return null;
    var pl = table.players[idx];
    var vTotal = pl ? (pl.stack || 0) + (pl.bet || 0) : 0;
    var sprV = pl ? (vTotal - villainPrev) / potBefore : 99;
    return { needV: toCallV / (potBefore + toCallV), deep: sprV >= 2.5,
      stackFrac: vTotal > 0 ? toCallV / vTotal : 0, heroBet: toCallV, heroPot: potBefore,
      raiseTo: raiseTo, cold: facedPlayer !== 0, checkedFirst: checkedFirst };
  }

  function villainPriorActions(idx) {
    if (!handRec || !handRec.timeline || !table || !table.community) return null;
    var out = [];
    ['flop', 'turn'].forEach(function (streetName) {
      var nCards = streetName === 'flop' ? 3 : 4;
      if (!(nCards < table.community.length)) return;
      var seenAggro = false, candidate = null, spoiled = false;
      handRec.timeline.forEach(function (t) {
        if (t.t !== 'action' || t.street !== streetName) return;
        if (t.player === idx) {
          if (!candidate && !seenAggro && (t.action === 'bet' || t.action === 'check')) {
            candidate = { n: nCards, a: t.action };
            if (t.action === 'bet' && t.bet > 0 && t.pot > t.bet) {
              var priorRatio = t.bet / (t.pot - t.bet);
              candidate.size = priorRatio < 0.7 ? 'small' : priorRatio <= 1.0 ? 'big' : 'over';
              var priorArch = table.players[idx] && table.players[idx].archetype;
              candidate.friendly = !!(priorArch && priorArch.friendly);
            }
          }
          else if (candidate && candidate.a === 'check' && t.action !== 'check')
            spoiled = true;
        }
        if (t.action === 'bet' || t.action === 'raise') seenAggro = true;
      });
      if (candidate && !spoiled) out.push(candidate);
    });
    return out.length ? out : null;
  }

  function villainPriorActionClause(actions, villainId) {
    if (!actions || !actions.length) return '';
    var parts = actions.map(function (p) {
      var action = typeof p === 'number' ? 'bet' : p.a;
      var nCards = typeof p === 'number' ? p : p.n;
      return { a: action, street: nCards === 3 ? 'flop' : 'turn',
        size: typeof p === 'number' ? null : p.size };
    });
    var allBet = parts.every(function (p) { return p.a === 'bet'; });
    var allCheck = parts.every(function (p) { return p.a === 'check'; });
    if (allBet && parts.some(function (p) { return p.size; }))
      return ', after ' + parts.map(function (p) {
        return 'betting ' + (p.size === 'over' ? 'more than the pot' : p.size) + ' on the ' + p.street;
      }).join(' and ') + ' too — his earlier bet sizes narrow what he can have';
    if (allBet)
      return ', after betting the ' + parts.map(function (p) { return p.street; }).join(' and ') +
        ' too — his bluffs had to fire again every street';
    if (allCheck)
      return ', after checking the ' + parts.map(function (p) { return p.street; }).join(' and ') +
        ' too' + (villainId === 'rohan'
          ? ' — that earlier pass still tells us something about his hand'
          : ' — his best hands would usually have bet earlier');
    return ', after ' + parts.map(function (p) {
      return p.a === 'bet'
        ? 'betting' + (p.size ? ' ' + (p.size === 'over' ? 'more than the pot' : p.size) : '') + ' on the ' + p.street
        : 'checking the ' + p.street;
    }).join(' and ') + ' — each earlier choice narrows what he can have';
  }

  function villainSizingTell(idx) {
    var entries = [];
    if (handRec && handRec.timeline) handRec.timeline.forEach(function (t) {
      if (t.t === 'action' && t.player === idx && t.street === table.street) entries.push(t);
    });
    var li = -1;
    for (var i = entries.length - 1; i >= 0; i--) {
      if (entries[i].action === 'bet' || entries[i].action === 'raise') { li = i; break; }
    }
    if (li < 0) return null;
    var last = entries[li];
    var total = last.bet || last.amount || 0;
    if (table.street === 'preflop') {
      var bbMult = table.bb > 0 ? total / table.bb : 0;
      return {
        size: bbMult <= 2.5 ? 'small' : bbMult <= 3.5 ? 'medium' : bbMult <= 6 ? 'large' : 'overbet',
        ratio: bbMult, unit: 'bb'
      };
    }
    var betBefore = 0;
    for (var j = li - 1; j >= 0; j--) {
      if (typeof entries[j].bet === 'number') { betBefore = entries[j].bet; break; }
    }
    var added = total - betBefore, potBefore = (last.pot || 0) - added;
    if (!(added > 0) || !(potBefore > 0)) return null;
    var ratio = added / potBefore;
    return {
      size: ratio <= 0.4 ? 'small' : ratio <= 0.8 ? 'medium' : ratio <= 1.2 ? 'large' : 'overbet',
      ratio: ratio, unit: 'pot'
    };
  }

  function isStealSpot() {
    if (table.street !== 'preflop') return null;
    var posName = heroPositionName();
    if (posName !== 'button' && posName !== 'cutoff' && posName !== 'small blind') return null;
    var acted = false;
    if (handRec && handRec.timeline) handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.street !== 'preflop' || t.player === 0) return;
      if (t.action === 'call' || t.action === 'raise' || t.action === 'bet') acted = true;
    });
    if (acted) return null;
    var targets = [];
    [table.sbIdx, table.bbIdx].forEach(function (i) {
      var pl = table.players[i];
      if (pl && !pl.isHero && !pl.folded && !pl.sittingOut) targets.push(pl);
    });
    if (!targets.length) return null;
    return { canSteal: true, pos: posName, targets: targets };
  }

  function isCurrentNuts(hole, community, ev) {
    if (!ev || ev.cat < 4) return false;
    var boardRanks = {}, boardSuits = [0, 0, 0, 0], heroRanks = {};
    community.forEach(function (c) {
      boardRanks[c.r] = (boardRanks[c.r] || 0) + 1;
      boardSuits[c.s]++;
    });
    hole.forEach(function (c) { heroRanks[c.r] = (heroRanks[c.r] || 0) + 1; });
    function copiesLeft(rank) {
      return 4 - (boardRanks[rank] || 0) - (heroRanks[rank] || 0);
    }
    function cardLeft(rank, suit) {
      var i;
      for (i = 0; i < community.length; i++)
        if (community[i].r === rank && community[i].s === suit) return false;
      for (i = 0; i < hole.length; i++)
        if (hole[i].r === rank && hole[i].s === suit) return false;
      return true;
    }
    function straightRanks(top) {
      var out = [], t;
      for (t = 0; t < 5; t++) out.push(top === 5 && t === 4 ? 14 : top - t);
      return out;
    }
    function boardRanksInWindow(top) {
      var need = straightRanks(top), n = 0, i;
      for (i = 0; i < need.length; i++) if (boardRanks[need[i]]) n++;
      return n;
    }
    function higherStraightPossible(top) {
      var t, need, i, missing, ok;
      for (t = top + 1; t <= 14; t++) {
        need = straightRanks(t);
        if (boardRanksInWindow(t) < 3) continue;
        missing = [];
        for (i = 0; i < need.length; i++)
          if (!boardRanks[need[i]]) missing.push(need[i]);
        if (missing.length > 2) continue;
        ok = true;
        for (i = 0; i < missing.length; i++)
          if (copiesLeft(missing[i]) < 1) ok = false;
        if (ok) return true;
      }
      return false;
    }
    function flushPossible() {
      return boardSuits.some(function (n) { return n >= 3; });
    }
    function boardPaired() {
      return Object.keys(boardRanks).some(function (r) { return boardRanks[r] >= 2; });
    }
    function straightFlushPossible() {
      var s, t, need, inSuit, i, k, missing, ok, found;
      for (s = 0; s < 4; s++) {
        for (t = 5; t <= 14; t++) {
          need = straightRanks(t);
          inSuit = 0;
          missing = [];
          for (i = 0; i < need.length; i++) {
            found = false;
            for (k = 0; k < community.length; k++)
              if (community[k].r === need[i] && community[k].s === s) found = true;
            if (found) inSuit++;
            else missing.push(need[i]);
          }
          if (inSuit < 3 || missing.length > 2) continue;
          ok = true;
          for (i = 0; i < missing.length; i++)
            if (!cardLeft(missing[i], s)) ok = false;
          if (ok) return true;
        }
      }
      return false;
    }
    function higherFlushPossible(top, suit) {
      var r;
      if (boardSuits[suit] < 3) return false;
      for (r = top + 1; r <= 14; r++)
        if (cardLeft(r, suit)) return true;
      return false;
    }
    if (ev.cat === 4) {
      if (flushPossible() || boardPaired()) return false;
      return !higherStraightPossible(ev.kickers[0]);
    }
    if (ev.cat === 5) {
      if (boardPaired() || straightFlushPossible()) return false;
      return !higherFlushPossible(ev.kickers[0], ev.best5[0].s);
    }
    if (ev.cat === 6) {
      if (straightFlushPossible()) return false;
      var trips = ev.kickers[0], r;
      for (r in boardRanks) {
        if (boardRanks[r] < 2) continue;
        if (copiesLeft(+r) >= 4 - boardRanks[r]) return false;
        if (+r > trips && copiesLeft(+r) >= 1) return false;
      }
      return true;
    }
    if (ev.cat === 7) return !straightFlushPossible();
    if (ev.cat === 8) {
      var top = ev.kickers[0], s, t, need, inSuit, i, k, missing, ok, found;
      for (s = 0; s < 4; s++) {
        for (t = top + 1; t <= 14; t++) {
          need = straightRanks(t);
          inSuit = 0;
          missing = [];
          for (i = 0; i < need.length; i++) {
            found = false;
            for (k = 0; k < community.length; k++)
              if (community[k].r === need[i] && community[k].s === s) found = true;
            if (found) inSuit++;
            else missing.push(need[i]);
          }
          if (inSuit < 3 || missing.length > 2) continue;
          ok = true;
          for (i = 0; i < missing.length; i++)
            if (!cardLeft(missing[i], s)) ok = false;
          if (ok) return false;
        }
      }
      return true;
    }
    return false;
  }

  function isTripsNuts(tripsRank, community) {
    var ranks = community.map(function (c) { return c.r; });
    var seen = {};
    for (var i = 0; i < ranks.length; i++) {
      if (seen[ranks[i]]) return false;
      seen[ranks[i]] = true;
    }
    var suits = [0, 0, 0, 0];
    community.forEach(function (c) { suits[c.s]++; });
    if (suits.some(function (n) { return n >= 3; })) return false;
    var rs = ranks.slice().sort(function (a, b) { return a - b; });
    if (rs.indexOf(14) !== -1) rs.unshift(1);
    for (var j = 0; j + 2 < rs.length; j++) {
      if (rs[j + 2] - rs[j] <= 4) return false;
    }
    return tripsRank === Math.max.apply(null, ranks);
  }

  function handClass(hole, community) {
    var d = detectDraws(hole, community);
    var ev = (hole.length + community.length >= 5) ? evaluate7(hole.concat(community)) : null;
    if (ev && ev.cat >= 4) {

      var boardOnly = (ev.best5 || []).every(function (c) {
        return !hole.some(function (h) { return h.r === c.r && h.s === c.s; });
      });
      if (boardOnly) return 'board';
      if (isCurrentNuts(hole, community, ev)) return 'nut';
      return 'madehand';
    }
    if (d.flushDraw && d.oesd) return 'draw-strong';
    if (ev) {
      if (ev.cat === 3) {
        if (isTripsNuts(ev.kickers[0], community)) return 'nut';
        return 'trips';
      }
      if (ev.cat === 2) return 'twopair';
      if (ev.cat === 1) {
        var pr = ev.kickers[0];

        var heroHasPair = hole.some(function (c) { return c.r === pr; });
        if (!heroHasPair) {
          if (d.flushDraw || d.oesd) return 'draw';
          if (d.gutshot) return 'draw-weak';
          return 'air';
        }
        var boardRanks = community.map(function (c) { return c.r; }).sort(function (a, b) { return b - a; });
        var bmax = boardRanks[0], bsecond = boardRanks[1];
        if (pr > bmax) return 'overpair';
        if (pr === bmax) return 'toppair';
        if (pr === bsecond) return 'secondpair';
        return 'weakpair';
      }
    }
    if (d.flushDraw || d.oesd) return 'draw';
    if (d.gutshot) return 'draw-weak';
    return 'air';
  }

  function handClassName(hc) {
    return { nut: 'the nuts', madehand: 'a strong made hand', overpair: 'an overpair', toppair: 'top pair',
      trips: 'three of a kind', twopair: 'two pair',
      secondpair: 'second pair', weakpair: 'a weak pair', 'draw-strong': 'a monster draw', draw: 'a draw',
      'draw-weak': 'a weak draw', air: 'nothing',
      board: 'the board (your cards don\'t improve it)' }[hc] || 'your hand';
  }

  function betCallAhead() {
    return countCallersAhead() > 0;
  }

  function countCallersAhead() {
    var callers = {}, n = 0, sawAggro = false;
    if (handRec && handRec.timeline) handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.street !== table.street || t.player === 0) return;
      if (t.action === 'bet' || t.action === 'raise') sawAggro = true;
      else if (t.action === 'call' && sawAggro && !callers[t.player]) { callers[t.player] = true; n++; }
    });
    return n;
  }

  function countLimpers() {
    var n = 0, raised = false;
    if (handRec && handRec.timeline) handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.street !== 'preflop') return;
      if (t.action === 'raise' || t.action === 'bet') raised = true;

      if (t.action === 'call' && !raised) n++;
    });
    return n;
  }

  function countCallersAfterOpen() {
    var n = 0, raised = false;
    if (handRec && handRec.timeline) handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.street !== 'preflop') return;
      if (t.action === 'raise' || t.action === 'bet') raised = true;
      if (t.action === 'call' && raised) n++;
    });
    return n;
  }

  function preflopCallersInfo() {
    if (!handRec || !handRec.timeline || !table) return null;
    var raised = false, justCalled = {}, justBefore = {}, nJust = 0;
    var prevBet = {}, info = [], seen = {};
    var ok = true;
    handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.street !== 'preflop') return;
      if (t.action === 'raise' || t.action === 'bet') raised = true;
      else if (t.action === 'call' && !raised) {
        justCalled[t.player] = true;
        justBefore[t.player] = nJust;
        nJust++;
      } else if (t.action === 'call' && raised && t.player !== 0 && !seen[t.player]) {
        seen[t.player] = true;
        var p = table.players[t.player];
        var callAmt = (t.bet || 0) - (prevBet[t.player] || 0);
        if (!p || p.folded || !p.archetype ||
            !(callAmt > 0) || !(t.pot > 0)) { ok = false; return; }
        var posC = positionScore(table, t.player);
        var entry = {
          aggression: p.archetype.aggression,
          callTier: p.archetype.callTier,
          threeBetTier: p.archetype.threeBetTier,
          villainId: p.archetype.id,
          pos: posC,
          need: callAmt / t.pot,
          openBB: table.bb > 0 ? (t.bet || 0) / table.bb : 2.5,
          sd: stackDiscount(p, callAmt, p.archetype)
        };
        if (justCalled[t.player]) {
          entry.kind = 'limpCall';
          entry.openTier = posC >= 0.75 && typeof p.archetype.openTierLate === 'number'
            ? p.archetype.openTierLate : (p.archetype.openTier || 3);
          entry.limp = p.archetype.limp;
          entry.nJustCalled = justBefore[t.player] || 0;
        }
        info.push(entry);
      }
      if (typeof t.bet === 'number') prevBet[t.player] = t.bet;
    });
    return ok && info.length ? info : null;
  }

  function preflopOthersInfo(vIdx) {
    if (!handRec || !handRec.timeline || !table) return null;
    var raises = 0, openerIdx = -1, nJustCalled = 0, justCalled = {}, justBefore = {};
    var prevBet = {}, callers = [], callersBig = [], limpBig = [], seen = {}, ok = true;
    handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.street !== 'preflop') return;
      if (t.action === 'raise' || t.action === 'bet') {
        raises++;
        if (raises === 1) openerIdx = t.player;
        if (seen[t.player]) ok = false;
      } else if (t.action === 'call') {
        if (raises === 0) {
          justCalled[t.player] = true;
          justBefore[t.player] = nJustCalled;
          nJustCalled++;
        } else if (raises === 1 && t.player !== 0 && !seen[t.player]) {
          seen[t.player] = true;
          callers.push({ idx: t.player, bet: t.bet || 0, pot: t.pot || 0,
            prev: prevBet[t.player] || 0 });
        } else if (raises >= 2 && t.player !== 0 && t.player !== openerIdx) {
          if (!seen[t.player] && !justCalled[t.player]) {
            seen[t.player] = true;
            callersBig.push({ idx: t.player, bet: t.bet || 0, pot: t.pot || 0,
              prev: prevBet[t.player] || 0 });
          } else {
            var rec2 = null, list2 = callers.concat(callersBig, limpBig);
            for (var r2 = 0; r2 < list2.length; r2++)
              if (list2[r2].idx === t.player) rec2 = list2[r2];
            if (rec2 && !rec2.second) {
              rec2.second = { bet: t.bet || 0, pot: t.pot || 0,
                prev: prevBet[t.player] || 0 };
            } else if (!rec2 && justCalled[t.player]) {
              seen[t.player] = true;
              limpBig.push({ idx: t.player, bet: t.bet || 0, pot: t.pot || 0,
                prev: prevBet[t.player] || 0 });
            } else {
              var p2 = table.players[t.player];
              if (p2 && !p2.folded) ok = false;
            }
          }
        }
      }
      if (typeof t.bet === 'number') prevBet[t.player] = t.bet;
    });
    if (!ok) return null;
    var descs = [];
    function liveArch(idx) {
      var p = table.players[idx];
      return p && !p.folded && !p.sittingOut && p.archetype ? p : null;
    }
    if (openerIdx > 0 && openerIdx !== vIdx) {
      var op = liveArch(openerIdx);
      if (op) descs.push({
        kind: 'open', openTier: op.archetype.openTier || 3,
        openTierLate: op.archetype.openTierLate, limp: op.archetype.limp,
        villainId: op.archetype.id,
        late: positionScore(table, openerIdx) >= 0.75,
        nJustCalled: nJustCalled
      });
      else if (table.players[openerIdx] && !table.players[openerIdx].folded) return null;
    }
    for (var i = 0; i < callers.length; i++) {
      var ca = callers[i];
      if (ca.idx === vIdx) return null;
      var cp = liveArch(ca.idx);
      if (!cp) {
        if (table.players[ca.idx] && !table.players[ca.idx].folded) return null;
        continue;
      }
      var callAmt = ca.bet - ca.prev;
      if (!(callAmt > 0) || !(ca.pot > 0)) return null;
      var posO = positionScore(table, ca.idx);
      if (ca.second) {
        var callAmt2 = ca.second.bet - ca.second.prev;
        if (!(callAmt2 > 0) || !(ca.second.pot > 0)) return null;
        descs.push({
          kind: 'callCall', aggression: cp.archetype.aggression,
          callTier: cp.archetype.callTier, threeBetTier: cp.archetype.threeBetTier,
          stubborn: cp.archetype.stubborn, villainId: cp.archetype.id, pos: posO,
          limpStage: justCalled[ca.idx] ? {
            openTier: posO >= 0.75 && typeof cp.archetype.openTierLate === 'number'
              ? cp.archetype.openTierLate : (cp.archetype.openTier || 3),
            limp: cp.archetype.limp, nJustCalled: justBefore[ca.idx] || 0
          } : null,
          callStage: {
            need: callAmt / ca.pot,
            openBB: table.bb > 0 ? ca.bet / table.bb : 2.5,
            sd: stackDiscount(cp, callAmt, cp.archetype)
          },
          bigStages: [{
            need: callAmt2 / ca.second.pot,
            sd: stackDiscount(cp, callAmt2, cp.archetype)
          }]
        });
        continue;
      }
      if (justCalled[ca.idx]) {
        descs.push({
          kind: 'limpCall', aggression: cp.archetype.aggression,
          callTier: cp.archetype.callTier, threeBetTier: cp.archetype.threeBetTier,
          openTier: posO >= 0.75 && typeof cp.archetype.openTierLate === 'number'
            ? cp.archetype.openTierLate : (cp.archetype.openTier || 3),
          limp: cp.archetype.limp, nJustCalled: justBefore[ca.idx] || 0,
          villainId: cp.archetype.id, pos: posO,
          need: callAmt / ca.pot,
          openBB: table.bb > 0 ? ca.bet / table.bb : 2.5,
          sd: stackDiscount(cp, callAmt, cp.archetype)
        });
        continue;
      }
      descs.push({
        kind: 'call', aggression: cp.archetype.aggression,
        callTier: cp.archetype.callTier, threeBetTier: cp.archetype.threeBetTier,
        villainId: cp.archetype.id, pos: posO,
        need: callAmt / ca.pot,
        openBB: table.bb > 0 ? ca.bet / table.bb : 2.5,
        sd: stackDiscount(cp, callAmt, cp.archetype)
      });
    }
    for (var j = 0; j < callersBig.length; j++) {
      var cb = callersBig[j];
      if (cb.idx === vIdx) return null;
      var bp = liveArch(cb.idx);
      if (!bp) {
        if (table.players[cb.idx] && !table.players[cb.idx].folded) return null;
        continue;
      }
      var callAmtB = cb.bet - cb.prev;
      if (!(callAmtB > 0) || !(cb.pot > 0)) return null;
      if (cb.second) {
        var callAmtB2 = cb.second.bet - cb.second.prev;
        if (!(callAmtB2 > 0) || !(cb.second.pot > 0)) return null;
        descs.push({
          kind: 'callCall', aggression: bp.archetype.aggression,
          callTier: bp.archetype.callTier, threeBetTier: bp.archetype.threeBetTier,
          stubborn: bp.archetype.stubborn, villainId: bp.archetype.id,
          pos: positionScore(table, cb.idx),
          bigStages: [
            { need: callAmtB / cb.pot, sd: stackDiscount(bp, callAmtB, bp.archetype) },
            { need: callAmtB2 / cb.second.pot, sd: stackDiscount(bp, callAmtB2, bp.archetype) }
          ]
        });
        continue;
      }
      descs.push({
        kind: 'callBig', aggression: bp.archetype.aggression,
        callTier: bp.archetype.callTier, threeBetTier: bp.archetype.threeBetTier,
        stubborn: bp.archetype.stubborn, villainId: bp.archetype.id,
        pos: positionScore(table, cb.idx),
        need: callAmtB / cb.pot,
        openBB: table.bb > 0 ? cb.bet / table.bb : 10,
        sd: stackDiscount(bp, callAmtB, bp.archetype)
      });
    }
    for (var m = 0; m < limpBig.length; m++) {
      var lb = limpBig[m];
      if (lb.idx === vIdx) return null;
      var lp = liveArch(lb.idx);
      if (!lp) {
        if (table.players[lb.idx] && !table.players[lb.idx].folded) return null;
        continue;
      }
      var callAmtL = lb.bet - lb.prev;
      if (!(callAmtL > 0) || !(lb.pot > 0)) return null;
      var posL = positionScore(table, lb.idx);
      var bigL = [{ need: callAmtL / lb.pot, sd: stackDiscount(lp, callAmtL, lp.archetype) }];
      if (lb.second) {
        var callAmtL2 = lb.second.bet - lb.second.prev;
        if (!(callAmtL2 > 0) || !(lb.second.pot > 0)) return null;
        bigL.push({ need: callAmtL2 / lb.second.pot,
          sd: stackDiscount(lp, callAmtL2, lp.archetype) });
      }
      descs.push({
        kind: 'callCall', aggression: lp.archetype.aggression,
        callTier: lp.archetype.callTier, threeBetTier: lp.archetype.threeBetTier,
        stubborn: lp.archetype.stubborn, villainId: lp.archetype.id, pos: posL,
        limpStage: {
          openTier: posL >= 0.75 && typeof lp.archetype.openTierLate === 'number'
            ? lp.archetype.openTierLate : (lp.archetype.openTier || 3),
          limp: lp.archetype.limp, nJustCalled: justBefore[lb.idx] || 0
        },
        bigStages: bigL
      });
    }
    return descs;
  }

  function isNutFlushDraw(hole, community) {
    var suits = [0, 0, 0, 0];
    hole.concat(community).forEach(function (c) { suits[c.s]++; });
    var ds = suits.indexOf(4);
    if (ds < 0) return false;
    return hole.some(function (c) { return c.s === ds && c.r === 14; });
  }

  function isSmallPair(hole) {
    return hole.length === 2 && hole[0].r === hole[1].r && hole[0].r <= 9;
  }

  function boardTexture(community) {
    if (community.length < 3) return 'dry';
    var suits = [0, 0, 0, 0];
    community.forEach(function (c) { suits[c.s]++; });

    if (suits.some(function (n) { return n >= 4; })) return 'completed';
    if (suits.some(function (n) { return n === 3; })) return 'wet';

    var seen = {};
    community.forEach(function (c) { seen[c.r] = true; });
    var rs = Object.keys(seen).map(Number).sort(function (a, b) { return a - b; });
    for (var i = 0; i + 2 < rs.length; i++) {
      if (rs[i + 2] - rs[i] <= 4) return 'wet';
    }
    return 'dry';
  }

  function rangeAwareEquityPreflop(hole, maxTier) {
    return estimateEquityVsRange(hole, Math.min(6, Math.max(1, maxTier || 3)), 5000);
  }

  function mkVerdict(advice, strength, msg, lesson) {
    return { advice: advice, strength: strength, msg: msg, lesson: lesson || '', html: null };
  }

  function textLen(html) {
    return String(html).replace(/<[^>]*>/g, '').length;
  }

  function coachVerdict() {
    var hero = table.players[0];
    var legal = table.legalActions(0);
    try {
      var V = pickVillain();
      var vIdx = V ? table.players.indexOf(V) : -1;
      var esc = UI.escapeHtml;
      var vName = V ? esc(V.name) : 'they';
      var posName = heroPositionName();
      var nm = hero.hole.slice().sort(function (a, b) { return b.r - a.r; })
        .map(function (c) { return rankName(c.r); }).join(' ');
      var ctx = {
        hero: hero, legal: legal, toCall: legal.toCall, pot: table.potTotal(),
        V: V, vIdx: vIdx, vName: vName, posName: posName,
        tier: holeTier(hero.hole),
        nmHtml: '<b>' + esc(nm) + '</b>', esc: esc, fmt: UI.fmt
      };
      var v = (table.street === 'preflop') ? coachPreflop(ctx) : coachPostflop(ctx);

      var isMultiLimp = table.street === 'preflop' && countLimpers() >= 3;

      var limpedMulti = table.street === 'preflop' && table.currentBet <= table.bb && isMultiway();

      var multiwayNoAggro = isMultiway() && table.street !== 'preflop' &&
        !(V && (V.bet || 0) > 0);
      var tail = (isMultiLimp || limpedMulti || multiwayNoAggro) ? '' : villainLine(V);

      var posPhrase = { 'button': 'on the button', 'cutoff': 'in the cutoff', 'small blind': 'in the small blind', 'big blind': 'in the big blind', 'early position': 'in early position', 'middle position': 'in middle position' }[posName] || ('in ' + posName);
      var posNote = ' <span class="coach-pos">📍 You\'re ' + esc(posPhrase) + '.</span>';
      var stageNote = tourneyStageTip();
      var multiNote = multiwayNote();

      var reads = coachDecisions.length === 0 ? opponentReads() : '';
      if (v.msg) {
        var budget = reads ? 800 : 480;
        var extras = '';
        var baseLen = textLen(v.msg + tail + posNote + reads);
        if (baseLen > budget) { tail = ''; baseLen = textLen(v.msg + tail + posNote + reads); }
        if (baseLen > budget) { posNote = ''; baseLen = textLen(v.msg + tail + posNote + reads); }
        if (baseLen + textLen(stageNote) <= budget) extras += stageNote;
        if (baseLen + textLen(extras + multiNote) <= budget) extras += multiNote;
        v.html = v.msg + tail + posNote + extras + reads;
      } else {
        v.html = null;
      }
      return v;
    } catch (err) {

      if (window.__coachDebug || /[?&]coachdebug=1/.test(location.search)) {
        console.error('[coach] verdict failed:', err);
        if (typeof UI !== 'undefined' && UI.log) {
          UI.log('🐛 Coach error: ' + (err && err.message), 'hl-leak');
        }
      }
      return { advice: null, strength: 'marginal', msg: '', lesson: '', html: null, error: String(err && err.message) };
    }
  }

  try {
    window.coachVerdict = coachVerdict;
    window.coachState = function () {
      var l = table.legalActions(0);
      return { toCall: l.toCall, canBet: !!l.canBet, canRaise: !!l.canRaise,
               street: table.street, pot: table.potTotal(),
               stack: table.players[0].stack };
    };
    window.__coachTestHooks = {
      recap: coachRecap,
      detectLeak: detectLeak,
      setDecisions: function (ds) { coachDecisions = ds; },
      setTable: function (t) { table = t; },
      emitEvent: function (e) { onTableEvent(e); },
      setGameMode: function (m) { gameMode = m; },
      setHandRec: function (r) { handRec = r; },
      setPendingAdvice: function (a) { pendingAdvice = a; },
      adviceFollowed: adviceFollowed,
      handEnd: onHandEnd,
      handClass: handClass,
      boardTexture: boardTexture,
      boardVulnerability: boardVulnerability,
      geometricFrac: geometricFrac,
      estimateVillainRange: estimateVillainRange,
      preflopSpot: preflopSpot,
      preflopRaises: preflopRaiseCount,
      streetRaises: streetRaiseCount,
      villainId: function () { var V = pickVillain(); return V && V.archetype ? V.archetype.id : null; },

      testScenario: function (name) {
        try {
          var v = coachVerdict();
          return { scenario: name, advice: v.advice, html: v.html, error: v.error || null,
                   rendered: !!v.html };
        } catch (err) {
          return { scenario: name, error: String(err && err.message), rendered: false };
        }
      },

      enableDebug: function () { window.__coachDebug = true; return 'coach debug on'; }
    };
  } catch (e) { quiet(e); }

  function adviceFollowed(advice, action) {
    switch (advice) {
      case 'fold': return action === 'fold';
      case 'check': return action === 'check';
      case 'call': return action === 'call';
      case 'bet': return action === 'bet' || action === 'raise';
      case 'raise': return action === 'raise' || action === 'bet';
      default: return true;
    }
  }

  function coachRecap(handNo, won, wonByFold) {
    var good = null, bad = null;
    coachDecisions.forEach(function (d) {
      if (d.strength !== 'strong' || !d.lesson) return;

      if (d.followed && (!good || (d.pot || 0) >= (good.pot || 0))) good = d;
      else if (!d.followed && (!bad || (d.pot || 0) >= (bad.pot || 0))) bad = d;
    });

    if (!good && !bad && !won) {
      var h0 = '<div class="coach-recap-title">Hand #' + UI.escapeHtml(String(handNo)) + ' recap</div>';
      h0 += '<div class="coach-recap-good">Tough loss — sometimes the cards don\'t cooperate. Review the hand history to spot where it slipped away.</div>';
      return { html: h0, lines: ['- tough loss, no specific leak recorded'] };
    }
    var lines = [];

    if (won && wonByFold && !bad) {
      var winMsg;
      if (good) winMsg = 'Well played — ' + good.lesson + ' Everyone folded. 🎉';
      else winMsg = 'Nice aggression! 🎉 Everyone folded — you took it down.';
      lines.push({ kind: 'good', text: winMsg });
    } else if (good && won) {
      lines.push({ kind: 'good', text: 'Well played — ' + good.lesson });
    } else if (good && !won && !bad) {

      lines.push({ kind: 'good', text: 'Tough loss — you stuck to the plan on the key decision. Sometimes the cards don\'t cooperate.' });
    }

    if (bad) {
      var prefix = (won && !good) ? 'One thing to tighten up: ' : 'To improve: ';
      lines.push({ kind: 'bad', text: prefix + 'coach said ' + bad.advice +
        ', you went ' + bad.action + (bad.street ? ' (' + bad.street + ')' : '') + '. ' + bad.lesson });
    }

    if (!lines.length) {
      lines.push({
        kind: 'good',
        text: won
          ? 'You won the hand! 🎉 Nice work taking down the pot.'
          : 'Hand over — review the history to spot the key decision.'
      });
    }
    var h = '<div class="coach-recap-title">Hand #' + UI.escapeHtml(String(handNo)) + ' recap</div>';
    lines.forEach(function (l) {
      h += '<div class="coach-recap-' + l.kind + '">' +
        (l.kind === 'good' ? '✅ ' : '📌 ') + UI.escapeHtml(l.text) + '</div>';
    });
    return { html: h, lines: lines.map(function (l) { return (l.kind === 'good' ? '+ ' : '- ') + l.text; }) };
  }

  function tourneyStage() {
    if (gameMode !== 'tourney') return null;
    var alive = table.players.filter(function (p) { return !p.sittingOut && p.stack > 0; }).length;
    if (alive <= 3) return 'final';
    if (alive <= 5) return 'bubble';
    var avgBB = table.players.reduce(function (s, p) { return s + p.stack; }, 0) / alive / table.bb;
    if (avgBB > 40) return 'early';
    return 'middle';
  }
  function tourneyStageTip() {
    var st = tourneyStage();
    if (!st) return '';
    if (st === 'early') return ' <span class="coach-stage">Early stage: deep stacks — play like cash, see flops with hands that can make big hands.</span>';
    if (st === 'middle') return ' <span class="coach-stage">Middle stage: blinds rising — steal more, defend less. Antes make steals profitable.</span>';
    if (st === 'bubble') return ' <span class="coach-stage">🫧 Bubble: 3 get paid! Tighten up as a medium stack; bully as the big stack.</span>';
    return ' <span class="coach-stage">🏁 Final 3: every elimination is a pay jump. Survival is everything.</span>';
  }

  function multiwayNote() {
    if (table.street !== 'preflop') {
      var n = table.livePlayers().length;
      if (n >= 3) return ' <span class="coach-multi">👥 ' + n + '-way pot — bluffs rarely work multiway; bet only for value.</span>';
      return '';
    }
    var limps = countLimpers();

    if (limps >= 3 && table.currentBet <= table.bb)
      return ' <span class="coach-multi">👥 ' + limps + ' players just called (' + UI.fmt(table.potTotal()) + ' extra money in the pot) — great spot to raise and take it down.</span>';
    return '';
  }

  function tourneyRiskPremium(effBB) {
    if (gameMode !== 'tourney') return 0;
    if (effBB <= 12) return 0.12;
    if (effBB <= 20) return 0.08;
    if (effBB <= 35) return 0.04;
    return 0;
  }
  function riskPremiumNote(rp) {
    return rp > 0 ? ' <span class="coach-icm">Tournament: tighten up — chips are worth more than face value near pay jumps.</span>' : '';
  }

  var PF_POS_MAP = { 'button': 'BTN', 'small blind': 'SB', 'big blind': 'BB',
    'cutoff': 'CO', 'middle position': 'MP', 'early position': 'UTG' };
  function heroIsBigStack() {
    var top = 0;
    table.players.forEach(function (p) {
      if (!p.sittingOut && p.stack > top) top = p.stack;
    });
    return table.players[0].stack >= top * 0.9 && top > 0;
  }

  function heroFlushBlocker() {
    var hero = table.players[0];
    var suits = {};
    table.community.forEach(function (c) { suits[c.s] = (suits[c.s] || 0) + 1; });
    return Object.keys(suits).some(function (s) {
      return suits[s] >= 3 && hero.hole.some(function (c) { return c.s === +s && c.r === 14; });
    });
  }

  function shortShovePushTier(V, reshove) {
    if (!V || !V.archetype || V.stack > 0) return null;
    if (V.archetype.id === 'nathan' || V.archetype.id === 'rohan') return null;
    if (V.stack + (V.bet || 0) >= table.bb * 13) return null;
    return reshove ? (V.archetype.callPushTier || 3) : (V.archetype.pushTier || 4);
  }

  function coachShortStack(c) {
    if (gameMode !== 'tourney' || table.street !== 'preflop') return null;
    var effBB = table.bb > 0 ? c.hero.stack / table.bb : 99;
    if (effBB > 12) return null;
    var fmt = c.fmt;
    var pos = PF_POS_MAP[c.posName] || 'MP';
    var shoveTier = (typeof chartShoveTier === 'function')
      ? chartShoveTier(pos, Math.max(1, Math.round(effBB))) : 2;
    var tier = c.tier;
    var shoveTo = Math.min(c.legal.maxRaiseTo, table.players[0].stack + (table.players[0].bet || 0));
    function shoveVerdict(why, lesson) {
      if (!c.legal.canRaise)
        return mkVerdict('call', 'strong',
          'Short stack (' + Math.round(effBB) + 'bb) — you can\'t raise, so with ' + c.nmHtml + ', <b>call</b> it off.',
          lesson);
      return mkVerdict('raise', 'strong',
        'Short stack (' + Math.round(effBB) + 'bb) — it\'s <b>shove or fold</b>. ' + why +
        ' <b>Shove</b> ' + fmt(shoveTo) + '.',
        lesson);
    }
    var spot = preflopSpot();
    if (spot === 'open' || isStealSpot()) {
      if (tier <= shoveTier)
        return shoveVerdict(c.nmHtml + ' is strong enough to shove ' + pos + ' at ' + Math.round(effBB) + 'bb.',
          'With under ~12bb, just go all-in or fold. Calling leaves you with no chips to play with later anyway.');
      return mkVerdict(spot === 'open' ? 'check' : 'fold', 'strong',
        Math.round(effBB) + 'bb and ' + c.nmHtml + ' isn\'t a shove ' + pos +
        '. <b>' + (spot === 'open' ? 'Check' : 'Fold') + '</b> and wait for a real hand.',
        'Short-stacked discipline: shove real hands, fold the rest — no limping, no min-raising.');
    }

    if (tier === 1)
      return shoveVerdict(c.nmHtml + ' is always a shove here.',
        'Your best hands never fold when short — go all-in. You might win right away if they fold, or win at showdown.');
    if (tier <= Math.min(3, shoveTier)) {
      var V = c.V, hero = c.hero, pot = c.pot;
      var openTierV = (V && V.archetype && V.archetype.openTier) || 3;
      var threeTierV = (V && V.archetype && V.archetype.threeBetTier) || 3;
      var amoghShoveV = V && V.archetype && V.archetype.id === 'amogh' &&
        V.stack <= 0 && table.currentBet >= table.bb * 20;
      var priceTierV = amoghShoveV ? 1 : spot === 'facing-open'
        ? (table.currentBet >= table.bb * 6 ? threeTierV : openTierV)
        : threeTierV;
      var pushTierV = shortShovePushTier(V, spot !== 'facing-open');
      var eqV = pushTierV != null
        ? estimateEquityVsPushRange(hero.hole, pushTierV)
        : (!amoghShoveV && spot === 'facing-4bet+' && V && V.archetype)
        ? estimateEquityVsFourBetRange(hero.hole, V.archetype.aggression, threeTierV, V.archetype.id)
        : (!amoghShoveV && spot === 'facing-3bet' && V && V.archetype)
        ? estimateEquityVsThreeBetRange(hero.hole, V.archetype.aggression, threeTierV, V.archetype.id)
        : (!amoghShoveV && spot === 'facing-open' && V && V.archetype &&
            (table.currentBet < table.bb * 6 || V.archetype.id === 'alice'))
        ? estimateEquityVsOpenRange(hero.hole, openTierV, V.archetype.openTierLate,
            V.archetype.limp, V.archetype.id,
            c.vIdx >= 0 && positionScore(table, c.vIdx) >= 0.75)
        : null;
      if (eqV == null) eqV = estimateEquityVsRange(hero.hole, Math.min(6, Math.max(1, priceTierV || 3)), 5000);
      var heroTotalV = hero.stack + (hero.bet || 0);
      if (spot === 'facing-open' && V && V.archetype && heroTotalV > table.currentBet) {
        var callerP = null, callerIdx = -1;
        table.players.forEach(function (p, pi) {
          if (pi !== 0 && pi !== c.vIdx && !p.folded && !p.sittingOut &&
              p.archetype && (p.bet || 0) === table.currentBet && p.stack > 0) {
            callerP = p; callerIdx = pi;
          }
        });
        if (callerP) {
          function seatPos(pi) {
            var n = table.players.length;
            var dist = (pi - table.button + n) % n;
            if (dist === 0) return 1;
            if (dist === n - 1) return 0.8;
            if (dist === 1) return 0.1;
            if (dist === 2) return 0.2;
            return 0.35 + 0.45 * (dist / n);
          }
          function reshoveDesc(p, pi, rangeDesc) {
            var A = p.archetype;
            return {
              aggression: A.aggression, callTier: A.callTier,
              threeBetTier: A.threeBetTier, stubborn: A.stubborn,
              villainId: A.id, pos: seatPos(pi),
              callPushTier: A.callPushTier,
              shortStack: table.bb > 0 && (p.stack + (p.bet || 0)) / table.bb < 13,
              rangeDesc: rangeDesc
            };
          }
          var evR = estimateReshoveEV(hero.hole,
            reshoveDesc(V, c.vIdx, {
              kind: 'open', openTier: openTierV,
              openTierLate: V.archetype.openTierLate, limp: V.archetype.limp,
              villainId: V.archetype.id,
              late: c.vIdx >= 0 && seatPos(c.vIdx) >= 0.75,
              nJustCalled: 0
            }),
            reshoveDesc(callerP, callerIdx, {
              kind: 'call', aggression: callerP.archetype.aggression,
              callTier: callerP.archetype.callTier,
              threeBetTier: callerP.archetype.threeBetTier,
              villainId: callerP.archetype.id,
              pos: seatPos(callerIdx),
              need: table.currentBet / Math.max(1, pot),
              openBB: table.bb > 0 ? table.currentBet / table.bb : 2.5,
              sd: stackDiscount(callerP, table.currentBet, callerP.archetype)
            }),
            { heroTotal: heroTotalV, heroBet: hero.bet || 0, potNow: pot,
              openBet: table.currentBet, callerBet: callerP.bet || table.currentBet,
              sdOpener: stackDiscount(V, heroTotalV - table.currentBet, V.archetype),
              sdCaller: stackDiscount(callerP, heroTotalV - table.currentBet, callerP.archetype) });
          if (evR) {
            if (evR.ev > 5)
              return shoveVerdict(c.nmHtml + ' reshove wins about <b>' +
                fmt(Math.round(evR.ev)) + '</b> chips on average: both fold about ' +
                pct(evR.pBothFold) + ' of the time, and the chips already in the pot pay you when only one continues.',
                'A reshove over an open and a call is priced by fold equity plus the chips already in the pot, not by equity against the opener alone.');
            return mkVerdict('fold', 'strong',
              '<b>Fold</b> — the reshove loses about <b>' + fmt(Math.round(-evR.ev)) +
              '</b> chips on average against ' + c.vName + ' and the caller: they both fold only about ' +
              pct(evR.pBothFold) + ' of the time. Wait for a better spot.',
              'Fold equity has to be real: against ranges that continue, a short reshove needs showdown equity too.');
          }
        }
      }
      var villainCallV = Math.max(0, Math.min(V ? V.stack : 0, heroTotalV - table.currentBet));
      var shovePotV = pot + (heroTotalV - (hero.bet || 0)) + villainCallV;
      var breakEvenV = (heroTotalV - (hero.bet || 0)) / Math.max(1, shovePotV);
      if (eqV > breakEvenV + 0.03)
        return shoveVerdict(c.nmHtml + ' is strong enough to reshove ' + Math.round(effBB) + 'bb.',
          'When short, go all-in with strong hands instead of just calling — you win extra when they fold.');
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> — ' + c.nmHtml + ' wins only about <b>' + pct(eqV) + '</b> against ' + c.vName + '\'s range, but a ' + fmt(heroTotalV) + ' reshove needs <b>' + pct(breakEvenV) + '</b> to break even. Wait for a better spot.',
        'A reshove into a tight range needs the math, not just a strong hand — the range decides.');
    }
    return mkVerdict('fold', 'strong',
      '<b>Fold</b> — ' + c.nmHtml + ' can\'t call a raise at ' + Math.round(effBB) +
      'bb (no postflop play left), and it\'s not a reshove.',
      'The gap concept, short-stacked: it takes a much stronger hand to continue than to shove first.');
  }

  function coachPreflop(c) {
    var esc = c.esc, fmt = c.fmt;
    var hero = c.hero, legal = c.legal, toCall = c.toCall, pot = c.pot;
    var V = c.V, vIdx = c.vIdx, vName = c.vName, tier = c.tier, posName = c.posName;
    var spot = preflopSpot();
    var inPos = positionScore(table, 0) > 0.6;

    var ss = coachShortStack(c);
    if (ss) return ss;

    if (spot === 'open') {
      var nLimp = countLimpers();
      if (tier <= 2 && nLimp > 0) {
        var premIsoMult = 3 + nLimp;
        var premIsoTo = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, table.bb * premIsoMult));
        return mkVerdict('raise', 'strong',
          c.nmHtml + ' — a premium, and ' + nLimp + (nLimp === 1 ? ' player' : ' players') + ' just called. <b>Raise</b> to ~<b>' + fmt(premIsoTo) + '</b> (' + premIsoMult + '× the blind) to isolate one of them and play for stacks.',
          'Isolate players who just called with premiums: raise big, play heads-up, stack them.');
      }
      if (tier <= 2)
        return mkVerdict('raise', 'strong',
          c.nmHtml + ' — a premium and no one raised. <b>Raise</b> to ' + fmt(Math.round(table.bb * 2.5)) + '–' + fmt(table.bb * 3) + ' (2.5–3× the blind) and build a pot while you\'re ahead.',
          'Raise premiums first-in: checking lets worse hands see free cards.');
      if (nLimp > 0 && tier <= 3) {
        var isoMult = 3 + nLimp;
        var isoTo = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, table.bb * isoMult));
        if (nLimp === 1)
          return mkVerdict('raise', 'marginal',
            '<b>Raise</b> to ~<b>' + fmt(isoTo) + '</b> (' + isoMult + '× the blind) to isolate — ' +
            'one player who just called rarely has much, and your hand is ahead of their range.',
            'Isolate a single player who just called: their range is weak, and a raise takes the pot down or plays heads-up against it.');
        return mkVerdict('raise', 'marginal',
          'You can <b>raise</b> to ~<b>' + fmt(isoTo) + '</b> (' + isoMult + '× the blind) to attack the extra money in the pot — ' + nLimp + ' players just called. ' +
          'Take it down now or isolate one player. Or check and take the free flop; both are fine.',
          'Raising over players who just called is a profitable option: the extra money in the pot makes it winning long-term, but don\'t feel forced — checking and taking the free flop is fine too.');
      }
      return mkVerdict('check', 'marginal',
        '<b>Check</b> and take the free flop' +
        (tier <= 4 ? ' — ' + c.nmHtml + ' is playable but not worth inflating the pot' : '') + '.',
        '');
    }

    var steal = isStealSpot();
    if (steal) {
      if (!legal.canRaise)
        return tier <= 2
          ? mkVerdict('call', 'strong',
            'You only have ' + fmt(hero.stack) + ' left — with ' + c.nmHtml + ', <b>call</b> it off.',
            'With almost no chips left, premiums still go in — everything else folds.')
          : mkVerdict('fold', 'strong',
            '<b>Fold</b> — you can\'t raise to steal with only ' + fmt(hero.stack) + ' left.',
            'No raise means no steal — save the chips for a real hand.');
      var folders = steal.targets.filter(function (p) { return villainFoldy(p.archetype) > 0.5; });
      var stealTo = Math.round(table.bb * 2.5);
      if (tier <= 2)
        return mkVerdict('raise', 'strong',
          c.nmHtml + ' on the ' + steal.pos + ' — <b>raise</b> to ~<b>' + fmt(stealTo) + '</b> (2.5× the blind) for value. Best hand, best seat.',
          'Late position plus a premium: raise every time.');
      if (tier <= 4)
        return mkVerdict('raise', 'strong',
          'Folded to you on the ' + steal.pos + '. <b>Raise</b> to ~<b>' + fmt(stealTo) + '</b> (2.5× the blind) — a clean steal spot' +
          (folders.length ? '; ' + esc(folders[0].name) + ' folds too much' : '') + '.',
          'Steal blinds when it folds to you late: uncontested pots are pure profit.');

      if (tier === 5 && gameMode === 'tourney' && heroIsBigStack())
        return mkVerdict('raise', 'marginal',
          'You\'re the big stack — <b>raise</b> to ~<b>' + fmt(stealTo) + '</b> (2.5× the blind) with ' + c.nmHtml +
          '. Medium stacks have to fold a lot to stay alive, so your bluffs work more often.',
          'When you have the most chips in a tournament, be aggressive: others are scared to bust.');
      if (tier === 5 && folders.length === steal.targets.length)
        return mkVerdict('raise', 'marginal',
          'Both blinds fold too much — <b>raise</b> to ~<b>' + fmt(stealTo) + '</b> (2.5× the blind) as a steal, but give it up if they fight back.',
          'Steals work because folds are instant profit — don\'t marry the hand.');
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> — ' + c.nmHtml + ' isn\'t worth playing, even on the ' + steal.pos + '. Discipline is the edge.',
        'Folding trash on the button feels wrong, but bad hands lose money from every seat.');
    }

    if (spot === 'facing-3bet') {
      var effBB3 = effStackBB(vIdx);
      var need3 = toCall / (pot + toCall);
      var math3 = ' Pay <b>' + fmt(toCall) + '</b> to win <b>' + fmt(pot) + '</b> — need <b>' + pct(need3) + '</b> to break even.';
      var amoghShove3 = V && V.archetype && V.archetype.id === 'amogh' &&
        V.stack <= 0 && table.currentBet >= table.bb * 20;
      var threeTier = amoghShove3 ? 1 : ((V && V.archetype && V.archetype.threeBetTier) || 3);
      var pushTier3 = shortShovePushTier(V, true);
      var eq3 = pushTier3 != null
        ? estimateEquityVsPushRange(hero.hole, pushTier3)
        : (!amoghShove3 && V && V.archetype)
        ? estimateEquityVsThreeBetRange(hero.hole, V.archetype.aggression, threeTier, V.archetype.id)
        : null;
      if (pushTier3 == null && !amoghShove3 && V && V.archetype) {
        var others3 = preflopOthersInfo(vIdx);
        if (others3 && others3.length) {
          var eq3Multi = estimateEquityVsPreflopRanges(hero.hole, [{
            kind: 'threeBet', aggression: V.archetype.aggression,
            threeBetTier: threeTier, villainId: V.archetype.id
          }].concat(others3), 428000 + others3.length * 977 +
            (V.archetype.id ? V.archetype.id.length : 0));
          if (eq3Multi != null) eq3 = eq3Multi;
        }
      }
      if (eq3 == null) eq3 = estimateEquityVsRange(hero.hole, Math.min(6, Math.max(1, threeTier || 3)), 500);
      var suited3 = isSuited(hero.hole);
      var stubborn3 = V && V.archetype ? (V.archetype.stubborn || 0.5) : 0.5;
      var tight3 = V ? villainTighty(V.archetype) : 0.4;
      var credit3 = impliedCredit({ draw: suited3 && tier <= 4, smallPair: false, effStackBB: effBB3, villainStubborn: stubborn3, inPosition: inPos }) * 0.5;
      var debit3 = (tier === 3 && !suited3 && tight3 > 0.6) ? 0.05 : 0;
      var adjEq3 = eq3 + credit3 - debit3;
      if (tier === 1) {
        if (legal.canRaise) {
          var fourTo = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(table.currentBet * 2.3)));
          return mkVerdict('raise', 'strong',
            'They <b>re-raised</b> in front of you. With ' + c.nmHtml + ', <b>raise again</b> to ~<b>' + fmt(fourTo) + '</b> — build the pot while you\'re likely ahead.',
            'Facing a re-raise with a premium: raise again for value to ~' + fmt(fourTo) + ' (about 2.3× their raise).');
        }
        if (adjEq3 > need3)
          return mkVerdict('call', 'strong',
            'They went all-in. With ' + c.nmHtml + ', <b>call</b> — you win about <b>' + pct(adjEq3) + '</b> against ' + vName + '\'s re-raise range.' + math3,
            'Call an all-in re-raise with a premium when the price is right — the range is strong, so the math decides.');
        return mkVerdict('fold', 'strong',
          'They went all-in. With ' + c.nmHtml + ', <b>fold</b> — you win only about <b>' + pct(adjEq3) + '</b> against ' + vName + '\'s re-raise range.' + math3,
          'Folding a premium to an all-in re-raise is right when the range crushes you — QQ is a favorite against opens, an underdog against re-raise shoves.');
      }
      if (!legal.canRaise && tier >= 2 && tier <= 4 && !isSmallPair(hero.hole)) {
        if (eq3 > need3)
          return mkVerdict('call', 'strong',
            'They went all-in. With ' + c.nmHtml + ', <b>call</b> — you win about <b>' + pct(eq3) + '</b> against ' + vName + '\'s re-raise range.' + math3,
            'Call an all-in re-raise when the price is right — with no chips behind to play for, only the equity against their range matters.');
        return mkVerdict('fold', 'strong',
          'They went all-in. With ' + c.nmHtml + ', <b>fold</b> — you win only about <b>' + pct(eq3) + '</b> against ' + vName + '\'s re-raise range.' + math3,
          'Folding to an all-in re-raise is right when the range crushes you — the math decides.');
      }
      if (tier === 2) {
        var setMine2 = hero.hole[0].r === hero.hole[1].r && toCall * 15 <= effStackChips(vIdx);
        var oopEdge2 = !inPos && adjEq3 > need3 + 0.10;
        var eqCall2 = (inPos && adjEq3 > need3) || oopEdge2;
        var call2 = (setMine2 && effBB3 >= 40) || eqCall2;
        var callMsg2;
        if (!call2)
          callMsg2 = '<b>Fold</b> — ' + c.nmHtml + ' doesn\'t play well against a re-raise' + (inPos ? '' : ' out of position') + '.' + math3;
        else if (eqCall2 && !inPos)
          callMsg2 = '<b>Call</b> — ' + c.nmHtml + ' is a big favorite against ' + vName + '\'s wide re-raise range (about <b>' + pct(adjEq3) + '</b> vs <b>' + pct(need3) + '</b> needed), so the price is right even out of position. Fold to more heat.' + math3;
        else if (eqCall2)
          callMsg2 = '<b>Call</b> in position — ' + c.nmHtml + ' flops well and you\'re a favorite. Fold to more heat.' + math3;
        else
          callMsg2 = '<b>Call</b> — you\'re hunting three of a kind, and stacks are deep enough that one hit pays for all the misses.' + math3;
        var callLesson2 = (call2 && eqCall2 && !inPos)
          ? 'Out of position, only call a re-raise when you\'re a big favorite — a small edge isn\'t enough when you\'ll be guessing on every street.'
          : (call2 && !eqCall2)
          ? 'You can call re-raises with pairs only when ~15× the call sits behind — here that is ~' + fmt(toCall * 15) + ' behind a ' + fmt(toCall) + ' call.'
          : 'Medium pairs and broadways shrink fast against re-raises — call only as a favorite, or deep enough to hunt three of a kind.';
        return mkVerdict(call2 ? 'call' : 'fold', call2 ? 'marginal' : 'strong', callMsg2, callLesson2);
      }
      if (isSmallPair(hero.hole)) {
        if (toCall * 15 <= effStackChips(vIdx))
          return mkVerdict('call', 'marginal',
            '<b>Call</b> — you\'re hunting three of a kind, and stacks are deep enough that one hit pays for all the misses.' + math3,
            'You can call re-raises with small pairs only when ~15× the call sits behind — here that is ~' + fmt(toCall * 15) + ' behind a ' + fmt(toCall) + ' call.');
        if (adjEq3 > need3)
          return mkVerdict('call', 'marginal',
            '<b>Call</b> — ' + c.nmHtml + ' wins about <b>' + pct(adjEq3) + '</b> against ' + vName + '\'s wide re-raise range, so the price is right even without three of a kind.' + math3,
            'Small pairs win unimproved against wide ranges — don\'t fold a favorite just because you won\'t always hit three of a kind.');
        return mkVerdict('fold', 'strong',
          '<b>Fold</b> — too shallow to chase three of a kind against a re-raise. You won\'t win enough later when you hit to make this call worth it.',
          'Folding small pairs to re-raises when shallow is disciplined, not weak.');
      }
      if (tier <= 4 && ((inPos && adjEq3 > need3) || (!inPos && adjEq3 > need3 + 0.10)))
        return mkVerdict('call', 'marginal',
          inPos
            ? '<b>Call</b> in position — your hand flops well and the price is right. Re-evaluate on the flop.' + math3
            : '<b>Call</b> — your hand is a big favorite against ' + vName + '\'s wide re-raise range (about <b>' + pct(adjEq3) + '</b> vs <b>' + pct(need3) + '</b> needed), so the price is right even out of position. Re-evaluate on the flop.' + math3,
          'Calling re-raises with playable hands is fine when the math says you\'re ahead — out of position, only when the edge is big.');
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> — ' + c.nmHtml + ' plays terribly against a re-raise. Tight players fold these.' + (tier <= 4 && inPos ? math3 : ''),
        'Fold hands like AJo and KQo to re-raises: when called, you\'re usually dominated.');
    }

    if (spot === 'facing-4bet+') {
      var fourTier = (V && V.archetype && V.archetype.threeBetTier) || 3;
      var amoghShove4 = !!(V && V.archetype && V.archetype.id === 'amogh' &&
        V.stack <= 0 && table.currentBet >= table.bb * 20);
      var eq4 = amoghShove4
        ? estimateEquityVsRange(hero.hole, 1, 5000)
        : (V && V.archetype
          ? estimateEquityVsFourBetRange(hero.hole, V.archetype.aggression, fourTier, V.archetype.id)
          : null);
      if (!amoghShove4 && V && V.archetype) {
        var others4 = preflopOthersInfo(vIdx);
        if (others4 && others4.length) {
          var eq4Multi = estimateEquityVsPreflopRanges(hero.hole, [{
            kind: 'fourBet', aggression: V.archetype.aggression,
            threeBetTier: fourTier, villainId: V.archetype.id
          }].concat(others4), 430000 + others4.length * 977 +
            (V.archetype.id ? V.archetype.id.length : 0));
          if (eq4Multi != null) eq4 = eq4Multi;
        }
      }
      if (eq4 == null) eq4 = estimateEquityVsRange(hero.hole, Math.min(6, Math.max(1, fourTier || 3)), 500);
      var need4 = toCall / (pot + toCall);
      var math4 = ' Pay <b>' + fmt(toCall) + '</b> to win <b>' + fmt(pot) + '</b> — need <b>' + pct(need4) + '</b> to break even.';
      if (tier === 1) {
        var shoveTo = Math.min(legal.maxRaiseTo, hero.stack + (hero.bet || 0));
        if (legal.canRaise) {
          var heroTotal = hero.stack + (hero.bet || 0);
          var villainCall = Math.max(0, Math.min(V ? V.stack : 0, heroTotal - table.currentBet));
          var shovePot = pot + (heroTotal - (hero.bet || 0)) + villainCall;
          if (eq4 > heroTotal / Math.max(1, shovePot))
            return mkVerdict('raise', 'strong',
              'They re-raised again. With ' + c.nmHtml + ', <b>shove</b> ' + fmt(shoveTo) + ' — you win about <b>' + pct(eq4) + '</b> against ' + vName + '\'s re-raise range, so get it in while you\'re ahead.',
              'Against a second re-raise, only shove a premium when the math says you\'re ahead — a shove into a range that crushes you just pays them off.');
        }
        if (eq4 > need4)
          return mkVerdict('call', 'strong',
            (legal.canRaise ? 'They re-raised again. ' : 'They shoved. ') + 'With ' + c.nmHtml + ', <b>call</b> — you win about <b>' + pct(eq4) + '</b> against ' + vName + '\'s re-raise range.' + math4,
            'Against a second re-raise only the very best hands continue — and yours clears the price.');
        return mkVerdict('fold', 'strong',
          (legal.canRaise ? 'They re-raised again. ' : 'They shoved. ') + 'With ' + c.nmHtml + ', <b>fold</b> — you win only about <b>' + pct(eq4) + '</b> against ' + vName + '\'s re-raise range.' + math4,
          'A second re-raise shove is almost always the nuts — even a premium folds when the math says so.');
      }
      if (tier <= 4) {
        if (!legal.canRaise) {
          if (eq4 > need4)
            return mkVerdict('call', 'strong',
              'They shoved. With ' + c.nmHtml + ', <b>call</b> — you win about <b>' + pct(eq4) + '</b> against ' + vName + '\'s re-raise range.' + math4,
              'A second re-raise shove is usually strong, but yours clears the price — call.');
          return mkVerdict('fold', 'strong',
            'They shoved. With ' + c.nmHtml + ', <b>fold</b> — you win only about <b>' + pct(eq4) + '</b> against ' + vName + '\'s re-raise range.' + math4,
            'A second re-raise shove is almost always the nuts — fold unless the math says you\'re ahead.');
        }
        var effBB4 = effStackBB(vIdx);
        var setMine4 = hero.hole[0].r === hero.hole[1].r && toCall * 15 <= effStackChips(vIdx);
        var eqCall4 = (inPos && eq4 > need4) || (!inPos && eq4 > need4 + 0.10);
        if ((setMine4 && effBB4 >= 30) || eqCall4) {
          if (setMine4 && !eqCall4)
            return mkVerdict('call', 'marginal',
              '<b>Call</b> — you\'re hunting three of a kind, and stacks are deep enough that one hit pays for all the misses.' + math4,
              'You can call re-raises with pairs only when ~15× the call sits behind — here that is ~' + fmt(toCall * 15) + ' behind a ' + fmt(toCall) + ' call.');
          return mkVerdict('call', 'marginal',
            (inPos ? '<b>Call</b> in position — ' : '<b>Call</b> — ') + c.nmHtml + ' is a big favorite against ' + vName + '\'s wide re-raise range (about <b>' + pct(eq4) + '</b> vs <b>' + pct(need4) + '</b> needed), so the price is right' + (inPos ? '' : ' even out of position') + '. Fold to more heat.' + math4,
            'Out of position, only call a re-raise when you\'re a big favorite — a small edge isn\'t enough when you\'ll be guessing on every street.');
        }
        return mkVerdict('fold', 'strong',
          '<b>Fold</b> — ' + c.nmHtml + ' wins only about <b>' + pct(eq4) + '</b> against ' + vName + '\'s re-raise range, and calling ' + fmt(toCall) + ' needs <b>' + pct(need4) + '</b>.' + math4,
          'A second re-raise is usually strong — call only when the math says you\'re ahead.');
      }
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> — a second re-raise at these stakes is almost always the nuts.',
        'Respect second re-raises: players don\'t bluff them often enough to call light.');
    }

    var nRaises = preflopRaiseCount();
    if (nRaises === 0 && countLimpers() > 0) {
      if (!legal.canRaise)
        return tier <= 2
          ? mkVerdict('call', 'strong',
            'Players who just called are weak, and you only have ' + fmt(hero.stack) + ' left — with ' + c.nmHtml + ', <b>call</b> it off.',
            'Premiums go in even when you can\'t raise — players who just called rarely have much.')
          : mkVerdict('fold', 'strong',
            '<b>Fold</b> — you can\'t raise over the players who just called with only ' + fmt(hero.stack) + ' left.',
            'No raise means no isolation — wait for a real hand.');
      var isoMult2 = 3 + countLimpers();
      var isoTo2 = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, table.bb * isoMult2));
      if (tier <= 2)
        return mkVerdict('raise', 'strong',
          c.nmHtml + ' — players who just called are weak. <b>Raise</b> to ~<b>' + fmt(isoTo2) + '</b> (' + isoMult2 + '× the blind) to isolate one of them and play for stacks.',
          'Isolate players who just called with premiums: raise big, play heads-up, stack them.');
      if (tier <= 3 && (inPos || countLimpers() === 1))
        return mkVerdict('raise', 'marginal',
          '<b>Raise</b> to ~<b>' + fmt(isoTo2) + '</b> (' + isoMult2 + '× the blind) to isolate — ' +
          (inPos ? 'players who just called rarely have much, and you have position.'
            : 'one player who just called rarely has much, and your hand is ahead of their range.'),
          inPos ? 'Attack players who just called from late position; they fold or play big pots out of position.'
            : 'Isolate a single player who just called: their range is weak, and a raise takes the pot down or plays heads-up against it.');

      if (countLimpers() >= 3 && (posName === 'button' || posName === 'cutoff') && tier <= 5)
        return mkVerdict('raise', 'marginal',
          'You can <b>raise</b> to ~<b>' + fmt(isoTo2) + '</b> (' + isoMult2 + '× the blind) to punish the players who just called — ' + countLimpers() + ' of them means ' +
          UI.fmt(table.potTotal()) + ' sitting in the pot. Or call behind; both are fine. Mix in the raise sometimes.',
          'Raising over players who just called is a profitable option: the extra money in the pot plus position makes it winning long-term, but don\'t feel forced — calling behind is fine too.');

      if (countLimpers() >= 2 && (posName === 'button' || posName === 'cutoff' || posName === 'middle position') && tier <= 5)
        return mkVerdict('raise', 'marginal',
          'You can <b>raise</b> to ~<b>' + fmt(isoTo2) + '</b> (' + isoMult2 + '× the blind) to attack the extra money in the pot — ' + countLimpers() + ' players just called, so ' +
          UI.fmt(table.potTotal()) + ' is sitting there. Take it down now or isolate one player. Or fold; both are fine.',
          'Raising over players who just called is a profitable option: the extra money in the pot plus position makes it winning long-term, but don\'t feel forced — folding is fine too.');
      if (tier === 4 && inPos && effStackBB(vIdx) >= 20)
        return mkVerdict('call', 'marginal',
          '<b>Call</b> behind — speculative hand, deep stacks, and a great payoff later if you hit a big hand.',
          'Calling behind with speculative hands in position is fine when stacks are deep.');
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> — don\'t just call behind with ' + c.nmHtml + '. Wait for a real hand.',
        'Calling behind with weak hands is a slow leak — fold and stay disciplined.');
    }

    var open = table.currentBet;
    var need = toCall / (pot + toCall);
    var multiway = isMultiway();
    var suited = isSuited(hero.hole);

    if (tier >= 6) {
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> — ' + c.nmHtml + ' is trash. Don\'t pay to see a flop with it.',
        'The worst hands lose money even when the math looks close — they\'re hard to play and often dominated.');
    }

    var villainAllIn = !!(V && V.stack <= 0);
    var bigOpen = villainAllIn || open >= table.bb * 6;
    var amoghShove = villainAllIn && V && V.archetype && V.archetype.id === 'amogh' &&
      open >= table.bb * 20;
    var priceTier = amoghShove ? 1 : bigOpen
      ? ((V && V.archetype && V.archetype.threeBetTier) || 3)
      : ((V && V.archetype && V.archetype.openTier) || 3);
    var callersPre = countCallersAfterOpen();
    var nCalledPre = countLimpers();
    var blindRaise = nCalledPre > 0 && vIdx >= 0 && vIdx === table.bbIdx;
    var aliceOpen = !!(V && V.archetype && V.archetype.id === 'alice' && !blindRaise);
    var pushTierOpen = shortShovePushTier(V, false);
    if (pushTierOpen != null) priceTier = pushTierOpen;
    else if ((nCalledPre > 0 || aliceOpen) && !blindRaise && !amoghShove && V && V.archetype)
      priceTier = V.archetype.openTier || 3;
    var callTiers = [priceTier];
    for (var ci = 0; ci < callersPre; ci++) callTiers.push(4);
    var openLate = vIdx >= 0 && positionScore(table, vIdx) >= 0.75;
    var callersInfo = callersPre > 0 && !villainAllIn && !blindRaise && !amoghShove &&
      pushTierOpen == null && open < table.bb * 7 && V && V.archetype
      ? preflopCallersInfo() : null;
    var eq = callersInfo
      ? estimateEquityVsOpenAndCallers(hero.hole, {
          openTier: V.archetype.openTier || 3,
          openTierLate: V.archetype.openTierLate,
          limp: V.archetype.limp,
          villainId: V.archetype.id,
          late: openLate,
          nJustCalled: nCalledPre
        }, callersInfo)
      : null;
    if (eq == null) eq = callersPre > 0
      ? estimateEquityVsRanges(hero.hole, [], callTiers, 5000)
      : pushTierOpen != null
      ? estimateEquityVsPushRange(hero.hole, pushTierOpen)
      : blindRaise && V && V.archetype
      ? rangeAwareEquityPreflop(hero.hole, V.archetype.threeBetTier || 3)
      : (V && V.archetype && (!bigOpen || aliceOpen || (nCalledPre > 0 && !villainAllIn)))
      ? estimateEquityVsOpenRange(hero.hole, V.archetype.openTier || 3,
          V.archetype.openTierLate, V.archetype.limp, V.archetype.id, openLate, nCalledPre)
      : null;
    if (eq == null) eq = rangeAwareEquityPreflop(hero.hole, priceTier);
    var effBB = effStackBB(vIdx);
    var stubborn = V && V.archetype ? (V.archetype.stubborn || 0.5) : 0.5;
    var credit = impliedCredit({
      draw: suited && tier <= 4, smallPair: false, effStackBB: effBB,
      villainStubborn: stubborn, inPosition: inPos
    });
    var tight = V ? villainTighty(V.archetype) : 0.4;
    var debit = (tier === 3 && !suited && tight > 0.6) ? 0.05 : 0;
    var adjEq = eq + credit - debit;
    var rp = tourneyRiskPremium(effBB);
    var threshold = need + (multiway ? 0.04 : 0) + rp -
      ((V && villainBluffy(V.archetype) > 0.65) ? 0.05 : 0);

    if (tier <= 2 && legal.canRaise && !villainAllIn &&
        ((!bigOpen && !blindRaise) || adjEq > 0.5)) {
      var mult = inPos ? 3 : 4;
      var callers = countCallersAfterOpen();
      var three = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(open * (mult + callers))));
      return mkVerdict('raise', 'strong',
        '<b>Re-raise</b> ' + c.nmHtml + ' to ~<b>' + fmt(three) + '</b> (' + mult + '× their open' +
        (callers ? ' + 1× per caller' : '') +
        (inPos ? ') — you have position' : ') — out of position, size up to charge them') +
        '. You\'re usually ahead, so build the pot now.',
        'Re-raise premiums for value: 3× in position, 4× out of position, plus 1× per caller in front — here that is to ~' + fmt(three) + '.');
    }

    var handDesc = c.nmHtml + (suited ? ' suited' : '');
    var mathLine = 'Pay <b>' + fmt(toCall) + '</b> to win <b>' + fmt(pot) + '</b> — you need to win <b>' +
      pct(need) + '</b> of the time' + (rp > 0 ? ' (a bit more in tournaments)' : '') + '. ' +
      handDesc + ' wins about <b>' + pct(adjEq) + '</b> here. ';

    if (isSmallPair(hero.hole)) {
      if (toCall * 15 <= effStackChips(vIdx) && effStackBB(vIdx) >= 12)
        return mkVerdict('call', 'marginal',
          'Call <b>' + fmt(toCall) + '</b> — hunting three of a kind: ' + Math.round(effStackBB(vIdx)) + 'bb deep is plenty to get paid when you hit.',
          'Chasing three of a kind needs about 15× the call behind — here ~' + fmt(toCall * 15) + ' behind a ' + fmt(toCall) + ' call — because you miss most flops.');
      if (adjEq > threshold)
        return mkVerdict('call', 'marginal',
          mathLine + 'The math says <b>call</b> — the pair is ahead of ' + vName + '\'s wide range, so you don\'t need three of a kind.',
          'Small pairs win unimproved against wide ranges — don\'t fold a favorite just because you won\'t always hit three of a kind.');
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> the small pair — only ' + Math.round(effStackBB(vIdx)) + 'bb deep, not enough behind to get paid on the rare three of a kind.',
        'Don\'t chase three of a kind short-stacked: the math only works with deep money behind.');
    }

    var hasAce = hero.hole.some(function (x) { return x.r === 14; });
    var openTierV = (V && V.archetype && V.archetype.openTier) || 3;
    var vTotal = V ? (V.stack + (V.bet || 0)) : 0;
    var bluffTo = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(open * (inPos ? 3 : 4))));
    var pressured = vTotal > 0 && (bluffTo - open) / vTotal >= 0.12;
    if (tier >= 4 && hasAce && suited && legal.canRaise && V &&
        openTierV >= 4 && pressured && !multiway && !bigOpen) {
      return mkVerdict('raise', 'marginal',
        'Mix in a <b>bluff re-raise</b> to ~<b>' + fmt(bluffTo) + '</b> (' + (inPos ? 3 : 4) + '× their open) sometimes: your ace makes aces and ace-king less likely for them, and ' + vName + ' plays lots of hands with a short stack, so this raise pressures the weak ones to fold.',
        'Only bluff re-raise against wide ranges with short stacks — a deep player with a strong range never folds to it.');
    }

    if (adjEq > threshold + 0.03)
      return mkVerdict('call', 'strong', mathLine + 'The math says <b>call</b>.',
        'Call when you win often enough to cover the price — the most important poker math skill.');
    if (adjEq > threshold - 0.05)
      return mkVerdict(inPos ? 'call' : 'fold', 'marginal',
        mathLine + (inPos ? 'Close — acting last, lean <b>call</b>.' : 'Close — acting first, lean <b>fold</b>.'),
        'Close calls are better when you act last: you get more information first.');
    var rioNote = debit > 0 ? ' Against a tight player your hand is often second-best — that\'s trouble.' : '';
    return mkVerdict('fold', 'strong', mathLine + 'Math says <b>fold</b>.' + rioNote,
      'Folding when the price is wrong saves more money than risky calls ever win.');
  }

  function villainCalledBig(vIdx) {
    if (!handRec || !handRec.timeline) return false;
    var lastBet = {}, large = {}, called = false;
    handRec.timeline.forEach(function (t) {
      if (t.t !== 'action') return;
      if (t.street === 'preflop' || t.street === table.street) return;
      if (t.action === 'bet' || t.action === 'raise') {
        var key = t.player + '|' + t.street;
        var prev = lastBet[key] || 0;
        var added = (t.bet || 0) - prev;
        var potBefore = (t.pot || 0) - added;
        if (added > 0 && potBefore > 0 && added / potBefore >= 0.6) large[t.street] = true;
        lastBet[key] = t.bet || 0;
      } else if (t.action === 'call' && t.player === vIdx && large[t.street]) called = true;
    });
    return called;
  }

  function villainShowedStrength(vIdx) {
    if (!handRec || !handRec.timeline) return false;
    var V = table.players[vIdx];
    var tight = V ? villainTighty(V.archetype) : 0.4;
    var shown = false;
    handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.player !== vIdx) return;
      if (t.action !== 'bet' && t.action !== 'raise') return;
      if (t.street === table.street) return;
      if (t.street === 'preflop') {
        if (tight > 0.6) shown = true;
        return;
      }
      var size = t.bet || t.amount || 0, pot = t.pot || 1;
      if (size / Math.max(1, pot - size) >= 0.7) shown = true;
    });
    return shown;
  }

  function villainFirstRiverAggro(vIdx) {
    if (!handRec || !handRec.timeline) return false;
    var early = false, river = false;
    handRec.timeline.forEach(function (t) {
      if (t.t !== 'action' || t.player !== vIdx) return;
      if (t.action === 'bet' || t.action === 'raise') {
        if (t.street === 'river') river = true; else early = true;
      }
    });
    return river && !early;
  }

  function riverMonsterVeto(c) {
    if (table.street !== 'river' || !c.V || c.toCall <= 0) return null;
    if (villainBluffy(c.V.archetype) > 0.1) return null;
    if (!villainCalledBig(c.vIdx) || !villainFirstRiverAggro(c.vIdx)) return null;
    var nOpp = liveOpponents().length;
    var eq = nOpp === 2
      ? estimateEquityVsMadePoolMixedExact(c.hero.hole, table.community, 3)
      : nOpp > 2
      ? estimateEquityVsMadePoolMixed(c.hero.hole, table.community, 3, nOpp)
      : estimateEquityVsMadePool(c.hero.hole, table.community, 3);
    if (eq == null) return null;
    return { eq: eq, need: c.toCall / (c.pot + c.toCall), multi: nOpp > 1 };
  }

  function boardVulnerability(community) {
    var ranks = {}, suits = [0, 0, 0, 0];
    community.forEach(function (cc) { ranks[cc.r] = (ranks[cc.r] || 0) + 1; suits[cc.s]++; });
    var paired = Object.keys(ranks).some(function (r) { return ranks[r] >= 2; });
    var flush = suits.some(function (n) { return n >= 3; });
    var rs = Object.keys(ranks).map(Number).sort(function (a, b) { return a - b; });
    var straight = false;
    for (var i = 0; i + 3 < rs.length; i++) if (rs[i + 3] - rs[i] <= 4) straight = true;
    return { paired: paired, flush: flush, straight: straight,
      vulnerable: paired || flush || straight };
  }

  function geometricFrac(sprV, streetsLeft) {
    if (!(sprV >= 2 && sprV <= 4) || !(streetsLeft >= 1)) return null;
    var target = streetsLeft === 1 ? 1 : 2;
    return (sprV - target) / (1 + 2 * target);
  }

  function coachPostflop(c) {
    var esc = c.esc, fmt = c.fmt;
    var hero = c.hero, legal = c.legal, toCall = c.toCall, pot = c.pot;
    var V = c.V, vIdx = c.vIdx, vName = c.vName, posName = c.posName;
    var vGate = (V && V.archetype && V.archetype.neverRaise) ? (V.archetype.bluffThrough || 0) : undefined;
    var hc = handClass(hero.hole, table.community);
    var pos = positionScore(table, 0);
    var inPos = pos > 0.6;
    var multiway = isMultiway();
    var effChips = effStackChips(vIdx);
    var sprV = spr(effChips, pot);
    var streetsLeft = table.street === 'river' ? 0 : (table.street === 'turn' ? 1 : 2);
    var commit = sprVerdict(sprV, hc, { multiway: multiway, streetsLeft: streetsLeft });
    var foldy = V ? villainFoldy(V.archetype) : 0.5;
    var canBet = legal.canBet || legal.canRaise;
    var range = V ? estimateVillainRange(vIdx)
      : { label: 'unknown', strength: 0.5, actions: 0 };

    var noAggro = isMultiway() && !(V && (V.bet || 0) > 0);
    var rangeNote = (V && range.label !== 'unknown' && !noAggro)
      ? ' ' + concreteRangeRead(V, range) : '';
    var anyDraw = (hc === 'draw-strong' || hc === 'draw' || hc === 'draw-weak');

    if (toCall === 0) {

      if (hc === 'board')
        return mkVerdict('check', 'strong',
          '<b>Check</b> — your cards don\'t improve the board at all, so everyone already has at least a split. ' +
          'Betting can\'t get called by a worse hand (none exists), and a bluff can\'t fold out a chop.' + rangeNote,
          'When you play the board, just check: there\'s no value to extract and no fold to win.');

      var vManiac = V && villainBluffy(V.archetype) > 0.5 &&
        (V.archetype.aggression || 0) > 0.5;

      if ((hc === 'nut' || hc === 'madehand' || hc === 'overpair' || hc === 'toppair' || hc === 'trips' || hc === 'twopair') && canBet) {
        if (vManiac)
          return mkVerdict('check', 'marginal',
            '<b>Check</b> your monster — ' + vName + ' bluffs constantly. Let them bet into you, then raise.' + rangeNote,
            'Against maniacs, trap strong hands: they build the pot for you.');
        var tex = boardTexture(table.community);

        var frac = tex === 'wet' ? 0.67 : 0.25;
        if (foldy < 0.25) frac = multiway ? 0.75 : 1.0;
        var geo = geometricFrac(sprV, streetsLeft);
        var geoApplied = false;
        if (geo != null && geo > frac) { frac = Math.min(0.75, geo); geoApplied = true; }
        var multiFloor = false;
        if (multiway && frac < 0.5) { frac = 0.5; multiFloor = true; }
        var vuln = boardVulnerability(table.community);
        var vulnFloor = false;
        var vulnWhy = '';
        if ((hc === 'trips' || hc === 'twopair') && vuln.paired) {
          vulnFloor = true;
          vulnWhy = ' — paired board: a full house beats it, so get value now while worse hands still call';
        } else if ((hc === 'overpair' || hc === 'toppair') && vuln.flush) {
          vulnFloor = true;
          vulnWhy = ' — three cards to a flush out there: a flush beats you, so charge the draws';
        } else if ((hc === 'overpair' || hc === 'toppair') && vuln.straight) {
          vulnFloor = true;
          vulnWhy = ' — four cards to a straight out there: a straight beats you, so charge the draws';
        }
        if (vulnFloor && frac < 0.67) frac = 0.67;
        var riverFloor = false;
        if (table.street === 'river' && frac < 0.5) { frac = 0.5; riverFloor = true; }
        var betSize = Math.max(1, Math.round(pot * frac));

        var heroStack = hero.stack;
        if (betSize > heroStack) betSize = heroStack;
        var sprLine;
        var multiwayShoveBan = multiway && table.street !== 'river' && hc !== 'nut' && sprV > 1.5;
        if (commit === 'commit' && !multiwayShoveBan &&
            (betSize >= heroStack || (betSize < heroStack * 0.7 && table.street !== 'river'))) {
          betSize = heroStack;
          sprLine = ' The pot is already as big as your stack — a normal bet would leave almost nothing behind, so get it all in now.';
          return mkVerdict('bet', 'strong',
            '<b>All-in</b> (' + fmt(betSize) + ').' + sprLine + rangeNote,
            'When the pot is already about as big as your stack, a normal bet leaves almost nothing for later streets, so shoving now loses nothing.');
        }
        sprLine = (commit === 'commit' && !multiwayShoveBan && betSize >= heroStack * 0.7)
          ? ' The pot is already nearly as big as your stack, so this bet puts almost everything in anyway.'
          : '';
        var fracLabel = frac >= 0.95 ? 'pot' : (frac >= 0.7 ? '¾' : (frac >= 0.6 ? '⅔' : (frac >= 0.45 ? '½' : (frac >= 0.3 ? '⅓' : '¼'))));
        var whyBet = multiFloor
          ? ' — multiway: more callers means more value, and a bigger bet charges the draws'
          : geoApplied
          ? ' — sized so a normal bet on the next street can still get the rest in' +
            (tex === 'wet' ? ', and draws pay to chase' : '')
          : vulnFloor && vulnWhy
          ? vulnWhy
          : riverFloor
          ? ' — last street: no draws left to charge, so size for the worse hands that call'
          : tex === 'wet' ? ' — lots of draws out there, make them pay to chase'
          : (frac >= 0.95 ? ' — they never fold, so charge them the full pot for value'
          : (frac === 0.75 ? ' — they never fold, so size up for value'
          : ' — dry board, few draws: bet small to keep worse hands calling'));
        var vulnNote = '';
        if (whyBet === vulnWhy && vulnWhy) vulnNote = '. If raised big, slow down';
        else if ((hc === 'trips' || hc === 'twopair') && vuln.paired)
          vulnNote = ' — a full house beats it. If raised big, slow down — that usually means the full house';
        else if ((hc === 'overpair' || hc === 'toppair') && vuln.flush)
          vulnNote = ' — a flush beats you. If raised big, slow down — that usually means the flush';
        else if ((hc === 'overpair' || hc === 'toppair') && vuln.straight)
          vulnNote = ' — a straight beats you. If raised big, slow down — that usually means the straight';
        var valueMath = '. Pot ' + fmt(pot) + ', bet ' + fmt(betSize) + '. ' +
          (frac >= 0.5
          ? (table.street === 'river'
            ? 'Big enough to build the pot, small enough that worse hands still call — a shove would fold those hands out.'
            : 'Big enough to charge draws and build the pot, small enough that worse hands still call — a shove would fold those hands out.')
          : 'Small enough that worse hands still call — a bigger bet would fold them out.');
        return mkVerdict('bet', 'strong',
          '<b>Bet for value</b> ' + (frac >= 0.95 ? 'pot' : '~' + fracLabel + ' pot') + ' (' + fmt(betSize) + ')' +
          whyBet + vulnNote + valueMath + sprLine + rangeNote,
          'Bet your strong hands; bet bigger when draws are possible so they pay to chase.');
      }

      if (anyDraw && canBet) {
        if (foldy < 0.25)
          return mkVerdict('check', 'strong',
            'Nice draw, but ' + vName + ' never folds. <b>Check</b> and take the free card.' + rangeNote,
            'Never bluff someone who never folds — just check and take the free card.');
        if (multiway)
          return mkVerdict('check', 'strong',
            '<b>Check</b> — nice draw, but too many players to bluff through multiway. Take the free card.' + rangeNote,
            'Multiway pots kill semi-bluffs: everyone has to fold, and someone usually won\'t.');
        if (hc === 'draw-weak')
          return mkVerdict('check', 'marginal',
            'Just a gutshot — <b>check</b>. One way to win isn\'t enough to bet on.',
            '');
        var halfBet = Math.min(hero.stack, Math.max(1, Math.round(pot / 2)));
        return mkVerdict('bet', hc === 'draw-strong' ? 'strong' : 'marginal',
          (halfBet >= hero.stack
            ? '<b>All-in</b> (' + fmt(halfBet) + ') — semi-bluff: two ways to win: they fold now, or you hit.'
            : '<b>Semi-bluff</b> ~½ pot (' + fmt(halfBet) + ') — two ways to win: they fold now, or you hit.') + rangeNote,
          'Betting a strong draw is smart: you win if they fold now, or if you hit your hand.');
      }

      if (hc === 'secondpair' && canBet) {
        var scare2 = scareCardRank();
        if (!multiway && (inPos || scare2 || foldy > 0.5 || foldy < 0.25)) {
          var b3 = Math.min(hero.stack, Math.max(1, Math.round(pot / 2)));
          return mkVerdict('bet', 'marginal',
            (b3 >= hero.stack
              ? '<b>All-in</b> (' + fmt(b3) + ') — '
              : '<b>Bet</b> ~½ pot (' + fmt(b3) + ') — ') + handClassName(hc) +
            ' is usually best here. Worse pairs call, draws pay to chase, and you charge overcards.' + rangeNote,
            'Bet second pair for thin value and protection — but keep the pot small.');
        }
        return mkVerdict('check', 'marginal',
          '<b>Check</b> — ' + handClassName(hc) + ' has showdown value. Take the pot-control line' +
          (multiway ? ', especially multiway.' : '.') + rangeNote,
          'Second pair often wins unimproved — no need to inflate the pot to find out.');
      }

      if (hc === 'weakpair') {
        return mkVerdict('check', 'strong',
          '<b>Check</b> — ' + handClassName(hc) + ' is rarely best here. Don\'t throw good money after bad.' + rangeNote,
          'Third pair or worse has little value — check and give up if there\'s action. Sometimes you have to let go.');
      }

      if (canBet) {
        if (multiway)
          return mkVerdict('check', 'strong',
            '<b>Check</b> — too many players to bluff through. Save it for a better spot.' + rangeNote,
            'Multiway pots kill bluffs: everyone has to fold, and someone usually won\'t.');
        var scare = scareCardRank();

        var checkedAround = table.currentBet === 0 && (posName === 'button' || posName === 'cutoff');
        var spot = (inPos ? 1 : 0) + (scare ? 1 : 0) + (foldy > 0.55 ? 1 : 0) +
          (checkedAround ? 1 : 0) - (foldy < 0.3 ? 2 : 0) - (multiway && !checkedAround ? 2 : 0);
        if (spot >= 2 && foldy >= 0.35) {
          var why = [];
          if (scare) why.push('the ' + esc(scare) + ' is a scare card');
          if (inPos) why.push('you have position');
          if (foldy > 0.55) why.push(vName + ' overfolds');
          if (heroFlushBlocker()) why.push('you block their best flush');
          if (checkedAround) why.push('everyone checked to you');
          var b2 = Math.min(hero.stack, Math.max(1, Math.round(pot / 2)));
          return mkVerdict('bet', 'marginal',
            (b2 >= hero.stack
              ? '<b>All-in</b> (' + fmt(b2) + ') — bluff: needs <b>'
              : '<b>Bluff</b> ~½ pot (' + fmt(b2) + ') — needs <b>') + pct(bluffBE(b2, pot)) + '</b> folds (' + why.join(', ') +
            ').' + rangeNote,
            'Bluff with a story — position, a scare card, or a folder — never just because. Mix bluffs in, or your value bets never get paid.');
        }
        return mkVerdict('check', multiway ? 'strong' : 'marginal',
          '<b>Check</b> — ' + (multiway ? 'too many players to bluff through.' : 'nothing to win by betting here.') +
          ' Save it for a better spot.' + rangeNote,
          multiway ? 'Multiway pots kill bluffs: everyone has to fold, and someone usually won\'t.' : '');
      }
      return mkVerdict(null, 'marginal', '', '');
    }

    var need2 = toCall / (pot + toCall);
    var tell = V ? villainSizingTell(vIdx) : null;

    var tight = V ? villainTighty(V.archetype) : 0.4;
    var bluffy = V ? villainBluffy(V.archetype) : 0.3;
    var rangeAdjust = 0;

    var polarStrong = range.label === 'polarized' && (tight > 0.6 || bluffy < 0.25);
    if (range.label === 'polarized' && !polarStrong) rangeAdjust -= 0.02;
    if (range.label === 'wide' || bluffy > 0.55) rangeAdjust -= 0.06;
    if (range.label === 'capped') rangeAdjust -= 0.03;
    if (multiway && betCallAhead()) rangeAdjust += 0.05;

    var rangeEqTier = polarStrong ? 2 : (range.label === 'strong' ? 3 : 0);
    var vTier = (V && V.archetype && V.archetype.openTier) || 0;
    var narrowedByCall = !rangeEqTier && villainCalledBig(vIdx);
    var narrowedClause = ' He called a big bet earlier in the hand, so his range is still strong despite this smaller bet.';
    if (narrowedByCall) {
      rangeEqTier = 3;
      rangeNote += narrowedClause;
    }
    var singleRange = !!rangeEqTier || !!vTier;
    var eq2 = rangeEqTier
      ? estimateEquityVsRangePostflop(hero.hole, table.community, rangeEqTier, 5000)
      : vTier
      ? estimateEquityVsRangePostflop(hero.hole, table.community, vTier, 5000)
      : estimateEquity(hero.hole, table.community, Math.min(3, liveOpponents().length), 500, cardSeed(hero.hole.concat(table.community), Math.min(3, liveOpponents().length)));

    var effBB = effStackBB(vIdx);
    var stubborn = V && V.archetype ? (V.archetype.stubborn || 0.5) : 0.5;
    var credit = impliedCredit({ draw: anyDraw, smallPair: false, effStackBB: effBB,
      villainStubborn: stubborn, inPosition: inPos });
    var rankSeen = {};
    var boardPaired = table.community.some(function (cc) {
      if (rankSeen[cc.r]) return true;
      rankSeen[cc.r] = true;
      return false;
    });
    var debit = rioPenalty({ nutDraw: isNutFlushDraw(hero.hole, table.community) || !anyDraw,
      villainTight: tight, multiway: multiway,
      nonNutDraw: (hc === 'draw' || hc === 'draw-weak') && !isNutFlushDraw(hero.hole, table.community),
      vulnerableMade: (hc === 'trips' || hc === 'twopair' || anyDraw) && boardPaired });
    var huDrawNet = anyDraw ? (hc === 'draw-weak' ? credit * 0.5 : credit) : 0;
    var multiDrawNet = anyDraw ? (hc === 'draw-weak' ? credit * 0.5 : credit) : 0;
    var adjEq = Math.max(0, Math.min(1, eq2 + (anyDraw ? huDrawNet : credit - debit)));
    var diluted = false;
    var checkedFirstRaise = false;
    var multiBetPriced = false;
    var multiBetCustom = false;
    var multiRaisePriced = false;
    var genericBettor = V && V.archetype && !(V.archetype.neverRaise && villainBluffy(V.archetype) <= 0.10) &&
      ['alice', 'amogh', 'donald', 'nathan'].indexOf(V.archetype.id) === -1;
    var customBettor = V && V.archetype &&
      ['alice', 'amogh', 'donald', 'nathan'].indexOf(V.archetype.id) !== -1;
    if (multiway && singleRange) {
      var nOpp = Math.min(3, liveOpponents().length);
      var tiers = [rangeEqTier || vTier];
      var callersAhead = countCallersAhead();
      for (var o = 1; o < nOpp; o++) tiers.push(o <= callersAhead ? 3 : 0);
      var multiEq = null;
      var raiseInfoMulti = !narrowedByCall && (genericBettor || customBettor)
        ? villainRaiseInfo(vIdx) : null;
      if (raiseInfoMulti && raiseInfoMulti.deep) {
        var vAggrMR = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
        var vStubbornMR = (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5;
        multiEq = (customBettor || V.archetype.id === 'rohan')
          ? estimateEquityVsRaiseRangeCustomMulti(hero.hole, table.community,
            V.archetype.id, vAggrMR, villainBluffy(V.archetype), vStubbornMR,
            raiseInfoMulti.needV, V.stack === 0, tiers.slice(1),
            raiseInfoMulti.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfoMulti.checkedFirst)
          : estimateEquityVsRaiseRangeMulti(hero.hole, table.community,
            vAggrMR, villainBluffy(V.archetype), vStubbornMR,
            raiseInfoMulti.needV, V.archetype.id === 'station', tiers.slice(1),
            raiseInfoMulti.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfoMulti.checkedFirst);
        if (multiEq != null) { multiRaisePriced = true; checkedFirstRaise = !!raiseInfoMulti.checkedFirst; }
      } else if (raiseInfoMulti && !raiseInfoMulti.deep && V.stack === 0) {
        var vAggrMS = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
        var vStubbornMS = (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5;
        multiEq = (customBettor || V.archetype.id === 'rohan')
          ? estimateEquityVsRaiseShoveShortCustomMulti(hero.hole, table.community,
            V.archetype.id, vAggrMS, villainBluffy(V.archetype), vStubbornMS,
            raiseInfoMulti.needV, tiers.slice(1), raiseInfoMulti.stackFrac,
            !!(V.archetype && V.archetype.friendly),
            raiseInfoMulti.raiseTo / (raiseInfoMulti.heroPot + raiseInfoMulti.heroBet),
            raiseInfoMulti.checkedFirst)
          : estimateEquityVsRaiseShoveShortMulti(hero.hole, table.community,
            vAggrMS, villainBluffy(V.archetype), vStubbornMS,
            raiseInfoMulti.needV, V.archetype.id === 'station', tiers.slice(1),
            raiseInfoMulti.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfoMulti.raiseTo / (raiseInfoMulti.heroPot + raiseInfoMulti.heroBet),
            raiseInfoMulti.checkedFirst);
        if (multiEq != null) { multiRaisePriced = true; checkedFirstRaise = !!raiseInfoMulti.checkedFirst; }
      }
      if (multiEq == null && !narrowedByCall && genericBettor) {
        var vAggrM = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
        multiEq = estimateEquityVsBettingRangeMulti(hero.hole, table.community,
          vAggrM, villainBluffy(V.archetype), tiers.slice(1), vGate,
          villainPriorActions(vIdx));
      } else if (multiEq == null && !narrowedByCall && customBettor) {
        var vAggrMC = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
        multiEq = estimateEquityVsBettingRangeCustomMulti(hero.hole, table.community,
          V.archetype.id, vAggrMC, villainBluffy(V.archetype), tiers.slice(1), villainPriorActions(vIdx));
        if (multiEq != null) multiBetCustom = true;
      }
      if (multiEq != null) multiBetPriced = true;
      adjEq = Math.max(0, Math.min(1, (multiEq != null ? multiEq : estimateEquityVsRanges(hero.hole, table.community, tiers, 5000)) + multiDrawNet - drawRealizationDiscount(hc)));
      diluted = true;
    }
    var bCredit = (hc === 'air' || hc === 'secondpair' || hc === 'weakpair')
      ? blockerCredit(hero.hole, table.community) : 0;
    if (bCredit && !multiBetPriced) adjEq = Math.max(0, Math.min(1, adjEq + bCredit));
    var madePriced = false;
    var riverBetPriced = false;
    var betRangePriced = false;
    var raisePriced = false;
    if ((hc === 'air' || hc === 'weakpair' || hc === 'secondpair' || hc === 'toppair' || hc === 'overpair' || hc === 'trips' || hc === 'twopair' || hc === 'madehand' || hc === 'nut' || hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && !diluted && !narrowedByCall) {
      var eqMade = null;
      var raiseInfo = villainRaiseInfo(vIdx);
      var vStubborn = (typeof V.archetype.stubborn === 'number') ? V.archetype.stubborn : 0.5;
      var vStation = V.archetype.id === 'station';
      if (table.street === 'river' && liveOpponents().length === 1 &&
          (hc === 'air' || hc === 'weakpair' || hc === 'secondpair' || hc === 'toppair' || hc === 'overpair' || hc === 'trips' || hc === 'twopair' || hc === 'madehand' || hc === 'nut') && (genericBettor || customBettor)) {
        var vAggr = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
        if (genericBettor && V.archetype.id !== 'rohan' && raiseInfo && raiseInfo.deep) {
          eqMade = estimateEquityVsRaiseRange(hero.hole, table.community,
            vAggr, villainBluffy(V.archetype), vStubborn, raiseInfo.needV, vStation,
            raiseInfo.checkedFirst);
          if (eqMade != null) { raisePriced = true; checkedFirstRaise = !!raiseInfo.checkedFirst; }
        } else if ((customBettor || V.archetype.id === 'rohan') && raiseInfo && raiseInfo.deep) {
          eqMade = estimateEquityVsRaiseRangeCustom(hero.hole, table.community,
            V.archetype.id, vAggr, villainBluffy(V.archetype), vStubborn, raiseInfo.needV, V.stack === 0,
            raiseInfo.checkedFirst);
          if (eqMade != null) { raisePriced = true; checkedFirstRaise = !!raiseInfo.checkedFirst; }
        } else if ((customBettor || V.archetype.id === 'rohan') && raiseInfo && !raiseInfo.deep && V.stack === 0) {
          eqMade = estimateEquityVsRaiseShoveShortCustom(hero.hole, table.community,
            V.archetype.id, vAggr, villainBluffy(V.archetype), vStubborn, raiseInfo.needV,
            raiseInfo.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfo.raiseTo / (raiseInfo.heroPot + raiseInfo.heroBet),
            raiseInfo.checkedFirst);
          if (eqMade != null) { raisePriced = true; checkedFirstRaise = !!raiseInfo.checkedFirst; }
        } else if (genericBettor && V.archetype.id !== 'rohan' && raiseInfo && !raiseInfo.deep && V.stack === 0) {
          eqMade = estimateEquityVsRaiseShoveShort(hero.hole, table.community,
            vAggr, villainBluffy(V.archetype), vStubborn, raiseInfo.needV, vStation,
            raiseInfo.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfo.raiseTo / (raiseInfo.heroPot + raiseInfo.heroBet),
            raiseInfo.checkedFirst);
          if (eqMade != null) { raisePriced = true; checkedFirstRaise = !!raiseInfo.checkedFirst; }
        } else if (genericBettor) {
          eqMade = estimateEquityVsBettingRange(hero.hole, table.community,
            vAggr, villainBluffy(V.archetype), 1, vGate, villainPriorActions(vIdx));
        } else if (!raiseInfo) {
          eqMade = estimateEquityVsBettingRangeCustom(hero.hole, table.community,
            V.archetype.id, vAggr, villainBluffy(V.archetype), villainPriorActions(vIdx));
        }
        if (eqMade != null) riverBetPriced = true;
      }
      if (eqMade == null && (hc === 'air' || hc === 'weakpair' || hc === 'secondpair' ||
          hc === 'toppair' || hc === 'overpair' || hc === 'trips' || hc === 'twopair' ||
          hc === 'madehand' || hc === 'nut' ||
          hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && table.street !== 'river' &&
          liveOpponents().length === 1 && (genericBettor || customBettor)) {
        var vAggr2 = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
        if (genericBettor && V.archetype.id !== 'rohan' && raiseInfo && raiseInfo.deep) {
          eqMade = estimateEquityVsRaiseRangePostflop(hero.hole, table.community,
            vAggr2, villainBluffy(V.archetype), vStubborn, raiseInfo.needV, vStation,
            raiseInfo.checkedFirst);
          if (eqMade != null) { raisePriced = true; checkedFirstRaise = !!raiseInfo.checkedFirst; }
        } else if ((customBettor || V.archetype.id === 'rohan') && raiseInfo && raiseInfo.deep) {
          eqMade = estimateEquityVsRaiseRangeCustomPostflop(hero.hole, table.community,
            V.archetype.id, vAggr2, villainBluffy(V.archetype), vStubborn, raiseInfo.needV, V.stack === 0,
            raiseInfo.checkedFirst);
          if (eqMade != null) { raisePriced = true; checkedFirstRaise = !!raiseInfo.checkedFirst; }
        } else if ((customBettor || V.archetype.id === 'rohan') && raiseInfo && !raiseInfo.deep && V.stack === 0) {
          eqMade = estimateEquityVsRaiseShoveShortCustom(hero.hole, table.community,
            V.archetype.id, vAggr2, villainBluffy(V.archetype), vStubborn, raiseInfo.needV,
            raiseInfo.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfo.raiseTo / (raiseInfo.heroPot + raiseInfo.heroBet),
            raiseInfo.checkedFirst);
          if (eqMade != null) { raisePriced = true; checkedFirstRaise = !!raiseInfo.checkedFirst; }
        } else if (genericBettor && V.archetype.id !== 'rohan' && raiseInfo && !raiseInfo.deep && V.stack === 0) {
          eqMade = estimateEquityVsRaiseShoveShort(hero.hole, table.community,
            vAggr2, villainBluffy(V.archetype), vStubborn, raiseInfo.needV, vStation,
            raiseInfo.stackFrac, !!(V.archetype && V.archetype.friendly),
            raiseInfo.raiseTo / (raiseInfo.heroPot + raiseInfo.heroBet),
            raiseInfo.checkedFirst);
          if (eqMade != null) { raisePriced = true; checkedFirstRaise = !!raiseInfo.checkedFirst; }
        } else if (genericBettor) {
          eqMade = estimateEquityVsBettingRangePostflop(hero.hole, table.community,
            vAggr2, villainBluffy(V.archetype), vGate, villainPriorActions(vIdx));
        } else if (!raiseInfo) {
          eqMade = estimateEquityVsBettingRangeCustomPostflop(hero.hole, table.community,
            V.archetype.id, vAggr2, villainBluffy(V.archetype), villainPriorActions(vIdx));
        }
        if (eqMade != null) betRangePriced = true;
      }
      if (eqMade == null && (hc === 'air' || hc === 'weakpair' ||
          (hc === 'secondpair' && table.street === 'river'))) {
        eqMade = hc === 'air'
          ? estimateEquityVsMadeRange(hero.hole, table.community, 2000)
          : estimateEquityVsMadePairPlus(hero.hole, table.community, 2000);
      }
      if (eqMade != null) {
        adjEq = Math.max(0, Math.min(1, eqMade + huDrawNet));
        if (bCredit && !riverBetPriced && !betRangePriced && !raisePriced) adjEq = Math.max(0, Math.min(1, adjEq + bCredit));
        madePriced = true;
      }
    }
    var bigEq = null;
    var vAggrB = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
    if (table.street === 'river' && riverBetPriced && !raisePriced && genericBettor && tell && tell.unit === 'pot' && tell.ratio >= 0.7) {
      bigEq = estimateEquityVsBettingRangeBig(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx));
    } else if (table.street !== 'river' && betRangePriced && !raisePriced && genericBettor && tell && tell.unit === 'pot' && tell.ratio >= 0.7) {
      bigEq = estimateEquityVsBettingRangeBigPostflop(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx));
    } else if (table.street === 'river' && riverBetPriced && !raisePriced && customBettor && tell && tell.unit === 'pot' && tell.ratio >= 0.7) {
      bigEq = estimateEquityVsBettingRangeCustomBig(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), villainPriorActions(vIdx));
    } else if (table.street !== 'river' && betRangePriced && !raisePriced && customBettor && tell && tell.unit === 'pot' && tell.ratio >= 0.7) {
      bigEq = estimateEquityVsBettingRangeCustomBigPostflop(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), villainPriorActions(vIdx));
    }
    if (bigEq != null) bigEq = Math.max(0, Math.min(1, bigEq + huDrawNet - drawRealizationDiscount(hc) - (hc === 'draw-strong' ? debit : 0)));
    var bigPriced = bigEq != null && tell && tell.size !== 'overbet';
    var smallEq = null;
    if (table.street !== 'river' && betRangePriced && !raisePriced && genericBettor && tell && tell.unit === 'pot' && tell.ratio < 0.7) {
      smallEq = estimateEquityVsBettingRangeSmallPostflop(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx));
    } else if (table.street === 'river' && riverBetPriced && !raisePriced && genericBettor && tell && tell.unit === 'pot' && tell.ratio < 0.7) {
      smallEq = estimateEquityVsBettingRangeSmall(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx));
    } else if (table.street !== 'river' && betRangePriced && !raisePriced && customBettor && tell && tell.unit === 'pot' && tell.ratio < 0.7) {
      smallEq = estimateEquityVsBettingRangeCustomSmallPostflop(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), villainPriorActions(vIdx));
    } else if (table.street === 'river' && riverBetPriced && !raisePriced && customBettor && tell && tell.unit === 'pot' && tell.ratio < 0.7) {
      smallEq = estimateEquityVsBettingRangeCustomSmall(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), villainPriorActions(vIdx));
    }
    if (smallEq != null) smallEq = Math.max(0, Math.min(1, smallEq + huDrawNet));
    var smallPriced = smallEq != null;
    var bigMultiEq = null;
    if (multiBetPriced && !multiRaisePriced && genericBettor && tell && tell.unit === 'pot' && tell.ratio >= 0.7 && tell.size !== 'overbet') {
      bigMultiEq = estimateEquityVsBettingRangeBigMulti(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiers.slice(1), vGate, villainPriorActions(vIdx));
    } else if (multiBetPriced && !multiRaisePriced && customBettor && tell && tell.unit === 'pot' && tell.ratio >= 0.7 && tell.size !== 'overbet') {
      bigMultiEq = estimateEquityVsBettingRangeCustomBigMulti(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiers.slice(1), villainPriorActions(vIdx));
    }
    if (bigMultiEq != null) bigMultiEq = Math.max(0, Math.min(1, bigMultiEq + multiDrawNet - drawRealizationDiscount(hc)));
    var bigMultiPriced = bigMultiEq != null && tell && tell.size !== 'overbet';
    var smallMultiEq = null;
    if (multiBetPriced && !multiRaisePriced && genericBettor && tell && tell.unit === 'pot' && tell.ratio < 0.7) {
      smallMultiEq = estimateEquityVsBettingRangeSmallMulti(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiers.slice(1), vGate, villainPriorActions(vIdx));
    } else if (multiBetPriced && !multiRaisePriced && customBettor && tell && tell.unit === 'pot' && tell.ratio < 0.7) {
      smallMultiEq = estimateEquityVsBettingRangeCustomSmallMulti(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiers.slice(1), villainPriorActions(vIdx));
    }
    if (smallMultiEq != null) smallMultiEq = Math.max(0, Math.min(1, smallMultiEq + multiDrawNet - drawRealizationDiscount(hc)));
    var smallMultiPriced = smallMultiEq != null;
    var overMultiEq = null;
    if (multiBetPriced && !multiRaisePriced && genericBettor && tell && tell.unit === 'pot' && tell.ratio > 1.0) {
      overMultiEq = estimateEquityVsBettingRangeOverMulti(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiers.slice(1), vGate, villainPriorActions(vIdx));
    } else if (multiBetPriced && !multiRaisePriced && customBettor && tell && tell.unit === 'pot' && tell.ratio > 1.0) {
      overMultiEq = estimateEquityVsBettingRangeCustomOverMulti(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiers.slice(1), villainPriorActions(vIdx));
    }
    if (overMultiEq != null) overMultiEq = Math.max(0, Math.min(1, overMultiEq + multiDrawNet - drawRealizationDiscount(hc)));
    var overMultiPriced = overMultiEq != null;
    var overEq = null;
    var leadShove = customBettor && V.stack === 0 && tell && tell.unit === 'pot' &&
      ((V.archetype.id === 'amogh' && tell.ratio > 2.5) ||
       (V.archetype.id === 'alice' && tell.ratio > 2.0));
    if (table.street === 'river' && riverBetPriced && !raisePriced && genericBettor &&
        tell && tell.unit === 'pot' && tell.ratio > 1.0) {
      overEq = estimateEquityVsBettingRangeOver(hero.hole, table.community,
        vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
        villainPriorActions(vIdx));
    } else if (table.street === 'river' && riverBetPriced && !raisePriced && customBettor &&
        !leadShove && tell && tell.unit === 'pot' && tell.ratio > 1.0) {
      overEq = estimateEquityVsBettingRangeCustomOver(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), villainPriorActions(vIdx));
    } else if (table.street === 'river' && riverBetPriced && !raisePriced && leadShove) {
      overEq = estimateEquityVsBettingRangeCustomShove(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), villainPriorActions(vIdx));
    } else if (table.street !== 'river' && betRangePriced && !raisePriced && leadShove) {
      overEq = estimateEquityVsBettingRangeCustomShovePostflop(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), villainPriorActions(vIdx));
    } else if (table.street !== 'river' && betRangePriced && !raisePriced && genericBettor &&
        tell && tell.unit === 'pot' && tell.ratio > 1.0) {
      overEq = estimateEquityVsBettingRangeOverPostflop(hero.hole, table.community,
        vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate,
        villainPriorActions(vIdx));
    } else if (table.street !== 'river' && betRangePriced && !raisePriced && customBettor && tell && tell.unit === 'pot' && tell.size === 'overbet') {
      overEq = estimateEquityVsBettingRangeCustomOverPostflop(hero.hole, table.community, V.archetype.id, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), villainPriorActions(vIdx));
    }
    if (overEq != null) overEq = Math.max(0, Math.min(1, overEq + huDrawNet - drawRealizationDiscount(hc) - (hc === 'draw-strong' ? debit : 0)));
    var overPriced = overEq != null;

    var veto = riverMonsterVeto(c);
    var vetoMultiNote = veto && veto.multi ? ', beating everyone still in' : '';
    var ranks = {};
    table.community.forEach(function (cc) { ranks[cc.r] = (ranks[cc.r] || 0) + 1; });
    var paired = Object.keys(ranks).filter(function (r) { return ranks[r] >= 2; })
      .map(Number).sort(function (a, b) { return b - a; });
    var top = Math.max.apply(null, table.community.map(function (cc) { return cc.r; }));
    var narrowDesc = paired.length
      ? 'a ' + paired.map(function (r) { return rankName(r); }).join(', a ') + ', or a strong ' + rankName(top)
      : 'strong hands';
    if (veto && veto.eq <= veto.need) {
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> — ' + vName + ' called a big bet earlier in the hand, so he is down to ' +
        narrowDesc + '. ' + vName +
        ' almost never bluffs. ' +
        'Against the hands he would play this way you win only about ' + pct(veto.eq) +
        ' of the time' + vetoMultiNote + ', but calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(veto.need) +
        '. The math says <b>fold</b>.' + rangeNote,
        'When a player who almost never bluffs suddenly bets big on the river after calling a big bet, believe him.');
    }

    if (veto && !(hc === 'nut' && legal.canRaise)) {
      if (veto.eq > veto.need + tourneyRiskPremium(effBB))
        return mkVerdict('call', 'marginal',
          '<b>Call</b> — ' + vName + ' called a big bet earlier in the hand, so he is down to ' +
          narrowDesc + '. Against the hands he would play this way you win about ' + pct(veto.eq) +
          ' of the time' + vetoMultiNote + ', and calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs only ' + pct(veto.need) +
          '. The math says <b>call</b>.' + rangeNote,
          'Even against a tight range, call when the price is right — the math, not the fear, decides.');
      return mkVerdict('fold', 'marginal',
        '<b>Fold</b> — ' + vName + ' called a big bet earlier in the hand, so he is down to ' +
        narrowDesc + '. Against the hands he would play this way you win about ' + pct(veto.eq) +
        ' of the time' + vetoMultiNote + ', and calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(veto.need) +
        '. In cash that is a call, but in a tournament chips lost hurt more than chips won help, so this close call is a fold.' + rangeNote,
        'Tournament poker: near pay jumps, a marginal chip call can lose money even when it wins chips — fold the close ones.');
    }

    var onePairOrLess = hc === 'toppair' || hc === 'secondpair' || hc === 'weakpair' ||
      hc === 'air' || hc === 'draw-weak';
    var strongVsOverbet = hc === 'overpair' || hc === 'trips' || hc === 'twopair' || hc === 'madehand';
    var tightBigBet = tell && tell.unit === 'pot' && tight > 0.6 && hc !== 'nut' &&
      !(V && V.archetype && V.archetype.wideOverbet && strongVsOverbet) &&
      !(V && V.archetype && V.archetype.id === 'alice') &&
      (tell.size === 'overbet' ||
        (table.street === 'river' && tell.size === 'large' && onePairOrLess));
    var riverBigValue = table.street === 'river' && tell && tell.unit === 'pot' &&
      tell.ratio >= 0.7 && onePairOrLess && hc !== 'nut';
    var loneRiverPriced = riverBetPriced && table.street === 'river' &&
      villainFirstRiverAggro(vIdx) && (bigPriced ? bigEq > need2 : adjEq > need2);
    var pricedEscape = (riverBetPriced || betRangePriced || multiBetPriced) &&
      ((multiRaisePriced || raisePriced) ? adjEq > need2 + 0.03
      : overEq != null ? overEq > need2 + 0.03 : overMultiEq != null ? overMultiEq > need2 + 0.03 : tell && tell.size !== 'overbet' &&
      (bigEq != null ? bigEq > need2 + 0.03 : bigMultiEq != null ? bigMultiEq > need2 + 0.03 : smallMultiEq != null ? smallMultiEq > need2 + 0.03 : smallEq != null ? smallEq > need2 + 0.03 : adjEq > need2 + 0.10));
    var alicePricedCall = table.street === 'river' && riverBigValue && V && V.archetype && V.archetype.id === 'alice' && riverBetPriced && adjEq > need2 + 0.03 + tourneyRiskPremium(effBB);
    var lagPricedCall = table.street === 'river' && riverBigValue && V && V.archetype && V.archetype.id === 'lag' && riverBetPriced && adjEq > need2 + 0.10 + tourneyRiskPremium(effBB);
    var amoghPricedCall = table.street === 'river' && riverBigValue && V && V.archetype && V.archetype.id === 'amogh' && riverBetPriced && adjEq > need2 + 0.03 + tourneyRiskPremium(effBB);
    var donaldPricedCall = table.street === 'river' && riverBigValue && V && V.archetype && V.archetype.id === 'donald' && riverBetPriced && adjEq > need2 + 0.10 + tourneyRiskPremium(effBB);
    var bullyPricedCall = table.street === 'river' && riverBigValue && V && V.archetype && V.archetype.id === 'bully' && riverBetPriced && adjEq > need2 + 0.10 + tourneyRiskPremium(effBB);
    var gamblerPricedCall = table.street === 'river' && riverBigValue && V && V.archetype && V.archetype.id === 'gambler' && riverBetPriced && adjEq > need2 + 0.10 + tourneyRiskPremium(effBB);
    var guardPriced = '';
    if (riverBetPriced || betRangePriced || multiBetPriced) {
      var guardSource = multiRaisePriced ? 'raises with on the ' + table.street
        : (riverBetPriced && raisePriced) ? 'raises with on the river'
        : (betRangePriced && raisePriced) ? 'raises with on the ' + table.street
        : 'bets on the ' + table.street;
      if (overEq != null || overMultiEq != null) {
        guardPriced = ' You win about ' + pct(overEq != null ? overEq : overMultiEq) + ' against the overbets ' + vName + ' makes on the ' + table.street + ' — calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.';
      } else if (adjEq <= need2 + 0.03) {
        guardPriced = bigEq != null && tell.size !== 'overbet'
          ? ' You win about ' + pct(bigEq) + ' against the big bets ' + vName + ' makes on the ' + table.street + ' — calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.'
          : bigMultiEq != null && tell.size !== 'overbet'
          ? ' You win about ' + pct(bigMultiEq) + ' against the big bets ' + vName + ' makes on the ' + table.street + ' — calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.'
          : ' You win about ' + pct(adjEq) + ' against every hand ' + vName + ' ' + guardSource + ' — calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.';
      } else if (tightBigBet && tell && tell.size === 'overbet') {
        guardPriced = ' You win about ' + pct(adjEq) + ' against every hand ' + vName + ' ' + guardSource + ' — but an overbet this big is a much stronger slice than his average bet, so that ' + pct(adjEq) + ' overstates your chances here. Calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.';
      } else if (tightBigBet && tell && table.street === 'river' && tell.size === 'large') {
        guardPriced = bigEq != null
          ? ' You win about ' + pct(bigEq) + ' against the big bets ' + vName + ' makes on the ' + table.street + ' — calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.'
          : bigMultiEq != null
          ? ' You win about ' + pct(bigMultiEq) + ' against the big bets ' + vName + ' makes on the ' + table.street + ' — calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.'
          : ' You win about ' + pct(adjEq) + ' against every hand ' + vName + ' ' + guardSource + ' — but a large bet on the river from a tight player is a much stronger slice than his average bet, so that ' + pct(adjEq) + ' overstates your chances here. Calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.';
      } else if (riverBigValue) {
        guardPriced = bigEq != null && tell.size !== 'overbet'
          ? ' You win about ' + pct(bigEq) + ' against the big bets ' + vName + ' makes on the ' + table.street + ' — calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.'
          : bigMultiEq != null && tell.size !== 'overbet'
          ? ' You win about ' + pct(bigMultiEq) + ' against the big bets ' + vName + ' makes on the ' + table.street + ' — calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.'
          : ' You win about ' + pct(adjEq) + ' against every hand ' + vName + ' ' + guardSource + ' — but a big bet on the river is a stronger slice than his average bet, so that ' + pct(adjEq) + ' overstates your chances here. Calling ' + fmt(toCall) + ' to win ' + fmt(pot) + ' needs ' + pct(need2) + '.';
      }
    }
    if (guardPriced && !raisePriced && !multiRaisePriced && (genericBettor || customBettor)) {
      var guardPriorClause = villainPriorActionClause(villainPriorActions(vIdx), V.archetype.id);
      if (guardPriorClause) guardPriced = guardPriced.replace(/\.$/, guardPriorClause + '.');
    }
    if ((tightBigBet || riverBigValue) && !loneRiverPriced && !pricedEscape && !alicePricedCall && !lagPricedCall && !amoghPricedCall && !donaldPricedCall && !bullyPricedCall && !gamblerPricedCall)
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> — ' + ((overPriced || overMultiPriced)
          ? 'his overbets on the ' + table.street + ' are a much stronger slice than his average bet — mostly strong mid hands that have you beat.'
          : tightBigBet && tell.size === 'overbet'
          ? 'an overbet from a tight player is almost always the nuts. Don\'t pay it off.'
          : 'a big bet on the river is almost always a better hand — even loose players rarely bluff the river with air. Don\'t pay it off.') + guardPriced + rangeNote,
        table.street === 'river'
          ? 'Respect big bets on the river: it\'s a better hand far more often than a bluff.'
          : 'Respect overbets from tight players: it\'s a better hand far more often than a bluff.');

    if (commit === 'commit' && sprV <= 1 && (hc === 'nut' || hc === 'overpair') &&
        toCall <= 0.5 * pot && !polarStrong)
      return mkVerdict('call', 'strong',
        'The pot (' + fmt(pot) + ') is already nearly as big as your stack (' + fmt(hero.stack) + ') — calling ' + fmt(toCall) + ' costs almost nothing compared to what is already in there. With ' + handClassName(hc) +
        ', <b>call</b>.' + rangeNote,
        'When the pot is nearly as big as your stack and your hand is strong, folding saves almost nothing — call.');

    var passiveTrapper = !!(V && V.archetype && V.archetype.neverRaise && bluffy <= 0.10);
    var trapperTier = rangeEqTier || vTier;
    var trapperBet = null;
    if (passiveTrapper && customBettor) {
      var trapperAggr = (typeof V.archetype.aggression === 'number') ? V.archetype.aggression : 0.5;
      if (table.street === 'river')
        trapperBet = estimateEquityVsBettingRangeCustom(hero.hole, table.community,
          V.archetype.id, trapperAggr, villainBluffy(V.archetype), villainPriorActions(vIdx));
      else
        trapperBet = estimateEquityVsBettingRangeCustomPostflop(hero.hole, table.community,
          V.archetype.id, trapperAggr, villainBluffy(V.archetype), villainPriorActions(vIdx));
    }
    var trapperExact = table.street === 'river' && trapperTier
      ? estimateEquityVsRangePostflopExact(hero.hole, table.community, trapperTier)
      : null;
    var trapperEq = trapperBet != null ? trapperBet : (trapperExact == null ? adjEq : trapperExact);
    var trapperValue = passiveTrapper && foldy <= 0.25 &&
      (trapperBet != null ? trapperEq > 0.50 : trapperEq >= 0.90);
    var strongShown = villainShowedStrength(vIdx);
    if (tell && tell.unit === 'pot') {
      if (tell.size === 'small' && legal.canRaise && !multiway && !strongShown && (!passiveTrapper || trapperValue) &&
          (hc === 'nut' || hc === 'madehand' || hc === 'overpair' || hc === 'toppair' || hc === 'trips' || hc === 'twopair')) {
        var tinyTo = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(table.currentBet * 3)));
        var tinyAllIn = tinyTo >= legal.maxRaiseTo;
        if (trapperValue)
          return mkVerdict('raise', 'strong',
            'That\'s a small bet from ' + vName + ' — and with ' + handClassName(hc) + ' you\'re ahead of almost everything he bets. ' +
            (tinyAllIn
              ? '<b>All-in</b> to ~<b>' + fmt(tinyTo) + '</b> — your whole stack — for value: he calls down with worse hands.'
              : '<b>Raise</b> to ~<b>' + fmt(tinyTo) + '</b> for value: he calls down with worse hands.') + rangeNote,
            hc === 'nut'
              ? 'Against a player who calls everything, raise your near-nuts for value — he pays you off with worse hands.'
              : 'Against a player who calls everything, raise a strong made hand for value — he pays you off with worse hands.');
        return mkVerdict('raise', 'marginal',
          'That\'s a tiny bet — usually a marginal hand begging for a cheap showdown. ' +
          (tinyAllIn
            ? '<b>All-in</b> to ~<b>' + fmt(tinyTo) + '</b> — your whole stack, about 3× their bet — and take it away.'
            : '<b>Raise</b> to ~<b>' + fmt(tinyTo) + '</b> (~3× their bet) and take it away.') + rangeNote,
          'Small bets often mean weakness: attack them.');
      }
    }

    if (hc === 'board')
      return mkVerdict('fold', 'strong',
        '<b>Fold</b> — your cards don\'t improve the board at all: the best five are already out there, ' +
        'so everyone already has at least a split. Nobody can hold a worse hand, so raising can\'t get called ' +
        'by worse — and a bet here is never a bluff, since a bluff can\'t fold out ' +
        'a chop.' + (tight > 0.6 && paired.length ? ' From a tight player this is usually a ' + paired.map(function (r) { return rankName(r); }).join(' or a ') + ' — a full house — far more often than a split.' : '') +
        ' Don\'t pay ' + fmt(toCall) + ' to usually lose.' + rangeNote,
        'When the board plays itself, your cards add nothing: at best you split, and anyone betting usually has you beat. Fold and save your chips.');

    if ((hc === 'nut' || hc === 'madehand') && legal.canRaise &&
        !(passiveTrapper && trapperBet != null && trapperBet <= 0.50)) {
      var nutMult = foldy < 0.25 ? 4 : 3;
      var nutTo = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(table.currentBet * nutMult)));
      var nutAllIn = nutTo >= legal.maxRaiseTo;
      return mkVerdict('raise', 'strong',
        (nutAllIn
          ? '<b>All-in</b> to ~<b>' + fmt(nutTo) + '</b> — your whole stack, about ' + nutMult + '× their bet. Charge the draws and worse hands now, don\'t slow-play.'
          : '<b>Raise for value</b> to ~<b>' + fmt(nutTo) + '</b> (~' + nutMult + '× their bet) — charge the draws and worse hands now, don\'t slow-play.') + rangeNote,
        hc === 'nut'
          ? 'With the near-nuts, raise to ~' + fmt(nutTo) + ' (' + nutMult + '× their bet): every street you don\'t build the pot costs money.'
          : 'With a strong made hand, raise for value to ~' + fmt(nutTo) + ' — but a better hand is already possible on this board, so don\'t treat it as a lock.');
    }
    var rp2 = tourneyRiskPremium(effBB);
    var appliedAdjust = (riverBetPriced || betRangePriced || multiBetPriced) ? 0 : rangeAdjust;
    var threshold = need2 + appliedAdjust + rp2;
    var decEq = overPriced ? overEq : overMultiPriced ? overMultiEq : bigPriced ? bigEq : bigMultiPriced ? bigMultiEq : smallMultiPriced ? smallMultiEq : (smallPriced ? smallEq : adjEq);

    var riverPrior = (table.street === 'river' && bluffy <= 0.55 && !riverBetPriced && !multiBetPriced) ? 0.03 : 0;
    threshold += riverPrior;

    var strongAdj = appliedAdjust > 0.005;

    var tierCounted = table.street === 'river' && !diluted;
    var eqSource = rangeEqTier
      ? (tierCounted ? 'counted exactly vs ' : 'simulated 5,000× vs ') + vName + '\'s strong range'
      : vTier
      ? (tierCounted ? 'counted exactly vs the kinds of hands ' : 'simulated 5,000× vs the kinds of hands ') + vName + ' plays'
      : 'simulated 500× vs random hands — only a rough guide, since we have no read on his range yet' +
        (rangeAdjust < -0.005 ? ', raised for their looseness' : '');
    if (diluted) eqSource = eqSource + ', beating everyone still in';
    if (riverBetPriced && raisePriced) eqSource = 'against every hand ' + vName + ' raises with on the river' + (checkedFirstRaise && V.archetype.id !== 'rohan' ? ' after checking first — his best hands would have bet instead of checking' : '') + ', weighted by how often he raises it';
    else if (betRangePriced && raisePriced) eqSource = 'against every hand ' + vName + ' raises with on the ' + table.street + (checkedFirstRaise && V.archetype.id !== 'rohan' ? ' after checking first — his best hands would have bet instead of checking' : '') + ', weighted by how often he raises it';
    else if (riverBetPriced && overPriced) eqSource = leadShove
      ? 'against the all-in bets ' + vName + ' makes on the river, weighted by how often he makes them'
      : 'against the overbets ' + vName + ' makes on the river, weighted by how often he makes them';
    else if (riverBetPriced && bigPriced) eqSource = 'against the big bets ' + vName + ' makes on the river, weighted by how often he makes them';
    else if (betRangePriced && overPriced) eqSource = 'against the overbets ' + vName + ' makes on the ' + table.street + ', weighted by how often he makes them';
    else if (betRangePriced && bigPriced) eqSource = 'against the big bets ' + vName + ' makes on the ' + table.street + ', weighted by how often he makes them';
    else if (betRangePriced && smallPriced) eqSource = 'against the small bets ' + vName + ' makes on the ' + table.street + ', weighted by how often he makes them';
    else if (riverBetPriced && smallPriced) eqSource = 'against the small bets ' + vName + ' makes on the river, weighted by how often he makes them';
    else if (riverBetPriced) eqSource = 'against every hand ' + vName + ' bets on the river, weighted by how often he bets it';
    else if (betRangePriced) eqSource = 'against every hand ' + vName + ' bets on the ' + table.street + ', weighted by how often he bets it';
    else if (multiRaisePriced) eqSource = 'against every hand ' + vName + ' raises with on the ' + table.street + (checkedFirstRaise && V.archetype.id !== 'rohan' ? ' after checking first — his best hands would have bet instead of checking' : '') + ', weighted by how often he raises it, beating everyone still in';
    else if (multiBetPriced && overMultiPriced) eqSource = 'against the overbets ' + vName + ' makes on the ' + table.street + ', weighted by how often he makes them, beating everyone still in';
    else if (multiBetPriced && bigMultiPriced) eqSource = 'against the big bets ' + vName + ' makes on the ' + table.street + ', weighted by how often he makes them, beating everyone still in';
    else if (multiBetPriced && smallMultiPriced) eqSource = 'against the small bets ' + vName + ' makes on the ' + table.street + ', weighted by how often he makes them, beating everyone still in';
    else if (multiBetPriced) eqSource = 'simulated ' + (multiBetCustom ? '6,000' : '24,000') + '× against every hand ' + vName + ' bets on the ' + table.street + ', weighted by how often he bets it, beating everyone still in';
    else if (madePriced) eqSource = 'simulated 2,000× vs the made hands ' + vName + ' bets — a betting range is mostly made hands, not bluffs';
    var priorActionsCoach = ((riverBetPriced || betRangePriced || multiBetPriced) &&
        (genericBettor || customBettor) && !raisePriced && !multiRaisePriced)
      ? villainPriorActions(vIdx) : null;
    if (priorActionsCoach) eqSource += villainPriorActionClause(priorActionsCoach, V.archetype.id);

    var mathLine = 'Pot odds: calling <b>' + fmt(toCall) + '</b> to win <b>' + fmt(pot) + '</b> — ' +
      'need <b>' + pct(need2) + '</b> to break even' +
      (strongAdj ? ', <b>' + pct(threshold) + '</b> vs ' + vName + '\'s strong range' : '') +
      (rp2 > 0 ? ' (a bit more in tournaments)' : '') +
      (riverPrior > 0 ? ' (rivers are under-bluffed)' : '') +
      '. You win about <b>' + pct(decEq) + '</b>' +
      ' (' + eqSource + '). ' +
      riskPremiumNote(rp2) + (narrowedByCall ? narrowedClause : '') +
      (madePriced ? (hc === 'air' ? ' With no pair, you only win when he is bluffing — and most of his bets are made hands. ' : (riverBetPriced || betRangePriced) ? (raisePriced ? ' That counts the weaker pairs and bluffs he raises with too — not just his best hands. ' : ' That counts the weaker pairs and bluffs he bets too — not just his best hands. ') : hc === 'secondpair' ? ' Second pair is usually behind the top-pair hands he bets with — only his bluffs and worse pairs pay it off. ' : ' Less than top pair mostly loses to the made hands he bets — only his bluffs and worse pairs pay it off. ') : '');

    var bluffCatchNote = (hc === 'air' && toCall > 0)
      ? " Bluff-catching = calling hoping they're bluffing — only works vs bluffers."
      : '';
    var callMargin = (betRangePriced && anyDraw) ? 0 : 0.03;
    var callBar = bigPriced && loneRiverPriced ? threshold : threshold + callMargin;
    if (decEq > callBar)
      return mkVerdict('call', 'strong', mathLine + 'The math says <b>call</b>.',
        'Calling when you win often enough is how winning poker works.');
    if (bluffy > 0.5 && hc !== 'air' && !madePriced && !narrowedByCall && !diluted && decEq > threshold - 0.10)
      return mkVerdict('call', 'marginal',
        mathLine + 'Close — but ' + vName + ' bluffs a lot, so lean <b>call</b>.',
        'Against heavy bluffers, call lighter: their range holds more air than usual.');
    if (debit > 0 && !anyDraw && decEq <= threshold)
      return mkVerdict('fold', 'strong',
        mathLine + 'Math says <b>fold</b> — and even hitting might not win: you could make your hand and still lose to a better one.' + bluffCatchNote,
        'Non-nut draws against tight ranges are trap hands: hitting can still lose.');
    return mkVerdict('fold', decEq > threshold - 0.06 ? 'marginal' : 'strong',
      mathLine + 'Math says <b>fold</b>.' + bluffCatchNote,
      'Folding when the price is wrong is a skill — most money is saved, not won.');
  }

  function startGame() {
    cfg.stack = Math.max(200, parseInt($('cfg-stack').value, 10) || 1000);
    cfg.sb = Math.max(1, parseInt($('cfg-sb').value, 10) || 5);
    cfg.bb = Math.max(cfg.sb + 1, parseInt($('cfg-bb').value, 10) || 10);
    cfg.botRebuys = $('cfg-botrebuys') ? $('cfg-botrebuys').checked : true;
    cfg.roundBets = $('cfg-roundbets') ? $('cfg-roundbets').checked : false;
    cfg.blindInterval = Math.max(2, parseInt(($('cfg-blindint') || {}).value, 10) || 8);
    cfg.tourneyRebuys = $('cfg-tourneyrebuys') ? $('cfg-tourneyrebuys').checked : false;

    if (mode === 'pushfold') { startPushFold(); return; }

    var bots = rosterBots().filter(function (b) { return selectedBots.has(b.id); }).slice(0, maxOpp());
    if (!bots.length) bots = [botById('lag')];

    if (mode === 'tourney' && bots.length < 7) {
      UI.modal({
        title: 'Need 8 players',
        body: 'Tournaments need a full table (you + 7 opponents) for realistic bubble and payout dynamics. Please select ' + (7 - bots.length) + ' more opponent' + (7 - bots.length === 1 ? '' : 's') + '.',
        buttons: [{ label: 'OK', primary: true }]
      });
      return;
    }

    gameMode = mode;
    var players = [{ name: NamePrefs.heroName(), isHero: true }].concat(bots.map(function (b) {
      return { name: NamePrefs.displayName(b), archetype: b };
    }));

    table = new PokerTable({
      players: players, sb: cfg.sb, bb: cfg.bb,
      startingStack: gameMode === 'tourney' ? 1000 : cfg.stack,
      ante: 0, onEvent: onTableEvent
    });
    if (gameMode === 'tourney') {
      TOUR_LEVELS = tourLevels();
      tourney = { levelIdx: 0, placements: [] };
      table.setBlinds(TOUR_LEVELS[0].sb, TOUR_LEVELS[0].bb, 0);
    } else tourney = null;

    sessionStartChips = table.players[0].stack;
    beginTableSession();
  }

  function leaveToLobby() {
    table = null; evtQueue = []; pumping = false; waitingForHero = false;
    UI.winnerBanner(null);
    showSetup();
  }

  var SESSION_KEY = 'poker-sparring-session-v1';

  function sessionSaveable() {
    return !!table && (gameMode === 'cash' || gameMode === 'hu' || gameMode === 'tourney');
  }

  function saveSession() {
    if (!sessionSaveable()) return;
    try {
      var players = table.players.map(function (p) {
        return {
          name: p.name,
          stack: Math.max(0, Math.round((p.stack || 0) + (p.bet || 0))),
          archetypeId: p.isHero ? null : (p.archetype && p.archetype.id),
          isHero: !!p.isHero,
          sittingOut: !!p.sittingOut
        };
      });
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        v: 1, savedAt: Date.now(),
        mode: gameMode,
        cfg: { stack: cfg.stack, sb: cfg.sb, bb: cfg.bb, botRebuys: cfg.botRebuys,
               roundBets: cfg.roundBets, blindInterval: cfg.blindInterval,
               tourneyRebuys: cfg.tourneyRebuys },
        heroName: table.players[0].name,
        handNo: table.handNo,
        button: table.button,
        levelIdx: tourney ? tourney.levelIdx : 0,
        players: players
      }));
    } catch {  }
  }

  function loadSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || d.v !== 1 || !d.players || !d.players.length) return null;
      return d;
    } catch { return null; }
  }

  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { quiet(e); }
  }

  function syncSetupInputs() {
    try {
      document.querySelectorAll('.mode-card').forEach(function (c) {
        c.classList.toggle('selected', c.dataset.mode === mode);
      });
      function setVal(id, v) { var el = $(id); if (el && v != null) el.value = v; }
      function setChk(id, v) { var el = $(id); if (el) el.checked = !!v; }
      setVal('cfg-stack', cfg.stack); setVal('cfg-sb', cfg.sb); setVal('cfg-bb', cfg.bb);
      setVal('cfg-blindint', cfg.blindInterval);
      setChk('cfg-botrebuys', cfg.botRebuys); setChk('cfg-roundbets', cfg.roundBets);
      setChk('cfg-tourneyrebuys', cfg.tourneyRebuys);
      var oc = $('opp-count'); if (oc) oc.textContent = selectedBots.size;
      UI.renderRoster(rosterBots(), selectedBots, maxOpp(), rosterHint, function () {
        var oc2 = $('opp-count'); if (oc2) oc2.textContent = selectedBots.size;
        saveRoster();
      });
      saveRoster();
    } catch {  }
  }

  function resumeSession() {
    var s = loadSession();
    if (!s) return;
    mode = s.mode; gameMode = s.mode;
    Object.keys(s.cfg || {}).forEach(function (k) { cfg[k] = s.cfg[k]; });

    var ids = (s.players || []).slice(1).map(function (sp) { return sp.archetypeId; })
      .filter(function (id) { return !!botById(id); }).slice(0, maxOpp());
    selectedBots = new Set(ids.length ? ids : ['lag']);
    syncSetupInputs();
    var bots = Array.from(selectedBots).map(botById).filter(Boolean);
    if (!bots.length) bots = [botById('lag')];
    var heroStack = (s.players[0] && s.players[0].stack) || cfg.stack;
    var players = [{ name: s.heroName || NamePrefs.heroName(), isHero: true }];
    bots.forEach(function (b, i) {
      var sp = s.players[i + 1] || {};
      players.push({
        name: sp.name || NamePrefs.displayName(b), archetype: b,
        sittingOut: !!sp.sittingOut
      });
      players[players.length - 1]._resumeStack = (sp.stack != null ? sp.stack : cfg.stack);
    });
    table = new PokerTable({
      players: players, sb: cfg.sb, bb: cfg.bb,
      startingStack: cfg.stack, button: s.button, ante: 0, onEvent: onTableEvent
    });

    table.players[0].stack = Math.max(0, heroStack);
    bots.forEach(function (b, i) {
      var tp = table.players[i + 1];
      tp.stack = Math.max(0, players[i + 1]._resumeStack);
      if (s.players[i + 1] && s.players[i + 1].sittingOut) tp.sittingOut = true;
    });
    table.handNo = s.handNo || 0;
    if (gameMode === 'tourney') {
      TOUR_LEVELS = tourLevels();
      tourney = { levelIdx: Math.min(s.levelIdx || 0, TOUR_LEVELS.length - 1) };
      var lv = TOUR_LEVELS[tourney.levelIdx];
      table.setBlinds(lv.sb, lv.bb, lv.ante);
    } else tourney = null;
    beginTableSession();
    UI.log('↻ Resumed session — hand #' + (table.handNo + 1) + ' continues with saved stacks.');
  }

  function beginTableSession() {
    sessionStartChips = table.players[0].stack;
    lastHeroEndStack = undefined;
    refreshBankroll();
    evtQueue = []; pumping = false; waitingForHero = false;
    UI.buildSeats();
    UI.showScreen('table');

    try { var lr = document.getElementById('last-result'); if (lr) lr.textContent = ''; } catch (e) { quiet(e); }
    setTimeout(dealNext, 400);
  }

  var exploitState = { spotId: 'bluff', oppId: 'balanced' };

  function exploitOpponents() {
    var list = EXPLOIT_PRESETS.map(function (p) {
      var a = getArchetype(p.archetypeId);
      return {
        id: p.id, label: p.label, emoji: a.emoji, name: a.name,
        aggression: a.aggression, bluff: a.bluff, stubborn: a.stubborn,
        archetype: a
      };
    });
    loadCustomBots().forEach(function (a) {
      list.push({
        id: a.id, label: UI.dispName(a), emoji: a.emoji || '🤖', name: a.name,
        aggression: a.aggression, bluff: a.bluff, stubborn: a.stubborn,
        archetype: a, custom: true
      });
    });
    return list;
  }

  function renderExploit() {
    var spotsEl = $('exploit-spots');
    var oppsEl = $('exploit-opponents');
    var resultEl = $('exploit-result');
    if (!spotsEl || !oppsEl || !resultEl) return;
    var spot = EXPLOIT_SPOTS.filter(function (s) { return s.id === exploitState.spotId; })[0] || EXPLOIT_SPOTS[0];
    exploitState.spotId = spot.id;
    var opponents = exploitOpponents();
    var opponent = opponents.filter(function (o) { return o.id === exploitState.oppId; })[0] || opponents[0];
    exploitState.oppId = opponent.id;
    spotsEl.innerHTML = '';
    EXPLOIT_SPOTS.forEach(function (s) {
      var b = document.createElement('button');
      b.className = 'exploit-spot' + (s.id === spot.id ? ' selected' : '');
      b.setAttribute('aria-pressed', s.id === spot.id ? 'true' : 'false');
      b.textContent = s.title;
      b.onclick = function () { exploitState.spotId = s.id; renderExploit(); };
      spotsEl.appendChild(b);
    });
    oppsEl.innerHTML = '';
    opponents.forEach(function (o) {
      var b = document.createElement('button');
      b.className = 'chip-btn exploit-opp' + (o.id === opponent.id ? ' selected' : '');
      b.setAttribute('aria-pressed', o.id === opponent.id ? 'true' : 'false');
      b.textContent = (o.emoji ? o.emoji + ' ' : '') + o.label;
      b.onclick = function () { exploitState.oppId = o.id; renderExploit(); };
      oppsEl.appendChild(b);
    });
    if (!opponents.some(function (o) { return o.custom; })) {
      var hint = document.createElement('button');
      hint.className = 'chip-btn exploit-opp';
      hint.disabled = true;
      hint.textContent = 'Your custom bot — build one in the Bots tab first';
      oppsEl.appendChild(hint);
    }
    var cmp = exploitCompare(spot, opponent);
    var best = cmp.versus.best;
    var balancedAction = cmp.balancedAction;
    var esc = UI.escapeHtml;
    function chips(v) { return (v > 0 ? '+' : '') + Math.round(v); }
    var headline = 'Best play vs ' + esc(opponent.label) + ': ' + esc(best.label) +
      ' — worth about ' + chips(best.ev) + ' chips on average.';
    var detail;
    if (cmp.delta < 2) {
      detail = opponent.id === 'balanced'
        ? 'This is the balanced baseline. Pick another opponent to see how the best play moves.'
        : 'Same play as balanced — it just earns ' +
          (best.ev >= cmp.balanced.best.ev ? 'more' : 'less') +
          ' against them. Adjusting gains about ' + Math.round(cmp.delta) + ' chips here.';
    } else {
      detail = 'Balanced play would ' + esc(balancedAction.label.toLowerCase()) +
        ', worth about ' + chips(balancedAction.ev) + ' chips against them. Adjusting gains you about ' +
        Math.round(cmp.delta) + ' chips in this spot.';
    }
    var response = '';
    var respAction = cmp.delta >= 2 ? balancedAction : best;
    if (respAction.response) {
      response = '<p class="exploit-response">To a ' + respAction.amount + ' bet they fold ' +
        Math.round(respAction.response.fold * 100) + '% / call ' +
        Math.round(respAction.response.call * 100) + '% / raise ' +
        Math.round(respAction.response.raise * 100) + '%.</p>';
    } else if (spot.facingBet && best.equity != null) {
      response = '<p class="exploit-response">You are ahead about ' +
        Math.round(best.equity * 100) + '% of the time; calling needs 30%.</p>';
    }
    var rows = cmp.versus.actions.map(function (a) {
      var marks = [];
      if (a.id === best.id) marks.push('best');
      if (a.id === balancedAction.id) marks.push('balanced play');
      return '<tr' + (a.id === best.id ? ' class="exploit-best-row"' : '') + '><td>' +
        esc(a.label) + '</td><td>' + chips(a.ev) + ' chips</td><td>' +
        esc(marks.join(' · ')) + '</td></tr>';
    }).join('');
    resultEl.innerHTML =
      '<div class="exploit-cards"><span class="exploit-cards-label">Board</span>' +
      '<span class="exploit-board"></span>' +
      '<span class="exploit-cards-label">You</span><span class="exploit-hero"></span></div>' +
      '<p class="exploit-situation">' + esc(spot.heroLabel) + '. ' + esc(spot.situation) + '</p>' +
      '<p class="exploit-headline">' + headline + '</p>' +
      '<p>' + detail + '</p>' + response +
      '<p class="exploit-trait">' + esc(opponent.label) + ': ' +
      esc(exploitLine(opponent.archetype)) + '.</p>' +
      '<table class="exploit-table"><thead><tr><th>Play</th><th>Worth</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>' +
      '<p class="exploit-note">Model-based best response — computed from how this player type is modeled in this app, not from a solver. Real players vary.</p>';
    var boardEl = resultEl.querySelector('.exploit-board');
    EXPLOIT_BOARD.forEach(function (c) { boardEl.appendChild(UI.cardEl(c, true)); });
    var heroEl = resultEl.querySelector('.exploit-hero');
    spot.hero.forEach(function (c) { heroEl.appendChild(UI.cardEl(c, true)); });
  }

  function showSetup() {
    UI.showScreen('setup');
    refreshResumeButton();
  }

  function refreshBackToGameButton() {
    var btn = $('btn-back-to-game');
    if (!btn) return;
    if (table) {
      btn.hidden = false;
      btn.textContent = '▶ Back to your game — Hand #' + (table.handNo || 1) + ' in progress';
      btn.onclick = function () { UI.showScreen('table'); };

      var rb = $('btn-resume'); if (rb) rb.hidden = true;
      var rh = $('resume-hint'); if (rh) rh.hidden = true;
    } else {
      btn.hidden = true;
    }
  }

  function refreshResumeButton() {
    if (table) { refreshBackToGameButton(); return; }
    var btn = $('btn-resume'), hint = $('resume-hint');
    if (!btn) return;
    var s = loadSession();
    if (!s) { btn.hidden = true; if (hint) hint.hidden = true; return; }
    btn.hidden = false;
    if (hint) {
      hint.hidden = false;
      var when = '';
      try {
        var mins = Math.round((Date.now() - s.savedAt) / 60000);
        when = mins < 1 ? 'just now' : mins < 60 ? mins + 'm ago'
          : Math.round(mins / 60) < 24 ? Math.round(mins / 60) + 'h ago'
          : Math.round(mins / 1440) + 'd ago';
      } catch (e) { quiet(e); }
      var modeName = { cash: 'cash game', hu: 'heads-up', tourney: 'tournament' }[s.mode] || s.mode;
      hint.textContent = 'Hand #' + (s.handNo + 1) + ' · ' + modeName + ' · you had ' +
        UI.fmt(s.players[0].stack) + ' chips · saved ' + when;
    }
    btn.onclick = resumeSession;
  }

  try {
    window.__sessionIO = {
      save: saveSession, load: loadSession, clear: clearSession,
      saveable: sessionSaveable, resume: resumeSession, refresh: refreshResumeButton,
      key: SESSION_KEY
    };
  } catch (e) { quiet(e); }

  function openHandList() {
    replay = null;
    UI.renderHandList(loadHandRecords(), openReplay);
    UI.showScreen('hands');
  }

  UI.openHandList = openHandList;

  window.__openReplay = openReplay;
  function openReplay(id) {
    var rec = loadHandRecords().filter(function (r) { return r.id === id; })[0];
    if (!rec) return;
    replay = { rec: rec, idx: 0 };
    showReplay();
  }

  function showReplay() {
    if (!replay) return;
    showReplaySteps();
  }

  function showReplaySteps() {
    if (!replay) return;
    var total = replay.rec.timeline.length;
    replay.idx = Math.max(0, Math.min(replay.idx, total));
    UI.renderReplay(replay.rec, replay.idx);
    $('rp-back').onclick = openHandList;
    $('rp-story').onclick = showReplayStory;
    $('rp-start').onclick = function () { replay.idx = 0; showReplaySteps(); };
    $('rp-prev').onclick = function () { replay.idx--; showReplaySteps(); };
    $('rp-next').onclick = function () { replay.idx++; showReplaySteps(); };
    $('rp-end').onclick = function () { replay.idx = total; showReplaySteps(); };
    document.querySelectorAll('#replay-view [data-street]').forEach(function (b) {
      b.onclick = function () {
        replay.idx = frameIndexForStreet(replay.rec, b.dataset.street);
        showReplaySteps();
      };
    });
  }

  function showReplayStory() {
    if (!replay) return;
    UI.renderHandStory(replay.rec);
    $('rp-back').onclick = openHandList;
    $('rp-steps').onclick = showReplaySteps;
  }

  var pf = { scn: null, score: 0, total: 0 };

  function startPushFold() {
    pf.score = 0; pf.total = 0;
    UI.showScreen('pf');
    nextPFScenario();
  }
  function nextPFScenario() {

    var pool = allBots().filter(function (b) { return selectedBots.has(b.id); })
      .map(function (b) {
        return { id: b.id, name: NamePrefs.displayName(b), emoji: b.emoji, pushTier: b.pushTier };
      });
    pf.scn = newPushFoldScenario(pool);
    UI.renderPFScenario(pf.scn);
    $('pf-score').textContent = 'Score: ' + pf.score + ' / ' + pf.total;
  }
  function pfAnswer(action) {
    var fb = evaluatePushFold(pf.scn, action);
    pf.total++;
    if (fb.right) pf.score++;
    UI.renderPFFeedback(fb);
    $('pf-score').textContent = 'Score: ' + pf.score + ' / ' + pf.total;
  }

  function wire() {

    var THEME_KEY = 'ps_theme';
    function applyTheme(t) {
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem(THEME_KEY, t); } catch (e) { quiet(e); }
    }
    try {
      var savedTheme = localStorage.getItem(THEME_KEY);
      var osLight = window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: light)').matches;
      document.documentElement.dataset.theme =
        (savedTheme === 'light' || savedTheme === 'dark') ? savedTheme
          : (osLight ? 'light' : 'dark');
    } catch { document.documentElement.dataset.theme = 'dark'; }
    var themeBtn = $('theme-toggle');
    if (themeBtn) themeBtn.onclick = function () {
      applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
    };

    if (UI.setScreenListener) {
      UI.setScreenListener(function (name) {
        setAwayFromTable(name !== 'table' && name !== 'online');
        refreshBackToGameButton();
      });
    }
    var brandBtn = $('brand-home');
    if (brandBtn) brandBtn.onclick = function () { showSetup(); };
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      b.onclick = function () {
        var dest = b.dataset.nav;

        if (dest === 'setup') {
          if (table) UI.showScreen('table');
          else showSetup();
        }
        else if (dest === 'archetypes') { UI.renderArchetypes(loadCustomBots(), deleteCustom); UI.showScreen('archetypes'); }
        else if (dest === 'exploit') { renderExploit(); UI.showScreen('exploit'); }
        else if (dest === 'hands') { openHandList(); }
        else if (dest === 'stats') { UI.renderStats(); UI.showScreen('stats'); }
        else if (dest === 'learn') { UI.renderLearn(); UI.showScreen('learn'); }
        else if (dest === 'online') { setAwayFromTable(true); Online.show(); }
      };
    });

    var exploitLink = $('btn-exploit-link');
    if (exploitLink) exploitLink.onclick = function () { renderExploit(); UI.showScreen('exploit'); };

    var nfb = $('nav-feedback');
    if (nfb) nfb.onclick = function () { UI.openFeedbackModal(); };
    var fmc = $('feedback-modal-close');
    if (fmc) fmc.onclick = UI.closeFeedbackModal;
    var fmo = $('feedback-modal');
    if (fmo) fmo.addEventListener('click', function (e) { if (e.target === fmo) UI.closeFeedbackModal(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var m = $('feedback-modal');
        if (m && !m.hidden) UI.closeFeedbackModal();
      }
    });

    var cbs = document.getElementById('custom-bot-section');
    if (cbs && !PS_FLAGS.customBots) cbs.style.display = 'none';

    var fsb = $('fb-submit');
    if (fsb) fsb.onclick = UI.submitFeedback;

    var flagForMode = { hu: 'headsUpMode', pushfold: 'pushFoldTrainer' };
    document.querySelectorAll('.mode-card').forEach(function (c) {
      var flag = flagForMode[c.dataset.mode];
      if (flag) {
        if (!PS_FLAGS[flag]) return;
        c.hidden = false;
      }
      c.onclick = function () {
        document.querySelectorAll('.mode-card').forEach(function (x) { x.classList.remove('selected'); });
        c.classList.add('selected');
        var prev = mode;
        mode = c.dataset.mode;
        if (mode === 'hu' && prev !== 'hu') {

          preHuSelection = Array.from(selectedBots);
          var first = rosterOrderIds().filter(function (id) { return selectedBots.has(id); })[0] || 'lag';
          selectedBots = new Set([first]);
        } else if (prev === 'hu' && mode !== 'hu' && preHuSelection) {

          selectedBots = new Set(preHuSelection.filter(function (id) { return botById(id); }).slice(0, 7));
          if (!selectedBots.size) loadModeRoster();
          preHuSelection = null;
        } else if (prev !== 'hu' && mode !== 'hu' && prev !== mode) {

          try { localStorage.setItem('ps_roster_' + prev + '_v1', JSON.stringify(Array.from(selectedBots))); }
          catch (e) { quiet(e); }
          loadModeRoster();
        }

        pruneSelection();
        syncOppUI();
      };
    });
    $('btn-start').onclick = startGame;

    function syncQuickHint() {
      var q = $('quick-hint');
      if (!q) return;
      var modeName = { cash: 'cash game', hu: 'heads-up', tourney: 'tournament', pushfold: 'push/fold drills' }[mode] || 'cash game';
      if (mode === 'pushfold') { q.textContent = 'One tap: ' + modeName + '.'; return; }
      var n = selectedBots.size;
      var stack = Math.max(200, parseInt($('cfg-stack').value, 10) || 1000);
      var sb = Math.max(1, parseInt($('cfg-sb').value, 10) || 5);
      var bb = Math.max(sb + 1, parseInt($('cfg-bb').value, 10) || 10);
      q.textContent = 'One tap: ' + modeName + ' vs ' + (n === 1 ? '1 bot' : n + ' bots') +
        ', ' + stack + '-chip stacks, ' + sb + '/' + bb + ' blinds. Customize below if you like.';
    }
    var bq = $('btn-quick');
    if (bq) bq.onclick = function () { startGame(); };
    $('btn-leave').onclick = leaveToLobby;
    var sk = $('btn-skip');
    if (sk) sk.onclick = skipHand;
    var bh = $('btn-hands');
    if (bh) bh.onclick = function () { UI.openHandsModal(loadHandRecords()); };
    var hmc = $('hands-modal-close');
    if (hmc) hmc.onclick = UI.closeHandsModal;
    var hmo = $('hands-modal');
    if (hmo) hmo.addEventListener('click', function (e) { if (e.target === hmo) UI.closeHandsModal(); });
    $('btn-pf-leave').onclick = leaveToLobby;

    var EMOJI_CHOICES = ['🧑','👩','👨','🧔','👵','👴','🐶','🐱','🦊','🐼','🦁','🐯','🦄','🐸','👻','🤖','👽','🎃','😎','🤠','🥷','🧙','🦸','👑','💀','🔥','⚡','🌊','🍀','🎲'];
    var emojiSel = $('cfg-emoji');
    if (emojiSel) {
      var curEm = '🧑';
      try { curEm = localStorage.getItem('ps_player_emoji') || '🧑'; } catch (e) { quiet(e); }
      EMOJI_CHOICES.forEach(function (em) {
        var o = document.createElement('option');
        o.value = em; o.textContent = em;
        if (em === curEm) o.selected = true;
        emojiSel.appendChild(o);
      });
      emojiSel.addEventListener('change', function () {
        try { localStorage.setItem('ps_player_emoji', emojiSel.value); } catch (e) { quiet(e); }
      });
    }
    var unameInput = $('cfg-username');
    if (unameInput) {
      unameInput.value = NamePrefs.getUsername();
      unameInput.addEventListener('change', function () {
        NamePrefs.setUsername(unameInput.value);
        unameInput.value = NamePrefs.getUsername();
      });
    }

    function syncOppUI() {
      $('opp-count').textContent = selectedBots.size;
      UI.renderRoster(rosterBots(), selectedBots, maxOpp(), rosterHint, onRosterChange);
      syncQuickHint();
      syncTourneyHint();
      saveRoster();
    }

    function syncTourneyHint() {
      var el = $('tourney-blind-hint');
      if (!el) return;
      if (mode !== 'tourney') { el.style.display = 'none'; return; }
      var sb = Math.max(1, parseInt($('cfg-sb').value, 10) || 5);
      var bb = Math.max(2, parseInt($('cfg-bb').value, 10) || 10);
      var every = Math.max(2, parseInt($('cfg-blindint').value, 10) || 8);
      el.style.display = '';
      el.textContent = '🏆 Tournament: starts at ' + sb + '/' + bb +
        ', blinds go up every ' + every + ' hands.';
    }

    function onRosterChange() {
      $('opp-count').textContent = selectedBots.size;
      syncQuickHint();
      saveRoster();
    }

    function selectBot(id) {
      if (selectedBots.has(id)) return;
      if (selectedBots.size >= maxOpp()) {
        var ids = rosterOrderIds().filter(function (x) { return selectedBots.has(x); });
        selectedBots.delete(ids[ids.length - 1]);
      }
      selectedBots.add(id);
    }
    $('opp-minus').onclick = function () {
      if (mode === 'hu') return;
      if (selectedBots.size <= 1) { rosterHint('Pick at least 1 opponent'); return; }

      var ids = rosterOrderIds().filter(function (id) { return selectedBots.has(id); });
      selectedBots.delete(ids[ids.length - 1]);
      syncOppUI();
    };
    $('opp-plus').onclick = function () {
      if (mode === 'hu') return;
      if (selectedBots.size >= maxOpp()) { rosterHint('Only ' + maxOpp() + ' opponents for this mode'); return; }

      var id = rosterOrderIds().filter(function (x) { return !selectedBots.has(x); })[0];
      if (id) selectedBots.add(id);
      syncOppUI();
    };

    $('pf-shove').onclick = function () { pfAnswer(pf.scn.facingShove ? 'call' : 'shove'); };
    $('pf-fold').onclick = function () { pfAnswer('fold'); };
    $('pf-next').onclick = nextPFScenario;

    [['cust-loose', 'v-loose'], ['cust-aggr', 'v-aggr'], ['cust-bluff', 'v-bluff'], ['cust-stub', 'v-stub'],
     ['cust-tilt', 'v-tilt'], ['cust-rebuy', 'v-rebuy']]
      .forEach(function (pair) {
        $(pair[0]).oninput = function () { $(pair[1]).textContent = $(pair[0]).value; };
      });
    $('btn-add-custom').onclick = function () {
      var name = $('cust-name').value.trim() || 'My Bot';

      var low = name.toLowerCase();
      var taken = allBots().some(function (b) {
        var dn = (typeof UI !== 'undefined' && UI.dispName ? UI.dispName(b) : b.name) || '';
        return dn.trim().toLowerCase() === low;
      });
      if (taken) {
        var ne = $('cust-name');
        ne.classList.add('rename-dup');
        ne.setAttribute('aria-invalid', 'true');
        ne.title = 'That name is already taken — pick another';
        ne.focus();
        return;
      }
      var emoji = $('cust-emoji').value.trim() || '🤖';
      var a = customArchetype({
        name: name, emoji: emoji,
        desc: $('cust-desc').value.trim(),
        looseness: +$('cust-loose').value, aggression: +$('cust-aggr').value,
        bluff: +$('cust-bluff').value, stubborn: +$('cust-stub').value,
        tiltProne: +$('cust-tilt').value, rebuy: +$('cust-rebuy').value
      });
      var list = loadCustomBots();
      list.push(a);
      saveCustomBots(list);
      selectedBots.add(a.id);
      $('cust-name').value = ''; $('cust-desc').value = '';
      UI.renderArchetypes(list, deleteCustom);
      selectBot(a.id);
      syncOppUI();
    };

    $('btn-export').onclick = function () {
      var blob = new Blob([exportStatsJSON()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'poker-sparring-hands.json';
      a.click();
    };
    $('btn-reset-stats').onclick = function () {
      if (confirm('Reset all training stats?')) {
        clearStats();
        UI.renderStats();

        sessionStartChips = (table && table.players && table.players[0]) ? table.players[0].stack : 0;
        UI.setBankroll(0);
      }
    };

    UI.renderRoster(rosterBots(), selectedBots, maxOpp(), rosterHint);

    var oc0 = document.getElementById('opp-count');
    if (oc0) oc0.textContent = selectedBots.size;

    ['cfg-stack', 'cfg-sb', 'cfg-bb', 'cfg-blindint'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('input', function () { syncQuickHint(); syncTourneyHint(); });
    });
    syncQuickHint();
    refreshBankroll();
    var vv = $('app-version');
    if (vv) vv.textContent = 'v' + APP_VERSION + ' · offline · stats stay in this browser';

    var cu = $('btn-check-update');
    if (cu) cu.onclick = function () {
      cu.textContent = 'Checking…';
      fetch('version.txt?v=' + Date.now()).then(function (r) { return r.text(); }).then(function (t) {
        var v = (t || '').trim();
        if (v && v !== APP_VERSION) {
          if (confirm('New version ' + v + ' available (you have ' + APP_VERSION + '). Reload now?')) {

            fetch(window.location.pathname, { cache: 'reload' }).catch(function () {}).then(function () {
              window.location.href = updateReloadURL(window.location.pathname, v, window.location.hash);
            });
          }
        } else {
          cu.textContent = 'Up to date ✓';
          setTimeout(function () { cu.textContent = 'Check for updates'; }, 2000);
        }
      }).catch(function () {
        cu.textContent = 'Check failed';
        setTimeout(function () { cu.textContent = 'Check for updates'; }, 2000);
      });
    };
  }

  function deleteCustom(id) {
    saveCustomBots(loadCustomBots().filter(function (a) { return a.id !== id; }));
    selectedBots.delete(id);
    if (!selectedBots.size) selectedBots.add('lag');
    UI.renderArchetypes(loadCustomBots(), deleteCustom);
    UI.renderRoster(rosterBots(), selectedBots, maxOpp(), rosterHint, function () {
      var oc = document.getElementById('opp-count');
      if (oc) oc.textContent = selectedBots.size;
      saveRoster();
    });
    saveRoster();

    var s = loadSession();
    if (s && s.players.some(function (sp) {
      return !sp.isHero && !botById(sp.archetypeId);
    })) clearSession();
  }

  refreshResumeButton();
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(quiet);
    }
  } catch (e) { quiet(e); }
  document.addEventListener('pagehide', saveSession);

  document.addEventListener('DOMContentLoaded', wire);
})();
