// Kevin's river half of the screenshot hand (2026-11-02): hero 4d 9c, river
// board 7d 4c Qd 4s 7h, hero holds 4s full of 7s. Nathan called a 3/4-pot turn
// bet, then shoves the river. The old coach said "you win 97%, call" — equity
// vs RANDOM hands. A small full house is ~97% vs random, but that number is
// meaningless facing this villain, this action sequence, and this river card:
// Nathan almost never bluffs, his first big bet of the hand is a monster
// signal, his big-turn-call range is a 7, a 4, or a strong Queen, and the
// river 7 makes any 7 a bigger full house. The fix is range + profile logic,
// never a hardcoded "Nathan has a 7": the same structure must fold vs other
// passive trappers, and must NOT fold vs a known bluffer, on a blank river,
// or when the turn call was only for a small bet.
'use strict';
var path = require('path');
var fs = require('fs');
var jsdom = require('jsdom');
var JSDOM = jsdom.JSDOM;
var dir = path.join(__dirname, '..');
var dom = new JSDOM(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'),
  { url: 'http://localhost/', pretendToBeVisual: true, runScripts: 'dangerously' });
var w = dom.window, d = w.document;
w.scrollTo = function () {};
w.confirm = function () { return true; };
w.HTMLCanvasElement.prototype.getContext = function () {
  return new Proxy({}, { get: function () { return function () {}; }, set: function () { return true; } });
};
['cards', 'evaluator', 'equity', 'engine', 'bots', 'names', 'pushfold', 'stats',
 'replay', 'room-server', 'netplay', 'ui', 'online', 'app'].forEach(function (f) {
  var s = d.createElement('script');
  s.textContent = fs.readFileSync(path.join(dir, 'js', f + '.js'), 'utf8');
  d.head.appendChild(s);
});
d.dispatchEvent(new w.Event('DOMContentLoaded', { bubbles: true }));

function strip(html) {
  return String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

// villainId: archetype id. riverRank/riverSuit: river card. turnBet: hero's
// turn bet size. turnPot: pot before the turn bet. heroStack: hero's stack
// on the river (after paying the turn bet). riverPot: pot before the river
// shove. shove: villain's river bet total.
function setup(villainId, riverRank, riverSuit, turnBet, turnPot, heroStack, riverPot, shove, mode, liveExtra) {
  var s = d.createElement('script');
  var js = [
    'window.__riverArch = ARCHETYPES.filter(function (a) { return a.id === "' + villainId + '"; })[0];',
    'window.__riverTable = new PokerTable({ players: [',
    '  { name: "hero", isHero: true }, { name: "V", archetype: window.__riverArch },',
    '  { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }, { name: "I" }, { name: "J" }',
    '], sb: 5, bb: 10, startingStack: 935 });',
    'var t = window.__riverTable;',
    't.button = 0; t.street = "river"; t.currentBet = ' + shove + '; t.pot = ' + riverPot + ';',
    't.players[0].hole = [{ r: 4, s: 1 }, { r: 9, s: 0 }];',
    't.players[0].stack = ' + heroStack + '; t.players[0].bet = 0;',
    't.players[1].stack = 0; t.players[1].bet = ' + shove + ';',
    't.community = [{ r: 7, s: 1 }, { r: 4, s: 0 }, { r: 12, s: 1 }, { r: 4, s: 3 },',
    '  { r: ' + riverRank + ', s: ' + riverSuit + ' }];',
    'for (var i = ' + (liveExtra ? 3 : 2) + '; i < 8; i++) t.players[i].folded = true;'
  ].join('\n');
  s.textContent = js;
  d.head.appendChild(s);
  var t = w.__riverTable;
  w.__coachTestHooks.setTable(t);
  w.__coachTestHooks.setHandRec({ timeline: [
    { t: 'action', street: 'turn', player: 0, action: 'bet', bet: turnBet, pot: turnPot + turnBet },
    { t: 'action', street: 'turn', player: 1, action: 'call', bet: turnBet, pot: turnPot + turnBet * 2 },
    { t: 'action', street: 'river', player: 1, action: 'bet', bet: shove, pot: riverPot + shove }
  ] });
  w.__coachTestHooks.setDecisions([]);
  if (mode) w.__coachTestHooks.setGameMode(mode);
  var v = w.coachVerdict();
  w.__coachTestHooks.setGameMode('cash');
  return v;
}

setTimeout(function () {
  var fails = 0;
  function ok(c, m) { console.log((c ? 'ok' : 'FAIL') + ': ' + m); if (!c) fails++; }
  var H = w.__coachTestHooks;
  ok(!!H && typeof H.setTable === 'function', 'setTable hook exposed');

  var v1 = setup('nathan', 7, 2, 266, 355, 669, 887, 669);
  var t1 = strip(v1.html);
  console.log('  nathan 7-river says: ' + t1.slice(0, 300));
  ok(!v1.error, 'nathan 7-river verdict has no error' + (v1.error ? ' (' + v1.error + ')' : ''));
  ok(v1.advice === 'fold', 'nathan 7-river advice is fold (got ' + v1.advice + ')');
  ok(t1.indexOf('Fold') !== -1, 'nathan 7-river message says Fold');
  ok(t1.indexOf('big bet') !== -1, 'nathan 7-river message names the big turn call');
  ok(t1.indexOf('Seven') !== -1 && t1.indexOf('Four') !== -1 && t1.indexOf('Queen') !== -1,
    'nathan 7-river message names the narrowed range (Seven, Four, strong Queen)');
  ok(t1.indexOf('bluff') !== -1, 'nathan 7-river message names the non-bluffer profile');
  ok(t1.indexOf('97%') === -1, 'nathan 7-river message never quotes the vs-random 97%');
  ok(strip(v1.msg).length <= 420,
    'nathan 7-river veto message fits the 420-char tone budget (got ' + strip(v1.msg).length + ', v1.8.189)');

  var v2 = setup('alice', 7, 2, 266, 355, 669, 887, 669);
  console.log('  alice 7-river says: ' + strip(v2.html).slice(0, 120));
  ok(v2.advice === 'fold', 'alice 7-river advice is fold too, not nathan-hardcoded (got ' + v2.advice + ')');

  var v3 = setup('lag', 7, 2, 266, 355, 669, 887, 669);
  console.log('  lag 7-river says: ' + strip(v3.html).slice(0, 120));
  ok(v3.advice !== 'fold', 'lag 7-river advice is not fold (bluffer control, got ' + v3.advice + ')');

  var v4 = setup('nathan', 2, 0, 266, 355, 669, 887, 669);
  console.log('  nathan blank-river says: ' + strip(v4.html).slice(0, 200));
  ok(v4.advice !== 'fold', 'nathan blank-river advice is not fold (river did not improve his range, got ' + v4.advice + ')');
  ok(strip(v4.html).indexOf('33%') !== -1,
    'nathan blank-river message shows the narrowed 33% figure, not the tier figure (v1.8.141)');
  ok(strip(v4.html).indexOf('simulated 150') === -1,
    'nathan blank-river message uses the exact narrowed figure, not a simulation line (v1.8.141)');
  var vTourney = setup('nathan', 2, 0, 75, 100, 200, 250, 188, 'tourney');
  console.log('  tourney blank-river says: ' + strip(vTourney.html).slice(0, 220));
  ok(vTourney.advice === 'fold', 'tourney blank-river folds the marginal veto call (got ' + vTourney.advice + ', v1.8.151)');
  ok(strip(vTourney.html).indexOf('tournament') !== -1,
    'tourney blank-river message names the tournament reason (v1.8.151)');
  var vTourneyCash = setup('nathan', 2, 0, 75, 100, 200, 250, 188);
  console.log('  tourney cash control says: ' + strip(vTourneyCash.html).slice(0, 200));
  ok(vTourneyCash.advice === 'call' && strip(vTourneyCash.html).indexOf('33%') !== -1,
    'same small spot in cash still calls on the narrowed figure (got ' + vTourneyCash.advice + ', v1.8.151)');
  var v6 = setup('alice', 2, 0, 266, 355, 669, 887, 669);
  console.log('  alice blank-river says: ' + strip(v6.html).slice(0, 120));
  ok(v6.advice === 'call' && strip(v6.html).indexOf('33%') !== -1,
    'alice blank-river also calls on the narrowed figure, not nathan-hardcoded (got ' + v6.advice + ', v1.8.141)');
  function setupFacing(villainId, heroHole, board, nLive, potBefore, bet, timeline) {
    var s = d.createElement('script');
    var js = [
      'window.__fcArch = ARCHETYPES.filter(function (a) { return a.id === "' + villainId + '"; })[0];',
      'window.__fcTable = new PokerTable({ players: [',
      '  { name: "hero", isHero: true }, { name: "V", archetype: window.__fcArch },',
      '  { name: "B" }, { name: "C" },',
      '  { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }',
      '], sb: 5, bb: 10, startingStack: 3000 });',
      'var t = window.__fcTable;',
      't.button = 0; t.street = "turn"; t.currentBet = ' + bet + '; t.pot = ' + potBefore + ';',
      't.players[0].hole = ' + JSON.stringify(heroHole) + ';',
      't.players[0].stack = 2000; t.players[0].bet = 0;',
      't.players[1].stack = 2000; t.players[1].bet = ' + bet + ';',
      't.community = ' + JSON.stringify(board) + ';',
      'for (var i = ' + nLive + '; i < 8; i++) t.players[i].folded = true;'
    ].join('\n');
    s.textContent = js;
    d.head.appendChild(s);
    var t = w.__fcTable;
    w.__coachTestHooks.setTable(t);
    w.__coachTestHooks.setHandRec({ timeline: timeline || [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: bet, pot: potBefore + bet }
    ] });
    w.__coachTestHooks.setDecisions([]);
    return w.coachVerdict();
  }
  var flushBoard = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
  var pairFlush = [{ r: 2, s: 2 }, { r: 13, s: 2 }];
  var fdHu = setupFacing('lag', pairFlush, flushBoard, 2, 500, 400);
  console.log('  dilution heads-up says: ' + strip(fdHu.html).slice(0, 160));
  ok(fdHu.advice === 'call', 'dilution heads-up control calls (got ' + fdHu.advice + ', v1.8.141)');
  var fdMw = setupFacing('lag', pairFlush, flushBoard, 4, 500, 200);
  console.log('  dilution multiway says: ' + strip(fdMw.html).slice(0, 200));
  ok(fdMw.advice === 'call', 'dilution multiway calls under the true shared-runout sim (got ' + fdMw.advice + ', v1.8.148)');
  ok(strip(fdMw.html).indexOf('beating everyone still in') !== -1,
    'dilution multiway message says everyone still in must lose (v1.8.141)');
  ok(strip(fdMw.html).indexOf('small bets') !== -1,
    'dilution multiway message names the small slice (v1.8.373: the 0.4x bet is small, so the price is now the small slice of the shared-runout betting-range sim, not the lumped 24,000-sample multi sim — the sim is still the shared-runout one, "beating everyone still in")');
  var weakPair = [{ r: 2, s: 1 }, { r: 13, s: 0 }];
  var fdMwFold = setupFacing('lag', weakPair, [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }], 4, 500, 400);
  console.log('  dilution multiway weak-pair says: ' + strip(fdMwFold.html).slice(0, 200));
  ok(fdMwFold.advice === 'fold', 'dilution multiway weak pair still folds (got ' + fdMwFold.advice + ', v1.8.148)');
  ok(strip(fdMwFold.html).indexOf('beating everyone still in') !== -1,
    'dilution multiway weak-pair message says everyone still in must lose (v1.8.148)');
  var airHigh = [{ r: 14, s: 0 }, { r: 9, s: 1 }];
  var dryBoard = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
  var narrowedTimeline = [
    { t: 'action', street: 'flop', player: 2, action: 'bet', bet: 300, pot: 800 },
    { t: 'action', street: 'flop', player: 1, action: 'call' },
    { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 340, pot: 840 }
  ];
  var narrowed = setupFacing('lag', airHigh, dryBoard, 2, 500, 340, narrowedTimeline);
  console.log('  narrowed says: ' + strip(narrowed.html).slice(0, 220));
  ok(narrowed.advice === 'fold', 'called-big villain narrows to a strong range and folds air (got ' + narrowed.advice + ', v1.8.149)');
  ok(strip(narrowed.html).indexOf('called a big bet earlier') !== -1,
    'narrowed message names the earlier big call (v1.8.149)');
  var fdBoard382 = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
  var nonNutFd = [{ r: 9, s: 2 }, { r: 3, s: 2 }];
  var narrowedFdRock = setupFacing('rock', nonNutFd, fdBoard382, 2, 500, 340, narrowedTimeline);
  console.log('  narrowed-fd-rock says: ' + strip(narrowedFdRock.html).slice(0, 220));
  ok(narrowedFdRock.advice === 'call' && strip(narrowedFdRock.html).indexOf('34%') !== -1,
    'non-nut flush draw vs a narrowed tight villain calls quoting 34%: the fallback price carries huDrawNet like every slice price, not the full reverse-implied-odds debit the forward sim refuted (was a fold at 24%, v1.8.382)');
  var narrowedFdLag = setupFacing('lag', nonNutFd, fdBoard382, 2, 500, 340, narrowedTimeline);
  ok(narrowedFdLag.advice === 'call' && strip(narrowedFdLag.html).indexOf('34%') !== -1,
    'same draw vs a narrowed loose villain still calls quoting 34% — no debit there before or after (control, v1.8.382)');
  var narrowedGutRock = setupFacing('rock', [{ r: 9, s: 0 }, { r: 8, s: 0 }],
    [{ r: 12, s: 2 }, { r: 11, s: 1 }, { r: 7, s: 3 }, { r: 2, s: 0 }], 2, 500, 340, narrowedTimeline);
  console.log('  narrowed-gut-rock says: ' + strip(narrowedGutRock.html).slice(0, 220));
  ok(narrowedGutRock.advice === 'fold' && strip(narrowedGutRock.html).indexOf('15%') !== -1 &&
     strip(narrowedGutRock.html).indexOf('even hitting might not win') === -1,
    'gutshot vs a narrowed tight villain folds quoting 15% (half credit, no debit — was 10% with the trap clause; the clause now fires only where the debit stays in the price, v1.8.382)');
  var airTop = [{ r: 14, s: 0 }, { r: 13, s: 1 }];
  var airCap = setupFacing('nathan', airTop, dryBoard, 2, 500, 150);
  console.log('  air-cap says: ' + strip(airCap.html).slice(0, 220));
  ok(airCap.advice === 'fold', 'air vs a near-never bluffer folds at a real price (got ' + airCap.advice + ', v1.8.167)');
  ok(strip(airCap.html).indexOf('mostly made hands') !== -1,
    'air message prices the betting range, not the bluff rate (v1.8.167, v1.8.265)');
  var airCall = setupFacing('nathan', airTop, dryBoard, 2, 500, 25);
  console.log('  air-call says: ' + strip(airCall.html).slice(0, 220));
  ok(airCall.advice === 'call', 'same air calls at a tiny price — overcard equity beats the price (got ' + airCall.advice + ', v1.8.167)');
  ok(strip(airCall.html).indexOf('mostly made hands') !== -1,
    'air call message prices the betting range (v1.8.167, v1.8.265)');
  var pairedDrawBoard = [{ r: 12, s: 2 }, { r: 12, s: 1 }, { r: 7, s: 2 }, { r: 5, s: 3 }];
  var nutDraw = [{ r: 14, s: 2 }, { r: 2, s: 2 }];
  var pairedDraw = setupFacing('rock', nutDraw, pairedDrawBoard, 4, 500, 350);
  console.log('  paired-draw says: ' + strip(pairedDraw.html).slice(0, 220));
  ok(pairedDraw.advice === 'fold', 'nut draw on a paired board vs tight folds with full-house risk priced in (got ' + pairedDraw.advice + ', v1.8.152)');
  ok(strip(pairedDraw.html).indexOf('only win when') === -1,
    'paired draw is not misclassified as air (no bluff-catch cap clause, v1.8.152)');
  ok(strip(pairedDraw.html).indexOf('beating everyone still in') !== -1,
    'paired draw is simulated multiway like a real draw (v1.8.152)');
  var unpairedDrawBoard = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 3, s: 0 }, { r: 5, s: 3 }];
  // Control price is 200, not 350: at 350 the multiway diluted equity of
  // the draw (31-40%) sits ~2 points above the 29% price and the spot
  // flips to fold ~1 run in 20 on 300-sim noise (flaked on CI, v1.8.182).
  // At 200 the price is 22% and the call clears it by ~8 points.
  var pairedDrawControl = setupFacing('rock', nutDraw, unpairedDrawBoard, 4, 500, 200);
  console.log('  paired-draw control says: ' + strip(pairedDrawControl.html).slice(0, 200));
  // Re-decided to a call in v1.8.378: the 0.4x bet is small, so the coach
  // quotes the small-slice multiway price — raw 24.9% (small-slice
  // truth 25.7%, hidden_files/373-nutdraw-small-truth.log) against a
  // 22.2% need. The v1.8.373 fold priced it at raw minus the 5-point
  // draw realization discount (19.9%), but the forward sim
  // (hidden_files/377-implied-odds-probe2.log) proves draws earn
  // later-street value: a nut draw vs the Rock earns +5.9 heads-up, and
  // multiway the pot is bigger with more payers, so the earned value is
  // at least that. The unified price adds the +10 implied-odds credit
  // (nut draw on an unpaired board, so the reverse-implied-odds debit
  // is 0) net of the discount: 24.9 + 10 - 5 = 29.9%, quoted 30% —
  // within 2 points of the estimated realized 31.6% (25.7 + 5.9) — and
  // the call clears the 22.2% need by ~8 points.
  ok(pairedDrawControl.advice === 'call', 'same nut draw on an unpaired board now calls (got ' + pairedDrawControl.advice + ', v1.8.152 re-decided v1.8.373 to a fold, re-decided v1.8.378 to a call: realized ~30% vs a 22.2% need)');
  var airCapControl = setupFacing('lag', airTop, dryBoard, 2, 500, 50);
  console.log('  air-cap control says: ' + strip(airCapControl.html).slice(0, 200));
  ok(airCapControl.advice === 'call', 'same air spot vs a bluffer still calls (got ' + airCapControl.advice + ', v1.8.150)');
  // The old call here was the bluff-rate blend, not a real price (v1.8.265):
  // the blend priced ace-high air against the LAG's wide range and called,
  // but its true equity vs the LAG's betting range is 4.1% at a 29% price
  // (EV -292), so the control folds now. The narrowed spot above still
  // folds too — the distinction v1.8.149 pins is the message, not the action.
  var narrowedControl = setupFacing('lag', airHigh, dryBoard, 2, 500, 340);
  console.log('  narrowed control says: ' + strip(narrowedControl.html).slice(0, 200));
  ok(narrowedControl.advice === 'fold', 'same spot without the earlier big call folds too — the old call was the blend pricing air at ~26% against a 4.1% true equity (got ' + narrowedControl.advice + ', v1.8.149, v1.8.265)');
  var secondPair = [{ r: 7, s: 0 }, { r: 13, s: 1 }];
  var ar = setupFacing('lag', secondPair, dryBoard, 2, 500, 200);
  console.log('  archetype-range says: ' + strip(ar.html).slice(0, 200));
  ok(strip(ar.html).indexOf('against the small bets V makes on the turn') !== -1,
    'archetype-range message names the betting range he plays — second pair is priced vs the betting range off the river now, not the tier range (v1.8.141, v1.8.272, v1.8.275); v1.8.360: the 0.4x bet is small, so the message names the small slice of that range (20% vs a 22% need, a fold)');
  ok(strip(ar.html).indexOf('random hands') === -1,
    'archetype-range message never falls back to random hands (v1.8.141)');

  // v1.8.314: this spot used to call on the tier price — the small full
  // house is strong vs Nathan's whole range. Priced vs his river betting
  // range it wins only ~15% (he bets the river only with ms > 0.78: a 7,
  // a 4, or a strong Queen all beat it) against a 34% need, so the coach
  // folds on the math now. The half-pot turn call still does not narrow:
  // the fold carries no veto language — the veto never fires here.
  var v5 = setup('nathan', 7, 2, 178, 355, 757, 711, 757);
  console.log('  nathan small-turn-bet says: ' + strip(v5.html).slice(0, 120));
  ok(v5.advice === 'fold', 'nathan small-turn-bet advice is fold on the priced math (got ' + v5.advice + ')');
  ok(strip(v5.html).indexOf('You win about 15%') !== -1,
    'nathan small-turn-bet quotes the 15% betting-range price, not the tier price');
  ok(strip(v5.html).indexOf('called a big bet earlier') === -1,
    'nathan small-turn-bet fold is the priced math, not the veto (half-pot call does not narrow)');

  function setupBypass(villainId, heroHole, board, street, potBefore, bet, heroStack) {
    var s = d.createElement('script');
    var js = [
      'window.__byArch = ARCHETYPES.filter(function (a) { return a.id === "' + villainId + '"; })[0];',
      'window.__byTable = new PokerTable({ players: [',
      '  { name: "hero", isHero: true }, { name: "V", archetype: window.__byArch },',
      '  { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }, { name: "I" }, { name: "J" }',
      '], sb: 5, bb: 10, startingStack: 3000 });',
      'var t = window.__byTable;',
      't.button = 0; t.street = "' + street + '"; t.currentBet = ' + bet + '; t.pot = ' + potBefore + ';',
      't.players[0].hole = ' + JSON.stringify(heroHole) + ';',
      't.players[0].stack = ' + heroStack + '; t.players[0].bet = 0;',
      't.players[1].stack = ' + heroStack + '; t.players[1].bet = ' + bet + ';',
      't.community = ' + JSON.stringify(board) + ';',
      'for (var i = 2; i < 8; i++) t.players[i].folded = true;'
    ].join('\n');
    s.textContent = js;
    d.head.appendChild(s);
    var t = w.__byTable;
    w.__coachTestHooks.setTable(t);
    w.__coachTestHooks.setHandRec({ timeline: [
      { t: 'action', street: street, player: 1, action: 'bet', bet: bet, pot: potBefore + bet }
    ] });
    w.__coachTestHooks.setDecisions([]);
    return w.coachVerdict();
  }
  var q725 = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
  var q7259 = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }, { r: 9, s: 1 }];
  var kk = [{ r: 13, s: 1 }, { r: 13, s: 0 }];
  var qk = [{ r: 12, s: 1 }, { r: 13, s: 0 }];
  var b1 = setupBypass('rock', kk, q725, 'turn', 500, 1000, 1200);
  console.log('  bypass overbet says: ' + strip(b1.html).slice(0, 160));
  ok(b1.advice === 'fold', 'committed overpair vs tight overbet folds, bypass no longer overrides (got ' + b1.advice + ', v1.8.140)');
  ok(strip(b1.html).indexOf('almost always the nuts') !== -1,
    'tight-overbet fold message names the nuts (v1.8.140)');
  var b2 = setupBypass('rock', kk, q725, 'turn', 500, 250, 600);
  console.log('  bypass control says: ' + strip(b2.html).slice(0, 160));
  ok(b2.advice === 'call', 'genuine short-SPR overpair vs normal bet still bypass-calls (got ' + b2.advice + ', v1.8.140)');
  ok(strip(b2.html).indexOf('almost nothing') !== -1,
    'bypass control keeps the plain-language commit message (v1.8.140)');
  var b3 = setupBypass('lag', kk, q725, 'turn', 500, 900, 1120);
  console.log('  bypass size-guard says: ' + strip(b3.html).slice(0, 160));
  ok(b3.advice === 'call' && strip(b3.html).indexOf('Pot odds:') !== -1 &&
    strip(b3.html).indexOf('almost nothing') === -1,
    'oversized call (toCall > 1/2 pot) goes through the math, not the bypass (got ' + b3.advice + ', v1.8.140)');
  var b4 = setupBypass('rock', qk, q725, 'turn', 500, 600, 880);
  console.log('  bypass toppair-polar says: ' + strip(b4.html).slice(0, 160));
  ok(b4.advice === 'call' && strip(b4.html).indexOf('Pot odds:') !== -1 &&
    strip(b4.html).indexOf('almost nothing') === -1,
    'toppair vs polarized tight range goes through the math, not the bypass (got ' + b4.advice + ', v1.8.140)');
  var b5 = setupBypass('lag', kk, q7259, 'river', 1000, 600, 2400);
  console.log('  bypass river-SPR says: ' + strip(b5.html).slice(0, 160));
  ok(b5.advice === 'call' && strip(b5.html).indexOf('Pot odds:') !== -1 &&
    strip(b5.html).indexOf('almost nothing') === -1,
    'river SPR 1.5 overpair goes through the math, not the bypass (got ' + b5.advice + ', v1.8.140)');

  var sN = setupBypass('nathan', kk, q725, 'turn', 500, 200, 2000);
  console.log('  trapper small-bet says: ' + strip(sN.html).slice(0, 160));
  ok(sN.advice !== 'raise', 'small bet from a passive trapper is not raised into (got ' + sN.advice + ', v1.8.146)');
  ok(strip(sN.html).indexOf('tiny bet') === -1,
    'trapper small-bet message never calls it a tiny bet to attack (v1.8.146)');
  var sL = setupBypass('lag', kk, q725, 'turn', 500, 200, 2000);
  console.log('  lag small-bet says: ' + strip(sL.html).slice(0, 160));
  ok(sL.advice === 'raise' && strip(sL.html).indexOf('tiny bet') !== -1,
    'small bet from an aggressive player is still raised (got ' + sL.advice + ', v1.8.146)');

  var eq = require('../js/equity.js');
  ok(typeof eq.estimateEquityVsMadePool === 'function', 'estimateEquityVsMadePool exported');
  var hero = [{ r: 4, s: 1 }, { r: 9, s: 0 }];
  var board7 = [{ r: 7, s: 1 }, { r: 4, s: 0 }, { r: 12, s: 1 }, { r: 4, s: 3 }, { r: 7, s: 2 }];
  var board2 = [{ r: 7, s: 1 }, { r: 4, s: 0 }, { r: 12, s: 1 }, { r: 4, s: 3 }, { r: 2, s: 0 }];
  var eq7 = eq.estimateEquityVsMadePool(hero, board7, 3);
  var eq2 = eq.estimateEquityVsMadePool(hero, board2, 3);
  console.log('  narrowed-pool equity: 7-river ' + eq7 + ', blank-river ' + eq2);
  ok(eq7 != null && eq7 < 0.30, '7-river narrowed equity is below 30% (got ' + eq7 + ')');
  ok(eq2 != null && eq2 > 0.30, 'blank-river narrowed equity is above the 30% call threshold (got ' + eq2 + ' — just above it, which is why the blank-river coach calls)');
  ok(eq2 > eq7, 'river 7 lowers narrowed equity vs a blank river');

  var vMulti = setup('nathan', 2, 0, 266, 355, 669, 887, 669, null, true);
  console.log('  nathan blank-river multiway says: ' + strip(vMulti.html).slice(0, 220));
  ok(vMulti.advice === 'call', 'nathan blank-river CALLS multiway: only the bettor is narrowed to made hands — the other player still in holds a random hand, so trips 4s win about 33% against the mixed pool vs a 30% need (got ' + vMulti.advice + ', v1.8.336 — the old all-made pool priced it 0% and folded)');
  ok(strip(vMulti.html).indexOf('beating everyone still in') !== -1,
    'multiway veto message names the beat-everyone requirement (v1.8.157)');
  var eqMulti = eq.estimateEquityVsMadePoolMulti(hero, board2, 3, 2);
  console.log('  multiway narrowed equity: ' + eqMulti);
  ok(eqMulti != null && eqMulti < eq2,
    'multiway made-pool equity is below the heads-up figure (got ' + eqMulti + ' vs ' + eq2 + ')');
  var eqMixed = eq.estimateEquityVsMadePoolMixed(hero, board2, 3, 2);
  var eqMixedExact = eq.estimateEquityVsMadePoolMixedExact(hero, board2, 3);
  console.log('  multiway mixed equity: seeded ' + eqMixed + ', exact ' + eqMixedExact);
  ok(eqMixed != null && eqMixed > eqMulti && eqMixed < eq2 + 0.01,
    'multiway mixed equity sits between the all-made floor and the heads-up figure (got ' + eqMixed + ' vs ' + eqMulti + ' and ' + eq2 + ')');
  ok(eqMixedExact != null && Math.abs(eqMixedExact - eqMixed) < 0.01,
    'the exact mixed enumeration agrees with the seeded sampler within a point (got ' + eqMixedExact + ' vs ' + eqMixed + ')');
  ok(eqMixedExact != null && eqMixedExact > 0.30,
    'the mixed pool clears the 30% call line on the blank river (got ' + eqMixedExact + ')');

  console.log(fails === 0 ? 'COACH RIVER TRAP TEST PASSED' : 'COACH RIVER TRAP TEST FAILED (' + fails + ')');
  process.exit(fails ? 1 : 0);
}, 800);
