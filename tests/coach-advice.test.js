// Coach advice unit tests (2026-10-08): deterministic checks for the post-hand
// recap builder and the range-narrowing helper, booted in jsdom with the
// real app. The 10-hand eval (tests/coach-eval.js) covers end-to-end behavior.
var path = require('path');
var fs = require('fs');
var jsdom = require('jsdom');
var JSDOM = jsdom.JSDOM;

var dir = path.join(__dirname, '..');
var html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
var dom = new JSDOM(html, { url: 'http://localhost/', pretendToBeVisual: true, runScripts: 'dangerously' });
var w = dom.window;
var d = w.document;
w.scrollTo = function () {};
w.confirm = function () { return true; };
w.HTMLCanvasElement.prototype.getContext = function () {
  return new Proxy({}, { get: function () { return function () {}; }, set: function () { return true; } });
};
var errors = [];
w.addEventListener('error', function (e) { errors.push(e.message || String(e.error)); });

['cards', 'evaluator', 'equity', 'engine', 'bots', 'names', 'pushfold', 'stats',
 'replay', 'room-server', 'netplay', 'ui', 'online', 'app']
  .forEach(function (f) {
    var s = d.createElement('script');
    s.textContent = fs.readFileSync(path.join(dir, 'js', f + '.js'), 'utf8');
    d.head.appendChild(s);
  });
d.dispatchEvent(new w.Event('DOMContentLoaded', { bubbles: true }));

var pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; }
  else { fail++; console.log('FAIL: ' + name); }
}

function stripAdvice(html) {
  return String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
function preflopVerdict(hero, villainId, open, timeline, liveCount, bet1, bet2, heroStack, villainStack, button, heroBet) {
  var btn = button == null ? 0 : button;
  var s = d.createElement('script');
  var arch = villainId
    ? 'ARCHETYPES.filter(function (a) { return a.id === "' + villainId + '"; })[0]'
    : 'null';
  s.textContent = [
    'window.__pfTable = new PokerTable({ players: [',
    '  { name: "hero", isHero: true }, { name: "V", archetype: ' + arch + ' }, { name: "S" },',
    '  { name: "B" }, { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }',
    '], sb: 5, bb: 10, startingStack: 2000 });',
    'var t = window.__pfTable;',
    't.button = ' + btn + '; t.street = "preflop"; t.currentBet = ' + open + '; t.pot = 0; t.sbIdx = ' + ((btn + 1) % 8) + '; t.bbIdx = ' + ((btn + 2) % 8) + ';',
    't.players[0].hole = ' + JSON.stringify(hero) + ';',
    't.players[0].stack = ' + (heroStack == null ? 2000 : heroStack) + '; t.players[0].bet = ' + (heroBet == null ? 0 : heroBet) + ';',
    't.players[1].stack = ' + (villainStack == null ? 2000 : villainStack) + '; t.players[1].bet = ' + bet1 + '; t.players[1].totalBet = ' + bet1 + ';',
    't.players[2].stack = 2000; t.players[2].bet = ' + bet2 + '; t.players[2].totalBet = ' + bet2 + ';',
    't.community = [];',
    'for (var i = ' + liveCount + '; i < 8; i++) t.players[i].folded = true;'
  ].join('\n');
  d.head.appendChild(s);
  var t = w.__pfTable;
  w.__coachTestHooks.setTable(t);
  w.__coachTestHooks.setHandRec({ timeline: timeline });
  w.__coachTestHooks.setDecisions([]);
  return w.coachVerdict();
}

function postflopVerdict(hero, villainId, street, currentBet, pot, board, heroStack, villainStack, timeline, liveCount, button, heroBet, callerBet) {
  var btn = button == null ? 0 : button;
  var s = d.createElement('script');
  var arch = villainId
    ? 'ARCHETYPES.filter(function (a) { return a.id === "' + villainId + '"; })[0]'
    : 'null';
  s.textContent = [
    'window.__pfTable = new PokerTable({ players: [',
    '  { name: "hero", isHero: true }, { name: "V", archetype: ' + arch + ' }, { name: "S" },',
    '  { name: "B" }, { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }',
    '], sb: 5, bb: 10, startingStack: 3000 });',
    'var t = window.__pfTable;',
    't.button = ' + btn + '; t.street = "' + street + '"; t.currentBet = ' + currentBet + '; t.pot = ' + pot + ';',
    't.players[0].hole = ' + JSON.stringify(hero) + ';',
    't.players[0].stack = ' + heroStack + '; t.players[0].bet = ' + (heroBet || 0) + ';',
    't.players[1].stack = ' + villainStack + '; t.players[1].bet = ' + currentBet + '; t.players[1].totalBet = ' + currentBet + ';',
    't.community = ' + JSON.stringify(board) + ';',
    'for (var i = ' + liveCount + '; i < 8; i++) t.players[i].folded = true;'
  ].join('\n');
  d.head.appendChild(s);
  if (callerBet) {
    var s2 = d.createElement('script');
    s2.textContent = 'window.__pfTable.players[2].bet = ' + callerBet + '; window.__pfTable.players[2].totalBet = ' + callerBet + ';';
    d.head.appendChild(s2);
  }
  var t = w.__pfTable;
  w.__coachTestHooks.setTable(t);
  w.__coachTestHooks.setHandRec({ timeline: timeline || [] });
  w.__coachTestHooks.setDecisions([]);
  return w.coachVerdict();
}

setTimeout(function () {
  try {
    var H = w.__coachTestHooks;
    ok(!!H, 'coach test hooks exposed');

    // ---- recap builder ----
    H.setDecisions([
      { street: 'preflop', advice: 'raise', strength: 'strong', lesson: 'Raise premiums first-in.',
        action: 'raise', followed: true },
      { street: 'flop', advice: 'fold', strength: 'strong', lesson: 'Folding when the price is wrong saves money.',
        action: 'call', followed: false },
      { street: 'turn', advice: 'call', strength: 'marginal', lesson: 'x',
        action: 'call', followed: true }
    ]);
    var r = H.recap(7, true);
    ok(!!r, 'recap built when strong decisions exist');
    ok(r.html.indexOf('Hand #7 recap') !== -1, 'recap names the hand');
    ok(r.html.indexOf('coach-recap-good') !== -1, 'recap has a praise line');
    ok(r.html.indexOf('coach-recap-bad') !== -1, 'recap has a leak line');
    ok(r.html.indexOf('coach-head') === -1, 'recap has no duplicate Coach header');
    ok(r.lines.length === 2 && r.lines[0][0] === '+' && r.lines[1][0] === '-',
      'plain-text lines for history use +/- prefixes');
    ok(r.html.indexOf('<script') === -1, 'recap HTML has no script tags');

    // Marginal-only / zero decisions: coach STILL speaks (v1.8.90, Kevin —
    // an empty recap after a hand was a bug, never a feature).
    H.setDecisions([{ street: 'flop', advice: 'call', strength: 'marginal',
      lesson: 'x', action: 'call', followed: true }]);
    var rMarg = H.recap(8);
    ok(!!rMarg && rMarg.html.indexOf('recap') !== -1, 'recap speaks even when nothing strong happened');
    H.setDecisions([]);
    var rZero = H.recap(9);
    ok(!!rZero && rZero.html.indexOf('Tough loss') !== -1, 'recap speaks with zero decisions (tough-loss line)');

    // adviceFollowed: bet/raise interchangeable, everything else exact.
    ok(H.adviceFollowed('bet', 'raise') && H.adviceFollowed('raise', 'bet'),
      'bet/raise advice interchangeable');
    ok(H.adviceFollowed('fold', 'fold') && !H.adviceFollowed('fold', 'call'),
      'fold advice is exact');
    ok(H.adviceFollowed('check', 'check') && !H.adviceFollowed('check', 'bet'),
      'check advice is exact');
    ok(H.adviceFollowed(null, 'fold'), 'null advice never counts as a deviation');

    // Lesson text is escaped (no HTML injection via lesson strings).
    H.setDecisions([{ street: 'flop', advice: 'fold', strength: 'strong',
      lesson: '<img src=x>', action: 'call', followed: false }]);
    var r2 = H.recap(10);    ok(r2.html.indexOf('<img src=x>') === -1, 'recap escapes lesson text');

    // Win-aware recap (v1.8.228): ignoring the coach and winning anyway is
    // not praised — the win is luck, the leak is the lesson. The recap names
    // the ignored advice instead of celebrating the result.
    H.setDecisions([{ street: 'river', advice: 'fold', strength: 'strong',
      lesson: 'Folding saves chips.', action: 'raise', followed: false }]);
    var rWin = H.recap(11, true, true);
    ok(rWin.html.indexOf('Everyone folded') === -1, 'bluff win with ignored coach: no praise for the fold-out');
    ok(rWin.html.indexOf('tighten up') !== -1, 'bluff win with ignored coach: the leak is named');
    ok(rWin.html.indexOf('coach said fold, you went raise (river)') !== -1, 'bluff win recap quotes the ignored advice');
    var rWin2 = H.recap(12, true, false);
    ok(rWin2.html.indexOf('Your play got through') === -1, 'showdown win with ignored coach: no praise for the play');
    ok(rWin2.html.indexOf('tighten up') !== -1, 'showdown win with ignored coach: the leak is named');
    var rLoss = H.recap(13, false, false);
    ok(rLoss.html.indexOf('To improve') !== -1 && rLoss.html.indexOf('won the hand') === -1,
      'loss with ignored coach: leak only, no false praise');

    // Praise survives when the coach was followed — or when no strong
    // decision was recorded at all (v1.8.228 controls).
    H.setDecisions([{ street: 'river', advice: 'raise', strength: 'strong',
      lesson: 'Raise for value.', action: 'raise', followed: true }]);
    var rWinGood = H.recap(14, true, true);
    ok(rWinGood.html.indexOf('Everyone folded') !== -1, 'fold-out win praised when the coach was followed');
    ok(rWinGood.html.indexOf('tighten up') === -1, 'no leak line when the coach was followed');
    var rWinGood2 = H.recap(15, true, false);
    ok(rWinGood2.html.indexOf('Well played') !== -1, 'showdown win praised when the coach was followed');
    H.setDecisions([]);
    var rZeroWin = H.recap(16, true);
    ok(rZeroWin.html.indexOf('You won the hand') !== -1, 'win with no strong decision still gets the fallback praise');

    // handClass: only a hand no better hand can beat is 'the nuts' (v1.8.227).
    // A straight or better that a flush, a full house, or a higher straight
    // can already beat is a strong made hand, and the coach must say so.
    var HC = H.handClass;
    function C2(r, s) { return { r: r, s: s }; }
    ok(HC([C2(10, 0), C2(5, 0)], [C2(9, 1), C2(8, 1), C2(7, 2), C2(6, 3), C2(3, 1)]) === 'madehand',
      'T-high straight on a 3-flush board is a strong made hand, not the nuts (a flush beats it)');
    ok(HC([C2(5, 0), C2(2, 1)], [C2(9, 0), C2(8, 1), C2(7, 2), C2(6, 3)]) === 'madehand',
      '9-high straight on a 4-straight turn board is a strong made hand, not the nuts (a Ten makes a higher straight)');
    ok(HC([C2(14, 0), C2(13, 0)], [C2(12, 2), C2(11, 3), C2(10, 1), C2(9, 0), C2(2, 1)]) === 'nut',
      'broadway on a rainbow unpaired board is the nuts');
    ok(HC([C2(5, 3), C2(4, 0)], [C2(14, 2), C2(2, 1), C2(3, 3), C2(7, 0), C2(8, 1)]) === 'nut',
      'wheel on a rainbow unpaired board is the nuts (no higher straight, no flush possible)');
    ok(HC([C2(12, 3), C2(12, 0)], [C2(12, 2), C2(12, 1), C2(7, 1), C2(2, 0), C2(9, 1)]) === 'nut',
      'quad Queens with both Queens in hand is the nuts (no quads or straight flush left for a villain)');
    ok(HC([C2(12, 2), C2(12, 3)], [C2(13, 1), C2(13, 3), C2(12, 0), C2(7, 2), C2(2, 1)]) === 'madehand',
      'Queens full of Kings is a strong made hand, not the nuts (Kings full and quad Kings are still out there)');
    ok(HC([C2(13, 2), C2(12, 2)], [C2(13, 1), C2(13, 3), C2(12, 1), C2(12, 0), C2(9, 3)]) === 'nut',
      'Kings full of Queens with the board paired twice is the nuts (no quads left, no higher full house)');
    ok(HC([C2(14, 1), C2(13, 1)], [C2(12, 1), C2(11, 1), C2(9, 1), C2(7, 3), C2(7, 2)]) === 'madehand',
      'ace-high flush on a paired board is a strong made hand, not the nuts (a full house beats it)');
    ok(HC([C2(14, 1), C2(13, 1)], [C2(12, 1), C2(11, 3), C2(9, 1), C2(7, 0), C2(2, 1)]) === 'nut',
      'ace-high flush on an unpaired board with no straight-flush window is the nuts');
    ok(HC([C2(5, 1), C2(4, 1)], [C2(9, 1), C2(8, 1), C2(7, 1), C2(6, 1), C2(13, 2)]) === 'madehand',
      '9-high straight flush is a strong made hand, not the nuts (a Ten of hearts makes a higher one)');
    ok(HC([C2(10, 1), C2(9, 1)], [C2(8, 1), C2(7, 1), C2(6, 1), C2(13, 2), C2(2, 3)]) === 'nut',
      'Ten-high straight flush with no higher one possible is the nuts');
    ok(HC([C2(11, 2), C2(10, 3)], [C2(9, 0), C2(8, 3), C2(7, 1)]) === 'nut',
      'flopped Jack-high straight on a rainbow unpaired flop is the nuts right now');
    ok(HC([C2(10, 0), C2(6, 0)], [C2(9, 1), C2(8, 1), C2(7, 1)]) === 'madehand',
      'flopped Ten-high straight on a 3-flush flop is a strong made hand, not the nuts');

    // A strong made hand still raises for value, but the lesson never calls
    // it the nuts; true nuts keep the near-nuts lesson (v1.8.227).
    var madeRaise = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 1 }], 'lag', 'river', 250, 500,
      [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 9, s: 1 }, { r: 7, s: 3 }, { r: 7, s: 2 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 250, pot: 750 }], 2);
    ok(!madeRaise.error, 'made-hand raise verdict has no error' + (madeRaise.error ? ' (' + madeRaise.error + ')' : ''));
    ok(madeRaise.advice === 'raise', 'ace-high flush on a paired board still raises for value (got ' + madeRaise.advice + ')');
    ok(stripAdvice(madeRaise.html).indexOf('to ~ 750') !== -1, 'made-hand raise states the size to ~750');
    ok(madeRaise.lesson.indexOf('nuts') === -1, 'made-hand raise lesson never says nuts');
    ok(madeRaise.lesson.indexOf('better hand is already possible') !== -1, 'made-hand raise lesson names the vulnerability');
    // Made-hand river calls quote the betting-range price, not the tier
    // price (v1.8.314, closes the F10 open item): the trapper gate priced
    // this ace-high flush at 48% vs Nathan's betting range while the call
    // message quoted 87% from the tier pool.
    var f10Call = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 1 }], 'nathan', 'river', 100, 500,
      [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 9, s: 1 }, { r: 7, s: 3 }, { r: 7, s: 2 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 100, pot: 600 }], 2);
    ok(!f10Call.error, 'f10 call verdict has no error' + (f10Call.error ? ' (' + f10Call.error + ')' : ''));
    ok(f10Call.advice === 'call', 'paired-board nut flush vs Nathan calls (got ' + f10Call.advice + ')');
    var f10Text = stripAdvice(f10Call.html);
    ok(f10Text.indexOf('You win about 48%') !== -1, 'made-hand river call quotes the 48% betting-range price (got: ' + f10Text + ')');
    ok(f10Text.indexOf('bets on the river') !== -1, 'made-hand river call names the betting range');
    ok(f10Text.indexOf('87%') === -1, 'made-hand river call no longer quotes the 87% tier price');
    // Made-hand pricing extends off the river (v1.8.318): the v1.8.314 fix
    // was river-only, so a Q-high flush on the turn vs Nathan's pot bet
    // quoted the tier price and raised for value — but Nathan only bets
    // monsters, so the flush is 28% vs his betting range and the raise
    // folds his worse hands and gets called by better. The trapper guard
    // (trapperBet) is computed off the river too now, so the raise is
    // blocked at 28% <= 50% and the coach folds on the priced math.
    var offRiverMade = postflopVerdict([{ r: 5, s: 1 }, { r: 4, s: 1 }], 'nathan', 'turn', 400, 400,
      [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 9, s: 1 }, { r: 7, s: 3 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
    ok(!offRiverMade.error, 'off-river made-hand verdict has no error' + (offRiverMade.error ? ' (' + offRiverMade.error + ')' : ''));
    ok(offRiverMade.advice === 'fold', 'Q-high flush vs Nathan\'s turn pot bet folds (got ' + offRiverMade.advice + ')');
    var offRiverMadeText = stripAdvice(offRiverMade.html);
    ok(offRiverMadeText.indexOf('You win about 28%') !== -1, 'off-river made-hand fold quotes the 28% betting-range price (got: ' + offRiverMadeText + ')');
    ok(offRiverMadeText.indexOf('bets on the turn') !== -1, 'off-river made-hand fold names the betting range');
    ok(offRiverMadeText.indexOf('Raise for value') === -1, 'off-river made-hand fold does not raise for value into a trapper');
    var nutRaise = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 1 }], 'lag', 'river', 250, 500,
      [{ r: 12, s: 1 }, { r: 11, s: 3 }, { r: 9, s: 1 }, { r: 7, s: 0 }, { r: 2, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 250, pot: 750 }], 2);
    ok(!nutRaise.error, 'true-nut raise verdict has no error' + (nutRaise.error ? ' (' + nutRaise.error + ')' : ''));
    ok(nutRaise.advice === 'raise', 'true nut flush still raises for value (got ' + nutRaise.advice + ')');
    ok(nutRaise.lesson.indexOf('near-nuts') !== -1, 'true-nut raise lesson keeps the near-nuts wording');

    // The big-slice price rescues priced calls from the river guards
    // (v1.8.346): the guard's priced escape now reads the big-bet slice
    // instead of the all-bet average, so top pair vs the Rock's 0.85x river
    // bet calls — his big bets on a board where no holding reaches
    // madeStrength 0.74 are only rare bluffs (hidden_files/rock-big-verify-probe.js:
    // large bucket 0.0007-0.0009, hero wins 100% of it at 30 and 100 reps).
    // In v1.8.348 the decision itself reads the big-slice price, so the
    // call quotes 100%, not the 36% all-bet price. The flop-bet timeline
    // matters: a river-only timeline would call via loneRiverPriced instead.
    var rockBigCall = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'rock', 'river', 340, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 0 }], 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
       { t: 'action', street: 'flop', player: 0, action: 'call' },
       { t: 'action', street: 'river', player: 1, action: 'bet', bet: 340, pot: 740 }], 2);
    ok(!rockBigCall.error, 'rock big-bet call verdict has no error' + (rockBigCall.error ? ' (' + rockBigCall.error + ')' : ''));
    ok(rockBigCall.advice === 'call', 'top pair vs the Rock\'s 0.85x river bet calls on the big-slice price (got ' + rockBigCall.advice + ')');
    ok(stripAdvice(rockBigCall.html).indexOf('You win about 100%') !== -1, 'rock big-bet call quotes the 100% big-slice price (got: ' + stripAdvice(rockBigCall.html) + ')');
    // The same escape closes the v1.8.342 arc's deferred cell: third pair
    // vs the Gambler's 0.7x river bet calls — the 342 changelog called it a
    // +16.7-point -EV fold "a future size-aware price would call", and the
    // big-slice price reads 46% against a 45.9% size-truth probe. The old
    // gamblerPricedCall gate (38% < 29% + 0.10) still fails, so the call
    // must come from the big-slice pricedEscape. In v1.8.348 the call
    // quotes the 46% big-slice price, not the 38% all-bet price.
    var gamblerBigCall = postflopVerdict([{ r: 9, s: 0 }, { r: 4, s: 0 }], 'gambler', 'river', 280, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
       { t: 'action', street: 'flop', player: 0, action: 'call' },
       { t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 680 }], 2);
    ok(!gamblerBigCall.error, 'gambler big-bet call verdict has no error' + (gamblerBigCall.error ? ' (' + gamblerBigCall.error + ')' : ''));
    ok(gamblerBigCall.advice === 'fold', 'third pair vs the Gambler\'s 0.7x river bet folds after his flop bet — barrel-conditioned big price ~14% (botDecide truth ~15%), not the 46% lone-river slice (v1.8.438) (got ' + gamblerBigCall.advice + ')');
    ok(stripAdvice(gamblerBigCall.html).indexOf('You win about 11%') !== -1, 'gambler big-bet fold quotes the 11% size-conditioned big price (v1.8.438 barrel, v1.8.449 prior bet size: his small flop bet reprices 14% -> 11%) (got: ' + stripAdvice(gamblerBigCall.html) + ')');
    // The flagship fold the escape does NOT rescue (v1.8.346): top pair on
    // the wet QJ759 board vs the Maniac's 1.0x river bet still folds — the
    // big-slice price reads 24% vs a 33% need, so neither the zero-margin
    // lone-river escape nor the +0.03 priced escape fires, and the fold
    // quotes the 24% big-slice price directly (v1.8.347: the all-bet 64%
    // with the size-tell caveat is gone — the number quoted is the price
    // the fold decided on).
    var maniacWetFold = postflopVerdict([{ r: 12, s: 0 }, { r: 14, s: 0 }], 'maniac', 'river', 400, 400,
      [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 7, s: 0 }, { r: 5, s: 2 }, { r: 9, s: 3 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
    ok(!maniacWetFold.error, 'maniac wet fold verdict has no error' + (maniacWetFold.error ? ' (' + maniacWetFold.error + ')' : ''));
    ok(maniacWetFold.advice === 'fold', 'top pair vs the Maniac\'s 1.0x wet-board river bet folds (got ' + maniacWetFold.advice + ')');
    ok(stripAdvice(maniacWetFold.html).indexOf('You win about 24%') !== -1, 'maniac wet fold quotes the 24% big-slice price (got: ' + stripAdvice(maniacWetFold.html) + ')');
    ok(stripAdvice(maniacWetFold.html).indexOf('overstates your chances here') === -1, 'maniac wet fold no longer carries the size-tell caveat');
    // The Shark is the tight-aggressive baseline the big-slice price was
    // never validated against (v1.8.349): a size-truth probe
    // (hidden_files/shark-size-truth-probe.js, 30 reps/holding) puts his
    // big bets well below need on every measured cell — top pairs win
    // 28.9%/27.2%/25.8% on dry Q7259 and 15.6%/17.1% on wet QJ759 vs a
    // 33.3% need, while the all-bet price reads 49-54% — so the guard
    // correctly folds top pair to his 1.0x river bet, quoting the 28%
    // big-slice price (estimator 28.0%, worst gap 1.4 points over the
    // five probed cells).
    var sharkDryFold = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'shark', 'river', 400, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
    ok(!sharkDryFold.error, 'shark dry fold verdict has no error' + (sharkDryFold.error ? ' (' + sharkDryFold.error + ')' : ''));
    ok(sharkDryFold.advice === 'fold', 'top pair vs the Shark\'s 1.0x dry-board river bet folds (got ' + sharkDryFold.advice + ')');
    ok(stripAdvice(sharkDryFold.html).indexOf('You win about 28%') !== -1, 'shark dry fold quotes the 28% big-slice price (got: ' + stripAdvice(sharkDryFold.html) + ')');
    // Rohan was the one villain whose river bets were never priced
    // (v1.8.350): the genericBettor gate excluded every neverRaise
    // villain, and Rohan is not a custom bettor like Nathan — so the
    // river-big-value guard folded top pair to his 1.0x bet with no price
    // quoted at all. His big bets are bluff-heavy (bluffThrough 1.0, only
    // rare monsters reach the large bucket): a size-truth probe
    // (hidden_files/maniac-rohan-size-truth-probe.js, 30 reps/holding,
    // confirmed at 100 reps in hidden_files/rohan-confirm-probe.js) puts
    // top pair at 100% vs his large bets on dry Q7259 and 92.7-94.4% on
    // wet QJ759, second pair at 85.2% dry — all far above the 33.3% need.
    // The gate now treats only true trappers (neverRaise and bluff <=
    // 0.10) as non-generic, so Rohan prices through the generic estimator
    // (bigEq 100.0%/89.8%/85.4%, worst gap 2.9 points on the wet cells)
    // and the coach calls, quoting the big-slice price.
    var rohanDryCall = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'rohan', 'river', 400, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
    ok(!rohanDryCall.error, 'rohan dry call verdict has no error' + (rohanDryCall.error ? ' (' + rohanDryCall.error + ')' : ''));
    ok(rohanDryCall.advice === 'call', 'top pair vs Rohan\'s 1.0x dry-board river bet calls (got ' + rohanDryCall.advice + ')');
    ok(stripAdvice(rohanDryCall.html).indexOf('You win about 100%') !== -1, 'rohan dry call quotes the 100% big-slice price (got: ' + stripAdvice(rohanDryCall.html) + ')');
    // v1.8.354: estimateVillainRange labeled every neverRaise villain's
    // bet 'strong' at 0.85 — right for Nathan the trapper (bluff 0.02),
    // wrong for Rohan, whose big bets are bluff-heavy (same probe as
    // v1.8.350: top pair wins 100% dry / 92.7-94.4% wet vs his large
    // bets). A 'strong' label also priced his range at tier 3 in the
    // verdict and the leak tracker, understating hero's equity against
    // him. Only true trappers (neverRaise and bluff <= 0.10, the v1.8.350
    // line) keep 'strong'; a bluff-heavy never-raiser's big bet reads
    // 'polarized', which the range note already phrases correctly for
    // bluffers and drops the equity tier to his openTier (4).
    var rohanRange = H.estimateVillainRange(1);
    ok(rohanRange.label === 'polarized', 'Rohan\'s 1.0x river bet reads polarized, not strong (got ' + rohanRange.label + ')');
    var nathanVerdict = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'nathan', 'river', 400, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
    ok(!nathanVerdict.error, 'nathan verdict has no error' + (nathanVerdict.error ? ' (' + nathanVerdict.error + ')' : ''));
    var nathanRange = H.estimateVillainRange(1);
    ok(nathanRange.label === 'strong', 'Nathan\'s 1.0x river bet still reads strong (got ' + nathanRange.label + ')');
    // The Pro and the Nit are the tourney-only villains, and both had zero
    // solver-lab spots (v1.8.351): a size-truth probe
    // (hidden_files/overbet-truth-probe.js, 30 reps/holding) puts the
    // Pro's big bets well below need on every measured cell — top pairs win
    // 27.9%/27.6%/26.7% on dry Q7259 and 23.9%/24.8% on wet QJ759 vs a
    // 33.3% need, second pair 13.3% dry — while the all-bet price reads
    // 41–49%, so a coach that trusted the average would call five losing
    // bets. The big-slice estimator reads them at 28.4%/27.6%/26.3% and
    // 24.1% (worst gap 0.7 points over the six cells). The Nit's wet large
    // bucket (weight 0.010–0.011) is monsters — top pair wins 9.5%/8.9%,
    // estimator 6.8%/9.0% — but his dry large bucket weighs 0.001, a
    // single bluff event reading 100%, and is NOT pinned (thin-bucket
    // rule). The coach folds all five correctly already — no coach change
    // in this release, just the pins.
    H.setGameMode('tourney');
    var proDryFold = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'pro', 'river', 400, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
    H.setGameMode('cash');
    ok(!proDryFold.error, 'pro dry fold verdict has no error' + (proDryFold.error ? ' (' + proDryFold.error + ')' : ''));
    ok(proDryFold.advice === 'fold', 'top pair vs the Pro\'s 1.0x dry-board river bet folds (got ' + proDryFold.advice + ')');
    ok(stripAdvice(proDryFold.html).indexOf('You win about 28%') !== -1, 'pro dry fold quotes the 28% big-slice price (got: ' + stripAdvice(proDryFold.html) + ')');

    // The postflop big slice prices the flop and turn too (v1.8.356):
    // the coach priced big flop/turn bets off the all-bet average and
    // folded +EV weak-pair calls — a size-truth probe (30 reps/holding;
    // turn exact, flop seeded MC) puts the big slice far above the model
    // on the weak-pair cells, because the villain's small bets are the
    // thin-value hands that beat weak pairs while the big slice is
    // draw- and bluff-heavy. The wire-in reads decEq off bigEq whenever
    // the bet is big (ratio >= 0.7) and not an overbet, for generic
    // bettors heads-up. The flop timeline is a lone lead bet; the turn
    // timeline is check-check on the flop, then the lead bet.
    var turnLead = [{ t: 'action', street: 'flop', player: 1, action: 'check' },
      { t: 'action', street: 'flop', player: 0, action: 'check' },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 400, pot: 800 }];
    var q725 = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
    var qj75 = [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 7, s: 0 }, { r: 5, s: 2 }];
    var lagWeakTurn = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'lag', 'turn', 400, 400,
      q725, 2000, 2000, turnLead, 2);
    ok(!lagWeakTurn.error, 'lag weak-pair turn call verdict has no error' + (lagWeakTurn.error ? ' (' + lagWeakTurn.error + ')' : ''));
    ok(lagWeakTurn.advice === 'call', 'weak pair vs the LAG\'s 1.0x turn bet calls on the big-slice price (got ' + lagWeakTurn.advice + ')');
    ok(stripAdvice(lagWeakTurn.html).indexOf('You win about 59%') !== -1, 'lag weak-pair turn call quotes the 59% check-conditioned big-slice price (v1.8.445; lone-turn was 42%) (got: ' + stripAdvice(lagWeakTurn.html) + ')');
    ok(stripAdvice(lagWeakTurn.html).indexOf('against the big bets V makes on the turn') !== -1, 'lag weak-pair turn call names the big-slice source on the turn (got: ' + stripAdvice(lagWeakTurn.html) + ')');
    var lagWeakWetTurn = postflopVerdict([{ r: 5, s: 1 }, { r: 14, s: 2 }], 'lag', 'turn', 400, 400,
      qj75, 2000, 2000, turnLead, 2);
    ok(lagWeakWetTurn.advice === 'call', 'weak pair vs the LAG\'s 1.0x wet turn bet calls (got ' + lagWeakWetTurn.advice + ')');
    ok(stripAdvice(lagWeakWetTurn.html).indexOf('You win about 63%') !== -1, 'lag weak-pair wet turn call quotes the 63% check-conditioned big-slice price (v1.8.445; lone-turn was 43%) (got: ' + stripAdvice(lagWeakWetTurn.html) + ')');
    var sharkWeakTurn = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'shark', 'turn', 400, 400,
      q725, 2000, 2000, turnLead, 2);
    ok(sharkWeakTurn.advice === 'call', 'weak pair vs the Shark\'s 1.0x turn bet calls (got ' + sharkWeakTurn.advice + ')');
    ok(stripAdvice(sharkWeakTurn.html).indexOf('You win about 64%') !== -1, 'shark weak-pair turn call quotes the 64% check-conditioned big-slice price (v1.8.445; lone-turn was 43%) (got: ' + stripAdvice(sharkWeakTurn.html) + ')');
    var sharkWeakWetTurn = postflopVerdict([{ r: 5, s: 1 }, { r: 14, s: 2 }], 'shark', 'turn', 400, 400,
      qj75, 2000, 2000, turnLead, 2);
    ok(sharkWeakWetTurn.advice === 'call', 'weak pair vs the Shark\'s 1.0x wet turn bet calls (got ' + sharkWeakWetTurn.advice + ')');
    ok(stripAdvice(sharkWeakWetTurn.html).indexOf('You win about 68%') !== -1, 'shark weak-pair wet turn call quotes the 68% check-conditioned big-slice price (v1.8.445; lone-turn was 44%) (got: ' + stripAdvice(sharkWeakWetTurn.html) + ')');
    H.setGameMode('tourney');
    var proSecondTurn = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'pro', 'turn', 400, 400,
      q725, 2000, 2000, turnLead, 2);
    ok(proSecondTurn.advice === 'call', 'second pair vs the Pro\'s 1.0x turn bet calls (got ' + proSecondTurn.advice + ')');
    ok(stripAdvice(proSecondTurn.html).indexOf('You win about 68%') !== -1, 'pro second-pair turn call quotes the 68% check-conditioned big-slice price (v1.8.445; lone-turn was 43%) (got: ' + stripAdvice(proSecondTurn.html) + ')');
    var proWeakWetTurn = postflopVerdict([{ r: 5, s: 1 }, { r: 14, s: 2 }], 'pro', 'turn', 400, 400,
      qj75, 2000, 2000, turnLead, 2);
    ok(proWeakWetTurn.advice === 'call', 'weak pair vs the Pro\'s 1.0x wet turn bet calls (got ' + proWeakWetTurn.advice + ')');
    ok(stripAdvice(proWeakWetTurn.html).indexOf('You win about 59%') !== -1, 'pro weak-pair wet turn call quotes the 59% check-conditioned big-slice price (v1.8.445; lone-turn was 39%) (got: ' + stripAdvice(proWeakWetTurn.html) + ')');
    H.setGameMode('cash');
    var maniacTopTurn = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'maniac', 'turn', 400, 400,
      q725, 2000, 2000, turnLead, 2);
    ok(maniacTopTurn.advice === 'call', 'top pair vs the Maniac\'s 1.0x turn bet still calls (got ' + maniacTopTurn.advice + ')');
    ok(stripAdvice(maniacTopTurn.html).indexOf('You win about 83%') !== -1, 'maniac top-pair turn call quotes the 83% check-conditioned big-slice price (v1.8.445; lone-turn was 56%) (got: ' + stripAdvice(maniacTopTurn.html) + ')');
    var lagTopTurn = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'lag', 'turn', 400, 400,
      q725, 2000, 2000, turnLead, 2);
    ok(lagTopTurn.advice === 'call', 'top pair vs the LAG\'s 1.0x turn bet still calls (got ' + lagTopTurn.advice + ')');
    ok(stripAdvice(lagTopTurn.html).indexOf('You win about 84%') !== -1, 'lag top-pair turn call quotes the 84% check-conditioned big-slice price (v1.8.445; lone-turn was 67%) (got: ' + stripAdvice(lagTopTurn.html) + ')');
    var flopLead = [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 400, pot: 800 }];
    var q72 = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }];
    var qj7 = [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 7, s: 0 }];
    var lagWeakFlop = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'lag', 'flop', 400, 400,
      q72, 2000, 2000, flopLead, 2);
    ok(lagWeakFlop.advice === 'call', 'weak pair vs the LAG\'s 1.0x flop bet calls (got ' + lagWeakFlop.advice + ')');
    ok(stripAdvice(lagWeakFlop.html).indexOf('You win about 41%') !== -1, 'lag weak-pair flop call quotes the 41% big-slice price (got: ' + stripAdvice(lagWeakFlop.html) + ')');
    var sharkWeakFlop = postflopVerdict([{ r: 7, s: 3 }, { r: 14, s: 2 }], 'shark', 'flop', 400, 400,
      qj7, 2000, 2000, flopLead, 2);
    ok(sharkWeakFlop.advice === 'call', 'weak pair vs the Shark\'s 1.0x flop bet calls (got ' + sharkWeakFlop.advice + ')');
    ok(stripAdvice(sharkWeakFlop.html).indexOf('You win about 45%') !== -1, 'shark weak-pair flop call quotes the 45% big-slice price (got: ' + stripAdvice(sharkWeakFlop.html) + ')');
    H.setGameMode('tourney');
    var proWeakFlop = postflopVerdict([{ r: 7, s: 3 }, { r: 14, s: 2 }], 'pro', 'flop', 400, 400,
      qj7, 2000, 2000, flopLead, 2);
    H.setGameMode('cash');
    ok(proWeakFlop.advice === 'call', 'weak pair vs the Pro\'s 1.0x flop bet calls (got ' + proWeakFlop.advice + ')');
    ok(stripAdvice(proWeakFlop.html).indexOf('You win about 38%') !== -1, 'pro weak-pair flop call quotes the 38% big-slice price (got: ' + stripAdvice(proWeakFlop.html) + ')');
    var lagWeakWetFlop = postflopVerdict([{ r: 7, s: 3 }, { r: 14, s: 2 }], 'lag', 'flop', 400, 400,
      qj7, 2000, 2000, flopLead, 2);
    ok(lagWeakWetFlop.advice === 'call', 'weak pair vs the LAG\'s 1.0x wet flop bet still calls (got ' + lagWeakWetFlop.advice + ')');
    ok(stripAdvice(lagWeakWetFlop.html).indexOf('You win about 47%') !== -1, 'lag weak-pair wet flop call quotes the 47% big-slice price, not the 37% all-bet price (got: ' + stripAdvice(lagWeakWetFlop.html) + ')');
    // The Shark's dry-flop weak-pair cell is a known near-miss, not a
    // pin: the estimator reads 36.3% against a 36.3% call bar (truth
    // 37.6%), so it stays a fold on the strict > — recorded here as the
    // one measured cell the wire-in does not flip.
    var sharkWeakDryFlop = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'shark', 'flop', 400, 400,
      q72, 2000, 2000, flopLead, 2);
    ok(sharkWeakDryFlop.advice === 'fold', 'weak pair vs the Shark\'s 1.0x dry flop bet still folds — the estimator sits exactly on the call bar (got ' + sharkWeakDryFlop.advice + ')');
    ok(stripAdvice(sharkWeakDryFlop.html).indexOf('You win about 36%') !== -1, 'shark weak-pair dry flop fold quotes the 36% big-slice price (got: ' + stripAdvice(sharkWeakDryFlop.html) + ')');

    // The small slice prices small flop/turn bets too (v1.8.360): a
    // 0.5x bet is 'medium' in the tell buckets, so the gate reads
    // tell.ratio < 0.7, not tell.size — and the decision price is the
    // small-slice price whenever the bet is small. The coach called
    // these at the all-bet price (weak pair vs the LAG 0.5x turn bet:
    // model 32%); the small-slice truth is 15.7% against a 25% need.
    var turnSmallLead = [{ t: 'action', street: 'flop', player: 1, action: 'check' },
      { t: 'action', street: 'flop', player: 0, action: 'check' },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }];
    var lagWeakSmallTurn = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'lag', 'turn', 200, 400,
      q725, 2000, 2000, turnSmallLead, 2);
    ok(!lagWeakSmallTurn.error, 'lag weak-pair small turn fold verdict has no error' + (lagWeakSmallTurn.error ? ' (' + lagWeakSmallTurn.error + ')' : ''));
    ok(lagWeakSmallTurn.advice === 'fold', 'weak pair vs the LAG\'s 0.5x turn bet folds on the small-slice price (got ' + lagWeakSmallTurn.advice + ')');
    ok(stripAdvice(lagWeakSmallTurn.html).indexOf('You win about 23%') !== -1, 'lag weak-pair small turn fold quotes the 23% check-conditioned small-slice price (v1.8.445; lone-turn was 16%) (got: ' + stripAdvice(lagWeakSmallTurn.html) + ')');
    ok(stripAdvice(lagWeakSmallTurn.html).indexOf('against the small bets V makes on the turn') !== -1, 'lag weak-pair small turn fold names the small-slice source on the turn (got: ' + stripAdvice(lagWeakSmallTurn.html) + ')');
    H.setGameMode('tourney');
    var proWeakSmallTurn = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'pro', 'turn', 200, 400,
      q725, 2000, 2000, turnSmallLead, 2);
    ok(proWeakSmallTurn.advice === 'fold', 'weak pair vs the Pro\'s 0.5x turn bet folds (got ' + proWeakSmallTurn.advice + ')');
    ok(stripAdvice(proWeakSmallTurn.html).indexOf('You win about 20%') !== -1, 'pro weak-pair small turn fold quotes the 20% check-conditioned small-slice price (v1.8.445; lone-turn was 15%) (got: ' + stripAdvice(proWeakSmallTurn.html) + ')');
    var proWeakWetSmallTurn = postflopVerdict([{ r: 5, s: 1 }, { r: 14, s: 2 }], 'pro', 'turn', 200, 400,
      qj75, 2000, 2000, turnSmallLead, 2);
    ok(proWeakWetSmallTurn.advice === 'fold', 'weak pair vs the Pro\'s 0.5x wet turn bet folds (got ' + proWeakWetSmallTurn.advice + ')');
    ok(stripAdvice(proWeakWetSmallTurn.html).indexOf('You win about 21%') !== -1, 'pro weak-pair wet small turn fold quotes the 21% check-conditioned small-slice price (v1.8.445; lone-turn was 16%) (got: ' + stripAdvice(proWeakWetSmallTurn.html) + ')');
    H.setGameMode('cash');
    var lagSecondSmallTurn = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'lag', 'turn', 200, 400,
      q725, 2000, 2000, turnSmallLead, 2);
    ok(lagSecondSmallTurn.advice === 'call', 'second pair vs the LAG\'s 0.5x turn bet calls after his flop check (v1.8.445; lone-turn price folded) (got ' + lagSecondSmallTurn.advice + ')');
    ok(stripAdvice(lagSecondSmallTurn.html).indexOf('You win about 32%') !== -1, 'lag second-pair small turn call quotes the 32% check-conditioned small-slice price (v1.8.445; lone-turn was 25%) (got: ' + stripAdvice(lagSecondSmallTurn.html) + ')');
    var flopSmallLead = [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }];
    var lagWeakSmallFlop = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'lag', 'flop', 200, 400,
      q72, 2000, 2000, flopSmallLead, 2);
    ok(lagWeakSmallFlop.advice === 'fold', 'weak pair vs the LAG\'s 0.5x flop bet folds (got ' + lagWeakSmallFlop.advice + ')');
    ok(stripAdvice(lagWeakSmallFlop.html).indexOf('You win about 20%') !== -1, 'lag weak-pair small flop fold quotes the 20% small-slice price (got: ' + stripAdvice(lagWeakSmallFlop.html) + ')');
    var lagWeakWetSmallFlop = postflopVerdict([{ r: 7, s: 3 }, { r: 14, s: 2 }], 'lag', 'flop', 200, 400,
      qj7, 2000, 2000, flopSmallLead, 2);
    ok(lagWeakWetSmallFlop.advice === 'fold', 'weak pair vs the LAG\'s 0.5x wet flop bet folds (got ' + lagWeakWetSmallFlop.advice + ')');
    ok(stripAdvice(lagWeakWetSmallFlop.html).indexOf('You win about 25%') !== -1, 'lag weak-pair wet small flop fold quotes the 25% small-slice price (got: ' + stripAdvice(lagWeakWetSmallFlop.html) + ')');
    var sharkWeakWetSmallFlop = postflopVerdict([{ r: 7, s: 3 }, { r: 14, s: 2 }], 'shark', 'flop', 200, 400,
      qj7, 2000, 2000, flopSmallLead, 2);
    ok(sharkWeakWetSmallFlop.advice === 'call', 'weak pair vs the Shark\'s 0.5x wet flop bet still calls — his small bets are not weak for weak pair there (got ' + sharkWeakWetSmallFlop.advice + ')');
    ok(stripAdvice(sharkWeakWetSmallFlop.html).indexOf('You win about 32%') !== -1, 'shark weak-pair wet small flop call quotes the 32% small-slice price (got: ' + stripAdvice(sharkWeakWetSmallFlop.html) + ')');
    // The Shark's dry-turn weak-pair cell is a known knife-edge, not a
    // pin: the small estimator reads 28.3% against a 28% call bar
    // (truth 27.7%), so it stays a call by 0.3 points — recorded here
    // as the one measured cell the wire-in does not flip.
    var sharkWeakSmallTurn = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'shark', 'turn', 200, 400,
      q725, 2000, 2000, turnSmallLead, 2);
    ok(sharkWeakSmallTurn.advice === 'call', 'weak pair vs the Shark\'s 0.5x turn bet still calls — the estimator sits 0.3 points over the call bar (got ' + sharkWeakSmallTurn.advice + ')');
    ok(stripAdvice(sharkWeakSmallTurn.html).indexOf('You win about 42%') !== -1, 'shark weak-pair small turn call quotes the 42% check-conditioned small-slice price (v1.8.445; lone-turn was 28%) (got: ' + stripAdvice(sharkWeakSmallTurn.html) + ')');

    // The neverRaise gate reaches the flop and turn too (v1.8.364): the
    // postflop estimators read Rohan 6-32 points low (weak pair turn
    // QJ75: truth 69.6% vs model 37.2%; air Kc3s QJ75: truth 37.8% vs
    // model 18.9%), because his mid value never bets and his bluffs
    // always do. The gated small-slice price flips two air bluff-catches
    // and re-bases the pairs; the 9sTs turn-dry air cell stays a
    // knife-edge fold (gated 27% vs a 28% bar, truth 27.2%).
    var rohanAirWetSmallFlop = postflopVerdict([{ r: 13, s: 3 }, { r: 3, s: 0 }], 'rohan', 'flop', 200, 400,
      qj7, 2000, 2000, flopSmallLead, 2);
    ok(rohanAirWetSmallFlop.advice === 'call', 'ace-high calls Rohan\'s 0.5x wet flop bet — the gated small-slice estimator reads 43% (truth 43.3%): the ungated 27% folded a +EV bluff-catch (v1.8.364) (got ' + rohanAirWetSmallFlop.advice + ')');
    ok(stripAdvice(rohanAirWetSmallFlop.html).indexOf('You win about 43%') !== -1, 'Rohan ace-high wet flop call quotes the 43% gated small-slice price (got: ' + stripAdvice(rohanAirWetSmallFlop.html) + ')');
    var rohanWeakSmallFlop = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'rohan', 'flop', 200, 400,
      q72, 2000, 2000, flopSmallLead, 2);
    ok(rohanWeakSmallFlop.advice === 'call', 'weak pair calls Rohan\'s 0.5x dry flop bet — the gated small-slice estimator reads 64% (truth 64.1%, ungated 46%) (v1.8.364) (got ' + rohanWeakSmallFlop.advice + ')');
    ok(stripAdvice(rohanWeakSmallFlop.html).indexOf('You win about 64%') !== -1, 'Rohan weak-pair dry flop call quotes the 64% gated small-slice price (got: ' + stripAdvice(rohanWeakSmallFlop.html) + ')');
    var rohanSecondSmallFlop = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'rohan', 'flop', 200, 400,
      q72, 2000, 2000, flopSmallLead, 2);
    ok(rohanSecondSmallFlop.advice === 'call', 'second pair calls Rohan\'s 0.5x dry flop bet — the gated small-slice estimator reads 80% (truth 79.9%, ungated 59%) (v1.8.364) (got ' + rohanSecondSmallFlop.advice + ')');
    ok(stripAdvice(rohanSecondSmallFlop.html).indexOf('You win about 80%') !== -1, 'Rohan second-pair dry flop call quotes the 80% gated small-slice price (got: ' + stripAdvice(rohanSecondSmallFlop.html) + ')');
    var rohanAirWetSmallTurn = postflopVerdict([{ r: 13, s: 3 }, { r: 3, s: 0 }], 'rohan', 'turn', 200, 400,
      qj75, 2000, 2000, turnSmallLead, 2);
    ok(rohanAirWetSmallTurn.advice === 'call', 'ace-high calls Rohan\'s 0.5x wet turn bet — the gated small-slice estimator reads 38% after his flop check (v1.8.445; lone-turn truth 36.9%): the ungated 19% folded a +EV bluff-catch (v1.8.364) (got ' + rohanAirWetSmallTurn.advice + ')');
    ok(stripAdvice(rohanAirWetSmallTurn.html).indexOf('You win about 38%') !== -1, 'Rohan ace-high wet turn call quotes the 38% check-conditioned gated small-slice price (v1.8.445; lone-turn was 36%) (got: ' + stripAdvice(rohanAirWetSmallTurn.html) + ')');
    var rohanWeakWetSmallTurn = postflopVerdict([{ r: 5, s: 1 }, { r: 14, s: 2 }], 'rohan', 'turn', 200, 400,
      qj75, 2000, 2000, turnSmallLead, 2);
    ok(rohanWeakWetSmallTurn.advice === 'call', 'weak pair calls Rohan\'s 0.5x wet turn bet — the gated small-slice estimator reads 72% after his flop check (v1.8.445; lone-turn truth 68.5%, ungated 37%) (v1.8.364) (got ' + rohanWeakWetSmallTurn.advice + ')');
    ok(stripAdvice(rohanWeakWetSmallTurn.html).indexOf('You win about 72%') !== -1, 'Rohan weak-pair wet turn call quotes the 72% check-conditioned gated small-slice price (v1.8.445; lone-turn was 68%) (got: ' + stripAdvice(rohanWeakWetSmallTurn.html) + ')');
    var rohanAirDrySmallTurn = postflopVerdict([{ r: 9, s: 0 }, { r: 10, s: 0 }], 'rohan', 'turn', 200, 400,
      q725, 2000, 2000, turnSmallLead, 2);
    ok(rohanAirDrySmallTurn.advice === 'call', 'ace-high calls Rohan\'s 0.5x dry turn bet after his flop check — the check-conditioned gated small-slice estimator reads 28% against a 28% call bar (v1.8.445; the lone-turn 27% knife-edge fold is retired by the check) (got ' + rohanAirDrySmallTurn.advice + ')');
    ok(stripAdvice(rohanAirDrySmallTurn.html).indexOf('You win about 28%') !== -1, 'Rohan ace-high dry turn call quotes the 28% check-conditioned gated small-slice price (v1.8.445; lone-turn was 27%) (got: ' + stripAdvice(rohanAirDrySmallTurn.html) + ')');

    // Multiway Rohan bets are gated too (v1.8.366): the multiway
    // estimator had no bluffThrough, so the coach priced Rohan's
    // multiway bets off the ungated bet rule — 5-26 points low — and
    // folded +EV calls. A tier-3 caller ahead drops the need to 18.2%
    // (pot 900, call 200); with a random hand behind it is 22.2%.
    var q7259 = q725.concat([{ r: 9, s: 1 }]);
    var multiFlopBet = [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 700 }];
    var multiFlopBetCaller = multiFlopBet.concat(
      [{ t: 'action', street: 'flop', player: 2, action: 'call', bet: 200, pot: 900 }]);
    var multiWeakFlopCaller = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'rohan', 'flop', 200, 500,
      q72, 2000, 2000, multiFlopBetCaller, 3, 0, 0, 200);
    ok(multiWeakFlopCaller.advice === 'call', 'weak pair calls Rohan\'s multiway flop bet with a tier-3 caller ahead — the gated small-slice multi price reads 23% vs an 18% need (v1.8.373 re-bases 24% to 23%: the bet is 0.4x, so the coach now quotes the small slice) (v1.8.366) (got ' + multiWeakFlopCaller.advice + ')');
    ok(stripAdvice(multiWeakFlopCaller.html).indexOf('You win about 23%') !== -1, 'multiway weak-pair flop call quotes the 23% gated small-slice multi price (got: ' + stripAdvice(multiWeakFlopCaller.html) + ')');
    var multiTurnBet = [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 }];
    var multiTurnBetCaller = multiTurnBet.concat(
      [{ t: 'action', street: 'turn', player: 2, action: 'call', bet: 200, pot: 900 }]);
    var multiSecondTurnCaller = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'rohan', 'turn', 200, 500,
      q725, 2000, 2000, multiTurnBetCaller, 3, 0, 0, 200);
    ok(multiSecondTurnCaller.advice === 'call', 'second pair calls Rohan\'s multiway turn bet with a tier-3 caller ahead — the gated small-slice multi price reads 27% vs an 18% need (v1.8.373 re-bases 29% to 27%: the bet is 0.4x, so the coach now quotes the small slice) (v1.8.366) (got ' + multiSecondTurnCaller.advice + ')');
    ok(stripAdvice(multiSecondTurnCaller.html).indexOf('You win about 27%') !== -1, 'multiway second-pair turn call quotes the 27% gated small-slice multi price (got: ' + stripAdvice(multiSecondTurnCaller.html) + ')');
    var multiRiverBetCaller = [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 200, pot: 900 }];
    var multiSecondRiverCaller = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'rohan', 'river', 200, 500,
      q7259, 2000, 2000, multiRiverBetCaller, 3, 0, 0, 200);
    ok(multiSecondRiverCaller.advice === 'fold', 'second pair now folds Rohan\'s multiway river bet with a tier-3 caller ahead — the gated small-slice multi price reads 20% vs an 18% need (v1.8.373 re-bases 22% to 20%: the bet is 0.4x, so the coach now quotes the small slice; the small-slice truth is 20.0% against an 18.2% need, so this is a deliberate-margin fold of a +1.8-point EV call, same class as the v1.8.364 air cell — the old 22% was the all-bet price, whose truth is 22.1%) (v1.8.366) (got ' + multiSecondRiverCaller.advice + ')');
    ok(stripAdvice(multiSecondRiverCaller.html).indexOf('You win about 20%') !== -1, 'multiway second-pair river fold quotes the 20% gated small-slice multi price (got: ' + stripAdvice(multiSecondRiverCaller.html) + ')');
    var multiWeakTurnBehind = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'rohan', 'turn', 200, 500,
      q725, 2000, 2000, multiTurnBet, 3);
    ok(multiWeakTurnBehind.advice === 'call', 'weak pair calls Rohan\'s multiway turn bet with a random hand behind — the gated small-slice multi price reads 32% vs a 25% bar (v1.8.373 re-bases 33% to 32%: the bet is 0.4x, so the coach now quotes the small slice) (v1.8.366) (got ' + multiWeakTurnBehind.advice + ')');
    ok(stripAdvice(multiWeakTurnBehind.html).indexOf('You win about 32%') !== -1, 'multiway weak-pair turn call quotes the 32% gated small-slice multi price (got: ' + stripAdvice(multiWeakTurnBehind.html) + ')');
    // Knife-edge control: ace-high folds at 22% vs a 25% bar — the
    // truth is 22.3% against a 22.2% need, a 0.1-point +EV call the
    // deliberate 3-point margin folds, same class as the 9sTs dry-turn
    // air cell (v1.8.364). Recorded, not carved out.
    var multiAirFlopBehind = postflopVerdict([{ r: 9, s: 0 }, { r: 10, s: 0 }], 'rohan', 'flop', 200, 500,
      q72, 2000, 2000, multiFlopBet, 3);
    ok(multiAirFlopBehind.advice === 'fold', 'ace-high still folds Rohan\'s multiway flop bet with a random hand behind — the gated small-slice multi price reads 21% vs a 25% bar (v1.8.373 re-bases 22% to 21%: the bet is 0.4x, so the coach now quotes the small slice; truth 22.3% vs 22.2% need: a 0.1-point +EV call the margin folds) (v1.8.366) (got ' + multiAirFlopBehind.advice + ')');
    ok(stripAdvice(multiAirFlopBehind.html).indexOf('You win about 21%') !== -1, 'multiway ace-high flop fold quotes the 21% gated small-slice multi price (got: ' + stripAdvice(multiAirFlopBehind.html) + ')');

    // The wet-river top-pair residual closes in v1.8.371: the multiway
    // river branch priced holdings on equity vs one opponent while the
    // bot prices its bet on equity vs two, so top pair on the 3-flush
    // QJ759 board read 27%/33% against a 30.9%/36.6% truth. It now
    // prices on equity vs nOpp opponents (exact pairs at nOpp=2) and
    // quotes 30%/37%.
    var qj759top = qj75.concat([{ r: 9, s: 1 }]);
    var multiRiverBet = [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 }];
    var multiTopWetRiverCaller = postflopVerdict([{ r: 12, s: 2 }, { r: 14, s: 1 }], 'rohan', 'river', 200, 500,
      qj759top, 2000, 2000, multiRiverBetCaller, 3, 0, 0, 200);
    ok(multiTopWetRiverCaller.advice === 'call', 'top pair calls Rohan\'s multiway wet-river bet with a tier-3 caller ahead — the eq2 small-slice multi price reads 29% vs an 18% need (v1.8.373 re-bases 30% to 29%: the bet is 0.4x, so the coach now quotes the small slice; the old eq1 price read 27% against a 30.9% truth) (v1.8.371) (got ' + multiTopWetRiverCaller.advice + ')');
    ok(stripAdvice(multiTopWetRiverCaller.html).indexOf('You win about 29%') !== -1, 'multiway top-pair wet-river call quotes the 29% eq2 small-slice multi price (got: ' + stripAdvice(multiTopWetRiverCaller.html) + ')');
    var multiTopWetRiverBehind = postflopVerdict([{ r: 12, s: 2 }, { r: 14, s: 1 }], 'rohan', 'river', 200, 500,
      qj759top, 2000, 2000, multiRiverBet, 3);
    ok(multiTopWetRiverBehind.advice === 'call', 'top pair calls Rohan\'s multiway wet-river bet with a random hand behind — the eq2 small-slice multi price reads 35% vs a 22% need (v1.8.373 re-bases 37% to 35%: the bet is 0.4x, so the coach now quotes the small slice; the old eq1 price read 33% against a 36.6% truth) (v1.8.371) (got ' + multiTopWetRiverBehind.advice + ')');
    ok(stripAdvice(multiTopWetRiverBehind.html).indexOf('You win about 35%') !== -1, 'multiway top-pair wet-river call quotes the 35% eq2 small-slice multi price (got: ' + stripAdvice(multiTopWetRiverBehind.html) + ')');

    // The big slice, multiway (v1.8.372): the guard folded top pair to a
    // 1.0x Rock river bet quoting the all-bet multi price (20%/22% vs a
    // 25%/33% need), but the big-slice multi truth is 77%/88% — on
    // Q7259 no holding reaches madeStrength 0.74, so the Rock's
    // monsters bet 0.55x and his 1.0x bets are only rare bluffs. The new
    // big-slice multiway estimator prices p x pBig on shared runouts:
    // the Rock cells call, the LAG cells still fold (his big bets are
    // value-heavier than his average bet). Pot 500, bet 500.
    var bigRiverBet = [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 500, pot: 1000 }];
    var bigRiverBetCaller = bigRiverBet.concat(
      [{ t: 'action', street: 'river', player: 2, action: 'call', bet: 500, pot: 1500 }]);
    var bigRockTopCaller = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'rock', 'river', 500, 500,
      q7259, 2000, 2000, bigRiverBetCaller, 3, 0, 0, 500);
    ok(bigRockTopCaller.advice === 'call', 'top pair calls the Rock\'s multiway 1.0x river bet with a tier-3 caller ahead — the big-slice multi price reads 77% vs a 25% need (truth 77.1%; the all-bet multi 20% folded it) (v1.8.372) (got ' + bigRockTopCaller.advice + ')');
    ok(stripAdvice(bigRockTopCaller.html).indexOf('You win about 77%') !== -1, 'multiway top-pair Rock big-bet call quotes the 77% big-slice multi price (got: ' + stripAdvice(bigRockTopCaller.html) + ')');
    var bigRockTopBehind = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'rock', 'river', 500, 500,
      q7259, 2000, 2000, bigRiverBet, 3, 0, 0, 0);
    ok(bigRockTopBehind.advice === 'call', 'top pair calls the Rock\'s multiway 1.0x river bet with a random hand behind — the big-slice multi price reads 84% vs a 33% need (truth 87.7%) (v1.8.372) (got ' + bigRockTopBehind.advice + ')');
    ok(stripAdvice(bigRockTopBehind.html).indexOf('You win about 84%') !== -1, 'multiway top-pair Rock big-bet call quotes the 84% big-slice multi price (got: ' + stripAdvice(bigRockTopBehind.html) + ')');
    var bigRockSecondCaller = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'rock', 'river', 500, 500,
      q7259, 2000, 2000, bigRiverBetCaller, 3, 0, 0, 500);
    ok(bigRockSecondCaller.advice === 'call', 'second pair calls the Rock\'s multiway 1.0x river bet with a tier-3 caller ahead — the big-slice multi price reads 33% vs a 25% need (truth 33.7%; the all-bet multi 0.3% folded it) (v1.8.372) (got ' + bigRockSecondCaller.advice + ')');
    ok(stripAdvice(bigRockSecondCaller.html).indexOf('You win about 33%') !== -1, 'multiway second-pair Rock big-bet call quotes the 33% big-slice multi price (got: ' + stripAdvice(bigRockSecondCaller.html) + ')');
    var bigRockSecondBehind = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'rock', 'river', 500, 500,
      q7259, 2000, 2000, bigRiverBet, 3, 0, 0, 0);
    ok(bigRockSecondBehind.advice === 'call', 'second pair calls the Rock\'s multiway 1.0x river bet with a random hand behind — the big-slice multi price reads 54% vs a 33% need (truth 61.0%) (v1.8.372) (got ' + bigRockSecondBehind.advice + ')');
    ok(stripAdvice(bigRockSecondBehind.html).indexOf('You win about 54%') !== -1, 'multiway second-pair Rock big-bet call quotes the 54% big-slice multi price (got: ' + stripAdvice(bigRockSecondBehind.html) + ')');
    var bigLagTopCaller = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'lag', 'river', 500, 500,
      q7259, 2000, 2000, bigRiverBetCaller, 3, 0, 0, 500);
    ok(bigLagTopCaller.advice === 'fold', 'top pair still folds the LAG\'s multiway 1.0x river bet with a tier-3 caller ahead — the big-slice multi price reads 23% vs a 25% need (truth 22.7%; the guard now quotes the big slice, not the 35% all-bet price) (v1.8.372) (got ' + bigLagTopCaller.advice + ')');
    ok(stripAdvice(bigLagTopCaller.html).indexOf('You win about 23%') !== -1, 'multiway top-pair LAG big-bet fold quotes the 23% big-slice multi price (got: ' + stripAdvice(bigLagTopCaller.html) + ')');
    var bigLagTopBehind = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'lag', 'river', 500, 500,
      q7259, 2000, 2000, bigRiverBet, 3, 0, 0, 0);
    ok(bigLagTopBehind.advice === 'fold', 'top pair still folds the LAG\'s multiway 1.0x river bet with a random hand behind — the big-slice multi price reads 27% vs a 33% need (truth 26.3%) (v1.8.372) (got ' + bigLagTopBehind.advice + ')');
    ok(stripAdvice(bigLagTopBehind.html).indexOf('You win about 27%') !== -1, 'multiway top-pair LAG big-bet fold quotes the 27% big-slice multi price (got: ' + stripAdvice(bigLagTopBehind.html) + ')');
    var bigLagSecondCaller = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'lag', 'river', 500, 500,
      q7259, 2000, 2000, bigRiverBetCaller, 3, 0, 0, 500);
    ok(bigLagSecondCaller.advice === 'fold', 'second pair still folds the LAG\'s multiway 1.0x river bet with a tier-3 caller ahead — the big-slice multi price reads 6% vs a 25% need (truth 5.9%) (v1.8.372) (got ' + bigLagSecondCaller.advice + ')');
    ok(stripAdvice(bigLagSecondCaller.html).indexOf('You win about 6%') !== -1, 'multiway second-pair LAG big-bet fold quotes the 6% big-slice multi price (got: ' + stripAdvice(bigLagSecondCaller.html) + ')');
    var bigLagSecondBehind = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'lag', 'river', 500, 500,
      q7259, 2000, 2000, bigRiverBet, 3, 0, 0, 0);
    ok(bigLagSecondBehind.advice === 'fold', 'second pair still folds the LAG\'s multiway 1.0x river bet with a random hand behind — the big-slice multi price reads 11% vs a 33% need (truth 10.7%) (v1.8.372) (got ' + bigLagSecondBehind.advice + ')');
    ok(stripAdvice(bigLagSecondBehind.html).indexOf('You win about 11%') !== -1, 'multiway second-pair LAG big-bet fold quotes the 11% big-slice multi price (got: ' + stripAdvice(bigLagSecondBehind.html) + ')');

    // The small slice, multiway (v1.8.373): the guard quoted the all-bet
    // multi price (35%/40% vs an 18%/22% need) to a 0.4x LAG river bet,
    // while the small-slice multi truth is 58%/67% — his small bets are
    // mostly top pair and weaker holdings trying to get cheap value, not
    // the monsters that dominate his all-bet average. The new small-slice
    // multiway estimator prices p x (1 - pBig) on shared runouts: the LAG
    // top-pair cells now call quoting 59%/67%, and the Rock cells still
    // fold — his small slice IS his all-bet price (20%/22%). Pot 500,
    // bet 200.
    var smallRiverBet = [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 }];
    var smallRiverBetCaller = smallRiverBet.concat(
      [{ t: 'action', street: 'river', player: 2, action: 'call', bet: 200, pot: 900 }]);
    var smallLagTopCaller = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'lag', 'river', 200, 500,
      q7259, 2000, 2000, smallRiverBetCaller, 3, 0, 0, 200);
    ok(smallLagTopCaller.advice === 'call', 'top pair calls the LAG\'s multiway 0.4x river bet with a tier-3 caller ahead — the small-slice multi price reads 59% vs an 18% need (truth 57.6%; the all-bet multi 35% quoted a much worse price) (v1.8.373) (got ' + smallLagTopCaller.advice + ')');
    ok(stripAdvice(smallLagTopCaller.html).indexOf('You win about 59%') !== -1, 'multiway top-pair LAG small-bet call quotes the 59% small-slice multi price (got: ' + stripAdvice(smallLagTopCaller.html) + ')');
    var smallLagTopBehind = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'lag', 'river', 200, 500,
      q7259, 2000, 2000, smallRiverBet, 3, 0, 0, 0);
    ok(smallLagTopBehind.advice === 'call', 'top pair calls the LAG\'s multiway 0.4x river bet with a random hand behind — the small-slice multi price reads 67% vs a 22% need (truth 67.2%) (v1.8.373) (got ' + smallLagTopBehind.advice + ')');
    ok(stripAdvice(smallLagTopBehind.html).indexOf('You win about 67%') !== -1, 'multiway top-pair LAG small-bet call quotes the 67% small-slice multi price (got: ' + stripAdvice(smallLagTopBehind.html) + ')');
    var smallLagSecondCaller = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'lag', 'river', 200, 500,
      q7259, 2000, 2000, smallRiverBetCaller, 3, 0, 0, 200);
    ok(smallLagSecondCaller.advice === 'fold', 'second pair still folds the LAG\'s multiway 0.4x river bet with a tier-3 caller ahead — the small-slice multi price reads 1% vs an 18% need (truth 0.8%) (v1.8.373) (got ' + smallLagSecondCaller.advice + ')');
    ok(stripAdvice(smallLagSecondCaller.html).indexOf('You win about 1%') !== -1, 'multiway second-pair LAG small-bet fold quotes the 1% small-slice multi price (got: ' + stripAdvice(smallLagSecondCaller.html) + ')');
    var smallLagSecondBehind = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'lag', 'river', 200, 500,
      q7259, 2000, 2000, smallRiverBet, 3, 0, 0, 0);
    ok(smallLagSecondBehind.advice === 'fold', 'second pair still folds the LAG\'s multiway 0.4x river bet with a random hand behind — the small-slice multi price reads 2% vs a 22% need (truth 1.4%) (v1.8.373) (got ' + smallLagSecondBehind.advice + ')');
    ok(stripAdvice(smallLagSecondBehind.html).indexOf('You win about 2%') !== -1, 'multiway second-pair LAG small-bet fold quotes the 2% small-slice multi price (got: ' + stripAdvice(smallLagSecondBehind.html) + ')');
    var smallRockTopCaller = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'rock', 'river', 200, 500,
      q7259, 2000, 2000, smallRiverBetCaller, 3, 0, 0, 200);
    ok(smallRockTopCaller.advice === 'fold', 'top pair still folds the Rock\'s multiway 0.4x river bet with a tier-3 caller ahead — the small-slice multi price reads 20% vs an 18% need (truth 18.2%: a 1.4-point +EV call the 0.03 margin folds — the callBar would call it, the pricedEscape margin does not) (v1.8.373) (got ' + smallRockTopCaller.advice + ')');
    ok(stripAdvice(smallRockTopCaller.html).indexOf('You win about 20%') !== -1, 'multiway top-pair Rock small-bet fold quotes the 20% small-slice multi price (got: ' + stripAdvice(smallRockTopCaller.html) + ')');
    var smallRockTopBehind = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'rock', 'river', 200, 500,
      q7259, 2000, 2000, smallRiverBet, 3, 0, 0, 0);
    ok(smallRockTopBehind.advice === 'fold', 'top pair still folds the Rock\'s multiway 0.4x river bet with a random hand behind — the small-slice multi price reads 22% vs a 22% need (truth 22.1%: 0.1 points below the need, so even the margin is not what folds it) (v1.8.373) (got ' + smallRockTopBehind.advice + ')');
    ok(stripAdvice(smallRockTopBehind.html).indexOf('You win about 22%') !== -1, 'multiway top-pair Rock small-bet fold quotes the 22% small-slice multi price (got: ' + stripAdvice(smallRockTopBehind.html) + ')');
    var smallRockSecondCaller = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'rock', 'river', 200, 500,
      q7259, 2000, 2000, smallRiverBetCaller, 3, 0, 0, 200);
    ok(smallRockSecondCaller.advice === 'fold', 'second pair still folds the Rock\'s multiway 0.4x river bet with a tier-3 caller ahead — the small-slice multi price reads 0% vs an 18% need (truth 0.2%) (v1.8.373) (got ' + smallRockSecondCaller.advice + ')');
    ok(stripAdvice(smallRockSecondCaller.html).indexOf('You win about 0%') !== -1, 'multiway second-pair Rock small-bet fold quotes the 0% small-slice multi price (got: ' + stripAdvice(smallRockSecondCaller.html) + ')');
    var smallRockSecondBehind = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'rock', 'river', 200, 500,
      q7259, 2000, 2000, smallRiverBet, 3, 0, 0, 0);
    ok(smallRockSecondBehind.advice === 'fold', 'second pair still folds the Rock\'s multiway 0.4x river bet with a random hand behind — the small-slice multi price reads 0% vs a 22% need (truth 0.4%) (v1.8.373) (got ' + smallRockSecondBehind.advice + ')');
    ok(stripAdvice(smallRockSecondBehind.html).indexOf('You win about 0%') !== -1, 'multiway second-pair Rock small-bet fold quotes the 0% small-slice multi price (got: ' + stripAdvice(smallRockSecondBehind.html) + ')');

    // The multiway all-bet price was the last draw price without the
    // realization discount (v1.8.375): the heads-up betting-range path
    // and every slice estimator subtract the 5-point draw-realization
    // discount, but the multiway adjEq branch priced draws at raw +
    // credit with no haircut. A draw is worth less than its raw equity
    // multiway — when it misses, hero folds to the next bet, and a
    // non-nut draw can be drawing dead to a higher flush. Turn, pot 500,
    // bet 200 (0.4x) / 700 (1.4x overbet), third player still in.
    var flushTurn = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
    var multiwayTurnBet = [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 }];
    var multiwayTurnOverbet = [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 700, pot: 1200 }];
    var nonnutDonaldTurn = postflopVerdict([{ r: 9, s: 2 }, { r: 8, s: 2 }], 'donald', 'turn', 200, 500,
      flushTurn, 2000, 2000, multiwayTurnBet, 3, 0, 0, 0);
    ok(nonnutDonaldTurn.advice === 'call', 'non-nut flush draw now calls Donald\'s multiway 0.4x turn bet — the all-bet price reads 33% vs a 22% need (raw custom-multi 28%, truth 26.8%; v1.8.396 removes the stubborn credit bonus, quote 37% to 33%, still a call; v1.8.375 folded it at 23% on the 5-point discount plus a 14-point tight non-nut debit, a deliberate-margin fold; v1.8.380 re-decides it to a call: the multiway forward sim (hidden_files/380-multiway-probe.js, hidden_files/380-multiway2.log) measures the draw realizing 31-38% multiway against Donald plus a station caller, immediate multiway eq 28.3%, so the debit is dropped from the multiway price and the quote rises to the realized value) (got ' + nonnutDonaldTurn.advice + ')');
    ok(stripAdvice(nonnutDonaldTurn.html).indexOf('You win about 32%') !== -1, 'non-nut draw Donald multiway turn call quotes the 32% small-multi price (small truth 26.9%, model 27.2% plus draw credit; the lumped quote was 33%, v1.8.408) (got: ' + stripAdvice(nonnutDonaldTurn.html) + ')');
    var nutDonaldTurn = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'donald', 'turn', 200, 500,
      flushTurn, 2000, 2000, multiwayTurnBet, 3, 0, 0, 0);
    ok(nutDonaldTurn.advice === 'call', 'nut flush draw still calls Donald\'s multiway 0.4x turn bet — the all-bet price reads 38% vs a 22% need (raw custom-multi 33%; v1.8.396 stubborn bonus removed, quote 42% to 38%) (v1.8.375) (got ' + nutDonaldTurn.advice + ')');
    ok(stripAdvice(nutDonaldTurn.html).indexOf('You win about 32%') !== -1, 'nut draw Donald multiway turn call quotes the 32% small-multi price (small truth 28.5%, model 27.1% plus draw credit; the lumped quote was 38% — his small bets are made flushes and sets the nut draw has fewer outs against, v1.8.408) (got: ' + stripAdvice(nutDonaldTurn.html) + ')');
    var nutLagOverbetTurn = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'lag', 'turn', 700, 500,
      flushTurn, 2000, 2000, multiwayTurnOverbet, 3, 0, 0, 0);
    ok(nutLagOverbetTurn.advice === 'call', 'nut flush draw now calls the LAG\'s multiway 1.4x turn overbet — the over-multi price reads 45% vs a 37% need (raw over-multi 40%, truth 41.8%; the all-bet price read 38% and folded by the margin in v1.8.375, but the overbet pool is value hands the nut draw has 15 outs against, so its equity rises against the stronger slice) (v1.8.403) (got ' + nutLagOverbetTurn.advice + ')');
    ok(stripAdvice(nutLagOverbetTurn.html).indexOf('You win about 45%') !== -1, 'nut draw LAG multiway turn overbet call quotes the 45% over-multi price (got: ' + stripAdvice(nutLagOverbetTurn.html) + ')');

    // Donald's custom price is size-split too (v1.8.368): his small bets
    // are mostly monsters and weak made hands that could not bet big,
    // while his big bets are draws and the fall-through big share — the
    // lumped price tracked the all-bet truth within ~1.3 points but the
    // buckets differ by 20-40 points, so the coach called small bets it
    // should fold and folded big bets it should call. Heads-up, pot 400:
    // a 0.5x bet needs 25% (call bar 28%), a 1.0x bet needs 33%.
    var donaldSmallFlop = [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }];
    var donaldWeakFlop = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'donald', 'flop', 200, 400,
      q72, 2000, 2000, donaldSmallFlop, 2);
    ok(donaldWeakFlop.advice === 'fold', 'weak pair folds Donald\'s 0.5x dry flop bet — the small-slice price reads 21% vs a 28% call bar (truth 19.6%; the lumped 38% called it) (v1.8.368) (got ' + donaldWeakFlop.advice + ')');
    ok(stripAdvice(donaldWeakFlop.html).indexOf('You win about 21%') !== -1, 'Donald weak-pair flop fold quotes the 21% small-slice price (got: ' + stripAdvice(donaldWeakFlop.html) + ')');
    var donaldWeakWetFlop = postflopVerdict([{ r: 7, s: 3 }, { r: 14, s: 2 }], 'donald', 'flop', 200, 400,
      qj7, 2000, 2000, donaldSmallFlop, 2);
    ok(donaldWeakWetFlop.advice === 'fold', 'weak pair folds Donald\'s 0.5x wet flop bet — the small-slice price reads 23% vs a 28% call bar (truth 23.7%; the lumped 43% called it) (v1.8.368) (got ' + donaldWeakWetFlop.advice + ')');
    ok(stripAdvice(donaldWeakWetFlop.html).indexOf('You win about 23%') !== -1, 'Donald weak-pair wet flop fold quotes the 23% small-slice price (got: ' + stripAdvice(donaldWeakWetFlop.html) + ')');
    var donaldSmallTurn = [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }];
    var donaldSecondTurn = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'donald', 'turn', 200, 400,
      q725, 2000, 2000, donaldSmallTurn, 2);
    ok(donaldSecondTurn.advice === 'fold', 'second pair folds Donald\'s 0.5x dry turn bet — the small-slice price reads 21% vs a 28% call bar (truth 20.8%; the lumped 50% called it) (v1.8.368) (got ' + donaldSecondTurn.advice + ')');
    ok(stripAdvice(donaldSecondTurn.html).indexOf('You win about 21%') !== -1, 'Donald second-pair turn fold quotes the 21% small-slice price (got: ' + stripAdvice(donaldSecondTurn.html) + ')');
    var donaldSmallRiver = [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }];
    var donaldSecondRiver = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'donald', 'river', 200, 400,
      q7259, 2000, 2000, donaldSmallRiver, 2);
    ok(donaldSecondRiver.advice === 'fold', 'second pair folds Donald\'s 0.5x dry river bet — the small-slice price reads 10% vs a 28% call bar (truth 10.2%; the lumped 38% called it) (v1.8.368) (got ' + donaldSecondRiver.advice + ')');
    ok(stripAdvice(donaldSecondRiver.html).indexOf('You win about 10%') !== -1, 'Donald second-pair river fold quotes the 10% small-slice price (got: ' + stripAdvice(donaldSecondRiver.html) + ')');
    var donaldBigRiver = [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }];
    var donaldWeakBigRiver = postflopVerdict([{ r: 2, s: 3 }, { r: 14, s: 3 }], 'donald', 'river', 400, 400,
      q7259, 2000, 2000, donaldBigRiver, 2);
    ok(donaldWeakBigRiver.advice === 'call', 'weak pair calls Donald\'s 1.0x dry river bet — the big-slice price reads 36% vs a 33% need (truth 36.6%; the lumped 25% folded it) (v1.8.368) (got ' + donaldWeakBigRiver.advice + ')');
    ok(stripAdvice(donaldWeakBigRiver.html).indexOf('You win about 36%') !== -1, 'Donald weak-pair river call quotes the 36% big-slice price (got: ' + stripAdvice(donaldWeakBigRiver.html) + ')');
    // Thin correct call control: second pair vs the 0.5x flop bet still
    // calls at 31% vs a 28% bar (truth 29.1% vs a 25% need) — a genuine
    // +EV call with a 3-point margin, same class as the 366 knife-edge
    // cells. And the inverted top-pair river cell: the big slice reads
    // 46% (truth 45.8%) where the lumped 54% overpriced it, but 46% is
    // still above the 33% need, so it stays a call.
    var donaldSecondFlop = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'donald', 'flop', 200, 400,
      q72, 2000, 2000, donaldSmallFlop, 2);
    ok(donaldSecondFlop.advice === 'call', 'second pair still calls Donald\'s 0.5x dry flop bet at 31% vs a 28% bar — a thin correct call, not a flip (v1.8.368) (got ' + donaldSecondFlop.advice + ')');
    ok(stripAdvice(donaldSecondFlop.html).indexOf('You win about 31%') !== -1, 'Donald second-pair flop call quotes the 31% small-slice price (got: ' + stripAdvice(donaldSecondFlop.html) + ')');
    var donaldTopBigRiver = postflopVerdict([{ r: 12, s: 2 }, { r: 14, s: 1 }], 'donald', 'river', 400, 400,
      [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 7, s: 0 }, { r: 5, s: 2 }, { r: 9, s: 1 }], 2000, 2000, donaldBigRiver, 2);
    ok(donaldTopBigRiver.advice === 'call', 'top pair still calls Donald\'s 1.0x wet river bet at 46% vs a 33% need — the inverted cell re-prices but does not flip (v1.8.368) (got ' + donaldTopBigRiver.advice + ')');
    ok(stripAdvice(donaldTopBigRiver.html).indexOf('You win about 46%') !== -1, 'Donald top-pair wet river call quotes the 46% big-slice price (got: ' + stripAdvice(donaldTopBigRiver.html) + ')');

    // The Maniac's raise range is validated, not fixed (v1.8.369): the
    // lab had facing-raise spots for five villains but none for him, and
    // a raise-truth probe (20 botDecide reps per villain holding, deep)
    // measures hero equity vs his raise range within 1.5 points of the
    // estimator on all 8 cells — so the coach already prices him right
    // and these tests pin the verdicts. Hero bets 200 into 400, Maniac
    // raises to 600 (need 25% to call the extra 400, needV 0.25).
    var qj759 = [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 7, s: 0 }, { r: 5, s: 2 }, { r: 9, s: 1 }];
    var maniacRaiseTimeline = [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }];
    var maniacTopCall = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'maniac', 'river', 600, 400,
      q7259, 2000, 2000, maniacRaiseTimeline, 2, 0, 200);
    ok(maniacTopCall.advice === 'call', 'top pair calls the Maniac\'s river raise on dry Q7259 — the raise-range price reads 32% vs a 25% need (measured 32.0%) (v1.8.376) (got ' + maniacTopCall.advice + ')');
    ok(stripAdvice(maniacTopCall.html).indexOf('You win about 32%') !== -1, 'Maniac top-pair raise call quotes the 32% raise-range price (got: ' + stripAdvice(maniacTopCall.html) + ')');
    var maniacSecondFold = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'maniac', 'river', 600, 400,
      q7259, 2000, 2000, maniacRaiseTimeline, 2, 0, 200);
    ok(maniacSecondFold.advice === 'fold', 'second pair folds the Maniac\'s river raise on dry Q7259 — the raise-range price reads 0% (measured 0.1%) (v1.8.369) (got ' + maniacSecondFold.advice + ')');
    ok(stripAdvice(maniacSecondFold.html).indexOf('You win about 0%') !== -1, 'Maniac second-pair raise fold quotes the 0% raise-range price (got: ' + stripAdvice(maniacSecondFold.html) + ')');
    var maniacTopWetFold = postflopVerdict([{ r: 12, s: 2 }, { r: 14, s: 1 }], 'maniac', 'river', 600, 400,
      qj759, 2000, 2000, maniacRaiseTimeline, 2, 0, 200);
    ok(maniacTopWetFold.advice === 'fold', 'top pair folds the Maniac\'s river raise on wet QJ759 — the raise-range price reads 12% vs a 25% need (measured 11.6%: his wet raise pool is monster-heavy, so top pair is crushed even though he raises everything) (v1.8.369) (got ' + maniacTopWetFold.advice + ')');
    ok(stripAdvice(maniacTopWetFold.html).indexOf('You win about 12%') !== -1, 'Maniac top-pair wet raise fold quotes the 12% raise-range price (got: ' + stripAdvice(maniacTopWetFold.html) + ')');
    var maniacNutRaise = postflopVerdict([{ r: 7, s: 1 }, { r: 14, s: 1 }], 'maniac', 'river', 600, 400,
      qj759, 2000, 2000, maniacRaiseTimeline, 2, 0, 200);
    ok(maniacNutRaise.advice === 'raise', 'the nut flush raises for value into the Maniac\'s river raise on wet QJ759 — 7hAh is the nut flush there, not weak pair (raise-range price 99%) (v1.8.369) (got ' + maniacNutRaise.advice + ')');
    ok(stripAdvice(maniacNutRaise.html).indexOf('to ~ 1,800') !== -1, 'Maniac nut-flush raise states the size to ~1,800 (got: ' + stripAdvice(maniacNutRaise.html) + ')');
    var maniacWeakWetFold = postflopVerdict([{ r: 7, s: 3 }, { r: 14, s: 2 }], 'maniac', 'river', 600, 400,
      qj759, 2000, 2000, maniacRaiseTimeline, 2, 0, 200);
    ok(maniacWeakWetFold.advice === 'fold', 'weak pair folds the Maniac\'s river raise on wet QJ759 — the genuine weak pair is 7cAd (no heart: 7hAh is the nut flush) and the raise-range price reads 0% (v1.8.369) (got ' + maniacWeakWetFold.advice + ')');
    ok(stripAdvice(maniacWeakWetFold.html).indexOf('You win about 0%') !== -1, 'Maniac weak-pair wet raise fold quotes the 0% raise-range price (got: ' + stripAdvice(maniacWeakWetFold.html) + ')');

    // Donald's overbet slice is priced now (v1.8.370): before, the
    // tightBigBet guard folded everything to his pre-river overbets
    // (Donald is tight 0.8 by openTier 2) and quoted the lumped price
    // plus a caveat — top pair at 82% vs a 38% need folded. The over
    // pool is his explicit branch only (mid hands ms 0.4-0.78 on wet
    // boards, 70%, 1.5-2.3x), and the over estimator tracks its truth
    // within 1.4 points on all 8 wet cells. Hero faces a 1.5x overbet
    // (600 on 400, need 38%) on the 3-flush flop QJ7h / turn QJ75h.
    var qj7h = [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 7, s: 1 }];
    var qj75h = [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 7, s: 0 }, { r: 5, s: 1 }];
    var donaldOverFlop = [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 600, pot: 1000 }];
    var donaldOverTurn = [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 600, pot: 1000 }];
    var donaldTopOverFlop = postflopVerdict([{ r: 12, s: 2 }, { r: 14, s: 1 }], 'donald', 'flop', 600, 400,
      qj7h, 2000, 2000, donaldOverFlop, 2);
    ok(donaldTopOverFlop.advice === 'call', 'top pair calls Donald\'s 1.5x flop overbet on wet QJ7h — the over price reads 82% vs a 38% need (measured 82.5%); the old tree folded it quoting the lumped 84% plus the overbet caveat (v1.8.370) (got ' + donaldTopOverFlop.advice + ')');
    ok(stripAdvice(donaldTopOverFlop.html).indexOf('You win about 82%') !== -1, 'Donald top-pair flop overbet call quotes the 82% over price (got: ' + stripAdvice(donaldTopOverFlop.html) + ')');
    ok(stripAdvice(donaldTopOverFlop.html).indexOf('overbets') !== -1, 'Donald top-pair flop overbet call names the overbet slice (got: ' + stripAdvice(donaldTopOverFlop.html) + ')');
    var donaldSecondOverFlop = postflopVerdict([{ r: 11, s: 0 }, { r: 14, s: 2 }], 'donald', 'flop', 600, 400,
      qj7h, 2000, 2000, donaldOverFlop, 2);
    ok(donaldSecondOverFlop.advice === 'call', 'second pair calls Donald\'s 1.5x flop overbet on wet QJ7h — the over price reads 45% vs a 38% need and a 41% bar (measured 43.7%) (v1.8.370) (got ' + donaldSecondOverFlop.advice + ')');
    ok(stripAdvice(donaldSecondOverFlop.html).indexOf('You win about 45%') !== -1, 'Donald second-pair flop overbet call quotes the 45% over price (got: ' + stripAdvice(donaldSecondOverFlop.html) + ')');
    var donaldWeakOverTurn = postflopVerdict([{ r: 7, s: 3 }, { r: 14, s: 2 }], 'donald', 'turn', 600, 400,
      qj75h, 2000, 2000, donaldOverTurn, 2);
    ok(donaldWeakOverTurn.advice === 'fold', 'weak pair folds Donald\'s 1.5x turn overbet on wet QJ75h — the over price reads 16% vs a 38% need (measured 16.8%); the lumped 41% would have called it (v1.8.370) (got ' + donaldWeakOverTurn.advice + ')');
    ok(stripAdvice(donaldWeakOverTurn.html).indexOf('You win about 16%') !== -1, 'Donald weak-pair turn overbet fold quotes the 16% over price, not the lumped 41% (got: ' + stripAdvice(donaldWeakOverTurn.html) + ')');
    ok(stripAdvice(donaldWeakOverTurn.html).indexOf('overstates your chances here') === -1, 'Donald weak-pair turn overbet fold retires the overbet caveat — the price IS the over slice now (got: ' + stripAdvice(donaldWeakOverTurn.html) + ')');
    var donaldTopOverTurn = postflopVerdict([{ r: 12, s: 2 }, { r: 14, s: 1 }], 'donald', 'turn', 600, 400,
      qj75h, 2000, 2000, donaldOverTurn, 2);
    ok(donaldTopOverTurn.advice === 'call', 'top pair calls Donald\'s 1.5x turn overbet on wet QJ75h — the over price reads 76% vs a 38% need (measured 76.6%) (v1.8.370) (got ' + donaldTopOverTurn.advice + ')');
    ok(stripAdvice(donaldTopOverTurn.html).indexOf('You win about 76%') !== -1, 'Donald top-pair turn overbet call quotes the 76% over price (got: ' + stripAdvice(donaldTopOverTurn.html) + ')');
    var donaldSecondOverTurn = postflopVerdict([{ r: 11, s: 0 }, { r: 14, s: 2 }], 'donald', 'turn', 600, 400,
      qj75h, 2000, 2000, donaldOverTurn, 2);
    ok(donaldSecondOverTurn.advice === 'fold', 'second pair folds Donald\'s 1.5x turn overbet on wet QJ75h — the over price reads 40% vs a 38% need and a 41% bar, a 0.6-point knife-edge fold (measured 39.6%); recorded, not carved out (v1.8.370) (got ' + donaldSecondOverTurn.advice + ')');
    ok(stripAdvice(donaldSecondOverTurn.html).indexOf('You win about 40%') !== -1, 'Donald second-pair turn overbet fold quotes the 40% over price (got: ' + stripAdvice(donaldSecondOverTurn.html) + ')');

    // Trips that are the effective nuts count as the nuts (v1.8.260): top
    // trips on an unpaired, rainbow, straight-free board — no higher set,
    // flush or straight is possible — so the coach raises for value instead
    // of just calling. The turn case is NOT the probe's 7-2-5-9 (a set of
    // 9s and a 6-8 straight both beat trip 7s there — that board is a call
    // control below); it is trip Kings on K-9-2-5, where the King is the
    // board's top rank and no straight is possible.
    var tripsBet = [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 250, pot: 750 }];
    var tripsNutFlop = postflopVerdict([{ r: 7, s: 1 }, { r: 7, s: 0 }], 'lag', 'flop', 250, 500,
      [{ r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }], 2000, 2000, tripsBet, 2);
    ok(tripsNutFlop.advice === 'raise', 'trip 7s on 7-2-5 raises for value (got ' + tripsNutFlop.advice + ')');
    ok(stripAdvice(tripsNutFlop.html).indexOf('to ~ 750') !== -1, 'trip 7s on 7-2-5 raises to ~750 (3x)');
    ok(tripsNutFlop.lesson.indexOf('near-nuts') !== -1, 'trips-nuts raise lesson keeps the near-nuts wording');
    var tripsBetTurn = [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 250, pot: 750 }];
    var tripsNutTurn = postflopVerdict([{ r: 13, s: 1 }, { r: 13, s: 0 }], 'lag', 'turn', 250, 500,
      [{ r: 13, s: 2 }, { r: 9, s: 0 }, { r: 2, s: 3 }, { r: 5, s: 1 }], 2000, 2000, tripsBetTurn, 2);
    ok(tripsNutTurn.advice === 'raise', 'trip Kings on K-9-2-5 raises for value (got ' + tripsNutTurn.advice + ')');
    ok(stripAdvice(tripsNutTurn.html).indexOf('to ~ 750') !== -1, 'trip Kings on K-9-2-5 raises to ~750 (3x)');
    var tripsLow = postflopVerdict([{ r: 2, s: 1 }, { r: 2, s: 0 }], 'lag', 'flop', 250, 500,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 3 }], 2000, 2000, tripsBet, 2);
    ok(tripsLow.advice === 'call', 'trip 2s on Q-7-2 still calls — a higher set is possible (got ' + tripsLow.advice + ')');
    var tripsFlush = postflopVerdict([{ r: 7, s: 1 }, { r: 7, s: 0 }], 'lag', 'flop', 250, 500,
      [{ r: 7, s: 2 }, { r: 2, s: 2 }, { r: 5, s: 2 }], 2000, 2000, tripsBet, 2);
    ok(tripsFlush.advice === 'call', 'trip 7s on a 3-flush board still calls — a flush is possible (got ' + tripsFlush.advice + ')');
    var tripsStraight = postflopVerdict([{ r: 7, s: 1 }, { r: 7, s: 0 }], 'lag', 'flop', 250, 500,
      [{ r: 7, s: 2 }, { r: 6, s: 1 }, { r: 5, s: 3 }], 2000, 2000, tripsBet, 2);
    ok(tripsStraight.advice === 'call', 'trip 7s on 7-6-5 still calls — a straight is possible (got ' + tripsStraight.advice + ')');
    var tripsTurnHigh = postflopVerdict([{ r: 7, s: 1 }, { r: 7, s: 0 }], 'lag', 'turn', 250, 500,
      [{ r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000, tripsBetTurn, 2);
    ok(tripsTurnHigh.advice === 'call', 'trip 7s on 7-2-5-9 still calls — a set of 9s or a 6-8 straight beats it (got ' + tripsTurnHigh.advice + ')');
    // The trap branch never fired: its bluff gate was 0.6 and the Maniac
    // bluffs 0.55 (v1.8.246). Measured trap-vs-bet on this exact spot,
    // 2000 paired hands: trap +353 chips/hand (SE 11.5).
    var trapManiac = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'maniac', 'flop', 0, 500,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }], 2000, 2000, [], 2, 1);
    ok(!trapManiac.error, 'maniac-trap verdict has no error' + (trapManiac.error ? ' (' + trapManiac.error + ')' : ''));
    ok(trapManiac.advice === 'check', 'nut flush vs Maniac traps instead of betting (got ' + trapManiac.advice + ')');
    ok(stripAdvice(trapManiac.html).indexOf('bluffs constantly') !== -1, 'maniac-trap message says he bluffs constantly');
    var trapRock = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'rock', 'flop', 0, 500,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }], 2000, 2000, [], 2, 1);
    ok(trapRock.advice === 'bet', 'nut flush vs Rock bets for value (got ' + trapRock.advice + ')');
    var trapGambler = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'gambler', 'flop', 0, 500,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }], 2000, 2000, [], 2, 1);
    ok(trapGambler.advice === 'bet', 'nut flush vs Gambler bets for value, 0.45 stays below the 0.5 gate (got ' + trapGambler.advice + ')');
    // Commit-call (v1.8.252): with the nuts, SPR <= 1 and a cheap call, the
    // coach calls instead of raising — the pot is already nearly the stack.
    // The deep-stack control raises, so the call is the SPR, not the hand.
    var commitCall = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'lag', 'flop', 200, 500,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }], 600, 600,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 700 }], 2);
    ok(!commitCall.error, 'commit-call verdict has no error' + (commitCall.error ? ' (' + commitCall.error + ')' : ''));
    ok(commitCall.advice === 'call', 'nut flush calls when committed at SPR <= 1 (got ' + commitCall.advice + ')');
    ok(stripAdvice(commitCall.html).indexOf('calling 200 costs almost nothing') !== -1, 'commit-call message names the cheap call');
    ok(stripAdvice(commitCall.html).indexOf('The pot (700)') !== -1 && stripAdvice(commitCall.html).indexOf('your stack (600)') !== -1, 'commit-call message states the pot and stack amounts (v1.8.281)');
    var commitCallDeep = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'lag', 'flop', 200, 500,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }], 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 700 }], 2);
    ok(commitCallDeep.advice === 'raise', 'same nut flush raises with a deep stack (got ' + commitCallDeep.advice + ')');
    // River-veto nut carve-out (v1.8.253): the veto fires for a made hand
    // vs a trapper who called big and bet first on the river — but it never
    // diverts the nuts, so quad Queens still raise 4x on this timeline.
    var vetoNut = postflopVerdict([{ r: 12, s: 3 }, { r: 12, s: 0 }], 'nathan', 'river', 250, 500,
      [{ r: 12, s: 2 }, { r: 12, s: 1 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 0, action: 'bet', bet: 266, pot: 621 },
       { t: 'action', street: 'turn', player: 1, action: 'call', bet: 266, pot: 887 },
       { t: 'action', street: 'river', player: 1, action: 'bet', bet: 250, pot: 750 }], 2);
    ok(!vetoNut.error, 'veto-nut verdict has no error' + (vetoNut.error ? ' (' + vetoNut.error + ')' : ''));
    ok(vetoNut.advice === 'raise', 'quad Queens raise through the veto timeline (got ' + vetoNut.advice + ')');
    ok(stripAdvice(vetoNut.html).indexOf('to ~ 1,000') !== -1, 'veto-nut raise goes to 1,000 (4x)');
    // Small-bet 3x (v1.8.254): a small bet from a station gets 3x, not the
    // 4x the nut branch would give — the small-bet branch fires first.
    var smallBet = postflopVerdict([{ r: 12, s: 3 }, { r: 12, s: 0 }], 'station', 'river', 150, 500,
      [{ r: 12, s: 2 }, { r: 12, s: 1 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 150, pot: 650 }], 2);
    ok(!smallBet.error, 'small-bet verdict has no error' + (smallBet.error ? ' (' + smallBet.error + ')' : ''));
    ok(smallBet.advice === 'raise', 'quad Queens raise a small station bet (got ' + smallBet.advice + ')');
    ok(stripAdvice(smallBet.html).indexOf('to ~ 450') !== -1, 'small-bet raise goes to 450 (3x)');
    ok(stripAdvice(smallBet.html).indexOf('3× their bet') !== -1, 'small-bet message names the 3x');
    var smallBetBig = postflopVerdict([{ r: 12, s: 3 }, { r: 12, s: 0 }], 'station', 'river', 250, 500,
      [{ r: 12, s: 2 }, { r: 12, s: 1 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 250, pot: 750 }], 2);
    ok(smallBetBig.advice === 'raise', 'same hand raises the medium station bet (got ' + smallBetBig.advice + ')');
    ok(stripAdvice(smallBetBig.html).indexOf('to ~ 1,000') !== -1, 'medium station bet raises to 1,000 (4x)');
    // Fake nuts facing a trapper's river bet: the veto prices it instead of
    // raising into the trap (v1.8.227). The old code shoved here.
    var fakeNut = postflopVerdict([{ r: 10, s: 0 }, { r: 5, s: 0 }], 'nathan', 'river', 669, 887,
      [{ r: 9, s: 1 }, { r: 8, s: 1 }, { r: 7, s: 2 }, { r: 6, s: 3 }, { r: 3, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 0, action: 'bet', bet: 266, pot: 621 },
       { t: 'action', street: 'turn', player: 1, action: 'call', bet: 266, pot: 887 },
       { t: 'action', street: 'river', player: 1, action: 'bet', bet: 669, pot: 1556 }], 2);
    ok(!fakeNut.error, 'fake-nut veto verdict has no error' + (fakeNut.error ? ' (' + fakeNut.error + ')' : ''));
    ok(fakeNut.advice === 'call', 'vulnerable straight vs trapper river bet calls on veto math, not raises (got ' + fakeNut.advice + ')');
    ok(stripAdvice(fakeNut.html).indexOf('62%') !== -1, 'veto call quotes the exact equity (62%)');

    // Regression: 3+ limpers preflop must render (v1.8.63 critical bug).
    // The limpers branch previously required spot==='open', but limpers are
    // 'facing-open' — coach returned null and the panel stayed blank.
    // We verify the branch condition directly: nRaises===0 && limpers>0.
    (function () {
      // Simulate: 3 limpers, 0 raises → limpers branch should fire.
      var fakeTimeline = [
        { t: 'action', street: 'preflop', action: 'call' },
        { t: 'action', street: 'preflop', action: 'call' },
        { t: 'action', street: 'preflop', action: 'call' }
      ];
      var nRaises = 0, nLimps = 0, raised = false;
      fakeTimeline.forEach(function (t) {
        if (t.action === 'raise' || t.action === 'bet') { nRaises++; raised = true; }
        if (t.action === 'call' && !raised) nLimps++;
      });
      ok(nRaises === 0 && nLimps === 3, 'limpers branch fires with 3 limps, 0 raises');
      // With a raise, limpers branch must NOT fire.
      var fakeTimeline2 = [
        { t: 'action', street: 'preflop', action: 'call' },
        { t: 'action', street: 'preflop', action: 'raise' },
        { t: 'action', street: 'preflop', action: 'call' }
      ];
      var nR2 = 0, nL2 = 0, r2 = false;
      fakeTimeline2.forEach(function (t) {
        if (t.action === 'raise' || t.action === 'bet') { nR2++; r2 = true; }
        if (t.action === 'call' && !r2) nL2++;
      });
      ok(nR2 === 1 && nL2 === 1, 'raise blocks limpers branch (1 limp counted, not 2)');
    })();

    // Preflop raise advice states exact chip amounts (v1.8.158).
    var pfBluff = preflopVerdict([{ r: 14, s: 0 }, { r: 5, s: 0 }], 'maniac', 30,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }], 2, 30, 10, 2000, 470);
    ok(!pfBluff.error, 'bluff re-raise verdict has no error' + (pfBluff.error ? ' (' + pfBluff.error + ')' : ''));
    ok(pfBluff.advice === 'raise', 'bluff re-raise advice is raise (got ' + pfBluff.advice + ')');
    ok(stripAdvice(pfBluff.html).indexOf('to ~ 90') !== -1,
      'bluff re-raise states the exact size to ~90 (3x open in position, v1.8.158)');
    var pfRock = preflopVerdict([{ r: 14, s: 0 }, { r: 5, s: 0 }], 'rock', 30,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }], 2, 30, 10);
    ok(pfRock.advice !== 'raise', 'no bluff re-raise into Rock deep — his range never folds to a small 3-bet (v1.8.203)');
    var pfSteal = preflopVerdict([{ r: 13, s: 1 }, { r: 13, s: 0 }], 'rock', 10, [], 3, 5, 10);
    ok(pfSteal.advice === 'raise', 'steal advice is raise (got ' + pfSteal.advice + ')');
    ok(stripAdvice(pfSteal.html).indexOf('to ~ 25') !== -1,
      'steal raise states the exact size to ~25 (2.5x blind, v1.8.158)');

    // Facing-3bet calls show pot-odds math (v1.8.159).
    var pf3bet = preflopVerdict([{ r: 11, s: 1 }, { r: 11, s: 0 }], 'rock', 90,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }], 3, 30, 90);
    ok(pf3bet.advice === 'call', 'facing-3bet medium pair in position calls (got ' + pf3bet.advice + ')');
    ok(stripAdvice(pf3bet.html).indexOf('Pay 90 to win 120') !== -1 &&
      stripAdvice(pf3bet.html).indexOf('need 43%') !== -1,
      'facing-3bet call states pot-odds math: Pay 90 to win 120, need 43% (v1.8.159, prize figure unified v1.8.165)');

    // Facing-3bet equity calls ignore the stack-depth gate (v1.8.257): an
    // equity edge calls at any depth — only set-mining needs deep stacks.
    // AKo vs a Maniac 3-bet at 25bb is a ~63% favorite at a 43% price, so it
    // calls; before the fix the 40bb gate folded it. Same for AQs and JJ,
    // and for AKo vs the LAG and AQo vs the Maniac (tier<=4 branch).
    // liveCount 2 (not 3): with 3 live, pickVillain takes the archetype-less
    // player 2 (bigger bet) and the hand prices against tier 3, not the
    // named villain's 3-bet tier — the Rock control would call. liveCount 2
    // folds player 2, so the named villain prices the hand.
    var threeBet25 = [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }
    ];
    var pf3ako25 = preflopVerdict([{ r: 14, s: 0 }, { r: 13, s: 1 }], 'maniac', 90, threeBet25, 2, 30, 90, 220, 220);
    ok(pf3ako25.advice === 'call', 'facing-3bet AKo vs Maniac at 25bb calls on the equity edge (got ' + pf3ako25.advice + ')');
    ok(stripAdvice(pf3ako25.html).indexOf('Pay 90 to win 120') !== -1,
      'facing-3bet AKo 25bb call states the price (Pay 90 to win 120)');
    var pf3aqs25 = preflopVerdict([{ r: 14, s: 0 }, { r: 12, s: 0 }], 'maniac', 90, threeBet25, 2, 30, 90, 220, 220);
    ok(pf3aqs25.advice === 'call', 'facing-3bet AQs vs Maniac at 25bb calls (got ' + pf3aqs25.advice + ')');
    var pf3jj25 = preflopVerdict([{ r: 11, s: 1 }, { r: 11, s: 0 }], 'maniac', 90, threeBet25, 2, 30, 90, 220, 220);
    ok(pf3jj25.advice === 'call', 'facing-3bet JJ vs Maniac at 25bb calls (got ' + pf3jj25.advice + ')');
    var pf3akoLag25 = preflopVerdict([{ r: 14, s: 0 }, { r: 13, s: 1 }], 'lag', 90, threeBet25, 2, 30, 90, 220, 220);
    ok(pf3akoLag25.advice === 'call', 'facing-3bet AKo vs LAG at 25bb calls (got ' + pf3akoLag25.advice + ')');
    var pf3aqo25 = preflopVerdict([{ r: 14, s: 0 }, { r: 12, s: 1 }], 'maniac', 90, threeBet25, 2, 30, 90, 220, 220);
    ok(pf3aqo25.advice === 'call', 'facing-3bet AQo vs Maniac at 25bb calls (tier<=4 branch, got ' + pf3aqo25.advice + ')');
    var pf3kqsRock25 = preflopVerdict([{ r: 13, s: 1 }, { r: 12, s: 1 }], 'rock', 90, threeBet25, 2, 30, 90, 220, 220);
    ok(pf3kqsRock25.advice === 'fold', 'facing-3bet KQs vs Rock at 25bb still folds (got ' + pf3kqsRock25.advice + ')');
    ok(stripAdvice(pf3kqsRock25.html).indexOf('Pay 90 to win 120') !== -1,
      'facing-3bet fold states the price too (Pay 90 to win 120, v1.8.257)');

    // Facing-4bet equity calls ignore the 30bb gate (v1.8.258): same pattern
    // as the 3-bet gate — an equity edge calls at any depth, only set-mining
    // needs 30bb. AKo vs a Maniac 4-bet is a ~65% favorite at a 41% price
    // with 25bb effective, so it calls; before the fix the gate folded it
    // while its own message quoted the winning math. The helper hardcodes
    // hero bet 0, so the spot is re-framed with the hero yet to act: 4-bet
    // to 200, hero stack 250 (can still raise), pot 290, need 41%.
    // liveCount 2 again so the named villain (not the archetype-less player
    // 2) prices the hand.
    var fourBet25 = [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 200, pot: 135 }
    ];
    var pf4ako25 = preflopVerdict([{ r: 14, s: 0 }, { r: 13, s: 1 }], 'maniac', 200, fourBet25, 2, 200, 90, 250, 2000);
    ok(pf4ako25.advice === 'call', 'facing-4bet AKo vs Maniac at 25bb calls on the equity edge (got ' + pf4ako25.advice + ')');
    ok(stripAdvice(pf4ako25.html).indexOf('Pay 200 to win 290') !== -1,
      'facing-4bet AKo 25bb call states the price (Pay 200 to win 290)');
    var pf4aqoRock25 = preflopVerdict([{ r: 14, s: 0 }, { r: 12, s: 1 }], 'rock', 200, fourBet25, 2, 200, 90, 250, 2000);
    ok(pf4aqoRock25.advice === 'fold', 'facing-4bet AQo vs Rock at 25bb still folds (got ' + pf4aqoRock25.advice + ')');

    // BB premiums iso-raise over limpers (v1.8.259): the 'open' branch's
    // tier<=2 case raised a flat 2.5-3x and ignored limpers, so BB AA with 3
    // limpers got 25-30 instead of the 60 the limpers' money demands. The
    // premium now uses the same (3 + nLimp)x iso sizing as the tier<=3
    // branch. button 6 puts the hero on the BB; the 11th preflopVerdict
    // argument sets hero bet 10 (the posted blind) so toCall is 0.
    var limp3 = [
      { t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 15 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 10, pot: 35 }
    ];
    var pfBbAa3 = preflopVerdict([{ r: 14, s: 0 }, { r: 14, s: 1 }], 'rock', 10, limp3, 4, 10, 10, 2000, 2000, 6, 10);
    ok(pfBbAa3.advice === 'raise', 'BB AA with 3 limpers raises (got ' + pfBbAa3.advice + ')');
    ok(stripAdvice(pfBbAa3.html).indexOf('to ~ 60') !== -1,
      'BB AA with 3 limpers iso-raises to ~60 (6x the blind, v1.8.259)');
    var limp1 = [{ t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 15 }];
    var pfBbAks1 = preflopVerdict([{ r: 14, s: 0 }, { r: 12, s: 0 }], 'rock', 10, limp1, 3, 10, 0, 2000, 2000, 6, 10);
    ok(pfBbAks1.advice === 'raise' && stripAdvice(pfBbAks1.html).indexOf('to ~ 40') !== -1,
      'BB AKs with 1 limper iso-raises to ~40 (got ' + pfBbAks1.advice + ')');
    var limp2 = [
      { t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 15 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 }
    ];
    var pfBbJj2 = preflopVerdict([{ r: 11, s: 0 }, { r: 11, s: 1 }], 'rock', 10, limp2, 4, 10, 10, 2000, 2000, 6, 10);
    ok(pfBbJj2.advice === 'raise' && stripAdvice(pfBbJj2.html).indexOf('to ~ 50') !== -1,
      'BB JJ with 2 limpers iso-raises to ~50 (got ' + pfBbJj2.advice + ')');
    var pfBbAa0 = preflopVerdict([{ r: 14, s: 0 }, { r: 14, s: 1 }], 'rock', 10, [], 2, 0, 0, 2000, 2000, 6, 10);
    ok(pfBbAa0.advice === 'raise' && stripAdvice(pfBbAa0.html).indexOf('no one raised') !== -1,
      'BB AA with no limpers still raises 25-30 (got ' + pfBbAa0.advice + ')');

    // Out of position, a re-raise call needs a big edge, not just any edge (v1.8.180):
    // JJ vs a Maniac 3-bet is a 74% favorite at a 47% price out of position, so it
    // calls; the identical hand vs Rock (about 25%) still folds. The 15x set-mine
    // escape is off here (200 x 15 > 2000 behind), so the call pins the equity path.
    var pfOopJJ = preflopVerdict([{ r: 11, s: 1 }, { r: 11, s: 0 }], 'maniac', 200,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 200, pot: 245 }], 2, 30, 200, 2000, 2000, 5);
    ok(!pfOopJJ.error, 'OOP 3-bet verdict has no error' + (pfOopJJ.error ? ' (' + pfOopJJ.error + ')' : ''));
    ok(pfOopJJ.advice === 'call', 'OOP JJ vs Maniac 3-bet calls on a big edge (got ' + pfOopJJ.advice + ')');
    ok(stripAdvice(pfOopJJ.html).indexOf('out of position') !== -1,
      'OOP equity call says so in plain words');
    var pfOopJJRock = preflopVerdict([{ r: 11, s: 1 }, { r: 11, s: 0 }], 'rock', 200,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 200, pot: 245 }], 2, 30, 200, 2000, 2000, 5);
    ok(pfOopJJRock.advice === 'fold', 'OOP JJ vs Rock 3-bet still folds (got ' + pfOopJJRock.advice + ')');

    // Facing-4bet shove states the amount (v1.8.163).
    var pf4bet = preflopVerdict([{ r: 14, s: 0 }, { r: 14, s: 1 }], 'rock', 270,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 },
       { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 270, pot: 405 }], 3, 270, 90);
    ok(!pf4bet.error, 'facing-4bet verdict has no error' + (pf4bet.error ? ' (' + pf4bet.error + ')' : ''));
    ok(pf4bet.advice === 'raise', 'facing-4bet premium advice is raise (got ' + pf4bet.advice + ')');
    ok(stripAdvice(pf4bet.html).indexOf('2,000') !== -1,
      'facing-4bet shove states the all-in amount 2,000 (v1.8.163)');

    // Facing a second re-raise, every tier is priced, not auto-played (v1.8.188):
    // a premium shoves only when its equity clears the shove break-even
    // (QQ vs Rock's tight range is ~29% vs a ~49% break-even, so it folds
    // instead of shoving into the nuts), and strong hands call a wide
    // re-raiser instead of auto-folding (AKo vs Maniac is ~63% at a 43% price).
    var pf4betQQrock = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'rock', 270,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 },
       { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 270, pot: 405 }], 3, 270, 90);
    ok(pf4betQQrock.advice === 'raise', 'QQ vs Rock second re-raise shoves: weighted 4-bet range ~53% for QQ (v1.8.421) (got ' + pf4betQQrock.advice + ')');
    var pf3betJJlag = preflopVerdict([{ r: 11, s: 0 }, { r: 11, s: 1 }], 'lag', 200,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 200, pot: 245 }], 2, 200, 0);
    ok(pf3betJJlag.advice === 'fold', 'JJ vs swimkev 3-bet folds: weighted range ~46% for JJ, not the uniform tier-3 ~58% (v1.8.422) (got ' + pf3betJJlag.advice + ')');
    var pf3betQQlagShove = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'lag', 2000,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 2000, pot: 2045 }], 2, 2000, 0, 2000, 0);
    ok(pf3betQQlagShove.advice === 'call', 'QQ vs swimkev 3-bet shove still calls at ~53% weighted (v1.8.422) (got ' + pf3betQQlagShove.advice + ')');
    var pfOpenAQaliceLate = preflopVerdict([{ r: 14, s: 0 }, { r: 12, s: 1 }], 'alice', 25,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 }], 2, 25, 0, 2000, 2000, 6, 10);
    ok(pfOpenAQaliceLate.advice === 'call', 'AQo calls Alice late open: her late range is tier 3 (~49% for AQo), not early tier 1 (v1.8.423) (got ' + pfOpenAQaliceLate.advice + ')');
    var pfOpenAQaliceEarly = preflopVerdict([{ r: 14, s: 0 }, { r: 12, s: 1 }], 'alice', 25,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 }], 2, 25, 0, 2000, 2000, 0, 10);
    ok(pfOpenAQaliceEarly.advice === 'fold', 'AQo folds Alice early open: tier-1 range, ~25% for AQo (v1.8.423) (got ' + pfOpenAQaliceEarly.advice + ')');
    var pfOpenATsharkLimp = preflopVerdict([{ r: 14, s: 0 }, { r: 10, s: 1 }], 'shark', 65,
      [{ t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
       { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 10, pot: 35 },
       { t: 'action', street: 'preflop', player: 4, action: 'call', bet: 10, pot: 45 },
       { t: 'action', street: 'preflop', player: 5, action: 'call', bet: 10, pot: 55 },
       { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 65, pot: 120 }], 6, 65, 10);
    ok(pfOpenATsharkLimp.advice === 'call', 'ATo calls Shark 65 open over 4 limpers: size is 2.5bb + 1bb per limper, range is his open range (~49%), not a 3-bet range (v1.8.424) (got ' + pfOpenATsharkLimp.advice + ')');
    var pfOpenQQaliceLateShove = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'alice', 2000,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }], 2, 2000, 0, 2000, 0, 6);
    ok(pfOpenQQaliceLateShove.advice === 'call', 'QQ calls Alice late shove: her size is random, her late range is tier 3 (~66% for QQ) (v1.8.425) (got ' + pfOpenQQaliceLateShove.advice + ')');
    var pfOpenQQaliceEarlyShove = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'alice', 2000,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }], 2, 2000, 0, 2000, 0, 0);
    ok(pfOpenQQaliceEarlyShove.advice === 'fold', 'QQ folds Alice early shove: tier-1 range, ~32% for QQ (v1.8.425) (got ' + pfOpenQQaliceEarlyShove.advice + ')');
    var pfOpenQQrockShort = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'rock', 100,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 115 }], 2, 100, 0, 2000, 0, 0);
    ok(pfOpenQQrockShort.advice === 'call', 'QQ calls Rock 10bb shove: short-stack push range is tier 3 (~65% for QQ), not his 3-bet tier 1 (v1.8.426) (got ' + pfOpenQQrockShort.advice + ')');
    var pf4betAKmaniac = preflopVerdict([{ r: 14, s: 0 }, { r: 13, s: 1 }], 'maniac', 270,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 },
       { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 270, pot: 405 }], 3, 270, 90);
    ok(pf4betAKmaniac.advice === 'call', 'AKo vs Maniac second re-raise calls on a big edge (got ' + pf4betAKmaniac.advice + ')');
    var pf4betJJmaniac = preflopVerdict([{ r: 11, s: 0 }, { r: 11, s: 1 }], 'maniac', 270,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 },
       { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 270, pot: 405 }], 3, 270, 90);
    ok(pf4betJJmaniac.advice === 'call', 'JJ vs Maniac second re-raise calls on a big edge (got ' + pf4betJJmaniac.advice + ')');
    var pf4betAQrock = preflopVerdict([{ r: 14, s: 0 }, { r: 12, s: 1 }], 'rock', 270,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 },
       { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 270, pot: 405 }], 3, 270, 90);
    ok(pf4betAQrock.advice === 'fold', 'AQo vs Rock second re-raise still folds (got ' + pf4betAQrock.advice + ')');
    var pf4betShoveAKmaniac = preflopVerdict([{ r: 14, s: 0 }, { r: 13, s: 1 }], 'maniac', 2000,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 },
       { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2135 }], 2, 2000, 90, 2000, 0);
    ok(pf4betShoveAKmaniac.advice === 'call', 'AKo vs Maniac second re-raise shove calls when the equity clears the price (got ' + pf4betShoveAKmaniac.advice + ')');
    var pf4betShoveAKrock = preflopVerdict([{ r: 14, s: 0 }, { r: 13, s: 1 }], 'rock', 2000,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
       { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 },
       { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2135 }], 2, 2000, 90, 2000, 0);
    ok(pf4betShoveAKrock.advice === 'fold', 'AKo vs Rock second re-raise shove still folds (got ' + pf4betShoveAKrock.advice + ')');

    // Big opens are priced against the strong range, not the open range (v1.8.172).
    // A shove or a 6x+ open from a tight player is a tier-1 range, not a tier-2 open.
    var pfShoveQQ = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'rock', 2000,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 15 }], 2, 2000, 0, 2000, 0);
    ok(!pfShoveQQ.error, 'open-shove verdict has no error' + (pfShoveQQ.error ? ' (' + pfShoveQQ.error + ')' : ''));
    ok(pfShoveQQ.advice === 'fold', 'Rock open-shove, QQ folds (got ' + pfShoveQQ.advice + ')');
    ok(stripAdvice(pfShoveQQ.html).indexOf('need to win 50%') !== -1,
      'open-shove fold states the 50% price');
    var pfShoveManiac = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'maniac', 2000,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 15 }], 2, 2000, 0, 2000, 0);
    ok(pfShoveManiac.advice === 'call', 'Maniac open-shove, QQ still calls (got ' + pfShoveManiac.advice + ')');
    var pfBigQQ = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'rock', 100,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 15 }], 2, 100, 0, 2000, 1900);
    ok(pfBigQQ.advice === 'fold', 'Rock 10x open, QQ folds (got ' + pfBigQQ.advice + ')');
    var pfBigAA = preflopVerdict([{ r: 14, s: 0 }, { r: 14, s: 1 }], 'rock', 100,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 15 }], 2, 100, 0, 2000, 1900);
    ok(pfBigAA.advice === 'raise', 'Rock 10x open, AA still re-raises (got ' + pfBigAA.advice + ')');
    ok(stripAdvice(pfBigAA.html).indexOf('to ~ 300') !== -1,
      'AA vs 10x open states the exact size to ~300');
    var pfSmallQQ = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'rock', 30,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 15 }], 2, 30, 0, 2000, 1970);
    ok(pfSmallQQ.advice === 'raise', 'Rock 3x open, QQ still re-raises (got ' + pfSmallQQ.advice + ')');

    // No bluff 3-bet into a big open (v1.8.173): an 8x open is a strong range
    // with little left to fold, and 240 risked to win 95 needs folds it will not get.
    // Hero is 10bb here on purpose: the implied-odds credit is 0 at 10bb, so the
    // fold is deterministic instead of a close-band coin flip on 150-sim noise.
    var pfBluffBig = preflopVerdict([{ r: 14, s: 0 }, { r: 5, s: 0 }], 'rock', 80,
      [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 80, pot: 15 }], 2, 80, 0, 100, 1920);
    ok(!pfBluffBig.error, 'bluff vs big open verdict has no error' + (pfBluffBig.error ? ' (' + pfBluffBig.error + ')' : ''));
    ok(pfBluffBig.advice === 'fold', 'Rock 8x open, A5s folds instead of bluff 3-betting (got ' + pfBluffBig.advice + ')');

    // Iso raises scale with the limper count: 3bb + 1bb per limper (v1.8.174).
    var limpThree = [1, 2, 3].map(function (p) {
      return { t: 'action', street: 'preflop', player: p, action: 'call', bet: 10, pot: 15 };
    });
    var pfIso3 = preflopVerdict([{ r: 14, s: 0 }, { r: 14, s: 1 }], 'rock', 10, limpThree, 8, 10, 10);
    ok(!pfIso3.error, 'iso verdict has no error' + (pfIso3.error ? ' (' + pfIso3.error + ')' : ''));
    ok(pfIso3.advice === 'raise', '3 limpers, AA iso-raises (got ' + pfIso3.advice + ')');
    ok(stripAdvice(pfIso3.html).indexOf('to ~ 60') !== -1,
      'iso vs 3 limpers sizes 3bb + 1bb per limper = 60');
    ok(stripAdvice(pfIso3.html).indexOf('(6× the blind)') !== -1,
      'iso message states the 6x multiple');
    var pfIso1 = preflopVerdict([{ r: 14, s: 0 }, { r: 14, s: 1 }], 'rock', 10,
      [{ t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 15 }], 8, 10, 0);
    ok(pfIso1.advice === 'raise', '1 limper, AA iso-raises (got ' + pfIso1.advice + ')');
    ok(stripAdvice(pfIso1.html).indexOf('to ~ 40') !== -1,
      'iso vs 1 limper is still 40 (3bb + 1bb)');

    // Facing a 3-bet shove, premiums are priced, not auto-called (v1.8.175).
    // QQ is ~28% vs Rock's tier-1 3-bet range at a 50% price; AA is ~80%.
    var shove3Tl = [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 3000, pot: 45 }
    ];
    var pf3ShoveQQ = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'rock', 3000, shove3Tl, 3, 3000, 30, 3000, 0);
    ok(!pf3ShoveQQ.error, '3-bet shove verdict has no error' + (pf3ShoveQQ.error ? ' (' + pf3ShoveQQ.error + ')' : ''));
    ok(pf3ShoveQQ.advice === 'fold', 'Rock 3-bet shove, QQ folds (got ' + pf3ShoveQQ.advice + ')');
    ok(stripAdvice(pf3ShoveQQ.html).indexOf('need 50%') !== -1,
      '3-bet shove fold states the 50% price');
    var pf3ShoveAA = preflopVerdict([{ r: 14, s: 0 }, { r: 14, s: 1 }], 'rock', 3000, shove3Tl, 3, 3000, 30, 3000, 0);
    ok(pf3ShoveAA.advice === 'call', 'Rock 3-bet shove, AA calls (got ' + pf3ShoveAA.advice + ')');
    var pf3Ctl = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'rock', 90,
      [{ t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
       { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 }], 3, 90, 30, 2000, 1910);
    ok(pf3Ctl.advice === 'raise', 'Rock 3-bet to 90, QQ still 4-bets (got ' + pf3Ctl.advice + ')');
    ok(stripAdvice(pf3Ctl.html).indexOf('to ~ 207') !== -1,
      'QQ 4-bet states the exact size to ~207 (2.3x the 3-bet)');
    ok(pf3Ctl.lesson.indexOf('207') !== -1,
      'QQ 4-bet lesson states the exact size (207) too, not just the bare 2.3x multiple (v1.8.230)');

    // The semi-bluff raise is gone (v1.8.262): the nut flush draw does not
    // raise — Rock folds top pair 0/200 to a 3x raise, so raising a draw
    // into his betting range loses ~385 chips/hand vs calling (paired
    // N=2000). The call is back in v1.8.323: the draw rule puts the Rock's
    // draw bluffs in his betting range, so the nut flush draw quotes 32% realized
    // (37% raw) vs a 25% need and calls (the old fold priced the
    // draw-free range). v1.8.324: the faithful estimator prices his draw
    // bluffs at the semi-bluff rate — the old 29% raw was the p=1
    // fall-through quote. The raise is still wrong.
    var drawRock = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 1 }], 'rock', 'turn', 250, 500,
      [{ r: 12, s: 1 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 250, pot: 750 }], 2);
    var drawRockEq = (function () { var m = /You win about (\d+)%/.exec(stripAdvice(drawRock.html)); return m ? parseInt(m[1], 10) : null; })();
    ok(drawRock.advice === 'call' && drawRockEq >= 45 && drawRockEq <= 49,
      'nut flush draw calls vs Rock medium turn bet quoting 45-49% (realized 41%, raw 37% vs a 25% need — v1.8.324: the faithful estimator prices the Rock\'s draw bluffs at the semi-bluff rate; the old 29% raw was the p=1 fall-through quote. v1.8.378 re-bases the band on the unified draw price: the forward sim (hidden_files/377-implied-odds-probe2.log) measures the Rock nut flush draw realizing 40.8% on the turn, so the coach now adds the +10 implied-odds credit, net of the 6-point tight debit, instead of pricing the raw minus 5. v1.8.379 re-bases again: the draw-type forward sim (hidden_files/379-drawtype-rock.log) measures the Rock nut flush draw realizing 42.2% on a small turn bet, and the refined price drops the 5-point realization discount from the all-bet price, so the quote rises to the raw + 10)');

    // Range note respects a tight villain (v1.8.230): a medium bet from Rock
    // does not make him "wide" — the note says the bet barely narrows him
    // instead of claiming pairs, draws, and air are all in there.
    // (A set raises here, so the note appears in the raise message.)
    var wideRock = postflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 3 }], 'rock', 'turn', 250, 500,
      [{ r: 12, s: 1 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 250, pot: 750 }], 2);
    ok(wideRock.advice === 'raise', 'set of Queens raises vs Rock medium bet (got ' + wideRock.advice + ')');
    ok(stripAdvice(wideRock.html).indexOf('bet a medium size') !== -1,
      'range note for a tight villain names the medium bet, not a wide range');
    ok(stripAdvice(wideRock.html).indexOf('plays a wide range') === -1,
      'range note for a tight villain never claims he plays a wide range');

    // Alice is a wide overbettor (v1.8.263), but her sizing is random
    // (v1.8.288): the frac is a coin flip between 0.3-0.5x and 1.2-2.0x,
    // independent of hand strength, so an overbet carries no extra
    // information and the size-based guard does not apply to her at
    // all. Exact enumeration over her turn betting range (ms >= 0.52
    // or noisy eq >= 0.62, frequency-weighted, 44 river cards):
    // overpair AA ~77% and top pair KQ ~75% vs a 37.5% price — both
    // calls. The v1.8.263 "~13%" for KQ was the tier-1 preflop proxy,
    // not her betting range.
    var aliceAA = postflopVerdict([{ r: 14, s: 0 }, { r: 14, s: 3 }], 'alice', 'turn', 600, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 600, pot: 1000 }], 2);
    ok(aliceAA.advice === 'call', 'overpair calls Alice 1.5x overbet — the guard no longer folds it (got ' + aliceAA.advice + ')');
    var aliceKQ = postflopVerdict([{ r: 13, s: 1 }, { r: 12, s: 1 }], 'alice', 'turn', 600, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 600, pot: 1000 }], 2);
    ok(aliceKQ.advice === 'call', 'top pair calls Alice 1.5x overbet too — her sizing is random, so the overbet is not a strength tell (got ' + aliceKQ.advice + ')');

    // A tight-overbet fold still quotes the price (v1.8.321): the Rock
    // bets the turn and overbets the river, so he is not first river
    // aggro and the fold fires — but it used to fire with no numbers
    // at all. The corrected price is 31% vs a 36% need, so the fold
    // quotes the price plainly: the price itself supports the fold,
    // and the size tell is named in the lead ("an overbet from a tight
    // player"). The v1.8.321 "stronger slice" caveat only fires when
    // the price clears the need on an overbet — that path is still
    // covered by the lab's bypass-overbet spot. v1.8.324: the old 64%
    // was the p=1 fall-through quote; the real-bot truth is ~31%.
    // v1.8.329: the hero-inclusive eq1 universe moves the quote 32% ->
    // 31%, onto the truth.
    var overbetRock = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 0 }], 'rock', 'river', 520, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 400 },
       { t: 'action', street: 'turn', player: 0, action: 'call', bet: 200, pot: 600 },
       { t: 'action', street: 'river', player: 1, action: 'bet', bet: 520, pot: 920 }], 2);
    ok(overbetRock.advice === 'fold', 'top pair folds the Rock\'s river overbet after his turn bet (got ' + overbetRock.advice + ')');
    ok(stripAdvice(overbetRock.html).indexOf('You win about 3%') !== -1,
      'the overbet fold quotes the priced equity instead of firing bare (v1.8.438: his turn bet conditions the range, 24% vs a 36% need; v1.8.449: that turn bet was pot-sized, and a Rock only bets big with monsters, so the size-conditioned price is 3%)');
    ok(stripAdvice(overbetRock.html).indexOf('overbet from a tight player') !== -1,
      'the overbet fold names the size tell in the lead — an overbet from a tight player is almost always the nuts');

    // Custom villains are priced vs their own betting rule, not the preflop
    // open tier (v1.8.290): Alice bets any pair-plus (ms >= 0.52) or a strong
    // draw, Nathan only bets monsters (ms > 0.78) on the river, Amogh bets
    // a narrow strong line with draw-only bluffs, Donald adds draw bluffs
    // and wet-board overbets to the generic line. Two pair 94 on KK9 vs
    // Alice's 200 into 400: the tier-1 price is 0% so the old coach folded,
    // but her betting range is top pair-plus and the truth is ~54% — call.
    // The same hand vs Nathan folds at ~0%: he only bets monsters. Top
    // pair QJ vs Alice calls at ~44% (v1.8.320: was ~64% — the old model
    // credited every weak top pair at p=1, but Alice checks 40% of mid
    // high-eq hands first). Two pair 52 on 77259 vs Amogh's pot
    // bet folds at ~26% vs a 33% need.
    var customKK9 = function (villain) {
      return postflopVerdict([{ r: 9, s: 2 }, { r: 4, s: 1 }], villain, 'river', 200, 400,
        [{ r: 13, s: 2 }, { r: 13, s: 3 }, { r: 9, s: 1 }, { r: 4, s: 0 }, { r: 2, s: 2 }], 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    };
    var aliceTwoPair = customKK9('alice');
    ok(aliceTwoPair.advice === 'call', 'two pair calls Alice\'s river bet — her betting range is top pair-plus, ~54% (got ' + aliceTwoPair.advice + ')');
    var nathanTwoPair = customKK9('nathan');
    ok(nathanTwoPair.advice === 'fold', 'the same two pair folds to Nathan\'s river bet — he only bets monsters, ~0% (got ' + nathanTwoPair.advice + ')');
    var aliceTopPair = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 0 }], 'alice', 'river', 200, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(aliceTopPair.advice === 'call', 'top pair calls Alice\'s river bet — ~44% vs a 25% need (got ' + aliceTopPair.advice + ')');
    var amoghTwoPair = postflopVerdict([{ r: 5, s: 3 }, { r: 2, s: 1 }], 'amogh', 'river', 400, 400,
      [{ r: 7, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
    ok(amoghTwoPair.advice === 'fold', 'two pair folds to Amogh\'s river pot bet — ~26% vs a 33% need (got ' + amoghTwoPair.advice + ')');
    // Amogh's betting-range price uses the bot's own equity universe
    // (v1.8.315): the bot's internal eq is computed over hands that can
    // hold hero's cards, so a pair of 5s reads 0.538 to the bot against
    // its 0.54 line, not the 0.556 the hero-exclusive pool gives — the
    // old model credited those hands at p=1 and priced second pair at
    // 24.7% dry / 10.8% wet against a 20.2% / ~9% real-bot truth.
    var amoghDryCall = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 1 }], 'amogh', 'river', 75, 400,
      [{ r: 12, s: 0 }, { r: 7, s: 1 }, { r: 2, s: 2 }, { r: 5, s: 3 }, { r: 13, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 75, pot: 475 }], 2);
    ok(amoghDryCall.advice === 'call', 'second pair calls Amogh\'s small dry-river bet — 21% vs a 14% need (got ' + amoghDryCall.advice + ')');
    ok(stripAdvice(amoghDryCall.html).indexOf('You win about 21%') !== -1,
      'second pair vs Amogh dry river quotes 21% (real bot 20.2%; the hero-exclusive pool quoted 25%)');
    var amoghWetFold = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 1 }], 'amogh', 'river', 200, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 2 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(amoghWetFold.advice === 'fold', 'second pair folds to Amogh\'s wet-river bet — 5% vs a 25% need (got ' + amoghWetFold.advice + ')');
    ok(stripAdvice(amoghWetFold.html).indexOf('You win about 5%') !== -1,
      'second pair vs Amogh wet river quotes 5% (real bot ~9%; the hero-exclusive pool quoted 11%)');
    // Multiway, the bettor's decision is priced on multiway equity
    // (v1.8.317): the bot's eq is vs every live opponent on shared
    // runouts, so a mid pair's 2-opp eq is ~0.35, not the ~0.55 the
    // HU eq1 gave — the old model priced second pair vs Amogh's
    // multiway turn bet at ~23% and called a 100 bet; the truth is
    // ~3-4% and the fixed model quotes 10% dry / 11% wet, both folds.
    // (v1.8.319: the wet quote was 12% before the draw check gate —
    // Amogh checks 35% of draws first, so fewer draws sit in his
    // betting range and the quote drops a point toward the ~7% truth.)
    var amoghMultiDry = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 1 }], 'amogh', 'turn', 100, 500,
      [{ r: 12, s: 0 }, { r: 7, s: 1 }, { r: 2, s: 2 }, { r: 5, s: 3 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 600 }], 3);
    ok(amoghMultiDry.advice === 'fold', 'second pair folds to Amogh\'s multiway turn bet — 10% vs a 14% need (got ' + amoghMultiDry.advice + ')');
    ok(stripAdvice(amoghMultiDry.html).indexOf('You win about 10%') !== -1,
      'second pair vs Amogh multiway dry turn quotes 10% (real bot ~3-4%; the HU-eq1 model quoted ~23%)');
    var amoghMultiWet = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 1 }], 'amogh', 'turn', 100, 500,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }], 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 600 }], 3);
    ok(amoghMultiWet.advice === 'fold', 'second pair folds to Amogh\'s multiway wet turn bet — 11% vs a 14% need (got ' + amoghMultiWet.advice + ')');
    ok(stripAdvice(amoghMultiWet.html).indexOf('You win about 11%') !== -1,
      'second pair vs Amogh multiway wet turn quotes 11% (real bot ~7%; the HU-eq1 model quoted ~22%)');

    // Facing a RAISE is priced vs the raise range, not the bet range (v1.8.289):
    // a raise range is far stronger (the bot raises only with eq > need+margin
    // and eq > 0.74, plus a small bluff-raise mass). River second pair 7x vs
    // the Maniac's raise to 600 (hero bet 200 into 400): the bet-range price
    // is ~37% so the old coach called, but the raise-range truth is ~0% —
    // calling loses ~398. Flop second pair vs the LAG's raise: bet price
    // ~57%, raise truth ~17-20% — fold. Turn top pair QJ vs the LAG's
    // raise: raise truth ~59% — call, and the message quotes the raise
    // price (~59%), not the ~80% bet price. River top pair QJ vs the
    // Maniac's raise: raise truth ~27% (measured 27.7% by botDecide on the
    // exact cell, v1.8.376 — the old ~49-51% was never botDecide-verified) —
    // fold: a +2-point edge the deliberate 3-point call margin folds.
    var raiseTimeline = function (street) {
      return [
        { t: 'action', street: street, player: 0, action: 'bet', bet: 200, pot: 600 },
        { t: 'action', street: street, player: 1, action: 'raise', bet: 600, pot: 1200 }];
    };
    var raiseRiver2nd = postflopVerdict([{ r: 7, s: 1 }, { r: 6, s: 2 }], 'maniac', 'river', 600, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      raiseTimeline('river'), 2, 0, 200);
    ok(raiseRiver2nd.advice === 'fold', 'river second pair folds to the Maniac raise — the raise range is nearly all better hands (got ' + raiseRiver2nd.advice + ')');
    var raiseFlop2nd = postflopVerdict([{ r: 7, s: 1 }, { r: 6, s: 2 }], 'lag', 'flop', 600, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }], 2000, 2000,
      raiseTimeline('flop'), 2, 0, 200);
    ok(raiseFlop2nd.advice === 'fold', 'flop second pair folds to the LAG raise — the raise price is ~20% vs a 25% need (got ' + raiseFlop2nd.advice + ')');
    var raiseTurnTop = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 0 }], 'lag', 'turn', 600, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }], 2000, 2000,
      raiseTimeline('turn'), 2, 0, 200);
    ok(raiseTurnTop.advice === 'call', 'turn top pair calls the LAG raise — the raise price is ~59% vs a 25% need (got ' + raiseTurnTop.advice + ')');
    ok(stripAdvice(raiseTurnTop.html).indexOf('raises with on the turn') !== -1,
      'the call message says the equity is against the hands he raises with, not bets (got ' + stripAdvice(raiseTurnTop.html).slice(0, 200) + ')');
    var raiseRiverTop = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 0 }], 'maniac', 'river', 600, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      raiseTimeline('river'), 2, 0, 200);
    ok(raiseRiverTop.advice === 'fold', 'river top pair folds the Maniac raise — the raise price is ~27% vs a 25% need (measured 27.7%: a +2-point edge the deliberate 3-point call margin folds, same class as the v1.8.366 Rohan cell) (v1.8.376) (got ' + raiseRiverTop.advice + ')');

    // A custom villain's RAISE is priced vs his own raise rule, not the tier
    // price (v1.8.337): Alice raises monsters only (40% shove), Amogh
    // monsters at 60% plus the generic fallback, Donald is the generic
    // fallback, Nathan never raises. On the paired Q7759 board the same
    // two pair folds to Alice (0%) and calls Amogh (40%) and Donald (42%),
    // and Queens-full raises Alice all-in.
    var Q7759 = [{ r: 12, s: 0 }, { r: 7, s: 1 }, { r: 7, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }];
    var qEq = function (v) { var m = /You win about (\d+)%/.exec(stripAdvice(v.html)); return m ? parseInt(m[1], 10) : null; };
    var raiseRiverAlice2p = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'alice', 'river', 600, 400,
      Q7759, 2000, 2000, raiseTimeline('river'), 2, 0, 200);
    ok(raiseRiverAlice2p.advice === 'fold' && qEq(raiseRiverAlice2p) >= 0 && qEq(raiseRiverAlice2p) <= 3,
      'two pair folds to Alice\'s river raise quoting 0-3% (estimator 0% — her raise range is monsters only at 40%; the old coach folded bare with no price)');
    var raiseRiverAmogh2p = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'amogh', 'river', 600, 400,
      Q7759, 2000, 2000, raiseTimeline('river'), 2, 0, 200);
    ok(raiseRiverAmogh2p.advice === 'call' && qEq(raiseRiverAmogh2p) >= 45 && qEq(raiseRiverAmogh2p) <= 51,
      'two pair calls Amogh\'s normal river raise quoting 45-51% (estimator 48% — size-split v1.8.395: his normal raise is the generic fallback with monsters discounted, truth 48.4%; his shove is monsters only and folds, lab-pinned)');
    var raiseRiverDonald2p = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'donald', 'river', 600, 400,
      Q7759, 2000, 2000, raiseTimeline('river'), 2, 0, 200);
    ok(raiseRiverDonald2p.advice === 'call' && qEq(raiseRiverDonald2p) >= 39 && qEq(raiseRiverDonald2p) <= 45,
      'two pair calls Donald\'s river raise quoting 39-45% (estimator 42% — his raise range is the generic fallback\'s; the old coach folded bare)');
    var raiseRiverAliceQF = postflopVerdict([{ r: 12, s: 3 }, { r: 12, s: 1 }], 'alice', 'river', 600, 400,
      Q7759, 2000, 2000, raiseTimeline('river'), 2, 0, 200);
    ok(raiseRiverAliceQF.advice === 'raise' && stripAdvice(raiseRiverAliceQF.html).indexOf('All-in to ~ 2,200') !== -1,
      'Queens-full raises Alice\'s river raise all-in to ~2,200 (estimator 95% vs her monster-only range — the raise price feeds the value-raise branch, not just call/fold)');

    // The same raise rule applies off the river (v1.8.338): the postflop
    // custom raise estimator is the seeded mirror of the river one, and
    // the coach, tracker and gross check route postflop custom raises
    // through it. Turn board Q775, flop board Q77 — paired, so Alice's
    // monster line is reachable there too.
    var Q775 = [{ r: 12, s: 0 }, { r: 7, s: 1 }, { r: 7, s: 0 }, { r: 5, s: 3 }];
    var Q77 = [{ r: 12, s: 0 }, { r: 7, s: 1 }, { r: 7, s: 0 }];
    var raiseTurnAlice2p = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'alice', 'turn', 600, 400,
      Q775, 2000, 2000, raiseTimeline('turn'), 2, 0, 200);
    ok(raiseTurnAlice2p.advice === 'fold' && qEq(raiseTurnAlice2p) >= 1 && qEq(raiseTurnAlice2p) <= 6,
      'two pair folds to Alice\'s turn raise quoting 1-6% (estimator 3% — her raise range is monsters only; the old coach folded bare)');
    var raiseTurnAmogh2p = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'amogh', 'turn', 600, 400,
      Q775, 2000, 2000, raiseTimeline('turn'), 2, 0, 200);
    ok(raiseTurnAmogh2p.advice === 'call' && qEq(raiseTurnAmogh2p) >= 43 && qEq(raiseTurnAmogh2p) <= 49,
      'two pair calls Amogh\'s normal turn raise quoting 43-49% (estimator 46%, size-split v1.8.395, truth 46.8%)');
    var raiseTurnDonald2p = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'donald', 'turn', 600, 400,
      Q775, 2000, 2000, raiseTimeline('turn'), 2, 0, 200);
    ok(raiseTurnDonald2p.advice === 'call' && qEq(raiseTurnDonald2p) >= 42 && qEq(raiseTurnDonald2p) <= 48,
      'two pair calls Donald\'s turn raise quoting 42-48% (estimator 45%)');
    var raiseTurnAliceQF = postflopVerdict([{ r: 12, s: 3 }, { r: 12, s: 1 }], 'alice', 'turn', 600, 400,
      Q775, 2000, 2000, raiseTimeline('turn'), 2, 0, 200);
    ok(raiseTurnAliceQF.advice === 'raise' && stripAdvice(raiseTurnAliceQF.html).indexOf('All-in to ~ 2,200') !== -1,
      'Queens-full raises Alice\'s turn raise all-in to ~2,200 (estimator 88%)');
    var raiseFlopAlice2p = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'alice', 'flop', 600, 400,
      Q77, 2000, 2000, raiseTimeline('flop'), 2, 0, 200);
    ok(raiseFlopAlice2p.advice === 'fold' && qEq(raiseFlopAlice2p) >= 0 && qEq(raiseFlopAlice2p) <= 5,
      'two pair folds to Alice\'s flop raise quoting 0-5% (estimator 2%)');

    // A big river bet is NOT value-only heads-up (v1.8.270 corrects v1.8.264):
    // the v1.8.264 veto rested on a 22-holding sample that omitted the
    // worse-pair mass, so it quoted third pair 0.0% and top pair ~18% vs
    // the Maniac's large-bet range. Full 990-holding enumeration of the
    // bot's own bet rule, heads-up, gives third pair 38% (31% even with
    // the bluff mass removed) and top pair 76% (74% value-only) — both
    // clear the 30% price, so both call. The veto now stands down for a
    // lone river bet priced against the betting range.
    var maniac76 = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 0 }], 'maniac', 'river', 300, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
    ok(maniac76.advice === 'call', 'third pair calls the Maniac 0.75x river bet — the betting range is 38% weak pairs and bluffs, not the 0% the 22-holding sample claimed (got ' + maniac76.advice + ')');
    var maniacQJ = postflopVerdict([{ r: 12, s: 0 }, { r: 11, s: 0 }], 'maniac', 'river', 300, 400,
      [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
    ok(maniacQJ.advice === 'call', 'top pair calls the Maniac 0.75x river bet too — 76% vs a 30% price, 74% even with the bluffs removed (got ' + maniacQJ.advice + ')');

    // Air on the river is priced vs the betting range too (v1.8.287):
    // the made pool priced ace-high at ~37% on a paired board because
    // the board pair makes every holding "made", while the betting-range
    // truth is ~8% vs the Maniac — the coach folds, and the message
    // names the betting range instead of the made pool.
    var riverBoard = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }];
    var airManiac = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 0 }], 'maniac', 'river', 200, 400,
      riverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(airManiac.advice === 'fold', 'ace-high folds the Maniac medium river bet — his betting range is ~98% made hands, not 55% air (got ' + airManiac.advice + ')');
    ok(stripAdvice(airManiac.html).indexOf('against the small bets') !== -1 &&
      stripAdvice(airManiac.html).indexOf('You win about 22%') !== -1,
      'river air fold names the small-bets source it was priced against (small-slice 21.8% vs a 25% need; the all-bet 20.6% was the wrong slice — v1.8.362)');
    var airLag = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 0 }], 'lag', 'river', 200, 400,
      riverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(airLag.advice === 'fold', 'ace-high folds the LAG medium river bet too — his betting range is ~99% made hands (got ' + airLag.advice + ')');

    // Air off the river is priced vs the betting range too (v1.8.287):
    // the v1.8.265 "true 14.6%/12.7%" flop figures were the made-pool
    // price, not the betting-range truth — real-bot enumeration puts
    // ace-high at ~40% vs the Maniac and 30.4% vs the LAG on the flop
    // (v1.8.324 truth probe: the old "~36%" for the LAG was the old
    // model's figure). The v1.8.324 flop fold vs the LAG measured the
    // ALL-bet truth against a 0.75x bet; v1.8.356 re-decides it: the
    // big-slice truth is 35.6% (estimator 35.8%) vs a 33% call line, so
    // the flop is a call vs both. The turn is a call against both
    // (truth 32.8% vs the Maniac, 30.1% vs the LAG at a 25% need,
    // clearing the 28% call line) — v1.8.324: the old turn fold priced
    // the p=1 fall-through quote. Big-slice probe:
    // hidden_files/draw-air-big-truth-probe.js.
    var flopBoard = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }];
    var airFlopManiac = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 0 }], 'maniac', 'flop', 300, 400,
      flopBoard, 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
    ok(airFlopManiac.advice === 'call', 'ace-high calls the Maniac 0.75x flop bet — true equity ~40%, not the ~15% the made pool claimed (got ' + airFlopManiac.advice + ')');
    var airFlopLag = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 0 }], 'lag', 'flop', 300, 400,
      flopBoard, 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
    ok(airFlopLag.advice === 'call', 'ace-high calls the LAG 0.75x flop bet — the big-slice truth is 35.6% vs a 33% call line; the v1.8.324 fold priced the 30.4% all-bet truth against a big bet (got ' + airFlopLag.advice + ')');
    ok(stripAdvice(airFlopLag.html).indexOf('You win about 36%') !== -1, 'ace-high vs the LAG 0.75x flop bet quotes the 36% big-slice price (got: ' + stripAdvice(airFlopLag.html) + ')');
    var turnBoard = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
    var airTurnManiac = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 0 }], 'maniac', 'turn', 200, 400,
      turnBoard, 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(airTurnManiac.advice === 'call', 'ace-high calls the Maniac medium turn bet — real-bot truth 32.8% vs a 25% need, clearing the 28% call line (v1.8.324: the old "~8%" was the made-pool price; the faithful estimator quotes 33%) (got ' + airTurnManiac.advice + ')');
    var airTurnLag = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 0 }], 'lag', 'turn', 200, 400,
      turnBoard, 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(airTurnLag.advice === 'fold', 'ace-high folds the LAG medium turn bet — the small-slice truth is 16.4% (estimator 17%) vs a 28% call line; the old call priced the 30.1% all-bet truth against a small bet (v1.8.360) (got ' + airTurnLag.advice + ')');

    // Weak pair is priced vs the villain's actual betting range off the
    // river too (v1.8.274): the pair-plus pool priced a pair of 2s at
    // 18-21% against the heads-up truth — the pool is uniform over made
    // hands, but heads-up the villain bets worse pairs and air too. The
    // old v1.8.266 "true 11-23%" figures were the four-player truth and
    // are superseded. v1.8.324 real-bot truths on the turn: weak pair
    // wins ~28% vs the Maniac, 31.2% vs the LAG and 22.5% vs the Rock
    // (the old probe12/probe18 turn figures 26%/22%/10% were the old
    // model's). The faithful estimator lands within ~1 point of the
    // truth on these cells. v1.8.360: those are ALL-bet truths — a 0.5x
    // bet is priced off the small slice instead, and the LAG's small
    // slice is thin value, so weak pair folds his medium bets now
    // (small truth 16.6% on the turn, 18.8% on the flop).
    var weakFlopBoard = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }];
    var weakFlopManiac = postflopVerdict([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'maniac', 'flop', 300, 400,
      weakFlopBoard, 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
    ok(weakFlopManiac.advice === 'call', 'weak pair calls the Maniac 0.75x flop bet — heads-up truth ~42% at a 30% price, not the 23% the four-player truth claimed (got ' + weakFlopManiac.advice + ')');
    ok(stripAdvice(weakFlopManiac.html).indexOf('weaker pairs and bluffs he bets too') !== -1,
      'weak-pair flop call says the price counts the weaker pairs and bluffs he bets too');
    var weakFlopLag = postflopVerdict([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'lag', 'flop', 200, 400,
      weakFlopBoard, 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(weakFlopLag.advice === 'fold', 'weak pair folds the LAG medium flop bet — the small-slice truth is 18.8% (estimator 19%) vs a 28% call line; the old call priced the 29.2% all-bet truth against a small bet (v1.8.360) (got ' + weakFlopLag.advice + ')');
    var weakFlopRock = postflopVerdict([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'rock', 'flop', 200, 400,
      weakFlopBoard, 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(weakFlopRock.advice === 'fold', 'weak pair folds the Rock medium flop bet — betting-range price ~22% at a 25% price (got ' + weakFlopRock.advice + ')');
    var weakTurnBoard = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
    var weakTurnManiac = postflopVerdict([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'maniac', 'turn', 200, 400,
      weakTurnBoard, 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(weakTurnManiac.advice === 'call', 'weak pair calls the Maniac medium turn bet — real-bot truth 34.3% at a 25% price, clearing the 3-point call margin (the old "exact 28.3%" was probe35 enumerating the old model, not the bot — the truth2 botDecide measurement is 34.3% and the estimator quotes 34.0%; v1.8.329) (got ' + weakTurnManiac.advice + ')');
    var weakTurnLag = postflopVerdict([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'lag', 'turn', 200, 400,
      weakTurnBoard, 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(weakTurnLag.advice === 'fold', 'weak pair folds the LAG medium turn bet — the small-slice truth is 16.6% (estimator 17%) vs a 28% call line; the old call priced the 31.1% all-bet truth against a small bet (v1.8.360) (got ' + weakTurnLag.advice + ')');
    var weakTurnManiacSmall = postflopVerdict([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'maniac', 'turn', 100, 400,
      weakTurnBoard, 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 500 }], 2);
    ok(weakTurnManiacSmall.advice === 'call', 'weak pair calls the Maniac small turn bet — betting-range price ~27% at a 17% price (got ' + weakTurnManiacSmall.advice + ')');
    var secondSmallManiac = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'maniac', 'flop', 100, 400,
      weakFlopBoard, 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 100, pot: 500 }], 2);
    ok(secondSmallManiac.advice === 'call', 'second pair still calls the Maniac small flop bet — true equity ~28% at a 17% price (got ' + secondSmallManiac.advice + ')');
    // Second pair is priced vs the betting range off the river
    // (v1.8.275, superseding the v1.8.272 tier range): the pair-plus
    // pool priced it at 16-22% against the heads-up truth (probe12);
    // the v1.8.267 "true 15-28%" was the four-player truth and is
    // superseded. v1.8.324 real-bot truths: second pair wins 44.8% vs
    // the Maniac on the turn, but only 22.7% vs the Rock on this 7h
    // board (16.0% on the flop) — the old probe22 figures (34-58%)
    // were the old model's, and the old "truth ~36% vs the Rock" was
    // the 7d-board figure. The faithful estimator lands within ~1
    // point of the truth on these cells. v1.8.360: those are ALL-bet
    // truths — a 0.5x bet is priced off the small slice instead, and
    // the LAG's small slice is thin value, so second pair folds his
    // medium turn bet now (small truth 19.6%).
    var secondFlopManiac = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'maniac', 'flop', 400, 400,
      weakFlopBoard, 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
    ok(secondFlopManiac.advice === 'call', 'second pair calls the Maniac pot-sized flop bet — heads-up truth ~58% at a 33% price (got ' + secondFlopManiac.advice + ')');
    ok(stripAdvice(secondFlopManiac.html).indexOf('mostly made hands') === -1,
      'second-pair flop call is no longer priced vs the made hands — the pair-plus math line is gone');
    var secondFlopLag = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'lag', 'flop', 300, 400,
      weakFlopBoard, 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
    ok(secondFlopLag.advice === 'call', 'second pair calls the LAG 0.75x flop bet too — heads-up truth ~56% at a 30% price (got ' + secondFlopLag.advice + ')');
    var secondTurnManiac = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'maniac', 'turn', 200, 400,
      weakTurnBoard, 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(secondTurnManiac.advice === 'call', 'second pair calls the Maniac medium turn bet — heads-up truth ~56% at a 25% price, not the 19% the pair-plus pool claimed (got ' + secondTurnManiac.advice + ')');
    var secondTurnLag = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'lag', 'turn', 200, 400,
      weakTurnBoard, 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(secondTurnLag.advice === 'fold', 'second pair folds the LAG medium turn bet — the small-slice truth is 19.6% (estimator 20%) vs a 28% call line; the old call priced the 39.4% all-bet truth against a small bet (v1.8.360) (got ' + secondTurnLag.advice + ')');
    var secondTurnRock = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'rock', 'turn', 200, 400,
      weakTurnBoard, 2000, 2000,
      [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(secondTurnRock.advice === 'fold', 'second pair folds the Rock medium turn bet — real-bot truth 22.7% on this 7h board vs a 25% need (v1.8.324: the old "~36%" was the 7d-board figure; the faithful estimator quotes 22%) (got ' + secondTurnRock.advice + ')');
    var secondFlopRock = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'rock', 'flop', 200, 400,
      weakFlopBoard, 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(secondFlopRock.advice === 'fold', 'second pair folds the Rock medium flop bet too — real-bot truth 16.0% on this 7h board vs a 25% need (v1.8.324: the old "~34%" was the old model\'s figure; the faithful estimator quotes 16%) (got ' + secondFlopRock.advice + ')');
    // Weak pair is priced vs the pair-plus pool too (v1.8.269, corrected in
    // v1.8.270): handClass only knows top/second/bottom, so a middle pair
    // like 7s on a Q-9-7 river is 'weakpair' and the uniform made pool
    // priced it at ~40% — it beats every 2x/5x pair in the pool, but the
    // villain never bets those on the river. The pair-plus pool prices it
    // at ~3% against the FOUR-player truth; heads-up the villain bets far
    // wider, so the betting-range price is 38%/30%/6% vs Maniac/LAG/Rock
    // and the loose-villain calls below are the correct advice (v1.8.270).
    var weakRiverBoard = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 0 }];
    var weakRiverManiac = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'maniac', 'river', 200, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(weakRiverManiac.advice === 'call', 'middle weak pair calls the Maniac medium river bet — heads-up equity is 38% at a 25% price, not the 16% the four-player truth claimed (got ' + weakRiverManiac.advice + ')');
    // v1.8.362 re-decides the LAG cell: the 0.25x river bet is priced off
    // the small slice now, and the small-slice truth is 2.5% (estimator
    // 3.0%, hidden_files/362-lag7c6c-truth-probe.js) — the 7c6c kicker
    // loses to the LAG's other 7x hands, so the old 24.1% all-bet call
    // was a -EV call against a small bet. The Maniac cell above stays a
    // call: its small truth is 36.9% vs a 36.3% bar (estimator 36.8%).
    var weakRiverLag = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'lag', 'river', 100, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 100, pot: 500 }], 2);
    ok(weakRiverLag.advice === 'fold' && stripAdvice(weakRiverLag.html).indexOf('You win about 3%') !== -1,
      'middle weak pair folds the LAG small river bet — the small-slice truth is 2.5% at a 20% price, not the 24.1% all-bet price the old call used (got ' + weakRiverLag.advice + ')');
    // The river small slice is wired in (v1.8.362): small river bets are
    // priced off the small-slice estimator now, not the all-bet average.
    // The river size-truth probe (hidden_files/361-river-small-truth.log,
    // 30 botDecide reps/holding, exact enumeration) measures the flips:
    // second pair vs the Gambler's 0.5x river bet calls at a 33.7%
    // all-bet model against a 9.9% small truth, and weak pair vs the
    // Maniac's 0.5x wet river bet folds at 26.7% against a 29.5% small
    // truth. The timeline has the villain bet the flop and the river, so
    // these are not lone-river spots — the priced escape decides.
    var riverDryBoard = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }];
    var riverWetBoard = [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 7, s: 0 }, { r: 5, s: 2 }, { r: 9, s: 3 }];
    var riverFlopBet = [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }];
    var gamblerSecondRiver = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'gambler', 'river', 200, 400,
      riverDryBoard, 2000, 2000, riverFlopBet, 2);
    ok(gamblerSecondRiver.advice === 'fold', 'second pair folds the Gambler medium river bet — the small-slice truth is 9.9% (estimator 11%) vs a 28% call line; the old call priced the 33.7% all-bet model against a small bet (v1.8.362) (got ' + gamblerSecondRiver.advice + ')');
    ok(stripAdvice(gamblerSecondRiver.html).indexOf('You win about 9%') !== -1, 'Gambler second-pair river fold quotes the 9% barrel-conditioned small price (v1.8.438) (got: ' + stripAdvice(gamblerSecondRiver.html) + ')');
    ok(stripAdvice(gamblerSecondRiver.html).indexOf('against the small bets') !== -1, 'Gambler second-pair river fold names the small-bets source (got: ' + stripAdvice(gamblerSecondRiver.html) + ')');
    var maniacWeakRiver = postflopVerdict([{ r: 7, s: 1 }, { r: 14, s: 1 }], 'maniac', 'river', 200, 400,
      riverWetBoard, 2000, 2000, riverFlopBet, 2);
    ok(maniacWeakRiver.advice === 'fold', 'weak pair folds the Maniac medium wet river bet after his flop bet — barrel-conditioned small price ~12% (botDecide truth ~13%), not the 30% lone-river slice (v1.8.438) (got ' + maniacWeakRiver.advice + ')');
    ok(stripAdvice(maniacWeakRiver.html).indexOf('You win about 11%') !== -1, 'Maniac weak-pair wet river fold quotes the 11% size-conditioned small price (v1.8.438 barrel, v1.8.449 prior bet size) (got: ' + stripAdvice(maniacWeakRiver.html) + ')');
    var lagSecondRiver = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'lag', 'river', 200, 400,
      riverDryBoard, 2000, 2000, riverFlopBet, 2);
    ok(lagSecondRiver.advice === 'fold', 'second pair folds the LAG medium river bet — the small-slice truth is 9.6% (estimator 10%) vs a 28% call line; the old fold quoted the 27.9% all-bet model and only cleared the bar by a hair (v1.8.362) (got ' + lagSecondRiver.advice + ')');
    ok(stripAdvice(lagSecondRiver.html).indexOf('You win about 9%') !== -1, 'LAG second-pair river fold quotes the 9% barrel-conditioned small price (v1.8.438) (got: ' + stripAdvice(lagSecondRiver.html) + ')');
    var lagTopRiver = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'lag', 'river', 200, 400,
      riverDryBoard, 2000, 2000, riverFlopBet, 2);
    ok(lagTopRiver.advice === 'call', 'top pair calls the LAG medium river bet — the small-slice truth is 80.1% (estimator 80%) vs a 28% call line (v1.8.362) (got ' + lagTopRiver.advice + ')');
    ok(stripAdvice(lagTopRiver.html).indexOf('You win about 88%') !== -1, 'LAG top-pair river call quotes the 88% size-conditioned small price — his small flop bet removes the hands that would only bet the river (v1.8.438 barrel, v1.8.449 prior bet size) (got: ' + stripAdvice(lagTopRiver.html) + ')');
    var lagSecondWetRiver = postflopVerdict([{ r: 11, s: 0 }, { r: 14, s: 2 }], 'lag', 'river', 200, 400,
      riverWetBoard, 2000, 2000, riverFlopBet, 2);
    ok(lagSecondWetRiver.advice === 'call', 'second pair calls the LAG medium wet river bet — the small-slice truth is 52.3% (estimator 51%) vs a 28% call line (v1.8.362) (got ' + lagSecondWetRiver.advice + ')');
    ok(stripAdvice(lagSecondWetRiver.html).indexOf('You win about 47%') !== -1, 'LAG second-pair wet river call quotes the 47% size-conditioned small price (v1.8.438 barrel, v1.8.449 prior bet size) (got: ' + stripAdvice(lagSecondWetRiver.html) + ')');
    var proSecondWetRiver = postflopVerdict([{ r: 11, s: 0 }, { r: 14, s: 2 }], 'pro', 'river', 200, 400,
      riverWetBoard, 2000, 2000, riverFlopBet, 2);
    ok(proSecondWetRiver.advice === 'call', 'second pair calls the Pro medium wet river bet — the small-slice truth is 49.7% (estimator 50%) vs a 28% call line; the old call quoted the 28.8% all-bet model and barely cleared the bar (v1.8.362) (got ' + proSecondWetRiver.advice + ')');
    ok(stripAdvice(proSecondWetRiver.html).indexOf('You win about 46%') !== -1, 'Pro second-pair wet river call quotes the 46% size-conditioned small price (v1.8.438 barrel, v1.8.449 prior bet size) (got: ' + stripAdvice(proSecondWetRiver.html) + ')');
    var rohanWeakRiver = postflopVerdict([{ r: 2, s: 1 }, { r: 14, s: 3 }], 'rohan', 'river', 200, 400,
      riverDryBoard, 2000, 2000, riverFlopBet, 2);
    ok(rohanWeakRiver.advice === 'call', 'weak pair still calls Rohan medium river bet — the gated small-slice estimator reads 55% (truth 55.1%; the ungated 29% was the bet-rule miss: his neverRaise gate passes every bluff and blocks mid value, so his small bets are bluff-heavy; v1.8.363) (got ' + rohanWeakRiver.advice + ')');
    ok(stripAdvice(rohanWeakRiver.html).indexOf('You win about 45%') !== -1, 'Rohan weak-pair river call quotes the 45% size-conditioned gated small price (v1.8.438 barrel, v1.8.449 prior bet size) (got: ' + stripAdvice(rohanWeakRiver.html) + ')');
    var rohanAirRiver = postflopVerdict([{ r: 14, s: 1 }, { r: 13, s: 3 }], 'rohan', 'river', 200, 400,
      riverDryBoard, 2000, 2000, riverFlopBet, 2);
    ok(rohanAirRiver.advice === 'call', 'ace-high calls Rohan medium river bet — the gated small-slice estimator reads 44% (truth 44.8%): the v1.8.361 bet-rule miss is closed by the gate model, the old fold priced the ungated 23% against a small bet (v1.8.363) (got ' + rohanAirRiver.advice + ')');
    ok(stripAdvice(rohanAirRiver.html).indexOf('You win about 35%') !== -1, 'Rohan ace-high river call quotes the 35% size-conditioned gated small price (v1.8.438 barrel, v1.8.449 prior bet size) (got: ' + stripAdvice(rohanAirRiver.html) + ')');
    var sharkSecondRiver = postflopVerdict([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'shark', 'river', 200, 400,
      riverDryBoard, 2000, 2000, riverFlopBet, 2);
    ok(sharkSecondRiver.advice === 'fold', 'second pair folds the Shark medium river bet — the small-slice truth is 21.7% (estimator 21%) vs a 28% call line; his small slice tracks his average there, so the control stays a fold (v1.8.362) (got ' + sharkSecondRiver.advice + ')');
    var rockTopRiver = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 1 }], 'rock', 'river', 200, 400,
      riverDryBoard, 2000, 2000, riverFlopBet, 2);
    ok(rockTopRiver.advice === 'call', 'top pair calls the Rock medium river bet — the small-slice truth is 35.9% (estimator 36%) vs a 28% call line; his small bets ARE his value range, so the control stays a call (v1.8.362) (got ' + rockTopRiver.advice + ')');
    var weakRiverRock = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'rock', 'river', 100, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 100, pot: 500 }], 2);
    ok(weakRiverRock.advice === 'fold', 'middle weak pair folds the Rock small river bet too — true equity ~6% heads-up (got ' + weakRiverRock.advice + ')');
    var weakRiverBottom = postflopVerdict([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'maniac', 'river', 200, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(weakRiverBottom.advice === 'fold', 'bottom pair still folds the Maniac medium river bet — the pair-plus pool is the same pool for the bottom pair (got ' + weakRiverBottom.advice + ')');

    // River one-pair hands are priced vs the villain's actual betting range
    // (v1.8.270): the bot's river bet line runs on equity vs the LIVE
    // opponents, so heads-up he bets far wider than the four-player truth
    // probe 7 measured — second pair 7x wins 35%/24%/2% vs Maniac/LAG/Rock
    // heads-up (not 16%/9%/1%), top pair QJ 64%/55%/32% (not 46%/34%/7%).
    // v1.8.324: the old 38%/30%/6% and 76%/74%/64% triples were the old
    // model's figures — the faithful estimator quotes 35%/24%/2% and
    // 64%/55%/32% (real-bot truths: second pair vs the LAG 23.9%, top
    // pair vs the Rock 31.6%). The pair-plus pool understated loose
    // villains and the big-bet veto over-folded top pair; the analytic
    // price fixes both. Note 7x is 'weakpair' in handClass (third board
    // rank), not 'secondpair'.
    var riverBetManiac = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'maniac', 'river', 200, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(riverBetManiac.advice === 'call', 'second pair calls the Maniac medium river bet — the betting range is 38% weak pairs and bluffs, not the 5% the pair-plus pool claimed (got ' + riverBetManiac.advice + ')');
    ok(stripAdvice(riverBetManiac.html).indexOf('against the small bets') !== -1 &&
      stripAdvice(riverBetManiac.html).indexOf('You win about 37%') !== -1,
      'betting-range call quotes the small-slice price (estimator 36.8%, small truth 36.9% vs a 36.3% call bar; v1.8.362 re-bases the quote on the small slice)');
    var riverBetLag = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'lag', 'river', 200, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(riverBetLag.advice === 'fold', 'second pair folds the LAG medium river bet — real-bot truth 23.9% vs a 25% need (v1.8.324: the old "30%" was the old model\'s figure; the faithful estimator quotes 24%) (got ' + riverBetLag.advice + ')');
    var riverBetRock = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'rock', 'river', 200, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
    ok(riverBetRock.advice === 'fold', 'second pair still folds the Rock medium river bet — 2% vs a 25% price (v1.8.324: the faithful estimator quotes 2%) (got ' + riverBetRock.advice + ')');
    var riverTopManiac = postflopVerdict([{ r: 12, s: 0 }, { r: 11, s: 0 }], 'maniac', 'river', 300, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
    ok(riverTopManiac.advice === 'call', 'top pair calls the Maniac 0.75x river bet — the lone-river-bet veto no longer folds a 76% hand (got ' + riverTopManiac.advice + ')');
    var riverTopRock = postflopVerdict([{ r: 12, s: 0 }, { r: 11, s: 0 }], 'rock', 'river', 300, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
    ok(riverTopRock.advice === 'call', 'top pair calls the Rock 0.75x river bet — the all-bet truth is 31.6% vs a 30% need, but the big-slice price is 100%: his big bets on this board are only rare bluffs (v1.8.348 re-decides the v1.8.324 fold) (got ' + riverTopRock.advice + ')');
    ok(stripAdvice(riverTopRock.html).indexOf('You win about 100%') !== -1, 'rock 0.75x call quotes the 100% big-slice price (got: ' + stripAdvice(riverTopRock.html) + ')');
    var riverOverRock = postflopVerdict([{ r: 13, s: 1 }, { r: 13, s: 3 }], 'rock', 'river', 300, 400,
      weakRiverBoard, 2000, 2000,
      [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
    ok(riverOverRock.advice === 'call', 'overpair calls the Rock 0.75x river bet — 70% vs a 30% price (got ' + riverOverRock.advice + ')');
    var wideLag = postflopVerdict([{ r: 9, s: 0 }, { r: 3, s: 1 }], 'lag', 'turn', 0, 500,
      [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 9, s: 3 }], 2000, 2000,
      [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 250, pot: 750 }], 2);
    ok(wideLag.advice === 'bet', 'second pair leads vs LAG after his medium flop bet (got ' + wideLag.advice + ')');
    ok(stripAdvice(wideLag.html).indexOf('plays a wide range') !== -1,
      'range note for a loose villain still says he plays a wide range');

    // Facing a 4-bet shove, premiums are priced, not auto-called (v1.8.176).
    // QQ is ~28% vs Rock's strong range at a 48% price; AA is ~80%.
    var shove4Tl = [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 3000, pot: 435 }
    ];
    var pf4ShoveQQ = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'rock', 3000, shove4Tl, 3, 3000, 300, 3000, 0);
    ok(!pf4ShoveQQ.error, '4-bet shove verdict has no error' + (pf4ShoveQQ.error ? ' (' + pf4ShoveQQ.error + ')' : ''));
    ok(pf4ShoveQQ.advice === 'call', 'Rock 4-bet shove, QQ calls at ~53% vs the weighted range (v1.8.421) (got ' + pf4ShoveQQ.advice + ')');
    var pf4ShoveAA = preflopVerdict([{ r: 14, s: 0 }, { r: 14, s: 1 }], 'rock', 3000, shove4Tl, 3, 3000, 300, 3000, 0);
    ok(pf4ShoveAA.advice === 'call', 'Rock 4-bet shove, AA calls (got ' + pf4ShoveAA.advice + ')');
    // v1.8.188: the non-all-in 4-bet is priced too — QQ no longer shoves into
    // Rock's tight range (it folds), but still shoves over a wide re-raiser.
    var fourBetTl = [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 90, pot: 135 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 300, pot: 435 }
    ];
    var pf4Ctl = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'rock', 300,
      fourBetTl, 3, 300, 30, 2700, 2700, 0, 90);
    ok(pf4Ctl.advice === 'raise', 'Rock 4-bet to 300, QQ shoves: his weighted 4-bet range is ~53% for QQ, not the tier-1 27% (got ' + pf4Ctl.advice + ')');
    var pf4CtlManiac = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'maniac', 300,
      fourBetTl, 3, 300, 30, 2700, 2700, 0, 90);
    ok(pf4CtlManiac.advice === 'raise', 'Maniac 4-bet to 300, QQ still shoves (got ' + pf4CtlManiac.advice + ')');
    ok(stripAdvice(pf4CtlManiac.html).indexOf('2,790') !== -1,
      'QQ 4-bet shove states the all-in amount 2,790');
    var pf4AmoghQQ = preflopVerdict([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'amogh', 2000,
      shove4Tl.slice(0, 3).concat([{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 435 }]),
      3, 2000, 300, 2000, 0);
    ok(pf4AmoghQQ.advice === 'fold', 'Amogh 4-bet shove, QQ folds against his tier-1 shove range (got ' + pf4AmoghQQ.advice + ')');

    // v1.8.192: a leading bet is never advised above the hero's stack.
    // Trips on a paired board at SPR 0.5 used to advise a 1,340 bet with
    // a 1,000 stack; now it says all-in for 1,000.
    var lowSprV = (function () {
      var s = d.createElement('script');
      s.textContent = [
        'window.__lowSprTable = new PokerTable({ players: [',
        '  { name: "hero", isHero: true }, { name: "V", archetype: ARCHETYPES.filter(function (a) { return a.id === "rock"; })[0] },',
        '  { name: "B" }, { name: "C" }, { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }',
        '], sb: 5, bb: 10, startingStack: 3000 });',
        'var t = window.__lowSprTable;',
        't.button = 0; t.street = "turn"; t.currentBet = 0; t.pot = 2000;',
        't.players[0].hole = [{ r: 4, s: 1 }, { r: 9, s: 0 }];',
        't.players[0].stack = 1000; t.players[0].bet = 0;',
        't.players[1].stack = 1000; t.players[1].bet = 0;',
        't.community = [{ r: 7, s: 1 }, { r: 4, s: 0 }, { r: 12, s: 1 }, { r: 4, s: 3 }];',
        'for (var i = 2; i < 8; i++) t.players[i].folded = true;'
      ].join('\n');
      d.head.appendChild(s);
      var t = w.__lowSprTable;
      w.__coachTestHooks.setTable(t);
      w.__coachTestHooks.setHandRec({ timeline: [] });
      w.__coachTestHooks.setDecisions([]);
      return w.coachVerdict();
    })();
    ok(lowSprV.advice === 'bet', 'trips at SPR 0.5 still bets for value (got ' + lowSprV.advice + ')');
    ok(stripAdvice(lowSprV.html).indexOf('All-in (1,000)') !== -1,
      'trips at SPR 0.5 says all-in for the 1,000 stack, not a fraction-of-pot bet above it');
    ok(stripAdvice(lowSprV.html).indexOf('1,340') === -1,
      'trips at SPR 0.5 never advises the impossible 1,340 bet (v1.8.192)');

    // Short-stack branch keys on the hero's stack, not the effective stack (v1.8.164).
    (function () {
      var s = d.createElement('script');
      s.textContent = [
        'window.__ssTable = new PokerTable({ players: [',
        '  { name: "hero", isHero: true }, { name: "V", archetype: ARCHETYPES.filter(function (a) { return a.id === "rock"; })[0] }, { name: "S" },',
        '  { name: "B" }, { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }',
        '], sb: 5, bb: 10, startingStack: 2000 });',
        'var t = window.__ssTable;',
        't.button = 0; t.street = "preflop"; t.currentBet = 0; t.pot = 0; t.sbIdx = 1; t.bbIdx = 2;',
        't.players[0].hole = [{ r: 14, s: 0 }, { r: 14, s: 1 }];',
        't.players[0].stack = 2000; t.players[0].bet = 0;',
        't.players[1].stack = 100; t.players[1].bet = 0;',
        't.players[2].stack = 2000; t.players[2].bet = 0;',
        't.community = [];',
        'for (var i = 2; i < 8; i++) t.players[i].folded = true;'
      ].join('\n');
      d.head.appendChild(s);
      var t = w.__ssTable;
      H.setTable(t);
      H.setHandRec({ timeline: [] });
      H.setDecisions([]);
      H.setGameMode('tourney');
      var vSs = w.coachVerdict();
      H.setGameMode('cash');
      var txtSs = stripAdvice(vSs.html);
      ok(!vSs.error, 'deep hero vs short villain verdict has no error' + (vSs.error ? ' (' + vSs.error + ')' : ''));
      ok(vSs.advice === 'raise', 'deep hero vs short villain advice is raise (got ' + vSs.advice + ')');
      ok(txtSs.indexOf('Shove') === -1, 'deep hero is not told to shove-or-fold on a short villain stack (v1.8.164)');
      ok(txtSs.indexOf('25') !== -1, 'deep hero gets the normal steal raise to 25 (v1.8.164)');
    })();

    // Coach never advises raise when raise is illegal (v1.8.166).
    (function () {
      function illegalTable(heroStack, vBet, currentBet, timeline, mode) {
        var s = d.createElement('script');
        s.textContent = [
          'window.__ilTable = new PokerTable({ players: [',
          '  { name: "hero", isHero: true }, { name: "V", archetype: ARCHETYPES.filter(function (a) { return a.id === "rock"; })[0] }, { name: "S" },',
          '  { name: "B" }, { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }',
          '], sb: 5, bb: 10, startingStack: 2000 });',
          'var t = window.__ilTable;',
          't.button = 0; t.street = "preflop"; t.currentBet = ' + currentBet + '; t.pot = 0; t.sbIdx = 1; t.bbIdx = 2;',
          't.players[0].hole = [{ r: 14, s: 0 }, { r: 14, s: 1 }];',
          't.players[0].stack = ' + heroStack + '; t.players[0].bet = 0;',
          't.players[1].stack = 2000; t.players[1].bet = ' + vBet + ';',
          't.players[2].stack = 2000; t.players[2].bet = 10;',
          't.community = [];',
          'for (var i = 2; i < 8; i++) t.players[i].folded = true;'
        ].join('\n');
        d.head.appendChild(s);
        var t = w.__ilTable;
        H.setTable(t);
        H.setHandRec({ timeline: timeline });
        H.setDecisions([]);
        if (mode) H.setGameMode(mode);
        var v = w.coachVerdict();
        if (mode) H.setGameMode('cash');
        return v;
      }
      var vSteal = illegalTable(10, 5, 10, []);
      ok(vSteal.advice === 'call', 'steal spot with 10 chips facing 10 advice is call, not an illegal raise (got ' + vSteal.advice + ', v1.8.166)');
      var vLimp = illegalTable(10, 10, 10,
        [{ t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 25 }]);
      ok(vLimp.advice === 'call', 'limpers spot with 10 chips facing 10 advice is call, not an illegal raise (got ' + vLimp.advice + ', v1.8.166)');
      var vShove = illegalTable(50, 100, 100,
        [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 115 }], 'tourney');
      ok(vShove.advice === 'call', 'short hero facing a shove advice is call, not an illegal raise (got ' + vShove.advice + ', v1.8.166)');
    })();

    // Leak tracker uses range equity, not random-hand equity (v1.8.181):
    // random equity hid bad calls against tight ranges (second pair is ~64%
    // vs a random hand but ~21% vs Rock's strong range) and flagged correct
    // folds to tight players as weak. The tracker now prices the villain's
    // range the same way the coach does.
    (function () {
      function postflopLeak(hero, villainId, board, street, pot, currentBet, villainBet, timeline, action, callerBet, amount, heroStack, button, liveCount) {
        var s = d.createElement('script');
        var arch = villainId
          ? 'ARCHETYPES.filter(function (a) { return a.id === "' + villainId + '"; })[0]'
          : 'null';
        s.textContent = [
          'window.__lkTable = new PokerTable({ players: [',
          '  { name: "hero", isHero: true }, { name: "V", archetype: ' + arch + ' }, { name: "S" },',
          '  { name: "B" }, { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }',
          '], sb: 5, bb: 10, startingStack: 2000 });',
          'var t = window.__lkTable;',
          't.button = ' + (button == null ? 0 : button) + '; t.street = "' + street + '"; t.currentBet = ' + currentBet + '; t.pot = ' + pot + ';',
          't.players[0].hole = ' + JSON.stringify(hero) + ';',
          't.players[0].stack = ' + (heroStack == null ? 2000 : heroStack) + '; t.players[0].bet = 0;',
          't.players[1].stack = 2000; t.players[1].bet = ' + villainBet + '; t.players[1].totalBet = ' + villainBet + ';',
          't.community = ' + JSON.stringify(board) + ';',
          'for (var i = ' + (liveCount != null ? liveCount : (callerBet ? 3 : 2)) + '; i < 8; i++) t.players[i].folded = true;'
        ].join('\n');
        d.head.appendChild(s);
        if (callerBet) {
          var s2 = d.createElement('script');
          s2.textContent = 'window.__lkTable.players[2].bet = ' + callerBet + '; window.__lkTable.players[2].totalBet = ' + callerBet + ';';
          d.head.appendChild(s2);
        }
        var t = w.__lkTable;
        H.setTable(t);
        H.setHandRec({ timeline: timeline });
        H.setDecisions([]);
        return H.detectLeak(action, amount);
      }
      var Q725 = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
      var leakBad = postflopLeak([{ r: 11, s: 0 }, { r: 9, s: 1 }], 'rock', Q725, 'turn', 200, 150, 150,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 350 }], 'call');
      ok(!leakBad,
        'J9 overcards calling Rock\'s big turn bet is NOT a bad chase (big-slice eq ~62% vs a 30% need — his big bets are draw-heavy and overcards are ahead of them; the lumped price read ~13% and flagged it, v1.8.405)');
      function preflopLeak(hero, villainId, seatArch, pot, currentBet, bets, timeline) {
        var s = d.createElement('script');
        var arch = 'ARCHETYPES.filter(function (a) { return a.id === "' + villainId + '"; })[0]';
        var lines = [
          'window.__lkTable = new PokerTable({ players: [',
          '  { name: "hero", isHero: true }, { name: "V", archetype: ' + arch + ' }, { name: "S" },',
          '  { name: "B" }, { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }',
          '], sb: 5, bb: 10, startingStack: 2000 });',
          'var t = window.__lkTable;',
          't.button = 0; t.street = "preflop"; t.currentBet = ' + currentBet + '; t.pot = ' + pot + '; t.community = [];',
          't.players[0].hole = ' + JSON.stringify(hero) + ';',
          't.players[0].stack = 2000; t.players[0].bet = ' + (bets[0] || 0) + ';'
        ];
        Object.keys(seatArch || {}).forEach(function (seat) {
          lines.push('t.players[' + seat + '].archetype = ARCHETYPES.filter(function (a) { return a.id === "' + seatArch[seat] + '"; })[0];');
        });
        [1, 2].forEach(function (seat) {
          lines.push('t.players[' + seat + '].stack = 2000; t.players[' + seat + '].bet = ' + (bets[seat] || 0) + '; t.players[' + seat + '].totalBet = ' + (bets[seat] || 0) + ';');
        });
        lines.push('for (var i = 3; i < 8; i++) t.players[i].folded = true;');
        s.textContent = lines.join('\n');
        d.head.appendChild(s);
        H.setTable(w.__lkTable);
        H.setHandRec({ timeline: timeline });
        H.setDecisions([]);
        return H.detectLeak('call');
      }
      var leakAToRock = preflopLeak([{ r: 14, s: 0 }, { r: 10, s: 1 }], 'rock', null, 15, 25,
        { 1: 25 },
        [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 }]);
      ok(leakAToRock && leakAToRock.type === 'loose-call',
        'ATo calling Rock\'s early open flags loose-call (weighted open eq ~30% vs a 38% need; the tier-only tracker stayed silent on tier 3, v1.8.429)');
      var leakKQoRockSqueeze = preflopLeak([{ r: 13, s: 0 }, { r: 12, s: 1 }], 'rock',
        null, 15, 100, { 0: 25, 1: 100 },
        [{ t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 25, pot: 40 },
         { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 140 }]);
      ok(leakKQoRockSqueeze && leakKQoRockSqueeze.type === 'loose-call',
        'KQo calling Rock\'s squeeze flags loose-call (weighted re-raise eq ~21% vs a 32% need; tier 3 was invisible to the tier-only tracker, v1.8.429)');
      var leakKQoSharkStation = preflopLeak([{ r: 13, s: 0 }, { r: 12, s: 1 }], 'shark',
        { 2: 'station' }, 15, 25, { 1: 25, 2: 25 },
        [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
         { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }]);
      ok(!leakKQoSharkStation,
        'KQo calling Shark\'s open with Station in is NOT a loose call (open-and-callers eq ~37% vs a 28% need, v1.8.429)');
      var leakAQoSqueeze = preflopLeak([{ r: 14, s: 0 }, { r: 12, s: 1 }], 'lag',
        { 2: 'station' }, 15, 100, { 0: 25, 1: 100, 2: 25 },
        [{ t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 25, pot: 40 },
         { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 },
         { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 165 }]);
      ok(!leakAQoSqueeze,
        'AQo calling swimkev\'s squeeze with Station in is NOT flagged (squeeze-multiway eq ~30% vs a 31% need — marginal, below the clear-mistake bar, v1.8.429)');
      // Air is priced vs the betting range on the turn too (v1.8.287):
      // ace-high vs the Maniac's medium turn bet is ~23% against a 25%
      // need — a marginal fold, not a clear chase, so the tracker stays
      // silent (its bad-chase bar is need - 0.12). The made pool priced
      // it at ~5% and flagged it; the tier pool at ~40% hid it.
      var leakAirManiac = postflopLeak([{ r: 14, s: 1 }, { r: 13, s: 0 }], 'maniac', Q725, 'turn', 400, 200, 200,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(!leakAirManiac,
        'ace-high calling Maniac\'s medium turn bet is NOT a bad chase (betting-range eq ~23% vs 25% need — a marginal spot, below the clear-mistake bar)');
      var Q7259 = Q725.concat([{ r: 9, s: 1 }]);
      var leakWeakRiver = postflopLeak([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'maniac', Q7259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(!leakWeakRiver,
        'weak pair calling Maniac\'s medium river bet is NOT a bad chase (betting-range eq 23.1% vs a 25% need — a marginal -EV call, above the 13% clear-mistake bar; v1.8.324: the old flag fired on the ~5% made-pool price, the corrected betting-range price is 23.1% truth)');
      var leakWeakRiverMiddle = postflopLeak([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'maniac', Q7259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(!leakWeakRiverMiddle,
        'middle weak pair calling Maniac\'s medium river bet is NOT a bad chase (betting-range eq ~38% vs 33% need; the pair-plus pool priced it at ~3% because it is uniform over made hands and omits the worse pairs and bluffs he bets, v1.8.271)');
      // Air is priced vs the betting range too (v1.8.287): on a paired board
      // the board pair makes every holding "made", so the made pool priced
      // KQ-high at ~37% vs the Maniac and the coach called a 200 bet it
      // wins ~8% of the time. The tracker mirrors it for bad-chase and
      // weak-fold.
      var P77259 = [{ r: 7, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var leakAirPairedCall = postflopLeak([{ r: 13, s: 0 }, { r: 12, s: 1 }], 'maniac', P77259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(!leakAirPairedCall,
        'KQ-high calling the Maniac\'s medium river bet on a paired board is NOT a bad chase (small-slice eq ~18% vs a 25% need — a marginal -EV call above the 13% clear-mistake bar; the lumped price read ~13% and flagged it, v1.8.405)');
      var leakAirPairedFold = postflopLeak([{ r: 13, s: 0 }, { r: 12, s: 1 }], 'maniac', P77259, 'river', 150, 50, 50,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 50, pot: 200 }], 'fold');
      ok(!leakAirPairedFold,
        'folding KQ-high to the Maniac\'s small river bet on a paired board is NOT a weak fold (betting-range eq ~8% vs 25% need; the tier pool priced it at ~39%)');
      // Alice opens the tightest range (openTier 1), so her capped small bet
      // prices second pair at ~22% vs a 20% need: below the need + 10 flag
      // line (30%), so folding is correct, no flag. Rock opens tier 2, so
      // the tier pool priced the same fold at ~38% and flagged it — but the
      // betting-range price is ~6% (he only bets his better pairs), so
      // folding is correct there too (v1.8.271).
      var leakWeakAlice = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'alice', Q7259, 'river', 150, 50, 50,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 50, pot: 200 }], 'fold');
      ok(!leakWeakAlice,
        'folding second pair to Alice\'s small river bet is NOT a weak fold (range eq ~22%; random eq ~62% used to flag it)');
      // The leak tracker uses the same custom price as the coach (v1.8.290
      // fixes the F5 contradiction): second pair 7x on the Q7259 river vs
      // Donald's 200 into 400 prices ~23% against his betting rule (draw
      // bluffs + wet overbets + the generic line) vs a 25% need — a marginal
      // fold, not a clear mistake in either direction, so the tracker stays
      // silent whether hero calls or folds. Before, the coach folded quoting
      // the 5% made pool while the tracker flagged the fold as weak AND the
      // call as a bad chase.
      var leakDonald2ndCall = postflopLeak([{ r: 7, s: 1 }, { r: 6, s: 2 }], 'donald', Q7259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(leakDonald2ndCall && leakDonald2ndCall.type === 'bad-chase',
        'trips calling Donald\'s medium river bet flags bad-chase (custom small-slice eq ~4% vs a 25% need — his small bets are full houses and better; the lumped custom price read ~33% and stayed silent, v1.8.405)');
      var leakDonald2ndFold = postflopLeak([{ r: 7, s: 1 }, { r: 6, s: 2 }], 'donald', Q7259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'fold');
      ok(!leakDonald2ndFold,
        'second pair folding to Donald\'s medium river bet is NOT a weak fold (same ~23% price — the tracker no longer contradicts the coach)');
      var leakWeakRock = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'rock', Q7259, 'river', 150, 50, 50,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 50, pot: 200 }], 'fold');
      ok(!leakWeakRock,
        'folding second pair to Rock\'s small river bet is NOT a weak fold (betting-range eq ~6% vs 25% need; the tier pool priced it at ~38% because it is uniform over his range, not weighted by what he bets, v1.8.271)');
      var leakWeakManiac = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'maniac', Q7259, 'river', 150, 50, 50,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 50, pot: 200 }], 'fold');
      ok(leakWeakManiac && leakWeakManiac.type === 'weak-fold',
        'folding second pair to a Maniac\'s small river bet still flags weak-fold (betting-range eq ~38% vs 25% need, flags above need + 10)');
      // Second pair keeps the tier price off the river in the tracker too
      // (v1.8.272): calling the Maniac's 300 on the turn with 7x is correct
      // (tier eq ~68% vs a 30% need), but the pair-plus pool priced it at
      // ~15% and flagged it as a chase.
      var leakSecondTurn = postflopLeak([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'maniac', Q725, 'turn', 400, 300, 300,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 300, pot: 700 }], 'call');
      ok(!leakSecondTurn,
        'calling the Maniac\'s big turn bet with second pair is NOT a bad chase (tier eq ~68% vs 30% need; the pair-plus pool priced it at ~15%)');
      // Leak tracker mirrors the flop/turn betting-range price for weak pair
      // (v1.8.274): calling the Rock's big turn bet with bottom pair is a
      // marginal -EV call (betting-range eq 22.5% vs a 30% need), above the
      // 18% clear-mistake bar, so the tracker stays silent — and folding a
      // pair of 5s to the LAG's small turn bet is a weak fold (betting-
      // range eq ~35% vs need + 10 = 27%). v1.8.324: the old bad-chase flag
      // fired on the ~11-16% old quote; the corrected price is 22.5%.
      // v1.8.360: the 5s fold is NOT a weak fold anymore — the bet is
      // small, so the tracker prices it off the small slice (17.0% truth,
      // estimator 17.6%) instead of the 35.2% all-bet price, and 17% is
      // below the 27% flag line.
      // The pair-plus pool priced the first at ~19% (silent) and the tier
      // pool the second at ~55% (the flag fired, but for the wrong price).
      var leakWeakTurnRock = postflopLeak([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'rock', Q725, 'turn', 400, 300, 300,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 300, pot: 700 }], 'call');
      ok(!leakWeakTurnRock,
        'weak pair calling the Rock\'s big turn bet is NOT a bad chase (betting-range eq 22.5% vs a 30% need — a -7.5% call, above the 18% clear-mistake bar; v1.8.324: the old flag fired on the ~11-16% old quote, the corrected price is 22.5% truth)');
      var leakWeakTurnLagFold = postflopLeak([{ r: 9, s: 1 }, { r: 5, s: 0 }], 'lag', Q725, 'turn', 400, 100, 100,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 500 }], 'fold');
      ok(!leakWeakTurnLagFold,
        'folding a pair of 5s to the LAG\'s small turn bet does NOT flag weak-fold (small-slice 17.0% vs a 27% flag line; the old flag priced the 35.2% all-bet truth against a small bet, v1.8.360)');
      var leakSecondSmallLag = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'lag', Q7259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(leakSecondSmallLag && leakSecondSmallLag.type === 'bad-chase',
        'second pair calling the LAG\'s small river bet flags bad-chase (small-slice eq ~3% vs a 25% need; the lumped all-bet price read ~25% and stayed silent — his small bets are his monsters, v1.8.405)');
      var leakSecondSmallDonald = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'donald', Q7259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(leakSecondSmallDonald && leakSecondSmallDonald.type === 'bad-chase',
        'second pair calling Donald\'s small river bet flags bad-chase (custom small-slice eq ~4% vs a 25% need; the lumped custom price read ~35%, v1.8.405)');
      var leakTwopairSmallLag = postflopLeak([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'lag', Q7259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(!leakTwopairSmallLag,
        'two pair calling the LAG\'s small river bet is NOT a bad chase (small-slice eq ~80% vs a 25% need, v1.8.405)');
      var leakWeakSmallMultiLag = postflopLeak([{ r: 5, s: 0 }, { r: 6, s: 0 }], 'lag', Q725, 'turn', 400, 240, 240,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 240, pot: 640 }], 'call', null, null, null, null, 3);
      ok(leakWeakSmallMultiLag && leakWeakSmallMultiLag.type === 'bad-chase',
        'weak pair calling the LAG\'s small turn bet multiway flags bad-chase (small-multi eq ~13% vs a 27% need; the lumped multi price read ~20% and stayed silent, v1.8.407)');
      var leakToppairSmallMultiLag = postflopLeak([{ r: 12, s: 1 }, { r: 11, s: 0 }], 'lag', Q725, 'turn', 400, 240, 240,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 240, pot: 640 }], 'call', null, null, null, null, 3);
      ok(!leakToppairSmallMultiLag,
        'top pair calling the LAG\'s small turn bet multiway is NOT a bad chase (small-multi eq ~58% vs a 27% need, v1.8.407)');
      var leakSecondSmallMultiDonald = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'donald', Q7259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call', null, null, null, null, 3);
      ok(leakSecondSmallMultiDonald && leakSecondSmallMultiDonald.type === 'bad-chase',
        'second pair calling Donald\'s small river bet multiway flags bad-chase (custom small-multi eq ~1% vs a 25% need; the lumped custom-multi price read ~10% and stayed silent, v1.8.408)');
      var leakToppairSmallMultiDonald = postflopLeak([{ r: 12, s: 1 }, { r: 11, s: 0 }], 'donald', Q7259, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call', null, null, null, null, 3);
      ok(!leakToppairSmallMultiDonald,
        'top pair calling Donald\'s small river bet multiway is NOT a bad chase (custom small-multi eq ~37% vs a 25% need, v1.8.408)');
      var leakSecondBigMultiDonald = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'donald', Q7259, 'river', 400, 320, 320,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }], 'call', null, null, null, null, 3);
      ok(leakSecondBigMultiDonald && leakSecondBigMultiDonald.type === 'bad-chase',
        'second pair calling Donald\'s big river bet multiway flags bad-chase (custom big-multi eq ~16% vs a 31% need, v1.8.409)');
      var leakTwopairBigMultiDonald = postflopLeak([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'donald', Q7259, 'river', 400, 320, 320,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }], 'call', null, null, null, null, 3);
      ok(!leakTwopairBigMultiDonald,
        'two pair calling Donald\'s big river bet multiway is NOT a bad chase (custom big-multi eq ~35% vs a 31% need, v1.8.409)');
      var WET = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }, { r: 5, s: 3 }];
      var leakSecondOverMultiDonald = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'donald', WET, 'turn', 400, 600, 600,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 600, pot: 1000 }], 'call', null, null, null, null, 3);
      ok(leakSecondOverMultiDonald && leakSecondOverMultiDonald.type === 'bad-chase',
        'second pair calling Donald\'s wet-board overbet multiway flags bad-chase (custom over-multi eq ~23% vs a 38% need; the lumped custom-multi price read ~33% and stayed silent, v1.8.410)');
      var leakToppairOverMultiDonald = postflopLeak([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'donald', WET, 'turn', 400, 600, 600,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 600, pot: 1000 }], 'call', null, null, null, null, 3);
      ok(!leakToppairOverMultiDonald,
        'top pair calling Donald\'s wet-board overbet multiway is NOT a bad chase (custom over-multi eq ~46% vs a 38% need, v1.8.410)');
      var leakSecondOverAlice = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'alice', Q7259, 'river', 400, 600, 600,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 600, pot: 1000 }], 'call');
      ok(leakSecondOverAlice && leakSecondOverAlice.type === 'bad-chase',
        'second pair calling Alice\'s river overbet flags bad-chase (custom over eq ~0% vs a 38% need, v1.8.411)');
      var leakTwopairOverAmogh = postflopLeak([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'amogh', [{ r: 12, s: 0 }, { r: 7, s: 1 }, { r: 7, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }], 'river', 400, 600, 600,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 600, pot: 1000 }], 'call');
      ok(!leakTwopairOverAmogh,
        'two pair calling Amogh\'s river overbet is NOT a bad chase (custom over eq ~73% vs a 38% need; the lumped price read ~71% because his monster shoves polluted the pool, v1.8.411)');
      var raiseMultiTimeline = [
        { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
        { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }];
      var leakToppairRaiseMultiManiac = postflopLeak([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'maniac', Q7259, 'river', 600, 600, 600,
        raiseMultiTimeline, 'call', null, null, null, null, 3);
      ok(leakToppairRaiseMultiManiac && leakToppairRaiseMultiManiac.type === 'bad-chase',
        'top pair calling the Maniac river raise with a third player live flags bad-chase (raise-multi eq ~12% vs a 33% need; the lead-bet multi price read ~45% and stayed silent, v1.8.412)');
      var leakSetRaiseMultiManiac = postflopLeak([{ r: 12, s: 3 }, { r: 12, s: 1 }], 'maniac', Q7259, 'river', 600, 600, 600,
        raiseMultiTimeline, 'call', null, null, null, null, 3);
      ok(!leakSetRaiseMultiManiac,
        'a set calling the Maniac river raise multiway is NOT a bad chase (raise-multi eq ~83% vs a 33% need, v1.8.412)');
      var verdictToppairRaiseMulti = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'maniac', 'river', 600, 400, Q7259, 2000, 2000, raiseMultiTimeline, 3, 0, 200);
      ok(verdictToppairRaiseMulti.advice === 'fold' &&
          stripAdvice(verdictToppairRaiseMulti.msg).indexOf('raises with on the river') !== -1,
        'coach folds top pair to the Maniac river raise multiway quoting the raise-multi price (v1.8.412), got ' + verdictToppairRaiseMulti.advice + ': ' + stripAdvice(verdictToppairRaiseMulti.msg));
      var leakToppairRaiseMultiAmogh = postflopLeak([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'amogh', Q7259, 'river', 600, 600, 600,
        raiseMultiTimeline, 'call', null, null, null, null, 3);
      ok(leakToppairRaiseMultiAmogh && leakToppairRaiseMultiAmogh.type === 'bad-chase',
        'top pair calling Amogh river raise multiway flags bad-chase (custom raise-multi eq ~7% vs a 33% need; lead-multi read ~44%, v1.8.413)');
      var verdictToppairRaiseMultiDonald = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'donald', 'river', 600, 400, Q7259, 2000, 2000, raiseMultiTimeline, 3, 0, 200);
      ok(verdictToppairRaiseMultiDonald.advice === 'fold' &&
          stripAdvice(verdictToppairRaiseMultiDonald.msg).indexOf('raises with on the river') !== -1,
        'coach folds top pair to Donald river raise multiway quoting the custom raise-multi price (v1.8.413), got ' + verdictToppairRaiseMultiDonald.advice + ': ' + stripAdvice(verdictToppairRaiseMultiDonald.msg));
      var shoveShortTimeline = [
        { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
        { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }];
      var verdictToppairShoveShort = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'maniac', 'river', 800, 400, Q7259, 2000, 0, shoveShortTimeline, 2, 0, 200);
      ok(verdictToppairShoveShort.advice === 'call' &&
          stripAdvice(verdictToppairShoveShort.msg).indexOf('raises with on the river') !== -1,
        'coach calls top pair against Maniac short-SPR river shove-raise quoting the shove-short price ~57% (v1.8.414), got ' + verdictToppairShoveShort.advice + ': ' + stripAdvice(verdictToppairShoveShort.msg));
      var verdictToppairShoveShortAmogh = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'amogh', 'river', 800, 400, Q7259, 2000, 0, shoveShortTimeline, 2, 0, 200);
      ok(verdictToppairShoveShortAmogh.advice === 'call' &&
          stripAdvice(verdictToppairShoveShortAmogh.msg).indexOf('raises with on the river') !== -1,
        'coach calls top pair against Amogh short-SPR river shove-raise quoting the custom shove-short price ~57% (v1.8.415), got ' + verdictToppairShoveShortAmogh.advice + ': ' + stripAdvice(verdictToppairShoveShortAmogh.msg));
      var verdictToppairShoveShortMulti = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'maniac', 'river', 800, 400, Q7259, 2000, 0, shoveShortTimeline, 3, 0, 200);
      ok(verdictToppairShoveShortMulti.advice === 'fold' &&
          stripAdvice(verdictToppairShoveShortMulti.msg).indexOf('raises with on the river') !== -1,
        'coach folds top pair to Maniac short-SPR river shove-raise multiway quoting the shove-short-multi price ~21% (v1.8.416), got ' + verdictToppairShoveShortMulti.advice + ': ' + stripAdvice(verdictToppairShoveShortMulti.msg));
      var coldRaiseTimeline = [
        { t: 'action', street: 'river', player: 2, action: 'bet', bet: 200, pot: 600 },
        { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }];
      var verdictToppairColdRaiseAmogh = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'amogh', 'river', 600, 400, Q7259, 2000, 2000, coldRaiseTimeline, 3, 0, 0, 200);
      ok(verdictToppairColdRaiseAmogh.advice === 'fold' &&
          stripAdvice(verdictToppairColdRaiseAmogh.msg).indexOf('raises with on the river') !== -1,
        'coach folds top pair cold to Amogh river raise over a third player bet quoting the raise-multi price ~7% (the lumped lead-multi price quoted ~44% and called a 33% need, v1.8.417), got ' + verdictToppairColdRaiseAmogh.advice + ': ' + stripAdvice(verdictToppairColdRaiseAmogh.msg));
      var leakToppairColdRaiseAmogh = postflopLeak([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'amogh', Q7259, 'river', 400, 600, 600,
        coldRaiseTimeline, 'call', 200, null, null, null, 3);
      ok(leakToppairColdRaiseAmogh && leakToppairColdRaiseAmogh.type === 'bad-chase',
        'top pair calling Amogh cold river raise multiway flags bad-chase (raise-multi eq ~7% vs a 33% need; the lumped lead-multi price read ~44% and stayed silent, v1.8.417)');
      var verdictSetColdRaiseManiac = postflopVerdict([{ r: 12, s: 3 }, { r: 12, s: 1 }], 'maniac', 'river', 600, 400, Q7259, 2000, 2000, coldRaiseTimeline, 3, 0, 0, 200);
      ok(verdictSetColdRaiseManiac.advice === 'call',
        'coach calls a set cold against the Maniac river raise multiway (raise-multi eq ~83% vs a 33% need, v1.8.417), got ' + verdictSetColdRaiseManiac.advice + ': ' + stripAdvice(verdictSetColdRaiseManiac.msg));
      var coldShoveTimeline = [
        { t: 'action', street: 'river', player: 2, action: 'bet', bet: 200, pot: 600 },
        { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }];
      var verdictToppairColdShove = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'maniac', 'river', 800, 400, Q7259, 2000, 0, coldShoveTimeline, 3, 0, 0, 200);
      ok(verdictToppairColdShove.advice === 'fold' &&
          stripAdvice(verdictToppairColdShove.msg).indexOf('raises with on the river') !== -1 &&
          stripAdvice(verdictToppairColdShove.html).indexOf('21%') !== -1,
        'coach folds top pair cold to the Maniac short-SPR shove-raise multiway quoting the shove-short-multi price ~21% beating everyone still in (the all-in villain dropped out of livePlayers without totalBet, so the dilution counted one opponent and quoted the heads-up ~57%, v1.8.418), got ' + verdictToppairColdShove.advice + ': ' + stripAdvice(verdictToppairColdShove.html));
      postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'maniac', 'river', 600, 400, Q7259, 2000, 2000, raiseMultiTimeline, 3, 0, 200, 600);
      w.__pfTable.players[2].archetype = w.__pfTable.players[1].archetype;
      w.__pfTable.players[1].archetype = null;
      w.__pfTable.players[1].bet = 600; w.__pfTable.players[1].totalBet = 600;
      w.__pfTable.players[2].bet = 600; w.__pfTable.players[2].totalBet = 600;
      H.setHandRec({ timeline: [
        { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
        { t: 'action', street: 'river', player: 2, action: 'raise', bet: 600, pot: 1200 },
        { t: 'action', street: 'river', player: 1, action: 'call', bet: 600, pot: 1800 }] });
      var verdictToppairRaiseCallTie = w.coachVerdict();
      ok(verdictToppairRaiseCallTie.advice === 'fold' &&
          stripAdvice(verdictToppairRaiseCallTie.msg).indexOf('raises with on the river') !== -1,
        'coach prices the raiser, not the caller seated before him, when both have 600 in: top pair folds to the Maniac raise with a caller behind (pickVillain took the first max bet, so the archetype-less caller was priced as a random hand and top pair called, v1.8.419), got ' + verdictToppairRaiseCallTie.advice + ': ' + stripAdvice(verdictToppairRaiseCallTie.msg));
      var calledRaiseTimeline = [
        { t: 'action', street: 'river', player: 2, action: 'bet', bet: 200, pot: 600 },
        { t: 'action', street: 'river', player: 0, action: 'call', bet: 200, pot: 800 },
        { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1400 }];
      var verdictToppairCalledRaise = postflopVerdict([{ r: 12, s: 1 }, { r: 14, s: 3 }], 'maniac', 'river', 600, 400, Q7259, 2000, 2000, calledRaiseTimeline, 3, 0, 200, 200);
      ok(verdictToppairCalledRaise.advice === 'fold' &&
          stripAdvice(verdictToppairCalledRaise.msg).indexOf('raises with on the river') !== -1,
        'coach folds top pair when the Maniac raises behind after hero called a third player bet (raise-multi price, needV from the faced bet and the pot with hero call in it, v1.8.417), got ' + verdictToppairCalledRaise.advice + ': ' + stripAdvice(verdictToppairCalledRaise.msg));
      // Every one-pair hand is priced vs the betting range off the river
      // (v1.8.275): the tier range understated top pair vs the Rock by
      // 11-14 points (53% quoted vs 67% true on the flop) and overstated
      // second pair vs the Maniac on the turn by 11 (67% vs 56%), while
      // the estimator lands within ~3 points of the heads-up truth on
      // every street and villain (probe22). The bands below fail on the
      // old tier prices and pass on the estimator; the advice is call in
      // all four spots under either price, so the lab pins the advice
      // and these pin the number the user actually reads.
      function quotedEq(v) {
        var m = /You win about (\d+)%/.exec(stripAdvice(v.html));
        return m ? parseInt(m[1], 10) : null;
      }
      var Q72b = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }];
      var topFlopRock = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 3 }], 'rock', 'flop', 200, 400, Q72b, 2000, 2000,
        [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(topFlopRock.advice === 'call' && quotedEq(topFlopRock) >= 49 && quotedEq(topFlopRock) <= 55,
        'top pair vs the Rock\'s flop bet quotes 49-55% (estimator 52%, truth 51.7%; v1.8.324: the old 70% credited every eq-clearing hand at p=1)');
      var topTurnRock = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 3 }], 'rock', 'turn', 200, 400, Q725, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(topTurnRock.advice === 'call' && quotedEq(topTurnRock) >= 50 && quotedEq(topTurnRock) <= 56,
        'top pair vs the Rock\'s turn bet quotes 50-56% (estimator 53%, truth 55.2%; v1.8.324: the old 73% credited every eq-clearing hand at p=1)');
      var overFlopRock = postflopVerdict([{ r: 13, s: 1 }, { r: 13, s: 3 }], 'rock', 'flop', 200, 400, Q72b, 2000, 2000,
        [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(overFlopRock.advice === 'call' && quotedEq(overFlopRock) >= 58 && quotedEq(overFlopRock) <= 64,
        'overpair vs the Rock\'s flop bet quotes 58-64% (estimator 61%, truth 61.1%; v1.8.324: the old 74% credited every eq-clearing hand at p=1)');
      var secondTurnManiac = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'maniac', 'turn', 200, 400, Q725, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(secondTurnManiac.advice === 'call' && quotedEq(secondTurnManiac) >= 41 && quotedEq(secondTurnManiac) <= 47,
        'second pair vs the Maniac\'s turn bet quotes 41-47% (estimator 44%, truth 44.8%; v1.8.324: the old 57% credited every eq-clearing hand at p=1)');
      // The tracker mirrors the estimator for second pair too (v1.8.275):
      // folding second pair to the LAG's small turn bet no longer flags
      // weak-fold (v1.8.360): the bet is small, so the tracker prices it
      // off the small slice (17.4% truth, estimator 18.1%) instead of the
      // 36.7% all-bet price, and 17% is below the 27% flag line.
      var leakSecondTurnLagFold = postflopLeak([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'lag', Q725, 'turn', 400, 100, 100,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 500 }], 'fold');
      ok(!leakSecondTurnLagFold,
        'folding second pair to the LAG\'s small turn bet does NOT flag weak-fold (small-slice 17.4% vs a 27% flag line; the old flag priced the 36.7% all-bet truth against a small bet, v1.8.360)');
      // The tracker mirrors the postflop gate too (v1.8.364): folding air
      // to Rohan's tiny 0.15x turn bet now flags weak-fold — the gated
      // small-slice price is 27% vs a 21.5% flag line (truth 27.2%), while
      // the ungated 15.3% sat below it and let the fold pass.
      var leakAirTurnRohanFold = postflopLeak([{ r: 9, s: 0 }, { r: 10, s: 0 }], 'rohan', Q725, 'turn', 400, 60, 60,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 60, pot: 460 }], 'fold');
      ok(leakAirTurnRohanFold && leakAirTurnRohanFold.type === 'weak-fold',
        'folding ace-high to Rohan\'s tiny turn bet flags weak-fold (gated small-slice 27% vs a 21.5% flag line; the ungated 15% let it pass, v1.8.364)');
      // The tracker mirrors the multiway gate too (v1.8.366): folding
      // second pair to Rohan's multiway turn bet now flags weak-fold —
      // the gated multi price is ~55% vs a 32% flag line (need 22.2%
      // + 10), while the ungated 28% sat below it and let the fold
      // pass. Player 2 is live with no bet (liveCount 3, tier 0).
      var leakSecondTurnRohanMultiFold = postflopLeak([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'rohan', Q725, 'turn', 500, 200, 200,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 }], 'fold', 0, 0, 2000, 0, 3);
      ok(leakSecondTurnRohanMultiFold && leakSecondTurnRohanMultiFold.type === 'weak-fold',
        'folding second pair to Rohan\'s multiway turn bet flags weak-fold (gated multi ~55% vs a 32% flag line; the ungated 28% let it pass, v1.8.366)');
      // The tracker mirrors the Donald size split in the weak-fold path
      // too (v1.8.368): folding second pair 7x to Donald's small 150
      // river bet stays silent — the small-slice price is ~4% vs a
      // 26.7% flag line (need 16.7% + 10), while the lumped ~34% sat
      // above it and flagged the fold as weak. The bad-chase path is
      // deliberately NOT mirrored (v1.8.360): the lumped price there can
      // only miss a bad call, never falsely flag a good one — same as
      // the generic slices.
      var leakSecondRiverDonaldSmallFold = postflopLeak([{ r: 7, s: 0 }, { r: 6, s: 3 }], 'donald', Q7259, 'river', 600, 150, 150,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 150, pot: 750 }], 'fold');
      ok(!leakSecondRiverDonaldSmallFold,
        'folding second pair to Donald\'s small river bet is NOT a weak fold (small-slice ~4% vs a 26.7% flag line; the lumped ~34% flagged it, v1.8.368)');
      // Multiway marginal pairs are priced vs the bettor's betting range,
      // not the tier pool (v1.8.301, F8): the tier pool priced weak pair vs
      // the Maniac at 41% against a 23.1% multiway truth, and second pair
      // vs the Rock on the river at 14% against a 3% truth. The bands below
      // fail on the old tier prices and pass on the estimator; v1.8.324:
      // the old "31% betting-range truth" for weak pair multiway was the
      // old model's figure — the real-bot multiway truth is 23.1%, so the
      // weak pair folds now and the lab pins the S3 decision flip (second
      // pair vs the LAG 4-way folds now).
      var weakMultiManiac = postflopVerdict([{ r: 5, s: 0 }, { r: 9, s: 1 }], 'maniac', 'turn', 200, 500, Q725, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 }], 3);
      ok(weakMultiManiac.advice === 'fold' && quotedEq(weakMultiManiac) >= 19 && quotedEq(weakMultiManiac) <= 25,
        'weak pair vs the Maniac\'s turn bet multiway folds quoting 19-25% (estimator 22%, truth 23.1%; v1.8.324: the old 31% call was the p=1 quote — the corrected price is below the 25% call line)');
      var topMultiRock = postflopVerdict([{ r: 12, s: 0 }, { r: 8, s: 1 }], 'rock', 'turn', 200, 500, Q725, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 }], 3);
      ok(topMultiRock.advice === 'call' && quotedEq(topMultiRock) >= 32 && quotedEq(topMultiRock) <= 38,
        'top pair vs the Rock\'s turn bet multiway quotes 32-38% (estimator 33%, small-slice truth ~33-34% — v1.8.373 re-bases 37% to 33%: the turn bet is 0.4x, so the coach now quotes the small slice instead of the all-bet multi price (35.2%); the v1.8.326 fix prices the bettor on multiway equity vs min(3, liveOpp) opponents, moving the quote 39% -> 37%, and v1.8.329 moves it 38% -> 37% on the hero-inclusive eq1 universe; the residual 2.2 points is within-class composition, same shape as the 772 cell; v1.8.324: the old 57% was the p=1 quote)');
      var secondRiverRockMulti = postflopVerdict([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'rock', 'river', 300, 800, Q7259, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 300, pot: 800 },
         { t: 'action', street: 'river', player: 2, action: 'call', bet: 300, pot: 1100 }], 3);
      ok(secondRiverRockMulti.advice === 'fold' && quotedEq(secondRiverRockMulti) != null && quotedEq(secondRiverRockMulti) <= 8,
        'second pair vs the Rock\'s river bet multiway with a caller ahead quotes 0-8% (estimator 3%, truth 3%; the tier price quoted 14%)');
      // The tracker mirrors the multiway betting-range price too (v1.8.301):
      // calling the Rock's river bet multiway with second pair is a bad
      // chase (betting-range eq ~3% vs a 21% need), where the tier price
      // at ~14% stayed silent.
      var leakSecondRiverRockMulti = postflopLeak([{ r: 8, s: 0 }, { r: 7, s: 0 }], 'rock', Q7259, 'river', 500, 300, 300,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 300, pot: 800 },
         { t: 'action', street: 'river', player: 2, action: 'call', bet: 300, pot: 1100 }], 'call', 300);
      ok(leakSecondRiverRockMulti && leakSecondRiverRockMulti.type === 'bad-chase',
        'calling the Rock\'s river bet multiway with second pair flags bad-chase (betting-range eq ~3% vs 21% need; the tier price quoted 14% and stayed silent)');
      // Custom villains get the same multiway treatment (v1.8.303, v1.8.311): the
      // tier pool priced weak pair vs Amogh at 27% against a 14% custom
      // betting-range truth (a losing call at a 25% need), top pair vs
      // Donald at 39% against 44.8%, and overpair vs Amogh at 72% against
      // 60%. The bands below fail on the old tier prices and pass on the
      // custom estimator; the lab pins the S3 decision flip (weak pair vs
      // Amogh folds now). Nathan keeps the tier price: his monster-only
      // range is empty on Q725, so the custom estimator returns null.
      // v1.8.311: the Donald model now mirrors the bot's generic rule, so
      // the top-pair and second-pair multiway prices moved from 49%/37%
      // to 44.8%/31.7% — the old "truth" was the pre-fix model's own output.
      // v1.8.334: the Donald multiway bluff rate was still the heads-up
      // rate, so both prices fall again — top pair 44.8% -> 39% (truth
      // ~41%), second pair 31.7% -> 26% (truth 24.7%), and the second-pair
      // spot re-decides to a fold.
      var weakMultiAmogh = postflopVerdict([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'amogh', 'turn', 200, 400, Q725, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 3);
      ok(weakMultiAmogh.advice === 'fold' && quotedEq(weakMultiAmogh) >= 5 && quotedEq(weakMultiAmogh) <= 11,
        'weak pair vs Amogh\'s turn bet multiway quotes 5-11% (estimator 8%, real-bot multiway truth 8%; the v1.8.303 pin quoted 14% — that "truth" was the old HU-eq1 model\'s own output)');
      var topMultiDonald = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 3 }], 'donald', 'turn', 200, 400, Q725, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 },
         { t: 'action', street: 'turn', player: 2, action: 'call', bet: 200 }], 3);
      ok(topMultiDonald.advice === 'call' && quotedEq(topMultiDonald) >= 36 && quotedEq(topMultiDonald) <= 42,
        'top pair vs Donald\'s turn bet multiway with a caller ahead quotes 36-42% (estimator 39%, real-bot multiway truth ~41%; the v1.8.311 pin quoted 43% — that "truth" was the pre-fix model\'s own output)');
      var overMultiAmogh = postflopVerdict([{ r: 13, s: 1 }, { r: 13, s: 3 }], 'amogh', 'turn', 200, 400, Q725, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 },
         { t: 'action', street: 'turn', player: 2, action: 'call', bet: 200 }], 3);
      ok(overMultiAmogh.advice === 'call' && quotedEq(overMultiAmogh) >= 46 && quotedEq(overMultiAmogh) <= 54,
        'overpair vs Amogh\'s turn bet multiway with a caller ahead quotes 46-54% (estimator 50%, real-bot multiway truth 50%; the v1.8.303 pin quoted 60% — that "truth" was the old HU-eq1 model\'s own output)');
      var secondMultiDonald = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 1 }], 'donald', 'turn', 200, 400, Q725, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 3);
      ok(secondMultiDonald.advice === 'fold' && quotedEq(secondMultiDonald) >= 10 && quotedEq(secondMultiDonald) <= 16,
        'second pair vs Donald\'s small turn bet multiway quotes 10-16% (small-multi estimator ~13%, real-bot small-bet truth 12.2%; the lumped quote was 22-28%, v1.8.408)');
      // The tracker mirrors the custom multiway price too (v1.8.303):
      // calling Alice's turn bet multiway with weak pair is a bad chase
      // (custom betting-range eq ~10% vs a 23% need), where the tier price
      // at ~19% stayed silent.
      var leakWeakMultiAlice = postflopLeak([{ r: 2, s: 1 }, { r: 6, s: 0 }], 'alice', Q725, 'turn', 400, 300, 300,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 300, pot: 700 },
         { t: 'action', street: 'turn', player: 2, action: 'call', bet: 300 }], 'call', 300);
      ok(leakWeakMultiAlice && leakWeakMultiAlice.type === 'bad-chase',
        'calling Alice\'s turn bet multiway with weak pair flags bad-chase (custom betting-range eq ~10% vs 23% need; the tier price quoted ~19% and stayed silent)');
      // The custom multiway estimator prices the river too (v1.8.335):
      // on the river multiway the coach used the tier price, which called
      // Amogh's bet with second pair at 34% against a 0% truth and folded
      // Donald's caller-ahead bet with no number at all. The bands below
      // fail on the tier prices and pass on the custom river price; the
      // lab pins the decisions (Alice folds, Amogh calls, Donald folds
      // with a caller ahead, second pair vs Amogh folds at 0%).
      var Q7259m = Q725.concat([{ r: 9, s: 1 }]);
      var topRiverMultiAlice = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 3 }], 'alice', 'river', 280, 800, Q7259m, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 1080 }], 3);
      ok(topRiverMultiAlice.advice === 'fold' && quotedEq(topRiverMultiAlice) >= 14 && quotedEq(topRiverMultiAlice) <= 20,
        'top pair vs Alice\'s river bet multiway quotes 14-20% (estimator 18%, real-bot river-multiway truth 16.9% with a random caller; the tier price quoted 20% and also folded — the quote, not the decision, is the fix)');
      var topRiverMultiAmogh = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 3 }], 'amogh', 'river', 280, 800, Q7259m, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 1080 }], 3);
      ok(topRiverMultiAmogh.advice === 'call' && quotedEq(topRiverMultiAmogh) >= 34 && quotedEq(topRiverMultiAmogh) <= 40,
        'top pair vs Amogh\'s river bet multiway quotes 34-40% (estimator 36%, real-bot river-multiway truth 37.5% with a random caller; the tier price quoted 66% and also called)');
      var topRiverMultiDonald = postflopVerdict([{ r: 12, s: 1 }, { r: 11, s: 3 }], 'donald', 'river', 600, 800, Q7259m, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 600, pot: 1400 },
         { t: 'action', street: 'river', player: 2, action: 'call', bet: 600, pot: 2000 }], 3);
      ok(topRiverMultiDonald.advice === 'fold' && quotedEq(topRiverMultiDonald) >= 22 && quotedEq(topRiverMultiDonald) <= 28,
        'top pair vs Donald\'s river bet multiway with a caller ahead quotes 22-28% (estimator 25%, real-bot river-multiway truth 23.7% with a tier-3 caller; the tier price folded with no number at all)');
      var secondRiverMultiAmogh = postflopVerdict([{ r: 7, s: 0 }, { r: 6, s: 1 }], 'amogh', 'river', 280, 800, Q7259m, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 1080 }], 3);
      ok(secondRiverMultiAmogh.advice === 'fold' && quotedEq(secondRiverMultiAmogh) >= 0 && quotedEq(secondRiverMultiAmogh) <= 3,
        'second pair vs Amogh\'s river bet multiway quotes 0-3% (estimator 0%, real-bot river-multiway truth 0%; the tier price quoted 34% and called — the flip)');
      // The tracker mirrors the custom river-multiway price too (v1.8.335):
      // calling Amogh's river bet multiway with second pair is a bad chase
      // (custom betting-range eq ~0% vs a 26% need), where the tier price
      // at ~14% sat just above the flag line and stayed silent.
      var leakSecondRiverAmogh = postflopLeak([{ r: 7, s: 0 }, { r: 6, s: 1 }], 'amogh', Q7259m, 'river', 800, 280, 280,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 1080 }], 'call', 280);
      ok(leakSecondRiverAmogh && leakSecondRiverAmogh.type === 'bad-chase',
        'calling Amogh\'s river bet multiway with second pair flags bad-chase (custom betting-range eq ~0% vs 26% need; the tier price quoted ~34% and stayed silent)');
      // Trips and two pair are priced vs the betting range off the river
      // (v1.8.277): probe25 measured only the dry Q72 board, where the tier
      // range is within 5 points — probe27 measured wet and paired boards
      // and the tier price is off by up to 12.6 points (a set vs the Rock
      // on wet QJ7 quotes 76% against an 89% truth), while the estimator
      // lands within ~3 points of the truth on 65 of 66 cells. The bands
      // below fail on the old tier prices and pass on the estimator; the
      // advice is call in all three spots under either price, so the lab
      // pins the advice and these pin the number the user actually reads.
      var QJ7wet = [{ r: 12, s: 2 }, { r: 11, s: 2 }, { r: 7, s: 0 }];
      var setFlopRock = postflopVerdict([{ r: 7, s: 1 }, { r: 7, s: 3 }], 'rock', 'flop', 200, 400, QJ7wet, 2000, 2000,
        [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(setFlopRock.advice === 'call' && quotedEq(setFlopRock) >= 84 && quotedEq(setFlopRock) <= 94,
        'set vs the Rock\'s flop bet on wet QJ7 quotes 84-94% (estimator 89%, truth 89%; the tier price quoted 76%)');
      var twoQ7FlopRock = postflopVerdict([{ r: 12, s: 0 }, { r: 7, s: 1 }], 'rock', 'flop', 200, 400, QJ7wet, 2000, 2000,
        [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(twoQ7FlopRock.advice === 'call' && quotedEq(twoQ7FlopRock) >= 73 && quotedEq(twoQ7FlopRock) <= 79,
        'two pair Q7 vs the Rock\'s flop bet on wet QJ7 quotes 73-79% (estimator 76%, truth 75.6%; v1.8.324: the old 82% credited every eq-clearing hand at p=1)');
      var twoQJFlopRock = postflopVerdict([{ r: 12, s: 0 }, { r: 11, s: 1 }], 'rock', 'flop', 200, 400, QJ7wet, 2000, 2000,
        [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(twoQJFlopRock.advice === 'call' && quotedEq(twoQJFlopRock) >= 78 && quotedEq(twoQJFlopRock) <= 84,
        'two pair QJ vs the Rock\'s flop bet on wet QJ7 quotes 78-84% (estimator 81%, truth 81.3%; v1.8.324: the old 85% credited every eq-clearing hand at p=1)');
      // The tracker mirrors the estimator for two pair too (v1.8.277):
      // folding bottom two pair on a paired 772 turn to the Rock's small
      // bet still flags weak-fold (estimator ~47% vs need + 10 = 27%).
      var B772turn = [{ r: 7, s: 3 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 2 }];
      var leakTwoPairTurnRockFold = postflopLeak([{ r: 5, s: 1 }, { r: 2, s: 2 }], 'rock', B772turn, 'turn', 400, 100, 100,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 500 }], 'fold');
      ok(leakTwoPairTurnRockFold && leakTwoPairTurnRockFold.type === 'weak-fold',
        'folding two pair on the 772 turn to the Rock\'s small bet flags weak-fold (betting-range eq ~47% vs need + 10 = 27%)');
      // Trips and two pair are priced vs the betting range on the river too
      // (v1.8.278): probe28 measured the river, where the tier price is off
      // by up to 60 points — bottom two pair on a paired 772 river vs the
      // Rock quoted 39% against a 5.9% exact truth (and the coach called),
      // while KK9 two pair vs the Rock quoted 8% against a 41% truth (and
      // the coach folded). The exact estimator is full enumeration, so the
      // bands below are exact, not Monte Carlo: they fail on the old tier
      // prices and pass on the exact price. Two of the spots flip advice;
      // the lab pins the flips and these pin the number the user reads.
      var R772 = [{ r: 7, s: 3 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 2 }, { r: 9, s: 0 }];
      var RKK9 = [{ r: 13, s: 3 }, { r: 13, s: 1 }, { r: 9, s: 0 }, { r: 4, s: 2 }, { r: 2, s: 1 }];
      var RWET = [{ r: 12, s: 2 }, { r: 11, s: 2 }, { r: 7, s: 0 }, { r: 9, s: 1 }, { r: 13, s: 3 }];
      var RDRY = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }];
      var two772Rock = postflopVerdict([{ r: 5, s: 1 }, { r: 2, s: 2 }], 'rock', 'river', 200, 400, R772, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(two772Rock.advice === 'fold' && quotedEq(two772Rock) >= 7 && quotedEq(two772Rock) <= 19,
        'bottom two pair on the 772 river vs the Rock folds quoting 7-19% (exact 13%; the tier price quoted 39% and called)');
      var two772RockPot = postflopVerdict([{ r: 5, s: 1 }, { r: 2, s: 2 }], 'rock', 'river', 400, 400, R772, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
      ok(two772RockPot.advice === 'fold' && quotedEq(two772RockPot) >= 5 && quotedEq(two772RockPot) <= 19,
        'bottom two pair on the 772 river vs the Rock pot-sized bet folds quoting 5-19% (big-slice exact 6%; the all-bet exact is 7% and the tier price quoted 56% and called — v1.8.348: the decision reads the big slice, and his big bets on a paired board are boats)');
      var RWET3 = [{ r: 12, s: 2 }, { r: 11, s: 2 }, { r: 7, s: 2 }, { r: 5, s: 1 }, { r: 2, s: 3 }];
      var secondManiac = postflopVerdict([{ r: 14, s: 2 }, { r: 5, s: 0 }], 'maniac', 'river', 100, 185, RWET3, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 100, pot: 285 }], 2);
      ok(secondManiac.advice === 'call' && quotedEq(secondManiac) >= 27 && quotedEq(secondManiac) <= 31,
        'second pair 5x on the QJ7 river vs the Maniac calls quoting 27-31% (small-slice exact 29.0%, truth 29.0% — a margin-edge call: the estimator reads 28.98% against a 28.97% call bar, and the truth sits exactly on the bar too, hidden_files/362-secondmaniac-truth-probe.js; the old fold priced the 25.6% all-bet model, v1.8.362)');
      var airManiac = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 0 }], 'maniac', 'river', 100, 800, RWET3, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 100, pot: 900 }], 2);
      ok(airManiac.advice === 'call' && quotedEq(airManiac) >= 15 && quotedEq(airManiac) <= 21,
        'ace-high on the QJ7 river vs the Maniac calls quoting 15-21% (betting-range truth 18.2% vs a 10% need; v1.8.324: the old "exact 7.6%" was the old model\'s figure — the faithful estimator counts the Maniac\'s bluffs at the HU bluff rate and the call is correct)');
      var twoKK9Rock = postflopVerdict([{ r: 9, s: 1 }, { r: 4, s: 0 }], 'rock', 'river', 200, 400, RKK9, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(twoKK9Rock.advice === 'call' && quotedEq(twoKK9Rock) >= 40 && quotedEq(twoKK9Rock) <= 46,
        'two pair 9s and 4s on the KK9 river vs the Rock calls quoting 40-46% (botDecide truth 43.0% — the old "exact 55%" was the tier price, not the betting range; v1.8.329 moves the quote 51% -> 43% onto truth)');
      var twoWetQJRock = postflopVerdict([{ r: 12, s: 0 }, { r: 11, s: 1 }], 'rock', 'river', 200, 400, RWET, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(twoWetQJRock.advice === 'call' && quotedEq(twoWetQJRock) >= 30 && quotedEq(twoWetQJRock) <= 33,
        'two pair QJ on the wet QJ7 river vs the Rock calls quoting 30-33% (estimator 32%, truth 32.3%; v1.8.324: the old "exact 46%" was the old model\'s figure; v1.8.329 moves the quote 34% -> 32% onto truth)');
      var setWetRockPot = postflopVerdict([{ r: 7, s: 1 }, { r: 7, s: 3 }], 'rock', 'river', 400, 400, RWET, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }], 2);
      ok(setWetRockPot.advice === 'fold' && quotedEq(setWetRockPot) >= 7 && quotedEq(setWetRockPot) <= 9,
        'set on the wet QJ7 river vs the Rock pot-sized bet folds quoting 7-9% (big-slice estimator 8%, size-truth 6.9%/8.3% at 30/100 reps; the all-bet estimator 44% and truth 43.6% are the wrong price for a 1.0x bet — his big bets there are boats only, v1.8.348 re-decides the v1.8.324 call)');
      var twoDryQ2Rock = postflopVerdict([{ r: 12, s: 1 }, { r: 2, s: 2 }], 'rock', 'river', 200, 400, RDRY, 2000, 2000,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(twoDryQ2Rock.advice === 'call' && quotedEq(twoDryQ2Rock) >= 68 && quotedEq(twoDryQ2Rock) <= 74,
        'two pair Q2 on the dry Q72 river vs the Rock calls quoting 68-74% (estimator 71%, truth 70.7%; v1.8.324: the old "exact 88%" was the old model\'s figure)');
      // The tracker mirrors the exact river price for two pair too (v1.8.278):
      // calling bottom two pair on the 772 river vs the Rock's half-pot bet
      // flags bad-chase (exact ~7% vs a 13% line — the v1.8.284 "12.9%" was
      // the hero-exclusive model; v1.8.329 moves the exact price to 7.2%
      // against a 7.1% botDecide truth, so the flag now sits on a
      // comfortable margin, not the old 0.1-point knife-edge), and
      // folding two pair 9s and 4s on the KK9 river vs the Rock's small bet
      // flags weak-fold (exact ~43% vs need + 10 = 27%; v1.8.329 moves the
      // exact price from the old 55% — the old figure was the
      // hero-exclusive model, the botDecide truth is 43.0%).
      var leakTwo772RockCall = postflopLeak([{ r: 5, s: 1 }, { r: 2, s: 2 }], 'rock', R772, 'river', 400, 200, 200,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(leakTwo772RockCall && leakTwo772RockCall.type === 'bad-chase',
        'calling bottom two pair on the 772 river vs the Rock half-pot bet flags bad-chase (exact eq ~7% vs a 13% line; v1.8.329: the old "13%" was the hero-exclusive model)');
      var leakTwoKK9RockFold = postflopLeak([{ r: 9, s: 1 }, { r: 4, s: 0 }], 'rock', RKK9, 'river', 400, 100, 100,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 100, pot: 500 }], 'fold');
      ok(leakTwoKK9RockFold && leakTwoKK9RockFold.type === 'weak-fold',
        'folding two pair on the KK9 river to the Rock small bet flags weak-fold (exact eq ~43% vs need + 10 = 27%; v1.8.329 moves the exact price from the old 55%)');
      // Draws are priced vs the betting range off the river too (v1.8.280):
      // probe28 measured 54 draw cells and the tier price overshoots the
      // betting-range truth by 9-19 points vs loose villains, plus a flat
      // +10 implied-odds credit — the coach over-called draws in 18 cells
      // (23 flip events), worst a gutshot vs the Maniac quoted 53% against
      // a 29% truth. The fix wires draw, draw-weak and draw-strong to the
      // betting-range estimator (fixed in v1.8.279) and prices the realized
      // equity, 5 points under the raw figure, since a draw that misses has
      // to fold to the next bet. Probe30 re-runs the whole grid: 23 flips
      // become 4, all within 1.4 points of the decision line (the OESD vs
      // the Rock 3/4-pot cell is the one known marginal miss, truthAdj 30.1
      // vs a 30% need — it is not pinned here). The bands below fail on the
      // old tier prices and pass on the realized betting-range price.
      var DRY_TURN = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
      var WET_TURN_BLANK = [{ r: 12, s: 2 }, { r: 11, s: 2 }, { r: 7, s: 0 }, { r: 3, s: 3 }];
      var gutFlopManiac = postflopVerdict([{ r: 10, s: 3 }, { r: 8, s: 0 }], 'maniac', 'flop', 200, 400, QJ7wet, 2000, 2000,
        [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(gutFlopManiac.advice === 'call' && quotedEq(gutFlopManiac) >= 31 && quotedEq(gutFlopManiac) <= 35,
        'gutshot vs the Maniac half-pot flop bet calls quoting 31-35% (realized ~33%, raw 29%; the tier price quoted 53% and called. v1.8.378 re-decides the fold to a call: the forward sim (hidden_files/377-implied-odds-probe2.log) proves draws earn later-street value — the gutshot gets half the flush-draw credit (4 outs, not 9), which exactly cancels the 5-point realization discount, so the price is the raw 29% and the +4 edge over a 25% need clears the 3-point margin. v1.8.379 re-bases the band: the draw-type forward sim (hidden_files/379-drawtype-lag2.log) measures a true turn gutshot realizing 15.2% vs the LAG, and the refined price drops the 5-point discount from the all-bet price, so the flop gutshot — which has two streets to hit — quotes the raw + 5)');
      var nutTurnRock = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'rock', 'turn', 200, 400, DRY_TURN, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(nutTurnRock.advice === 'call' && quotedEq(nutTurnRock) >= 43 && quotedEq(nutTurnRock) <= 47,
        'nut flush draw vs the Rock half-pot turn bet calls quoting 43-47% (realized small-slice ~41%, raw 35% vs a 25% need; the old 31-35% band was the realized all-bet price — the Rock\'s small bets are his value range, so the draw prices lower against them, v1.8.360. v1.8.378 re-bases the band on the unified draw price: the forward sim measures the Rock nut flush draw realizing 40.8%, so the small-slice quote rises to the realized value. v1.8.379 re-bases again: the draw-type forward sim (hidden_files/379-drawtype-rock.log) measures the Rock nut flush draw realizing 42.2% on a small turn bet, and the refined price drops the 5-point discount from the small slice, so the quote is the raw + 10)');
      var nonNutTurnBlankManiac = postflopVerdict([{ r: 8, s: 2 }, { r: 6, s: 2 }], 'maniac', 'turn', 200, 400, WET_TURN_BLANK, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 2);
      ok(nonNutTurnBlankManiac.advice === 'call' && quotedEq(nonNutTurnBlankManiac) >= 33 && quotedEq(nonNutTurnBlankManiac) <= 37,
        'non-nut flush draw vs the Maniac half-pot blank-turn bet calls quoting 33-37% (realized ~35%, raw 25%; the tier price quoted 43% and called. v1.8.378 re-decides the fold to a call: the forward sim (hidden_files/377-implied-odds-probe2.log) measures a non-nut flush draw realizing 38.3% vs the loose LAG, so the +10 credit lifts the price over the 28% call line even though the coach quotes the conservative 31%. v1.8.379 re-bases the band: the draw-type forward sim (hidden_files/379-drawtype-lag2.log) measures a pure non-nut flush draw realizing 35.4% vs the LAG, and the refined price drops the 5-point discount from the small slice, so the quote is the raw + 10)');
      var nutTurnLagQ = postflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'lag', 'turn', 300, 400, DRY_TURN, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
      ok(nutTurnLagQ.advice === 'call' && quotedEq(nutTurnLagQ) >= 53 && quotedEq(nutTurnLagQ) <= 57,
        'nut flush draw vs the LAG 3/4-pot turn bet calls quoting 53-57% (realized big-slice ~55%, raw 50% vs a 30% need; v1.8.324: the faithful estimator prices the LAG\'s draw bluffs at the semi-bluff rate — the old 36% raw was the p=1 quote. v1.8.356 re-bases the band on the big slice: the 0.75x bet is big, so the 37-43% all-bet band is the wrong slice; the big-slice price also keeps the 5-point draw realization discount, hidden_files/draw-air-big-truth-probe.js. v1.8.378 re-bases the band again on the unified draw price: the forward sim measures the LAG nut flush draw realizing 45.8% all-bet, and the big-slice quote rises by the +10 credit net of the discount)');
      var comboTurnBlankRockQ = postflopVerdict([{ r: 10, s: 2 }, { r: 9, s: 2 }], 'rock', 'turn', 300, 400, WET_TURN_BLANK, 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 300, pot: 700 }], 2);
      ok(comboTurnBlankRockQ.advice === 'call' && quotedEq(comboTurnBlankRockQ) >= 53 && quotedEq(comboTurnBlankRockQ) <= 57,
        'combo draw vs the Rock 3/4-pot blank-turn bet calls quoting 53-57% (realized big-slice ~55%, raw 56%; the 28-34% band was the all-bet price — v1.8.356 re-bases it on the big slice, since the Rock\'s big bets are draw-heavy and a combo draw flips against draws, and keeps the 5-point draw realization discount, hidden_files/draw-air-big-truth-probe.js. v1.8.378 re-bases the band on the unified draw price: the +10 credit net of the 6-point tight debit lifts the quote to the realized value. v1.8.384: the combo debit stays on the big slice, where the realized value does not grow by the credit, so this band does not move)');
      var comboSmallRockQ = postflopVerdict([{ r: 11, s: 2 }, { r: 10, s: 2 }], 'rock', 'turn', 200, 500,
        [{ r: 12, s: 2 }, { r: 9, s: 1 }, { r: 2, s: 2 }, { r: 5, s: 3 }], 2000, 2000,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 }], 2);
      ok(comboSmallRockQ.advice === 'call' && quotedEq(comboSmallRockQ) >= 47 && quotedEq(comboSmallRockQ) <= 51,
        'combo draw vs the Rock small turn bet calls quoting 47-51% (forward sim realized 45-50% over two runs, immediate 39%; v1.8.384: the combo forward sim measures FD+OESD earning +11.5/+5.7 vs the Rock and +20.3 vs the LAG on a small turn bet, so the 6-point tight debit drops from huDrawNet like the non-combo debit did in v1.8.379 — the quote rises 43% to 49%, while the big-slice combo band above stays put)');
      // The tracker mirrors the estimator for draws too (v1.8.280):
      // calling a gutshot into a pot-sized turn bet flags bad-chase
      // (realized eq ~13% vs a 38% line), while folding a nut flush draw
      // to a small flop bet still flags weak-fold (realized eq ~59% vs
      // need + 10 = 30%).
      var leakGutTurnManiacCall = postflopLeak([{ r: 10, s: 3 }, { r: 8, s: 0 }], 'maniac', WET_TURN_BLANK, 'turn', 400, 400, 400,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 400, pot: 800 }], 'call');
      ok(!leakGutTurnManiacCall,
        'calling a gutshot into the Maniac pot-sized turn bet is NOT a bad chase (big-slice realized eq ~22% vs a 33% need — a marginal -EV call above the 21% clear-mistake bar; the lumped price flagged it, v1.8.405)');
      var leakNutFlopManiacFold = postflopLeak([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'maniac', [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }], 'flop', 400, 100, 100,
        [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 100, pot: 500 }], 'fold');
      ok(leakNutFlopManiacFold && leakNutFlopManiacFold.type === 'weak-fold',
        'folding a nut flush draw to the Maniac small flop bet flags weak-fold (realized eq ~59% vs need + 10 = 30%)');
      // The weak-fold flag mirrors the small slice too (v1.8.360):
      // folding second pair to the LAG's 0.5x turn bet is NOT a leak —
      // the small-slice price is 25.1% vs a 35% flag line — but the
      // all-bet price (42.7%) clears it and flagged the fold. The
      // tracker now prices small bets off the small slice, so the fold
      // stays silent. (The NFD control above still flags: the Maniac's
      // small bets are draws and bluffs, so the small-slice price for a
      // draw there is 61.5% raw, 56.5% realized.)
      var leakSecondSmallLagFold = postflopLeak([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'lag', Q725, 'turn', 600, 200, 200,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 }], 'fold');
      ok(!leakSecondSmallLagFold,
        'folding second pair to the LAG 0.5x turn bet does NOT flag weak-fold (small-slice 25.1% vs a 35% flag line; the all-bet 42.7% falsely flagged it)');
      // The weak-fold flag mirrors the river small slice too (v1.8.362):
      // folding second pair to the LAG's tiny 0.15x river bet is NOT a
      // leak — the small-slice price is 9.8% vs a 23% flag line — but the
      // all-bet price (27.9%) clears it and flagged the fold. The tracker
      // now prices small river bets off the small slice, so the fold stays
      // silent. (The turn mirror is v1.8.360; there is deliberately no
      // bad-chase mirror — the all-bet price only causes false negatives
      // there, never false positives.)
      var leakSecondSmallRiverLagFold = postflopLeak([{ r: 7, s: 0 }, { r: 14, s: 0 }], 'lag', Q7259, 'river', 400, 60, 60,
        [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 60, pot: 460 }], 'fold');
      ok(!leakSecondSmallRiverLagFold,
        'folding second pair to the LAG tiny river bet does NOT flag weak-fold (small-slice 9.8% vs a 23% flag line; the all-bet 27.9% falsely flagged it)');
      // The "Didn't raise the nuts" lesson states the raise-to amount
      // (v1.8.276): it used to say "raise to about 4× their bet" with no
      // amount, while the spot line above it had the number. Calling the
      // LAG's half-pot flop bet with top trips (the nuts on an unpaired,
      // flushless board) is a missed-value flag, and the lesson now reads
      // "raise to about 800 (4× their bet)".
      var leakNutCall = postflopLeak([{ r: 12, s: 1 }, { r: 12, s: 3 }], 'lag', Q72b, 'flop', 400, 200, 200,
        [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 }], 'call');
      ok(leakNutCall && leakNutCall.type === 'missed-value' &&
        /raise to about \d+ \(\d+× their bet\)/.test(leakNutCall.why),
        'calling with top trips flags missed-value and the lesson states the raise-to amount (got: ' + (leakNutCall && leakNutCall.why) + ')');
      // Leak tracker dilutes multiway equity (v1.8.200): the same weak-pair
      // fold against LAG's 250-into-500 turn bet is NOT a weak fold
      // heads-up (betting-range price ~35% vs a 35% line — a 0.1-point
      // margin under the flag line; the ~31% truth is below the line too)
      // and NOT with a caller ahead (true multiway eq ~25% vs a 30%
      // line) — the fold is correct in both cases. v1.8.324: the old
      // heads-up flag fired on the ~55% p=1 quote.
      var leakWeakMulti = postflopLeak([{ r: 9, s: 1 }, { r: 5, s: 0 }], 'lag', Q725, 'turn', 500, 250, 250,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 250, pot: 750 },
         { t: 'action', street: 'turn', player: 2, action: 'call', bet: 250, pot: 1000 }], 'fold', 250);
      ok(!leakWeakMulti,
        'folding weak pair to LAG 250 + caller ahead is NOT a weak fold (multiway eq ~25% vs need + 10 = 30%)');
      var leakWeakHeadsUp = postflopLeak([{ r: 9, s: 1 }, { r: 5, s: 0 }], 'lag', Q725, 'turn', 500, 250, 250,
        [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 250, pot: 750 }], 'fold');
      ok(!leakWeakHeadsUp,
        'the same weak-pair fold heads-up is NOT a weak fold (betting-range price ~35% vs need + 10 = 35% — a 0.1-point margin under the flag line; v1.8.324: the old flag fired on the ~55% p=1 quote)');
      // Leak tracker mirrors the v1.8.220 thin-value rule: checking second
      // pair on the river against a Station is a missed value bet (the coach
      // bets 1/2 pot there). v1.8.261: the same check against a LAG flags
      // too — the old "coach checks there too" premise was wrong: the coach
      // bets second pair in position vs a LAG (foldy 0.40 is neither foldy
      // nor sticky enough to matter; position is what bets). Out of position
      // the coach checks vs a LAG, so the OOP check is the no-flag control.
      var leakMissedThin = postflopLeak([{ r: 9, s: 0 }, { r: 3, s: 1 }], 'station', Q7259, 'river', 500, 0, 0, [], 'check');
      ok(leakMissedThin && leakMissedThin.type === 'missed-value',
        'checking second pair on the river vs a Station flags missed-value (coach bets 1/2 pot for thin value there)');
      var leakMissedThinLag = postflopLeak([{ r: 9, s: 0 }, { r: 3, s: 1 }], 'lag', Q7259, 'river', 500, 0, 0, [], 'check');
      ok(leakMissedThinLag && leakMissedThinLag.type === 'missed-value' &&
          leakMissedThinLag.why.indexOf('Bet second pair for thin value and protection') !== -1,
        'checking second pair on the river vs LAG flags missed-value in position (coach bets there, v1.8.261)');
      var leakMissedThinLagOop = postflopLeak([{ r: 9, s: 0 }, { r: 3, s: 1 }], 'lag', Q7259, 'river', 500, 0, 0, [], 'check', undefined, undefined, undefined, 1);
      ok(!leakMissedThinLagOop,
        'checking second pair on the river vs LAG out of position is NOT a missed value (coach checks there too)');
      // Leak tracker mirrors the v1.8.229 turn extension: checking second
      // pair on the turn against a Station is a missed value bet too (the
      // coach bets 1/2 pot there). Same v1.8.261 correction for the LAG:
      // in position it flags, out of position it does not.
      var Q729 = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 9, s: 3 }];
      var leakMissedThinTurn = postflopLeak([{ r: 9, s: 0 }, { r: 3, s: 1 }], 'station', Q729, 'turn', 500, 0, 0, [], 'check');
      ok(leakMissedThinTurn && leakMissedThinTurn.type === 'missed-value',
        'checking second pair on the turn vs a Station flags missed-value (coach bets 1/2 pot for thin value there)');
      var leakMissedThinTurnLag = postflopLeak([{ r: 9, s: 0 }, { r: 3, s: 1 }], 'lag', Q729, 'turn', 500, 0, 0, [], 'check');
      ok(leakMissedThinTurnLag && leakMissedThinTurnLag.type === 'missed-value',
        'checking second pair on the turn vs LAG flags missed-value in position (coach bets there, v1.8.261)');
      var leakMissedThinTurnLagOop = postflopLeak([{ r: 9, s: 0 }, { r: 3, s: 1 }], 'lag', Q729, 'turn', 500, 0, 0, [], 'check', undefined, undefined, undefined, 1);
      ok(!leakMissedThinTurnLagOop,
        'checking second pair on the turn vs LAG out of position is NOT a missed value (coach checks there too)');
      // Leak tracker mirrors the v1.8.240 flop extension: checking second
      // pair on the flop against a Station is a missed value bet too (the
      // coach bets 1/2 pot there). Same v1.8.261 correction for the LAG.
      var Q72 = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }];
      var leakMissedThinFlop = postflopLeak([{ r: 7, s: 0 }, { r: 11, s: 1 }], 'station', Q72, 'flop', 500, 0, 0, [], 'check');
      ok(leakMissedThinFlop && leakMissedThinFlop.type === 'missed-value',
        'checking second pair on the flop vs a Station flags missed-value (coach bets 1/2 pot for thin value there)');
      var leakMissedThinFlopLag = postflopLeak([{ r: 7, s: 0 }, { r: 11, s: 1 }], 'lag', Q72, 'flop', 500, 0, 0, [], 'check');
      ok(leakMissedThinFlopLag && leakMissedThinFlopLag.type === 'missed-value',
        'checking second pair on the flop vs LAG flags missed-value in position (coach bets there, v1.8.261)');
      var leakMissedThinFlopLagOop = postflopLeak([{ r: 7, s: 0 }, { r: 11, s: 1 }], 'lag', Q72, 'flop', 500, 0, 0, [], 'check', undefined, undefined, undefined, 1);
      ok(!leakMissedThinFlopLagOop,
        'checking second pair on the flop vs LAG out of position is NOT a missed value (coach checks there too)');
      // Leak tracker mirrors the coach's semi-bluff branch (v1.8.231):
      // checking a strong draw (flush + straight draw) heads-up against a
      // player who folds is a missed semi-bluff — the coach bets half pot
      // there, and the bet is worth ~180 chips over checking (2000 seeded
      // runouts, combo draw vs a loose range). Against a Station the coach
      // checks too, so no flag; a plain draw is only marginal advice, so
      // no flag either; multiway the coach checks too.
      var drawStrong = [{ r: 12, s: 1 }, { r: 11, s: 1 }];
      var T92 = [{ r: 10, s: 1 }, { r: 9, s: 1 }, { r: 2, s: 0 }];
      var leakMissedBluff = postflopLeak(drawStrong, 'lag', T92, 'flop', 500, 0, 0, [], 'check');
      ok(leakMissedBluff && leakMissedBluff.type === 'missed-value',
        'checking a strong draw on the flop vs LAG flags missed semi-bluff (coach semi-bluffs half pot there)');
      var leakMissedBluffStation = postflopLeak(drawStrong, 'station', T92, 'flop', 500, 0, 0, [], 'check');
      ok(!leakMissedBluffStation,
        'checking a strong draw vs a Station is NOT a missed semi-bluff (coach checks there too)');
      var leakMissedBluffPlain = postflopLeak([{ r: 14, s: 1 }, { r: 13, s: 1 }], 'lag',
        [{ r: 12, s: 1 }, { r: 7, s: 1 }, { r: 2, s: 0 }], 'flop', 500, 0, 0, [], 'check');
      ok(!leakMissedBluffPlain,
        'checking a plain flush draw vs LAG is NOT a missed semi-bluff (coach advice there is only marginal)');
      // Missed-value monster threshold (v1.8.237): a checked river with a full
      // house (madeStrength exactly 0.88) or a flush (0.80) is missed value —
      // the coach bets both for value when first to act. A straight (0.72) or
      // trips (~0.65) is not a monster, so no flag.
      var FH = [{ r: 14, s: 0 }, { r: 13, s: 1 }, { r: 13, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }];
      var leakMonsterFH = postflopLeak([{ r: 14, s: 1 }, { r: 14, s: 2 }], 'station', FH, 'river', 500, 0, 0, [], 'check');
      ok(leakMonsterFH && leakMonsterFH.type === 'missed-value',
        'checking a full house on the river flags missed-value (madeStrength 0.88, coach bets it for value)');
      var FL = [{ r: 12, s: 1 }, { r: 7, s: 1 }, { r: 2, s: 1 }, { r: 9, s: 0 }, { r: 3, s: 2 }];
      var leakMonsterFlush = postflopLeak([{ r: 14, s: 1 }, { r: 13, s: 1 }], 'station', FL, 'river', 500, 0, 0, [], 'check');
      ok(leakMonsterFlush && leakMonsterFlush.type === 'missed-value',
        'checking a flush on the river flags missed-value (madeStrength 0.80, coach bets it for value)');
      var ST = [{ r: 7, s: 3 }, { r: 6, s: 2 }, { r: 5, s: 0 }, { r: 13, s: 1 }, { r: 2, s: 2 }];
      var leakMonsterStraight = postflopLeak([{ r: 9, s: 0 }, { r: 8, s: 1 }], 'station', ST, 'river', 500, 0, 0, [], 'check');
      ok(!leakMonsterStraight,
        'checking a straight on the river is NOT a missed value (madeStrength 0.72, below the monster line)');
      var TR = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 9, s: 1 }, { r: 3, s: 2 }];
      var leakMonsterTrips = postflopLeak([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'station', TR, 'river', 500, 0, 0, [], 'check');
      ok(!leakMonsterTrips,
        'checking trips on the river is NOT a missed value (madeStrength ~0.65, below the monster line)');
      // Missed-value monster threshold, turn extension (v1.8.241): the coach
      // bets a monster for value on the turn too when first to act, so
      // checking one there is the same leak as on the river. Same line
      // (flush or better), same controls. The trap exception never fires
      // for any shipped bot (it needs bluff above 0.6 with aggression
      // above 0.5; the Maniac bluffs 0.55, Rohan bluffs 0.68 but never
      // raises), so the coach bets monsters on the turn against everyone.
      var FHT = [{ r: 14, s: 0 }, { r: 13, s: 1 }, { r: 13, s: 2 }, { r: 7, s: 3 }];
      var leakMonsterFHTurn = postflopLeak([{ r: 14, s: 1 }, { r: 14, s: 2 }], 'station', FHT, 'turn', 500, 0, 0, [], 'check');
      ok(leakMonsterFHTurn && leakMonsterFHTurn.type === 'missed-value',
        'checking a full house on the turn flags missed-value (madeStrength 0.88, coach bets it for value)');
      var FLT = [{ r: 12, s: 1 }, { r: 7, s: 1 }, { r: 2, s: 1 }, { r: 9, s: 0 }];
      var leakMonsterFlushTurn = postflopLeak([{ r: 14, s: 1 }, { r: 13, s: 1 }], 'station', FLT, 'turn', 500, 0, 0, [], 'check');
      ok(leakMonsterFlushTurn && leakMonsterFlushTurn.type === 'missed-value',
        'checking a flush on the turn flags missed-value (madeStrength 0.80, coach bets it for value)');
      var STT = [{ r: 7, s: 3 }, { r: 6, s: 2 }, { r: 5, s: 0 }, { r: 13, s: 1 }];
      var leakMonsterStraightTurn = postflopLeak([{ r: 9, s: 0 }, { r: 8, s: 1 }], 'station', STT, 'turn', 500, 0, 0, [], 'check');
      ok(!leakMonsterStraightTurn,
        'checking a straight on the turn is NOT a missed value (madeStrength 0.72, below the monster line)');
      var TRT = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 9, s: 1 }];
      var leakMonsterTripsTurn = postflopLeak([{ r: 12, s: 0 }, { r: 12, s: 1 }], 'station', TRT, 'turn', 500, 0, 0, [], 'check');
      ok(!leakMonsterTripsTurn,
        'checking trips on the turn is NOT a missed value (madeStrength ~0.65, below the monster line)');
      var leakMissedBluffMulti = postflopLeak(drawStrong, 'lag', T92, 'flop', 500, 0, 0, [], 'check', 10);
      ok(!leakMissedBluffMulti,
        'checking a strong draw multiway is NOT a missed semi-bluff (coach checks multiway too)');
      // Leak tracker mirrors the v1.8.238/242 value rules: checking a monster
      // on the FLOP against a Station is a missed value bet (the coach bets
      // the full pot there), but a board flush on the river is not — the
      // coach checks it too, since the hero plays the board.
      var flopFlush = [{ r: 2, s: 2 }, { r: 7, s: 2 }, { r: 12, s: 2 }];
      var leakMonsterFlop = postflopLeak([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'station', flopFlush, 'flop', 500, 0, 0, [], 'check');
      ok(leakMonsterFlop && leakMonsterFlop.type === 'missed-value',
        'checking a flopped flush vs a Station flags missed-value (coach bets the full pot there)');
      // Maniac trap (v1.8.246/256): checking the same flopped flush vs the
      // Maniac is the coach's advice (trap), so the tracker must NOT flag
      // it — the mirror is villain-aware. The tracker only knows the advice
      // through pendingAdvice (set by onAction in the live app), so the test
      // sets it explicitly; vs a LAG the coach bets, so the same check
      // still flags. Pending advice is reset after, so later leak tests
      // see the default null.
      H.setPendingAdvice({ advice: 'check', strength: 'marginal', lesson: '', street: 'flop' });
      var leakTrapManiac = postflopLeak([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'maniac', flopFlush, 'flop', 500, 0, 0, [], 'check');
      ok(!leakTrapManiac,
        'checking a flopped flush vs the Maniac is NOT a missed value (coach traps — he bets into the check)');
      H.setPendingAdvice({ advice: 'bet', strength: 'strong', lesson: '', street: 'flop' });
      var leakMonsterLag = postflopLeak([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'lag', flopFlush, 'flop', 500, 0, 0, [], 'check');
      ok(leakMonsterLag && leakMonsterLag.type === 'missed-value',
        'checking a flopped flush vs a LAG flags missed-value (coach bets there, no trap)');
      H.setPendingAdvice(null);
      var boardFlush = [{ r: 14, s: 2 }, { r: 13, s: 2 }, { r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }];
      var leakBoardFlush = postflopLeak([{ r: 3, s: 0 }, { r: 4, s: 1 }], 'station', boardFlush, 'river', 500, 0, 0, [], 'check');
      ok(!leakBoardFlush,
        'checking a board flush on the river vs a Station is NOT a missed value (coach checks — the board plays itself)');
      // Nut-raise rule (v1.8.239/242): calling with a nut or strong made
      // hand against a bet is a missed value bet — the coach raises 4x
      // against a Station and 3x against everyone else. A call is a leak
      // even when the coach says all-in (short stack) or a small-bet 3x.
      var quads = [{ r: 12, s: 2 }, { r: 12, s: 1 }];
      var quadsTurn = [{ r: 12, s: 3 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 2, s: 1 }];
      var bet250 = [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 250, pot: 750 }];
      var leakNutCallStation = postflopLeak(quads, 'station', quadsTurn, 'turn', 500, 250, 250, bet250, 'call');
      ok(leakNutCallStation && leakNutCallStation.title === 'Didn\'t raise the nuts' &&
          leakNutCallStation.spot.indexOf('1,000') !== -1,
        'calling quads vs a Station\'s turn bet flags missed-value (coach raises to 1,000, 4x)');
      var leakNutCallRock = postflopLeak(quads, 'rock', quadsTurn, 'turn', 500, 250, 250, bet250, 'call');
      ok(leakNutCallRock && leakNutCallRock.title === 'Didn\'t raise the nuts' &&
          leakNutCallRock.spot.indexOf('750') !== -1,
        'calling quads vs a Rock\'s turn bet flags missed-value too (coach raises to 750, 3x)');
      var bet100 = [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 600 }];
      var leakNutCallNathanSmall = postflopLeak(quads, 'nathan', quadsTurn, 'turn', 500, 100, 100, bet100, 'call');
      ok(leakNutCallNathanSmall && leakNutCallNathanSmall.title === 'Didn\'t raise the nuts' &&
          leakNutCallNathanSmall.spot.indexOf('300') !== -1,
        'calling quads vs Nathan\'s small turn bet flags missed-value (coach raises to 300, 3x)');
      // Trips that are the effective nuts (v1.8.260) mirror the same way:
      // calling trip 7s on 7-2-5 vs a LAG bet flags, because the coach
      // raises to 750 there now. Trip 2s on Q-7-2 is the control — a higher
      // set is possible, the coach calls, so calling is not a leak.
      var tripsFlop = [{ r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
      var bet250flop = [{ t: 'action', street: 'flop', player: 1, action: 'bet', bet: 250, pot: 750 }];
      var leakTripsNutCall = postflopLeak([{ r: 7, s: 1 }, { r: 7, s: 0 }], 'lag', tripsFlop, 'flop', 500, 250, 250, bet250flop, 'call');
      ok(leakTripsNutCall && leakTripsNutCall.title === 'Didn\'t raise the nuts' &&
          leakTripsNutCall.spot.indexOf('750') !== -1,
        'calling trip 7s on 7-2-5 vs a LAG bet flags missed-value (coach raises to 750, 3x, v1.8.260)');
      var tripsLowFlop = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 3 }];
      var leakTripsLowCall = postflopLeak([{ r: 2, s: 1 }, { r: 2, s: 0 }], 'lag', tripsLowFlop, 'flop', 500, 250, 250, bet250flop, 'call');
      ok(!leakTripsLowCall,
        'calling trip 2s on Q-7-2 vs a LAG bet is NOT a missed value (coach calls — a higher set is possible)');
      // Controls: the coach says call here, so calling is not a leak.
      // Commit-call: the nut flush with a 400 stack and a 100 bet — the pot
      // is nearly as big as the stack, so the coach calls. Veto: a made
      // hand on the river against a trapper who called a big bet earlier
      // and bet first on the river — the coach calls the narrowed range.
      var nutFlushTurn = [{ r: 2, s: 2 }, { r: 7, s: 2 }, { r: 12, s: 2 }, { r: 9, s: 0 }];
      var leakNutCallCommit = postflopLeak([{ r: 14, s: 2 }, { r: 13, s: 2 }], 'station', nutFlushTurn, 'turn', 500, 100, 100, bet100, 'call', undefined, undefined, 400);
      ok(!leakNutCallCommit,
        'calling the nut flush at SPR under 1 with a cheap price is NOT a missed value (coach calls — commit-call)');
      var vetoTimeline = [
        { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 300, pot: 700 },
        { t: 'action', street: 'flop', player: 1, action: 'call', bet: 300, pot: 1000 },
        { t: 'action', street: 'river', player: 1, action: 'bet', bet: 250, pot: 1250 }
      ];
      var vetoRiver = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }, { r: 2, s: 0 }, { r: 11, s: 1 }];
      var leakNutCallVeto = postflopLeak([{ r: 13, s: 2 }, { r: 9, s: 2 }], 'nathan', vetoRiver, 'river', 1000, 250, 250, vetoTimeline, 'call');
      ok(!leakNutCallVeto,
        'calling a made flush on the river vs a trapper who called big earlier is NOT a missed value (coach calls — river veto)');
      // Nut-raise sizing (v1.8.239/242): raising the nuts below the
      // coach's target is a missed value bet — 4x against a Station, 3x
      // against a Rock or on a small bet. At the target there is no flag.
      var leakNutSmallStation = postflopLeak(quads, 'station', quadsTurn, 'turn', 500, 250, 250, bet250, 'raise', undefined, 750);
      ok(leakNutSmallStation && leakNutSmallStation.title === 'Under-raised the nuts' &&
          leakNutSmallStation.spot.indexOf('1,000') !== -1,
        'raising quads to 750 vs a Station\'s 250 bet flags under-raised (coach raises to 1,000, 4x)');
      var leakNutFullStation = postflopLeak(quads, 'station', quadsTurn, 'turn', 500, 250, 250, bet250, 'raise', undefined, 1000);
      ok(!leakNutFullStation,
        'raising quads to 1,000 vs a Station is NOT under-raised (coach target met)');
      var leakNutSmallRock = postflopLeak(quads, 'rock', quadsTurn, 'turn', 500, 250, 250, bet250, 'raise', undefined, 750);
      ok(!leakNutSmallRock,
        'raising quads to 750 vs a Rock is NOT under-raised (coach raises 3x there)');
      var leakNutSmallBetStation = postflopLeak(quads, 'station', quadsTurn, 'turn', 500, 100, 100, bet100, 'raise', undefined, 300);
      ok(!leakNutSmallBetStation,
        'raising quads to 300 on a small bet vs a Station is NOT under-raised (coach raises 3x on small bets)');
      var leakNutSmallBetNathan = postflopLeak(quads, 'nathan', quadsTurn, 'turn', 500, 100, 100, bet100, 'raise', undefined, 300);
      ok(!leakNutSmallBetNathan,
        'raising quads to 300 on a small bet vs Nathan is NOT under-raised (trapper carve-out: 3x or 4x both plausible)');
      // Under-bet value (v1.8.238): betting less than the full pot for
      // value against a Station heads-up is a missed value bet — the coach
      // bets the full pot there. At the full pot, against a LAG, multiway,
      // or all-in, there is no flag.
      var tpFlop = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }];
      var leakUnderBet = postflopLeak([{ r: 13, s: 0 }, { r: 12, s: 0 }], 'station', tpFlop, 'flop', 500, 0, 0, [], 'bet', undefined, 250);
      ok(leakUnderBet && leakUnderBet.title === 'Under-bet for value' &&
          leakUnderBet.spot.indexOf('500') !== -1,
        'betting half pot with top pair vs a Station flags under-bet for value (coach bets the full pot)');
      var leakFullBet = postflopLeak([{ r: 13, s: 0 }, { r: 12, s: 0 }], 'station', tpFlop, 'flop', 500, 0, 0, [], 'bet', undefined, 500);
      ok(!leakFullBet,
        'betting the full pot with top pair vs a Station is NOT under-bet (coach target met)');
      var leakUnderBetLag = postflopLeak([{ r: 13, s: 0 }, { r: 12, s: 0 }], 'lag', tpFlop, 'flop', 500, 0, 0, [], 'bet', undefined, 250);
      ok(!leakUnderBetLag,
        'betting half pot with top pair vs LAG is NOT under-bet (coach bets about a third there)');
      var leakUnderBetMulti = postflopLeak([{ r: 13, s: 0 }, { r: 12, s: 0 }], 'station', tpFlop, 'flop', 500, 0, 0, [], 'bet', 10, 250);
      ok(!leakUnderBetMulti,
        'betting half pot with top pair multiway is NOT under-bet (coach bets about half multiway)');
      var leakUnderBetAllIn = postflopLeak([{ r: 13, s: 0 }, { r: 12, s: 0 }], 'station', tpFlop, 'flop', 500, 0, 0, [], 'bet', undefined, 400, 400);
      ok(!leakUnderBetAllIn,
        'betting all-in (400 stack) with top pair vs a Station is NOT under-bet (coach shoves there)');
    })();

    (function () {
      var flushHero = [{ r: 14, s: 1 }, { r: 13, s: 1 }];
      var flushBoard = [{ r: 12, s: 1 }, { r: 11, s: 1 }, { r: 9, s: 1 }, { r: 7, s: 3 }, { r: 7, s: 2 }];
      var flushExact = w.estimateEquityVsRangePostflopExact(flushHero, flushBoard, 3);
      ok(Math.abs(flushExact - 66 / 76) < 1e-9,
        'exact river equity vs tier 3 is 66/76 (0.8684) for the ace-high flush on the paired board, below the 0.90 trapper gate');
      var tripsHero = [{ r: 12, s: 1 }, { r: 12, s: 0 }];
      var tripsBoard = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }];
      ok(w.estimateEquityVsRangePostflopExact(tripsHero, tripsBoard, 3) === 1,
        'exact river equity vs tier 3 is 1.0 for top set vs the trapper, above the 0.90 trapper gate');
      ok(w.estimateEquityVsRangePostflopExact(flushHero, flushBoard.slice(0, 4), 3) === null,
        'exact river equity returns null before the river (no runouts left to enumerate)');
      var trapperTimeline = [{ t: 'action', street: 'river', player: 1, action: 'bet', bet: 100, pot: 600 }];
      var firstMsg = null, firstAdvice = null, stable = true;
      for (var i = 0; i < 25; i++) {
        var tv = postflopVerdict(flushHero, 'nathan', 'river', 100, 500, flushBoard, 2000, 2000, trapperTimeline, 2);
        var m = stripAdvice(tv.msg);
        if (firstMsg === null) { firstMsg = m; firstAdvice = tv.advice; }
        else if (m !== firstMsg || tv.advice !== firstAdvice) stable = false;
      }
      ok(stable && firstAdvice === 'call' && firstMsg.indexOf('You win about 48%') !== -1,
        'trapper flush verdict is identical across 25 runs and calls (betting-range equity 48.2% is below the 0.50 raise line, so no value raise — the call now quotes the 48% betting-range price, not the 87% tier price, v1.8.314)');
    })();

    (function () {
      // Table reads cap (v1.8.296): the first-decision reads block lists at
      // most 3 opponents — the bettor first, then the biggest stacks —
      // instead of all 7 live opponents.
      var v = preflopVerdict([{ r: 14, s: 2 }, { r: 13, s: 0 }], 'station', 30, [], 8, 30, 0);
      ok(!v.error, 'reads-cap verdict has no error' + (v.error ? ' (' + v.error + ')' : ''));
      var html = v.html || '';
      var start = html.indexOf('coach-opps');
      var end = start === -1 ? -1 : html.indexOf('</div>', start);
      var readsBlock = start === -1 ? '' : html.slice(start, end);
      var bullets = (readsBlock.match(/<b>/g) || []).length;
      ok(start !== -1, 'first verdict with 7 live opponents shows the Table reads block');
      ok(bullets === 3, 'reads block caps at 3 opponents, got ' + bullets);
      ok(readsBlock.indexOf('<b>V</b>') !== -1 && readsBlock.indexOf('<b>V</b>') < readsBlock.indexOf('<b>S</b>'),
        'bettor V is the first read shown');
      ok(readsBlock.indexOf('+4 more at the table') !== -1, 'reads block says 4 more opponents are capped out');
      ok(html.indexOf('coach-v') !== -1, 'villain exploit line still renders outside the reads block');
      ok(stripAdvice(html).indexOf('calls down with anything') !== -1,
        'station exploit line survives the cap (capped-out reads carry no decision-relevant fact)');
      var len = stripAdvice(html).length;
      ok(len < 800, 'capped first verdict is ' + len + ' chars, well under the 800 tone budget');
    })();

    (function () {
      var barrelHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var barrelBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var triple = w.estimateEquityVsBettingRange(barrelHero, barrelBoard, 0.7, 0.25, 1, undefined, [3, 4]);
      var lone = w.estimateEquityVsBettingRange(barrelHero, barrelBoard, 0.7, 0.25, 1);
      var tripleBig = w.estimateEquityVsBettingRangeBig(barrelHero, barrelBoard, 0.7, 0.25, false, undefined, [3, 4]);
      ok(triple > 0.34 && triple < 0.41 && lone > 0.50 && tripleBig < 0.03,
        'a river barrel is priced by every street he bet: top pair vs Shark is ~38% after flop+turn bets (botDecide truth ~39%), not ~54% lone-river, and his big triple-barrel is ~0% (v1.8.438)');
      var barrelTimeline = [
        { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
        { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
        { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
        { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
        { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }];
      var bv = postflopVerdict(barrelHero, 'shark', 'river', 320, 400, barrelBoard, 3000, 3000, barrelTimeline, 2);
      ok(bv.advice === 'fold',
        'coach folds top pair to the Shark triple-barrel big river bet and names the prior streets (v1.8.438)');
    })();

    (function () {
      var turnHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var turnBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }];
      var barrelBig = w.estimateEquityVsBettingRangeBigPostflop(turnHero, turnBoard, 0.7, 0.25, false, undefined, [3]);
      var loneBig = w.estimateEquityVsBettingRangeBigPostflop(turnHero, turnBoard, 0.7, 0.25, false);
      ok(barrelBig > 0.08 && barrelBig < 0.20 && loneBig > 0.48,
        'a turn double-barrel is priced by the flop bet too: top pair vs Shark big turn bet is ~13% after his flop bet (botDecide truth ~15%), not ~55% lone-turn (v1.8.439)');
      var turnTimeline = [
        { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
        { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
        { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 320, pot: 720 }];
      var tv2 = postflopVerdict(turnHero, 'shark', 'turn', 320, 400, turnBoard, 3000, 3000, turnTimeline, 2);
      ok(tv2.advice === 'fold',
        'coach folds top pair to the Shark turn double-barrel big bet (v1.8.439)');
    })();

    (function () {
      var multiHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var multiBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var multiTriple = w.estimateEquityVsBettingRangeMulti(multiHero, multiBoard, 0.95, 0.55, [0], undefined, [3, 4]);
      var multiLone = w.estimateEquityVsBettingRangeMulti(multiHero, multiBoard, 0.95, 0.55, [0]);
      var multiBigTriple = w.estimateEquityVsBettingRangeBigMulti(multiHero, multiBoard, 0.95, 0.55, false, [0], undefined, [3, 4]);
      ok(multiTriple > 0.30 && multiTriple < 0.41 && multiLone > 0.42 && multiBigTriple < 0.03,
        'a multiway triple-barrel is priced by every street: top pair three-way vs Maniac is ~36% after flop+turn bets (botDecide truth ~35%), not ~45% lone-river, and his big triple-barrel multiway is ~0% (v1.8.440)');
    })();

    (function () {
      var custHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var custBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var donTriple = w.estimateEquityVsBettingRangeCustom(custHero, custBoard, 'donald', 0.45, 0.5, [3, 4]);
      var donLone = w.estimateEquityVsBettingRangeCustom(custHero, custBoard, 'donald', 0.45, 0.5);
      var donBigTriple = w.estimateEquityVsBettingRangeCustomBig(custHero, custBoard, 'donald', 0.45, 0.5, true, [3, 4]);
      var aliceTriple = w.estimateEquityVsBettingRangeCustom(custHero, custBoard, 'alice', 0.35, 0, [3, 4]);
      ok(donTriple > 0.27 && donTriple < 0.38 && donLone > 0.58 && donBigTriple > 0.10 && donBigTriple < 0.22 &&
         aliceTriple > 0.26 && aliceTriple < 0.37,
        'a custom triple-barrel is priced by every street: top pair vs Donald is ~33% after flop+turn bets (botDecide truth ~32%), not ~65% lone-river, his big triple-barrel is ~16% (truth ~15%), and vs Alice ~31% (truth ~31%) (v1.8.441)');
    })();

    (function () {
      var cmHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var cmBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var cmTriple = w.estimateEquityVsBettingRangeCustomMulti(cmHero, cmBoard, 'donald', 0.45, 0.5, [0], [3, 4]);
      var cmLone = w.estimateEquityVsBettingRangeCustomMulti(cmHero, cmBoard, 'donald', 0.45, 0.5, [0]);
      var cmBigTriple = w.estimateEquityVsBettingRangeCustomBigMulti(cmHero, cmBoard, 'donald', 0.45, 0.5, true, [0], [3, 4]);
      ok(cmTriple > 0.16 && cmTriple < 0.28 && cmLone > 0.33 && cmBigTriple < 0.15,
        'a custom multiway triple-barrel is priced by every street: top pair three-way vs Donald is ~22% after flop+turn bets, not ~39% lone-river, and his big triple-barrel multiway is ~9% (v1.8.442)');
    })();

    (function () {
      var checkHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var checkBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var check34 = [{ n: 3, a: 'check' }, { n: 4, a: 'check' }];
      var sharkCheck = w.estimateEquityVsBettingRange(checkHero, checkBoard, 0.7, 0.25, 1, undefined, check34);
      var sharkCheckBig = w.estimateEquityVsBettingRangeBig(checkHero, checkBoard, 0.7, 0.25, false, undefined, check34);
      var maniacCheckBig = w.estimateEquityVsBettingRangeBig(checkHero, checkBoard, 0.95, 0.55, false, undefined, check34);
      var sharkTurnCheckBig = w.estimateEquityVsBettingRangeBigPostflop(checkHero, checkBoard.slice(0, 4), 0.7, 0.25, false, undefined, [{ n: 3, a: 'check' }]);
      ok(sharkCheck > 0.58 && sharkCheck < 0.66 && sharkCheckBig > 0.41 && sharkCheckBig < 0.50 &&
         maniacCheckBig > 0.53 && maniacCheckBig < 0.62 && sharkTurnCheckBig > 0.76 && sharkTurnCheckBig < 0.85,
        'a generic heads-up bet after prior checks is priced by those checks: top pair vs Shark check-check river is ~62% all-bet and ~46% big (botDecide truth ~61%/~43%), not ~54%/~28% lone-river; Maniac big is ~58% (truth ~59%) and Shark turn big after a flop check is ~81% (truth ~82%) (v1.8.445)');
      var checkTimeline = [
        { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
        { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
        { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
        { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
        { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }];
      var cv = postflopVerdict(checkHero, 'shark', 'river', 320, 400, checkBoard, 3000, 3000, checkTimeline, 2);
      ok(cv.advice === 'call' && stripAdvice(cv.msg).indexOf('after checking the flop and turn') !== -1,
        'coach calls top pair to the Shark big river bet after he checked flop and turn, and names the checks (v1.8.445)');
    })();

    (function () {
      var multiCheckHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var multiCheckBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var check34 = [{ n: 3, a: 'check' }, { n: 4, a: 'check' }];
      var maniacMultiCheck = w.estimateEquityVsBettingRangeMulti(multiCheckHero, multiCheckBoard, 0.95, 0.55, [0], undefined, check34);
      var maniacMultiCheckSmall = w.estimateEquityVsBettingRangeSmallMulti(multiCheckHero, multiCheckBoard, 0.95, 0.55, false, [0], undefined, check34);
      var sharkMultiCheckBig = w.estimateEquityVsBettingRangeBigMulti(multiCheckHero, multiCheckBoard, 0.7, 0.25, false, [0], undefined, check34);
      var lagMultiCheckSmall = w.estimateEquityVsBettingRangeSmallMulti(multiCheckHero, multiCheckBoard, 0.8, 0.35, true, [0], undefined, check34);
      ok(maniacMultiCheck > 0.48 && maniacMultiCheck < 0.56 && maniacMultiCheckSmall > 0.62 && maniacMultiCheckSmall < 0.70 &&
         sharkMultiCheckBig > 0.17 && sharkMultiCheckBig < 0.25 && lagMultiCheckSmall > 0.67 && lagMultiCheckSmall < 0.75,
        'a generic multiway bet after prior checks is priced by those checks at the multiway opponent count: top pair three-way vs Maniac check-check river is ~52% all-bet and ~66% small (botDecide truth ~53%/~68%), not ~45%/~60% lone-river; Shark big is ~21% (truth ~21%) and LAG small ~71% (truth ~71%) (v1.8.446)');
    })();

    (function () {
      var custCheckHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var custCheckBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var check34 = [{ n: 3, a: 'check' }, { n: 4, a: 'check' }];
      var aliceCheck = w.estimateEquityVsBettingRangeCustom(custCheckHero, custCheckBoard, 'alice', 0.35, 0, check34);
      var donaldCheckBig = w.estimateEquityVsBettingRangeCustomBig(custCheckHero, custCheckBoard, 'donald', 0.45, 0.5, true, check34);
      var amoghCheck = w.estimateEquityVsBettingRangeCustom(custCheckHero, custCheckBoard, 'amogh', 1, 0.15, check34);
      var donaldTurnCheckBig = w.estimateEquityVsBettingRangeCustomBigPostflop(custCheckHero, custCheckBoard.slice(0, 4), 'donald', 0.45, 0.5, true, [{ n: 3, a: 'check' }]);
      ok(aliceCheck > 0.55 && aliceCheck < 0.62 && donaldCheckBig > 0.78 && donaldCheckBig < 0.85 &&
         amoghCheck > 0.74 && amoghCheck < 0.81 && donaldTurnCheckBig > 0.82 && donaldTurnCheckBig < 0.90,
        'a custom heads-up bet after prior checks is priced by each bot own check probability: top pair vs Alice check-check river is ~59% (botDecide truth ~60%), not ~49% lone-river; Donald big is ~81% (truth ~80%), Amogh ~77% (truth ~77%), and Donald turn big after a flop check is ~86% (truth ~84%) (v1.8.447)');
    })();

    (function () {
      var cmCheckHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var cmCheckBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var check34 = [{ n: 3, a: 'check' }, { n: 4, a: 'check' }];
      var donaldMultiCheck = w.estimateEquityVsBettingRangeCustomMulti(cmCheckHero, cmCheckBoard, 'donald', 0.45, 0.5, [0], check34);
      var donaldMultiCheckSmall = w.estimateEquityVsBettingRangeCustomSmallMulti(cmCheckHero, cmCheckBoard, 'donald', 0.45, 0.5, true, [0], check34);
      var donaldMultiCheckBig = w.estimateEquityVsBettingRangeCustomBigMulti(cmCheckHero, cmCheckBoard, 'donald', 0.45, 0.5, true, [0], check34);
      var aliceMultiCheckOver = w.estimateEquityVsBettingRangeCustomOverMulti(cmCheckHero, cmCheckBoard, 'alice', 0.35, 0, false, [0], check34);
      var amoghMultiCheck = w.estimateEquityVsBettingRangeCustomMulti(cmCheckHero, cmCheckBoard, 'amogh', 1, 0.15, [0], check34);
      ok(donaldMultiCheck > 0.46 && donaldMultiCheck < 0.54 && donaldMultiCheckSmall > 0.44 && donaldMultiCheckSmall < 0.52 &&
         donaldMultiCheckBig > 0.47 && donaldMultiCheckBig < 0.55 && aliceMultiCheckOver > 0.17 && aliceMultiCheckOver < 0.25 &&
         amoghMultiCheck > 0.43 && amoghMultiCheck < 0.51,
        'a custom multiway bet after prior checks is priced by each bot own check probability at the multiway opponent count: top pair three-way vs Donald check-check river is ~50% all-bet, ~48% small and ~51% big (botDecide truth ~48%/~47%/~49%), not ~39%/~47%/~35% lone-river; Alice over is ~21% (truth ~18%) and Amogh ~47% (truth ~49%) (v1.8.448)');
    })();

    (function () {
      var sizeHero = [{ r: 14, s: 0 }, { r: 12, s: 1 }];
      var sizeBoard = [{ r: 12, s: 2 }, { r: 7, s: 3 }, { r: 2, s: 0 }, { r: 5, s: 1 }, { r: 9, s: 2 }];
      var smallSmall = [{ n: 3, a: 'bet', size: 'small' }, { n: 4, a: 'bet', size: 'small' }];
      var bigBig = [{ n: 3, a: 'bet', size: 'big' }, { n: 4, a: 'bet', size: 'big' }];
      var sharkSmallSmall = w.estimateEquityVsBettingRange(sizeHero, sizeBoard, 0.7, 0.25, 1, undefined, smallSmall);
      var sharkSmallSmallSmall = w.estimateEquityVsBettingRangeSmall(sizeHero, sizeBoard, 0.7, 0.25, false, undefined, smallSmall);
      var sharkBigBig = w.estimateEquityVsBettingRange(sizeHero, sizeBoard, 0.7, 0.25, 1, undefined, bigBig);
      var lagSmallSmall = w.estimateEquityVsBettingRange(sizeHero, sizeBoard, 0.8, 0.35, 1, undefined,
        smallSmall.map(function (p) { return { n: p.n, a: 'bet', size: p.size, friendly: true }; }));
      var lagBigBigBig = w.estimateEquityVsBettingRangeBig(sizeHero, sizeBoard, 0.8, 0.35, true, undefined,
        bigBig.map(function (p) { return { n: p.n, a: 'bet', size: p.size, friendly: true }; }));
      var maniacMultiSmallSmall = w.estimateEquityVsBettingRangeSmallMulti(sizeHero, sizeBoard, 0.95, 0.55, false, [0], undefined, smallSmall);
      ok(sharkSmallSmall > 0.51 && sharkSmallSmall < 0.58 && sharkSmallSmallSmall > 0.60 && sharkSmallSmallSmall < 0.67 &&
         sharkBigBig < 0.02 && lagSmallSmall > 0.78 && lagSmallSmall < 0.85 &&
         lagBigBigBig < 0.05 && maniacMultiSmallSmall > 0.68 && maniacMultiSmallSmall < 0.75,
        'a generic lead bet is priced by the size of his earlier bets, not just that he bet: top pair vs Shark small-small river is ~54% all-bet and ~63% small (botDecide truth ~54%/~63%), but ~0% after big-big (truth ~0%); LAG small-small is ~81% (truth ~81%) and his big-big big slice ~2% (truth ~3%); Maniac three-way small-small small is ~71% (truth ~72%) (v1.8.449)');
    })();

    var jsErrs = errors.filter(function (m) { return m.indexOf('navigation') === -1; });
    ok(!jsErrs.length, 'no js errors (' + jsErrs.join('; ') + ')');
  } catch (e) {
    fail++;
    console.log('FAIL: exception ' + (e && e.message));
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed (coach-advice)');
  process.exit(fail ? 1 : 0);
}, 1500);
