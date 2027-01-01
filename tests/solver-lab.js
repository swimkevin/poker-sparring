// Solver lab: a headless harness that keeps the coach honest the way a
// solver would — by replaying a library of diagnostic spots, comparing
// the coach's recommended action against the alternatives on EV, and
// failing on clearly losing advice. The library covers both Kevin hands
// plus the regression spot for every coach fix since, so a later change
// that re-breaks an earlier fix fails the lab instead of shipping.
//
// Run: npm run solver-lab
// Runtime: minutes, not seconds — 600+ spots through the real coach
// in jsdom measured ~3-4 minutes locally at v1.8.442. Still far
// faster than the full coach-eval simulation, so the daily loop runs
// it before and after each version's edits, and CI runs it as its
// own job alongside ESLint.
// Failure definition:
//   - any diagnostic spot where the coach's action differs from the
//     known-correct action -> FAIL (a clearly losing recommendation);
//   - any leading bet above 1.5x pot outside short stack-to-pot
//     and short-stack spots -> FAIL (the guardrail);
//   - any gross-checked facing spot where a seeded shared-runout
//     simulation disagrees with the coach's action by more than the
//     tolerance for its price model -> FAIL (a gross error, not noise);
//     the tolerance is 10 points when the coach prices the spot off
//     the betting range or the raise range (the gross equity is
//     recomputed with the same model), 20 points otherwise (the
//     tier-range model, which is the wrong range for a betting-range
//     price and runs 10-20 points high — v1.8.302; for a villain raise
//     it is the wrong range too, and fails outright on a second-pair
//     fold — v1.8.305); spots whose decision rests on the big-slice
//     price carry grossBig instead and are recomputed with the big-range
//     estimator at the same 10-point line (v1.8.346 — the all-bet model
//     would false-fail a correct big-bet fold, since it prices the small
//     bets too); on flop/turn boards the postflop big-range estimator is
//     used instead (v1.8.357), and the price keeps the 5-point draw
//     realization discount the coach applies, so a draw spot's gross
//     price is the realized one, matching the coach's quote; spots whose
//     decision rests on the small-slice price carry grossSmall instead
//     and are recomputed with the small-range estimator at the same line
//     (v1.8.360 — the all-bet model would false-flag a correct small-bet
//     fold, since it prices the big bets too; on 5-card boards the river
//     small-range estimator is used instead, v1.8.362);
//   - any river spot where exact enumeration says calling loses money
//     and the coach calls anyway -> FAIL, with the EV loss reported.
// Honesty note: river spots with a made-hand pool get EXACT equity
// (full enumeration, no Monte Carlo noise), so their EV verdicts are
// exact. Other facing spots report the coach's own Monte Carlo
// figure as coach-implied EV for the leak report only — the lab does
// not fail on small Monte Carlo EV differences, because simulation
// noise would make that flaky, but a 10-point gross disagreement on a
// seeded betting-range simulation fails, since no plausible noise
// explains it (the coach's own price tracks the betting-range gross
// figure within 5.4 points on every gross-checked generic spot, probe
// gross-model-probe.log, within 0.5 points on every gross-checked
// custom spot, probe custom-gross-all-probe.log, and within 0.4 points
// on every gross-checked villain-raise spot, probe raise-gross-probe.log
// — the 10-point line leaves ~4.6 points of headroom; the tier model
// keeps its 20-point line because it is the wrong range for a
// betting-range price).
// Leading spots are checked against guardrail
// invariants rather than fake-precision EV: there is no single
// "correct" bet size, only sizes that are clearly too big.
// The lab is intentionally NOT part of the npm test chain: CI runs
// it as a separate eval job, and the daily loop gates on it before
// and after each version's edits. See docs/EVAL.md.
'use strict';
var path = require('path');
var fs = require('fs');
var jsdom = require('jsdom');
var JSDOM = jsdom.JSDOM;
var dir = path.join(__dirname, '..');
var EQ = require('../js/equity.js');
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
function tableScript(varName, players, street, currentBet, pot, heroHole, heroStack, villainStack, board, nLive, button, heroBet) {
  var lines = [
    'window.' + varName + ' = new PokerTable({ players: [',
    '  { name: "hero", isHero: true }, ' + players,
    '], sb: 5, bb: 10, startingStack: 3000 });',
    'var t = window.' + varName + ';',
    't.button = ' + (button == null ? 0 : button) + '; t.sbIdx = ' + (((button == null ? 0 : button) + 1) % 8) + '; t.bbIdx = ' + (((button == null ? 0 : button) + 2) % 8) + '; t.street = "' + street + '"; t.currentBet = ' + currentBet + '; t.pot = ' + pot + ';',
    't.players[0].hole = ' + JSON.stringify(heroHole) + ';',
    't.players[0].stack = ' + heroStack + '; t.players[0].bet = ' + (heroBet || 0) + '; t.players[0].totalBet = ' + (heroBet || 0) + ';',
    't.players[1].stack = ' + villainStack + '; t.players[1].bet = ' + currentBet + '; t.players[1].totalBet = ' + currentBet + ';',
    't.community = ' + JSON.stringify(board) + ';',
    'for (var i = ' + nLive + '; i < 8; i++) t.players[i].folded = true;'
  ];
  return lines.join('\n');
}
function runSpot(spot) {
  var s = d.createElement('script');
  var arch = spot.villain
    ? 'ARCHETYPES.filter(function (a) { return a.id === "' + spot.villain + '"; })[0]'
    : 'null';
  var players = spot.villainSeat === 2
    ? '{ name: "S" }, { name: "V", archetype: ' + arch + ' }, { name: "C" },' +
      ' { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }'
    : '{ name: "V", archetype: ' + arch + ' }, { name: "B" }, { name: "C" },' +
      ' { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }';
  s.textContent = tableScript('__labTable', players, spot.street, spot.bet || 0,
    spot.potBefore, spot.hero, spot.heroStack, spot.villainStack === undefined ? spot.heroStack : spot.villainStack,
    spot.board, spot.nLive || 2, spot.button, spot.heroBet);
  d.head.appendChild(s);
  var t = w.__labTable;
  if (spot.seatArchetypes) Object.keys(spot.seatArchetypes).forEach(function (seat) {
    t.players[seat].archetype = w.ARCHETYPES.filter(function (a) {
      return a.id === spot.seatArchetypes[seat];
    })[0];
  });
  if (spot.villainSeat === 2) {
    t.players[1].bet = spot.callerBet || 0; t.players[1].totalBet = spot.callerBet || 0;
    t.players[1].stack = 2000;
    t.players[2].bet = spot.bet || 0; t.players[2].totalBet = spot.bet || 0;
    t.players[2].stack = spot.villainStack === undefined ? spot.heroStack : spot.villainStack;
  } else if (spot.thirdBet) { t.players[2].bet = spot.thirdBet; t.players[2].totalBet = spot.thirdBet; }
  var sawAggro = false;
  (spot.timeline || []).forEach(function (te) {
    if (te.street !== spot.street) return;
    if (te.action === 'bet' || te.action === 'raise') sawAggro = true;
    else if (te.action === 'call' && sawAggro && te.player !== 0)
      t.players[te.player].bet = te.bet || spot.bet || 0; t.players[te.player].totalBet = te.bet || spot.bet || 0;
  });
  w.__coachTestHooks.setTable(t);
  w.__coachTestHooks.setHandRec({ timeline: spot.timeline || [] });
  w.__coachTestHooks.setDecisions([]);
  if (spot.mode) w.__coachTestHooks.setGameMode(spot.mode);
  var v = w.coachVerdict();
  w.__coachTestHooks.setGameMode('cash');
  return v;
}
function sizeOf(msg) {
  var m = /pot \(([\d,]+)\)/.exec(msg) || /All-in \(([\d,]+)\)/.exec(msg);
  return m ? parseInt(m[1].replace(/,/g, ''), 10) : null;
}
function pctOf(msg) {
  var m = /You win about (\d+)%/.exec(msg) || /wins about (\d+)%/.exec(msg);
  return m ? parseInt(m[1], 10) / 100 : null;
}
function countCallersAheadSpot(spot) {
  var n = 0, sawAggro = false, seen = {};
  (spot.timeline || []).forEach(function (te) {
    if (te.street !== spot.street) return;
    if (te.action === 'bet' || te.action === 'raise') sawAggro = true;
    else if (te.action === 'call' && sawAggro && te.player !== 0 && !seen[te.player]) {
      seen[te.player] = true; n++;
    }
  });
  return n;
}
function priorActionsSpot(spot) {
  var vIdx = spot.villainSeat || 1, out = [];
  ['flop', 'turn'].forEach(function (streetName) {
    var nCards = streetName === 'flop' ? 3 : 4;
    if (!(nCards < (spot.board || []).length)) return;
    var seenAggro = false, candidate = null, spoiled = false;
    (spot.timeline || []).forEach(function (t) {
      if (t.t !== 'action' || t.street !== streetName) return;
      if (t.player === vIdx) {
        if (!candidate && !seenAggro && (t.action === 'bet' || t.action === 'check')) {
          candidate = { n: nCards, a: t.action };
          if (t.action === 'bet' && t.bet > 0 && t.pot > t.bet) {
            var priorRatio = t.bet / (t.pot - t.bet);
            candidate.size = priorRatio < 0.7 ? 'small' : priorRatio <= 1.0 ? 'big' : 'over';
            var priorArch = (w.ARCHETYPES || []).filter(function (a) { return a.id === spot.villain; })[0];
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
function checkedFirstSpot(spot) {
  var vIdx = spot.villainSeat || 1, checkAt = -1, facedAt = -1;
  (spot.timeline || []).forEach(function (t, ti) {
    if (t.t !== 'action' || t.street !== spot.street) return;
    if (t.player === vIdx && t.action === 'check' && checkAt < 0) checkAt = ti;
    if (t.player !== vIdx && (t.action === 'bet' || t.action === 'raise') && facedAt < 0) facedAt = ti;
  });
  return checkAt >= 0 && facedAt > checkAt;
}
function callAheadTotal(spot) {
  var total = 0, sawAggro = false;
  (spot.timeline || []).forEach(function (te) {
    if (te.street !== spot.street) return;
    if (te.action === 'bet' || te.action === 'raise') sawAggro = true;
    else if (te.action === 'call' && sawAggro && te.player !== 0) total += te.bet || 0;
  });
  return total;
}
function seededGrossEq(spot) {
  var h = 0;
  for (var i = 0; i < spot.name.length; i++) h = (h * 31 + spot.name.charCodeAt(i)) % 2147483647;
  var rnd = EQ.seededRnd(h || 1);
  var arch = spot.villain
    ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
    : null;
  if (spot.grossWhich === 'fourBet' && arch)
    return EQ.estimateEquityVsFourBetRange(spot.hero, arch.aggression, arch.threeBetTier, arch.id);
  var pfRaises = (spot.timeline || []).filter(function (t) {
    return t.street === 'preflop' && (t.action === 'raise' || t.action === 'bet');
  }).length;
  if (spot.grossWhich === 'push' && arch) {
    var pushEq = EQ.estimateEquityVsPushRange(spot.hero, spot.pushTier);
    if (pushEq != null) return pushEq;
  }
  if (spot.grossWhich === 'preflopRanges' && arch && spot.rangeDescs) {
    var prEq = EQ.estimateEquityVsPreflopRanges(spot.hero, spot.rangeDescs,
      428000 + (spot.rangeDescs.length - 1) * 977 + arch.id.length);
    if (prEq != null) return prEq;
  }
  if (spot.grossWhich === 'openCallers' && arch && spot.callerInfo) {
    var ocEq = EQ.estimateEquityVsOpenAndCallers(spot.hero, {
      openTier: arch.openTier, openTierLate: arch.openTierLate, limp: arch.limp,
      villainId: arch.id, late: !!spot.openLate, nJustCalled: spot.limpers || 0
    }, spot.callerInfo);
    if (ocEq != null) return ocEq;
  }
  if (spot.grossWhich === 'open' && arch) {
    var openEq = EQ.estimateEquityVsOpenRange(spot.hero, arch.openTier, arch.openTierLate,
      arch.limp, arch.id, !!spot.openLate, spot.limpers || 0);
    if (openEq != null) return openEq;
  }
  if (spot.grossWhich === 'threeBet' && arch && pfRaises >= 2) {
    var threeEq = EQ.estimateEquityVsThreeBetRange(spot.hero, arch.aggression, arch.threeBetTier, arch.id);
    if (threeEq != null) return threeEq;
  }
  var tier = spot.grossWhich === 'amoghShove' ? 1 : ((arch && (spot.grossWhich === 'threeBet' ? arch.threeBetTier : arch.openTier)) || 3);
  var tiers = [];
  if (spot.kind === 'facing-preflop') {
    tiers = [tier];
    for (var j = 0; j < countCallersAheadSpot(spot); j++) tiers.push(4);
  } else {
    var callersAhead = countCallersAheadSpot(spot);
    for (var o = 0; o < (spot.nLive || 2) - 1; o++)
      tiers.push(o === 0 ? tier : (o <= callersAhead ? 3 : 0));
  }
  var realRandom = Math.random;
  Math.random = rnd;
  var eq;
  try {
    eq = EQ.estimateEquityVsRanges(spot.hero, spot.board, tiers, 1000);
  } finally {
    Math.random = realRandom;
  }
  return eq;
}
function isNarrowedSpot(spot) {
  var lastBet = {}, large = {}, called = false;
  (spot.timeline || []).forEach(function (t) {
    if (t.t !== 'action') return;
    if (t.street === 'preflop' || t.street === spot.street) return;
    if (t.action === 'bet' || t.action === 'raise') {
      var key = t.player + '|' + t.street;
      var prev = lastBet[key] || 0;
      var added = (t.bet || 0) - prev;
      var potBefore = (t.pot || 0) - added;
      if (added > 0 && potBefore > 0 && added / potBefore >= 0.6) large[t.street] = true;
      lastBet[key] = t.bet || 0;
    } else if (t.action === 'call' && t.player === 1 && large[t.street]) called = true;
  });
  return called;
}
function grossCheckSpot(spot, msg, v, needF, problems) {
  if (spot.grossShove) {
    var archSh = spot.villain
      ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
      : null;
    if (!archSh) return 'no shove-range model (no villain)';
    var shoveEq = spot.board.length >= 5
      ? EQ.estimateEquityVsBettingRangeCustomShove(spot.hero, spot.board, archSh.id, archSh.aggression, archSh.bluff, priorActionsSpot(spot))
      : EQ.estimateEquityVsBettingRangeCustomShovePostflop(spot.hero, spot.board, archSh.id, archSh.aggression, archSh.bluff, priorActionsSpot(spot));
    if (shoveEq == null) return 'shove-range model empty';
    shoveEq = Math.max(0, shoveEq - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && shoveEq < needF - 0.10)
      problems.push('gross EV failure: shove-range seeded eq ' + (shoveEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && shoveEq > needF + 0.10)
      problems.push('gross EV failure: shove-range seeded eq ' + (shoveEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (shoveEq * 100).toFixed(1) + '% (shove range)';
  }
  if (spot.grossRaiseShoveShortMulti) {
    var archSSM = w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0];
    var heroBetSSM = spot.facedBet || spot.heroBet || 0;
    var heroPotSSM = spot.facedPot || ((spot.potBefore || 0) + heroBetSSM);
    var needVSSM = heroBetSSM / (heroPotSSM + heroBetSSM);
    var vTotalSSM = (spot.villainStack === undefined ? spot.heroStack : spot.villainStack) + (spot.bet || 0);
    var tiersSSM = [];
    var callersAheadSSM = countCallersAheadSpot(spot);
    for (var oSSM = 1; oSSM < Math.min(3, (spot.nLive || 2) - 1); oSSM++)
      tiersSSM.push(oSSM <= callersAheadSSM ? 3 : 0);
    var shoveEqSSM = ['alice', 'amogh', 'donald', 'nathan', 'rohan'].indexOf(archSSM.id) !== -1
      ? EQ.estimateEquityVsRaiseShoveShortCustomMulti(spot.hero, spot.board, archSSM.id,
        archSSM.aggression, archSSM.bluff, archSSM.stubborn, needVSSM, tiersSSM,
        vTotalSSM > 0 ? heroBetSSM / vTotalSSM : 0, !!archSSM.friendly,
        (spot.bet || 0) / (heroPotSSM + heroBetSSM), checkedFirstSpot(spot))
      : EQ.estimateEquityVsRaiseShoveShortMulti(spot.hero, spot.board,
        archSSM.aggression, archSSM.bluff, archSSM.stubborn, needVSSM, archSSM.id === 'station', tiersSSM,
        vTotalSSM > 0 ? heroBetSSM / vTotalSSM : 0, !!archSSM.friendly,
        (spot.bet || 0) / (heroPotSSM + heroBetSSM), checkedFirstSpot(spot));
    if (shoveEqSSM == null) return 'raise-shove-short-multi model empty';
    shoveEqSSM = Math.max(0, shoveEqSSM - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && shoveEqSSM < needF - 0.10)
      problems.push('gross EV failure: raise-shove-short-multi seeded eq ' + (shoveEqSSM * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && shoveEqSSM > needF + 0.10)
      problems.push('gross EV failure: raise-shove-short-multi seeded eq ' + (shoveEqSSM * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (shoveEqSSM * 100).toFixed(1) + '% (raise-shove-short-multi range)';
  }
  if (spot.grossRaiseShoveShort) {
    var archSS = w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0];
    var heroBetSS = spot.heroBet || 0;
    var heroPotSS = (spot.potBefore || 0) + heroBetSS;
    var needVSS = heroBetSS / (heroPotSS + heroBetSS);
    var vTotalSS = (spot.villainStack === undefined ? spot.heroStack : spot.villainStack) + (spot.bet || 0);
    var shoveEqSS = ['alice', 'amogh', 'donald', 'nathan', 'rohan'].indexOf(archSS.id) !== -1
      ? EQ.estimateEquityVsRaiseShoveShortCustom(spot.hero, spot.board, archSS.id,
        archSS.aggression, archSS.bluff, archSS.stubborn, needVSS,
        vTotalSS > 0 ? heroBetSS / vTotalSS : 0, !!archSS.friendly,
        (spot.bet || 0) / (heroPotSS + heroBetSS), checkedFirstSpot(spot))
      : EQ.estimateEquityVsRaiseShoveShort(spot.hero, spot.board,
        archSS.aggression, archSS.bluff, archSS.stubborn, needVSS, archSS.id === 'station',
        vTotalSS > 0 ? heroBetSS / vTotalSS : 0, !!archSS.friendly,
        (spot.bet || 0) / (heroPotSS + heroBetSS), checkedFirstSpot(spot));
    if (shoveEqSS == null) return 'raise-shove-short model empty';
    shoveEqSS = Math.max(0, shoveEqSS - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && shoveEqSS < needF - 0.10)
      problems.push('gross EV failure: raise-shove-short seeded eq ' + (shoveEqSS * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && shoveEqSS > needF + 0.10)
      problems.push('gross EV failure: raise-shove-short seeded eq ' + (shoveEqSS * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (shoveEqSS * 100).toFixed(1) + '% (raise-shove-short range)';
  }
  if (spot.grossRaiseMulti) {
    var archRM = spot.villain
      ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
      : null;
    if (!archRM) return 'no raise-multi-range model (no villain)';
    var aggrRM = (typeof archRM.aggression === 'number') ? archRM.aggression : 0.5;
    var bluffRM = EQ.villainBluffy(archRM);
    var stubbornRM = (typeof archRM.stubborn === 'number') ? archRM.stubborn : 0.5;
    var heroBetRM = spot.facedBet || spot.heroBet || 0;
    var heroPotRM = spot.facedPot || (spot.potBefore + heroBetRM);
    (spot.timeline || []).forEach(function (t) {
      if (t.t === 'action' && t.street === spot.street && t.player === 0 &&
          (t.action === 'bet' || t.action === 'raise') && t.pot) heroPotRM = t.pot;
    });
    var needVRM = heroBetRM / (heroPotRM + heroBetRM);
    var vTotalRM = (spot.villainStack === undefined ? spot.heroStack : spot.villainStack) + (spot.bet || 0);
    var tiersRM = [];
    var callersAheadRM = countCallersAheadSpot(spot);
    for (var oRM = 1; oRM < Math.min(3, (spot.nLive || 2) - 1); oRM++)
      tiersRM.push(oRM <= callersAheadRM ? 3 : 0);
    var raiseMultiEq = ['alice', 'amogh', 'donald', 'nathan', 'rohan'].indexOf(archRM.id) !== -1
      ? EQ.estimateEquityVsRaiseRangeCustomMulti(spot.hero, spot.board, archRM.id, aggrRM, bluffRM,
        stubbornRM, needVRM, spot.villainStack === 0, tiersRM,
        vTotalRM > 0 ? heroBetRM / vTotalRM : 0, !!archRM.friendly, checkedFirstSpot(spot))
      : EQ.estimateEquityVsRaiseRangeMulti(spot.hero, spot.board, aggrRM, bluffRM,
        stubbornRM, needVRM, archRM.id === 'station', tiersRM,
        vTotalRM > 0 ? heroBetRM / vTotalRM : 0, !!archRM.friendly, checkedFirstSpot(spot));
    if (raiseMultiEq == null) return 'raise-multi-range model empty';
    raiseMultiEq = Math.max(0, raiseMultiEq - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && raiseMultiEq < needF - 0.10)
      problems.push('gross EV failure: raise-multi-range seeded eq ' + (raiseMultiEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && raiseMultiEq > needF + 0.10)
      problems.push('gross EV failure: raise-multi-range seeded eq ' + (raiseMultiEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (raiseMultiEq * 100).toFixed(1) + '% (raise-multi range)';
  }
  if (spot.grossOver) {
    var archO = spot.villain
      ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
      : null;
    if (!archO) return 'no over-range model (no villain)';
    var aggrO = (typeof archO.aggression === 'number') ? archO.aggression : 0.5;
    var bluffO = EQ.villainBluffy(archO);
    var friendlyO = !!archO.friendly;
    var overEq = spot.board.length >= 5
      ? (['alice', 'amogh', 'donald', 'nathan'].indexOf(archO.id) !== -1
        ? EQ.estimateEquityVsBettingRangeCustomOver(spot.hero, spot.board, archO.id, aggrO, bluffO, friendlyO, priorActionsSpot(spot))
        : EQ.estimateEquityVsBettingRangeOver(spot.hero, spot.board, aggrO, bluffO, friendlyO, archO.neverRaise ? (archO.bluffThrough || 0) : undefined, priorActionsSpot(spot)))
      : (['alice', 'amogh', 'donald', 'nathan'].indexOf(archO.id) !== -1
        ? EQ.estimateEquityVsBettingRangeCustomOverPostflop(spot.hero, spot.board, archO.id, aggrO, bluffO, friendlyO, priorActionsSpot(spot))
        : EQ.estimateEquityVsBettingRangeOverPostflop(spot.hero, spot.board, aggrO, bluffO, friendlyO, archO.neverRaise ? (archO.bluffThrough || 0) : undefined, priorActionsSpot(spot)));
    if (overEq == null) return 'over-range model empty';
    overEq = Math.max(0, overEq - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && overEq < needF - 0.10)
      problems.push('gross EV failure: over-range seeded eq ' + (overEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && overEq > needF + 0.10)
      problems.push('gross EV failure: over-range seeded eq ' + (overEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (overEq * 100).toFixed(1) + '% (over range)';
  }
  if (spot.grossBig) {
    var archB = spot.villain
      ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
      : null;
    if (!archB) return 'no big-range model (no villain)';
    var aggrB = (typeof archB.aggression === 'number') ? archB.aggression : 0.5;
    var bluffB = EQ.villainBluffy(archB);
    var friendlyB = !!archB.friendly;
    var gateB = archB.neverRaise ? (archB.bluffThrough || 0) : undefined;
    var isCustomB = ['alice', 'amogh', 'donald', 'nathan'].indexOf(archB.id) !== -1;
    var bigEq = isCustomB
      ? (spot.board.length < 5
        ? EQ.estimateEquityVsBettingRangeCustomBigPostflop(spot.hero, spot.board, archB.id, aggrB, bluffB, friendlyB, priorActionsSpot(spot))
        : EQ.estimateEquityVsBettingRangeCustomBig(spot.hero, spot.board, archB.id, aggrB, bluffB, friendlyB, priorActionsSpot(spot)))
      : (spot.board.length < 5
        ? EQ.estimateEquityVsBettingRangeBigPostflop(spot.hero, spot.board, aggrB, bluffB, friendlyB, gateB, priorActionsSpot(spot))
        : EQ.estimateEquityVsBettingRangeBig(spot.hero, spot.board, aggrB, bluffB, friendlyB, gateB, priorActionsSpot(spot)));
    if (bigEq == null) return 'big-range model empty';
    bigEq = Math.max(0, bigEq - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && bigEq < needF - 0.10)
      problems.push('gross EV failure: big-range seeded eq ' + (bigEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && bigEq > needF + 0.10)
      problems.push('gross EV failure: big-range seeded eq ' + (bigEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (bigEq * 100).toFixed(1) + '% (big range)';
  }
  if (spot.grossBigMulti) {
    var archBM = spot.villain
      ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
      : null;
    if (!archBM) return 'no big-multi-range model (no villain)';
    var aggrBM = (typeof archBM.aggression === 'number') ? archBM.aggression : 0.5;
    var bluffBM = EQ.villainBluffy(archBM);
    var friendlyBM = !!archBM.friendly;
    var gateBM = archBM.neverRaise ? (archBM.bluffThrough || 0) : undefined;
    var tierBM = (archBM && (spot.grossWhich === 'threeBet' ? archBM.threeBetTier : archBM.openTier)) || 3;
    var tiersBM = [];
    var callersAheadBM = countCallersAheadSpot(spot);
    for (var oBM = 0; oBM < (spot.nLive || 2) - 1; oBM++)
      tiersBM.push(oBM === 0 ? tierBM : (oBM <= callersAheadBM ? 3 : 0));
    var bigMultiEq = ['alice', 'amogh', 'donald', 'nathan'].indexOf(archBM.id) !== -1
      ? EQ.estimateEquityVsBettingRangeCustomBigMulti(spot.hero, spot.board, archBM.id, aggrBM, bluffBM, friendlyBM, tiersBM.slice(1), priorActionsSpot(spot))
      : EQ.estimateEquityVsBettingRangeBigMulti(spot.hero, spot.board, aggrBM, bluffBM, friendlyBM, tiersBM.slice(1), gateBM, priorActionsSpot(spot));
    if (bigMultiEq == null) return 'big-multi-range model empty';
    bigMultiEq = Math.max(0, bigMultiEq - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && bigMultiEq < needF - 0.10)
      problems.push('gross EV failure: big-multi-range seeded eq ' + (bigMultiEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && bigMultiEq > needF + 0.10)
      problems.push('gross EV failure: big-multi-range seeded eq ' + (bigMultiEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (bigMultiEq * 100).toFixed(1) + '% (big-multi range)';
  }
  if (spot.grossOverMulti) {
    var archOM = spot.villain
      ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
      : null;
    if (!archOM) return 'no over-multi-range model (no villain)';

    var aggrOM = (typeof archOM.aggression === 'number') ? archOM.aggression : 0.5;
    var bluffOM = EQ.villainBluffy(archOM);
    var friendlyOM = !!archOM.friendly;
    var gateOM = archOM.neverRaise ? (archOM.bluffThrough || 0) : undefined;
    var tierOM = (archOM && (spot.grossWhich === 'threeBet' ? archOM.threeBetTier : archOM.openTier)) || 3;
    var tiersOM = [];
    var callersAheadOM = countCallersAheadSpot(spot);
    for (var oOM = 0; oOM < (spot.nLive || 2) - 1; oOM++)
      tiersOM.push(oOM === 0 ? tierOM : (oOM <= callersAheadOM ? 3 : 0));
    var overMultiEq = ['alice', 'amogh', 'donald', 'nathan'].indexOf(archOM.id) !== -1
      ? EQ.estimateEquityVsBettingRangeCustomOverMulti(spot.hero, spot.board, archOM.id, aggrOM, bluffOM, friendlyOM, tiersOM.slice(1), priorActionsSpot(spot))
      : EQ.estimateEquityVsBettingRangeOverMulti(spot.hero, spot.board, aggrOM, bluffOM, friendlyOM, tiersOM.slice(1), gateOM, priorActionsSpot(spot));
    if (overMultiEq == null) return 'over-multi-range model empty';
    overMultiEq = Math.max(0, overMultiEq - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && overMultiEq < needF - 0.10)
      problems.push('gross EV failure: over-multi-range seeded eq ' + (overMultiEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && overMultiEq > needF + 0.10)
      problems.push('gross EV failure: over-multi-range seeded eq ' + (overMultiEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (overMultiEq * 100).toFixed(1) + '% (over-multi range)';
  }
  if (spot.grossSmallMulti) {
    var archSM = spot.villain
      ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
      : null;
    if (!archSM) return 'no small-multi-range model (no villain)';
    var aggrSM = (typeof archSM.aggression === 'number') ? archSM.aggression : 0.5;
    var bluffSM = EQ.villainBluffy(archSM);
    var friendlySM = !!archSM.friendly;
    var gateSM = archSM.neverRaise ? (archSM.bluffThrough || 0) : undefined;
    var tierSM = (archSM && (spot.grossWhich === 'threeBet' ? archSM.threeBetTier : archSM.openTier)) || 3;
    var tiersSM = [];
    var callersAheadSM = countCallersAheadSpot(spot);
    for (var oSM = 0; oSM < (spot.nLive || 2) - 1; oSM++)
      tiersSM.push(oSM === 0 ? tierSM : (oSM <= callersAheadSM ? 3 : 0));
    var smallMultiEq = ['alice', 'amogh', 'donald', 'nathan'].indexOf(archSM.id) !== -1
      ? EQ.estimateEquityVsBettingRangeCustomSmallMulti(spot.hero, spot.board, archSM.id, aggrSM, bluffSM, friendlySM, tiersSM.slice(1), priorActionsSpot(spot))
      : EQ.estimateEquityVsBettingRangeSmallMulti(spot.hero, spot.board, aggrSM, bluffSM, friendlySM, tiersSM.slice(1), gateSM, priorActionsSpot(spot));
    if (smallMultiEq == null) return 'small-multi-range model empty';
    smallMultiEq = Math.max(0, smallMultiEq - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && smallMultiEq < needF - 0.10)
      problems.push('gross EV failure: small-multi-range seeded eq ' + (smallMultiEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && smallMultiEq > needF + 0.10)
      problems.push('gross EV failure: small-multi-range seeded eq ' + (smallMultiEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (smallMultiEq * 100).toFixed(1) + '% (small-multi range)';
  }
  if (spot.grossSmall) {
    var archS = spot.villain
      ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
      : null;
    if (!archS) return 'no small-range model (no villain)';
    var aggrS = (typeof archS.aggression === 'number') ? archS.aggression : 0.5;
    var bluffS = EQ.villainBluffy(archS);
    var friendlyS = !!archS.friendly;
    var gateS = archS.neverRaise ? (archS.bluffThrough || 0) : undefined;
    var isCustomS = ['alice', 'amogh', 'donald', 'nathan'].indexOf(archS.id) !== -1;
    var smallEq = isCustomS
      ? (spot.board.length < 5
        ? EQ.estimateEquityVsBettingRangeCustomSmallPostflop(spot.hero, spot.board, archS.id, aggrS, bluffS, friendlyS, priorActionsSpot(spot))
        : EQ.estimateEquityVsBettingRangeCustomSmall(spot.hero, spot.board, archS.id, aggrS, bluffS, friendlyS, priorActionsSpot(spot)))
      : (spot.board.length < 5
        ? EQ.estimateEquityVsBettingRangeSmallPostflop(spot.hero, spot.board, aggrS, bluffS, friendlyS, gateS, priorActionsSpot(spot))
        : EQ.estimateEquityVsBettingRangeSmall(spot.hero, spot.board, aggrS, bluffS, friendlyS, gateS, priorActionsSpot(spot)));
    if (smallEq == null) return 'small-range model empty';
    smallEq = Math.max(0, smallEq - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));
    if (v.advice === 'call' && smallEq < needF - 0.10)
      problems.push('gross EV failure: small-range seeded eq ' + (smallEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
    if (v.advice === 'fold' && smallEq > needF + 0.10)
      problems.push('gross EV failure: small-range seeded eq ' + (smallEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
    return 'seeded eq ' + (smallEq * 100).toFixed(1) + '% (small range)';
  }
  var raiseGross = raiseGrossEq(spot, msg);
  var betGross = raiseGross != null ? null : bettingGrossEq(spot, msg);
  var madeGross = (raiseGross == null && betGross == null) ? madeGrossEq(spot, msg) : null;
  var grossEq = raiseGross != null ? raiseGross : (betGross != null ? betGross : (madeGross != null ? madeGross : seededGrossEq(spot)));
  var grossTol = (raiseGross != null || betGross != null || madeGross != null) ? 0.10 : 0.20;
  var grossLabel = raiseGross != null ? 'raise range' : (betGross != null ? 'betting range' : (madeGross != null ? 'made range' : 'tier range'));
  var grossTag = raiseGross != null ? 'raise-range' : (betGross != null ? 'betting-range' : (madeGross != null ? 'made-range' : 'tier'));
  if (v.advice === 'call' && grossEq < needF - grossTol)
    problems.push('gross EV failure: ' + grossTag + ' seeded eq ' + (grossEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a call');
  if (v.advice === 'fold' && grossEq > needF + grossTol)
    problems.push('gross EV failure: ' + grossTag + ' seeded eq ' + (grossEq * 100).toFixed(1) + '% vs need ' + Math.round(needF * 100) + '% on a fold');
  return 'seeded eq ' + (grossEq * 100).toFixed(1) + '% (' + grossLabel + ')';
}

function bettingGrossEq(spot, msg) {
  if (spot.kind !== 'facing') return null;
  if (msg.indexOf('bets on the ' + spot.street) === -1) return null;
  var arch = spot.villain
    ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
    : null;
  if (!arch) return null;
  if (isNarrowedSpot(spot)) return null;
  var aggr = (typeof arch.aggression === 'number') ? arch.aggression : 0.5;
  var bluff = EQ.villainBluffy(arch);
  var gate = arch.neverRaise ? (arch.bluffThrough || 0) : undefined;
  var nLive = spot.nLive || 2;
  if (['alice', 'amogh', 'donald', 'nathan'].indexOf(arch.id) !== -1) {
    if (nLive === 2) {
      return spot.street === 'river'
        ? EQ.estimateEquityVsBettingRangeCustom(spot.hero, spot.board, arch.id, aggr, bluff, priorActionsSpot(spot))
        : EQ.estimateEquityVsBettingRangeCustomPostflop(spot.hero, spot.board, arch.id, aggr, bluff, priorActionsSpot(spot));
    }
    var callersAheadC = countCallersAheadSpot(spot);
    var extraC = [];
    var nOppC = Math.min(3, nLive - 1);
    for (var oo = 1; oo < nOppC; oo++) extraC.push(oo <= callersAheadC ? 3 : 0);
    return EQ.estimateEquityVsBettingRangeCustomMulti(spot.hero, spot.board, arch.id, aggr, bluff, extraC, priorActionsSpot(spot));
  }
  if (nLive === 2) {
    return spot.street === 'river'
      ? EQ.estimateEquityVsBettingRange(spot.hero, spot.board, aggr, bluff, 1, gate, priorActionsSpot(spot))
      : EQ.estimateEquityVsBettingRangePostflop(spot.hero, spot.board, aggr, bluff, gate, priorActionsSpot(spot));
  }
  var callersAhead = countCallersAheadSpot(spot);
  var extra = [];
  var nOpp = Math.min(3, nLive - 1);
  for (var o = 1; o < nOpp; o++) extra.push(o <= callersAhead ? 3 : 0);
  return EQ.estimateEquityVsBettingRangeMulti(spot.hero, spot.board, aggr, bluff, extra, gate, priorActionsSpot(spot));
}

function madeGrossEq(spot, msg) {
  if (spot.kind !== 'facing') return null;
  if (msg.indexOf('With no pair, you only win when he is bluffing') === -1) return null;
  return EQ.estimateEquityVsMadeRange(spot.hero, spot.board, 2000);
}

function raiseGrossEq(spot, msg) {
  if (spot.kind !== 'facing') return null;
  if (spot.heroBet == null) return null;
  if (msg.indexOf('raises with on the ' + spot.street) === -1) return null;
  var arch = spot.villain
    ? w.ARCHETYPES.filter(function (a) { return a.id === spot.villain; })[0]
    : null;
  if (!arch) return null;
  if (isNarrowedSpot(spot)) return null;
  var aggr = (typeof arch.aggression === 'number') ? arch.aggression : 0.5;
  var bluff = EQ.villainBluffy(arch);
  var stubborn = (typeof arch.stubborn === 'number') ? arch.stubborn : 0.5;
  var heroBet = spot.heroBet;
  var heroPot = spot.potBefore + heroBet;
  (spot.timeline || []).forEach(function (t) {
    if (t.t === 'action' && t.street === spot.street && t.player === 0 &&
        (t.action === 'bet' || t.action === 'raise') && t.pot) heroPot = t.pot;
  });
  var needV = heroBet / (heroPot + heroBet);
  if (['alice', 'amogh', 'donald', 'nathan', 'rohan'].indexOf(arch.id) !== -1) {
    return spot.street === 'river'
      ? EQ.estimateEquityVsRaiseRangeCustom(spot.hero, spot.board, arch.id, aggr, bluff, stubborn, needV, spot.villainStack === 0, checkedFirstSpot(spot))
      : EQ.estimateEquityVsRaiseRangeCustomPostflop(spot.hero, spot.board, arch.id, aggr, bluff, stubborn, needV, spot.villainStack === 0, checkedFirstSpot(spot));
  }
  var station = arch.id === 'station';
  var vIdxG = spot.villainSeat || 1, checkAt = -1, facedAt = -1;
  (spot.timeline || []).forEach(function (t, ti) {
    if (t.t !== 'action' || t.street !== spot.street) return;
    if (t.player === vIdxG && t.action === 'check' && checkAt < 0) checkAt = ti;
    if (t.player !== vIdxG && (t.action === 'bet' || t.action === 'raise') && facedAt < 0) facedAt = ti;
  });
  var checkedFirstG = checkAt >= 0 && facedAt > checkAt;
  return spot.street === 'river'
    ? EQ.estimateEquityVsRaiseRange(spot.hero, spot.board, aggr, bluff, stubborn, needV, station, checkedFirstG)
    : EQ.estimateEquityVsRaiseRangePostflop(spot.hero, spot.board, aggr, bluff, stubborn, needV, station, checkedFirstG);
}

var C = function (r, s) { return { r: r, s: s }; };
var Q725 = [C(12, 2), C(7, 1), C(2, 0), C(5, 3)];
var Q7259 = Q725.concat([C(9, 1)]);
var TURN_TRIPS = [C(7, 1), C(4, 0), C(12, 1), C(4, 3)];
var FLUSH_BOARD = [C(12, 2), C(7, 2), C(2, 0), C(5, 3)];
var RIVER_7 = [C(7, 1), C(4, 0), C(12, 1), C(4, 3), C(7, 2)];
var RIVER_2 = [C(7, 1), C(4, 0), C(12, 1), C(4, 3), C(2, 0)];

function riverTimeline(turnBet, turnPot, shove, riverPot) {
  return [
    { t: 'action', street: 'turn', player: 0, action: 'bet', bet: turnBet, pot: turnPot + turnBet },
    { t: 'action', street: 'turn', player: 1, action: 'call', bet: turnBet, pot: turnPot + turnBet * 2 },
    { t: 'action', street: 'river', player: 1, action: 'bet', bet: shove, pot: riverPot + shove }
  ];
}
function betTimeline(street, bet, potBefore) {
  return [{ t: 'action', street: street, player: 1, action: 'bet', bet: bet, pot: potBefore + bet }];
}
function narrowedTimeline() {
  return [
    { t: 'action', street: 'flop', player: 2, action: 'bet', bet: 300, pot: 800 },
    { t: 'action', street: 'flop', player: 1, action: 'call' },
    { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 340, pot: 840 }
  ];
}

var SPOTS = [
  { name: 'kevin-turn', kind: 'leading', hero: [C(4, 1), C(9, 0)], board: TURN_TRIPS,
    street: 'turn', potBefore: 355, heroStack: 935, nLive: 5, expect: 'bet' },
  { name: 'kevin-turn-lowSPR', kind: 'leading', hero: [C(13, 1), C(13, 0)], board: Q725,
    street: 'turn', potBefore: 500, heroStack: 400, nLive: 2, expect: 'bet', allowAllIn: true },
  { name: 'trips-lowSPR-allin', kind: 'leading', villain: 'rock', hero: [C(4, 1), C(9, 0)], board: TURN_TRIPS,
    street: 'turn', potBefore: 2000, heroStack: 1000, nLive: 2, expect: 'bet', expectSize: 1000 },
  { name: 'draw-lowSPR-allin', kind: 'leading', villain: 'rock', hero: [C(14, 2), C(13, 2)], board: FLUSH_BOARD,
    street: 'turn', potBefore: 3000, heroStack: 1000, nLive: 2, expect: 'bet', expectSize: 1000 },
  { name: 'multiway-value', kind: 'leading', hero: [C(13, 1), C(13, 0)], board: Q725,
    street: 'turn', potBefore: 400, heroStack: 2000, nLive: 4, expect: 'bet', expectSize: 200 },
  { name: 'multiway-air', kind: 'leading', villain: 'rock', hero: [C(9, 0), C(3, 1)], board: Q725,
    street: 'turn', potBefore: 400, heroStack: 2000, nLive: 4, expect: 'check' },
  { name: 'trips-paired-dry', kind: 'leading', hero: [C(4, 1), C(9, 0)], board: TURN_TRIPS,
    street: 'turn', potBefore: 400, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 268 },
  { name: 'tone-multiway-trips', kind: 'leading', hero: [C(4, 1), C(9, 0)], board: TURN_TRIPS,
    street: 'turn', potBefore: 342, heroStack: 2000, nLive: 4, expect: 'bet', maxMsgLen: 400 },
  { name: 'small-dry-value', kind: 'leading', hero: [C(13, 1), C(13, 0)], board: Q725,
    street: 'turn', potBefore: 400, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 100 },
  { name: 'station-river-value-1x', kind: 'leading', villain: 'nathan', hero: [C(13, 1), C(12, 0)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 500 },
  { name: 'station-turn-value-1x', kind: 'leading', villain: 'station', hero: [C(13, 1), C(12, 0)], board: Q725,
    street: 'turn', potBefore: 500, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 500 },
  { name: 'monster-turn-value-1x', kind: 'leading', villain: 'station', hero: [C(14, 1), C(13, 1)],
    board: [C(12, 1), C(7, 1), C(2, 1), C(9, 0)],
    street: 'turn', potBefore: 500, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 500 },
  { name: 'monster-flop-value-1x', kind: 'leading', villain: 'station', hero: [C(14, 2), C(13, 2)],
    board: [C(2, 2), C(7, 2), C(12, 2)],
    street: 'flop', potBefore: 500, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 500 },
  { name: 'maniac-trap-check', kind: 'leading', villain: 'maniac', hero: [C(14, 2), C(13, 2)],
    board: [C(2, 2), C(7, 2), C(12, 2)],
    street: 'flop', potBefore: 500, heroStack: 2000, nLive: 2, button: 1, expect: 'check' },
  { name: 'board-flush-check', kind: 'leading', villain: 'station', hero: [C(3, 0), C(4, 1)],
    board: [C(14, 2), C(13, 2), C(12, 2), C(7, 2), C(2, 2)],
    street: 'river', potBefore: 500, heroStack: 2000, nLive: 2, expect: 'check' },
  { name: 'station-flop-value-1x', kind: 'leading', villain: 'station', hero: [C(13, 1), C(12, 0)],
    board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 500, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 500 },
  { name: 'overpair-station-flop-value-1x', kind: 'leading', villain: 'station', hero: [C(13, 1), C(13, 0)],
    board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 500, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 500 },
  { name: 'station-flop-value-multiway-control', kind: 'leading', villain: 'station', hero: [C(13, 1), C(12, 0)],
    board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 500, heroStack: 2000, nLive: 3, expect: 'bet', expectSize: 375 },
  { name: 'rock-river-value-control', kind: 'leading', villain: 'rock', hero: [C(13, 1), C(12, 0)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 335 },
  { name: 'secondpair-station-river', kind: 'leading', villain: 'station', hero: [C(9, 0), C(3, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, heroStack: 2000, nLive: 2, button: 1, expect: 'bet', expectSize: 250 },
  { name: 'secondpair-nathan-river', kind: 'leading', villain: 'nathan', hero: [C(9, 0), C(3, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, heroStack: 2000, nLive: 2, button: 1, expect: 'bet', expectSize: 250 },
  { name: 'secondpair-lag-river-control', kind: 'leading', villain: 'lag', hero: [C(9, 0), C(3, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, heroStack: 2000, nLive: 2, button: 1, expect: 'check' },
  { name: 'secondpair-station-turn', kind: 'leading', villain: 'station', hero: [C(9, 0), C(3, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(9, 3)],
    street: 'turn', potBefore: 500, heroStack: 2000, nLive: 2, button: 1, expect: 'bet', expectSize: 250 },
  { name: 'secondpair-nathan-turn', kind: 'leading', villain: 'nathan', hero: [C(9, 0), C(3, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(9, 3)],
    street: 'turn', potBefore: 500, heroStack: 2000, nLive: 2, button: 1, expect: 'bet', expectSize: 250 },
  { name: 'secondpair-lag-turn-control', kind: 'leading', villain: 'lag', hero: [C(9, 0), C(3, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(9, 3)],
    street: 'turn', potBefore: 500, heroStack: 2000, nLive: 2, button: 1, expect: 'check' },
  { name: 'secondpair-station-flop', kind: 'leading', villain: 'station', hero: [C(7, 0), C(11, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 500, heroStack: 2000, nLive: 2, button: 1, expect: 'bet', expectSize: 250 },
  { name: 'secondpair-lag-flop-control', kind: 'leading', villain: 'lag', hero: [C(7, 0), C(11, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 500, heroStack: 2000, nLive: 2, button: 1, expect: 'check' },
  { name: 'secondpair-lag-river-bet-ip', kind: 'leading', villain: 'lag', hero: [C(9, 0), C(3, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, heroStack: 2000, nLive: 2, button: 0, expect: 'bet', expectSize: 250 },
  { name: 'secondpair-lag-turn-bet-ip', kind: 'leading', villain: 'lag', hero: [C(9, 0), C(3, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0), C(9, 3)],
    street: 'turn', potBefore: 500, heroStack: 2000, nLive: 2, button: 0, expect: 'bet', expectSize: 250 },
  { name: 'secondpair-lag-flop-bet-ip', kind: 'leading', villain: 'lag', hero: [C(7, 0), C(11, 1)],
    board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 500, heroStack: 2000, nLive: 2, button: 0, expect: 'bet', expectSize: 250 },
  { name: 'semibluff-combo-draw', kind: 'leading', villain: 'lag', hero: [C(12, 1), C(11, 1)],
    board: [C(10, 1), C(9, 1), C(2, 0)],
    street: 'flop', potBefore: 500, heroStack: 2000, nLive: 2, button: 0, expect: 'bet', expectSize: 250 },
  { name: 'kevin-river-nathan-7', kind: 'facing-exact', villain: 'nathan',
    hero: [C(4, 1), C(9, 0)], board: RIVER_7, street: 'river',
    potBefore: 887, bet: 669, heroStack: 669, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: riverTimeline(266, 355, 669, 887), exactPool: true, maxMsgLen: 420 },
  { name: 'kevin-river-nathan-blank', kind: 'facing-exact', villain: 'nathan',
    hero: [C(4, 1), C(9, 0)], board: RIVER_2, street: 'river',
    potBefore: 887, bet: 669, heroStack: 669, villainStack: 0, nLive: 2, expect: 'call',
    timeline: riverTimeline(266, 355, 669, 887), exactPool: true, maxMsgLen: 420 },
  { name: 'bypass-overbet', kind: 'facing', villain: 'rock',
    hero: [C(13, 1), C(13, 0)], board: Q725, street: 'turn',
    potBefore: 500, bet: 1000, heroStack: 1200, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 1000, 500) },
  { name: 'bypass-control', kind: 'facing', villain: 'rock',
    hero: [C(13, 1), C(13, 0)], board: Q725, street: 'turn',
    potBefore: 500, bet: 250, heroStack: 600, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 250, 500) },
  { name: 'commit-call-nut-flush', kind: 'facing', villain: 'lag',
    hero: [C(14, 2), C(13, 2)], board: [C(2, 2), C(7, 2), C(12, 2)],
    street: 'flop', potBefore: 500, bet: 200, heroStack: 600, nLive: 2, expect: 'call',
    expectWord: 'calling 200 costs almost nothing',
    timeline: betTimeline('flop', 200, 500) },
  { name: 'toppair-vs-rock-river-potbet-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(11, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 600, bet: 600, heroStack: 2000, nLive: 2, expect: 'call',
    grossBig: true,
    timeline: [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 250, pot: 850 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 600, pot: 1200 }] },
  { name: 'overpair-vs-alice-overbet-call', kind: 'facing', villain: 'alice',
    hero: [C(14, 0), C(14, 3)], board: Q725, street: 'turn',
    potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'call', grossOver: true,
    expectWord: 'overbets',
    timeline: betTimeline('turn', 600, 400) },
  { name: 'river-2ndpair-vs-maniac-raise-fold', kind: 'facing', villain: 'maniac',
    hero: [C(7, 1), C(6, 2)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'flop-2ndpair-vs-lag-raise-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 1), C(6, 2)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'raises with on the flop',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'turn-toppair-vs-lag-raise-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(11, 0)], board: Q725, street: 'turn',
    potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'raises with on the turn',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-toppair-vs-maniac-raise-fold', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(11, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-toppair-ace-kicker-vs-maniac-raise-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-twopair-vs-alice-raise-fold', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-queensfull-vs-alice-raise-raise', kind: 'facing-raise', villain: 'alice',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'raise',
    expectRaiseTo: 2200, expectWord: 'All-in',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-twopair-vs-amogh-raise-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-twopair-vs-donald-raise-call', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'nut-river-shove-call', kind: 'facing', villain: 'lag',
    hero: [C(14, 0), C(13, 0)], board: [C(12, 2), C(11, 3), C(10, 1), C(9, 0), C(2, 1)],
    street: 'river', potBefore: 400, bet: 669, heroStack: 669, villainStack: 0, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'overbets',
    timeline: betTimeline('river', 669, 400) },
  { name: 'madehand-turn-shove-call', kind: 'facing', villain: 'lag',
    hero: [C(5, 0), C(2, 1)], board: [C(9, 0), C(8, 1), C(7, 2), C(6, 3)],
    street: 'turn', potBefore: 500, bet: 400, heroStack: 400, villainStack: 0, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'makes on the turn',
    timeline: betTimeline('turn', 400, 500) },
  { name: 'flush-facing-raise-shove-call', kind: 'facing', villain: 'lag',
    hero: [C(11, 2), C(10, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 2)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 400, villainStack: 0, nLive: 2, expect: 'call',
    grossCheck: true,
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'turn-twopair-vs-alice-raise-fold', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'raises with on the turn',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'turn-twopair-vs-amogh-raise-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'raises with on the turn',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'turn-twopair-vs-donald-raise-call', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'raises with on the turn',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'turn-queensfull-vs-alice-raise-raise', kind: 'facing-raise', villain: 'alice',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'raise',
    expectRaiseTo: 2200, expectWord: 'All-in',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'flop-twopair-vs-alice-raise-fold', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'raises with on the flop',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'twopair-KK9-vs-alice-call', kind: 'facing', villain: 'alice',
    hero: [C(9, 2), C(4, 1)], board: [C(13, 2), C(13, 3), C(9, 1), C(4, 0), C(2, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'bets on the river',
    timeline: betTimeline('river', 200, 400) },
  { name: 'twopair-KK9-vs-nathan-fold', kind: 'facing', villain: 'nathan',
    hero: [C(9, 2), C(4, 1)], board: [C(13, 2), C(13, 3), C(9, 1), C(4, 0), C(2, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'bets on the river',
    timeline: betTimeline('river', 200, 400) },
  { name: 'toppair-vs-alice-call', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(11, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'bets on the river',
    timeline: betTimeline('river', 200, 400) },
  { name: 'twopair-772-vs-amogh-potbet-fold', kind: 'facing', villain: 'amogh',
    hero: [C(5, 3), C(2, 1)], board: [C(7, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'bets on the river',
    timeline: betTimeline('river', 400, 400) },
  { name: 'secondpair-amogh-dry-river-call', kind: 'facing', villain: 'amogh',
    hero: [C(7, 0), C(6, 1)], board: [C(12, 0), C(7, 1), C(2, 2), C(5, 3), C(13, 1)],
    street: 'river', potBefore: 400, bet: 75, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'bets on the river',
    timeline: betTimeline('river', 75, 400) },
  { name: 'secondpair-amogh-dry-river-fold', kind: 'facing', villain: 'amogh',
    hero: [C(7, 0), C(6, 1)], board: [C(12, 0), C(7, 1), C(2, 2), C(5, 3), C(13, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'bets on the river',
    timeline: betTimeline('river', 200, 400) },
  { name: 'secondpair-amogh-wet-river-fold', kind: 'facing', villain: 'amogh',
    hero: [C(7, 0), C(6, 1)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'bets on the river',
    timeline: betTimeline('river', 200, 400) },
  { name: 'toppair-vs-alice-overbet-call', kind: 'facing', villain: 'alice',
    hero: [C(13, 1), C(12, 1)], board: Q725, street: 'turn',
    potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'call', grossOver: true,
    expectWord: 'overbets',
    timeline: betTimeline('turn', 600, 400) },
  { name: 'thirdpair-vs-maniac-river-call', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(6, 0)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true,
    timeline: betTimeline('river', 300, 400) },
  { name: 'toppair-vs-maniac-river-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 0), C(11, 0)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true,
    timeline: betTimeline('river', 300, 400) },
  { name: 'trips-vs-rock-river-potbet-call', kind: 'facing', villain: 'rock',
    hero: [C(7, 1), C(7, 0)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 600, bet: 600, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 250, pot: 850 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 600, pot: 1200 }], grossCheck: true },
  { name: 'dilution-headsup', kind: 'facing', villain: 'lag',
    hero: [C(2, 2), C(13, 2)], board: FLUSH_BOARD, street: 'turn',
    potBefore: 500, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 500), grossCheck: true },
  { name: 'dilution-multiway', kind: 'facing', villain: 'lag',
    hero: [C(2, 2), C(13, 2)], board: FLUSH_BOARD, street: 'turn',
    potBefore: 500, bet: 200, heroStack: 2000, nLive: 4, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossCheck: true },
  { name: 'dilution-multiway-fold', kind: 'facing', villain: 'lag',
    hero: [C(2, 1), C(13, 0)], board: Q725, street: 'turn',
    potBefore: 500, bet: 400, heroStack: 2000, nLive: 4, expect: 'fold',
    timeline: betTimeline('turn', 400, 500), grossCheck: true },
  { name: 'dilution-3way-call', kind: 'facing', villain: 'lag',
    hero: [C(2, 2), C(13, 2)], board: FLUSH_BOARD, street: 'turn',
    potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossCheck: true },
  { name: 'dilution-3way-fold', kind: 'facing', villain: 'lag',
    hero: [C(14, 0), C(13, 1)], board: Q725, street: 'turn',
    potBefore: 300, bet: 225, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('turn', 225, 300), grossCheck: true },
  { name: 'madehand-flush-nathan-turn-potbet-fold', kind: 'facing', villain: 'nathan',
    hero: [C(5, 1), C(4, 1)], board: [C(12, 1), C(11, 1), C(9, 1), C(7, 3)], street: 'turn',
    potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'bets on the turn',
    timeline: betTimeline('turn', 400, 400) },
  { name: 'secondpair-amogh-multiway-turn-dry-fold', kind: 'facing', villain: 'amogh',
    hero: [C(7, 0), C(6, 1)], board: [C(12, 0), C(7, 1), C(2, 2), C(5, 3)], street: 'turn',
    potBefore: 500, bet: 100, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('turn', 100, 500), grossCheck: true },
  { name: 'secondpair-amogh-multiway-turn-wet-fold', kind: 'facing', villain: 'amogh',
    hero: [C(7, 0), C(6, 1)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)], street: 'turn',
    potBefore: 500, bet: 100, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('turn', 100, 500), grossCheck: true },
  { name: 'lean-multiway-fold', kind: 'facing', villain: 'maniac',
    hero: [C(14, 0), C(13, 1)], board: Q725, street: 'turn',
    potBefore: 300, bet: 225, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('turn', 225, 300), grossCheck: true },
  { name: 'gutshot-vs-rock-lean-fold', kind: 'facing', villain: 'rock',
    hero: [C(9, 1), C(8, 0)], board: Q725, street: 'turn',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossCheck: true },
  { name: 'air-vs-rock-lean-fold', kind: 'facing', villain: 'rock',
    hero: [C(14, 1), C(13, 0)], board: Q725, street: 'turn',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossCheck: true },
  { name: 'facing-multiway-toppair-big-turn-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 0), C(8, 1)], board: Q725, street: 'turn',
    potBefore: 100, bet: 100, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 100, 100), grossBigMulti: true, expectWord: 'big bets' },
  { name: 'facing-multiway-toppair-big-turn-caller-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 0), C(8, 1)], board: Q725, street: 'turn',
    potBefore: 100, bet: 100, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 200 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 100, pot: 300 }
    ], grossBigMulti: true, expectWord: 'big bets' },
  { name: 'secondpair-rock400-caller-call', kind: 'facing', villain: 'rock',
    hero: [C(8, 0), C(7, 0)], board: Q725, street: 'turn',
    potBefore: 500, bet: 400, heroStack: 2000, nLive: 3, expect: 'call', grossBigMulti: true, expectWord: 'big bets',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 400, pot: 900 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 400, pot: 1300 }
    ] },
  { name: 'secondpair-rock400-behind-call', kind: 'facing', villain: 'rock',
    hero: [C(8, 0), C(7, 0)], board: Q725, street: 'turn',
    potBefore: 500, bet: 400, heroStack: 2000, nLive: 3, expect: 'call', grossBigMulti: true, expectWord: 'big bets',
    timeline: betTimeline('turn', 400, 500) },
  { name: 'weakpair-rock300-caller-fold', kind: 'facing', villain: 'rock',
    hero: [C(5, 0), C(9, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(3, 2)], street: 'river',
    potBefore: 500, bet: 300, heroStack: 2000, nLive: 3, expect: 'fold', grossCheck: true,
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 300, pot: 800 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 300, pot: 1100 }
    ] },
  { name: 'toppair-caller-ahead-call', kind: 'facing', villain: 'lag',
    hero: [C(13, 1), C(12, 0)], board: Q725, street: 'turn',
    potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call', grossCheck: true,
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 200, pot: 900 }
    ] },
  { name: 'multiway-secondpair-lag-4way-fold', kind: 'facing', villain: 'lag',
    hero: [C(8, 0), C(7, 0)], board: Q725, street: 'turn',
    potBefore: 500, bet: 200, heroStack: 2000, nLive: 4, expect: 'fold', grossSmallMulti: true,
    expectWord: 'small bets',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 200, pot: 900 }
    ] },
  { name: 'multiway-weakpair-maniac-behind-fold', kind: 'facing', villain: 'maniac',
    hero: [C(5, 0), C(9, 1)], board: Q725, street: 'turn',
    potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold', grossSmallMulti: true,
    expectWord: 'small bets',
    timeline: betTimeline('turn', 200, 500) },
  { name: 'multiway-secondpair-rock-river-caller-fold', kind: 'facing', villain: 'rock',
    hero: [C(8, 0), C(7, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 300, heroStack: 2000, nLive: 3, expect: 'fold',
    grossSmallMulti: true, expectWord: 'small bets',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 300, pot: 800 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 300, pot: 1100 }
    ] },
  { name: 'multiway-weakpair-amogh-behind-fold', kind: 'facing', villain: 'amogh',
    hero: [C(2, 1), C(6, 0)], board: Q725, street: 'turn',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold', grossCheck: true,
    expectWord: 'bets on the turn',
    timeline: betTimeline('turn', 200, 400) },
  { name: 'multiway-toppair-donald-caller-call', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(11, 3)], board: Q725, street: 'turn',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 3, expect: 'call', grossSmallMulti: true,
    expectWord: 'small bets',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 200, pot: 800 }
    ] },
  { name: 'multiway-overpair-amogh-caller-call', kind: 'facing', villain: 'amogh',
    hero: [C(13, 1), C(13, 3)], board: Q725, street: 'turn',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 3, expect: 'call', grossCheck: true,
    expectWord: 'bets on the turn',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 200, pot: 800 }
    ] },
  { name: 'multiway-secondpair-donald-behind-fold', kind: 'facing', villain: 'donald',
    hero: [C(7, 0), C(6, 1)], board: Q725, street: 'turn',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold', grossSmallMulti: true,
    expectWord: 'small bets',
    timeline: betTimeline('turn', 200, 400) },
  { name: 'river-multiway-toppair-alice-fold', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(11, 3)], board: Q7259, street: 'river',
    potBefore: 800, bet: 280, heroStack: 2000, nLive: 3, expect: 'fold', grossSmallMulti: true,
    expectWord: 'small bets',
    timeline: betTimeline('river', 280, 800) },
  { name: 'river-multiway-toppair-amogh-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(11, 3)], board: Q7259, street: 'river',
    potBefore: 800, bet: 280, heroStack: 2000, nLive: 3, expect: 'call', grossCheck: true,
    expectWord: 'bets on the river',
    timeline: betTimeline('river', 280, 800) },
  { name: 'river-multiway-toppair-donald-caller-fold', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(11, 3)], board: Q7259, street: 'river',
    potBefore: 800, bet: 600, heroStack: 2000, nLive: 3, expect: 'fold', grossBigMulti: true,
    expectWord: 'big bets',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 600, pot: 1400 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 600, pot: 2000 }
    ] },
  { name: 'river-multiway-secondpair-amogh-fold', kind: 'facing', villain: 'amogh',
    hero: [C(7, 0), C(6, 1)], board: Q7259, street: 'river',
    potBefore: 800, bet: 280, heroStack: 2000, nLive: 3, expect: 'fold', grossCheck: true,
    expectWord: 'bets on the river',
    timeline: betTimeline('river', 280, 800) },
  { name: 'trapper-small-bet', kind: 'facing', villain: 'nathan',
    hero: [C(13, 1), C(13, 0)], board: Q725, street: 'turn',
    potBefore: 500, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossCheck: true },
  { name: 'secondpair-alice-turn-call', kind: 'facing', villain: 'alice',
    hero: [C(7, 0), C(6, 1)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)], street: 'turn',
    potBefore: 500, bet: 100, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'bets on the turn',
    timeline: betTimeline('turn', 100, 500) },
  { name: 'narrowed-range', kind: 'facing', villain: 'lag',
    hero: [C(14, 0), C(9, 1)], board: Q725, street: 'turn',
    potBefore: 500, bet: 340, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: narrowedTimeline() },
  { name: 'narrowed-nonut-fd-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(9, 2), C(3, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)], street: 'turn',
    potBefore: 500, bet: 340, heroStack: 2000, nLive: 2, expect: 'call',
    expectWord: 'strong range',
    timeline: narrowedTimeline() },
  { name: 'narrowed-nonut-fd-lag-call', kind: 'facing', villain: 'lag',
    hero: [C(9, 2), C(3, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)], street: 'turn',
    potBefore: 500, bet: 340, heroStack: 2000, nLive: 2, expect: 'call',
    expectWord: 'strong range',
    timeline: narrowedTimeline() },
  { name: 'narrowed-gutshot-rock-fold', kind: 'facing', villain: 'rock',
    hero: [C(9, 0), C(8, 0)], board: [C(12, 2), C(11, 1), C(7, 3), C(2, 0)], street: 'turn',
    potBefore: 500, bet: 340, heroStack: 2000, nLive: 2, expect: 'fold',
    expectWord: 'strong range',
    timeline: narrowedTimeline() },
  { name: 'air-betting-range-call', kind: 'facing', villain: 'nathan',
    hero: [C(14, 0), C(13, 1)], board: Q725, street: 'turn',
    potBefore: 500, bet: 15, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 15, 500), grossCheck: true },
  { name: 'facing-air-nathan-30-call', kind: 'facing', villain: 'nathan',
    hero: [C(14, 0), C(13, 1)], board: Q725, street: 'turn',
    potBefore: 500, bet: 30, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 30, 500), grossCheck: true },
  { name: 'air-betting-range-fold', kind: 'facing', villain: 'nathan',
    hero: [C(14, 0), C(13, 1)], board: Q725, street: 'turn',
    potBefore: 500, bet: 150, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 150, 500), grossCheck: true },
  { name: 'air-paired-772-vs-maniac-fold', kind: 'facing', villain: 'maniac',
    hero: [C(13, 0), C(12, 1)], board: [C(7, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'air-paired-883-vs-rock-fold', kind: 'facing', villain: 'rock',
    hero: [C(14, 0), C(11, 1)], board: [C(8, 2), C(8, 3), C(3, 0), C(13, 1), C(5, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'air-paired-QQT-vs-maniac-call', kind: 'facing', villain: 'maniac',
    hero: [C(13, 0), C(12, 1)], board: [C(12, 2), C(12, 3), C(10, 0), C(7, 1), C(2, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossCheck: true },
  { name: 'tourney-veto', kind: 'facing', villain: 'nathan',
    hero: [C(4, 1), C(9, 0)], board: RIVER_2, street: 'river',
    potBefore: 250, bet: 188, heroStack: 200, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: riverTimeline(75, 100, 188, 250), mode: 'tourney' },
  { name: 'paired-draw', kind: 'facing', villain: 'rock',
    hero: [C(14, 2), C(2, 2)], board: [C(12, 2), C(12, 1), C(7, 2), C(5, 3)], street: 'turn',
    potBefore: 500, bet: 350, heroStack: 2000, nLive: 4, expect: 'fold',
    timeline: betTimeline('turn', 350, 500), grossCheck: true },
  { name: 'river-floor', kind: 'leading',
    hero: [C(14, 2), C(14, 3)], board: [C(2, 0), C(5, 1), C(8, 2), C(11, 3), C(13, 0)],
    street: 'river', potBefore: 400, heroStack: 2000, nLive: 2, expect: 'bet', expectSize: 200 },
  { name: 'river-value-no-shove', kind: 'leading',
    hero: [C(12, 1), C(13, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 100, heroStack: 140, nLive: 2, expect: 'bet', expectSize: 67 },
  { name: 'archetype-range', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(13, 1)], board: Q725, street: 'turn',
    potBefore: 500, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 500), expectWord: 'makes on the turn', grossSmall: true },
  { name: 'facing-2ndpair-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(8, 0), C(7, 0)], board: [C(12, 2), C(7, 1), C(2, 0)], street: 'flop',
    potBefore: 100, bet: 100, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 100, 100), grossBig: true, expectWord: 'makes on the flop' },
  { name: 'nut-raise-size', kind: 'facing-raise', villain: 'lag',
    hero: [C(5, 0), C(2, 1)], board: [C(9, 0), C(8, 1), C(7, 2), C(6, 3)], street: 'turn',
    potBefore: 500, bet: 400, heroStack: 2000, nLive: 2, expect: 'raise', expectRaiseTo: 1200,
    timeline: betTimeline('turn', 400, 500) },
  { name: 'tiny-bet-raise-size', kind: 'facing-raise', villain: 'lag',
    hero: [C(13, 1), C(13, 0)], board: Q725, street: 'turn',
    potBefore: 500, bet: 100, heroStack: 2000, nLive: 2, expect: 'raise', expectRaiseTo: 300,
    timeline: betTimeline('turn', 100, 500) },
  { name: 'trips-vs-trapper-smallbet-raise', kind: 'facing-raise', villain: 'nathan',
    hero: [C(12, 1), C(12, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 600, bet: 150, heroStack: 2000, nLive: 2, expect: 'raise', expectRaiseTo: 450,
    timeline: [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 800 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 150, pot: 750 }],
    expectWord: 'for value' },
  { name: 'draw-mediumbet-call', kind: 'facing', villain: 'rock',
    hero: [C(8, 2), C(6, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)], street: 'turn',
    potBefore: 500, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 300, 500), grossCheck: true },
  { name: 'draw-vs-rock-strongbet-call', kind: 'facing', villain: 'rock',
    hero: [C(14, 2), C(13, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)], street: 'turn',
    potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 300, 400), grossCheck: true },
  { name: 'squeeze-aks-1-caller', kind: 'facing-raise', villain: 'rock',
    hero: [C(14, 1), C(13, 1)], board: [], street: 'preflop',
    potBefore: 45, bet: 30, heroStack: 2000, nLive: 3, expect: 'raise', expectRaiseTo: 120,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 30, pot: 75 }
    ] },
  { name: 'squeeze-aks-no-caller', kind: 'facing-raise', villain: 'rock',
    hero: [C(14, 1), C(13, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 2000, nLive: 2, expect: 'raise', expectRaiseTo: 90,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }
    ] },
  { name: 'preflop-prize-figure', kind: 'facing-preflop', villain: 'rock',
    hero: [C(11, 1), C(11, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 90, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }
    ],
    expectWord: 'Pay 90 to win 120', grossCheck: true },
  { name: '3bet-jj-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(11, 1), C(11, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 200, pot: 245 }
    ],
    expectWord: 'Pay 200 to win 230' },
  { name: '3bet-ako-maniac-25bb-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(14, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 90, heroStack: 220, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }
    ] },
  { name: '3bet-aqs-maniac-25bb-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(14, 0), C(12, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 90, heroStack: 220, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }
    ] },
  { name: '3bet-jj-maniac-25bb-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(11, 1), C(11, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 90, heroStack: 220, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }
    ] },
  { name: '3bet-ako-lag-25bb-call', kind: 'facing-preflop', villain: 'lag',
    hero: [C(14, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 90, heroStack: 220, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }
    ] },
  { name: '3bet-aqo-maniac-25bb-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 90, heroStack: 220, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }
    ] },
  { name: '3bet-kqs-rock-25bb-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(13, 1), C(12, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 90, heroStack: 220, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }
    ],
    expectWord: 'Pay 90 to win 120' },
  { name: '3bet-aqo-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 200, pot: 245 }
    ] },
  { name: '3bet-jts-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(11, 2), C(10, 2)], board: [], street: 'preflop',
    potBefore: 30, bet: 90, heroStack: 2000, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 90, pot: 135 }
    ] },
  { name: '3bet-99-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(9, 1), C(9, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 200, heroStack: 2000, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 200, pot: 245 }
    ] },
  { name: '3bet-oop-jj-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(11, 1), C(11, 0)], board: [], street: 'preflop',
    potBefore: 15, bet: 200, heroStack: 2000, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet', button: 5,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 200, pot: 245 }
    ] },
  { name: '3bet-oop-jj-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(11, 1), C(11, 0)], board: [], street: 'preflop',
    potBefore: 15, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'threeBet', button: 5,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 200, pot: 245 }
    ] },
  { name: 'open-55-ahead', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(5, 1), C(5, 0)], board: [], street: 'preflop',
    potBefore: 15, bet: 200, heroStack: 2000, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 200, pot: 215 }
    ] },
  { name: 'open-shove-rock-qq-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 3000, heroStack: 3000, villainStack: 0, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 3000, pot: 3015 }
    ] },
  { name: 'open-shove-maniac-qq-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 3000, heroStack: 3000, villainStack: 0, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 3000, pot: 3015 }
    ] },
  { name: 'open-shove-amogh-qq-fold', kind: 'facing-preflop', villain: 'amogh',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'amoghShove',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }
    ] },
  { name: 'open-shove-amogh-kk-call', kind: 'facing-preflop', villain: 'amogh',
    hero: [C(13, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'amoghShove',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }
    ] },
  { name: 'open-shove-amogh-aa-call', kind: 'facing-preflop', villain: 'amogh',
    hero: [C(14, 0), C(14, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'amoghShove',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }
    ] },
  { name: 'open-shove-amogh-aks-fold', kind: 'facing-preflop', villain: 'amogh',
    hero: [C(14, 0), C(13, 0)], board: [], street: 'preflop',
    potBefore: 15, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'amoghShove',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }
    ] },
  { name: 'open-12x-rock-qq-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 120, heroStack: 3000, villainStack: 2900, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 120, pot: 135 }
    ] },
  { name: 'open-10x-rock-aa-raise', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(14, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroStack: 3000, villainStack: 2900, nLive: 2, expect: 'raise', expectRaiseTo: 300,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 115 }
    ] },
  { name: 'bluff-3bet-big-open-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(5, 0)], board: [], street: 'preflop',
    potBefore: 15, bet: 80, heroStack: 100, villainStack: 1920, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 80, pot: 95 }
    ], grossCheck: true },
  { name: 'bluff-3bet-rock-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(5, 0)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 100, villainStack: 2970, nLive: 2, expect: 'fold',
    grossCheck: true,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }
    ] },
  { name: 'bluff-3bet-maniac-shallow-raise', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(14, 0), C(5, 0)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 3000, villainStack: 470, nLive: 2, expect: 'raise', expectRaiseTo: 90,
    expectWord: 'short stack',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }
    ] },
  { name: 'iso-3-limpers-60', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(14, 1)], board: [], street: 'preflop',
    potBefore: 45, bet: 10, heroStack: 2000, nLive: 4, expect: 'raise', expectWord: 'to ~ 60', expectRaiseTo: 60,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 15 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 10, pot: 35 }
    ] },
  { name: 'iso-1-limper-40', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(14, 1)], board: [], street: 'preflop',
    potBefore: 25, bet: 10, heroStack: 2000, nLive: 3, expect: 'raise', expectWord: 'to ~ 40', expectRaiseTo: 40,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 15 }
    ] },
  { name: 'bb-aa-3-limpers-60', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(14, 1)], board: [], street: 'preflop',
    potBefore: 45, bet: 10, heroBet: 10, heroStack: 2000, nLive: 4, button: 6, expect: 'raise', expectWord: 'to ~ 60', expectRaiseTo: 60,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 15 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 10, pot: 35 }
    ] },
  { name: 'bb-aks-1-limper-40', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(12, 0)], board: [], street: 'preflop',
    potBefore: 25, bet: 10, heroBet: 10, heroStack: 2000, nLive: 3, button: 6, expect: 'raise', expectWord: 'to ~ 40', expectRaiseTo: 40,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 15 }
    ] },
  { name: 'bb-jj-2-limpers-50', kind: 'facing-preflop', villain: 'rock',
    hero: [C(11, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 35, bet: 10, heroBet: 10, heroStack: 2000, nLive: 4, button: 6, expect: 'raise', expectWord: 'to ~ 50', expectRaiseTo: 50,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'call', bet: 10, pot: 15 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 }
    ] },
  { name: 'bb-aa-no-limpers-25-30', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(14, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 10, heroBet: 10, heroStack: 2000, nLive: 2, button: 6, expect: 'raise', expectWord: 'no one raised',
    timeline: [] },
  { name: '3bet-shove-rock-qq-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 3000, heroStack: 3000, villainStack: 0, nLive: 3, expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 3000, pot: 45 }
    ] },
  { name: '3bet-shove-rock-aa-call', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(14, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 3000, heroStack: 3000, villainStack: 0, nLive: 3, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 3000, pot: 45 }
    ] },
  { name: '3bet-rock-qq-raise', kind: 'facing-preflop', villain: 'rock',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 90, heroStack: 2000, villainStack: 1910, nLive: 3, expect: 'raise', expectRaiseTo: 207,
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 }
    ] },
  { name: '4bet-shove-rock-qq-call', kind: 'facing-preflop', villain: 'rock',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 3000, heroStack: 3000, villainStack: 0, nLive: 3, expect: 'call', grossCheck: true, grossWhich: 'fourBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 3000, pot: 435 }
    ] },
  { name: '4bet-shove-rock-aa-call', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(14, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 3000, heroStack: 3000, villainStack: 0, nLive: 3, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 3000, pot: 435 }
    ] },
  { name: '4bet-rock-qq-raise', kind: 'facing-preflop', villain: 'rock',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 600, heroStack: 2700, villainStack: 2700, nLive: 3, expect: 'raise', grossCheck: true, grossWhich: 'fourBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 600, pot: 735 }
    ] },
  { name: '4bet-maniac-ako-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(14, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 300, heroStack: 2000, nLive: 3, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 }
    ] },
  { name: '4bet-maniac-ako-25bb-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(14, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 300, heroStack: 250, heroBet: 90, villainStack: 2000, nLive: 3, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 }
    ] },
  { name: '4bet-maniac-jj-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(11, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 300, heroStack: 2000, nLive: 3, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 }
    ] },
  { name: '4bet-maniac-qq-raise', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 300, heroStack: 2000, nLive: 3, expect: 'raise',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 }
    ] },
  { name: '4bet-shove-maniac-ako-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(14, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 435 }
    ] },
  { name: '4bet-shove-rock-ako-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'fold', grossCheck: true, grossWhich: 'fourBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 435 }
    ] },
  { name: '4bet-rock-aqo-call', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 300, heroStack: 2000, nLive: 3, expect: 'call', grossCheck: true, grossWhich: 'fourBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 }
    ] },
  { name: '4bet-shove-amogh-qq-fold', kind: 'facing-preflop', villain: 'amogh',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'fold', grossCheck: true, grossWhich: 'amoghShove',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 435 }
    ] },
  { name: '4bet-shove-amogh-kk-call', kind: 'facing-preflop', villain: 'amogh',
    hero: [C(13, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 300, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'call', grossCheck: true, grossWhich: 'amoghShove',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 90, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 300, pot: 135 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 435 }
    ] },
  { name: 'ato-rock-2callers-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(10, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 2000, villainStack: 3000, nLive: 4, expect: 'fold',
    grossCheck: true,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 30, pot: 75 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 30, pot: 105 }
    ] },
  { name: 'kqo-rock-2callers-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(13, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 2000, villainStack: 3000, nLive: 4, expect: 'fold',
    grossCheck: true,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 30, pot: 75 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 30, pot: 105 }
    ] },
  { name: 'jts-lag-2callers-call', kind: 'facing-preflop', villain: 'lag',
    hero: [C(11, 0), C(10, 0)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 2000, villainStack: 3000, nLive: 4, expect: 'call',
    grossCheck: true,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 30, pot: 75 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 30, pot: 105 }
    ] },
  { name: 'aqo-rock-station-caller-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, villainStack: 3000, nLive: 3, expect: 'fold',
    grossCheck: true, grossWhich: 'openCallers', seatArchetypes: { 2: 'station' },
    callerInfo: [{ aggression: 0.2, callTier: 5, threeBetTier: 2, villainId: 'station',
      pos: 0.8, need: 25 / 65, openBB: 2.5, sd: 0.65 }],
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: 'kqo-shark-station-caller-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(13, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, villainStack: 3000, nLive: 3, expect: 'call',
    grossCheck: true, grossWhich: 'openCallers', seatArchetypes: { 2: 'station' },
    callerInfo: [{ aggression: 0.2, callTier: 5, threeBetTier: 2, villainId: 'station',
      pos: 0.8, need: 25 / 65, openBB: 2.5, sd: 0.65 }],
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: 'ato-alice-station-caller-fold', kind: 'facing-preflop', villain: 'alice',
    hero: [C(14, 0), C(10, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, villainStack: 3000, nLive: 3, expect: 'fold',
    grossCheck: true, grossWhich: 'openCallers', seatArchetypes: { 2: 'station' },
    callerInfo: [{ aggression: 0.2, callTier: 5, threeBetTier: 2, villainId: 'station',
      pos: 0.8, need: 25 / 65, openBB: 2.5, sd: 0.65 }],
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: '99-maniac-station-caller-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(9, 0), C(9, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, villainStack: 3000, nLive: 3, expect: 'call',
    grossCheck: true, grossWhich: 'openCallers', seatArchetypes: { 2: 'station' },
    callerInfo: [{ aggression: 0.2, callTier: 5, threeBetTier: 2, villainId: 'station',
      pos: 0.8, need: 25 / 65, openBB: 2.5, sd: 0.65 }],
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: 'aqo-shark-2callers-weighted-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, villainStack: 3000, nLive: 4, expect: 'call',
    grossCheck: true, grossWhich: 'openCallers',
    seatArchetypes: { 2: 'station', 3: 'donald' },
    callerInfo: [
      { aggression: 0.2, callTier: 5, threeBetTier: 2, villainId: 'station',
        pos: 0.4625, need: 25 / 65, openBB: 2.5, sd: 0.65 },
      { aggression: 0.45, callTier: 3, threeBetTier: 2, villainId: 'donald',
        pos: 0.8, need: 25 / 90, openBB: 2.5, sd: 0.9 }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 25, pot: 90 }
    ] },
  { name: 'aqo-lag-squeeze-station-caller-fold', kind: 'facing-preflop', villain: 'lag',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 25, heroStack: 2000, villainStack: 3000, nLive: 3,
    expect: 'fold', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.8, threeBetTier: 3, villainId: 'lag' },
      { kind: 'call', aggression: 0.2, callTier: 5, threeBetTier: 2, villainId: 'station',
        pos: 0.8, need: 25 / 65, openBB: 2.5, sd: 0.65 }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 165 }
    ] },
  { name: '99-shark-squeeze-station-caller-fold', kind: 'facing-preflop', villain: 'shark',
    hero: [C(9, 0), C(9, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 25, heroStack: 2000, villainStack: 900, nLive: 3,
    expect: 'fold', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'call', aggression: 0.2, callTier: 5, threeBetTier: 2, villainId: 'station',
        pos: 0.8, need: 25 / 65, openBB: 2.5, sd: 0.65 }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 165 }
    ] },
  { name: 'jj-shark-squeeze-station-caller-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(11, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 25, heroStack: 2000, villainStack: 900, nLive: 3,
    expect: 'call', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'call', aggression: 0.2, callTier: 5, threeBetTier: 2, villainId: 'station',
        pos: 0.8, need: 25 / 65, openBB: 2.5, sd: 0.65 }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 165 }
    ] },
  { name: 'aqo-shark-squeeze-rock-opener-fold', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 25, heroStack: 2000, villainStack: 3000, nLive: 3,
    expect: 'fold', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'rock' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'open', openTier: 2, openTierLate: 3, limp: 0.05, villainId: 'rock',
        late: true, nJustCalled: 0 }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 0, action: 'call', bet: 25, pot: 65 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 165 }
    ] },
  { name: 'kqo-shark-squeeze-station-coldcall-fold', kind: 'facing-preflop', villain: 'shark',
    hero: [C(13, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 25, heroStack: 2000, villainStack: 3000, nLive: 3,
    expect: 'fold', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'callBig', aggression: 0.2, callTier: 5, threeBetTier: 2, stubborn: 0.95,
        villainId: 'station', pos: 0.8, need: 100 / 240, openBB: 10, sd: 0.35 }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 140 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 100, pot: 240 }
    ] },
  { name: 'aqo-shark-squeeze-station-coldcall-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 25, heroStack: 2000, villainStack: 3000, nLive: 3,
    expect: 'call', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'callBig', aggression: 0.2, callTier: 5, threeBetTier: 2, stubborn: 0.95,
        villainId: 'station', pos: 0.8, need: 100 / 240, openBB: 10, sd: 0.35 }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 140 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 100, pot: 240 }
    ] },
  { name: '99-shark-squeeze-station-coldcall-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(9, 0), C(9, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 25, heroStack: 2000, villainStack: 900, nLive: 3,
    expect: 'call', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'callBig', aggression: 0.2, callTier: 5, threeBetTier: 2, stubborn: 0.95,
        villainId: 'station', pos: 0.8, need: 100 / 240, openBB: 10, sd: 0.35 }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 140 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 100, pot: 240 }
    ] },
  { name: 'aqo-shark-4bet-station-coldcall-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 230, heroBet: 100, heroStack: 2000, villainStack: 3000, nLive: 3,
    expect: 'call', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'fourBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'callBig', aggression: 0.2, callTier: 5, threeBetTier: 2, stubborn: 0.95,
        villainId: 'station', pos: 0.8, need: 100 / 240, openBB: 10, sd: 0.35 }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 0, action: 'raise', bet: 100, pot: 140 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 100, pot: 240 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 230, pot: 445 }
    ] },
  { name: 'aqo-shark-station-limpcall-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, villainStack: 3000, nLive: 3, expect: 'call',
    grossCheck: true, grossWhich: 'openCallers', limpers: 1,
    seatArchetypes: { 2: 'station' },
    callerInfo: [{ kind: 'limpCall', aggression: 0.2, callTier: 5, threeBetTier: 2,
      openTier: 5, limp: 0.75, nJustCalled: 0, villainId: 'station',
      pos: 0.8, need: 15 / 65, openBB: 2.5, sd: 0.65 }],
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 50 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: 'ato-shark-station-limpcall-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(10, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, villainStack: 3000, nLive: 3, expect: 'call',
    grossCheck: true, grossWhich: 'openCallers', limpers: 1,
    seatArchetypes: { 2: 'station' },
    callerInfo: [{ kind: 'limpCall', aggression: 0.2, callTier: 5, threeBetTier: 2,
      openTier: 5, limp: 0.75, nJustCalled: 0, villainId: 'station',
      pos: 0.8, need: 15 / 65, openBB: 2.5, sd: 0.65 }],
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 50 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: 'kqo-rock-nathan-limpcall-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(13, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, villainStack: 3000, nLive: 3, expect: 'fold',
    grossCheck: true, grossWhich: 'openCallers', limpers: 1,
    seatArchetypes: { 2: 'nathan' },
    callerInfo: [{ kind: 'limpCall', aggression: 0.05, callTier: 5, threeBetTier: 1,
      openTier: 5, limp: 0.6, nJustCalled: 0, villainId: 'nathan',
      pos: 0.8, need: 15 / 65, openBB: 2.5, sd: 0.65 }],
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 50 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: 'reshove-aj-rock-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 100, villainStack: 3000, nLive: 2, expect: 'fold',
    mode: 'tourney', button: 1, grossCheck: true, grossWhich: 'open', openLate: true,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }
    ] },
  { name: 'reshove-aq-rock-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 100, villainStack: 3000, nLive: 2, expect: 'fold',
    mode: 'tourney', button: 1, grossCheck: true, grossWhich: 'open', openLate: true,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }
    ] },
  { name: 'reshove-jj-rock-late-raise', kind: 'facing-preflop', villain: 'rock',
    hero: [C(11, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 100, villainStack: 3000, nLive: 2, expect: 'raise',
    mode: 'tourney', button: 1, grossCheck: true, grossWhich: 'open', openLate: true,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }
    ] },
  { name: 'reshove-aj-lag-shove', kind: 'facing-preflop', villain: 'lag',
    hero: [C(14, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 100, villainStack: 3000, nLive: 2, expect: 'raise',
    mode: 'tourney', button: 1,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }
    ] },
  { name: 'reshove-ak-rock-shove', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(13, 0)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 100, villainStack: 3000, nLive: 2, expect: 'raise',
    mode: 'tourney', button: 1,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }
    ] },
  { name: 'reshove-ako-rock-late-raise', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 30, heroStack: 100, villainStack: 3000, nLive: 2, expect: 'raise',
    mode: 'tourney', button: 1, grossCheck: true, grossWhich: 'open', openLate: true,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 }
    ] },
  { name: 'smallbet-strong-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 0), C(11, 1)], board: Q725, street: 'turn',
    potBefore: 800, bet: 100, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 350, pot: 800 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 900 }
    ] },
  { name: 'smallbet-capped-rock-raise', kind: 'facing-raise', villain: 'rock',
    hero: [C(12, 0), C(11, 1)], board: Q725, street: 'turn',
    potBefore: 800, bet: 100, heroStack: 2000, nLive: 2, expect: 'raise', expectRaiseTo: 300,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 100, pot: 500 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 900 }
    ] },
  { name: 'smallbet-tight-preflop-raise-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 0), C(11, 1)], board: [C(12, 2), C(7, 1), C(2, 0)], street: 'flop',
    potBefore: 100, bet: 25, heroStack: 2000, nLive: 2, expect: 'call',
    grossCheck: true,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 25, pot: 125 }
    ] },
  { name: 'smallbet-wide-preflop-raise-raise', kind: 'facing-raise', villain: 'lag',
    hero: [C(12, 0), C(11, 1)], board: [C(12, 2), C(7, 1), C(2, 0)], street: 'flop',
    potBefore: 100, bet: 25, heroStack: 2000, nLive: 2, expect: 'raise', expectRaiseTo: 75,
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 25, pot: 125 }
    ] },
  { name: 'iso-aqo-1limper-oop-raise', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 25, bet: 10, heroStack: 2000, nLive: 3, button: 3, expect: 'raise', expectWord: 'to ~ 40', expectRaiseTo: 40,
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 }
    ] },
  { name: 'iso-aqo-1limper-bb-raise', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 25, bet: 10, heroBet: 10, heroStack: 2000, nLive: 3, button: 6, expect: 'raise', expectWord: 'to ~ 40', expectRaiseTo: 40,
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 }
    ] },
  { name: 'iso-aqo-2limpers-bb-raise', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 35, bet: 10, heroBet: 10, heroStack: 2000, nLive: 4, button: 6, expect: 'raise', expectWord: 'to ~ 50', expectRaiseTo: 50,
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 10, pot: 35 }
    ] },
  { name: '3bet-shove-jj-maniac-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(11, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'call',
    grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 45 }
    ] },
  { name: '3bet-shove-aqs-maniac-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(14, 0), C(12, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'call',
    grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 45 }
    ] },
  { name: '3bet-shove-jj-rock-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(11, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'fold',
    grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 30, pot: 15 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 45 }
    ] },
  { name: 'nut-raise-allin', kind: 'facing-raise', villain: 'lag',
    hero: [C(5, 0), C(2, 1)], board: [C(9, 0), C(8, 1), C(7, 2), C(6, 3)], street: 'turn',
    potBefore: 500, bet: 400, heroStack: 1200, nLive: 2, expect: 'raise', expectRaiseTo: 1200,
    expectWord: 'All-in',
    timeline: betTimeline('turn', 400, 500) },
  { name: 'nut-raise-station-4x', kind: 'facing-raise', villain: 'station',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1), C(2, 0), C(9, 1)],
    street: 'river', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 1000,
    timeline: betTimeline('river', 250, 500) },
  { name: 'smallbet-station-3x', kind: 'facing-raise', villain: 'station',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1), C(2, 0), C(9, 1)],
    street: 'river', potBefore: 500, bet: 150, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 450,
    expectWord: '3× their bet',
    timeline: betTimeline('river', 150, 500) },
  { name: 'nut-raise-nathan-4x', kind: 'facing-raise', villain: 'nathan',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1), C(2, 0), C(9, 1)],
    street: 'river', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 1000,
    timeline: betTimeline('river', 250, 500) },
  { name: 'veto-nut-carveout', kind: 'facing-raise', villain: 'nathan',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1), C(2, 0), C(9, 1)],
    street: 'river', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 1000,
    timeline: riverTimeline(266, 355, 250, 500) },
  { name: 'nut-raise-rock-3x-control', kind: 'facing-raise', villain: 'rock',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1), C(2, 0), C(9, 1)],
    street: 'river', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 750,
    timeline: betTimeline('river', 250, 500) },
  { name: 'nut-raise-station-4x-turn', kind: 'facing-raise', villain: 'station',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1), C(2, 0)],
    street: 'turn', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 1000,
    timeline: betTimeline('turn', 250, 500) },
  { name: 'nut-raise-nathan-4x-turn', kind: 'facing-raise', villain: 'nathan',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1), C(2, 0)],
    street: 'turn', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 1000,
    timeline: betTimeline('turn', 250, 500) },
  { name: 'nut-raise-rock-3x-turn-control', kind: 'facing-raise', villain: 'rock',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1), C(2, 0)],
    street: 'turn', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 750,
    timeline: betTimeline('turn', 250, 500) },
  { name: 'nut-raise-station-4x-flop', kind: 'facing-raise', villain: 'station',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1)],
    street: 'flop', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 1000,
    timeline: betTimeline('flop', 250, 500) },
  { name: 'nut-raise-nathan-4x-flop', kind: 'facing-raise', villain: 'nathan',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1)],
    street: 'flop', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 1000,
    timeline: betTimeline('flop', 250, 500) },
  { name: 'nut-raise-rock-3x-flop-control', kind: 'facing-raise', villain: 'rock',
    hero: [C(12, 3), C(12, 0)], board: [C(12, 2), C(12, 1), C(7, 1)],
    street: 'flop', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 750,
    timeline: betTimeline('flop', 250, 500) },
  { name: 'madehand-raise-station-4x', kind: 'facing-raise', villain: 'station',
    hero: [C(13, 2), C(9, 2)], board: [C(12, 2), C(7, 2), C(2, 2), C(2, 0)],
    street: 'turn', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 1000,
    timeline: betTimeline('turn', 250, 500) },
  { name: 'draw-mediumbet-short-call', kind: 'facing', villain: 'rock',
    hero: [C(8, 2), C(6, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)], street: 'turn',
    potBefore: 500, bet: 300, heroStack: 900, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 300, 500), grossCheck: true },
  { name: 'set-wet-rock-flop-call', kind: 'facing', villain: 'rock',
    hero: [C(7, 1), C(7, 3)], board: [C(12, 2), C(11, 2), C(7, 0)], street: 'flop',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossCheck: true },
  { name: 'twopair-paired-rock-turn-call', kind: 'facing', villain: 'rock',
    hero: [C(5, 1), C(2, 2)], board: [C(7, 3), C(7, 1), C(2, 0), C(5, 2)], street: 'turn',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 400), grossCheck: true },
  { name: 'trips-paired-rock-flop-call', kind: 'facing', villain: 'rock',
    hero: [C(13, 2), C(12, 0)], board: [C(13, 3), C(13, 1), C(9, 0)], street: 'flop',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossCheck: true },
  { name: 'twopair-772-rock-river-fold', kind: 'facing', villain: 'rock',
    hero: [C(5, 1), C(2, 2)], board: [C(7, 3), C(7, 1), C(2, 0), C(5, 2), C(9, 0)], street: 'river',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'twopair-kk9-rock-river-call', kind: 'facing', villain: 'rock',
    hero: [C(9, 1), C(4, 0)], board: [C(13, 3), C(13, 1), C(9, 0), C(4, 2), C(2, 1)], street: 'river',
    potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossCheck: true },
  { name: 'set-wet-rock-river-fold', kind: 'facing', villain: 'rock',
    hero: [C(7, 1), C(7, 3)], board: [C(12, 2), C(11, 2), C(7, 0), C(9, 1), C(13, 3)], street: 'river',
    potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'smallbet-raise-allin', kind: 'facing-raise', villain: 'lag',
    hero: [C(12, 0), C(11, 1)], board: Q725, street: 'turn',
    potBefore: 500, bet: 100, heroStack: 300, nLive: 2, expect: 'raise', expectRaiseTo: 300,
    expectWord: 'All-in',
    timeline: betTimeline('turn', 100, 500) },
  { name: 'veto-multiway-blank', kind: 'facing-exact', villain: 'nathan',
    hero: [C(4, 1), C(9, 0)], board: RIVER_2, street: 'river',
    potBefore: 887, bet: 669, heroStack: 669, villainStack: 0, nLive: 3, expect: 'call',
    timeline: riverTimeline(266, 355, 669, 887), exactPool: true, multiOpp: 2, mixedPool: true },
  { name: 'fake-nut-straight-veto-call', kind: 'facing-exact', villain: 'nathan',
    hero: [C(10, 0), C(5, 0)], board: [C(9, 1), C(8, 1), C(7, 2), C(6, 3), C(3, 1)],
    street: 'river', potBefore: 887, bet: 669, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'call',
    timeline: riverTimeline(266, 355, 669, 887), exactPool: true },
  { name: 'true-nut-straight-veto-raise', kind: 'facing-raise', villain: 'nathan',
    hero: [C(14, 0), C(13, 0)], board: [C(12, 2), C(11, 3), C(10, 1), C(9, 0), C(2, 1)],
    street: 'river', potBefore: 887, bet: 669, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'raise', expectRaiseTo: 2000, expectWord: 'All-in',
    timeline: riverTimeline(266, 355, 669, 887) },
  { name: 'madehand-flush-trapper-call', kind: 'facing', villain: 'nathan',
    hero: [C(14, 1), C(13, 1)], board: [C(12, 1), C(11, 1), C(9, 1), C(7, 3), C(7, 2)],
    street: 'river', potBefore: 500, bet: 100, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'call', grossCheck: true,
    timeline: betTimeline('river', 100, 500) },
  { name: 'trapper-flushboard-3rdnut-raise', kind: 'facing-raise', villain: 'nathan',
    hero: [C(11, 2), C(10, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 2)],
    street: 'river', potBefore: 600, bet: 150, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'raise', expectRaiseTo: 450,
    timeline: betTimeline('river', 150, 600) },
  { name: 'trapper-flushboard-4thnut-call', kind: 'facing', villain: 'nathan',
    hero: [C(10, 2), C(8, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 2)],
    street: 'river', potBefore: 600, bet: 150, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'call', grossCheck: true,
    timeline: betTimeline('river', 150, 600) },
  { name: 'trapper-flushboard-topset-fold', kind: 'facing', villain: 'nathan',
    hero: [C(12, 0), C(12, 1)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 2)],
    street: 'river', potBefore: 600, bet: 150, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'fold', grossCheck: true,
    timeline: betTimeline('river', 150, 600) },
  { name: 'secondpair-donald-wet-river-fold', kind: 'facing', villain: 'donald',
    hero: [C(7, 0), C(6, 1)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 2)],
    street: 'river', potBefore: 600, bet: 150, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'fold', grossSmall: true, expectWord: 'makes on the river',
    timeline: betTimeline('river', 150, 600) },
  { name: 'secondpair-donald-dry-river-fold', kind: 'facing', villain: 'donald',
    hero: [C(7, 0), C(6, 1)], board: [C(12, 0), C(7, 1), C(2, 2), C(5, 3), C(13, 1)],
    street: 'river', potBefore: 600, bet: 150, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'fold', grossSmall: true, expectWord: 'makes on the river',
    timeline: betTimeline('river', 150, 600) },
  { name: 'madehand-flush-raise', kind: 'facing-raise', villain: 'lag',
    hero: [C(14, 1), C(13, 1)], board: [C(12, 1), C(11, 1), C(9, 1), C(7, 3), C(7, 2)],
    street: 'river', potBefore: 500, bet: 250, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'raise', expectRaiseTo: 750,
    timeline: betTimeline('river', 250, 500) },
  { name: 'nut-flush-raise-control', kind: 'facing-raise', villain: 'lag',
    hero: [C(14, 1), C(13, 1)], board: [C(12, 1), C(11, 3), C(9, 1), C(7, 0), C(2, 1)],
    street: 'river', potBefore: 500, bet: 250, heroStack: 2000, villainStack: 2000,
    nLive: 2, expect: 'raise', expectRaiseTo: 750,
    timeline: betTimeline('river', 250, 500) },
  { name: 'trips-nuts-flop-raise', kind: 'facing-raise', villain: 'lag',
    hero: [C(7, 1), C(7, 0)], board: [C(7, 2), C(2, 0), C(5, 3)],
    street: 'flop', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 750,
    timeline: betTimeline('flop', 250, 500) },
  { name: 'trips-nuts-turn-raise', kind: 'facing-raise', villain: 'lag',
    hero: [C(13, 1), C(13, 0)], board: [C(13, 2), C(9, 0), C(2, 3), C(5, 1)],
    street: 'turn', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'raise', expectRaiseTo: 750,
    timeline: betTimeline('turn', 250, 500) },
  { name: 'trips-low-flop-call', kind: 'facing-raise', villain: 'lag',
    hero: [C(2, 1), C(2, 0)], board: [C(12, 2), C(7, 1), C(2, 3)],
    street: 'flop', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'call',
    timeline: betTimeline('flop', 250, 500), grossCheck: true },
  { name: 'trips-flushboard-flop-call', kind: 'facing-raise', villain: 'lag',
    hero: [C(7, 1), C(7, 0)], board: [C(7, 2), C(2, 2), C(5, 2)],
    street: 'flop', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'call',
    timeline: betTimeline('flop', 250, 500), grossCheck: true },
  { name: 'trips-straightboard-flop-call', kind: 'facing-raise', villain: 'lag',
    hero: [C(7, 1), C(7, 0)], board: [C(7, 2), C(6, 1), C(5, 3)],
    street: 'flop', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'call',
    timeline: betTimeline('flop', 250, 500), grossCheck: true },
  { name: 'trips-turn-higherset-call', kind: 'facing-raise', villain: 'lag',
    hero: [C(7, 1), C(7, 0)], board: [C(7, 2), C(2, 0), C(5, 3), C(9, 1)],
    street: 'turn', potBefore: 500, bet: 250, heroStack: 2000, nLive: 2,
    expect: 'call',
    timeline: betTimeline('turn', 250, 500), grossCheck: true },
  { name: 'air-vs-maniac-river-fold', kind: 'facing-exact', villain: 'maniac',
    hero: [C(14, 1), C(13, 0)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 200, 400) },
  { name: 'air-vs-lag-river-fold', kind: 'facing-exact', villain: 'lag',
    hero: [C(14, 1), C(13, 0)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 200, 400) },
  { name: 'air-vs-maniac-flop-call', kind: 'facing', villain: 'maniac',
    hero: [C(14, 1), C(13, 0)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 300, 400), grossCheck: true },
  { name: 'air-vs-lag-flop-call', kind: 'facing', villain: 'lag',
    hero: [C(14, 1), C(13, 0)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 300, 400), grossBig: true, expectWord: 'makes on the flop' },
  { name: 'air-vs-maniac-turn-call', kind: 'facing', villain: 'maniac',
    hero: [C(14, 1), C(13, 0)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'air-vs-lag-turn-fold', kind: 'facing', villain: 'lag',
    hero: [C(14, 1), C(13, 0)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'weak-vs-maniac-flop-call', kind: 'facing', villain: 'maniac',
    hero: [C(2, 1), C(6, 0)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 300, 400), grossCheck: true },
  { name: 'weak-vs-lag-flop-fold', kind: 'facing', villain: 'lag',
    hero: [C(2, 1), C(6, 0)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('flop', 200, 400), grossSmall: true, expectWord: 'makes on the flop' },
  { name: 'weak-vs-maniac-turn-call', kind: 'facing', villain: 'maniac',
    hero: [C(2, 1), C(6, 0)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 400), grossCheck: true },
  { name: 'weak-vs-lag-turn-fold', kind: 'facing', villain: 'lag',
    hero: [C(2, 1), C(6, 0)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'weakpair-vs-lag-turn-potbet-call', kind: 'facing', villain: 'lag',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 400), grossBig: true, expectWord: 'makes on the turn' },
  { name: 'weakpair-vs-lag-wet-turn-potbet-call', kind: 'facing', villain: 'lag',
    hero: [C(5, 1), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 400), grossBig: true, expectWord: 'makes on the turn' },
  { name: 'weakpair-vs-shark-turn-potbet-call', kind: 'facing', villain: 'shark',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 400), grossBig: true, expectWord: 'makes on the turn' },
  { name: 'weakpair-vs-shark-wet-turn-potbet-call', kind: 'facing', villain: 'shark',
    hero: [C(5, 1), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 400), grossBig: true, expectWord: 'makes on the turn' },
  { name: 'secondpair-vs-pro-turn-potbet-call', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 400), grossBig: true, expectWord: 'makes on the turn' },
  { name: 'weakpair-vs-pro-wet-turn-potbet-call', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(5, 1), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 400), grossBig: true, expectWord: 'makes on the turn' },
  { name: 'toppair-vs-maniac-turn-potbet-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 400), grossBig: true, expectWord: 'makes on the turn' },
  { name: 'toppair-vs-lag-turn-potbet-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 400), grossBig: true, expectWord: 'makes on the turn' },
  { name: 'weakpair-vs-lag-flop-potbet-call', kind: 'facing', villain: 'lag',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 400, 400), grossBig: true, expectWord: 'makes on the flop' },
  { name: 'weakpair-vs-shark-wet-flop-potbet-call', kind: 'facing', villain: 'shark',
    hero: [C(7, 3), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 400, 400), grossBig: true, expectWord: 'makes on the flop' },
  { name: 'weakpair-vs-pro-wet-flop-potbet-call', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(7, 3), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 400, 400), grossBig: true, expectWord: 'makes on the flop' },
  { name: 'weakpair-vs-lag-wet-flop-potbet-call', kind: 'facing', villain: 'lag',
    hero: [C(7, 3), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 400, 400), grossBig: true, expectWord: 'makes on the flop' },
  { name: 'toppair-vs-maniac-flop-potbet-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 400, 400), grossBig: true, expectWord: 'makes on the flop' },
  { name: 'weakpair-vs-lag-turn-halfbet-fold', kind: 'facing', villain: 'lag',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'weakpair-vs-lag-flop-halfbet-fold', kind: 'facing', villain: 'lag',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('flop', 200, 400), grossSmall: true, expectWord: 'makes on the flop' },
  { name: 'weakpair-vs-pro-turn-halfbet-fold', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'secondpair-vs-lag-turn-halfbet-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'secondpair-vs-lag-wet-flop-halfbet-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 3), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('flop', 200, 400), grossSmall: true, expectWord: 'makes on the flop' },
  { name: 'secondpair-vs-shark-wet-flop-halfbet-call', kind: 'facing', villain: 'shark',
    hero: [C(7, 3), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossSmall: true, expectWord: 'makes on the flop' },
  { name: 'secondpair-vs-maniac-flop-call', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossCheck: true },
  { name: 'secondpair-vs-maniac-flop-potbet-call', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 400, 400), grossCheck: true },
  { name: 'secondpair-vs-lag-flop-call', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 300, 400), grossCheck: true },
  { name: 'secondpair-vs-maniac-turn-call', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 400), grossCheck: true },
  { name: 'secondpair-vs-lag-turn-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'secondpair-vs-rock-turn-fold', kind: 'facing', villain: 'rock',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 600, 400), grossCheck: true },
  { name: 'weakpair-river-vs-maniac-call', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 0)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'weakpair-river-vs-lag-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 0)],
    street: 'river', potBefore: 400, bet: 100, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 100, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'weakpair-river-vs-rock-fold', kind: 'facing', villain: 'rock',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 0)],
    street: 'river', potBefore: 400, bet: 100, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 100, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'gambler-secondpair-river-dry-fold', kind: 'facing', villain: 'gambler',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'maniac-weakpair-river-wet-call', kind: 'facing', villain: 'maniac',
    hero: [C(7, 1), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'lag-toppair-river-dry-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'rock-toppair-river-dry-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'pro-secondpair-river-wet-call', kind: 'facing', villain: 'pro',
    hero: [C(11, 0), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'rohan-weakpair-river-dry-call', kind: 'facing', villain: 'rohan',
    hero: [C(2, 1), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'rohan-air-river-dry-call', kind: 'facing', villain: 'rohan',
    hero: [C(14, 1), C(13, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'rohan-air-river-wet-call', kind: 'facing', villain: 'rohan',
    hero: [C(14, 0), C(13, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'rohan-air-flop-wet-call', kind: 'facing', villain: 'rohan',
    hero: [C(13, 3), C(3, 0)], board: [C(12, 1), C(11, 1), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossSmall: true, expectWord: 'makes on the flop' },
  { name: 'rohan-weakpair-flop-dry-call', kind: 'facing', villain: 'rohan',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossSmall: true, expectWord: 'makes on the flop' },
  { name: 'rohan-air-turn-wet-call', kind: 'facing', villain: 'rohan',
    hero: [C(13, 3), C(3, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'rohan-weakpair-turn-wet-call', kind: 'facing', villain: 'rohan',
    hero: [C(5, 1), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'rohan-air-turn-dry-fold', kind: 'facing', villain: 'rohan',
    hero: [C(9, 0), C(10, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'rohan-multiway-weakpair-flop-dry-caller-call', kind: 'facing', villain: 'rohan',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'flop', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-weakpair-flop-dry-behind-call', kind: 'facing', villain: 'rohan',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('flop', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-air-flop-dry-behind-fold', kind: 'facing', villain: 'rohan',
    hero: [C(9, 0), C(10, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('flop', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-secondpair-turn-dry-caller-call', kind: 'facing', villain: 'rohan',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-weakpair-turn-dry-behind-call', kind: 'facing', villain: 'rohan',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-weakpair-turn-wet-behind-call', kind: 'facing', villain: 'rohan',
    hero: [C(5, 1), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2)],
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-secondpair-river-dry-caller-fold', kind: 'facing', villain: 'rohan',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-secondpair-river-dry-behind-call', kind: 'facing', villain: 'rohan',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-secondpair-river-wet-behind-call', kind: 'facing', villain: 'rohan',
    hero: [C(11, 0), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-toppair-river-wet-caller-call', kind: 'facing', villain: 'rohan',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-toppair-river-wet-behind-call', kind: 'facing', villain: 'rohan',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-toppair-river-wet2-behind-call', kind: 'facing', villain: 'rohan',
    hero: [C(13, 2), C(14, 1)], board: [C(13, 1), C(10, 1), C(8, 0), C(4, 1), C(2, 2)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rohan-multiway-weakpair-river-dry-behind-fold', kind: 'facing', villain: 'rohan',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rock-multiway-toppair-river-big-caller-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 500, pot: 1000 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 500, pot: 1500 }
    ], grossBigMulti: true, expectWord: 'big bets' },
  { name: 'rock-multiway-toppair-river-big-behind-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 500, 500), grossBigMulti: true, expectWord: 'big bets' },
  { name: 'rock-multiway-secondpair-river-big-caller-call', kind: 'facing', villain: 'rock',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 500, pot: 1000 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 500, pot: 1500 }
    ], grossBigMulti: true, expectWord: 'big bets' },
  { name: 'rock-multiway-secondpair-river-big-behind-call', kind: 'facing', villain: 'rock',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 500, 500), grossBigMulti: true, expectWord: 'big bets' },
  { name: 'lag-multiway-toppair-river-big-caller-fold', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 500, pot: 1000 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 500, pot: 1500 }
    ], grossBigMulti: true, expectWord: 'big bets' },
  { name: 'lag-multiway-toppair-river-big-behind-fold', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 500, 500), grossBigMulti: true, expectWord: 'big bets' },
  { name: 'lag-multiway-secondpair-river-big-caller-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 500, pot: 1000 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 500, pot: 1500 }
    ], grossBigMulti: true, expectWord: 'big bets' },
  { name: 'lag-multiway-secondpair-river-big-behind-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 500, 500), grossBigMulti: true, expectWord: 'big bets' },
  { name: 'lag-multiway-toppair-river-small-caller-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'lag-multiway-toppair-river-small-behind-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'lag-multiway-secondpair-river-small-caller-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'lag-multiway-secondpair-river-small-behind-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rock-multiway-toppair-river-small-caller-fold', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rock-multiway-toppair-river-small-behind-fold', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rock-multiway-secondpair-river-small-caller-fold', kind: 'facing', villain: 'rock',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'rock-multiway-secondpair-river-small-behind-fold', kind: 'facing', villain: 'rock',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'lag-multiway-toppair-river-wet-small-caller-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'lag-multiway-toppair-river-wet-small-behind-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'lag-multiway-toppair-turn-small-caller-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: Q725,
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 200, pot: 700 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 200, pot: 900 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'lag-multiway-toppair-turn-small-behind-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: Q725,
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'nonnutdraw-donald-multiway-turn-small-call', kind: 'facing', villain: 'donald',
    hero: [C(9, 2), C(8, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'nutdraw-donald-multiway-turn-small-call', kind: 'facing', villain: 'donald',
    hero: [C(14, 2), C(13, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'nutdraw-lag-multiway-turn-overbet-call', kind: 'facing', villain: 'lag',
    hero: [C(14, 2), C(13, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 500, bet: 700, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 700, 500), grossOverMulti: true, expectWord: 'overbets' },
  { name: 'rock-multiway-toppair-river-big-wet-behind-fold', kind: 'facing', villain: 'rock',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 500, 500), grossBigMulti: true, expectWord: 'big bets' },
  { name: 'lag-multiway-toppair-river-big-wet-caller-fold', kind: 'facing', villain: 'lag',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 500, bet: 500, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 500, pot: 1000 },
      { t: 'action', street: 'river', player: 2, action: 'call', bet: 500, pot: 1500 }
    ], grossBigMulti: true, expectWord: 'big bets' },
  { name: 'weakpair-vs-donald-flop-halfbet-fold', kind: 'facing', villain: 'donald',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('flop', 200, 400), grossSmall: true, expectWord: 'makes on the flop' },
  { name: 'weakpair-vs-donald-wet-flop-halfbet-fold', kind: 'facing', villain: 'donald',
    hero: [C(7, 3), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('flop', 200, 400), grossSmall: true, expectWord: 'makes on the flop' },
  { name: 'secondpair-vs-donald-turn-halfbet-fold', kind: 'facing', villain: 'donald',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'weakpair-vs-donald-turn-halfbet-fold', kind: 'facing', villain: 'donald',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'weakpair-vs-donald-wet-turn-halfbet-fold', kind: 'facing', villain: 'donald',
    hero: [C(5, 1), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'secondpair-vs-donald-river-halfbet-fold', kind: 'facing', villain: 'donald',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 200, 400), grossSmall: true, expectWord: 'makes on the river' },
  { name: 'weakpair-vs-donald-river-potbet-call', kind: 'facing', villain: 'donald',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 400, 400), grossBig: true, expectWord: 'makes on the river' },
  { name: 'secondpair-vs-donald-flop-halfbet-call', kind: 'facing', villain: 'donald',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossSmall: true, expectWord: 'makes on the flop' },
  { name: 'toppair-vs-donald-river-potbet-call', kind: 'facing', villain: 'donald',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 400, 400), grossBig: true, expectWord: 'makes on the river' },
  { name: 'toppair-vs-maniac-raise-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'secondpair-vs-maniac-raise-fold', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'weakpair-vs-maniac-raise-fold', kind: 'facing', villain: 'maniac',
    hero: [C(2, 3), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'air-vs-maniac-raise-fold', kind: 'facing', villain: 'maniac',
    hero: [C(13, 3), C(3, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-maniac-raise-fold-wet', kind: 'facing', villain: 'maniac',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'secondpair-vs-maniac-raise-fold-wet', kind: 'facing', villain: 'maniac',
    hero: [C(11, 0), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'weakpair-vs-maniac-raise-fold-wet', kind: 'facing', villain: 'maniac',
    hero: [C(7, 3), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'air-vs-maniac-raise-fold-wet', kind: 'facing', villain: 'maniac',
    hero: [C(13, 3), C(3, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'nutflush-vs-maniac-raise-raise', kind: 'facing-raise', villain: 'maniac',
    hero: [C(7, 1), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'raise',
    expectRaiseTo: 1800, expectWord: 'for value',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ] },
  { name: 'toppair-vs-donald-overbet-call-flop', kind: 'facing', villain: 'donald',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 1)],
    street: 'flop', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'secondpair-vs-donald-overbet-call-flop', kind: 'facing', villain: 'donald',
    hero: [C(11, 0), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 1)],
    street: 'flop', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'weakpair-vs-donald-overbet-fold-flop', kind: 'facing', villain: 'donald',
    hero: [C(7, 3), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 1)],
    street: 'flop', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('flop', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'air-vs-donald-overbet-fold-flop', kind: 'facing', villain: 'donald',
    hero: [C(13, 3), C(3, 0)], board: [C(12, 1), C(11, 1), C(7, 1)],
    street: 'flop', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('flop', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'toppair-vs-donald-overbet-call-turn', kind: 'facing', villain: 'donald',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'secondpair-vs-donald-overbet-fold-turn', kind: 'facing', villain: 'donald',
    hero: [C(11, 0), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'weakpair-vs-donald-overbet-fold-turn', kind: 'facing', villain: 'donald',
    hero: [C(7, 3), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'air-vs-donald-overbet-fold-turn', kind: 'facing', villain: 'donald',
    hero: [C(13, 3), C(3, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'toppair-vs-donald-overbet23-call-flop', kind: 'facing', villain: 'donald',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 1)],
    street: 'flop', potBefore: 400, bet: 920, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 920, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'secondpair-vs-donald-overbet23-call-flop', kind: 'facing', villain: 'donald',
    hero: [C(11, 0), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 1)],
    street: 'flop', potBefore: 400, bet: 920, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 920, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'toppair-vs-donald-overbet23-call-turn', kind: 'facing', villain: 'donald',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 920, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 920, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'secondpair-vs-donald-overbet23-fold-turn', kind: 'facing', villain: 'donald',
    hero: [C(11, 0), C(14, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 920, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 920, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'toppair-river-vs-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(11, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 0)],
    street: 'river', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 300, 400), grossBig: true },
  { name: 'toppair-river-large-vs-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 0)],
    street: 'river', potBefore: 400, bet: 340, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 340, pot: 740 }
    ], grossBig: true },
  { name: 'secondpair-river-bigbet-vs-maniac-fold', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(6, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 0)],
    street: 'river', potBefore: 400, bet: 280, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 680 }
    ], grossBig: true },
  { name: 'toppair-maniac-wet-river-fold', kind: 'facing', villain: 'maniac',
    hero: [C(12, 0), C(14, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-maniac-wet-river-turnbet-fold', kind: 'facing', villain: 'maniac',
    hero: [C(12, 0), C(14, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 500, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 50, pot: 450 },
      { t: 'action', street: 'turn', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 900 }
    ], grossBig: true },
  { name: 'toppair-maniac-dry-river-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'secondpair-maniac-wet-river-fold', kind: 'facing', villain: 'maniac',
    hero: [C(11, 0), C(13, 2)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-shark-dry-river-fold', kind: 'facing', villain: 'shark',
    hero: [C(12, 1), C(14, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-shark-wet-river-fold', kind: 'facing', villain: 'shark',
    hero: [C(12, 0), C(14, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'secondpair-shark-dry-river-fold', kind: 'facing', villain: 'shark',
    hero: [C(7, 3), C(6, 2)], board: Q7259,
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-rohan-dry-river-call', kind: 'facing', villain: 'rohan',
    hero: [C(12, 1), C(14, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-rohan-wet-river-call', kind: 'facing', villain: 'rohan',
    hero: [C(12, 0), C(14, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'secondpair-rohan-dry-river-call', kind: 'facing', villain: 'rohan',
    hero: [C(7, 3), C(6, 2)], board: Q7259,
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-pro-dry-river-fold', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-pro-wet-river-fold', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(12, 0), C(14, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'secondpair-pro-dry-river-fold', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(7, 3), C(6, 2)], board: Q7259,
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-nit-wet-river-fold', kind: 'facing', villain: 'nit', mode: 'tourney',
    hero: [C(12, 0), C(14, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-nit-wet-river-fold-kicker', kind: 'facing', villain: 'nit', mode: 'tourney',
    hero: [C(12, 0), C(13, 0)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBig: true },
  { name: 'toppair-river-bigbet-vs-alice-fold', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(11, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 0)],
    street: 'river', potBefore: 400, bet: 480, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 480, pot: 880 }
    ], grossOver: true, expectWord: 'overbets' },
  { name: 'toppair-river-bigbet-vs-lag-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-kicker-river-bigbet-vs-lag-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(13, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-jack-river-bigbet-vs-lag-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(11, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-river-bigbet-vs-lag-call-wet', kind: 'facing', villain: 'lag',
    hero: [C(12, 0), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-kicker-river-bigbet-vs-lag-call-wet', kind: 'facing', villain: 'lag',
    hero: [C(12, 2), C(13, 3)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'secondpair-river-bigbet-vs-lag-fold', kind: 'facing', villain: 'lag',
    hero: [C(11, 0), C(13, 3)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 480, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 480, pot: 880 }
    ], grossBig: true },
  { name: 'toppair-river-overbet-vs-amogh-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 560, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 560, pot: 960 }
    ], grossOver: true, expectWord: 'overbets' },
  { name: 'toppair-kicker-river-overbet-vs-amogh-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(13, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 560, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 560, pot: 960 }
    ], grossOver: true, expectWord: 'overbets' },
  { name: 'toppair-jack-river-overbet-vs-amogh-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(11, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 560, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 560, pot: 960 }
    ], grossOver: true, expectWord: 'overbets' },
  { name: 'thirdpair-river-bigbet-vs-amogh-fold', kind: 'facing', villain: 'amogh',
    hero: [C(9, 0), C(4, 0)], board: Q7259,
    street: 'river', potBefore: 400, bet: 280, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 680 }
    ], grossCheck: true, expectWord: 'bets on the river' },
  { name: 'toppair-river-overbet-vs-amogh-call-wet', kind: 'facing', villain: 'amogh',
    hero: [C(12, 0), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 560, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 560, pot: 960 }
    ], grossOver: true, expectWord: 'overbets' },
  { name: 'secondpair-river-bigbet-vs-amogh-call-wet', kind: 'facing', villain: 'amogh',
    hero: [C(11, 0), C(13, 3)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }
    ], grossCheck: true, expectWord: 'bets on the river' },
  { name: 'toppair-river-bigbet-vs-donald-fold', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(14, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 480, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 480, pot: 880 }
    ], grossBig: true },
  { name: 'toppair-kicker-river-bigbet-vs-donald-fold', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(13, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 480, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 480, pot: 880 }
    ], grossBig: true },
  { name: 'toppair-jack-river-bigbet-vs-donald-fold', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(11, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 480, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 480, pot: 880 }
    ], grossBig: true },
  { name: 'toppair-river-bigbet-vs-donald-fold-wet', kind: 'facing', villain: 'donald',
    hero: [C(12, 0), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-kicker-river-bigbet-vs-donald-fold-wet', kind: 'facing', villain: 'donald',
    hero: [C(12, 2), C(13, 3)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)],
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'secondpair-river-bigbet-vs-donald-fold', kind: 'facing', villain: 'donald',
    hero: [C(7, 0), C(6, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 280, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 680 }
    ], grossBig: true, expectWord: 'makes on the river' },
  { name: 'toppair-river-bigbet-vs-bully-call', kind: 'facing', villain: 'bully',
    hero: [C(12, 1), C(14, 1)], board: Q7259, mode: 'tourney',
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-kicker-river-bigbet-vs-bully-call', kind: 'facing', villain: 'bully',
    hero: [C(12, 1), C(13, 3)], board: Q7259, mode: 'tourney',
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-jack-river-bigbet-vs-bully-call', kind: 'facing', villain: 'bully',
    hero: [C(12, 1), C(11, 3)], board: Q7259, mode: 'tourney',
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-river-bigbet-vs-bully-fold-wet', kind: 'facing', villain: 'bully',
    hero: [C(12, 0), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)], mode: 'tourney',
    street: 'river', potBefore: 400, bet: 480, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 480, pot: 880 }
    ], grossBig: true },
  { name: 'toppair-kicker-river-bigbet-vs-bully-fold-wet', kind: 'facing', villain: 'bully',
    hero: [C(12, 2), C(13, 3)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)], mode: 'tourney',
    street: 'river', potBefore: 400, bet: 480, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 480, pot: 880 }
    ], grossBig: true },
  { name: 'secondpair-river-bigbet-vs-bully-fold', kind: 'facing', villain: 'bully',
    hero: [C(11, 0), C(13, 3)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)], mode: 'tourney',
    street: 'river', potBefore: 400, bet: 280, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 680 }
    ], grossBig: true },
  { name: 'toppair-river-bigbet-vs-gambler-call', kind: 'facing', villain: 'gambler',
    hero: [C(12, 1), C(14, 1)], board: Q7259, mode: 'tourney',
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-kicker-river-bigbet-vs-gambler-call', kind: 'facing', villain: 'gambler',
    hero: [C(12, 1), C(13, 3)], board: Q7259, mode: 'tourney',
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-jack-river-bigbet-vs-gambler-call', kind: 'facing', villain: 'gambler',
    hero: [C(12, 1), C(11, 3)], board: Q7259, mode: 'tourney',
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-river-bigbet-vs-gambler-call-wet', kind: 'facing', villain: 'gambler',
    hero: [C(12, 0), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)], mode: 'tourney',
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'toppair-kicker-river-bigbet-vs-gambler-call-wet', kind: 'facing', villain: 'gambler',
    hero: [C(12, 2), C(13, 3)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 3)], mode: 'tourney',
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 360, pot: 760 }
    ], grossBig: true },
  { name: 'thirdpair-river-bigbet-vs-gambler-fold', kind: 'facing', villain: 'gambler',
    hero: [C(9, 0), C(4, 0)], board: Q7259, mode: 'tourney',
    street: 'river', potBefore: 400, bet: 280, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 0, action: 'call' },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 280, pot: 680 }
    ], grossBig: true },
  { name: 'overpair-river-vs-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(13, 1), C(13, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 0)],
    street: 'river', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 300, 400), grossCheck: true },
  { name: 'weakpair-river-bottom-control', kind: 'facing', villain: 'maniac',
    hero: [C(2, 1), C(6, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 0)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 200, 400), grossCheck: true },
  { name: 'weakpair-flop-vs-maniac-call', kind: 'facing', villain: 'maniac',
    hero: [C(2, 1), C(6, 0)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossCheck: true },
  { name: 'weakpair-flop-vs-rock-fold', kind: 'facing', villain: 'rock',
    hero: [C(2, 1), C(6, 0)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('flop', 200, 400), grossCheck: true },
  { name: 'weakpair-turn-vs-maniac-small-call', kind: 'facing', villain: 'maniac',
    hero: [C(2, 1), C(6, 0)], board: Q725,
    street: 'turn', potBefore: 400, bet: 100, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 100, 400), grossCheck: true },
  { name: 'weakpair-turn-vs-rock-fold', kind: 'facing', villain: 'rock',
    hero: [C(2, 1), C(6, 0)], board: Q725,
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 200, 400), grossCheck: true },
  { name: 'weakpair-turn-vs-lag-small-fold', kind: 'facing', villain: 'lag',
    hero: [C(2, 1), C(6, 0)], board: Q725,
    street: 'turn', potBefore: 400, bet: 75, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 75, 400), grossSmall: true, expectWord: 'makes on the turn' },
  { name: 'toppair-flop-vs-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(11, 3)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossCheck: true },
  { name: 'toppair-turn-vs-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(11, 3)], board: Q725,
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 400), grossCheck: true },
  { name: 'overpair-flop-vs-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(13, 1), C(13, 3)], board: [C(12, 2), C(7, 2), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossCheck: true },
  { name: 'secondpair-turn-vs-maniac-call', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(6, 3)], board: Q725,
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 400), grossCheck: true },
  { name: 'draw-gutshot-flop-vs-maniac-call', kind: 'facing', villain: 'maniac',
    hero: [C(10, 3), C(8, 0)], board: [C(12, 2), C(11, 2), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('flop', 200, 400), grossCheck: true },
  { name: 'draw-nutfd-turn-vs-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(14, 2), C(13, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 400), grossCheck: true },
  { name: 'draw-nutfd-turn-vs-lag-call', kind: 'facing', villain: 'lag',
    hero: [C(14, 2), C(13, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 300, 400), grossCheck: true },
  { name: 'draw-nutfd-lag-potbet-call', kind: 'facing', villain: 'lag',
    hero: [C(14, 2), C(13, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 400, 400), grossCheck: true },
  { name: 'draw-combo-turn-vs-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(10, 2), C(9, 2)], board: [C(12, 2), C(11, 2), C(7, 0), C(3, 3)],
    street: 'turn', potBefore: 400, bet: 300, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 300, 400), grossCheck: true },
  { name: 'draw-combo-small-turn-vs-rock-call', kind: 'facing', villain: 'rock',
    hero: [C(11, 2), C(10, 2)], board: [C(12, 2), C(9, 1), C(2, 2), C(5, 3)],
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossCheck: true },
  { name: 'toppair-vs-bully-raise-call', kind: 'facing', villain: 'bully',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-bully-raise-fold-wet', kind: 'facing', villain: 'bully',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-gambler-raise-call', kind: 'facing', villain: 'gambler',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-gambler-raise-fold-wet', kind: 'facing', villain: 'gambler',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-shark-raise-call', kind: 'facing', villain: 'shark',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-shark-raise-fold-wet', kind: 'facing', villain: 'shark',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'combo-rock-multiway-turn-small-call', kind: 'facing', villain: 'rock',
    hero: [C(11, 2), C(10, 2)], board: [C(12, 2), C(9, 1), C(2, 2), C(5, 3)],
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossCheck: true, expectWord: 'makes on the turn' },
  { name: 'gutshot-donald-multiway-turn-small-fold', kind: 'facing', villain: 'donald',
    hero: [C(10, 3), C(8, 0)], board: [C(12, 2), C(11, 1), C(7, 0), C(2, 3)],
    street: 'turn', potBefore: 500, bet: 100, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 100, pot: 600 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 100, pot: 700 }
    ], grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'gutshot-rock-multiway-turn-overbet-fold', kind: 'facing', villain: 'rock',
    hero: [C(10, 3), C(8, 0)], board: [C(12, 2), C(11, 1), C(7, 0), C(2, 3)],
    street: 'turn', potBefore: 500, bet: 700, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 700, pot: 1200 },
      { t: 'action', street: 'turn', player: 2, action: 'call', bet: 700, pot: 1900 }
    ], grossCheck: true, expectWord: 'bets on the turn' },
  { name: 'toppair-vs-nit-raise-call', kind: 'facing', villain: 'nit', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-nit-raise-fold-wet', kind: 'facing', villain: 'nit', mode: 'tourney',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-pro-raise-call', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-pro-raise-fold-wet', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-rock-raise-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-rock-raise-fold-wet', kind: 'facing', villain: 'rock',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-station-raise-call', kind: 'facing', villain: 'station',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-station-raise-fold-wet', kind: 'facing', villain: 'station',
    hero: [C(12, 2), C(14, 1)], board: [C(12, 1), C(11, 1), C(7, 0), C(5, 2), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'toppair-vs-nit-turn-raise-call', kind: 'facing', villain: 'nit', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'secondpair-vs-nit-turn-raise-fold', kind: 'facing', villain: 'nit', mode: 'tourney',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'toppair-vs-pro-turn-raise-call', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'secondpair-vs-pro-turn-raise-fold', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'toppair-vs-rock-turn-raise-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'secondpair-vs-rock-turn-raise-fold', kind: 'facing', villain: 'rock',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'toppair-vs-station-turn-raise-call', kind: 'facing', villain: 'station',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'secondpair-vs-station-turn-raise-fold', kind: 'facing', villain: 'station',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'toppair-vs-nit-flop-raise-call', kind: 'facing', villain: 'nit', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'secondpair-vs-nit-flop-raise-fold', kind: 'facing', villain: 'nit', mode: 'tourney',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'toppair-vs-pro-flop-raise-call', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'secondpair-vs-pro-flop-raise-fold', kind: 'facing', villain: 'pro', mode: 'tourney',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'toppair-vs-rock-flop-raise-call', kind: 'facing', villain: 'rock',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'secondpair-vs-rock-flop-raise-fold', kind: 'facing', villain: 'rock',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'toppair-vs-station-flop-raise-call', kind: 'facing', villain: 'station',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'secondpair-vs-station-flop-raise-fold', kind: 'facing', villain: 'station',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'toppair-vs-bully-turn-raise-call', kind: 'facing', villain: 'bully', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'secondpair-vs-bully-turn-raise-fold', kind: 'facing', villain: 'bully', mode: 'tourney',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'toppair-vs-gambler-turn-raise-call', kind: 'facing', villain: 'gambler', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'secondpair-vs-gambler-turn-raise-fold', kind: 'facing', villain: 'gambler', mode: 'tourney',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'toppair-vs-shark-turn-raise-call', kind: 'facing', villain: 'shark',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'secondpair-vs-shark-turn-raise-fold', kind: 'facing', villain: 'shark',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'secondpair-vs-lag-turn-raise-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'toppair-vs-maniac-turn-raise-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'secondpair-vs-maniac-turn-raise-fold', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'toppair-vs-bully-flop-raise-call', kind: 'facing', villain: 'bully', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'secondpair-vs-bully-flop-raise-fold', kind: 'facing', villain: 'bully', mode: 'tourney',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'toppair-vs-gambler-flop-raise-call', kind: 'facing', villain: 'gambler', mode: 'tourney',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'secondpair-vs-gambler-flop-raise-fold', kind: 'facing', villain: 'gambler', mode: 'tourney',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'toppair-vs-shark-flop-raise-call', kind: 'facing', villain: 'shark',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'secondpair-vs-shark-flop-raise-fold', kind: 'facing', villain: 'shark',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'toppair-vs-maniac-flop-raise-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'secondpair-vs-maniac-flop-raise-fold', kind: 'facing', villain: 'maniac',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'toppair-vs-lag-flop-raise-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 1)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'secondpair-vs-lag-flop-raise-fold', kind: 'facing', villain: 'lag',
    hero: [C(7, 0), C(14, 0)], board: [C(12, 2), C(7, 1), C(2, 0)],
    street: 'flop', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'flop', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'flop', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the flop' },
  { name: 'river-twopair-vs-amogh-shove-fold', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 2000, heroBet: 200, heroStack: 1800, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 2000, pot: 2600 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'river-queensfull-vs-amogh-shove-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 2000, heroBet: 200, heroStack: 1800, villainStack: 0, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 2000, pot: 2600 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'turn-twopair-vs-amogh-shove-fold', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 2000, heroBet: 200, heroStack: 1800, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 2000, pot: 2600 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'turn-trips-vs-amogh-shove-fold', kind: 'facing', villain: 'amogh',
    hero: [C(7, 2), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 2000, heroBet: 200, heroStack: 1800, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 2000, pot: 2600 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'draw-nutfd-turn-vs-station-call', kind: 'facing', villain: 'station',
    hero: [C(14, 2), C(13, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossCheck: true },
  { name: 'draw-nonnut-turn-vs-donald-call', kind: 'facing', villain: 'donald',
    hero: [C(9, 2), C(8, 2)], board: [C(12, 2), C(7, 2), C(2, 0), C(5, 3)],
    street: 'turn', potBefore: 500, bet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 200, 500), grossCheck: true },
  { name: 'river-twopair-vs-amogh-lead-shove-fold', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 2000, 400), grossShove: true },
  { name: 'river-queensfull-vs-amogh-lead-shove-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 2000, 400), grossShove: true },
  { name: 'river-twopair-vs-alice-lead-shove-fold', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 2000, 400), grossShove: true },
  { name: 'river-queensfull-vs-alice-lead-shove-call', kind: 'facing', villain: 'alice',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 2000, 400), grossShove: true },
  { name: 'turn-twopair-vs-amogh-lead-shove-fold', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 2000, 400), grossShove: true },
  { name: 'turn-queensfull-vs-amogh-lead-shove-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 2000, 400), grossShove: true },
  { name: 'turn-twopair-vs-alice-lead-shove-fold', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 2000, 400), grossShove: true },
  { name: 'flop-twopair-vs-amogh-lead-shove-fold', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0)],
    street: 'flop', potBefore: 400, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold',
    timeline: betTimeline('flop', 2000, 400), grossShove: true },
  { name: 'river-twopair-vs-donald-overpot-fold', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 440, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'river-queensfull-vs-donald-overpot-raise', kind: 'facing', villain: 'donald',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'raise',
    timeline: betTimeline('river', 440, 400), grossOver: true },
  { name: 'river-trips-vs-donald-overpot-fold', kind: 'facing', villain: 'donald',
    hero: [C(7, 2), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 440, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'river-twopair-vs-donald-bigbet-call', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 360, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 360, 400), grossBig: true },
  { name: 'river-twopair-vs-lag-overpot-fold', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('river', 440, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'river-queensfull-vs-lag-overpot-raise', kind: 'facing', villain: 'lag',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'raise',
    timeline: betTimeline('river', 440, 400), grossOver: true },
  { name: 'river-twopair-vs-gambler-overpot-call', kind: 'facing', villain: 'gambler', mode: 'tourney',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 440, 400), grossOver: true },
  { name: 'river-twopair-vs-bully-overpot-call', kind: 'facing', villain: 'bully', mode: 'tourney',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 440, 400), grossOver: true },
  { name: 'river-twopair-vs-rohan-raise-fold', kind: 'facing', villain: 'rohan',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'river-trips-vs-rohan-raise-call', kind: 'facing', villain: 'rohan',
    hero: [C(7, 2), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the river' },
  { name: 'turn-twopair-vs-rohan-raise-fold', kind: 'facing', villain: 'rohan',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'turn-trips-vs-rohan-raise-call', kind: 'facing', villain: 'rohan',
    hero: [C(7, 2), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }
    ], grossCheck: true, expectWord: 'raises with on the turn' },
  { name: 'turn-twopair-vs-lag-overpot-fold', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'fold',
    timeline: betTimeline('turn', 440, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'turn-queensfull-vs-lag-overpot-raise', kind: 'facing', villain: 'lag',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'raise',
    timeline: betTimeline('turn', 440, 400), grossOver: true },
  { name: 'turn-twopair-vs-gambler-overpot-call', kind: 'facing', villain: 'gambler', mode: 'tourney',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 440, 400), grossOver: true },
  { name: 'turn-twopair-vs-bully-overpot-call', kind: 'facing', villain: 'bully', mode: 'tourney',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 440, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('turn', 440, 400), grossOver: true },
  { name: 'turn-twopair-vs-lag-overpot-multi-fold', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 440, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('turn', 440, 400), grossOverMulti: true, expectWord: 'overbets' },
  { name: 'turn-queensfull-vs-lag-overpot-multi-raise', kind: 'facing', villain: 'lag',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 440, heroStack: 2000, nLive: 3, expect: 'raise',
    timeline: betTimeline('turn', 440, 400), grossOverMulti: true },
  { name: 'turn-twopair-vs-gambler-overpot-multi-call', kind: 'facing', villain: 'gambler', mode: 'tourney',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 420, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('turn', 420, 400), grossOverMulti: true },
  { name: 'turn-twopair-vs-bully-overpot-multi-fold', kind: 'facing', villain: 'bully', mode: 'tourney',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 420, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('turn', 420, 400), grossOverMulti: true, expectWord: 'overbets' },
  { name: 'river-twopair-vs-donald-overpot-multi-fold', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 440, 400), grossOverMulti: true, expectWord: 'overbets' },
  { name: 'river-queensfull-vs-donald-overpot-multi-raise', kind: 'facing', villain: 'donald',
    hero: [C(12, 3), C(12, 1)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 2000, nLive: 3, expect: 'raise',
    timeline: betTimeline('river', 440, 400), grossOverMulti: true },
  { name: 'river-secondpair-vs-donald-small-multi-fold', kind: 'facing', villain: 'donald',
    hero: [C(8, 0), C(7, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 200, 400), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'river-toppair-vs-donald-small-multi-call', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(11, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 200, 400), grossSmallMulti: true, expectWord: 'small bets' },
  { name: 'river-toppair-vs-donald-big-multi-fold', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(11, 0)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('river', 400, 400), grossBigMulti: true, expectWord: 'big bets' },
  { name: 'river-twopair-vs-donald-big-multi-call', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 2), C(7, 1), C(2, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 2000, nLive: 3, expect: 'call',
    timeline: betTimeline('river', 320, 400), grossBigMulti: true, expectWord: 'big bets' },
  { name: 'turn-toppair-vs-donald-overpot-multi-fold', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(11, 0)], board: [C(12, 2), C(7, 2), C(2, 2), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 800, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('turn', 800, 400), grossOverMulti: true, expectWord: 'overbets' },
  { name: 'turn-secondpair-vs-donald-overpot-multi-fold', kind: 'facing', villain: 'donald',
    hero: [C(8, 0), C(7, 0)], board: [C(12, 2), C(7, 2), C(2, 2), C(5, 3)],
    street: 'turn', potBefore: 400, bet: 600, heroStack: 2000, nLive: 3, expect: 'fold',
    timeline: betTimeline('turn', 600, 400), grossOverMulti: true, expectWord: 'overbets' },
  { name: 'river-twopair-vs-alice-overpot-call', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'river-twopair-vs-amogh-overpot-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroStack: 2000, nLive: 2, expect: 'call',
    timeline: betTimeline('river', 600, 400), grossOver: true, expectWord: 'overbets' },
  { name: 'river-toppair-vs-maniac-raise-multi-fold', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    grossRaiseMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-aces-vs-lag-raise-multi-fold', kind: 'facing', villain: 'lag',
    hero: [C(14, 0), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    grossRaiseMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-set-vs-maniac-raise-multi-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 3), C(12, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    grossRaiseMulti: true,
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'turn-toppair-vs-lag-raise-multi-fold', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 3)], board: Q725,
    street: 'turn', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    grossRaiseMulti: true, expectWord: 'raises with on the turn',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-toppair-vs-amogh-raise-multi-fold', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    grossRaiseMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-toppair-vs-donald-raise-multi-fold', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    grossRaiseMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-set-vs-rohan-raise-multi-call', kind: 'facing', villain: 'rohan',
    hero: [C(12, 3), C(12, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    grossRaiseMulti: true,
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-twopair-vs-alice-raise-multi-fold', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'fold',
    grossRaiseMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-toppair-vs-maniac-shove-raise-short-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    grossRaiseShoveShort: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-toppairqj-vs-maniac-shove-raise-short-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(11, 0)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    grossRaiseShoveShort: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-secondpair-vs-maniac-shove-raise-short-fold', kind: 'facing', villain: 'maniac',
    hero: [C(9, 3), C(3, 2)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold',
    grossRaiseShoveShort: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'turn-toppair-vs-lag-shove-raise-short-call', kind: 'facing', villain: 'lag',
    hero: [C(12, 1), C(14, 3)], board: Q725,
    street: 'turn', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    grossRaiseShoveShort: true, expectWord: 'raises with on the turn',
    timeline: [
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-toppair-vs-donald-shove-raise-short-call', kind: 'facing', villain: 'donald',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    grossRaiseShoveShort: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-toppair-vs-amogh-shove-raise-short-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    grossRaiseShoveShort: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-set-vs-rohan-shove-raise-short-call', kind: 'facing', villain: 'rohan',
    hero: [C(12, 3), C(12, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    grossRaiseShoveShort: true,
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-twopair-vs-alice-shove-raise-short-fold', kind: 'facing', villain: 'alice',
    hero: [C(12, 1), C(14, 3)], board: [C(12, 0), C(7, 1), C(7, 0), C(5, 3), C(9, 1)],
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold',
    grossRaiseShoveShort: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-toppair-vs-maniac-shove-raise-short-multi-fold', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'fold',
    grossRaiseShoveShortMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-set-vs-maniac-shove-raise-short-multi-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 3), C(12, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'call',
    grossRaiseShoveShortMulti: true,
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-toppair-vs-amogh-shove-raise-short-multi-fold', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'fold',
    grossRaiseShoveShortMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-set-vs-rohan-shove-raise-short-multi-call', kind: 'facing', villain: 'rohan',
    hero: [C(12, 3), C(12, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'call',
    grossRaiseShoveShortMulti: true,
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-toppair-vs-amogh-cold-raise-multi-fold', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, thirdBet: 200, facedBet: 200, facedPot: 600,
    heroStack: 2000, nLive: 3, expect: 'fold',
    grossRaiseMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 2, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-set-vs-maniac-cold-raise-multi-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 3), C(12, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, thirdBet: 200, facedBet: 200, facedPot: 600,
    heroStack: 2000, nLive: 3, expect: 'call',
    grossRaiseMulti: true,
    timeline: [
      { t: 'action', street: 'river', player: 2, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-toppair-vs-maniac-called-raise-multi-fold', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, thirdBet: 200, facedBet: 200, facedPot: 800,
    heroStack: 2000, nLive: 3, expect: 'fold',
    grossRaiseMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 2, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 0, action: 'call', bet: 200, pot: 800 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1400 }] },
  { name: 'river-toppair-vs-maniac-cold-shove-short-multi-fold', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, thirdBet: 200, facedBet: 200, facedPot: 600,
    heroStack: 2000, villainStack: 0, nLive: 3, expect: 'fold',
    grossRaiseShoveShortMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 2, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-set-vs-maniac-cold-shove-short-multi-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 3), C(12, 1)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, thirdBet: 200, facedBet: 200, facedPot: 600,
    heroStack: 2000, villainStack: 0, nLive: 3, expect: 'call',
    grossRaiseShoveShortMulti: true,
    timeline: [
      { t: 'action', street: 'river', player: 2, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-toppair-vs-maniac-raise-call-caller-first-fold', kind: 'facing', villain: 'maniac',
    villainSeat: 2, callerBet: 600,
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, facedBet: 200, facedPot: 600,
    heroStack: 2000, nLive: 3, expect: 'fold',
    grossRaiseMulti: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 2, action: 'raise', bet: 600, pot: 1200 },
      { t: 'action', street: 'river', player: 1, action: 'call', bet: 600, pot: 1800 }] },
  { name: '3bet-jj-lag-weighted-fold', kind: 'facing-preflop', villain: 'lag',
    hero: [C(11, 1), C(11, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 200, heroStack: 2000, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 200, pot: 245 }] },
  { name: '3bet-jj-lag-shove-weighted-fold', kind: 'facing-preflop', villain: 'lag',
    hero: [C(11, 1), C(11, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 2000, pot: 2045 }] },
  { name: '3bet-qq-lag-shove-weighted-call', kind: 'facing-preflop', villain: 'lag',
    hero: [C(12, 1), C(12, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 2000, pot: 2045 }] },
  { name: '3bet-jj-maniac-shove-weighted-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(11, 1), C(11, 0)], board: [], street: 'preflop',
    potBefore: 30, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 2000, pot: 2045 }] },
  { name: 'open-aqo-alice-late-call', kind: 'facing-preflop', villain: 'alice',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, nLive: 2, button: 6, openLate: true,
    expect: 'call', grossCheck: true, grossWhich: 'open',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 }] },
  { name: 'open-aqo-alice-early-fold', kind: 'facing-preflop', villain: 'alice',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroStack: 2000, nLive: 2, button: 0, openLate: false,
    expect: 'fold', grossCheck: true, grossWhich: 'open',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 }] },
  { name: 'open-kqs-donald-late-raise', kind: 'facing-preflop', villain: 'donald',
    hero: [C(13, 1), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 40, heroStack: 2000, nLive: 2, button: 6, openLate: true,
    expect: 'raise', grossCheck: true, grossWhich: 'open',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 40, pot: 55 }] },
  { name: 'open-aqo-shark-late-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 50, heroStack: 2000, nLive: 2, button: 6, openLate: true,
    expect: 'call', grossCheck: true, grossWhich: 'open',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 50, pot: 65 }] },
  { name: 'open-ato-shark-limpers-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(10, 1)], board: [], street: 'preflop',
    potBefore: 55, bet: 65, heroStack: 2000, nLive: 6, button: 0, limpers: 4,
    expect: 'call', grossCheck: true, grossWhich: 'open',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 10, pot: 35 },
      { t: 'action', street: 'preflop', player: 4, action: 'call', bet: 10, pot: 45 },
      { t: 'action', street: 'preflop', player: 5, action: 'call', bet: 10, pot: 55 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 65, pot: 120 }] },
  { name: 'iso-ats-lag-limpers-call', kind: 'facing-preflop', villain: 'lag',
    hero: [C(14, 1), C(10, 1)], board: [], street: 'preflop',
    potBefore: 45, bet: 78, heroStack: 2000, nLive: 5, button: 4, limpers: 3,
    expect: 'call', grossCheck: true, grossWhich: 'open',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 3, action: 'call', bet: 10, pot: 35 },
      { t: 'action', street: 'preflop', player: 4, action: 'call', bet: 10, pot: 45 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 78, pot: 123 }] },
  { name: 'blind-raise-kqs-shark-fold', kind: 'facing-preflop', villain: 'shark',
    hero: [C(13, 1), C(12, 1)], board: [], street: 'preflop',
    potBefore: 25, bet: 45, heroStack: 2000, nLive: 3, button: 7,
    expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 10, pot: 25 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 45, pot: 70 }] },
  { name: 'open-aqo-shark-big-nolimp-fold', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 65, heroStack: 2000, nLive: 2, button: 0,
    expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 65, pot: 80 }] },
  { name: 'open-qq-alice-late-shove-call', kind: 'facing-preflop', villain: 'alice',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, button: 6, openLate: true,
    expect: 'call', grossCheck: true, grossWhich: 'open',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }] },
  { name: 'open-qq-alice-early-shove-fold', kind: 'facing-preflop', villain: 'alice',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, button: 0, openLate: false,
    expect: 'fold', grossCheck: true, grossWhich: 'open',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }] },
  { name: 'open-jj-alice-late-big-raise', kind: 'facing-preflop', villain: 'alice',
    hero: [C(11, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroStack: 2000, nLive: 2, button: 6, openLate: true,
    expect: 'raise', grossCheck: true, grossWhich: 'open',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 115 }] },
  { name: 'open-kk-alice-early-shove-call', kind: 'facing-preflop', villain: 'alice',
    hero: [C(13, 0), C(13, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, button: 0, openLate: false,
    expect: 'call', grossCheck: true, grossWhich: 'open',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }] },
  { name: 'open-qq-rock-short-shove-call', kind: 'facing-preflop', villain: 'rock',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroStack: 2000, villainStack: 0, nLive: 2, button: 0, pushTier: 3,
    expect: 'call', grossCheck: true, grossWhich: 'push',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 115 }] },
  { name: 'open-tt-rock-short-shove-call', kind: 'facing-preflop', villain: 'rock',
    hero: [C(10, 0), C(10, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroStack: 2000, villainStack: 0, nLive: 2, button: 0, pushTier: 3,
    expect: 'call', grossCheck: true, grossWhich: 'push',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 115 }] },
  { name: 'open-jj-maniac-short-shove-call', kind: 'facing-preflop', villain: 'maniac',
    hero: [C(11, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 120, heroStack: 2000, villainStack: 0, nLive: 2, button: 0, pushTier: 6,
    expect: 'call', grossCheck: true, grossWhich: 'push',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 120, pot: 135 }] },
  { name: 'reshove-tt-lag-short-call', kind: 'facing-preflop', villain: 'lag',
    hero: [C(10, 0), C(10, 1)], board: [], street: 'preflop',
    potBefore: 30, bet: 100, heroStack: 2000, villainStack: 0, nLive: 2, button: 0, pushTier: 3,
    expect: 'call', grossCheck: true, grossWhich: 'push',
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 30, pot: 45 },
      { t: 'action', street: 'preflop', player: 2, action: 'raise', bet: 100, pot: 145 }] },
  { name: 'open-aqo-rock-deep-shove-fold', kind: 'facing-preflop', villain: 'rock',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 2000, heroStack: 2000, villainStack: 0, nLive: 2, button: 0,
    expect: 'fold', grossCheck: true, grossWhich: 'threeBet',
    timeline: [{ t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 2000, pot: 2015 }] },
  { name: 'river-toppair-vs-maniac-bet-call-caller-first-call', kind: 'facing', villain: 'maniac',
    villainSeat: 2, callerBet: 200,
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 200,
    heroStack: 2000, nLive: 3, expect: 'call', expectWord: 'small bets',
    timeline: [
      { t: 'action', street: 'river', player: 2, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'call', bet: 200, pot: 800 }] },
  { name: 'river-toppair-vs-shark-checkraise-call', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(8, 1), C(4, 0), C(2, 3), C(9, 2)],
    street: 'river', potBefore: 600, bet: 1500, heroBet: 300, heroStack: 3000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'after checking first',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'check', bet: 0, pot: 600 },
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 300, pot: 900 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 1500, pot: 2400 }] },
  { name: 'river-toppair-vs-shark-raise-nocheck-fold', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(8, 1), C(4, 0), C(2, 3), C(9, 2)],
    street: 'river', potBefore: 600, bet: 1500, heroBet: 300, heroStack: 3000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 300, pot: 900 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 1500, pot: 2400 }] },
  { name: 'river-tt-vs-shark-checkraise-call', kind: 'facing', villain: 'shark',
    hero: [C(10, 0), C(10, 1)], board: [C(9, 2), C(7, 1), C(4, 0), C(2, 3), C(13, 2)],
    street: 'river', potBefore: 600, bet: 1500, heroBet: 300, heroStack: 3000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'after checking first',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'check', bet: 0, pot: 600 },
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 300, pot: 900 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 1500, pot: 2400 }] },
  { name: 'turn-toppair-vs-shark-checkraise-call', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(8, 1), C(4, 0), C(2, 3)],
    street: 'turn', potBefore: 600, bet: 1500, heroBet: 300, heroStack: 3000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'after checking first',
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 600 },
      { t: 'action', street: 'turn', player: 0, action: 'bet', bet: 300, pot: 900 },
      { t: 'action', street: 'turn', player: 1, action: 'raise', bet: 1500, pot: 2400 }] },
  { name: 'river-toppair-vs-maniac-checkraise-multi-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    grossRaiseMulti: true, expectWord: 'after checking first',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-toppair-vs-maniac-checkraise-shove-short-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 2, expect: 'call',
    grossRaiseShoveShort: true, expectWord: 'after checking first',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-toppair-vs-maniac-checkraise-shove-short-multi-call', kind: 'facing', villain: 'maniac',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 800, heroBet: 200, heroStack: 2000, villainStack: 0, nLive: 3, expect: 'call',
    grossRaiseShoveShortMulti: true, expectWord: 'after checking first',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 800, pot: 1400 }] },
  { name: 'river-toppair-vs-amogh-checkraise-call', kind: 'facing', villain: 'amogh',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(8, 1), C(4, 0), C(2, 3), C(9, 2)],
    street: 'river', potBefore: 600, bet: 1500, heroBet: 300, heroStack: 3000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'after checking first',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'check', bet: 0, pot: 600 },
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 300, pot: 900 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 1500, pot: 2400 }] },
  { name: 'river-toppair-vs-donald-checkraise-call', kind: 'facing', villain: 'donald',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(8, 1), C(4, 0), C(2, 3), C(9, 2)],
    street: 'river', potBefore: 600, bet: 1500, heroBet: 300, heroStack: 3000, nLive: 2, expect: 'call',
    grossCheck: true, expectWord: 'after checking first',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'check', bet: 0, pot: 600 },
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 300, pot: 900 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 1500, pot: 2400 }] },
  { name: 'river-toppair-vs-rohan-checkraise-fold', kind: 'facing', villain: 'rohan',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(8, 1), C(4, 0), C(2, 3), C(9, 2)],
    street: 'river', potBefore: 600, bet: 1500, heroBet: 300, heroStack: 3000, nLive: 2, expect: 'fold',
    grossCheck: true, expectWord: 'raises with on the river',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'check', bet: 0, pot: 600 },
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 300, pot: 900 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 1500, pot: 2400 }] },
  { name: 'river-toppair-vs-amogh-checkraise-multi-call', kind: 'facing', villain: 'amogh',
    hero: [C(12, 1), C(14, 3)], board: Q7259,
    street: 'river', potBefore: 400, bet: 600, heroBet: 200, heroStack: 2000, nLive: 3, expect: 'call',
    grossRaiseMulti: true, expectWord: 'after checking first',
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 0, action: 'bet', bet: 200, pot: 600 },
      { t: 'action', street: 'river', player: 1, action: 'raise', bet: 600, pot: 1200 }] },
  { name: 'river-toppair-vs-shark-triplebarrel-big-fold', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'fold',
    grossBig: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-lag-lone-river-big-call', kind: 'facing', villain: 'lag',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'call',
    grossBig: true,
    timeline: [
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-maniac-triplebarrel-fold', kind: 'facing', villain: 'maniac',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 3000, nLive: 2, expect: 'fold',
    grossBig: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }] },
  { name: 'turn-toppair-vs-shark-doublebarrel-big-fold', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'fold',
    grossBig: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'turn-toppair-vs-shark-lone-turn-big-call', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'call',
    grossBig: true,
    timeline: [
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'turn-toppair-vs-maniac-doublebarrel-big-fold', kind: 'facing', villain: 'maniac',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 400, heroStack: 3000, nLive: 2, expect: 'fold',
    grossBig: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 400, pot: 800 }] },
  { name: 'river-toppair-vs-maniac-triplebarrel-multi-big-fold', kind: 'facing', villain: 'maniac',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 3, expect: 'fold',
    grossBigMulti: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-maniac-triplebarrel-multi-small-call', kind: 'facing', villain: 'maniac',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 3000, nLive: 3, expect: 'call',
    grossSmallMulti: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }] },
  { name: 'river-toppair-vs-shark-triplebarrel-multi-big-fold', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 3, expect: 'fold',
    grossBigMulti: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-donald-triplebarrel-big-fold', kind: 'facing', villain: 'donald',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'fold',
    grossBig: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-alice-triplebarrel-over-fold', kind: 'facing', villain: 'alice',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 500, heroStack: 3000, nLive: 2, expect: 'fold',
    grossOver: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 500, pot: 900 }] },
  { name: 'river-toppair-vs-amogh-triplebarrel-call', kind: 'facing', villain: 'amogh',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'call',
    grossCheck: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-donald-triplebarrel-multi-big-fold', kind: 'facing', villain: 'donald',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 3, expect: 'fold',
    grossBigMulti: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-donald-triplebarrel-multi-small-call', kind: 'facing', villain: 'donald',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 3000, nLive: 3, expect: 'call',
    grossSmallMulti: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }] },
  { name: 'river-toppair-vs-amogh-triplebarrel-multi-over-fold', kind: 'facing', villain: 'amogh',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 500, heroStack: 3000, nLive: 3, expect: 'fold',
    grossOverMulti: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 500, pot: 900 }] },
  { name: 'river-toppair-vs-shark-checkcheck-big-call', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'call',
    grossBig: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-maniac-checkcheck-big-call', kind: 'facing', villain: 'maniac',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 400, heroStack: 3000, nLive: 2, expect: 'call',
    grossBig: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 400, pot: 800 }] },
  { name: 'turn-toppair-vs-shark-checkflop-big-call', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'call',
    grossBig: true, expectWord: 'after checking the flop',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-maniac-checkcheck-multi-small-call', kind: 'facing', villain: 'maniac',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 3000, nLive: 3, expect: 'call',
    grossSmallMulti: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }] },
  { name: 'river-toppair-vs-shark-checkcheck-multi-big-fold', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 3, expect: 'fold',
    grossBigMulti: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-lag-checkcheck-multi-small-call', kind: 'facing', villain: 'lag',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 3000, nLive: 3, expect: 'call',
    grossSmallMulti: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }] },
  { name: 'river-toppair-vs-alice-checkcheck-over-call', kind: 'facing', villain: 'alice',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 3000, nLive: 2, expect: 'call',
    grossOver: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 440, pot: 840 }] },
  { name: 'river-toppair-vs-donald-checkcheck-big-call', kind: 'facing', villain: 'donald',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'call',
    grossBig: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'turn-toppair-vs-donald-checkflop-big-call', kind: 'facing', villain: 'donald',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1)],
    street: 'turn', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'call',
    grossBig: true, expectWord: 'after checking the flop',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-donald-checkcheck-multi-small-call', kind: 'facing', villain: 'donald',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 3000, nLive: 3, expect: 'call',
    grossSmallMulti: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }] },
  { name: 'river-toppair-vs-donald-checkcheck-multi-big-call', kind: 'facing', villain: 'donald',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 3, expect: 'call',
    grossBigMulti: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-alice-checkcheck-multi-over-fold', kind: 'facing', villain: 'alice',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 440, heroStack: 3000, nLive: 3, expect: 'fold',
    grossOverMulti: true, expectWord: 'after checking the flop and turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'flop', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 1, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'turn', player: 0, action: 'check', bet: 0, pot: 400 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 440, pot: 840 }] },
  { name: 'river-toppair-vs-shark-smallsmall-small-raise', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 3000, nLive: 2, expect: 'raise', grossSmall: true,
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 720 }] },
  { name: 'river-toppair-vs-shark-bigbig-small-fold', kind: 'facing', villain: 'shark',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 3000, nLive: 2, expect: 'fold',
    grossSmall: true, expectWord: 'betting big on the flop and betting big on the turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 320, pot: 720 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 320, pot: 1040 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 832, pot: 1872 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 832, pot: 2704 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 600 }] },
  { name: 'river-toppair-vs-lag-bigbig-big-fold', kind: 'facing', villain: 'lag',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 320, heroStack: 3000, nLive: 2, expect: 'fold',
    grossBig: true, expectWord: 'betting big on the flop and betting big on the turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 320, pot: 720 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 320, pot: 1040 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 832, pot: 1872 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 832, pot: 2704 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 320, pot: 720 }] },
  { name: 'river-toppair-vs-maniac-smallsmall-multi-small-call', kind: 'facing', villain: 'maniac',
    hero: [C(14, 0), C(12, 1)], board: [C(12, 2), C(7, 3), C(2, 0), C(5, 1), C(9, 2)],
    street: 'river', potBefore: 400, bet: 200, heroStack: 3000, nLive: 3, expect: 'call',
    grossSmallMulti: true, expectWord: 'betting small on the flop and betting small on the turn',
    timeline: [
      { t: 'action', street: 'flop', player: 1, action: 'bet', bet: 60, pot: 160 },
      { t: 'action', street: 'flop', player: 0, action: 'call', bet: 60, pot: 220 },
      { t: 'action', street: 'turn', player: 1, action: 'bet', bet: 150, pot: 370 },
      { t: 'action', street: 'turn', player: 0, action: 'call', bet: 150, pot: 520 },
      { t: 'action', street: 'river', player: 1, action: 'bet', bet: 200, pot: 720 }] },
  { name: 'jj-shark-squeeze-station-callcall-oop-call', kind: 'facing-preflop', villain: 'shark',
    hero: [C(11, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 10, heroStack: 2000, villainStack: 3000, nLive: 3,
    button: 6, expect: 'call', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'callCall', aggression: 0.2, callTier: 5, threeBetTier: 2, stubborn: 0.95,
        villainId: 'station', pos: 0.8,
        callStage: { need: 25 / 65, openBB: 2.5, sd: 0.65 },
        bigStages: [{ need: 75 / 240, sd: 0.5 }] }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 3, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 165 },
      { t: 'action', street: 'preflop', player: 3, action: 'fold', bet: 25, pot: 165 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 100, pot: 240 }
    ] },
  { name: 'ajo-shark-squeeze-station-callcall-ip-fold', kind: 'facing-preflop', villain: 'shark',
    hero: [C(14, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 10, heroStack: 2000, villainStack: 3000, nLive: 3,
    button: 0, expect: 'fold', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'callCall', aggression: 0.2, callTier: 5, threeBetTier: 2, stubborn: 0.95,
        villainId: 'station', pos: 0.8,
        callStage: { need: 25 / 65, openBB: 2.5, sd: 0.65 },
        bigStages: [{ need: 75 / 240, sd: 0.5 }] }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 3, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 165 },
      { t: 'action', street: 'preflop', player: 3, action: 'fold', bet: 25, pot: 165 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 100, pot: 240 }
    ] },
  { name: 'qq-shark-squeeze-station-callcall-raise', kind: 'facing-preflop', villain: 'shark',
    hero: [C(12, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 100, heroBet: 10, heroStack: 2000, villainStack: 3000, nLive: 3,
    button: 6, expect: 'raise', grossCheck: true, grossWhich: 'preflopRanges',
    seatArchetypes: { 2: 'station' },
    rangeDescs: [
      { kind: 'threeBet', aggression: 0.7, threeBetTier: 2, villainId: 'shark' },
      { kind: 'callCall', aggression: 0.2, callTier: 5, threeBetTier: 2, stubborn: 0.95,
        villainId: 'station', pos: 0.8,
        callStage: { need: 25 / 65, openBB: 2.5, sd: 0.65 },
        bigStages: [{ need: 75 / 240, sd: 0.5 }] }
    ],
    timeline: [
      { t: 'action', street: 'preflop', player: 3, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 },
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 100, pot: 165 },
      { t: 'action', street: 'preflop', player: 3, action: 'fold', bet: 25, pot: 165 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 100, pot: 240 }
    ] },
  { name: 'reshove-ajo-pro-bully-caller-raise', kind: 'facing-preflop', villain: 'pro',
    hero: [C(14, 0), C(11, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroBet: 10, heroStack: 90, villainStack: 3000, nLive: 3,
    button: 6, mode: 'tourney', expect: 'raise',
    seatArchetypes: { 2: 'bully' },
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: 'reshove-kqo-shark-station-caller-raise', kind: 'facing-preflop', villain: 'shark',
    hero: [C(13, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroBet: 10, heroStack: 90, villainStack: 3000, nLive: 3,
    button: 6, mode: 'tourney', expect: 'raise',
    seatArchetypes: { 2: 'station' },
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: 'reshove-aqo-nit-bully-caller-fold', kind: 'facing-preflop', villain: 'nit',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroBet: 10, heroStack: 90, villainStack: 3000, nLive: 3,
    button: 6, mode: 'tourney', expect: 'fold',
    seatArchetypes: { 2: 'bully' },
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] },
  { name: 'reshove-aqo-pro-bully-caller-raise', kind: 'facing-preflop', villain: 'pro',
    hero: [C(14, 0), C(12, 1)], board: [], street: 'preflop',
    potBefore: 15, bet: 25, heroBet: 10, heroStack: 90, villainStack: 3000, nLive: 3,
    button: 6, mode: 'tourney', expect: 'raise',
    seatArchetypes: { 2: 'bully' },
    timeline: [
      { t: 'action', street: 'preflop', player: 1, action: 'raise', bet: 25, pot: 40 },
      { t: 'action', street: 'preflop', player: 2, action: 'call', bet: 25, pot: 65 }
    ] }
];

setTimeout(function () {
  var fails = 0, exactLoss = 0, lines = [];
  SPOTS.forEach(function (spot) {
    var v = runSpot(spot);
    var msg = strip(v.html);
    var problems = [];
    if (v.error) problems.push('error ' + v.error);
    if (v.advice !== spot.expect)
      problems.push('expected ' + spot.expect + ', got ' + v.advice);
    var evNote = '';
    if (spot.kind === 'leading' && v.advice === 'bet') {
      var size = sizeOf(msg);
      var potTotal = spot.potBefore;
      var ratio = size == null ? null : size / potTotal;
      var sprV = spot.heroStack / potTotal;
      var allowed = ratio == null || ratio <= 1.5 || sprV <= 1.05 ||
        spot.heroStack <= 200 || spot.allowAllIn;
      if (size == null) problems.push('bet with no parsable size');
      else if (!allowed) problems.push('bet ratio ' + ratio.toFixed(2) + 'x pot exceeds guardrail');
      if (spot.expectSize != null && size !== spot.expectSize)
        problems.push('expected size ' + spot.expectSize + ', got ' + size);
      if (spot.maxMsgLen != null && strip(v.msg).length > spot.maxMsgLen)
        problems.push('message ' + strip(v.msg).length + ' chars exceeds ' +
          spot.maxMsgLen + ' tone budget');
      evNote = 'size ' + size + ' (' + (ratio == null ? '?' : ratio.toFixed(2)) + 'x pot)';
    }
    if (spot.kind === 'facing-exact') {
      var pot = spot.potBefore + spot.bet;
      var eq = spot.mixedPool
        ? EQ.estimateEquityVsMadePoolMixedExact(spot.hero, spot.board, 3)
        : spot.multiOpp
        ? EQ.estimateEquityVsMadePoolMulti(spot.hero, spot.board, 3, spot.multiOpp)
        : EQ.estimateEquityVsMadePool(spot.hero, spot.board, 3);
      var need = spot.bet / (pot + spot.bet);
      var evCall = eq * (pot + spot.bet) - spot.bet;
      var evCoach = v.advice === 'call' ? evCall : 0;
      var best = Math.max(0, evCall);
      var loss = Math.max(0, best - evCoach);
      exactLoss += loss;
      evNote = 'exact eq ' + (eq * 100).toFixed(1) + '% vs need ' + (need * 100).toFixed(1) +
        '% | EV(call) ' + evCall.toFixed(0) + ' | coach EV ' + evCoach.toFixed(0) +
        ' | loss ' + loss.toFixed(0);
      if (loss > 0) problems.push('exact EV loss ' + loss.toFixed(0));
      if (spot.maxMsgLen != null && strip(v.msg).length > spot.maxMsgLen)
        problems.push('message ' + strip(v.msg).length + ' chars exceeds ' +
          spot.maxMsgLen + ' tone budget');
    }
    if ((spot.kind === 'facing-raise' || spot.kind === 'facing-preflop') && spot.expectRaiseTo != null) {
      var rm = /to ~\s*([\d,]+)/.exec(msg);
      var gotTo = rm ? parseInt(rm[1].replace(/,/g, ''), 10) : null;
      if (v.advice === 'raise' && gotTo == null) problems.push('raise with no parsable size');
      else if (v.advice === 'raise' && gotTo !== spot.expectRaiseTo)
        problems.push('expected raise to ' + spot.expectRaiseTo + ', got ' + gotTo);
      evNote = 'raise to ' + gotTo;
    }
    if (spot.kind === 'facing' || spot.kind === 'facing-preflop') {
      var pct = pctOf(msg);
      var toCallF = spot.bet - (spot.heroBet || 0);
      var potF = spot.potBefore + spot.bet + (spot.heroBet || 0) + (spot.thirdBet || 0) + callAheadTotal(spot);
      var needF = toCallF / (potF + toCallF);
      evNote = pct == null ? 'no equity figure in message'
        : 'coach-implied eq ' + Math.round(pct * 100) + '% vs need ' + Math.round(needF * 100) +
          '% (quoted-vs-advice checked)';
      if (pct != null && v.advice === 'call' && pct < needF)
        problems.push('quoted eq ' + Math.round(pct * 100) + '% below need ' + Math.round(needF * 100) + '% on a call');
      // A tight-overbet fold quotes its price WITH the size tell (v1.8.321):
      // the message says the figure overstates hero's chances against an
      // overbet, so the quote is qualified, not a bare contradiction.
      var overbetCaveat = /overstates your chances here/.test(msg);
      if (pct != null && v.advice === 'fold' && pct > needF + 0.03 && !overbetCaveat)
        problems.push('quoted eq ' + Math.round(pct * 100) + '% above need ' + Math.round(needF * 100) + '% on a fold');
      if (spot.grossCheck || spot.grossBig || spot.grossBigMulti || spot.grossOverMulti || spot.grossSmallMulti || spot.grossSmall || spot.grossOver || spot.grossShove || spot.grossRaiseMulti || spot.grossRaiseShoveShort || spot.grossRaiseShoveShortMulti) evNote += (evNote ? ' | ' : '') + grossCheckSpot(spot, msg, v, needF, problems);
    }
    // Facing-raise spots carry the same gross check when flagged (v1.8.344):
    // the flag was silently ignored before, because the block above only
    // runs for facing/facing-preflop — the four trips calls now pin their
    // EV against the tier-range fallback (0.20 tolerance; the betting-range
    // model does not apply to this kind). The quoted-vs-advice check stays
    // off for this kind — it is unvetted there.
    if (spot.kind === 'facing-raise' && spot.grossCheck) {
      var toCallR = spot.bet - (spot.heroBet || 0);
      var potR = spot.potBefore + spot.bet + (spot.heroBet || 0) + callAheadTotal(spot);
      evNote += (evNote ? ' | ' : '') + grossCheckSpot(spot, msg, v, toCallR / (potR + toCallR), problems);
    }
    if (spot.expectWord && msg.indexOf(spot.expectWord) === -1)
      problems.push('message missing "' + spot.expectWord + '"');
    if (problems.length) fails++;
    lines.push((problems.length ? 'FAIL' : 'PASS') + ' ' + spot.name + ': advice ' + v.advice +
      (evNote ? ' | ' + evNote : '') + (problems.length ? ' | ' + problems.join('; ') : ''));
  });
  lines.forEach(function (l) { console.log(l); });
  console.log('SOLVER LAB: ' + SPOTS.length + ' spots, ' + fails + ' failures, total exact EV loss ' +
    exactLoss.toFixed(0));
  console.log(fails === 0 ? 'SOLVER LAB PASSED' : 'SOLVER LAB FAILED (' + fails + ')');
  process.exit(fails ? 1 : 0);
}, 800);
