// Component tests: node tests/component.test.js
// Renders real UI functions in jsdom and asserts on the DOM they produce.
// Requires the devDependency jsdom (npm install). Skips cleanly without it.
var path = require('path');
var fs = require('fs');

var pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; }
  else { fail++; console.log('FAIL: ' + name); }
}

var jsdom;
try { jsdom = require('jsdom'); }
catch {
  console.log('SKIP: jsdom not installed — run `npm install` for component tests.');
  process.exit(0);
}

var dom = new jsdom.JSDOM('<!DOCTYPE html><html><body>' +
  '<div id="pf-actions"></div><div id="pf-feedback" hidden></div>' +
  '<button id="pf-next" hidden></button>' +
  '<div id="stat-cards"></div><div id="arch-table"></div><div id="history-list"></div>' +
  '<canvas id="sparkline" width="640" height="160"></canvas>' +
  '<div id="glossary"></div><div id="leak-list"></div><div id="bot-roster"></div>' +
  '<div id="book-list"></div><div id="site-list"></div>' +
  '<div id="preset-list"></div><div id="custom-list"></div>' +
  '<div id="hand-list"></div><div id="replay-view" hidden></div>' +
  '<div id="pot-display"></div><div id="community"></div><div id="street-label"></div><div id="seats"></div>' +
  '<div id="hero-cards"></div><div id="hero-info"></div>' +
  '</body></html>');

global.window = dom.window;
global.document = dom.window.document;
dom.window.scrollTo = function () {};

// Canvas is not implemented in jsdom: absorb all 2d calls.
function nullCtx() {
  return new Proxy({}, {
    get: function (t, k) { return function () {}; },
    set: function () { return true; }
  });
}
dom.window.HTMLCanvasElement.prototype.getContext = function () { return nullCtx(); };

// In-memory localStorage for stats.js.
var mem = {};
global.localStorage = {
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
  setItem: function (k, v) { mem[k] = String(v); },
  removeItem: function (k) { delete mem[k]; }
};

// ui.js speaks in globals in the browser; mirror that here.
var cards = require(path.join(__dirname, '..', 'js', 'cards.js'));
var stats = require(path.join(__dirname, '..', 'js', 'stats.js'));
var bots = require(path.join(__dirname, '..', 'js', 'bots.js'));
var replay = require(path.join(__dirname, '..', 'js', 'replay.js'));
global.ARCHETYPES = bots.ARCHETYPES;
global.loadStats = stats.loadStats;
global.derivedStats = stats.derivedStats;
global.rankChar = cards.rankChar;
global.rankName = cards.rankName;
global.SUIT_NAMES = cards.SUIT_NAMES;
global.isRed = cards.isRed;
global.SUITS = cards.SUITS;
global.replayState = replay.replayState;
global.frameIndexForStreet = replay.frameIndexForStreet;
global.loadHandRecords = replay.loadHandRecords;

var src = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
eval(src); // exposes `var UI` in this module scope
if (typeof UI === 'undefined') { console.log('FAIL: UI did not load'); process.exit(1); }

// ---------- escaping ----------
(function () {
  var evil = '<img src=x onerror=alert(1)>';
  var out = UI.escapeHtml(evil);
  ok(out.indexOf('<') === -1 && out.indexOf('&lt;') !== -1, 'escapeHtml neutralizes tags');
  ok(UI.escapeHtml(null) === '' && UI.escapeHtml(undefined) === '', 'escapeHtml handles null/undefined');

  // Custom-bot emoji goes through innerHTML: must be escaped (stored XSS guard).
  UI.renderRoster(
    [{ id: 'evil', name: 'Evil', emoji: evil, tagline: 'x' }],
    new Set(['evil'])
  );
  var html = document.getElementById('bot-roster').innerHTML;
  ok(html.indexOf('<img src=x') === -1, 'roster emoji is escaped');
  ok(html.indexOf('&lt;img') !== -1, 'escaped emoji present in roster');

  UI.renderArchetypes(
    [{ id: 'c1', name: 'Bad', emoji: '<svg onload=x>', tagline: '', desc: '', custom: true }],
    function () {}
  );
  var chtml = document.getElementById('custom-list').innerHTML;
  ok(chtml.indexOf('<svg') === -1, 'custom archetype card escapes emoji');
})();

// ---------- tournament-only bots carry a tag; cash bots do not ----------
(function () {
  UI.renderArchetypes([], null);
  var cards = document.querySelectorAll('#preset-list .arch-card');
  var byName = {};
  Array.prototype.forEach.call(cards, function (c) {
    var n = c.querySelector('.aname');
    if (n) byName[n.textContent.trim()] = c.textContent;
  });
  ['Pro', 'Nit', 'Bully', 'Gambler'].forEach(function (name) {
    ok(byName[name] && byName[name].indexOf('Tournament only') !== -1,
      name + ' card carries a Tournament only tag (v1.8.296)');
  });
  ['Shark', 'Station', 'Maniac', 'Rock'].forEach(function (name) {
    ok(byName[name] && byName[name].indexOf('Tournament only') === -1,
      name + ' card carries no Tournament only tag');
  });
})();

// ---------- push/fold feedback renders exactly once ----------
(function () {
  UI.renderPFFeedback({ right: true, explain: 'Great call.' });
  var box = document.getElementById('pf-feedback');
  ok(box.hidden === false, 'feedback shown');
  ok(box.querySelectorAll('.verdict').length === 1, 'exactly one verdict element (no duplicate feedback)');
  ok(box.className.indexOf('correct') !== -1, 'correct styling applied');
  ok(document.getElementById('pf-actions').style.display === 'none', 'actions hidden after answer');
  ok(document.getElementById('pf-next').hidden === false, 'next button revealed');

  UI.renderPFFeedback({ right: false, explain: 'Too loose.' });
  ok(box.querySelectorAll('.verdict').length === 1, 'still exactly one verdict on second render');
  ok(box.className.indexOf('wrong') !== -1, 'wrong styling applied');
})();

// ---------- learn screen: glossary as collapsed accordions ----------
(function () {
  UI.renderLearn();
  var terms = document.querySelectorAll('#glossary details.gloss-card');
  ok(terms.length === 37, '37 glossary accordions rendered, got ' + terms.length);
  var allClosed = Array.prototype.every.call(terms, function (d) { return !d.open; });
  ok(allClosed, 'glossary terms start collapsed (less text at once)');
  var first = terms[0].querySelector('summary.gloss-term');
  ok(first && first.textContent.length > 0, 'glossary summary shows the term');
  var byTerm = {};
  Array.prototype.forEach.call(terms, function (d) {
    var s = d.querySelector('summary.gloss-term');
    if (s) byTerm[s.textContent.trim()] = d.textContent;
  });
  ok(byTerm['Draw'] && byTerm['Draw'].indexOf('about 35%') !== -1, 'Draw glossary gives the real flush-draw number (v1.8.232)');
  ok(byTerm['Push/Fold'] && byTerm['Push/Fold'].indexOf('under ~12 big blinds') !== -1,
    'Push/Fold glossary matches the 12bb the coach and README use (v1.8.296)');
  ok(byTerm['Push/Fold'] && byTerm['Push/Fold'].indexOf('13 big blinds') === -1,
    'Push/Fold glossary no longer says 13bb');
  ok(byTerm['Draw'] && byTerm['Draw'].indexOf('often favorites') === -1, 'Draw glossary no longer calls strong draws favorites (v1.8.232)');
  ok(byTerm['Limp / Limper'] && byTerm['Limp / Limper'].indexOf('does it a lot') === -1, 'Limp glossary drops the awkward phrasing (v1.8.232)');
  ok(document.querySelectorAll('#book-list .book-card').length === 3, '3 book cards');
  var links = document.querySelectorAll('#book-list .book-card');
  var extOk = Array.prototype.every.call(links, function (a) {
    return a.target === '_blank' && a.rel === 'noopener';
  });
  ok(extOk, 'external links open safely (target=_blank, rel=noopener)');
})();

// ---------- stats: bb/100 hidden until 20+ hands ----------
(function () {
  mem = {}; // reset storage
  UI.renderStats();
  var vals = {};
  document.querySelectorAll('#stat-cards .stat-card').forEach(function (el) {
    vals[el.querySelector('.sk').textContent.replace('ⓘ', '')] = el.querySelector('.sv').textContent;
  });
  ok(vals['bb / 100'] === '—', 'bb/100 shows dash below 20 hands, got "' + vals['bb / 100'] + '"');
  ok(vals['Hands'] === '0', 'hands starts at 0');
  ok(vals['Win %'] === '—', 'Win % shows dash with no hands, got "' + vals['Win %'] + '"');
  ok(vals['VPIP %'] === '—', 'VPIP shows dash with no hands, got "' + vals['VPIP %'] + '"');
  ok(vals['PFR %'] === '—', 'PFR shows dash with no hands, got "' + vals['PFR %'] + '"');
  ok(vals['Aggr. factor'] === '—', 'Aggression shows dash with no hands, got "' + vals['Aggr. factor'] + '"');
  ok(vals['Biggest pot'] === '—', 'Biggest pot shows dash with no hands, got "' + vals['Biggest pot'] + '"');

  // Record 25 hands, then the rate appears.
  for (var i = 0; i < 25; i++) {
    stats.recordHand({
      mode: 'cash', bb: 10, heroHole: [], community: [], profitChips: 20,
      wonHand: true, vpip: true, pfr: false, postBet: 0, postCall: 0,
      opponents: [], heroStackBB: 100, potBB: 5, resultText: ''
    });
  }
  UI.renderStats();
  var vals2 = {};
  document.querySelectorAll('#stat-cards .stat-card').forEach(function (el) {
    vals2[el.querySelector('.sk').textContent.replace('ⓘ', '')] = el.querySelector('.sv').textContent;
  });
  ok(vals2['Hands'] === '25', '25 hands recorded');
  ok(vals2['bb / 100'] !== '—' && parseFloat(vals2['bb / 100']) === 200,
    'bb/100 appears at 25 hands, got "' + vals2['bb / 100'] + '"');
})();

// ---------- leak tracker empty + populated states ----------
(function () {
  mem = {};
  UI.renderStats();
  var empty = document.getElementById('leak-list').textContent;
  ok(empty.indexOf('No leaks') !== -1, 'leak tracker empty state');

  stats.recordLeak({
    hand: 7, hole: 'As Ks', street: 'flop', type: 'bad-chase',
    title: 'Chasing without the odds', spot: 'Called 100', why: 'Math says no.'
  });
  UI.renderStats();
  var cards = document.querySelectorAll('#leak-list .leak-card');
  ok(cards.length === 1, 'one leak card rendered');
  var why = cards[0].querySelector('details.leak-why');
  ok(why && !why.open, 'leak explanation collapsed behind <details>');
  ok(document.querySelector('#leak-list .leak-chip').textContent.indexOf('×1') !== -1,
    'leak summary chip counts by type');
})();

// ---------- leak cards link to their hand in the replayer ----------
(function () {
  mem = {};
  replay.saveHandRecord({
    v: 1, id: 'h7-abc', handNo: 7, date: '2026-10-04T12:00:00.000Z', mode: 'cash',
    sb: 5, bb: 10, ante: 0, button: 1,
    players: [
      { name: 'You', emoji: '🧑', isHero: true, stack: 1000 },
      { name: 'The Rock', emoji: '🪨', isHero: false, stack: 1000 }
    ],
    heroHole: [{ r: 14, s: 0 }, { r: 13, s: 0 }],
    timeline: [],
    heroNet: 0, heroNetBB: 0, result: ''
  });
  stats.recordLeak({
    hand: 8, hole: 'Qd Jd', street: 'turn', type: 'missed-value',
    title: 'Missed value bet', spot: 'Checked a monster', why: 'Bet it.'
  });
  stats.recordLeak({
    hand: 7, hole: 'As Ks', street: 'flop', type: 'bad-chase',
    title: 'Chasing without the odds', spot: 'Called 100', why: 'Math says no.'
  });
  var opened = null;
  dom.window.__openReplay = function (id) { opened = id; };
  UI.renderStats();
  var cards = document.querySelectorAll('#leak-list .leak-card');
  ok(cards.length === 2, 'two leak cards rendered');
  var btn7 = cards[0].querySelector('.leak-replay');
  ok(btn7 && btn7.dataset.rec === 'h7-abc',
    'leak for hand 7 renders a replay button for its saved record');
  btn7.click();
  ok(opened === 'h7-abc', 'replay button opens the replayer at hand 7');
  ok(!cards[1].querySelector('.leak-replay'),
    'leak for hand 8 (no saved record) renders no replay button');
})();

// ---------- hand history list + replayer ----------
(function () {
  function C(r, s) { return { r: r, s: s }; }
  var rec = {
    v: 1, id: 'h7-abc', handNo: 7, date: '2026-10-04T12:00:00.000Z', mode: 'cash',
    sb: 5, bb: 10, ante: 0, button: 1,
    players: [
      { name: 'You', emoji: '🧑', isHero: true, stack: 1000 },
      { name: 'The Rock', emoji: '🪨', isHero: false, stack: 1000 }
    ],
    heroHole: [C(14, 0), C(13, 0)],
    timeline: [
      { t: 'action', street: 'preflop', player: 0, name: 'You', emoji: '🧑', action: 'sb', amount: 5, pot: 5 },
      { t: 'action', street: 'preflop', player: 1, name: 'The Rock', emoji: '🪨', action: 'bb', amount: 10, pot: 15 },
      { t: 'action', street: 'preflop', player: 0, name: 'You', emoji: '🧑', action: 'raise', amount: 40, bet: 40, pot: 50 },
      { t: 'action', street: 'preflop', player: 1, name: 'The Rock', emoji: '🪨', action: 'call', amount: 30, bet: 40, pot: 80 },
      { t: 'street', street: 'flop', community: [C(2, 2), C(7, 1), C(11, 0)], pot: 80 },
      { t: 'end', pot: 80, community: [C(2, 2), C(7, 1), C(11, 0)],
        winners: [{ names: ['You'], amount: 80, hand: 'Pair of Kings', uncalled: false, byFold: false, potIndex: 0 }] }
    ],
    heroNet: 40, heroNetBB: 4, result: 'You win 80 (Pair of Kings)'
  };

  // list
  var opened = null;
  UI.renderHandList([rec], function (id) { opened = id; });
  var rows = document.querySelectorAll('#hand-list .hrow');
  ok(rows.length === 1, 'hand list renders one row');
  ok(rows[0].querySelector('.hnum').textContent === 'Hand #7', 'row shows hand number');
  ok(rows[0].querySelector('.hres').classList.contains('pos'), 'positive net styled pos');
  ok(rows[0].querySelectorAll('.hcards .card').length === 2, 'hero hole cards rendered in row');
  rows[0].querySelector('.rp-open').click();
  ok(opened === 'h7-abc', 'replay button opens record by id');
  UI.renderHandList([], function () {});
  ok(document.getElementById('hand-list').textContent.indexOf('No saved hands') !== -1, 'empty list state');

  // viewer: start
  UI.renderReplay(rec, 0);
  ok(document.querySelectorAll('#replay-view .rp-community .card').length === 0, 'no community cards at frame 0');
  ok(document.getElementById('rp-prev').disabled, 'prev disabled at start');
  ok(!document.getElementById('rp-next').disabled, 'next enabled at start');
  ok(document.getElementById('rp-back'), 'back button present');
  ok(document.getElementById('rp-street-flop').dataset.street === 'flop', 'street jump button carries street');

  // viewer: mid-hand
  UI.renderReplay(rec, 2);
  ok(document.querySelectorAll('#replay-view .rp-act').length === 2, 'two actions shown at frame 2');
  ok(document.getElementById('replay-view').textContent.indexOf('Pot:') !== -1, 'pot shown in viewer');

  // viewer: flop dealt
  UI.renderReplay(rec, 5);
  ok(document.querySelectorAll('#replay-view .rp-community .card').length === 3, 'three flop cards shown after street frame');
  ok(document.getElementById('replay-view').textContent.indexOf('Flop') !== -1, 'street label shows Flop');

  // viewer: end
  UI.renderReplay(rec, 6);
  ok(document.getElementById('rp-next').disabled && document.getElementById('rp-end').disabled,
    'next/end disabled at final frame');
  ok(!document.getElementById('rp-prev').disabled, 'prev enabled at final frame');
  var res = document.querySelector('#replay-view .rp-result');
  ok(res && res.textContent.indexOf('You win') !== -1, 'result shown at end');
  ok(document.querySelector('#replay-view .rp-progress').textContent === 'Step 6 of 6', 'progress text');

  // XSS: hostile name inside the timeline must render escaped
  var evil = JSON.parse(JSON.stringify(rec));
  evil.timeline[2].name = '<img src=x onerror=alert(1)>';
  UI.renderReplay(evil, 3);
  var rvHtml = document.getElementById('replay-view').innerHTML;
  ok(rvHtml.indexOf('<img src=x') === -1, 'replay action names escaped');
  ok(rvHtml.indexOf('&lt;img') !== -1, 'escaped name present as text');

  // Chip deltas, not BB: the hand-list row must show +40 chips, not "+4 bb".
  UI.renderHandList([rec], function () {});
  var hres = document.querySelector('#hand-list .hres');
  ok(hres && hres.textContent === '+40', 'hand list shows chip delta "+40", got "' + (hres && hres.textContent) + '"');
})();

// ---------- chip amounts instead of BB in stats/history ----------
(function () {
  mem = {}; // reset storage
  stats.recordHand({
    mode: 'cash', bb: 10, heroHole: [], community: [], profitChips: 125,
    wonHand: true, vpip: true, pfr: false, postBet: 0, postCall: 0,
    opponents: [{ id: 'shark', name: 'Shark', emoji: '🦈' }],
    heroStackBB: 100, potBB: 12.5, resultText: 'Won 125'
  });
  UI.renderStats();
  var rows = document.querySelectorAll('#history-list .hist-row');
  ok(rows.length === 1, 'one history row recorded');
  var delta = rows[0].querySelector('.pos, .neg');
  ok(delta && delta.textContent === '+125',
    'history row shows chip delta "+125", got "' + (delta && delta.textContent) + '"');
  var arch = document.getElementById('arch-table').textContent;
  // v1.8.81: singular "1 hand" (was "1 hands") — grammar fix.
  ok(arch.indexOf('1 hand · won 1 (100%)') !== -1,
    'per-archetype row shows hands/won/win% (no misleading split profit), got "' + arch.trim().slice(0, 80) + '"');
  var vals = {};
  document.querySelectorAll('#stat-cards .stat-card').forEach(function (el) {
    vals[el.querySelector('.sk').textContent.replace('ⓘ', '')] = el.querySelector('.sv').textContent;
  });
  ok(vals['Biggest pot'] === '125', 'biggest pot shows chips, got "' + vals['Biggest pot'] + '"');

  // Legacy records without chip fields fall back to BB text instead of NaN.
  mem['ps_stats_v1'] = JSON.stringify({
    hands: 1, won: 0, profitBB: -2, vpipHands: 1, vpip: 0, pfr: 0, postBet: 0, postCall: 0,
    biggestPotBB: 10, perArchetype: { shark: { hands: 1, won: 0, profitBB: -2, name: 'Shark', emoji: '🦈' } },
    history: [{ n: 1, hole: [], board: 0, profitBB: -2, won: false, mode: 'cash', result: '' }]
  });
  UI.renderStats();
  var legacy = document.querySelector('#history-list .hist-row .neg');
  ok(legacy && legacy.textContent === '-2 bb', 'legacy history falls back to bb, got "' + (legacy && legacy.textContent) + '"');
})();

// ---------- history: a 5-card board is a river, not a turn (v1.8.225) ----------
(function () {
  mem = {};
  stats.recordHand({
    mode: 'cash', bb: 10, heroHole: [], community: [{ r: 14, s: 0 }, { r: 13, s: 1 }, { r: 12, s: 2 }, { r: 11, s: 3 }, { r: 10, s: 0 }],
    profitChips: 0, wonHand: false, vpip: false, pfr: false, postBet: 0, postCall: 0,
    opponents: [], heroStackBB: 100, potBB: 5, resultText: ''
  });
  UI.renderStats();
  var meta = document.querySelector('#history-list .hist-row .hist-meta');
  ok(meta && meta.textContent.indexOf('saw river') !== -1, '5-card board reads as a river, got "' + (meta && meta.textContent) + '"');
})();

// ---------- hand story view ----------
(function () {
  function C(r, s) { return { r: r, s: s }; }
  var rec = {
    id: 'story1', handNo: 3, date: new Date().toISOString(), mode: 'cash', sb: 5, bb: 10,
    heroHole: [C(14, 0), C(13, 1)],
    timeline: [
      { t: 'action', street: 'preflop', player: 0, name: 'You', emoji: '🧑', action: 'sb', amount: 5, pot: 5 },
      { t: 'action', street: 'preflop', player: 1, name: 'Maniac', emoji: '🤪', action: 'bb', amount: 10, pot: 15 },
      { t: 'action', street: 'preflop', player: 0, name: 'You', emoji: '🧑', action: 'call', amount: 5, bet: 10, pot: 20 },
      { t: 'street', street: 'flop', community: [C(2, 2), C(7, 1), C(11, 0)], pot: 20 },
      { t: 'action', street: 'flop', player: 0, name: 'You', emoji: '🧑', action: 'check', pot: 20 },
      { t: 'action', street: 'flop', player: 1, name: 'Maniac', emoji: '🤪', action: 'fold', pot: 20 },
      { t: 'end', pot: 20, community: [C(2, 2), C(7, 1), C(11, 0)],
        winners: [{ names: ['You'], amount: 20, hand: null, uncalled: false, byFold: true, potIndex: 0 }] }
    ],
    heroNet: 10, heroNetBB: 1
  };
  UI.renderHandStory(rec);
  var view = document.getElementById('replay-view');
  ok(!view.hidden, 'story view visible');
  ok(document.getElementById('rp-back'), 'story has back button');
  ok(document.getElementById('rp-steps'), 'story has step-through toggle');
  var secs = view.querySelectorAll('.rp-story-sec');
  ok(secs.length === 2, 'two street sections, got ' + secs.length);
  ok(secs[0].textContent.indexOf('Pre-flop') !== -1, 'first section is pre-flop');
  ok(secs[1].textContent.indexOf('Flop') !== -1, 'second section is flop');
  ok(view.textContent.indexOf('posts small blind 5') !== -1, 'blind action narrated');
  ok(view.textContent.indexOf('Maniac 🤪 folds') !== -1 || view.textContent.indexOf('folds') !== -1, 'fold narrated');
  ok(view.textContent.indexOf('A♠') !== -1 && view.textContent.indexOf('K♥') !== -1, 'hero hole cards shown');
  var net = view.querySelector('.rp-story-net');
  ok(net && net.textContent.indexOf('+10') !== -1, 'story shows hero net +10, got "' + (net && net.textContent) + '"');
  // hostile names stay escaped in story view
  var evil = JSON.parse(JSON.stringify(rec));
  evil.timeline[1].name = '<script>alert(1)</script>';
  UI.renderHandStory(evil);
  ok(document.getElementById('replay-view').innerHTML.indexOf('<script>') === -1, 'story escapes hostile names');
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

// ---------- audit-driven UI fixes ----------
// Cards must announce themselves to screen readers; the new one-tap start,
// skip, turn-status, and last-result elements must exist in the markup.
(function () {
  ok(UI.cardEl({ r: 14, s: 0 }, true).getAttribute('aria-label') === 'Ace of spades',
    'card aria-label: Ace of spades');
  ok(UI.cardEl({ r: 11, s: 1 }, true).getAttribute('aria-label') === 'Jack of hearts',
    'card aria-label: Jack of hearts');
  ok(UI.cardEl({ r: 9, s: 2 }, true).getAttribute('aria-label') === 'Nine of diamonds',
    'card aria-label: Nine of diamonds');
  ok(UI.cardBackEl(true).getAttribute('aria-label') === 'Face-down card',
    'card back aria-label');

  var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  ['btn-quick', 'btn-skip', 'turn-status', 'last-result'].forEach(function (id) {
    ok(html.indexOf('id="' + id + '"') !== -1, 'index.html contains #' + id);
  });
  ok(/id="bet-slider"[^>]*aria-label="Raise amount"/.test(html), 'raise slider has accessible name');
  ok(/id="bet-slider"[^>]*max="1000"/.test(html), 'raise slider spans 0..1000 (matches the JS math)');
  ok(/id="bet-amount"[^>]*inputmode="numeric"/.test(html), 'bet amount is a typeable numeric field');
})();

// ---------- update-toast removal + bet-amount readability (v1.8.44) ----------
// The "New version available" toast was unreliable and removed; the footer
// "Check for updates" button (updateReloadURL) is the single update path.
// The typeable bet amount must declare a fixed light color: the bet panel is
// always dark (#1a2230) while light-theme --gold is dark bronze (unreadable).
(function () {
  var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  ok(html.indexOf('update-check.js') === -1, 'index.html no longer loads update-check.js');
  ok(html.indexOf('update-toast') === -1, 'index.html has no update-toast markup');
  ok(!fs.existsSync(path.join(__dirname, '..', 'js', 'update-check.js')), 'js/update-check.js is deleted');

  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  // No live toast rules — only the retired comment may mention update-toast.
  var toastRules = css.match(/\.update-toast[\s\.\{:]/g) || [];
  ok(toastRules.length === 0, 'no live .update-toast CSS rules remain');

  // input.bet-amount must set an explicit light color for the dark panel.
  var m = css.match(/input\.bet-amount\s*\{[^}]*\}/);
  ok(!!m, 'input.bet-amount has a dedicated CSS rule');
  var colorMatch = m && m[0].match(/color\s*:\s*(#[0-9a-fA-F]{3,6})/);
  ok(!!colorMatch, 'input.bet-amount declares an explicit hex color');
  // Light enough to read on #1a2230: relative luminance above 0.4.
  var hex = colorMatch[1].replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join('');
  var r = parseInt(hex.slice(0, 2), 16) / 255, g = parseInt(hex.slice(2, 4), 16) / 255,
      b = parseInt(hex.slice(4, 6), 16) / 255;
  function lin(c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  var lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  ok(lum > 0.4, 'input.bet-amount color is light enough for the dark panel');

  // The footer update path must still be wired: button in index.html, handler
  // in js/app.js routes through updateReloadURL (not location.reload).
  ok(html.indexOf('id="btn-check-update"') !== -1, 'footer check-for-updates button still exists');
  var appSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  ok(/btn-check-update[\s\S]{0,2000}updateReloadURL/.test(appSrc), 'footer button handler routes through updateReloadURL');
})();

// ---------- smooth table fx ----------
// Cards must be diff-synced (same DOM nodes across renders) so the deal
// animation only plays for newly dealt cards — never a full-table flash.
(function () {
  function fakeTable() {
    return {
      players: [
        { isHero: true, name: 'You', stack: 990, bet: 10, folded: false, sittingOut: false,
          hole: [{ r: 14, s: 0 }, { r: 13, s: 1 }] },
        { isHero: false, name: 'Bot', archetype: { emoji: '🤖' }, stack: 1000, bet: 0,
          folded: false, sittingOut: false, hole: [{ r: 2, s: 2 }, { r: 7, s: 3 }] }
      ],
      community: [], street: 'preflop', acting: 1, button: 0, handOver: false,
      potTotal: function () { return 10; }
    };
  }
  var d = dom.window.document;
  UI.buildSeats();
  var t = fakeTable();
  UI.renderTable(t, {});
  // Fixed 8-seat layout: always 8 seats, 6 empty with 2 players.
  ok(d.querySelectorAll('#seats .seat').length === 8, 'buildSeats creates 8 seats');
  ok(d.querySelectorAll('#seats .seat.empty').length === 6, '6 empty seats with 2 players');
  ok(d.querySelector('#seat-5 .pname').textContent === 'Open', 'empty seat shows Open placeholder');
  var heroCards1 = Array.prototype.slice.call(d.querySelector('#hero-cards').children);
  var botCards1 = Array.prototype.slice.call(d.querySelector('#seat-1 .pcards').children);
  ok(heroCards1.length === 2, 'hero cards rendered in #hero-cards strip');
  ok(!!heroCards1[0].querySelector('.crank'), 'hero cards are face-up in strip');
  ok(botCards1.length === 0, 'opponent seat is cardless mid-hand');
  ok(!d.querySelector('#seat-1').classList.contains('cards-up'), 'no cards-up class mid-hand');

  // Re-render with identical state: the SAME nodes must survive (no rebuild).
  UI.renderTable(t, {});
  var heroCards2 = Array.prototype.slice.call(d.querySelector('#hero-cards').children);
  ok(heroCards2[0] === heroCards1[0] && heroCards2[1] === heroCards1[1], 'hero cards not rebuilt on re-render');

  // Bot reveal (opts.revealed): cards expand inline in the seat.
  UI.renderTable(t, { revealed: { 1: true } });
  var botCards2 = Array.prototype.slice.call(d.querySelector('#seat-1 .pcards').children);
  ok(botCards2.length === 2, 'revealed bot shows 2 cards in seat overlay');
  ok(!!botCards2[0].querySelector('.crank'), 'revealed bot cards are face-up');
  ok(d.querySelector('#seat-1').classList.contains('cards-up'), 'cards-up class on reveal');

  // Flop: 3 new community cards appear; a second render keeps them stable.
  t.community = [{ r: 14, s: 2 }, { r: 8, s: 2 }, { r: 6, s: 3 }];
  t.street = 'flop';
  UI.renderTable(t, {});
  var flop1 = Array.prototype.slice.call(d.querySelector('#community').children);
  ok(flop1.length === 3, 'flop dealt (3 community cards)');
  UI.renderTable(t, {});
  var flop2 = Array.prototype.slice.call(d.querySelector('#community').children);
  ok(flop2[0] === flop1[0] && flop2[2] === flop1[2], 'community cards stable across renders');
  // Turn: only the 4th card is new; the flop trio is untouched.
  t.community.push({ r: 2, s: 1 }); t.street = 'turn';
  UI.renderTable(t, {});
  var turn = Array.prototype.slice.call(d.querySelector('#community').children);
  ok(turn.length === 4 && turn[0] === flop1[0] && turn[2] === flop1[2], 'turn adds one card, flop untouched');

  // Fold: opponent seat stays cardless (never rendered mid-hand).
  t.players[1].folded = true;
  UI.renderTable(t, {});
  ok(d.querySelector('#seat-1 .pcards').children.length === 0, 'folded opponent stays cardless mid-hand');
  ok(d.querySelector('#seat-1').classList.contains('folded'), 'folded opponent seat marked folded');

  // Hand end without a showdown reveal: folded hands stay mucked (v1.8.223).
  UI.renderTable(t, { handEnd: true });
  ok(d.querySelector('#seat-1 .pcards').children.length === 0, 'fold-win hand end keeps folded cards mucked');
  ok(!d.querySelector('#seat-1').classList.contains('cards-up'), 'no cards-up class on a mucked hand end');

  // Hand end WITH a showdown reveal: only the revealed seat shows cards.
  UI.renderTable(t, { handEnd: true, revealed: { 1: true } });
  ok(d.querySelector('#seat-1 .pcards').children.length === 2, 'showdown hand end reveals the shown-down seat');
  ok(d.querySelector('#seat-1').classList.contains('cards-up'), 'cards-up class on a revealed hand end');
  UI.renderTable(t, {});

  // Folded hero keeps seeing own cards in the strip.
  t.players[0].folded = true;
  UI.renderTable(t, {});
  ok(d.querySelectorAll('#hero-cards .card').length === 2, 'folded hero keeps own cards in strip');
  ok(d.querySelector('#seat-0').classList.contains('folded'), 'folded hero seat marked folded');
  t.players[0].folded = false;

  // Action badge pops when the action text changes.
  UI.renderTable(t, { lastActions: { 0: 'bets 20' } });
  var pact = d.querySelector('#seat-0 .pact');
  ok(pact.textContent === 'bets 20' && pact.classList.contains('pop'), 'action badge pops on new action');
  var clsBefore = pact.className;
  UI.renderTable(t, { lastActions: { 0: 'bets 20' } });
  ok(pact.className === clsBefore, 'same action leaves badge untouched (no re-pop)');

  // Chip fly: a chip element arcs from seat to pot (mocked geometry).
  var seat0 = d.querySelector('#seat-0'), pot = d.querySelector('#pot-display');
  seat0.getBoundingClientRect = function () { return { left: 100, top: 400, width: 80, height: 60 }; };
  pot.getBoundingClientRect = function () { return { left: 400, top: 200, width: 120, height: 30 }; };
  UI.chipFly(0);
  ok(!!d.querySelector('.chip-fly'), 'chip-fly element spawned');
  UI.resetTableFx();
  ok(!d.querySelector('.chip-fly'), 'resetTableFx clears stray chips');
})();

// (update-check.js retired in v1.8.44 — the footer "Check for updates" button,
// via updateReloadURL, is the reliable update path. Its tests live in
// tests/update-flow.test.js.)

// ---------- mobile bet panel + tab bar (v1.8.45) ----------
// The raise panel must be a fully-visible fixed dialog on phones: the old
// top:50%-of-controls placement slid under the tab bar (z-index 100),
// hiding Confirm/Cancel with no way out. The tab bar height and the
// hero-bar offset share one variable so no gap/overlap seam shows.
(function () {
  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  // Find the mobile bet-panel rule (the last #screen-table .bet-panel block).
  var blocks = css.match(/#screen-table \.bet-panel\s*\{[^}]*\}/g) || [];
  var mobile = blocks[blocks.length - 1] || '';
  ok(/position:\s*fixed/.test(mobile), 'mobile bet panel is position:fixed');
  ok(/top:\s*36%/.test(mobile), 'mobile bet panel floats on the felt (top 36%)');
  ok(/z-index:\s*150/.test(mobile), 'mobile bet panel sits above the tab bar (z-index 150)');
  ok(/width:\s*min\(340px,\s*92vw\)/.test(mobile), 'mobile bet panel fits narrow screens');
  ok(/max-height:\s*52dvh/.test(mobile), 'mobile bet panel never exceeds the viewport');
  // One shared tab-bar height: hero-bar offset and tab bar height match.
  ok(/--m-tabbar:\s*calc\(58px \+ env\(safe-area-inset-bottom/.test(css),
    '--m-tabbar accounts for the iPhone home-indicator area');
  ok(/\.mobile-tabs\s*\{[^}]*height:\s*var\(--m-tabbar\)/.test(css),
    'tab bar uses the shared height');
  ok(/#screen-table \.hero-bar\s*\{[^}]*bottom:\s*var\(--m-tabbar\)/.test(css),
    'hero bar offset matches the tab bar height (no gap seam)');
})();

// ---------- bet panel Confirm keeps its gold, light theme keeps its gold ring (v1.8.226) ----------
// The dark bet-panel flattening must apply to the quick-chip buttons only —
// Confirm is .ctl.primary (gold) and Cancel is .ctl.ghost (neutral). Light
// theme: folded seats dim to 0.6 (readable) and the winner ring stays gold.
(function () {
  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  var chipBtn = (css.match(/\.bet-panel \.chip-btn\s*\{[^}]*\}/g) || [])[0] || '';
  ok(/background:\s*rgba\(255,255,255,0\.08\)/.test(chipBtn), 'chip buttons keep the dark panel treatment');
  ok(!/\.bet-panel button\s*\{/.test(css), 'no blanket .bet-panel button rule flattens Confirm/Cancel');
  var lightFolded = (css.match(/\[data-theme="light"\] #screen-table \.seat\.folded\s*\{[^}]*\}/g) || [])[0] || '';
  ok(/opacity:\s*0\.6/.test(lightFolded), 'light-theme folded seats dim to 0.6, got "' + lightFolded.slice(0, 60) + '"');
  var lightWinner = (css.match(/\[data-theme="light"\] \.seat\.winner\s*\{[^}]*\}/g) || [])[0] || '';
  ok(/border-color:\s*var\(--gold\)/.test(lightWinner), 'light-theme winner ring stays gold, got "' + lightWinner.slice(0, 60) + '"');
  var splash = (css.match(/\.winner-banner\.win-splash\s*\{[^}]*\}/g) || [])[0] || '';
  ok(/white-space:\s*normal/.test(splash), 'win splash wraps instead of truncating');
  ok(!/white-space:\s*nowrap/.test(splash), 'win splash has no nowrap left');
  var splashTitle = (css.match(/\.winner-banner\.win-splash \.wtitle\s*\{[^}]*\}/g) || [])[0] || '';
  ok(!/text-overflow:\s*ellipsis/.test(splashTitle), 'win splash title has no ellipsis');
})();

// ---------- bet panel follows the light theme (v1.8.250) ----------
// The dark panel forcing was a global !important, so the bet panel was the
// only dark surface in light mode. It is now scoped to the dark theme; the
// base rule (var(--panel2)) carries the light theme, and the amount input
// gets the theme gold instead of pale gold on cream. (jsdom does not resolve
// var() in computed styles, so these pins read the source like the 226 block.)
(function () {
  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  ok(/\[data-theme="dark"\] \.bet-panel\s*\{[^}]*background:\s*#1a2230/.test(css),
    'dark bet-panel forcing is scoped to the dark theme');
  ok(!/(^|\n)\.bet-panel\s*\{[^}]*background:\s*#1a2230/.test(css),
    'no unscoped bet-panel rule forces the dark background in the light theme');
  var basePanel = (css.match(/(^|\n)\.bet-panel\s*\{[^}]*\}/) || [])[0] || '';
  ok(/background:\s*var\(--panel2\)/.test(basePanel),
    'bet panel base uses the theme panel color');
  ok(/\[data-theme="light"\] \.bet-panel input\.bet-amount\s*\{[^}]*color:\s*var\(--gold\)/.test(css),
    'bet amount input uses the theme gold in the light theme');
  ok(/\.bet-panel \.ctl\.primary\s*\{[^}]*color:\s*#1a1405/.test(css),
    'bet panel Confirm keeps dark text on gold in both themes (v1.8.450)');
  ok(/\.bet-panel \.ctl\.ghost\s*\{[^}]*background:\s*var\(--panel\)[^}]*color:\s*var\(--text\)/.test(css),
    'bet panel Cancel uses theme panel/text colors, not hero-bar white (v1.8.450)');
  ok(/\[data-theme="dark"\] \.bet-panel \.ctl\.ghost\s*\{[^}]*color:\s*#fff/.test(css),
    'bet panel Cancel is white on dark in the dark theme (v1.8.450)');
  var uiSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  var appSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  ok(appSrc.indexOf('whyBet === vulnWhy') !== -1,
    'value-bet message does not repeat the vulnerability warning twice (v1.8.452)');
  ok(uiSrc.indexOf("body.querySelector('.coach-head')") !== -1,
    'mobile coach sheet strips the duplicate Coach heading from the copied tip (v1.8.450)');
})();

// ---------- coach gold dot is big enough to notice (v1.8.251) ----------
// The fresh-eyes designer could not verify the 0.55rem dot's noticeability;
// 0.7rem is visibly larger without moving the tab layout.
(function () {
  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  var dot = (css.match(/\.mtab\.has-new::after\s*\{[^}]*\}/g) || [])[0] || '';
  ok(/width:\s*0\.7rem/.test(dot), 'coach dot is 0.7rem wide');
  ok(/height:\s*0\.7rem/.test(dot), 'coach dot is 0.7rem tall');
})();

// ---------- designer copy: one History label, a visible setup subtitle, glossary first (v1.8.233) ----------
// Static copy lives in index.html / bots.js / ui.js, so these pins read the
// sources (same precedent as the CSS pins above) instead of booting the app.
(function () {
  var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  var botsSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'bots.js'), 'utf8');
  var uiSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  ok(html.indexOf('>History</button>') !== -1, 'topbar nav says History, not Hands');
  ok(html.indexOf('>Hands</button>') === -1, 'no Hands nav label left');
  ok(html.indexOf('<h1>History</h1>') !== -1, 'hands screen heading is History');
  ok(html.indexOf('<h1>Hand history</h1>') === -1, 'no Hand history heading left');
  ok(html.indexOf('<h2>History</h2>') !== -1, 'stats history section is History');
  ok(html.indexOf('<h2>Recent hands</h2>') === -1, 'no Recent hands heading left');
  ok(uiSrc.indexOf("'📖 History'") !== -1, 'history panel title is History');
  ok(uiSrc.indexOf("'📖 Hand history'") === -1, 'no Hand history panel title left');
  ok(html.indexOf('📖 History</div>') !== -1, 'hand-story modal title is History');
  ok(html.indexOf('📖 Hand history</div>') === -1, 'no Hand history modal title left');
  ok(html.indexOf('Pick your opponents and practice real cash-game spots.</p>') !== -1,
    'setup subtitle is the shortened line');
  ok(css.indexOf('#screen-setup .setup-wrap .subtitle { display: none; }') === -1,
    'setup subtitle is no longer hidden on phones');
  ok(html.indexOf('<h2>Poker glossary</h2>') < html.indexOf('<h2>Essential reading</h2>'),
    'glossary comes before books on the Learn screen');
  ok(botsSrc.indexOf('(v1.8.97)') === -1, 'bot descs carry no version-history asides');
})();

// ---------- first-load surface: og:image, noscript, SVG theme toggle, hidden mode cards (v1.8.234) ----------
(function () {
  var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  var appSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  ok(html.indexOf('property="og:image"') !== -1, 'og:image meta present for link previews');
  ok(html.indexOf('<noscript>') !== -1, 'noscript fallback present for JS-off loads');
  ok(html.indexOf('id="theme-toggle"') !== -1 && html.indexOf('🌓') === -1,
    'theme toggle is an SVG like the other topbar controls, not an emoji');
  var huCard = (html.match(/<button class="mode-card"[^>]*data-mode="hu"[^>]*>/g) || [])[0] || '';
  var pfCard = (html.match(/<button class="mode-card"[^>]*data-mode="pushfold"[^>]*>/g) || [])[0] || '';
  ok(/hidden/.test(huCard), 'heads-up mode card is hidden in HTML until its flag turns it on');
  ok(/hidden/.test(pfCard), 'push/fold mode card is hidden in HTML until its flag turns it on');
  ok(appSrc.indexOf('c.hidden = false') !== -1, 'flagged mode cards are un-hidden by JS when their flag is on');
})();

// ---------- hand end: results pause, bot reveal, hero show/muck ----------
// Only showdown-revealed bots show hole cards at hand end (v1.8.223);
// folded hands stay mucked like real poker. A folded hero sees backs
// with a Show choice; the banner carries Next-hand controls.
(function () {
  var d = dom.window.document;
  var wb = d.createElement('div');
  wb.id = 'winner-banner'; wb.hidden = true;
  d.body.appendChild(wb);

  function endTable(heroFolded, botFolded) {
    return {
      players: [
        { isHero: true, name: 'You', stack: 1010, bet: 0, folded: heroFolded, sittingOut: false,
          hole: [{ r: 14, s: 0 }, { r: 13, s: 1 }] },
        { isHero: false, name: 'Maniac', archetype: { emoji: '🤪' }, stack: 990, bet: 0,
          folded: botFolded, sittingOut: false, hole: [{ r: 2, s: 2 }, { r: 7, s: 3 }] }
      ],
      community: [{ r: 5, s: 0 }, { r: 9, s: 1 }, { r: 11, s: 2 }], street: 'river',
      acting: -1, button: 0, handOver: true,
      potTotal: function () { return 0; }
    };
  }
  UI.buildSeats();

  // Folded bots stay mucked at hand end (v1.8.223), like real poker.
  var t = endTable(false, true);
  UI.renderTable(t, { handEnd: true, winners: [0], revealed: {}, button: 0 });
  ok(d.querySelectorAll('#seat-1 .pcards .card').length === 0, 'folded bot stays mucked at hand end');
  ok(!d.querySelector('#seat-1').classList.contains('cards-up'), 'no cards-up class on a mucked hand end');

  // A shown-down bot reveals face-up at hand end (expandable overlay).
  t = endTable(false, false);
  UI.renderTable(t, { handEnd: true, winners: [0], revealed: { 1: true }, button: 0 });
  var botCards = d.querySelectorAll('#seat-1 .pcards .card');
  ok(botCards.length === 2, 'revealed bot shows 2 cards at hand end');
  ok(!!botCards[0].querySelector('.crank'), 'revealed bot cards are face-up');
  ok(d.querySelector('#seat-1').classList.contains('cards-up'), 'cards-up class at hand end');

  // Hero cards live in the dedicated strip, always face-up to the player.
  t = endTable(true, true);
  UI.renderTable(t, { handEnd: true, winners: [1], revealed: {}, button: 0 });
  var heroCards = d.querySelectorAll('#hero-cards .card');
  ok(heroCards.length === 2, 'hero shows 2 cards in strip at hand end');
  ok(!!heroCards[0].querySelector('.crank'), 'hero strip cards are face-up');
  ok(d.querySelectorAll('#seat-0 .pcards .card').length === 0, 'hero felt seat is cardless');
  // Hero info line shows name and stack.
  var hi = d.querySelector('#hero-info').textContent;
  ok(hi.indexOf('You') !== -1 && hi.indexOf('1,010') !== -1, 'hero info shows name + stack, got "' + hi + '"');

  // Mid-hand: folded hero keeps seeing own cards in strip; folded bots stay hidden.
  UI.renderTable(t, { winners: [], revealed: {}, button: 0 });
  ok(d.querySelectorAll('#hero-cards .card').length === 2, 'folded hero keeps own cards in strip mid-hand');
  ok(d.querySelectorAll('#seat-1 .pcards .card').length === 0, 'folded bot cards hidden mid-hand');

  // Hand-end controls: Next button + countdown + Show button.
  var nextFired = false, showFired = false;
  UI.winnerBanner('<div class="wtitle">x</div>');
  UI.showHandEndControls({
    autoMs: 60000,
    onNext: function () { nextFired = true; },
    onShowHero: function () { showFired = true; }
  });
  ok(!!d.getElementById('btn-next-hand'), 'Next hand button rendered');
  ok(!!d.getElementById('btn-show-hero'), 'Show my hand button rendered');
  ok(d.getElementById('handend-row').textContent.indexOf('auto-dealing') !== -1, 'countdown shown');
  d.getElementById('btn-show-hero').click();
  ok(showFired, 'Show button fires onShowHero');
  d.getElementById('btn-next-hand').click();
  ok(nextFired, 'Next button fires onNext');
  ok(!d.getElementById('handend-row'), 'controls removed after Next');
  // Win splash (v1.8.40): ephemeral, non-blocking, nothing to dismiss.
  UI.winnerBanner('<div class="wtitle">🏆 You win 100!</div><div class="wsub">Main pot</div>');
  ok(wb.classList.contains('win-splash'), 'result renders as a win splash');
  ok(wb.textContent.indexOf('You win 100') !== -1, 'splash shows the result title');
  ok(!wb.querySelector('.wclose'), 'splash has no close button');
  ok(!wb.querySelector('.wchevron'), 'splash has no expand chevron');
  ok(wb.textContent.indexOf('Main pot') === -1, 'splash keeps only the one-line title (details stay in the log)');
  UI.winnerBanner(null);
  ok(wb.hidden === true && !wb.classList.contains('win-splash'), 'splash clears on winnerBanner(null)');
  UI.hideHandEndControls();
  d.body.removeChild(wb);
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

// ---------- handWinAmount: banner shows the pot won, never the stack ----------
(function () {
  // Simple win-by-fold: hero takes the whole pot.
  ok(UI.handWinAmount({ pot: 50, winners: [{ idx: 0, amount: 50, byFold: true }] }) === 50,
    'win-by-fold amounts to the pot');
  // Showdown, hero wins main pot only; side pot goes to a bot.
  ok(UI.handWinAmount({ pot: 450, winners: [
    { potIndex: 0, amount: 50, winners: [0], each: 50 },
    { potIndex: 1, amount: 400, winners: [2], each: 400 }
  ] }) === 50, 'side-pot win counts only the hero\'s pot');
  // Split pot.
  ok(UI.handWinAmount({ pot: 100, winners: [
    { potIndex: 0, amount: 100, winners: [0, 1], each: 50 }
  ] }) === 50, 'split pot counts the hero\'s share');
  // Uncalled returns don't inflate winnings; fall back to pot when only takes-back.
  ok(UI.handWinAmount({ pot: 80, winners: [{ idx: 1, amount: 80, byFold: true }] }) === 80,
    'hero loss falls back to pot total');
  ok(UI.handWinAmount({ pot: 0, winners: [] }) === 0, 'empty winners -> 0');
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

// ---------- firstWinnersTotal: topbar never understates a multi-pot win ----------
(function () {
  // Hero sweeps main + two side pots: total, not just the first entry.
  ok(UI.firstWinnersTotal({ winners: [
    { potIndex: 0, amount: 40, winners: [0], each: 40 },
    { potIndex: 1, amount: 75, winners: [0], each: 75 },
    { potIndex: 2, amount: 570, winners: [0], each: 570 }
  ] }) === 685, 'multi-pot sweep totals to 685');
  // Split pots between different winners: fall back to the first entry.
  ok(UI.firstWinnersTotal({ winners: [
    { potIndex: 0, amount: 50, winners: [0], each: 50 },
    { potIndex: 1, amount: 400, winners: [2], each: 400 }
  ] }) === 50, 'split winners fall back to first entry');
  ok(UI.firstWinnersTotal({ winners: [] }) === 0, 'no winners -> 0');
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

// ---------- QA follow-ups: uncalled entries, float BB fallback, chip bankroll ----------
(function () {
  // Uncalled "takes back" entries must not break the multi-pot total.
  ok(UI.firstWinnersTotal({ winners: [
    { potIndex: 0, amount: 40, winners: [0], each: 40 },
    { potIndex: 1, amount: 45, winners: [0], each: 45 },
    { potIndex: 2, amount: 1058, winners: [0], each: 1058 },
    { potIndex: 3, amount: 1241, winners: [1], uncalled: true }
  ] }) === 1143, 'uncalled takes-back ignored in winners total');

  // Legacy BB fallback never prints float garbage.
  var d = dom.window.document;
  var wb = d.createElement('div'); wb.id = 'winner-banner'; wb.hidden = true;
  d.body.appendChild(wb);
  // Exercise chipDelta indirectly via a legacy history row.
  mem = {};
  mem['ps_stats_v1'] = JSON.stringify({
    hands: 1, won: 0, profitBB: -13.437999999999999, vpipHands: 1, vpip: 0, pfr: 0,
    postBet: 0, postCall: 0, biggestPotBB: 10, perArchetype: {},
    history: [{ n: 1, hole: [], board: 0, profitBB: -13.437999999999999, won: false, mode: 'cash', result: '' }]
  });
  UI.renderStats();
  var legacy = document.querySelector('#history-list .hist-row .neg');
  ok(legacy && legacy.textContent === '-13.4 bb',
    'legacy BB fallback rounded, got "' + (legacy && legacy.textContent) + '"');
  d.body.removeChild(wb);

  // Bankroll chip shows chips, not bb.
  var bc = d.createElement('div'); bc.id = 'bankroll-chip'; d.body.appendChild(bc);
  UI.setBankroll(1250);
  ok(bc.textContent === '+1,250', 'bankroll shows chips, got "' + bc.textContent + '"');
  ok(bc.className.indexOf('pos') !== -1, 'bankroll pos class');
  UI.setBankroll(-340);
  ok(bc.textContent === '-340', 'bankroll negative chips, got "' + bc.textContent + '"');
  d.body.removeChild(bc);
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

// ---------- Roster selection: caps, min, order badges, named-first ----------
(function () {
  var testBots = [
    { id: 'lag', name: 'swimkev', emoji: 'E1', tagline: 't1' },
    { id: 'rohan', name: 'Rohan', emoji: 'E2', tagline: 't2' },
    { id: 'shark', name: 'Shark', emoji: 'E3', tagline: 't3' }
  ];
  var hints = [];
  var sel = new Set(['lag']);
  // Heads-up: max 1 — adding another is refused, removing the last is refused.
  UI.renderRoster(testBots, sel, 1, function (m) { hints.push(m); });
  var cards = document.querySelectorAll('#bot-roster .roster-card');
  ok(cards.length === 3, 'roster renders all bots');
  ok(cards[0].className.indexOf('selected') !== -1, 'swimkev selected');
  ok(cards[0].querySelector('.sel-num').textContent === '1', 'pick-order badge shown');
  cards[1].click(); // try to add Rohan at max 1
  ok(!sel.has('rohan'), 'over-selection refused in heads-up');
  ok(hints.length === 1 && /Heads-up/.test(hints[0]), 'hint explains the cap, got "' + hints[0] + '"');
  cards[0].click(); // try to deselect the only pick
  ok(sel.has('lag'), 'last pick cannot be deselected');
  ok(/at least 1/.test(hints[1]), 'hint explains the minimum');
  // Cash: max 5 — toggle works within bounds.
  UI.renderRoster(testBots, sel, 5, function (m) { hints.push(m); });
  document.querySelectorAll('#bot-roster .roster-card')[1].click();
  ok(sel.has('rohan') && sel.size === 2, 'adding within cap works');
  var badges = Array.prototype.map.call(
    document.querySelectorAll('#bot-roster .roster-card.selected .sel-num'),
    function (el) { return el.textContent; });
  ok(badges.join(',') === '1,2', 'badges follow roster order, got ' + badges.join(','));

  // Named bots come first in the built-in order.
  // v1.8.76: Alice at top, Donald directly below her (Kevin).
  var ids = global.ARCHETYPES.map(function (a) { return a.id; });
  ok(ids.slice(0, 4).join(',') === 'alice,donald,lag,rohan',
    'named bots lead the roster, got ' + ids.slice(0, 4).join(','));
  // Fallback still resolves to the shark by id, not by position.
  ok(bots.getArchetype('nope').id === 'shark', 'unknown id falls back to shark');
  ok(bots.getArchetype('lag').id === 'lag', 'known id resolves');
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

// ---------- stats: ⓘ popovers explain each stat inline ----------
(function () {
  mem = {};
  UI.renderStats();
  var cards = document.querySelectorAll('#stat-cards .stat-card');
  ok(cards.length === 7, '7 stat cards, got ' + cards.length);
  var withInfo = 0;
  cards.forEach(function (el) {
    var btn = el.querySelector('.stat-info');
    var tip = el.querySelector('.stat-tip');
    if (btn && tip) {
      withInfo++;
      ok(btn.getAttribute('aria-label').indexOf('What does') === 0, 'info button has aria-label');
      // Toggle open.
      btn.click();
      ok(tip.classList.contains('show'), 'tip opens on tap: ' + btn.getAttribute('aria-label'));
      // Toggle closed.
      btn.click();
      ok(!tip.classList.contains('show'), 'tip closes on second tap');
    }
  });
  ok(withInfo === 7, 'every stat card has an ⓘ explainer, got ' + withInfo);
  // Content spot-checks: definitions + formulas.
  var html = document.getElementById('stat-cards').innerHTML;
  ok(html.indexOf('Voluntarily Put money In Pot') !== -1, 'VPIP defined inline');
  ok(html.indexOf('(postflop bets + raises)') !== -1, 'Aggression Factor formula inline');
  ok(html.indexOf('(profit in BB') !== -1, 'bb/100 formula inline');
  ok(html.indexOf('blinds don\'t count') !== -1 || html.indexOf('blinds don&#39;t count') !== -1 ||
     html.indexOf("blinds don't count") !== -1, 'VPIP blinds exclusion noted');
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

// ---------- seats: rebuy counter + tilt badge ----------
(function () {
  var d = dom.window.document;
  function fakeTable2() {
    return {
      players: [
        { isHero: true, name: 'You', archetype: null, stack: 1000, bet: 0,
          folded: false, sittingOut: false, rebuys: 1, tilt: 0, hole: [] },
        { isHero: false, name: 'Maniac', archetype: { emoji: '🤪' }, stack: 1000, bet: 0,
          folded: false, sittingOut: false, rebuys: 2, tilt: 0.8, hole: [] }
      ],
      community: [], street: 'preflop', acting: -1, button: 0, handOver: true,
      potTotal: function () { return 0; }
    };
  }
  UI.buildSeats();
  UI.renderTable(fakeTable2(), { handEnd: true });
  // 8 seats with 2 players: seats 2-7 are empty placeholders.
  ok(d.querySelectorAll('#seats .seat').length === 8, '8 seats in badge test');
  ok(d.querySelector('#seat-7').classList.contains('empty'), 'seat-7 marked empty');
  var b0 = d.querySelector('#seat-0 .badges').innerHTML;
  var b1 = d.querySelector('#seat-1 .badges').innerHTML;
  ok(b0.indexOf('×1') !== -1, 'hero rebuy count shown, got "' + b0 + '"');
  ok(b0.indexOf('🌡️') === -1, 'no tilt badge when calm');
  ok(b1.indexOf('×2') !== -1, 'bot rebuy count shown, got "' + b1 + '"');
  ok(b1.indexOf('🌡️') !== -1, 'tilt badge shown when steaming');
  // Calm bot with no rebuys: no badges.
  var t = fakeTable2();
  t.players[1].rebuys = 0; t.players[1].tilt = 0.2;
  UI.renderTable(t, { handEnd: true });
  var b2 = d.querySelector('#seat-1 .badges').innerHTML;
  ok(b2 === '', 'no badges when calm with no rebuys, got "' + b2 + '"');
})();


// ---------- Raise panel defaults to the minimum legal raise ----------
(function () {
  var d = dom.window.document;
  // Build the bet panel DOM the same shape as index.html (v1.8.42: the amount
  // is an editable input, and the slider spans 0..1000).
  var panel = d.createElement('div'); panel.id = 'bet-panel'; panel.hidden = true;
  panel.innerHTML =
    '<div class="bet-row"><input id="bet-slider" type="range" min="0" max="1000" value="50">' +
    '<input id="bet-amount" class="bet-amount" type="text" inputmode="numeric" value="0"></div>' +
    '<div class="bet-row quicks">' +
    '<button class="chip-btn" data-frac="0">Min</button>' +
    '<button class="chip-btn" data-frac="0.25">\u00bc Pot</button>' +
    '<button class="chip-btn" data-frac="0.5">\u00bd Pot</button>' +
    '<button class="chip-btn" data-frac="0.75">\u00be Pot</button>' +
    '<button class="chip-btn" data-frac="1">Pot</button></div>' +
    '<div class="bet-row"><button id="btn-bet-confirm">Confirm</button>' +
    '<button id="btn-bet-cancel">Cancel</button></div>';
  d.body.appendChild(panel);
  function amt() { return document.getElementById('bet-amount').value; }

  // Raise: facing a 20 bet with lastRaiseSize 20 -> min raise to 40.
  var got = null;
  UI.openBetPanel(40, 1000, 150, true, function (amt) { got = amt; });
  ok(amt() === '40',
    'raise panel opens at min raise, got "' + amt() + '"');
  ok(document.getElementById('bet-slider').value === '0', 'raise slider starts at min position');
  document.getElementById('btn-bet-confirm').click();
  ok(got === 40, 'confirming untouched raise panel bets the min, got ' + got);

  // Opening bet: opens at 1/4 pot (v1.8.103, Kevin — was minimum).
  got = null;
  UI.openBetPanel(10, 1000, 200, false, function (amt) { got = amt; });
  ok(amt() === '50',
    'bet panel opens at 1/4 pot, got "' + amt() + '"');

  // 1/4-pot quick button (replaced the 1.5x overbet button, v1.8.103).
  var qBtn = panel.querySelector('[data-frac="0.25"]');
  ok(!!qBtn, '1/4 Pot quick button exists');
  qBtn.click();
  ok(amt() === '50',
    '1/4 Pot button targets quarter pot, got "' + amt() + '"');

  // Min quick button jumps a raise back to the floor.
  var minBtn = panel.querySelector('[data-frac="0"]');
  minBtn.click();
  ok(amt() === '10',
    'Min button targets the floor, got "' + amt() + '"');

  // v1.8.42 regression: the slider must span the FULL [minTo, maxTo] range.
  // (The HTML slider was max="100" while the JS divided by 1000, so it
  // topped out at ~10% — e.g. 124 of a 1060 max.)
  var slider = document.getElementById('bet-slider');
  slider.value = '1000';
  slider.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  ok(amt() === '1000', 'slider at max reaches maxTo, got "' + amt() + '"');
  document.getElementById('btn-bet-confirm').click();
  ok(got === 1000, 'confirming a maxed slider bets the max, got ' + got);

  // Typing an exact amount works and clamps to the legal range.
  got = null;
  UI.openBetPanel(40, 1000, 150, true, function (amt) { got = amt; });
  var input = document.getElementById('bet-amount');
  input.value = '500';
  input.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  ok(amt() === '500', 'typed amount sticks, got "' + amt() + '"');
  document.getElementById('btn-bet-confirm').click();
  ok(got === 500, 'confirm uses the typed amount, got ' + got);
  // Over-max input clamps instead of leaking an illegal bet.
  got = null;
  UI.openBetPanel(40, 1000, 150, true, function (amt) { got = amt; });
  input = document.getElementById('bet-amount');
  input.value = '99999';
  input.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  ok(amt() === '1000', 'over-max input clamps to maxTo, got "' + amt() + '"');
  document.getElementById('btn-bet-confirm').click();
  ok(got === 1000, 'confirm clamps over-max input, got ' + got);
  d.body.removeChild(panel);
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

// ---------- In-game history modal + extracted story HTML ----------
(function () {
  var d = dom.window.document;
  // Modal shell like index.html.
  var ov = d.createElement('div'); ov.id = 'hands-modal'; ov.hidden = true;
  ov.innerHTML = '<div class="modal-panel"><div class="modal-head">' +
    '<div class="modal-title">History</div>' +
    '<button id="hands-modal-close" class="ghost">Close</button></div>' +
    '<div id="hands-modal-list" class="modal-list"></div></div>';
  d.body.appendChild(ov);

  var rec = {
    id: 'r1', handNo: 7, date: Date.now(), mode: 'cash', sb: 5, bb: 10,
    heroHole: [{ r: 'A', s: 's' }, { r: 'K', s: 's' }],
    heroNet: 250, heroNetBB: 25,
    timeline: [
      { t: 'street', street: 'preflop', pot: 15 },
      { t: 'action', action: 'raises', street: 'preflop', amount: 30, pot: 45 },
      { t: 'street', street: 'flop', community: [{ r: 'Q', s: 's' }, { r: 'J', s: 'h' }, { r: '2', s: 'd' }], pot: 60 },
      { t: 'end', winners: [{ names: ['You'], amount: 250, hand: 'Pair of Aces' }] }
    ]
  };
  UI.openHandsModal([rec]);
  ok(ov.hidden === false, 'modal opens');
  var rows = ov.querySelectorAll('#hands-modal-list .hrow');
  ok(rows.length === 1, 'one hand row rendered');
  ok(rows[0].textContent.indexOf('Hand #7') !== -1, 'row shows hand number');
  ok(rows[0].textContent.indexOf('+250') !== -1, 'row shows chip net');
  // Expand the story inline.
  rows[0].click();
  var story = rows[0].querySelector('.hm-story');
  ok(story.hidden === false, 'story expands on tap');
  ok(story.innerHTML.indexOf('Pre-flop') !== -1, 'story has preflop section');
  ok(story.innerHTML.indexOf('Pair of Aces') !== -1, 'story shows result');
  // Second tap collapses.
  rows[0].click();
  ok(story.hidden === true, 'story collapses on second tap');
  UI.closeHandsModal();
  ok(ov.hidden === true, 'modal closes');
  d.body.removeChild(ov);

  // Empty state.
  var ov2 = d.createElement('div'); ov2.id = 'hands-modal'; ov2.hidden = true;
  ov2.innerHTML = '<div id="hands-modal-list"></div>';
  d.body.appendChild(ov2);
  UI.openHandsModal([]);
  ok(ov2.querySelector('#hands-modal-list').textContent.indexOf('No saved hands') !== -1,
    'modal shows empty state');
  d.body.removeChild(ov2);
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');

// ---------- Feedback modal: opens, selects type, builds GitHub issue URL ----------
(function () {
  var d = dom.window.document;
  d.body.innerHTML =
    '<div id="feedback-modal" class="modal-overlay" hidden>' +
    '<div class="modal-panel"><div class="modal-head">' +
    '<button id="feedback-modal-close" class="ghost">x</button></div>' +
    '<div class="modal-list fb-form">' +
    '<div class="fb-types">' +
    '<button class="chip-btn fb-type" data-fbtype="bug">Bug</button>' +
    '<button class="chip-btn fb-type" data-fbtype="idea">Idea</button>' +
    '<button class="chip-btn fb-type" data-fbtype="general">General</button>' +
    '</div>' +
    '<input id="fb-title" maxlength="120">' +
    '<div id="fb-error" class="on-error" hidden></div>' +
    '<textarea id="fb-body" rows="5"></textarea>' +
    '<button id="fb-submit" class="primary">Open</button>' +
    '</div></div></div>';
  var opened = null;
  dom.window.open = function (url) { opened = url; };
  UI.openFeedbackModal();
  var ov = d.getElementById('feedback-modal');
  ok(ov.hidden === false, 'feedback modal opens');
  ok(ov.querySelector('.fb-type[data-fbtype="general"]').classList.contains('sel'), 'general selected by default');
  // Pick bug type.
  ov.querySelector('.fb-type[data-fbtype="bug"]').click();
  ok(ov.querySelector('.fb-type[data-fbtype="bug"]').classList.contains('sel'), 'bug type selects');
  // Empty title: submit shows an inline error and sends nothing (v1.8.296).
  UI.submitFeedback();
  ok(opened === null, 'empty title does not open an issue');
  var fbErr = d.getElementById('fb-error');
  ok(fbErr && fbErr.hidden === false && fbErr.textContent === 'Add a short title first.',
    'empty title shows inline error text');
  // Fill and submit.
  d.getElementById('fb-title').value = 'Raise slider jumps';
  d.getElementById('fb-body').value = 'On mobile the slider jumps.';
  UI.submitFeedback();
  ok(opened !== null && opened.indexOf('https://github.com/swimkevin/poker-sparring/issues/new?title=') === 0, 'opens GitHub new-issue URL');
  ok(opened.indexOf(encodeURIComponent('[Bug] Raise slider jumps')) !== -1, 'title carries [Bug] prefix');
  ok(opened.indexOf(encodeURIComponent('On mobile the slider jumps.')) !== -1, 'body text included');
  ok(opened.indexOf('App%20version') !== -1, 'version metadata appended');
  ok(ov.hidden === true, 'modal closes after submit');
  UI.openFeedbackModal();
  UI.closeFeedbackModal();
  ok(d.getElementById('feedback-modal').hidden === true, 'modal closes via close fn');
  ok(d.getElementById('fb-error').hidden === true, 'reopening the modal clears the title error');
})();

// ---------- Feedback modal: dark panel styling, full-width inputs ----------
(function () {
  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  ok(/#feedback-modal \.fb-input\s*\{[^}]*width:\s*100%/.test(css),
    'feedback inputs have a full-width rule that beats the generic 160px input rule');
  var d = dom.window.document;
  var style = d.createElement('style');
  style.textContent = css;
  d.head.appendChild(style);
  d.documentElement.setAttribute('data-theme', 'light');
  d.body.innerHTML =
    '<div id="feedback-modal" class="modal-overlay">' +
    '<div class="modal-panel"><div class="modal-head">' +
    '<div class="modal-title">Feedback</div>' +
    '<button id="feedback-modal-close" class="ghost">x</button></div>' +
    '<div class="modal-list fb-form">' +
    '<div class="fb-types">' +
    '<button class="chip-btn fb-type sel" data-fbtype="general">General</button>' +
    '</div>' +
    '<input id="fb-title" class="fb-input" placeholder="e.g. Raise slider jumps on mobile">' +
    '<textarea id="fb-body" class="fb-input" rows="4"></textarea>' +
    '<button id="fb-submit" class="primary">Open GitHub issue</button>' +
    '<p class="hint">Opens a pre-filled GitHub issue — nothing sent.</p>' +
    '</div></div></div>';
  var cs = dom.window.getComputedStyle;
  var panelBg = cs(d.querySelector('#feedback-modal .modal-panel')).backgroundColor;
  ok(panelBg === 'rgb(18, 24, 34)',
    'feedback modal panel is dark even in the light theme (got ' + panelBg + ')');
  var inputBg = cs(d.getElementById('fb-title')).backgroundColor;
  ok(inputBg === 'rgb(26, 34, 48)',
    'feedback title input uses the dark panel input color (got ' + inputBg + ')');
  ok(cs(d.getElementById('fb-title')).width === '100%',
    'feedback title input computes full-width (got ' + cs(d.getElementById('fb-title')).width + ')');
  var selColor = cs(d.querySelector('.fb-type.sel')).color;
  ok(selColor === 'rgb(212, 175, 55)',
    'selected feedback type chip uses the gold accent (got ' + selColor + ')');
  d.head.removeChild(style);
  d.documentElement.removeAttribute('data-theme');
})();

// ---------- version stamps: version.txt, package.json, APP_VERSION must agree ----------
// The update toast compares version.txt against APP_VERSION; drift causes a
// phantom "update available" (or none at all). See docs/AI-WORKFLOW.md.
(function () {
  var vt = fs.readFileSync(path.join(__dirname, '..', 'version.txt'), 'utf8').trim();
  var pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  var appJs = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  var m = appJs.match(/var APP_VERSION = '([^']+)'/);
  ok(!!m, 'APP_VERSION found in js/app.js');
  if (m) ok(m[1] === vt, 'APP_VERSION (' + m[1] + ') matches version.txt (' + vt + ')');
  ok(pkg.version === vt, 'package.json version (' + pkg.version + ') matches version.txt (' + vt + ')');
  var cl = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  ok(cl.indexOf('## [' + vt + ']') !== -1, 'CHANGELOG.md has an entry for ' + vt);
  // index.html cache-busters must track the version, otherwise browsers serve
  // stale assets — and tests/test.js reads the src attributes verbatim, so a
  // stale ?v= crashes the unit suite (daily QA 2026-10-07).
  var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  var stale = 0;
  html.replace(/(?:src|href)="([^"]+)\?v=([^"]+)"/g, function (m, f, v) {
    if (v !== vt) { stale++; console.log('STALE BUSTER: ' + f + ' ?v=' + v + ' (want ' + vt + ')'); }
    return m;
  });
  ok(stale === 0, 'all index.html cache-busters are ?v=' + vt);
})();

// ---------- mobile bottom-seat cards clear the action panel (v1.8.215) ----------
// Kevin's iPhone on the v1.8.208 layout: the bottom-ring seats' hole cards
// sat at the panel edge, the bottom ~30% hidden behind the fixed hero bar,
// and folded cards ghosted at 0.45 x 0.35 = 0.16 effective opacity. The fix
// moves only the two bottom-ring seats up (y 45 -> 40) and raises folded /
// dimmed opacity on mobile. The 200px bottom reserve stays dead (killed by
// the padding: 0.5rem shorthand) and is deliberately NOT restored:
// shrinking the felt bunches the ring, which is the v1.8.211 look.
// v1.8.216 supersedes the positions below: the whole ring is re-spaced on
// an even ellipse (ax 36.5, ay 22, centre 30%), so the bottom/mid seats sit
// at the ellipse points the geometry suite verifies clear the panel. The
// hero-bar and opacity pins in this block still stand.
(function () {
  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  var uiSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  ok(/{ x: 24.2, y: 45.6 }/.test(uiSrc), 'bottom-left ring seat on the ellipse (x 24.2, y 45.6)');
  ok(/{ x: 75.8, y: 45.6 }/.test(uiSrc), 'bottom-right ring seat on the ellipse (x 75.8, y 45.6)');
  ok(/{ x: 13.5, y: 30 }/.test(uiSrc) && /{ x: 86.5, y: 30 }/.test(uiSrc),
    'mid ring seats on the ellipse (y 30)');
  var m = css.match(/#screen-table \.hero-bar\s*\{[^}]*\}/);
  var heroBar = m ? m[0] : '';
  ok(/position:\s*fixed/.test(heroBar), 'mobile hero bar is still fixed (208 layout, not 211 in-flow)');
  ok(/bottom:\s*var\(--m-tabbar\)/.test(heroBar), 'mobile hero bar still offsets by the tab-bar height');
  ok(/#screen-table \.seat\.folded\s*\{[^}]*opacity:\s*0\.75/.test(css),
    'mobile folded seats stay readable (opacity 0.75)');
  ok(/#screen-table \.card\.card-dim\s*\{[^}]*opacity:\s*0\.55/.test(css),
    'mobile dimmed cards stay readable (opacity 0.55)');
  ok(/\.seat\.folded\s*\{\s*opacity:\s*0\.45/.test(css),
    'desktop folded-seat opacity is untouched (0.45)');
  ok(/\.card\.card-dim\s*\{\s*opacity:\s*0\.35/.test(css),
    'desktop dimmed-card opacity is untouched (0.35)');
})();

// ---------- folded-seat labels stay readable in light theme (v1.8.217) ----------
// The seat background stays dark in both themes, but light theme redefines
// --gold to a dark brown (#8a6d1f), so the stack text inside a seat is
// dark-on-dark, worst on a folded seat at 0.75 opacity. The mobile bet
// label is already bright blue (#7db8ff), so only the stack colour and the
// folded opacity need a light-theme override.
(function () {
  var css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  ok(/\[data-theme="light"\] \.seat \.pstack\s*\{\s*color:\s*#d4af37;/.test(css),
    'light-theme seat stack uses bright gold (readable on the dark seat)');
  ok(/\[data-theme="light"\] #screen-table \.seat\.folded\s*\{\s*opacity:\s*0\.6;/.test(css),
    'light-theme folded seats dim to 0.6 on mobile (0.85 was barely distinguishable, v1.8.226)');
  var shortStart = css.indexOf('@media (max-width: 900px) and (max-height: 899px)');
  var mergedStart = css.lastIndexOf('@media (max-width: 900px) {', shortStart);
  var foldedRule = css.indexOf('[data-theme="light"] #screen-table .seat.folded');
  ok(mergedStart !== -1 && foldedRule > mergedStart && foldedRule < shortStart,
    'light-theme folded opacity is mobile-scoped (inside the single 900px block, desktop 0.45 untouched)');
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed (component)');
process.exit(fail ? 1 : 0);
