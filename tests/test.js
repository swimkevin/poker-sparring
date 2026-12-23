// Headless tests: node tests/test.js
var path = require('path');
var js = function (f) { return require(path.join(__dirname, '..', 'js', f)); };
var C = js('cards.js'), E = js('evaluator.js'), EQ = js('equity.js'), EN = js('engine.js');
var BOTS = js('bots.js'), PF = js('pushfold.js'), ST = js('stats.js');
var RP = js('replay.js');

var pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; }
  else { fail++; console.log('FAIL: ' + name); }
}
function hand(str) {
  // e.g. "As Kd Qh Jc Ts"
  var sm = { s: 0, h: 1, d: 2, c: 3 };
  var rm = { A: 14, K: 13, Q: 12, J: 11, T: 10 };
  return str.split(' ').map(function (t) {
    var r = rm[t[0]] || parseInt(t[0], 10);
    return { r: r, s: sm[t[1]] };
  });
}

// ---------- evaluator ----------
(function () {
  var royal = E.evaluate(hand('As Ks Qs Js Ts 2d 3c'));
  var quad = E.evaluate(hand('9s 9h 9d 9c 2s 3d 4c'));
  ok(royal.cat === 8 && royal.score > quad.score, 'royal flush beats quads');

  var wheel = E.evaluate(hand('As 2d 3h 4c 5s Kd Qh'));
  ok(wheel.cat === 4 && wheel.kickers[0] === 5, 'wheel straight detected (5 high), got ' + JSON.stringify(wheel.kickers));

  var sixHigh = E.evaluate(hand('2s 3d 4h 5c 6s Kd Qh'));
  ok(sixHigh.score > wheel.score, '6-high straight beats wheel');

  var fh1 = E.evaluate(hand('Ks Kh Kd 2s 2h 3d 4c')); // KKK22
  var fh2 = E.evaluate(hand('Qs Qh Qd As Ah 3d 4c')); // QQQAA
  ok(fh1.score > fh2.score, 'KKK22 beats QQQAA');

  var fl1 = E.evaluate(hand('As 9s 7s 5s 3s Kd Qh'));
  var fl2 = E.evaluate(hand('Ah 9h 7h 5h 4h Ks Qd'));
  ok(fl2.score > fl1.score, 'flush: A9874 beats A9873 on 5th kicker');

  var p1 = E.evaluate(hand('Ks Kh 2d 5c 7s Ad Qh')); // pair K, A kicker
  var p2 = E.evaluate(hand('Kd Kc 2d 5c 7s Qd Jh')); // pair K, Q kicker
  ok(p1.score > p2.score, 'pair kicker decides');

  var tp1 = E.evaluate(hand('Ks Kh Qd Qc 2s 3d 4c'));
  var tp2 = E.evaluate(hand('Ks Kh Jd Jc As 3d 4c'));
  ok(tp1.score > tp2.score, 'KKQQ beats KKJJ');

  // Split pot: board plays
  var b1 = E.evaluate(hand('As Ks Qs Js Ts 2d 3c').concat(hand('2h 3h')));
  var b2 = E.evaluate(hand('As Ks Qs Js Ts 2d 3c').concat(hand('7h 8h')));
  ok(b1.score === b2.score, 'identical best-5 => tie');

  var sf = E.evaluate(hand('9s Ts Js Qs Ks 2d 3c'));
  ok(sf.cat === 8 && sf.kickers[0] === 13, 'straight flush K high');

  var trips = E.evaluate(hand('7s 7h 7d As Kd Qh 2c'));
  ok(trips.cat === 3 && trips.kickers[0] === 7, 'trips');

  // 7-card flush picks best 5
  var fl = E.evaluate(hand('2s 4s 6s 8s Ts Ks Qd'));
  ok(fl.cat === 5 && fl.kickers[0] === 13 && fl.kickers[4] === 4, '7-card flush best 5 (K,T,8,6,4)');

  console.log('describe:', E.describeHand(E.evaluate(hand('Ks Kh Kd 2s 2h 3d 4c'))));
  console.log('describe:', E.describeHand(E.evaluate(hand('As Ks Qs Js Ts 2d 3c'))));
  console.log('describe:', E.describeHand(E.evaluate(hand('9s 8d 7h 6c 5s Kd Qh'))));
})();

// ---------- equity sanity ----------
(function () {
  var eqAA = EQ.estimateEquity(hand('As Ah'), [], 1, 400);
  ok(eqAA > 0.78 && eqAA < 0.92, 'AA vs random ~0.85, got ' + eqAA.toFixed(3));
  var eq72 = EQ.estimateEquity(hand('7s 2d'), [], 1, 400);
  ok(eq72 < 0.48, '72o vs random << 0.5, got ' + eq72.toFixed(3));
  var eqDraw = EQ.estimateEquity(hand('As Ks'), hand('Qs Js 2d'), 1, 300);
  ok(eqDraw > 0.45, 'nut flush draw + overs reasonable, got ' + eqDraw.toFixed(3));
  ok(Math.abs(EQ.normCdf(0) - 0.5) < 0.001 && Math.abs(EQ.normCdf(1) - 0.8413) < 0.001 && Math.abs(EQ.normCdf(-1) - 0.1587) < 0.001, 'normCdf is the standard normal CDF (0 -> 0.5, 1 -> 0.841, -1 -> 0.159) — the v1.8.325 probit ramp prices near-line holdings by it');
})();

// ---------- betting-range estimator: seeded stream must not corrupt a cell (v1.8.279) ----------
(function () {
  var gut = EQ.estimateEquityVsBettingRangePostflop(hand('Tc 8s'), hand('Qd Jd 7s'), 0.80, 0.35);
  ok(gut > 0.22 && gut < 0.34, 'gutshot vs lag wet flop ~28% (truth 28.4; old LCG stream gave 12.8%), got ' + gut.toFixed(3));
  var gut2 = EQ.estimateEquityVsBettingRangePostflop(hand('Ts 8s'), hand('Qd Jd 7s'), 0.80, 0.35);
  ok(gut2 > 0.22 && gut2 < 0.34, 'gutshot suit variant ~28% too (seed-robust), got ' + gut2.toFixed(3));
  var twoPair772 = EQ.estimateEquityVsBettingRangePostflop(hand('5d 2s'), hand('7c 7d 2h 5s'), 0.20, 0.02);
  ok(twoPair772 > 0.32 && twoPair772 < 0.37, 'two pair on 772 vs Rock ~35% (real-bot truth 34.4% — the old 47.2% "exact truth" was probe35 enumerating the OLD model exactly, not the bot; the v1.8.324 branch-order fix moves the quote 47% -> 42%, the v1.8.325 probit ramp 42% -> 40%, and the v1.8.329 hero-inclusive eq1 universe 40% -> 35% onto truth, closing the residual: the bot prices its bet on equity vs a hero-inclusive opponent pool, and the 283/284 hero-exclusive reasoning is superseded — their "truth" was model enumeration, while the botDecide truth is 34.4% and the inclusive variant lands 34.6% at 400 sims, 34.9% at 1600), got ' + twoPair772.toFixed(3));
})();

// ---------- multiway betting-range estimator (v1.8.301, F8) ----------
(function () {
  var hero2p = hand('8s 7s'), boardQ = hand('Qd 7h 2s 5c');
  var hu = EQ.estimateEquityVsBettingRangePostflop(hero2p, boardQ, 0.20, 0.02);
  var m0 = EQ.estimateEquityVsBettingRangeMulti(hero2p, boardQ, 0.20, 0.02, []);
  ok(hu === m0, 'multiway estimator with no extra opponents is exactly the heads-up estimator, got ' + m0.toFixed(3) + ' vs ' + hu.toFixed(3));
  var m0b = EQ.estimateEquityVsBettingRangeMulti(hero2p, boardQ, 0.20, 0.02, []);
  ok(m0 === m0b, 'multiway estimator is deterministic per hand (seeded)');
  var mCaller = EQ.estimateEquityVsBettingRangeMulti(hero2p, boardQ, 0.20, 0.02, [3]);
  ok(mCaller > 0.11 && mCaller < 0.17, 'second pair vs Rock + tier-3 caller ~14% (real-bot truth 13.2% — the old 19.5% "probe truth" was the old model\'s own output, per the v1.8.311 lesson; the v1.8.324 branch-order fix moves the quote 20% -> 14% onto truth), got ' + mCaller.toFixed(3));
  var topMulti = EQ.estimateEquityVsBettingRangeMulti(hand('Qs 8h'), boardQ, 0.20, 0.02, [0]);
  ok(topMulti > 0.35 && topMulti < 0.38, 'top pair vs Rock + random caller ~37% (real-bot truth 34.4% — the v1.8.326 fix prices the bettor on multiway equity vs min(3, liveOpp) opponents, moving the quote 39% -> 37%, and the v1.8.329 hero-inclusive eq1 universe moves it 38% -> 37% toward truth; the residual 2.2 points is within-class composition, same shape as the 772 cell), got ' + topMulti.toFixed(3));
  var weakManiac = EQ.estimateEquityVsBettingRangeMulti(hand('5s 9h'), boardQ, 0.95, 0.55, [0]);
  ok(weakManiac > 0.18 && weakManiac < 0.26, 'weak pair vs Maniac + random behind ~22% (real-bot multiway truth 22.0% on the lab board — the old 31.0% "probe truth" was the old model\'s own output; the v1.8.324 fix moves the quote 31% -> 22% onto truth), got ' + weakManiac.toFixed(3));
  var river2p = EQ.estimateEquityVsBettingRangeMulti(hero2p, hand('Qd 7h 2s 5c 9h'), 0.20, 0.02, [3]);
  ok(river2p > 0.0 && river2p < 0.08, 'second pair vs Rock on the river + tier-3 caller ~3% (probe truth 3.3%; the tier price quoted 14%), got ' + river2p.toFixed(3));
  ok(mCaller < hu - 0.10, 'the caller dilutes the heads-up price by more than 10 points (24% heads-up, ~14% multiway; v1.8.324 moves both down from the old 40%/20% — the old heads-up price was the p=1 fall-through inflating it)');
})();

// ---------- big-slice betting-range estimator (v1.8.345) ----------
// Prices hero's equity vs only the holdings the villain bets BIG
// (>= 0.7 pot), weighting each holding by P(bet) * P(size >= 0.7 | bet)
// from the bot's size rule (branch frac, friendly 1.25x capped at 1.2,
// jitter uniform [0.85, 1.15]). The coach's guard escapes priced big
// bets off the all-bet range, which overstates the big slice by 26-40
// points for the Maniac (all-bet 64% vs big-slice 24% on QJ759) and
// called a -EV river bet. Validated against botDecide frequency-vector
// truth (30 reps/holding): worst gap 1.9 points over 14 Maniac/LAG
// cells, mean -0.6 (slightly low-biased, errs toward folds).
(function () {
  var q7259 = hand('Qd 7h 2s 5c 9h');
  var qj759 = hand('Qh Jh 7s 5d 9c');
  var mTop = EQ.estimateEquityVsBettingRangeBig(hand('Qh Ac'), q7259, 0.95, 0.55, false);
  ok(mTop > 0.35 && mTop < 0.41, 'big-slice top pair vs Maniac on Q7259 ~38% (truth 37.4%), got ' + mTop.toFixed(3));
  var mWet = EQ.estimateEquityVsBettingRangeBig(hand('Qc Ac'), qj759, 0.95, 0.55, false);
  ok(mWet > 0.21 && mWet < 0.27, 'big-slice top pair vs Maniac on wet QJ759 ~24% (truth 23.9%), got ' + mWet.toFixed(3));
  var mSecond = EQ.estimateEquityVsBettingRangeBig(hand('9c 3h'), q7259, 0.95, 0.55, false);
  ok(mSecond > 0.31 && mSecond < 0.37, 'big-slice second pair vs Maniac on Q7259 ~34% (truth 34.6%), got ' + mSecond.toFixed(3));
  var mThird = EQ.estimateEquityVsBettingRangeBig(hand('7c 6c'), q7259, 0.95, 0.55, false);
  ok(mThird > 0.28 && mThird < 0.34, 'big-slice third pair vs Maniac on Q7259 ~31% (truth 30.2%), got ' + mThird.toFixed(3));
  var lTop = EQ.estimateEquityVsBettingRangeBig(hand('Qh Ac'), q7259, 0.80, 0.35, true);
  ok(lTop > 0.47 && lTop < 0.53, 'big-slice top pair vs LAG on Q7259 ~50% (truth 50.6%), got ' + lTop.toFixed(3));
  var lWet = EQ.estimateEquityVsBettingRangeBig(hand('Qs Ac'), qj759, 0.80, 0.35, true);
  ok(lWet > 0.37 && lWet < 0.43, 'big-slice top pair vs LAG on wet QJ759 ~40% (truth 40.8%), got ' + lWet.toFixed(3));
  var lTop2 = EQ.estimateEquityVsBettingRangeBig(hand('Qh Ac'), q7259, 0.80, 0.35, true);
  ok(lTop === lTop2, 'big-slice estimator is deterministic per hand');
  var lNoFriend = EQ.estimateEquityVsBettingRangeBig(hand('Qh Ac'), q7259, 0.80, 0.35, false);
  ok(lTop > lNoFriend + 0.05, 'the friendly flag matters: the LAG\'s 1.25x sizing puts more of his range in the big slice, got friendly ' + lTop.toFixed(3) + ' vs plain ' + lNoFriend.toFixed(3));
  var mAll = EQ.estimateEquityVsBettingRange(hand('Qc Ac'), qj759, 0.95, 0.55, 1);
  ok(mWet < mAll - 0.20, 'the big slice is far below the all-bet price for the Maniac on a wet board (all-bet ~64%, big-slice ~24%): the discount the guard ignored, got all ' + mAll.toFixed(3) + ' vs big ' + mWet.toFixed(3));
  ok(EQ.estimateEquityVsBettingRangeBig(hand('Qh Ac'), hand('Qd 7h 2s'), 0.95, 0.55, false) === null, 'big-slice estimator returns null off the river');
  ok(EQ.estimateEquityVsBettingRangeBig(null, q7259, 0.95, 0.55, false) === null, 'big-slice estimator returns null without a hero hand');
})();

// ---------- postflop big-slice betting-range estimator (v1.8.355) ----------
// The river big-slice estimator (v1.8.345) only prices 5-card boards, so
// on the flop and turn the coach priced big bets off the all-bet average
// — and folded +EV weak-pair calls (LAG/Shark weak pair vs a 1.0x turn
// bet: model 30-33% folds, big-slice truth 42-44% calls) while the small
// slice is value-heavy (LAG weak pair vs a 0.5x bet: model 32% calls,
// small-slice truth 16%). Same branch structure as the river estimator
// (P(bet) * P(size >= 0.7 | bet) per bot branch, friendly 1.25x capped
// at 1.2, jitter uniform [0.85, 1.15]) layered on the postflop estimator's
// seeded first stage (draw branches price the semi-bluff size range
// 0.55-0.75, weak-made mixes the 0.4-0.6 value size with the 0.65 bluff
// size). Validated against botDecide frequency-vector truth (30
// reps/holding; turn exact, flop seeded MC): worst gap 2.0 points over
// 64 pinnable turn cells and 2.4 over 60 pinnable flop cells, mean 0.6.
(function () {
  var q725 = hand('Qd 7h 2s 5c');
  var qj75 = hand('Qh Jh 7s 5d');
  var q72 = hand('Qd 7h 2s');
  var qj7 = hand('Qh Jh 7s');
  var lWeakTurn = EQ.estimateEquityVsBettingRangeBigPostflop(hand('2c Ac'), q725, 0.80, 0.35, true);
  ok(lWeakTurn > 0.39 && lWeakTurn < 0.45, 'postflop big-slice weak pair vs LAG on the turn ~42% (truth 42.4%, all-bet 32.5% folds it), got ' + lWeakTurn.toFixed(3));
  var sWeakTurn = EQ.estimateEquityVsBettingRangeBigPostflop(hand('2c Ac'), q725, 0.70, 0.25, false);
  ok(sWeakTurn > 0.40 && sWeakTurn < 0.45, 'postflop big-slice weak pair vs Shark on the turn ~43% (truth 41.8%, all-bet 30.3% folds it), got ' + sWeakTurn.toFixed(3));
  var sWeakWetTurn = EQ.estimateEquityVsBettingRangeBigPostflop(hand('5h Ad'), qj75, 0.70, 0.25, false);
  ok(sWeakWetTurn > 0.42 && sWeakWetTurn < 0.47, 'postflop big-slice weak pair vs Shark on the wet turn ~44% (truth 43.3%, all-bet 31.4% folds it), got ' + sWeakWetTurn.toFixed(3));
  var pSecondTurn = EQ.estimateEquityVsBettingRangeBigPostflop(hand('7s As'), q725, 0.65, 0.12, true);
  ok(pSecondTurn > 0.40 && pSecondTurn < 0.46, 'postflop big-slice second pair vs Pro on the turn ~43% (truth 42.6%, all-bet 35.4% folds it), got ' + pSecondTurn.toFixed(3));
  var mTopTurn = EQ.estimateEquityVsBettingRangeBigPostflop(hand('Qh Ac'), q725, 0.95, 0.55, false);
  ok(mTopTurn > 0.53 && mTopTurn < 0.59, 'postflop big-slice top pair vs Maniac on the turn ~56% (truth 56.1%, all-bet 74.1% overstates it), got ' + mTopTurn.toFixed(3));
  var rTopTurn = EQ.estimateEquityVsBettingRangeBigPostflop(hand('Qh Ac'), q725, 0.20, 0.02, false);
  ok(rTopTurn > 0.84 && rTopTurn < 0.90, 'postflop big-slice top pair vs Rock on the turn ~87% (truth 86.6%: his mid size 0.55 can never reach 0.7, so only draws land big), got ' + rTopTurn.toFixed(3));
  var lWeakFlop = EQ.estimateEquityVsBettingRangeBigPostflop(hand('2c Ac'), q72, 0.80, 0.35, true);
  ok(lWeakFlop > 0.38 && lWeakFlop < 0.44, 'postflop big-slice weak pair vs LAG on the flop ~41% (truth 40.2%, all-bet 32.1% folds it), got ' + lWeakFlop.toFixed(3));
  var sWeakFlop = EQ.estimateEquityVsBettingRangeBigPostflop(hand('7c Ad'), qj7, 0.70, 0.25, false);
  ok(sWeakFlop > 0.42 && sWeakFlop < 0.47, 'postflop big-slice weak pair vs Shark on the flop ~45% (truth 44.8%, all-bet 33.6% folds it), got ' + sWeakFlop.toFixed(3));
  var lWeakTurn2 = EQ.estimateEquityVsBettingRangeBigPostflop(hand('2c Ac'), q725, 0.80, 0.35, true);
  ok(lWeakTurn === lWeakTurn2, 'postflop big-slice estimator is deterministic per hand');
  var mAllTurn = EQ.estimateEquityVsBettingRangePostflop(hand('Qh Ac'), q725, 0.95, 0.55);
  ok(mTopTurn < mAllTurn - 0.15, 'the big slice is far below the all-bet price for the Maniac on the turn too (all-bet ~74%, big-slice ~56%), got all ' + mAllTurn.toFixed(3) + ' vs big ' + mTopTurn.toFixed(3));
  ok(EQ.estimateEquityVsBettingRangeBigPostflop(hand('Qh Ac'), hand('Qd 7h 2s 5c 9h'), 0.95, 0.55, false) === null, 'postflop big-slice estimator returns null on the river');
  ok(EQ.estimateEquityVsBettingRangeBigPostflop(null, q725, 0.95, 0.55, false) === null, 'postflop big-slice estimator returns null without a hero hand');
})();

// ---------- postflop small-slice betting-range estimator (v1.8.359) ----------
// The mirror of the big slice (v1.8.355): small bets are the thin-value
// hands that beat weak pairs, so the coach's all-bet price overstates
// them — weak pair vs the LAG's 0.5x turn bet calls at a 32% model
// against a 15.7% small-slice truth. Same seeded first stage as the big
// estimator (same seed, so P(bet) matches exactly) with the complement
// weight: each branch's P(small | bet) is 1 minus its P(big | bet), and
// the second stage accepts at P(bet) x P(small). Validated against the
// same botDecide frequency-vector truth (30 reps/holding; turn exact,
// flop seeded MC): worst gap 1.5 points over 78 pinnable turn cells and
// 1.6 over 72 pinnable flop cells, mean 0.35 — tighter than the big
// slice, because small buckets are heavy (no thin-bucket cells at all).
(function () {
  var q725 = hand('Qd 7h 2s 5c');
  var qj75 = hand('Qh Jh 7s 5d');
  var q72 = hand('Qd 7h 2s');
  var qj7 = hand('Qh Jh 7s');
  var lWeakTurn = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('2c Ac'), q725, 0.80, 0.35, true);
  ok(lWeakTurn > 0.13 && lWeakTurn < 0.19, 'postflop small-slice weak pair vs LAG on the turn ~16% (truth 15.7%, all-bet 32.5% calls a -EV bet), got ' + lWeakTurn.toFixed(3));
  var pWeakTurn = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('2c Ac'), q725, 0.65, 0.12, true);
  ok(pWeakTurn > 0.12 && pWeakTurn < 0.18, 'postflop small-slice weak pair vs Pro on the turn ~16% (truth 15.5%), got ' + pWeakTurn.toFixed(3));
  var pWeakWetTurn = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('5h Ad'), qj75, 0.65, 0.12, true);
  ok(pWeakWetTurn > 0.13 && pWeakWetTurn < 0.19, 'postflop small-slice weak pair vs Pro on the wet turn ~16% (truth 16.1%), got ' + pWeakWetTurn.toFixed(3));
  var lSecondTurn = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('7s As'), q725, 0.80, 0.35, true);
  ok(lSecondTurn > 0.22 && lSecondTurn < 0.28, 'postflop small-slice second pair vs LAG on the turn ~25% (truth 23.6%), got ' + lSecondTurn.toFixed(3));
  var mTopTurn = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('Qh Ac'), q725, 0.95, 0.55, false);
  ok(mTopTurn > 0.76 && mTopTurn < 0.82, 'postflop small-slice top pair vs Maniac on the turn ~79% (truth 79.4%: his small bets are the value hands), got ' + mTopTurn.toFixed(3));
  var rTopTurn = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('Qh Ac'), q725, 0.20, 0.02, false);
  ok(rTopTurn > 0.55 && rTopTurn < 0.61, 'postflop small-slice top pair vs Rock on the turn ~58% (truth 58.3%: his small bets are the thin value that beats weak pairs), got ' + rTopTurn.toFixed(3));
  var lWeakFlop = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('2c Ac'), q72, 0.80, 0.35, true);
  ok(lWeakFlop > 0.16 && lWeakFlop < 0.22, 'postflop small-slice weak pair vs LAG on the flop ~20% (truth 19.3%), got ' + lWeakFlop.toFixed(3));
  var lWeakWetFlop = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('7c Ad'), qj7, 0.80, 0.35, true);
  ok(lWeakWetFlop > 0.22 && lWeakWetFlop < 0.28, 'postflop small-slice weak pair vs LAG on the wet flop ~25% (truth 25.3%), got ' + lWeakWetFlop.toFixed(3));
  var sWeakWetFlop = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('7c Ad'), qj7, 0.70, 0.25, false);
  ok(sWeakWetFlop > 0.28 && sWeakWetFlop < 0.34, 'postflop small-slice weak pair vs Shark on the wet flop ~32% (truth 33.3% — his small bets are NOT weak for weak pair there, the control that stays a call), got ' + sWeakWetFlop.toFixed(3));
  var lWeakTurn2 = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('2c Ac'), q725, 0.80, 0.35, true);
  ok(lWeakTurn === lWeakTurn2, 'postflop small-slice estimator is deterministic per hand');
  var lAllTurn = EQ.estimateEquityVsBettingRangePostflop(hand('2c Ac'), q725, 0.80, 0.35);
  ok(lWeakTurn < lAllTurn - 0.13, 'the small slice is far below the all-bet price for weak pair vs the LAG on the turn (all-bet ~32%, small-slice ~16%), got all ' + lAllTurn.toFixed(3) + ' vs small ' + lWeakTurn.toFixed(3));
  ok(EQ.estimateEquityVsBettingRangeSmallPostflop(hand('Qh Ac'), hand('Qd 7h 2s 5c 9h'), 0.95, 0.55, false) === null, 'postflop small-slice estimator returns null on the river');
  ok(EQ.estimateEquityVsBettingRangeSmallPostflop(null, q725, 0.95, 0.55, false) === null, 'postflop small-slice estimator returns null without a hero hand');
})();

// ---------- river small-slice betting-range estimator (v1.8.361) ----------
// The river mirror of the postflop small slice (v1.8.359): the coach priced
// small river bets off the all-bet average, and small river bets are the
// thin-value hands that beat weak pairs — second pair vs the LAG's 0.5x
// river bet on dry Q7259 calls at a 27.9% all-bet model against a 9.6%
// small-slice truth, a fold the model only reaches by a hair. Same exact
// enumeration as the river big slice (v1.8.345) with the complement weight:
// each branch's P(small | bet) is 1 minus its P(big | bet), accepted at
// P(bet) x P(small). Validated against the river size-truth probe
// (hidden_files/361-river-small-truth.log, 30 botDecide reps/holding,
// exact enumeration): worst gap 0.9 points over the 56 non-Rohan cells,
// mean ~0.3 — the tightest validation yet, because the river price is
// exact. Rohan's 8 cells gap 16-35 points, all low-biased (est 29% vs
// truth 55% on weak pair dry): his bluffThrough 1.0 lets every bluff
// bet through, which the shared bet rule does not model — the same gap
// the all-bet estimator has carried since v1.8.350 (46% vs 85% truth on
// second pair). No Rohan decision changes: his pair cells call on both
// prices, his air cells fold on both (a pre-existing miss the wire-in
// does not fix). Modeling bluffThrough/monsterThrough in the bet rule is
// v1.8.363 (gated section below): it touches the shared rule behind the
// all-bet and big estimators too.
(function () {
  var q7259 = hand('Qd 7h 2s 5c 9h');
  var qj759 = hand('Qh Jh 7s 5d 9c');
  var lSecondDry = EQ.estimateEquityVsBettingRangeSmall(hand('7c Ac'), q7259, 0.80, 0.35, true);
  ok(lSecondDry > 0.07 && lSecondDry < 0.13, 'river small-slice second pair vs LAG on dry Q7259 ~10% (truth 9.6%, all-bet 27.9% folds only by a hair — the small price makes it a confident fold), got ' + lSecondDry.toFixed(3));
  var lTopDry = EQ.estimateEquityVsBettingRangeSmall(hand('Qh Ah'), q7259, 0.80, 0.35, true);
  ok(lTopDry > 0.77 && lTopDry < 0.83, 'river small-slice top pair vs LAG on dry Q7259 ~80% (truth 80.1%: his small bets are the weak hands top pair crushes), got ' + lTopDry.toFixed(3));
  var lTopWet = EQ.estimateEquityVsBettingRangeSmall(hand('Qc Ac'), qj759, 0.80, 0.35, true);
  ok(lTopWet > 0.92 && lTopWet < 0.97, 'river small-slice top pair vs LAG on wet QJ759 ~94% (truth 94.6%), got ' + lTopWet.toFixed(3));
  var lSecondWet = EQ.estimateEquityVsBettingRangeSmall(hand('Jc Ad'), qj759, 0.80, 0.35, true);
  ok(lSecondWet > 0.49 && lSecondWet < 0.55, 'river small-slice second pair vs LAG on wet QJ759 ~51% (truth 52.3%: his small bets there are draw-heavy, not thin value), got ' + lSecondWet.toFixed(3));
  var sTopWet = EQ.estimateEquityVsBettingRangeSmall(hand('Qc Ac'), qj759, 0.70, 0.25, false);
  ok(sTopWet > 0.62 && sTopWet < 0.68, 'river small-slice top pair vs Shark on wet QJ759 ~65% (truth 65.5%), got ' + sTopWet.toFixed(3));
  var sSecondDry = EQ.estimateEquityVsBettingRangeSmall(hand('7c Ac'), q7259, 0.70, 0.25, false);
  ok(sSecondDry > 0.19 && sSecondDry < 0.24, 'river small-slice second pair vs Shark on dry Q7259 ~21% (truth 21.7%: his small slice is his whole range there, so it tracks the all-bet price), got ' + sSecondDry.toFixed(3));
  var mWeakDry = EQ.estimateEquityVsBettingRangeSmall(hand('2h As'), q7259, 0.95, 0.55, false);
  ok(mWeakDry > 0.25 && mWeakDry < 0.30, 'river small-slice weak pair vs Maniac on dry Q7259 ~27% (truth 27.0% — the knife-edge control: a 0.5x bet needs 25%, so the small price is a call on truth but the 0.03 margin keeps it a fold; the wire-in must not flip it), got ' + mWeakDry.toFixed(3));
  var mTopDry = EQ.estimateEquityVsBettingRangeSmall(hand('Qh Ah'), q7259, 0.95, 0.55, false);
  ok(mTopDry > 0.77 && mTopDry < 0.82, 'river small-slice top pair vs Maniac on dry Q7259 ~79% (truth 79.3%), got ' + mTopDry.toFixed(3));
  var rTopDry = EQ.estimateEquityVsBettingRangeSmall(hand('Qh Ah'), q7259, 0.20, 0.02, false);
  ok(rTopDry > 0.33 && rTopDry < 0.39, 'river small-slice top pair vs Rock on dry Q7259 ~36% (truth 35.9%: his small bets ARE his value range, so the slice tracks the average), got ' + rTopDry.toFixed(3));
  var rSecondWet = EQ.estimateEquityVsBettingRangeSmall(hand('Jc Ad'), qj759, 0.20, 0.02, false);
  ok(rSecondWet > 0.17 && rSecondWet < 0.22, 'river small-slice second pair vs Rock on wet QJ759 ~19% (truth 19.2%), got ' + rSecondWet.toFixed(3));
  var lSecondDry2 = EQ.estimateEquityVsBettingRangeSmall(hand('7c Ac'), q7259, 0.80, 0.35, true);
  ok(lSecondDry === lSecondDry2, 'river small-slice estimator is deterministic per hand');
  var lAllDry = EQ.estimateEquityVsBettingRange(hand('7c Ac'), q7259, 0.80, 0.35, 1);
  ok(lSecondDry < lAllDry - 0.15, 'the small slice is far below the all-bet price for second pair vs the LAG on the river (all-bet ~28%, small-slice ~10%), got all ' + lAllDry.toFixed(3) + ' vs small ' + lSecondDry.toFixed(3));
  ok(EQ.estimateEquityVsBettingRangeSmall(hand('Qh Ac'), hand('Qd 7h 2s 5c'), 0.95, 0.55, false) === null, 'river small-slice estimator returns null off the river');
  ok(EQ.estimateEquityVsBettingRangeSmall(null, q7259, 0.95, 0.55, false) === null, 'river small-slice estimator returns null without a hero hand');
})();

// ---------- neverRaise-gate betting-range estimators (v1.8.363) ----------
// The bot's neverRaise gate (bots.js botDecide) converts a neverRaise
// villain's bets to check/call except bluffs (pass at bluffThrough) and
// monsters (madeStrength > 0.60, pass at 0.7) — so Rohan's betting range
// is far more bluff-heavy than the generic bet rule models: his mid
// value never bets, his bluffs always do. The three river estimators
// take an optional bluffThrough: when it is a number the gate applies —
// monsters x0.7, mid value (0.55-0.60, and the mixed branch's value
// part) x0, bluffs x bluffThrough — and the size split is unchanged
// (the gate does not depend on size). Validated against the river
// size-truth probe (hidden_files/361-river-small-truth.log):
// worst gated gap 1.5 points over all 24 cells (8 heroes x 3 slices),
// vs 16-35 ungated. The big slice barely moves (it is monster-
// dominated, and a uniform 0.7 on monsters cancels in the weighted
// equity) — the fix lives in the all-bet and small slices. The postflop
// estimators are not gated yet: their Rohan cells were never measured,
// so the flop/turn gate is a follow-up probe, not this release.
(function () {
  var q7259 = hand('Qd 7h 2s 5c 9h');
  var qj759 = hand('Qh Jh 7s 5d 9c');
  var rohan = { ag: 0.05, bl: 0.68, fr: false, gt: 1.0 };
  var gTopDry = EQ.estimateEquityVsBettingRangeSmall(hand('Qh Ah'), q7259, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gTopDry > 0.85 && gTopDry < 0.90, 'gated river small-slice top pair vs Rohan on dry Q7259 ~87% (truth 87.4%, ungated 66.3%), got ' + gTopDry.toFixed(3));
  var gSecondDry = EQ.estimateEquityVsBettingRangeSmall(hand('7c Ac'), q7259, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gSecondDry > 0.75 && gSecondDry < 0.80, 'gated river small-slice second pair vs Rohan on dry Q7259 ~78% (truth 77.4%, ungated 43.0%), got ' + gSecondDry.toFixed(3));
  var gWeakDry = EQ.estimateEquityVsBettingRangeSmall(hand('2h Ac'), q7259, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gWeakDry > 0.52 && gWeakDry < 0.58, 'gated river small-slice weak pair vs Rohan on dry Q7259 ~55% (truth 55.1%, ungated 29.3%), got ' + gWeakDry.toFixed(3));
  var gAirDry = EQ.estimateEquityVsBettingRangeSmall(hand('Ah Kc'), q7259, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gAirDry > 0.42 && gAirDry < 0.46, 'gated river small-slice air vs Rohan on dry Q7259 ~44% (truth 44.8%, ungated 23.3% — the old price folded a +EV bluff-catch), got ' + gAirDry.toFixed(3));
  var gTopWet = EQ.estimateEquityVsBettingRangeSmall(hand('Qc Ac'), qj759, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gTopWet > 0.74 && gTopWet < 0.79, 'gated river small-slice top pair vs Rohan on wet QJ759 ~77% (truth 76.6%, ungated 60.2%), got ' + gTopWet.toFixed(3));
  var gSecondWet = EQ.estimateEquityVsBettingRangeSmall(hand('Jc Ad'), qj759, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gSecondWet > 0.74 && gSecondWet < 0.79, 'gated river small-slice second pair vs Rohan on wet QJ759 ~77% (truth 77.1%, ungated 48.0%), got ' + gSecondWet.toFixed(3));
  var gWeakWet = EQ.estimateEquityVsBettingRangeSmall(hand('7h Ah'), qj759, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gWeakWet > 0.62 && gWeakWet < 0.67, 'gated river small-slice weak pair vs Rohan on wet QJ759 ~64% (truth 65.8%, ungated 30.5%), got ' + gWeakWet.toFixed(3));
  var gAirWet = EQ.estimateEquityVsBettingRangeSmall(hand('Ac Kc'), qj759, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gAirWet > 0.38 && gAirWet < 0.43, 'gated river small-slice air vs Rohan on wet QJ759 ~41% (truth 40.3%, ungated 19.0%), got ' + gAirWet.toFixed(3));
  var gAllTopDry = EQ.estimateEquityVsBettingRange(hand('Qh Ah'), q7259, rohan.ag, rohan.bl, 1, rohan.gt);
  ok(gAllTopDry > 0.88 && gAllTopDry < 0.92, 'gated river all-bet top pair vs Rohan on dry Q7259 ~90% (truth 90.3%, ungated 71.0%), got ' + gAllTopDry.toFixed(3));
  var gAllSecondDry = EQ.estimateEquityVsBettingRange(hand('7c Ac'), q7259, rohan.ag, rohan.bl, 1, rohan.gt);
  ok(gAllSecondDry > 0.78 && gAllSecondDry < 0.82, 'gated river all-bet second pair vs Rohan on dry Q7259 ~80% (truth 80.3%, ungated 49.1%), got ' + gAllSecondDry.toFixed(3));
  var gAllWeakDry = EQ.estimateEquityVsBettingRange(hand('2h Ac'), q7259, rohan.ag, rohan.bl, 1, rohan.gt);
  ok(gAllWeakDry > 0.54 && gAllWeakDry < 0.59, 'gated river all-bet weak pair vs Rohan on dry Q7259 ~57% (truth 57.0%, ungated 33.7%), got ' + gAllWeakDry.toFixed(3));
  var gAllAirDry = EQ.estimateEquityVsBettingRange(hand('Ah Kc'), q7259, rohan.ag, rohan.bl, 1, rohan.gt);
  ok(gAllAirDry > 0.43 && gAllAirDry < 0.48, 'gated river all-bet air vs Rohan on dry Q7259 ~45% (truth 45.9%, ungated 26.9%), got ' + gAllAirDry.toFixed(3));
  var gBigSecondDry = EQ.estimateEquityVsBettingRangeBig(hand('7c Ac'), q7259, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gBigSecondDry > 0.87 && gBigSecondDry < 0.91, 'gated river big-slice second pair vs Rohan on dry Q7259 ~89% (truth 90.7%; the big slice barely moves — it was already right at 89.3% ungated), got ' + gBigSecondDry.toFixed(3));
  var gBigAirDry = EQ.estimateEquityVsBettingRangeBig(hand('Ah Kc'), q7259, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gBigAirDry > 0.49 && gBigAirDry < 0.53, 'gated river big-slice air vs Rohan on dry Q7259 ~51% (truth 49.6%; ungated 51.0% — the gate leaves the big slice alone), got ' + gBigAirDry.toFixed(3));
  var ungatedWeakDry = EQ.estimateEquityVsBettingRangeSmall(hand('2h Ac'), q7259, rohan.ag, rohan.bl, rohan.fr);
  ok(ungatedWeakDry > 0.27 && ungatedWeakDry < 0.31, 'the gate is opt-in: without bluffThrough the small-slice weak pair vs Rohan still reads ~29% (the old low-biased price), got ' + ungatedWeakDry.toFixed(3));
  var gWeakDry2 = EQ.estimateEquityVsBettingRangeSmall(hand('2h Ac'), q7259, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(gWeakDry === gWeakDry2, 'gated river small-slice estimator is deterministic per hand');
  ok(EQ.estimateEquityVsBettingRangeSmall(null, q7259, rohan.ag, rohan.bl, rohan.fr, rohan.gt) === null, 'gated river small-slice estimator returns null without a hero hand');
})();

// ---------- neverRaise-gate postflop estimators (v1.8.364) ----------
// The gate reaches the flop and turn too: the postflop estimators read
// Rohan 6-32 points low (weak pair turn QJ75: truth 69.6% vs model
// 37.2%; air Kc3s QJ75: truth 37.8% vs model 18.9%), because his mid
// value never bets and his bluffs always do — the same mechanism as
// the river gate (v1.8.363), now with the draw branches gated too
// (semi-bluffs pass at bluffThrough, like the bot's bluff flag).
// Validated against the Rohan postflop size-truth probe
// (hidden_files/364-rohan-postflop-truth.log: flop seeded MC, turn
// exact enumeration): flop worst gap 1.2 points over 36 pinnable
// cells, turn worst gap 1.8 over 39 (mean 0.36/0.45). The over bucket
// is empty for Rohan on every board (weight 0.000) — he never overbets
// postflop either, so there is no overbet slice to model.
(function () {
  var q72 = hand('Qd 7h 2s');
  var qj7 = hand('Qh Jh 7s');
  var q725 = hand('Qd 7h 2s 5c');
  var qj75 = hand('Qh Jh 7s 5d');
  var rohan = { ag: 0.05, bl: 0.68, fr: false, gt: 1.0 };
  var pgTopDry = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('Qh Ah'), q72, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgTopDry > 0.84 && pgTopDry < 0.88, 'gated flop small-slice top pair vs Rohan on dry Q72 ~86% (truth 86.5%, ungated model 79.7% all-bet), got ' + pgTopDry.toFixed(3));
  var pgSecondDry = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('7s As'), q72, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgSecondDry > 0.78 && pgSecondDry < 0.82, 'gated flop small-slice second pair vs Rohan on dry Q72 ~80% (truth 79.9%, ungated 59.4% all-bet), got ' + pgSecondDry.toFixed(3));
  var pgWeakDry = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('2c Ac'), q72, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgWeakDry > 0.62 && pgWeakDry < 0.67, 'gated flop small-slice weak pair vs Rohan on dry Q72 ~64% (truth 64.1%, ungated 45.8% all-bet), got ' + pgWeakDry.toFixed(3));
  var pgAirDry = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('9s Ts'), q72, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgAirDry > 0.39 && pgAirDry < 0.43, 'gated flop small-slice air vs Rohan on dry Q72 ~41% (truth 41.8%, ungated 29.0% all-bet), got ' + pgAirDry.toFixed(3));
  var pgAirWet = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('Kc 3s'), qj7, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgAirWet > 0.40 && pgAirWet < 0.45, 'gated flop small-slice air vs Rohan on wet QJ7 ~43% (truth 43.3%, ungated 27.0% all-bet — the old price folded a +EV bluff-catch), got ' + pgAirWet.toFixed(3));
  var pgWeakWetT = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('5h Ad'), qj75, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgWeakWetT > 0.66 && pgWeakWetT < 0.70, 'gated turn small-slice weak pair vs Rohan on wet QJ75 ~68% (truth 68.5%, ungated 37.2% all-bet), got ' + pgWeakWetT.toFixed(3));
  var pgAirWetT = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('Kc 3s'), qj75, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgAirWetT > 0.34 && pgAirWetT < 0.38, 'gated turn small-slice air vs Rohan on wet QJ75 ~36% (truth 36.9%, ungated 18.9% all-bet — the old price folded a +EV bluff-catch), got ' + pgAirWetT.toFixed(3));
  var pgAirDryT = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('9s Ts'), q725, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgAirDryT > 0.24 && pgAirDryT < 0.29, 'gated turn small-slice air vs Rohan on dry Q725 ~27% (truth 27.2% — the knife-edge control: a 0.5x bet needs 25%, so the small price is a call on truth but the 0.03 margin keeps it a fold), got ' + pgAirDryT.toFixed(3));
  var pgAllTopDry = EQ.estimateEquityVsBettingRangePostflop(hand('Qh Ah'), q72, rohan.ag, rohan.bl, rohan.gt);
  ok(pgAllTopDry > 0.85 && pgAllTopDry < 0.89, 'gated flop all-bet top pair vs Rohan on dry Q72 ~87% (truth 87.8%, ungated 79.7%), got ' + pgAllTopDry.toFixed(3));
  var pgAllWeakDry = EQ.estimateEquityVsBettingRangePostflop(hand('2c Ac'), q72, rohan.ag, rohan.bl, rohan.gt);
  ok(pgAllWeakDry > 0.63 && pgAllWeakDry < 0.67, 'gated flop all-bet weak pair vs Rohan on dry Q72 ~65% (truth 65.0%, ungated 45.8%), got ' + pgAllWeakDry.toFixed(3));
  var pgAllWeakWetT = EQ.estimateEquityVsBettingRangePostflop(hand('5h Ad'), qj75, rohan.ag, rohan.bl, rohan.gt);
  ok(pgAllWeakWetT > 0.68 && pgAllWeakWetT < 0.72, 'gated turn all-bet weak pair vs Rohan on wet QJ75 ~70% (truth 69.6%, ungated 37.2%), got ' + pgAllWeakWetT.toFixed(3));
  var pgAllAirWetT = EQ.estimateEquityVsBettingRangePostflop(hand('Kc 3s'), qj75, rohan.ag, rohan.bl, rohan.gt);
  ok(pgAllAirWetT > 0.35 && pgAllAirWetT < 0.40, 'gated turn all-bet air vs Rohan on wet QJ75 ~38% (truth 37.8%, ungated 18.9%), got ' + pgAllAirWetT.toFixed(3));
  var pgBigSecondDry = EQ.estimateEquityVsBettingRangeBigPostflop(hand('7s As'), q72, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgBigSecondDry > 0.83 && pgBigSecondDry < 0.88, 'gated flop big-slice second pair vs Rohan on dry Q72 ~85% (truth 85.3%), got ' + pgBigSecondDry.toFixed(3));
  var pgBigAirWet = EQ.estimateEquityVsBettingRangeBigPostflop(hand('Kc 3s'), qj7, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgBigAirWet > 0.44 && pgBigAirWet < 0.49, 'gated flop big-slice air vs Rohan on wet QJ7 ~47% (truth 46.9%), got ' + pgBigAirWet.toFixed(3));
  var pgBigWeakWetT = EQ.estimateEquityVsBettingRangeBigPostflop(hand('5h Ad'), qj75, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgBigWeakWetT > 0.73 && pgBigWeakWetT < 0.77, 'gated turn big-slice weak pair vs Rohan on wet QJ75 ~75% (truth 73.2%), got ' + pgBigWeakWetT.toFixed(3));
  var ungatedWeakDry = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('2c Ac'), q72, rohan.ag, rohan.bl, rohan.fr);
  ok(ungatedWeakDry > 0.40 && ungatedWeakDry < 0.44, 'the postflop gate is opt-in too: without bluffThrough the flop small-slice weak pair vs Rohan still reads ~42% (the old low-biased price), got ' + ungatedWeakDry.toFixed(3));
  var pgWeakDry2 = EQ.estimateEquityVsBettingRangeSmallPostflop(hand('2c Ac'), q72, rohan.ag, rohan.bl, rohan.fr, rohan.gt);
  ok(pgWeakDry === pgWeakDry2, 'gated flop small-slice estimator is deterministic per hand');
  ok(EQ.estimateEquityVsBettingRangeSmallPostflop(null, q72, rohan.ag, rohan.bl, rohan.fr, rohan.gt) === null, 'gated flop small-slice estimator returns null without a hero hand');
})();

// ---------- neverRaise-gate multiway estimator (v1.8.366) ----------
// The gate stops at the heads-up estimators: estimateEquityVsBettingRange-
// Multi has no bluffThrough parameter, so the coach priced Rohan's
// multiway bets off the ungated bet rule — 5-26 points low on the
// faithful 3-handed truth (second pair turn Q725 tier-0: truth 54.7%
// vs model 28.4%; top pair river Q7259 tier-0: truth 62.8% vs 43.5%).
// The multi estimator now takes the same optional bluffThrough —
// monsters x0.7, mid value (0.55-0.60, and the mixed branch's value
// part) x0, bluffs and semi-bluff draws x bluffThrough — and the coach,
// the leak tracker, and the lab's gross checks pass it for neverRaise
// villains. Validated against the multiway truth probe
// (hidden_files/366-rohan-multiway-truth2.log, 3-handed stub so the
// bot's bluff rate is the multiway 0.068, not the heads-up 0.265; the
// first run used a 2-player stub and inflated the river truth by up
// to 23 points): flop worst gap 1.0 points over 16 cells, turn worst
// 0.8 over 16, river worst 3.8 over 16 — the two wet-river top-pair
// cells (truth 30.9%/36.6%, model 27.1%/32.9%) are the residual: the
// estimator's eq1 is vs one random hand while the bot prices its bet
// on equity vs two opponents, which matters most for weak-made bluffs
// on a 3-flush board. Fixed in v1.8.371: the river branch now prices
// each holding on equity vs nOpp opponents — an exact pair enumeration
// (eqVsTwoOnRiver, per-card W/T counts, no sampling noise) at nOpp=2
// and a seeded 300-sample triple Monte Carlo (eqVsThreeOnRiver) at
// nOpp=3 — only for holdings in the eq-sensitive ms band [0.40, 0.74];
// monsters and air never read eq, and the heads-up path is untouched.
// Re-validated against the same probe
// (hidden_files/2026-12-09-multiway-after.log): worst gap 0.9 points
// over 48 cells, the two wet-river top-pair cells at 0.8/0.0, and the
// new 4-handed cell (hidden_files/371-multiway-river-eq2-after.log)
// at -0.4. The loose 30-36% pin below is now a tight pin on the fixed
// price, plus pins for the tier-3 cell and the 4-handed cell.
(function () {
  var q72 = hand('Qd 7h 2s');
  var q725 = hand('Qd 7h 2s 5c');
  var q7259 = hand('Qd 7h 2s 5c 9h');
  var qj759 = hand('Qh Jh 7s 5d 9h');
  var rohan = { ag: 0.05, bl: 0.68, gt: 1.0 };
  var mgWeakFlop3 = EQ.estimateEquityVsBettingRangeMulti(hand('2c Ac'), q72, rohan.ag, rohan.bl, [3], rohan.gt);
  ok(mgWeakFlop3 > 0.22 && mgWeakFlop3 < 0.26, 'gated multiway weak pair vs Rohan on dry Q72 + tier-3 caller ~24% (truth 24.9%, ungated 17.9%), got ' + mgWeakFlop3.toFixed(3));
  var mgSecondFlop0 = EQ.estimateEquityVsBettingRangeMulti(hand('7s As'), q72, rohan.ag, rohan.bl, [0], rohan.gt);
  ok(mgSecondFlop0 > 0.52 && mgSecondFlop0 < 0.57, 'gated multiway second pair vs Rohan on dry Q72 + random behind ~55% (truth 55.0%, ungated 33.4%), got ' + mgSecondFlop0.toFixed(3));
  var mgSecondTurn0 = EQ.estimateEquityVsBettingRangeMulti(hand('7s As'), q725, rohan.ag, rohan.bl, [0], rohan.gt);
  ok(mgSecondTurn0 > 0.52 && mgSecondTurn0 < 0.57, 'gated multiway second pair vs Rohan on dry Q725 + random behind ~55% (truth 54.1%, ungated 28.4%), got ' + mgSecondTurn0.toFixed(3));
  var mgWeakTurn3 = EQ.estimateEquityVsBettingRangeMulti(hand('2c Ac'), q725, rohan.ag, rohan.bl, [3], rohan.gt);
  ok(mgWeakTurn3 > 0.20 && mgWeakTurn3 < 0.25, 'gated multiway weak pair vs Rohan on dry Q725 + tier-3 caller ~23% (truth 22.8%, ungated 14.0%), got ' + mgWeakTurn3.toFixed(3));
  var mgTopRiver3 = EQ.estimateEquityVsBettingRangeMulti(hand('Qh Ah'), q7259, rohan.ag, rohan.bl, [3], rohan.gt);
  ok(mgTopRiver3 > 0.51 && mgTopRiver3 < 0.56, 'gated multiway top pair vs Rohan on dry Q7259 + tier-3 caller ~54% (truth 54.9%, ungated 38.2%), got ' + mgTopRiver3.toFixed(3));
  var mgSecondRiver0 = EQ.estimateEquityVsBettingRangeMulti(hand('7s As'), q7259, rohan.ag, rohan.bl, [0], rohan.gt);
  ok(mgSecondRiver0 > 0.38 && mgSecondRiver0 < 0.44, 'gated multiway second pair vs Rohan on dry Q7259 + random behind ~41% (truth 40.6%, ungated 14.7%), got ' + mgSecondRiver0.toFixed(3));
  var mgTopWetRiver0 = EQ.estimateEquityVsBettingRangeMulti(hand('Qd Ah'), qj759, rohan.ag, rohan.bl, [0], rohan.gt);
  ok(mgTopWetRiver0 > 0.35 && mgTopWetRiver0 < 0.38, 'gated multiway top pair vs Rohan on wet QJ759 + random behind ~37% (truth 36.6%, the old 32.9% read the 3.8-point flush-board residual — fixed v1.8.371 by pricing river holdings on equity vs two opponents), got ' + mgTopWetRiver0.toFixed(3));
  var mgTopWetRiver3 = EQ.estimateEquityVsBettingRangeMulti(hand('Qd Ah'), qj759, rohan.ag, rohan.bl, [3], rohan.gt);
  ok(mgTopWetRiver3 > 0.28 && mgTopWetRiver3 < 0.32, 'gated multiway top pair vs Rohan on wet QJ759 + tier-3 caller ~30% (truth 30.9%, old 27.1%), got ' + mgTopWetRiver3.toFixed(3));
  var mgTopWetRiver40 = EQ.estimateEquityVsBettingRangeMulti(hand('Qd Ah'), qj759, rohan.ag, rohan.bl, [3, 0], rohan.gt);
  ok(mgTopWetRiver40 > 0.22 && mgTopWetRiver40 < 0.29, 'gated multiway top pair vs Rohan on wet QJ759 + tier-3 caller and random behind (4-handed) ~25% (truth 25.0-26.1%, old 22.3% — the nOpp=3 river branch prices on seeded triple Monte Carlo), got ' + mgTopWetRiver40.toFixed(3));
  (function () {
    var board = hand('Qh Jh 7s 5d 9h');
    var known = {};
    board.forEach(function (c) { known[c.r * 10 + c.s] = 1; });
    var rest = [];
    for (var s = 0; s < 4; s++) for (var r = 2; r <= 14; r++) if (!known[r * 10 + s]) rest.push({ r: r, s: s });
    var pool = [];
    for (var i = 0; i < rest.length; i++) for (var j = i + 1; j < rest.length; j++) pool.push([rest[i], rest[j]]);
    var scores = pool.map(function (h) { return E.evaluate7Fast(h.concat(board)).score; });
    var keys = pool.map(function (h) { return [h[0].r * 10 + h[0].s, h[1].r * 10 + h[1].s]; });
    function idxOf(str) {
      var h = hand(str);
      var k0 = h[0].r * 10 + h[0].s, k1 = h[1].r * 10 + h[1].s;
      for (var q = 0; q < pool.length; q++) if ((keys[q][0] === k0 && keys[q][1] === k1) || (keys[q][0] === k1 && keys[q][1] === k0)) return q;
      return -1;
    }
    var a = idxOf('Kd Qc');
    var fast = EQ.eqVsTwoOnRiver(scores, keys, a);
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] || keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      for (var c = 0; c < pool.length; c++) {
        if (c === a || c === b) continue;
        if (keys[c][0] === keys[a][0] || keys[c][0] === keys[a][1] || keys[c][1] === keys[a][0] || keys[c][1] === keys[a][1]) continue;
        if (keys[c][0] === keys[b][0] || keys[c][0] === keys[b][1] || keys[c][1] === keys[b][0] || keys[c][1] === keys[b][1]) continue;
        tot++;
        var wb = scores[a] > scores[b], tb = scores[a] === scores[b];
        var wc = scores[a] > scores[c], tc = scores[a] === scores[c];
        if (wb && wc) sc += 1;
        else if ((tb && wc) || (wb && tc) || (tb && tc)) sc += 0.5;
      }
    }
    var brute = tot ? sc / tot : 0;
    ok(Math.abs(fast - brute) < 0.001, 'eqVsTwoOnRiver matches brute-force pair enumeration on QJ759 (fast ' + fast.toFixed(4) + ' vs brute ' + brute.toFixed(4) + ')');
    var rnd1 = EQ.seededRnd(777);
    var t1 = EQ.eqVsThreeOnRiver(scores, keys, a, rnd1);
    var rnd2 = EQ.seededRnd(777);
    var t2 = EQ.eqVsThreeOnRiver(scores, keys, a, rnd2);
    ok(t1 === t2, 'eqVsThreeOnRiver is deterministic for a fixed seed (got ' + t1.toFixed(4) + ')');
    ok(t1 < fast && t1 > 0, 'eqVsThreeOnRiver sits below the pair figure (beating three is harder than beating two): triple ' + t1.toFixed(4) + ' vs pair ' + fast.toFixed(4));
    var rndB = EQ.seededRnd(12345);
    var wins = 0, done = 0, att = 0;
    while (done < 20000 && att < 400000) {
      att++;
      var bi = Math.floor(rndB() * pool.length);
      if (bi === a || keys[bi][0] === keys[a][0] || keys[bi][0] === keys[a][1] || keys[bi][1] === keys[a][0] || keys[bi][1] === keys[a][1]) continue;
      var ci = Math.floor(rndB() * pool.length);
      if (ci === a || ci === bi || keys[ci][0] === keys[a][0] || keys[ci][0] === keys[a][1] || keys[ci][1] === keys[a][0] || keys[ci][1] === keys[a][1] ||
          keys[ci][0] === keys[bi][0] || keys[ci][0] === keys[bi][1] || keys[ci][1] === keys[bi][0] || keys[ci][1] === keys[bi][1]) continue;
      var di = Math.floor(rndB() * pool.length);
      if (di === a || di === bi || di === ci || keys[di][0] === keys[a][0] || keys[di][0] === keys[a][1] || keys[di][1] === keys[a][0] || keys[di][1] === keys[a][1] ||
          keys[di][0] === keys[bi][0] || keys[di][0] === keys[bi][1] || keys[di][1] === keys[bi][0] || keys[di][1] === keys[bi][1] ||
          keys[di][0] === keys[ci][0] || keys[di][0] === keys[ci][1] || keys[di][1] === keys[ci][0] || keys[di][1] === keys[ci][1]) continue;
      var win = true, tie = false;
      if (scores[bi] > scores[a] || scores[ci] > scores[a] || scores[di] > scores[a]) win = false;
      else if (scores[bi] === scores[a] || scores[ci] === scores[a] || scores[di] === scores[a]) tie = true;
      done++;
      if (win) wins += tie ? 0.5 : 1;
    }
    var brute3 = done ? wins / done : 0;
    ok(Math.abs(t1 - brute3) < 0.12, 'eqVsThreeOnRiver agrees with an independent 20000-sample triple Monte Carlo within 4.5 sigma of its own 300-sample noise (seeded ' + t1.toFixed(4) + ' vs brute ' + brute3.toFixed(4) + ')');
  })();
  var ungatedSecondTurn0 = EQ.estimateEquityVsBettingRangeMulti(hand('7s As'), q725, rohan.ag, rohan.bl, [0]);
  ok(ungatedSecondTurn0 > 0.26 && ungatedSecondTurn0 < 0.31, 'the multiway gate is opt-in too: without bluffThrough the turn second pair + random behind still reads ~28% (the old low-biased price), got ' + ungatedSecondTurn0.toFixed(3));
  var mgTopRiver32 = EQ.estimateEquityVsBettingRangeMulti(hand('Qh Ah'), q7259, rohan.ag, rohan.bl, [3], rohan.gt);
  ok(mgTopRiver3 === mgTopRiver32, 'gated multiway estimator is deterministic per hand');
  var mgEmpty = EQ.estimateEquityVsBettingRangeMulti(hand('Qh Ah'), q7259, rohan.ag, rohan.bl, [], rohan.gt);
  var huGated = EQ.estimateEquityVsBettingRange(hand('Qh Ah'), q7259, rohan.ag, rohan.bl, 1, rohan.gt);
  ok(Math.abs(mgEmpty - huGated) < 0.01, 'gated multiway with no extra opponents agrees with the gated heads-up river estimator within sampling noise (multi is a 24000-sample acceptance estimate of the single estimator\'s exact weighted average — SE ~0.2 points — got ' + mgEmpty.toFixed(3) + ' vs ' + huGated.toFixed(3) + ')');
  ok(EQ.estimateEquityVsBettingRangeMulti(null, q7259, rohan.ag, rohan.bl, [3], rohan.gt) === null, 'gated multiway estimator returns null without a hero hand');
})();

// ---------- big-slice multiway estimator (v1.8.372) ----------
// The multiway guard folded top pair to a 1.0x Rock river bet quoting the
// all-bet multi price (20%/22% vs a 25%/33% need), while the big-slice
// multi truth is 77%/88%: on Q7259 no holding reaches madeStrength 0.74,
// so the Rock's monsters bet 0.55x and never reach the big band — his
// 1.0x bets are only rare bluffs (big-bet mass 0.5 of 1081 holdings).
// estimateEquityVsBettingRangeBigMulti prices p x pBig (the Big
// estimator's analytic size share) inside the Multi estimator's shared-
// runout acceptance loop, so the bet decision reads equity vs nOpp (the
// v1.8.371 fix) and only the big slice is weighted. Validated
// (hidden_files/372-bigmulti-validate2.log, 200 botDecide reps/holding):
// worst gap 3.4 points over 6 dry cells; the LAG cells track within
// 0.5. The Rock second-pair behind cell reads 54.3% against a 61.0%
// truth (the thin big-bet mass makes both the truth and the seeded
// acceptance stream suit-sensitive by a few points — the v1.8.371
// lesson). The friendly flag matters: the LAG is friendly,
// and passing false understates his big slice by 13 points (the first
// validation run did exactly that).
(function () {
  var q7259 = hand('Qd 7h 2s 5c 9h');
  var rock = { ag: 0.2, bl: 0.02, fr: false };
  var lag = { ag: 0.8, bl: 0.35, fr: true };
  var bmRockTop3 = EQ.estimateEquityVsBettingRangeBigMulti(hand('Qd Ah'), q7259, rock.ag, rock.bl, rock.fr, [3]);
  ok(bmRockTop3 > 0.73 && bmRockTop3 < 0.81, 'big-slice multiway top pair vs Rock on dry Q7259 + tier-3 caller ~77% (truth 77.1%, all-bet multi 19.7% — his big bets are rare bluffs), got ' + bmRockTop3.toFixed(3));
  var bmRockTop0 = EQ.estimateEquityVsBettingRangeBigMulti(hand('Qd Ah'), q7259, rock.ag, rock.bl, rock.fr, [0]);
  ok(bmRockTop0 > 0.84 && bmRockTop0 < 0.92, 'big-slice multiway top pair vs Rock on dry Q7259 + random behind ~88% (truth 87.7%), got ' + bmRockTop0.toFixed(3));
  var bmRockSecond3 = EQ.estimateEquityVsBettingRangeBigMulti(hand('7s As'), q7259, rock.ag, rock.bl, rock.fr, [3]);
  ok(bmRockSecond3 > 0.29 && bmRockSecond3 < 0.37, 'big-slice multiway second pair vs Rock on dry Q7259 + tier-3 caller ~33% (truth 33.7% — the thin big-bet mass makes the seeded acceptance stream suit-sensitive by a few points, so the band is wider here; a call either way vs a 25% need), got ' + bmRockSecond3.toFixed(3));
  var bmRockSecond0 = EQ.estimateEquityVsBettingRangeBigMulti(hand('7s As'), q7259, rock.ag, rock.bl, rock.fr, [0]);
  ok(bmRockSecond0 > 0.53 && bmRockSecond0 < 0.62, 'big-slice multiway second pair vs Rock on dry Q7259 + random behind ~58% (truth 61.0%), got ' + bmRockSecond0.toFixed(3));
  var bmLagTop3 = EQ.estimateEquityVsBettingRangeBigMulti(hand('Qd Ah'), q7259, lag.ag, lag.bl, lag.fr, [3]);
  ok(bmLagTop3 > 0.19 && bmLagTop3 < 0.26, 'big-slice multiway top pair vs LAG on dry Q7259 + tier-3 caller ~22% (truth 22.7% — the fold stays, now quoting the big slice instead of the 35% all-bet price), got ' + bmLagTop3.toFixed(3));
  var bmLagTop0 = EQ.estimateEquityVsBettingRangeBigMulti(hand('Qd Ah'), q7259, lag.ag, lag.bl, lag.fr, [0]);
  ok(bmLagTop0 > 0.22 && bmLagTop0 < 0.29, 'big-slice multiway top pair vs LAG on dry Q7259 + random behind ~26% (truth 26.3%), got ' + bmLagTop0.toFixed(3));
  var bmLagSecond3 = EQ.estimateEquityVsBettingRangeBigMulti(hand('7s As'), q7259, lag.ag, lag.bl, lag.fr, [3]);
  ok(bmLagSecond3 > 0.03 && bmLagSecond3 < 0.09, 'big-slice multiway second pair vs LAG on dry Q7259 + tier-3 caller ~6% (truth 5.9%), got ' + bmLagSecond3.toFixed(3));
  var bmLagSecond0 = EQ.estimateEquityVsBettingRangeBigMulti(hand('7s As'), q7259, lag.ag, lag.bl, lag.fr, [0]);
  ok(bmLagSecond0 > 0.07 && bmLagSecond0 < 0.14, 'big-slice multiway second pair vs LAG on dry Q7259 + random behind ~11% (truth 10.7%), got ' + bmLagSecond0.toFixed(3));
  var bmRockTop3b = EQ.estimateEquityVsBettingRangeBigMulti(hand('Qd Ah'), q7259, rock.ag, rock.bl, rock.fr, [3]);
  ok(bmRockTop3 === bmRockTop3b, 'big-slice multiway estimator is deterministic per hand');
  ok(EQ.estimateEquityVsBettingRangeBigMulti(null, q7259, rock.ag, rock.bl, rock.fr, [3]) === null, 'big-slice multiway estimator returns null without a hero hand');
  var multiRockTop3 = EQ.estimateEquityVsBettingRangeMulti(hand('Qd Ah'), q7259, rock.ag, rock.bl, [3]);
  var multiLagTop3 = EQ.estimateEquityVsBettingRangeMulti(hand('Qd Ah'), q7259, lag.ag, lag.bl, [3]);
  ok(bmRockTop3 > multiRockTop3 + 0.30, 'the size inversion: the Rock\'s big slice (77%) sits far above his all-bet multi price (20%) — big bets from a tight player on a board with no monster branch are bluffs');
  ok(bmLagTop3 < multiLagTop3 - 0.05, 'the size inversion, other direction: the LAG\'s big slice (22%) sits below his all-bet multi price (35%) — his big bets are value-heavier than his average bet');
})();

// ---------- small-slice multiway estimator (v1.8.373) ----------
// The multiway guard quoted the all-bet multi price (35%/40% vs an
// 18%/22% need) to a 0.4x LAG river bet, while the small-slice multi
// truth is 58%/67%: his small bets are mostly top pair and weaker
// holdings he is trying to get cheap value from, not the monsters that
// dominate his all-bet average. estimateEquityVsBettingRangeSmallMulti
// prices p x (1 - pBig) inside the Multi estimator's shared-runout
// acceptance loop. Validated (hidden_files/373-smallmulti-validate.log,
// 200 botDecide reps/holding): worst gap 1.5 points over 8 dry cells.
// The Rock's small slice is essentially his all-bet price (20%/22% vs
// 20%/22%) — his small bets ARE his normal value bets, so the quote
// barely moves; the LAG's moves 23-27 points. The friendly flag
// matters here too: the LAG is friendly, and passing false understates
// his small slice (the v1.8.371 lesson, re-learned on the big slice).
(function () {
  var q7259 = hand('Qd 7h 2s 5c 9h');
  var rock = { ag: 0.2, bl: 0.02, fr: false };
  var lag = { ag: 0.8, bl: 0.35, fr: true };
  var smLagTop3 = EQ.estimateEquityVsBettingRangeSmallMulti(hand('Qh Ah'), q7259, lag.ag, lag.bl, lag.fr, [3]);
  ok(smLagTop3 > 0.56 && smLagTop3 < 0.62, 'small-slice multiway top pair vs LAG on dry Q7259 + tier-3 caller ~59% (truth 57.6% for Qh Ah, all-bet multi 34.7% — the flagship fix: the quote moves 35% to 59%), got ' + smLagTop3.toFixed(3));
  var smLagTop0 = EQ.estimateEquityVsBettingRangeSmallMulti(hand('Qh Ah'), q7259, lag.ag, lag.bl, lag.fr, [0]);
  ok(smLagTop0 > 0.64 && smLagTop0 < 0.70, 'small-slice multiway top pair vs LAG on dry Q7259 + random behind ~67% (truth 67.2%), got ' + smLagTop0.toFixed(3));
  var smLagSecond3 = EQ.estimateEquityVsBettingRangeSmallMulti(hand('7s As'), q7259, lag.ag, lag.bl, lag.fr, [3]);
  ok(smLagSecond3 > 0.00 && smLagSecond3 < 0.03, 'small-slice multiway second pair vs LAG on dry Q7259 + tier-3 caller ~1% (truth 0.8%), got ' + smLagSecond3.toFixed(3));
  var smLagSecond0 = EQ.estimateEquityVsBettingRangeSmallMulti(hand('7s As'), q7259, lag.ag, lag.bl, lag.fr, [0]);
  ok(smLagSecond0 > 0.00 && smLagSecond0 < 0.04, 'small-slice multiway second pair vs LAG on dry Q7259 + random behind ~2% (truth 1.4%), got ' + smLagSecond0.toFixed(3));
  var smRockTop3 = EQ.estimateEquityVsBettingRangeSmallMulti(hand('Qh Ah'), q7259, rock.ag, rock.bl, rock.fr, [3]);
  ok(smRockTop3 > 0.17 && smRockTop3 < 0.23, 'small-slice multiway top pair vs Rock on dry Q7259 + tier-3 caller ~20% (truth 18.2% — his small slice is his all-bet price, the quote barely moves), got ' + smRockTop3.toFixed(3));
  var smRockTop0 = EQ.estimateEquityVsBettingRangeSmallMulti(hand('Qh Ah'), q7259, rock.ag, rock.bl, rock.fr, [0]);
  ok(smRockTop0 > 0.19 && smRockTop0 < 0.25, 'small-slice multiway top pair vs Rock on dry Q7259 + random behind ~22% (truth 22.1%), got ' + smRockTop0.toFixed(3));
  var smRockSecond3 = EQ.estimateEquityVsBettingRangeSmallMulti(hand('7s As'), q7259, rock.ag, rock.bl, rock.fr, [3]);
  ok(smRockSecond3 > 0.00 && smRockSecond3 < 0.02, 'small-slice multiway second pair vs Rock on dry Q7259 + tier-3 caller ~0% (truth 0.2%), got ' + smRockSecond3.toFixed(3));
  var smRockSecond0 = EQ.estimateEquityVsBettingRangeSmallMulti(hand('7s As'), q7259, rock.ag, rock.bl, rock.fr, [0]);
  ok(smRockSecond0 > 0.00 && smRockSecond0 < 0.02, 'small-slice multiway second pair vs Rock on dry Q7259 + random behind ~1% (truth 0.4%), got ' + smRockSecond0.toFixed(3));
  var smLagTop3b = EQ.estimateEquityVsBettingRangeSmallMulti(hand('Qh Ah'), q7259, lag.ag, lag.bl, lag.fr, [3]);
  ok(smLagTop3 === smLagTop3b, 'small-slice multiway estimator is deterministic per hand');
  ok(EQ.estimateEquityVsBettingRangeSmallMulti(null, q7259, lag.ag, lag.bl, lag.fr, [3]) === null, 'small-slice multiway estimator returns null without a hero hand');
  var multiLagTop3 = EQ.estimateEquityVsBettingRangeMulti(hand('Qh Ah'), q7259, lag.ag, lag.bl, [3]);
  var multiRockTop3 = EQ.estimateEquityVsBettingRangeMulti(hand('Qh Ah'), q7259, rock.ag, rock.bl, [3]);
  ok(smLagTop3 > multiLagTop3 + 0.15, 'the size inversion, small side: the LAG\'s small slice (59%) sits far above his all-bet multi price (35%) — his small bets are value-heavy on weak holdings');
  ok(Math.abs(smRockTop3 - multiRockTop3) < 0.03, 'the Rock\'s small slice (~20%) is his all-bet price (~20%): his small bets are his normal value bets, so slicing changes nothing here');
})();

// ---------- monster-pass single source of truth (v1.8.367) ----------
// The bot's neverRaise gate (bots.js botDecide) lets a monster through
// at a hardcoded 0.7 while equity.js names the same number
// NEVER_RAISE_MONSTER_PASS = 0.7 — and Rohan's profile declared
// monsterThrough: 1.0, a value no code ever reads as a rate (the gate
// uses it only as truthiness). Three spellings of one number, two of
// them wrong-or-dead: if the bot's literal ever drifted from the
// estimator's constant, the whole gate model (v1.8.363/364/366) would
// silently price against the wrong bot. The constant is now exported
// from equity.js, the bot reads it in both Node and the browser
// (equity.js loads first, so the top-level var is global there), and
// Rohan's profile states the real rate. Behavior-neutral by
// construction: the profile value is truthy either way, and the gate
// rate is the same 0.7. The behavioral pin ties the bot's measured
// monster bet-through rate to the exported constant, so a future
// drift fails here first.
(function () {
  ok(EQ.NEVER_RAISE_MONSTER_PASS === 0.7, 'the monster-pass rate is exported from equity.js as NEVER_RAISE_MONSTER_PASS = 0.7 (it was undefined in Node before v1.8.367), got ' + EQ.NEVER_RAISE_MONSTER_PASS);
  var fs = require('fs');
  var botsSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'bots.js'), 'utf8');
  var gateLine = botsSrc.split('\n').filter(function (l) { return l.indexOf('monsterThrough') !== -1 && l.indexOf('Math.random()') !== -1; })[0] || '';
  ok(gateLine.indexOf('NEVER_RAISE_MONSTER_PASS') !== -1 && gateLine.indexOf('Math.random() < 0.7') === -1,
    'the bot gate reads the exported constant, not a second 0.7 literal (got: ' + gateLine.trim() + ')');
  var rohan = BOTS.getArchetype('rohan');
  ok(rohan.monsterThrough === EQ.NEVER_RAISE_MONSTER_PASS,
    'Rohan\'s declared monsterThrough is the exported constant (was 1.0, a dead value no code read as a rate), got ' + rohan.monsterThrough);
  var q7259 = hand('Qd 7h 2s 5c 9h');
  var players = [
    { idx: 0, totalBet: 0, folded: false, sittingOut: false },
    { idx: 1, totalBet: 0, folded: false, sittingOut: false }
  ];
  var legal = { toCall: 0, canCheck: true, callAmount: 0, canBet: true, canRaise: true, minRaiseTo: 20, maxRaiseTo: 2000 };
  var here = { idx: 1, hole: hand('Qd Qh'), stack: 2000, bet: 0, totalBet: 0, archetype: rohan, folded: false };
  var table = {
    street: 'river', community: q7259, currentBet: 0, bb: 10, handNo: 1,
    button: 0, bbIdx: 5, players: players,
    canAct: function (q) { return q === here; },
    potTotal: function () { return 400; },
    livePlayers: function () { return players; },
    legalActions: function () { return legal; }
  };
  var bets = 0, reps = 2000;
  for (var k = 0; k < reps; k++) {
    var mv = BOTS.botDecide(table, here);
    if (mv && (mv.a === 'bet' || mv.a === 'raise')) bets++;
  }
  var rate = bets / reps;
  ok(Math.abs(rate - EQ.NEVER_RAISE_MONSTER_PASS) < 0.05,
    'Rohan\'s monster bet-through rate tracks the exported constant over 2000 reps (a set of queens on Q7259: ' + (rate * 100).toFixed(1) + '% vs constant ' + (EQ.NEVER_RAISE_MONSTER_PASS * 100).toFixed(0) + '%; the ~5-sigma band only fails if the bot and the constant drift apart)');
})();

// ---------- Donald size-split custom estimators (v1.8.368) ----------
// Donald is a custom bettor whose size tells: draws bet 0.7x and mid
// hands overbet 1.5-2.3x on wet boards pre-river, the rest fall through
// the generic sizer — so his small bets are mostly monsters and weak
// made hands that could not bet big, while his big bets are draws and
// the fall-through big share. The lumped custom estimator prices every
// bet off one pool and tracks the all-bet truth within ~1.3 points, but
// the buckets differ by 20-40 points (second pair Q72: small truth
// 29.1% vs large 63.5%; weak pair Q7259 river: small 3.4% vs large
// 36.6%; top pair QJ759 river INVERTED: small 73.4% vs large 45.8% —
// his small bets are the monsters). The new small/big estimators split
// the pool the same way the generic slices do (v1.8.356-360): small is
// fall-through only, big is the draw branch plus the fall-through big
// share, and the overbet branch belongs to neither slice. Validated
// against the Donald truth probe (hidden_files/366-donald-size-truth
// .log, 24 cells): worst small gap 1.5 points, worst large gap 1.8.
// The over bucket measured 0.000 on every probe board — none of the six
// boards is wet by Donald's own definition (3-flush or 3 ranks within
// 4) on a pre-river street, so the overbet branch never fired there;
// overbets keep the lumped price plus the caveat, and the over slice
// is a separate future job on a genuinely wet board.
(function () {
  var q72 = hand('Qd 7h 2s');
  var q725 = hand('Qd 7h 2s 5c');
  var qj75 = hand('Qh Jh 7s 5d');
  var q7259 = hand('Qd 7h 2s 5c 9h');
  var qj759 = hand('Qh Jh 7s 5d 9h');
  var don = { ag: 0.45, bl: 0.5, fr: true };
  var sSecondFlop = EQ.estimateEquityVsBettingRangeCustomSmallPostflop(hand('7s As'), q72, 'donald', don.ag, don.bl, don.fr);
  ok(sSecondFlop > 0.28 && sSecondFlop < 0.33, 'Donald small-slice second pair on dry Q72 flop ~31% (truth 29.1%, lumped 50.9% — the old call), got ' + sSecondFlop.toFixed(3));
  var bSecondFlop = EQ.estimateEquityVsBettingRangeCustomBigPostflop(hand('7s As'), q72, 'donald', don.ag, don.bl, don.fr);
  ok(bSecondFlop > 0.61 && bSecondFlop < 0.66, 'Donald big-slice second pair on dry Q72 flop ~64% (truth 63.5%, lumped 50.9%), got ' + bSecondFlop.toFixed(3));
  var sWeakFlop = EQ.estimateEquityVsBettingRangeCustomSmallPostflop(hand('2c Ac'), q72, 'donald', don.ag, don.bl, don.fr);
  ok(sWeakFlop > 0.18 && sWeakFlop < 0.23, 'Donald small-slice weak pair on dry Q72 flop ~21% (truth 19.6%, lumped 38.1% — the old call), got ' + sWeakFlop.toFixed(3));
  var bWeakTurn = EQ.estimateEquityVsBettingRangeCustomBigPostflop(hand('2c Ac'), q725, 'donald', don.ag, don.bl, don.fr);
  ok(bWeakTurn > 0.48 && bWeakTurn < 0.53, 'Donald big-slice weak pair on dry Q725 turn ~51% (truth 48.7%, lumped 37.6%), got ' + bWeakTurn.toFixed(3));
  var sWeakWetTurn = EQ.estimateEquityVsBettingRangeCustomSmallPostflop(hand('5h Ad'), qj75, 'donald', don.ag, don.bl, don.fr);
  ok(sWeakWetTurn > 0.12 && sWeakWetTurn < 0.17, 'Donald small-slice weak pair on wet QJ75 turn ~14% (truth 14.2%, lumped 38.7% — the old call), got ' + sWeakWetTurn.toFixed(3));
  var sSecondRiver = EQ.estimateEquityVsBettingRangeCustomSmall(hand('7s As'), q7259, 'donald', don.ag, don.bl, don.fr);
  ok(sSecondRiver > 0.07 && sSecondRiver < 0.12, 'Donald small-slice second pair on dry Q7259 river ~10% (truth 10.2%, lumped 38.2% — the old call), got ' + sSecondRiver.toFixed(3));
  var bSecondRiver = EQ.estimateEquityVsBettingRangeCustomBig(hand('7s As'), q7259, 'donald', don.ag, don.bl, don.fr);
  ok(bSecondRiver > 0.49 && bSecondRiver < 0.53, 'Donald big-slice second pair on dry Q7259 river ~51% (truth 51.7%, lumped 38.2%), got ' + bSecondRiver.toFixed(3));
  var sWeakRiver = EQ.estimateEquityVsBettingRangeCustomSmall(hand('2c Ac'), q7259, 'donald', don.ag, don.bl, don.fr);
  ok(sWeakRiver > 0.01 && sWeakRiver < 0.06, 'Donald small-slice weak pair on dry Q7259 river ~3% (truth 3.4%, lumped 25.4%), got ' + sWeakRiver.toFixed(3));
  var bWeakRiver = EQ.estimateEquityVsBettingRangeCustomBig(hand('2c Ac'), q7259, 'donald', don.ag, don.bl, don.fr);
  ok(bWeakRiver > 0.33 && bWeakRiver < 0.38, 'Donald big-slice weak pair on dry Q7259 river ~36% (truth 36.6%, lumped 25.4% — the old fold), got ' + bWeakRiver.toFixed(3));
  var sTopWetRiver = EQ.estimateEquityVsBettingRangeCustomSmall(hand('Qd Ah'), qj759, 'donald', don.ag, don.bl, don.fr);
  ok(sTopWetRiver > 0.71 && sTopWetRiver < 0.75, 'Donald small-slice top pair on wet QJ759 river ~73% (truth 73.4% — the inverted cell: his small bets are the monsters), got ' + sTopWetRiver.toFixed(3));
  var bTopWetRiver = EQ.estimateEquityVsBettingRangeCustomBig(hand('Qd Ah'), qj759, 'donald', don.ag, don.bl, don.fr);
  ok(bTopWetRiver > 0.44 && bTopWetRiver < 0.48, 'Donald big-slice top pair on wet QJ759 river ~46% (truth 45.8%, lumped 54.0%), got ' + bTopWetRiver.toFixed(3));
  var lumpTopWetRiver = EQ.estimateEquityVsBettingRangeCustom(hand('Qd Ah'), qj759, 'donald', don.ag, don.bl, don.fr);
  function impliedSmallWeight(small, big, lumped) { return (lumped - big) / (small - big); }
  var wSecond = impliedSmallWeight(sSecondRiver, bSecondRiver, EQ.estimateEquityVsBettingRangeCustom(hand('7s As'), q7259, 'donald', don.ag, don.bl, don.fr));
  var wWeak = impliedSmallWeight(sWeakRiver, bWeakRiver, EQ.estimateEquityVsBettingRangeCustom(hand('2c Ac'), q7259, 'donald', don.ag, don.bl, don.fr));
  var wTop = impliedSmallWeight(sTopWetRiver, bTopWetRiver, lumpTopWetRiver);
  ok(wSecond > 0.2 && wSecond < 0.4 && wWeak > 0.2 && wWeak < 0.4 && wTop > 0.2 && wTop < 0.4,
    'the slices mix back to the lumped price: the implied small-bet share of Donald\'s river betting range is ~0.30 on all three river cells (second ' + wSecond.toFixed(2) + ', weak ' + wWeak.toFixed(2) + ', top wet ' + wTop.toFixed(2) + ') — a shared-pool identity, so a future edit that changes one estimator\'s pool but not the others pushes a weight outside [0, 1] and fails here');
  ok(EQ.estimateEquityVsBettingRangeCustomSmall(hand('7s As'), q7259, 'alice', don.ag, don.bl, don.fr) === null, 'the custom small-slice estimator returns null for Alice (her sizing is a coin flip, v1.8.341 — slices would equal lumped)');
  ok(EQ.estimateEquityVsBettingRangeCustomBigPostflop(hand('7s As'), q72, 'nathan', don.ag, don.bl, don.fr) === null, 'the custom big-slice postflop estimator returns null for Nathan (his river split is random within the monster pool)');
  var sSecondFlop2 = EQ.estimateEquityVsBettingRangeCustomSmallPostflop(hand('7s As'), q72, 'donald', don.ag, don.bl, don.fr);
  ok(sSecondFlop === sSecondFlop2, 'the custom small-slice postflop estimator is deterministic per hand');
  var bTopWetRiver2 = EQ.estimateEquityVsBettingRangeCustomBig(hand('Qd Ah'), qj759, 'donald', don.ag, don.bl, don.fr);
  ok(bTopWetRiver === bTopWetRiver2, 'the custom big-slice river estimator is deterministic per hand');
  ok(EQ.estimateEquityVsBettingRangeCustomSmall(null, q7259, 'donald', don.ag, don.bl, don.fr) === null, 'the custom small-slice estimator returns null without a hero hand');
})();

// ---------- Maniac raise-range validation (v1.8.369) ----------
// The lab had facing-raise spots for alice, lag, nathan, rock and
// station, but none for the Maniac — and his raise rule is the most
// extreme of the generics (aggression 0.95, bluff 0.55, threeBetTier
// 5). A raise-truth probe (hidden_files/366-maniac-raise-truth-probe
// .js, river, hero bets 200 into 400, villain deep at stack 2000,
// 20 botDecide reps per villain holding) measures hero equity vs the
// raise range against estimateEquityVsRaiseRange at the coach's needV
// (0.25: heroBet / (heroPot + heroBet), heroPot includes the bet).
// Worst gap 1.5 points over 8 cells — the estimator already models
// him: the value-raise (eq > 0.74 at aggression x 0.55 / x 0.22) and
// bluff-raise (bluff x 0.16) branches match botDecide line for line,
// and the SPR shove branch is deliberately out of scope (the coach
// only uses the estimator when villainRaiseInfo.deep, spr >= 2.5).
// The first probe run used an impossible hero (QhAh on QJ759, where
// Qh is on the board) and read 99% for top pair — the duplicate card
// corrupts the evaluation; the corrected run with QdAh reads 11.6%,
// and the coach folds it quoting 12%. Same trap as the v1.8.360
// board-specific-hero lesson: a probe hero must not share a card
// with its board.
(function () {
  var q7259 = hand('Qd 7h 2s 5c 9h');
  var qj759 = hand('Qh Jh 7s 5d 9h');
  var man = { ag: 0.95, bl: 0.55, st: 0.65 };
  var rTopDry = EQ.estimateEquityVsRaiseRange(hand('Qh Ah'), q7259, man.ag, man.bl, man.st, 0.25, false);
  ok(rTopDry > 0.31 && rTopDry < 0.36, 'top pair vs the Maniac\'s river raise on dry Q7259 ~32% (measured 32.0%, a call vs a 25% need, v1.8.376), got ' + rTopDry.toFixed(3));
  var rSecondDry = EQ.estimateEquityVsRaiseRange(hand('7s As'), q7259, man.ag, man.bl, man.st, 0.25, false);
  ok(rSecondDry >= 0 && rSecondDry < 0.01, 'second pair vs the Maniac\'s river raise on dry Q7259 is ~0% (measured 0.1% — every hand he raises with there beats it; the ramp tail reads 0.3%, v1.8.376), got ' + rSecondDry);
  var rTopWet = EQ.estimateEquityVsRaiseRange(hand('Qd Ah'), qj759, man.ag, man.bl, man.st, 0.25, false);
  ok(rTopWet > 0.10 && rTopWet < 0.14, 'top pair vs the Maniac\'s river raise on wet QJ759 ~12% (measured 11.6% — the wet raise pool is monster-heavy: straights, flushes and two pair raise at 52%, so top pair folds vs a 25% need), got ' + rTopWet.toFixed(3));
  var rSecondWet = EQ.estimateEquityVsRaiseRange(hand('Js Ad'), qj759, man.ag, man.bl, man.st, 0.25, false);
  ok(rSecondWet >= 0 && rSecondWet < 0.02, 'second pair vs the Maniac\'s river raise on wet QJ759 is ~1% (measured 1.2%, inside the 1.5-point validation band; the ramp tail reads 1.4%, v1.8.376), got ' + rSecondWet);
  var rNutWet = EQ.estimateEquityVsRaiseRange(hand('7h Ah'), qj759, man.ag, man.bl, man.st, 0.25, false);
  ok(rNutWet > 0.97 && rNutWet < 1.00, 'the nut flush vs the Maniac\'s river raise on wet QJ759 ~99% (measured 98.9% — 7hAh is the nut flush there, not weak pair), got ' + rNutWet.toFixed(3));
  var rTopDry2 = EQ.estimateEquityVsRaiseRange(hand('Qh Ah'), q7259, man.ag, man.bl, man.st, 0.25, false);
  ok(rTopDry === rTopDry2, 'the raise-range estimator is deterministic per hand');
  ok(EQ.estimateEquityVsRaiseRange(null, q7259, man.ag, man.bl, man.st, 0.25, false) === null, 'the raise-range estimator returns null without a hero hand');
  var rTopMulti = EQ.estimateEquityVsRaiseRangeMulti(hand('Qh Ah'), q7259, man.ag, man.bl, man.st, 0.25, false, [0], 0.1, false);
  ok(rTopMulti > 0.08 && rTopMulti < 0.16, 'top pair vs the Maniac river raise with a third player live ~12% (probe truth 11.8% at 60 reps; the lead-bet multi price read ~45%, v1.8.412), got ' + rTopMulti.toFixed(3));
  var rSetMulti = EQ.estimateEquityVsRaiseRangeMulti(hand('Qs Qh'), q7259, man.ag, man.bl, man.st, 0.25, false, [0], 0.1, false);
  ok(rSetMulti > 0.75 && rSetMulti < 0.90, 'a set vs the Maniac river raise multiway ~83% (probe truth 83.0%, v1.8.412), got ' + rSetMulti.toFixed(3));
  ok(EQ.estimateEquityVsRaiseRangeMulti(null, q7259, man.ag, man.bl, man.st, 0.25, false, [0], 0.1, false) === null, 'the raise-multi estimator returns null without a hero hand');
  var rAmoghMulti = EQ.estimateEquityVsRaiseRangeCustomMulti(hand('Qh Ah'), q7259, 'amogh', 1.0, 0.15, 0.7, 0.25, false, [0], 0.1, true);
  ok(rAmoghMulti > 0.04 && rAmoghMulti < 0.11, 'top pair vs Amogh river raise multiway ~7% (probe truth 6.0%; lead-multi read ~44%, v1.8.413), got ' + rAmoghMulti.toFixed(3));
  var rRohanSetMulti = EQ.estimateEquityVsRaiseRangeCustomMulti(hand('Qs Qh'), q7259, 'rohan', 0.05, 0.68, 0.65, 0.25, false, [0], 0.1, false);
  ok(rRohanSetMulti > 0.42 && rRohanSetMulti < 0.60, 'a set vs Rohan river raise multiway ~52% (probe truth 46.7%, v1.8.413), got ' + rRohanSetMulti.toFixed(3));
  ok(EQ.estimateEquityVsRaiseRangeCustomMulti(hand('Qh Ah'), q7259, 'nathan', 0.05, 0.02, 0.9, 0.25, false, [0], 0.1, false) === null, 'the custom raise-multi estimator returns null for Nathan (he never raises)');
  var rShoveShort = EQ.estimateEquityVsRaiseShoveShort(hand('Qh Ah'), q7259, 0.95, 0.55, 0.35, 0.25, false, 0.25, false, 1.0);
  ok(rShoveShort > 0.50 && rShoveShort < 0.64, 'top pair vs Maniac short-SPR river shove-raise ~57% (probe truth 56.9%; the deep raise pool reads 32%, v1.8.414), got ' + rShoveShort.toFixed(3));
  var rShoveShort93 = EQ.estimateEquityVsRaiseShoveShort(hand('9s 3d'), q7259, 0.95, 0.55, 0.35, 0.25, false, 0.25, false, 1.0);
  ok(rShoveShort93 > 0.03 && rShoveShort93 < 0.12, 'second pair vs Maniac short-SPR river shove-raise ~7% (probe truth 6.1%, v1.8.414), got ' + rShoveShort93.toFixed(3));
  var rShoveShortDonald = EQ.estimateEquityVsRaiseShoveShortCustom(hand('Qh Ah'), q7259, 'donald', 0.85, 0.15, 0.7, 0.25, 0.25, true, 1.0);
  ok(rShoveShortDonald > 0.50 && rShoveShortDonald < 0.65, 'top pair vs Donald short-SPR river shove-raise ~58% (probe truth 56.3%, v1.8.415), got ' + rShoveShortDonald.toFixed(3));
  var rShoveShortRohanSet = EQ.estimateEquityVsRaiseShoveShortCustom(hand('Qs Qh'), q7259, 'rohan', 0.05, 0.68, 0.65, 0.25, 0.25, false, 1.0);
  ok(rShoveShortRohanSet > 0.44 && rShoveShortRohanSet < 0.62, 'a set vs Rohan short-SPR river shove-raise ~52% (probe truth 56.9%; gated value only, no bluff mass, v1.8.415), got ' + rShoveShortRohanSet.toFixed(3));
  ok(EQ.estimateEquityVsRaiseShoveShortCustom(hand('Qh Ah'), q7259, 'nathan', 0.05, 0.02, 0.9, 0.25, 0.25, false, 1.0) === null, 'the custom shove-short estimator returns null for Nathan');
  var rShoveShortMulti = EQ.estimateEquityVsRaiseShoveShortMulti(hand('Qh Ah'), q7259, 0.95, 0.55, 0.35, 0.25, false, [0], 0.25, false, 1.0);
  ok(rShoveShortMulti > 0.15 && rShoveShortMulti < 0.27, 'top pair vs Maniac short-SPR river shove-raise multiway ~21% (probe truth 20.6%; lead-multi read ~45%, v1.8.416), got ' + rShoveShortMulti.toFixed(3));
  var rShoveShortCustomMulti = EQ.estimateEquityVsRaiseShoveShortCustomMulti(hand('Qh Ah'), q7259, 'amogh', 1.0, 0.15, 0.7, 0.25, [0], 0.25, true, 1.0);
  ok(rShoveShortCustomMulti > 0.16 && rShoveShortCustomMulti < 0.28, 'top pair vs Amogh short-SPR river shove-raise multiway ~22% (probe truth 20.7%, v1.8.416), got ' + rShoveShortCustomMulti.toFixed(3));
})();

// ---------- Donald overbet slice (v1.8.370) ----------
// The 368 size split left the over bucket unpriced: on the six dry
// probe boards Donald's overbet branch never fired (over weight
// 0.000), so overbets fell back to the lumped price plus a caveat —
// and worse, the tightBigBet guard folded EVERYTHING to his pre-river
// overbets (Donald is tight 0.8 by openTier 2), including top pair at
// 82% vs a 38% need. A wet-board truth probe
// (hidden_files/369-donald-over-truth-probe.js: 3-flush flop QJ7h and
// 3-flush turn QJ75h, 30 botDecide reps/holding; turn exact over the
// river card, flop seeded MC 20000 sims) measures the over bucket:
// top pair 82.5%/76.6%, second pair 43.7%/39.6%, weak pair
// 23.7%/16.8%, air 12.5%/4.1% — the lumped price overstates weak-pair
// equity vs an overbet by up to 24 points. The over pool is his
// explicit branch only (mid hands ms 0.4-0.78 on wet boards pre-river,
// 70%, 1.5-2.3x): the generic fall-through never exceeds 1.2x for him
// (max friendly frac 0.953 x max jitter 1.15 = 1.08), so
// genericOverProb returns 0 for every Donald class and the over
// weight is (1 - pDraw) * pWet. The estimator below tracks the over
// truth within 1.4 points on all 8 cells.
(function () {
  var qj7h = hand('Qh Jh 7h');
  var qj75h = hand('Qh Jh 7s 5h');
  var don = { ag: 0.45, bl: 0.5, fr: true };
  function overPin(hero, board, lo, hi, label, truth) {
    var v = EQ.estimateEquityVsBettingRangeCustomOverPostflop(hero, board, 'donald', don.ag, don.bl, don.fr);
    ok(v != null && v > lo && v < hi, label + ' vs Donald\'s overbet ~' + Math.round(v * 100) + '% (truth ' + truth + '%, band ' + Math.round(lo * 100) + '-' + Math.round(hi * 100) + '%)');
  }
  overPin(hand('Qd Ah'), qj7h, 0.80, 0.84, 'top pair vs Donald\'s overbet on the wet flop', 82.5);
  overPin(hand('Js Ad'), qj7h, 0.43, 0.47, 'second pair vs Donald\'s overbet on the wet flop', 43.7);
  overPin(hand('7c Ad'), qj7h, 0.21, 0.25, 'weak pair vs Donald\'s overbet on the wet flop', 23.7);
  overPin(hand('Kc 3s'), qj7h, 0.09, 0.13, 'air vs Donald\'s overbet on the wet flop', 12.5);
  overPin(hand('Qd Ah'), qj75h, 0.74, 0.78, 'top pair vs Donald\'s overbet on the wet turn', 76.6);
  overPin(hand('Js Ad'), qj75h, 0.38, 0.42, 'second pair vs Donald\'s overbet on the wet turn', 39.6);
  overPin(hand('7c Ad'), qj75h, 0.14, 0.18, 'weak pair vs Donald\'s overbet on the wet turn', 16.8);
  overPin(hand('Kc 3s'), qj75h, 0.02, 0.06, 'air vs Donald\'s overbet on the wet turn', 4.1);
  ok(EQ.estimateEquityVsBettingRangeCustomOverPostflop(hand('Qd Ah'), qj7h, 'alice', 0.35, 0, true) != null, 'the custom over estimator prices Alice\'s coin-flip overbet slice since v1.8.411 (monster shoves removed, so the over pool is weaker than her lumped range)');
  ok(EQ.estimateEquityVsBettingRangeCustomOverPostflop(hand('Qd Ah'), hand('Qh Jh 7s 5d 9h'), 'donald', don.ag, don.bl, don.fr) === null, 'the custom over estimator returns null on the river — Donald\'s overbet branch requires a pre-river street, so no over pool exists there');
  var o1 = EQ.estimateEquityVsBettingRangeCustomOverPostflop(hand('Qd Ah'), qj7h, 'donald', don.ag, don.bl, don.fr);
  var o2 = EQ.estimateEquityVsBettingRangeCustomOverPostflop(hand('Qd Ah'), qj7h, 'donald', don.ag, don.bl, don.fr);
  ok(o1 === o2, 'the over estimator is deterministic per hand');
  ok(EQ.estimateEquityVsBettingRangeCustomOverPostflop(null, qj7h, 'donald', don.ag, don.bl, don.fr) === null, 'the over estimator returns null without a hero hand');
})();

// ---------- custom multiway betting-range estimator (v1.8.303) ----------
(function () {
  var boardQ = hand('Qd 7h 2s 5c');
  var huA = EQ.estimateEquityVsBettingRangeCustomPostflop(hand('8s 7s'), boardQ, 'alice', 0.35, 0);
  var m0A = EQ.estimateEquityVsBettingRangeCustomMulti(hand('8s 7s'), boardQ, 'alice', 0.35, 0, []);
  ok(huA === m0A, 'custom multiway estimator with no extra opponents is exactly the custom heads-up estimator, got ' + m0A.toFixed(3) + ' vs ' + huA.toFixed(3));
  var m0bA = EQ.estimateEquityVsBettingRangeCustomMulti(hand('8s 7s'), boardQ, 'alice', 0.35, 0, []);
  ok(m0A === m0bA, 'custom multiway estimator is deterministic per hand (seeded)');
  var huN = EQ.estimateEquityVsBettingRangeCustomPostflop(hand('Kh Kc'), hand('7h 7d 2s 5c'), 'nathan', 0.05, 0.02);
  var m0N = EQ.estimateEquityVsBettingRangeCustomMulti(hand('Kh Kc'), hand('7h 7d 2s 5c'), 'nathan', 0.05, 0.02, []);
  ok(huN === m0N && huN != null, 'the identity holds for Nathan too on a board where his monster-only range is non-empty (5.7% heads-up), got ' + (m0N == null ? 'null' : m0N.toFixed(3)));
  var weakAmogh = EQ.estimateEquityVsBettingRangeCustomMulti(hand('2h 6s'), boardQ, 'amogh', 1.0, 0.15, [0]);
  ok(weakAmogh > 0.05 && weakAmogh < 0.11, 'weak pair vs Amogh + random behind ~8% (real-bot multiway truth 7.8%, v1.8.317; the v1.8.303 pin quoted 14% — that "truth" was the old HU-eq1 model\'s own output), got ' + weakAmogh.toFixed(3));
  var topDonald = EQ.estimateEquityVsBettingRangeCustomMulti(hand('Qh Jc'), boardQ, 'donald', 0.45, 0.5, [3]);
  ok(topDonald > 0.36 && topDonald < 0.43, 'top pair vs Donald + tier-3 caller ~39% (real-bot multiway truth ~41% under the corrected Donald rule, v1.8.334; the v1.8.311 pin quoted 44.8% — that "truth" was the pre-fix model\'s own output), got ' + topDonald.toFixed(3));
  var overAmogh = EQ.estimateEquityVsBettingRangeCustomMulti(hand('Kh Kc'), boardQ, 'amogh', 1.0, 0.15, [3]);
  ok(overAmogh > 0.46 && overAmogh < 0.54, 'overpair vs Amogh + tier-3 caller ~50% (real-bot multiway truth 50.0%, v1.8.317; the v1.8.303 pin quoted 60% — that "truth" was the old HU-eq1 model\'s own output), got ' + overAmogh.toFixed(3));
  var riverAmogh = EQ.estimateEquityVsBettingRangeCustomMulti(hand('Qh Jc'), hand('Qd 7h 2s 5c 9h'), 'amogh', 1.0, 0.15, [3]);
  ok(riverAmogh > 0.24 && riverAmogh < 0.28, 'the custom multiway estimator prices the river too: top pair vs Amogh + tier-3 caller ~26% (real-bot river-multiway truth 26.3%; the tier price quoted 36.6%), got ' + riverAmogh.toFixed(3));
  var riverAlice = EQ.estimateEquityVsBettingRangeCustomMulti(hand('Qh Jc'), hand('Qd 7h 2s 5c 9h'), 'alice', 0.35, 0, [3]);
  ok(riverAlice > 0.10 && riverAlice < 0.15, 'top pair vs Alice + tier-3 caller on the river ~13% (truth 11.7%; the tier price quoted 36.6% and called), got ' + riverAlice.toFixed(3));
  var riverDonald = EQ.estimateEquityVsBettingRangeCustomMulti(hand('Qh Jc'), hand('Qd 7h 2s 5c 9h'), 'donald', 0.45, 0.5, [3]);
  ok(riverDonald > 0.21 && riverDonald < 0.26, 'top pair vs Donald + tier-3 caller on the river ~24% (truth 23.7%; the pre-fix replica read 36.3%), got ' + riverDonald.toFixed(3));
  var riverNathan = EQ.estimateEquityVsBettingRangeCustomMulti(hand('Qh Jc'), hand('Qd 7h 2s 5c 9h'), 'nathan', 0.05, 0.02, [3]);
  ok(riverNathan == null, 'Nathan still returns null on the river multiway: his monster-only range is empty on Q7259, so the coach keeps the tier price there');
  var mCallerA = EQ.estimateEquityVsBettingRangeCustomMulti(hand('8s 7s'), boardQ, 'alice', 0.35, 0, [3]);
  ok(mCallerA < huA - 0.10, 'the caller dilutes the custom heads-up price by more than 10 points (37% heads-up, ~18% multiway)');
})();

// ---------- Amogh draw check gate (v1.8.319) ----------
// amoghPostflop checks 35% of draws with ms < 0.55 before the bet decision,
// but customBetProb credited draws at the full rate. Probe
// (hidden_files/amogh-turn-probe.js) on Qd7d2s5c: second pair 7x quotes
// 49.4% shipped vs a 46.8% real-bot truth; the gate moves the exact-eq1
// model 50.7% -> 50.0%, closer to truth.
(function () {
  var boardT = hand('Qd 7d 2s 5c');
  var wantDraw = EQ.customBetProb('amogh', hand('Ad Kd'), 0.1, 0.6, boardT, 1.0, 0.15, false);
  ok(wantDraw === 0.65, 'Amogh bets a wants-to-bet draw 65% of the time — the bot checks 35% of draws first (got ' + wantDraw + ')');
  var bluffDraw = EQ.customBetProb('amogh', hand('Ad Kd'), 0.1, 0.4, boardT, 1.0, 0.15, false);
  ok(Math.abs(bluffDraw - 0.65 * (0.15 * 0.30 * 0.55)) < 1e-12, 'Amogh bluffs a weak draw at 65% of the bluff rate (got ' + bluffDraw + ')');
  var noDraw = EQ.customBetProb('amogh', hand('Kh Kc'), 0.8, 0.7, boardT, 1.0, 0.15, false);
  ok(noDraw === 1, 'the gate does not touch a non-draw monster (got ' + noDraw + ')');
  var weakAmogh = EQ.estimateEquityVsBettingRangeCustomPostflop(hand('2h 6s'), boardT, 'amogh', 1.0, 0.15);
  ok(weakAmogh > 0.16 && weakAmogh < 0.20, 'weak pair 2h6s vs Amogh\'s turn bet ~18% (real-bot truth 17.6% — a botDecide decomposition over every holding, hidden_files/amogh-ramp-probe.js; the v1.8.319 note attributed the old ~3-point gap to the missing noise ramp, but the v1.8.322 hero-inclusive eq1 fix closed it: the step model is already faithful, class freqs within 0.6 points of the bot, and a probit ramp would quote 23% — the ramp is refuted for Amogh, not a fix), got ' + weakAmogh.toFixed(3));
})();

// ---------- Alice check gates (v1.8.320) ----------
// alicePostflop checks 65% of weak (ms < 0.40) high-eq hands and 40% of mid
// (0.40 <= ms < 0.52) high-eq hands before betting, but customBetProb
// credited every ms >= 0.52 OR eq1 >= 0.62 hand at p=1. Probe
// (hidden_files/alice-turn-probe.js) on Qd7d2s5c: second pair 7x quotes
// 31.1% shipped vs a 21.5% real-bot truth; the gates move the model to
// 24.3%. Weak pair 2x: 9.6% shipped vs 8.9% truth, gates land on 8.9%.
(function () {
  var boardT = hand('Qd 7d 2s 5c');
  var made = EQ.customBetProb('alice', hand('Ah Kh'), 0.6, 0.7, boardT, 0.35, 0, false);
  ok(made === 1, 'Alice bets a made hand (ms >= 0.52) every time (got ' + made + ')');
  var weakHigh = EQ.customBetProb('alice', hand('Ah Kh'), 0.3, 0.7, boardT, 0.35, 0, false);
  ok(weakHigh === 0.35, 'Alice bets a weak high-eq hand 35% of the time — the bot checks 65% of them first (got ' + weakHigh + ')');
  var midHigh = EQ.customBetProb('alice', hand('Ah Kh'), 0.45, 0.7, boardT, 0.35, 0, false);
  ok(midHigh === 0.60, 'Alice bets a mid high-eq hand 60% of the time — the bot checks 40% of them first (got ' + midHigh + ')');
  var weakLow = EQ.customBetProb('alice', hand('Ah Kh'), 0.3, 0.5, boardT, 0.35, 0, false);
  ok(weakLow === 0, 'Alice never bets a weak low-eq hand (got ' + weakLow + ')');
  var quote = EQ.estimateEquityVsBettingRangeCustomPostflop(hand('7s 6d'), boardT, 'alice', 0.35, 0);
  ok(quote > 0.20 && quote < 0.23, 'second pair 7x vs Alice turn ~21% after the hero-inclusive eq1 fix (v1.8.320 gates gave 25%, real-bot truth 21.5%), got ' + quote.toFixed(3));
})();

// ---------- Donald multiway bluff rate (v1.8.334) ----------
// donaldPostflop returns null for weak hands, so the generic fallback bets
// them — at bluff*0.10 multiway, not the heads-up bluff*(0.22+bluff*0.25).
// customBetProb's Donald branch ignored isMulti and credited the HU rate,
// stuffing the multiway betting range with weak hands hero beats. Probe
// (hidden_files/donald-decomp2-probe.js) on the Q725 river: weak holdings
// bet 4.9% in the real bot vs 17.2% in the model; the fix lands on 5.0%.
(function () {
  var boardT = hand('Qd 7d 2s 5c');
  var weakMulti = EQ.customBetProb('donald', hand('9h 4d'), 0.3, 0.5, boardT, 0.45, 0.5, false, true);
  ok(Math.abs(weakMulti - 0.5 * 0.10 * 0.55) < 1e-12, 'Donald bluffs a weak hand multiway at bluff*0.10 — the generic fallback multiway rate (got ' + weakMulti + ')');
  var weakHU = EQ.customBetProb('donald', hand('9h 4d'), 0.3, 0.5, boardT, 0.45, 0.5, false, false);
  ok(Math.abs(weakHU - 0.5 * (0.22 + 0.5 * 0.25) * 0.55) < 1e-12, 'Donald bluffs a weak hand heads-up at the heads-up rate (got ' + weakHU + ')');
})();

// ---------- Custom raise range, river (v1.8.337) ----------
// alicePostflop raises only with monsters (ms > 0.78) at 40% and never
// falls through to the generic fallback; amoghPostflop shoves monsters
// at 60% and returns null otherwise, so the generic fallback decides the
// rest; donaldPostflop returns null facing a bet, so his raise range IS
// the generic fallback's; nathanRiver never raises. On the paired Q7759
// board the monster line is reachable (full houses), where the unpaired
// Q7259 board has no ms > 0.78 holding at all — Alice's raise range is
// empty there and the estimator honestly returns null.
(function () {
  var boardP = hand('Qd 7h 7d 5c 9h');
  var rAlice2p = EQ.estimateEquityVsRaiseRangeCustom(hand('Qh Ac'), boardP, 'alice', 0.35, 0, 0.85, 0.25);
  ok(rAlice2p === 0, 'two pair vs Alice\'s river raise is 0% — her range is monsters only (got ' + rAlice2p + ')');
  var rAliceQF = EQ.estimateEquityVsRaiseRangeCustom(hand('Qs Qh'), boardP, 'alice', 0.35, 0, 0.85, 0.25);
  ok(rAliceQF > 0.93 && rAliceQF < 0.97, 'Queens-full vs Alice\'s river raise ~95% (got ' + rAliceQF.toFixed(3) + ')');
  var rAmogh2p = EQ.estimateEquityVsRaiseRangeCustom(hand('Qh Ac'), boardP, 'amogh', 1.0, 0.15, 0.7, 0.25);
  ok(rAmogh2p > 0.40 && rAmogh2p < 0.46, 'two pair vs Amogh\'s river raise ~43% — monsters at 60% plus the generic fallback (measured 43.1% by botDecide on the exact cell, v1.8.376; the old 40% pin was the step estimator, not truth) (got ' + rAmogh2p.toFixed(3) + ')');
  var rDonald2p = EQ.estimateEquityVsRaiseRangeCustom(hand('Qh Ac'), boardP, 'donald', 0.45, 0.5, 0.9, 0.25);
  ok(rDonald2p > 0.42 && rDonald2p < 0.48, 'two pair vs Donald\'s river raise ~45% — the generic fallback\'s range (measured 44.8% by botDecide on the exact cell, v1.8.376; the old 42% pin was the step estimator, not truth) (got ' + rDonald2p.toFixed(3) + ')');
  var rNathan = EQ.estimateEquityVsRaiseRangeCustom(hand('Qh Ac'), boardP, 'nathan', 0.05, 0.02, 0.9, 0.25);
  ok(rNathan == null, 'Nathan\'s river raise range is empty — he never raises, so the estimator returns null and the coach keeps the tier price');
  var rAliceUnpaired = EQ.estimateEquityVsRaiseRangeCustom(hand('Qh Ac'), hand('Qd 7h 2s 5c 9h'), 'alice', 0.35, 0, 0.85, 0.25);
  ok(rAliceUnpaired == null, 'Alice\'s raise range is empty on the unpaired Q7259 board — no holding clears her ms > 0.78 monster line there (two pair 0.569, set 0.671, straight 0.720)');
})();

// ---------- Custom raise range, postflop (v1.8.338) ----------
(function () {
  var boardT = hand('Qd 7h 7d 5c');
  var pAlice2p = EQ.estimateEquityVsRaiseRangeCustomPostflop(hand('Qh Ac'), boardT, 'alice', 0.35, 0, 0.85, 0.25);
  ok(pAlice2p > 0.01 && pAlice2p < 0.05, 'two pair vs Alice\'s turn raise ~3% (got ' + pAlice2p.toFixed(3) + ')');
  var pAmogh2p = EQ.estimateEquityVsRaiseRangeCustomPostflop(hand('Qh Ac'), boardT, 'amogh', 1.0, 0.15, 0.7, 0.25);
  ok(pAmogh2p > 0.38 && pAmogh2p < 0.44, 'two pair vs Amogh\'s turn raise ~41% (got ' + pAmogh2p.toFixed(3) + ')');
  var pDonald2p = EQ.estimateEquityVsRaiseRangeCustomPostflop(hand('Qh Ac'), boardT, 'donald', 0.45, 0.5, 0.9, 0.25);
  ok(pDonald2p > 0.42 && pDonald2p < 0.48, 'two pair vs Donald\'s turn raise ~45% (got ' + pDonald2p.toFixed(3) + ')');
  var pAliceQF = EQ.estimateEquityVsRaiseRangeCustomPostflop(hand('Qs Qh'), boardT, 'alice', 0.35, 0, 0.85, 0.25);
  ok(pAliceQF > 0.85 && pAliceQF < 0.91, 'Queens-full vs Alice\'s turn raise ~88% (got ' + pAliceQF.toFixed(3) + ')');
  var pNathan = EQ.estimateEquityVsRaiseRangeCustomPostflop(hand('Qh Ac'), boardT, 'nathan', 0.05, 0.02, 0.9, 0.25);
  ok(pNathan == null, 'Nathan\'s postflop raise range is empty too');
  var pFlop = EQ.estimateEquityVsRaiseRangeCustomPostflop(hand('Qh Ac'), hand('Qd 7h 7d'), 'alice', 0.35, 0, 0.85, 0.25);
  ok(pFlop > 0.0 && pFlop < 0.05, 'two pair vs Alice\'s flop raise ~2% (got ' + pFlop.toFixed(3) + ')');
})();

// ---------- seeded RNG: one mulberry32, shared (v1.8.285) ----------
(function () {
  var a = EQ.seededRnd(424242), b = EQ.seededRnd(424242);
  ok(a() === b(), 'seededRnd is deterministic per seed (two streams agree)');
  ok(Math.abs(EQ.seededRnd(424242)() - 0.128708) < 1e-6, 'seededRnd(424242) first draw is the mulberry32 golden value, not the glibc LCG');
  var rp1 = EQ.estimateEquityVsRangePostflop(hand('Ah Kh'), hand('Qh 7d 2c'), 2, 500);
  var rp2 = EQ.estimateEquityVsRangePostflop(hand('Ah Kh'), hand('Qh 7d 2c'), 2, 500);
  ok(rp1 === rp2, 'tier-range postflop equity is deterministic per hand (seeded, v1.8.286 — probe41 measured up to 8.4 points of wobble before)');
  var rg1 = EQ.estimateEquityVsRanges(hand('Ah Kh'), hand('Qh 7d 2c 5s'), [2, 0], 500);
  var rg2 = EQ.estimateEquityVsRanges(hand('Ah Kh'), hand('Qh 7d 2c 5s'), [2, 0], 500);
  ok(rg1 === rg2, 'multiway tier-range equity is deterministic per hand (seeded, v1.8.286)');
  var seedHole = hand('Ah Kh'), seedBoard = hand('Qh 7d 2c');
  var seedV = EQ.cardSeed(seedHole.concat(seedBoard), 3);
  var e1 = EQ.estimateEquity(seedHole, seedBoard, 3, 500, seedV);
  var e2 = EQ.estimateEquity(seedHole, seedBoard, 3, 500, seedV);
  ok(e1 === e2, 'generic equity with an explicit card seed is deterministic (v1.8.286 — the coach passes cardSeed, bots call it unseeded so their fold rates stay distributions)');
})();

// ---------- seeded tier estimators: 5000 iters off-river, exact on the river (v1.8.294) ----------
// The audit measured the seeded 500-iter tier prices against 20,000-sim
// truth: top pair QJ on the Q72 flop was 55.1% against 59.9%, second pair
// 7x on the Q72 turn 60.6% against 56.6% — up to 5 points of seed-locked
// error. 2,000 iters was measured and fell short (turn cell 59.1%, still
// 2.5 points off); 5,000 pins both within ~1 point, and the river price
// is exact enumeration now, so the river cells land within 0.2 points.
(function () {
  var topQ = EQ.estimateEquityVsRangePostflop(hand('Qs Jh'), hand('Qd 7s 2c'), 3, 5000);
  ok(topQ > 0.579 && topQ < 0.619, 'top pair QJ on Q72 flop vs tier-3 range ~59% (20k truth 59.9%), got ' + topQ.toFixed(3));
  var second = EQ.estimateEquityVsRangePostflop(hand('7h 6d'), hand('Qd 7s 2c 5h'), 4, 5000);
  ok(second > 0.546 && second < 0.586, 'second pair 7x on Q72 turn vs tier-4 range ~58% (20k truth 56.6%), got ' + second.toFixed(3));
  var twoRiver = EQ.estimateEquityVsRangePostflop(hand('9d 4s'), hand('Kd Kc 9s 4h 2d'), 3, 500);
  ok(twoRiver > 0.55 && twoRiver < 0.57, 'two pair 94 on KK9 river vs tier-3 range is exact at 500 iters too (exact 56.0%), got ' + twoRiver.toFixed(3));
  var overRiver = EQ.estimateEquityVsRangePostflop(hand('Ks Kh'), hand('Qd 7s 2c 5h 9d'), 3, 500);
  ok(overRiver > 0.816 && overRiver < 0.836, 'overpair KK on Q72 river vs tier-3 range is exact at 500 iters too (exact 82.6%), got ' + overRiver.toFixed(3));
})();

// ---------- SPR + commitment (coach) ----------
(function () {
  ok(EQ.spr(200, 100) === 2, 'spr = effStack/pot');
  ok(EQ.spr(200, 0) === 99, 'spr guards zero pot');
  ok(EQ.sprVerdict(2, 'toppair') === 'decide', 'top pair does NOT commit at SPR 2 (v1.8.136: commit means SPR ~1)');
  ok(EQ.sprVerdict(12, 'toppair') === 'pot-control', 'top pair pot-controls deep');
  ok(EQ.sprVerdict(2, 'overpair') === 'decide', 'overpair does NOT commit at SPR 2 (v1.8.136)');
  ok(EQ.sprVerdict(10, 'overpair') === 'pot-control', 'overpair cautious deep');
  ok(EQ.sprVerdict(1, 'nut') === 'commit', 'nuts commit shallow');
  ok(EQ.sprVerdict(5, 'nut') === 'decide', 'nuts do NOT commit at SPR 5 (v1.8.136: old <=8 line was the screenshot bug)');
  ok(EQ.sprVerdict(2.63, 'overpair') === 'decide', 'screenshot SPR 2.63 is not committed (v1.8.136)');
  ok(EQ.sprVerdict(0.8, 'overpair') === 'commit', 'overpair commits at SPR 0.8');
  ok(EQ.sprVerdict(0.9, 'overpair', { multiway: true }) === 'decide', 'multiway tightens the commit line below 0.9');
  ok(EQ.sprVerdict(0.7, 'overpair', { multiway: true }) === 'commit', 'multiway commits at SPR 0.7');
  ok(EQ.sprVerdict(1.4, 'nut', { streetsLeft: 0 }) === 'commit', 'river commits a touch deeper (no streets left)');
  ok(EQ.sprVerdict(10, 'draw') === 'implied', 'draws want implied odds deep');
  ok(EQ.sprVerdict(2, 'draw-strong') === 'implied', 'monster draw does NOT commit at SPR 2, wants implied odds (v1.8.136)');
  ok(EQ.sprVerdict(0.8, 'draw-strong') === 'commit', 'monster draw commits at SPR 0.8');
  ok(EQ.sprVerdict(4, 'secondpair') === 'pot-control', 'second pair never commits deep');

  // Implied odds: credit only deep + drawing/speculative.
  ok(Math.abs(EQ.impliedCredit({ draw: true, effStackBB: 50, villainStubborn: 0.8, inPosition: true }) - 0.10) < 1e-9,
    'deep + IP draw credit is 10 points (v1.8.396: the stubborn bonus is removed — forward sims measure Station/Donald earning 4.4/1.0 points against the old 14 granted, Alice 12.7, LAG 8.0, Rock 4.8; stubbornness does not predict payoff)');
  ok(EQ.impliedCredit({ draw: true, effStackBB: 50, villainStubborn: 0.95, inPosition: true }) ===
     EQ.impliedCredit({ draw: true, effStackBB: 50, villainStubborn: 0.2, inPosition: true }),
    'implied credit no longer depends on villain stubbornness (v1.8.396)');
  ok(EQ.impliedCredit({ draw: true, effStackBB: 8, villainStubborn: 0.9, inPosition: true }) === 0,
    'no implied credit short-stacked');
  ok(EQ.impliedCredit({ draw: false, smallPair: false, effStackBB: 50, villainStubborn: 0.9 }) === 0,
    'no credit without a draw or pair');
  ok(EQ.impliedCredit({ draw: true, effStackBB: 50, villainStubborn: 0.8, inPosition: true }) <= 0.15,
    'implied credit capped at 0.15');

  // Reverse implied odds: debit for non-nut draws vs tight/multiway.
  ok(EQ.rioPenalty({ nutDraw: true, villainTight: 0.9, multiway: true }) === 0,
    'nut draws take no RIO penalty');
  ok(EQ.rioPenalty({ nutDraw: false, villainTight: 0.9, multiway: false }) >= 0.06,
    'non-nut draw vs tight range penalized');
  ok(EQ.rioPenalty({ nutDraw: false, villainTight: 0.9, multiway: true }) <= 0.10,
    'RIO penalty capped at 0.10');
  ok(EQ.rioPenalty({ nutDraw: false, villainTight: 0.2, multiway: false }) === 0,
    'no RIO penalty vs loose heads-up');
  ok(EQ.rioPenalty({ nutDraw: false, villainTight: 0.9, multiway: false, nonNutDraw: true }) >= 0.10,
    'non-nut draw vs tight takes an extra RIO penalty (v1.8.141)');
  ok(EQ.rioPenalty({ nutDraw: false, villainTight: 0.9, multiway: true, nonNutDraw: true }) <= 0.14,
    'extended RIO penalty capped at 0.14 (v1.8.141)');
  ok(EQ.rioPenalty({ nutDraw: true, villainTight: 0.9, multiway: false, vulnerableMade: true }) >= 0.09,
    'vulnerable made hand on a paired board vs tight takes a RIO penalty (v1.8.141)');
  ok(EQ.rioPenalty({ nutDraw: true, villainTight: 0.2, multiway: false, vulnerableMade: true }) === 0,
    'no vulnerable-made RIO penalty vs loose (v1.8.141)');
  ok(typeof EQ.blockerCredit === 'function', 'blockerCredit helper exists (v1.8.147)');
  if (typeof EQ.blockerCredit === 'function') {
    var AH = [{ r: 14, s: 2 }, { r: 13, s: 0 }];
    var KH = [{ r: 13, s: 2 }, { r: 12, s: 0 }];
    var flushBoard = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }, { r: 5, s: 3 }];
    var rainbow = [{ r: 12, s: 2 }, { r: 7, s: 1 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
    ok(EQ.blockerCredit(AH, flushBoard) >= 0.04,
      'ace of the flush suit on a 3-flush board earns blocker credit (v1.8.147)');
    ok(EQ.blockerCredit(KH, flushBoard) === 0,
      'king of the flush suit is not the nut blocker (v1.8.147)');
    ok(EQ.blockerCredit(AH, rainbow) === 0,
      'no blocker credit without a flush board (v1.8.147)');
    var heroFlush = [{ r: 14, s: 2 }, { r: 13, s: 2 }];
    var fourFlush = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 2 }, { r: 5, s: 3 }];
    ok(EQ.blockerCredit(heroFlush, fourFlush) === 0,
      'no blocker credit when hero already has the flush (v1.8.147)');
  }
  ok(typeof EQ.estimateEquityVsRanges === 'function', 'multi-opponent sim helper exists (v1.8.148)');
  if (typeof EQ.estimateEquityVsRanges === 'function') {
    var pf = [{ r: 2, s: 2 }, { r: 13, s: 2 }];
    var fb = [{ r: 12, s: 2 }, { r: 7, s: 2 }, { r: 2, s: 0 }, { r: 5, s: 3 }];
    var huEq = EQ.estimateEquityVsRangePostflop(pf, fb, 3, 2000);
    var singleEq = EQ.estimateEquityVsRanges(pf, fb, [3], 2000);
    var multiEq = EQ.estimateEquityVsRanges(pf, fb, [3, 0, 0], 2000);
    ok(Math.abs(singleEq - huEq) <= 0.08,
      'single-opponent multi sim matches the heads-up sim (v1.8.148)');
    ok(multiEq <= huEq + 0.08 && multiEq >= 0.20,
      'multi-opponent equity sits below heads-up but far above the power rule (v1.8.148)');
  }
})();

// ---------- engine: 300-hand soak test ----------
function randomPolicy(table, idx) {
  var legal = table.legalActions(idx);
  var r = Math.random();
  if (legal.toCall > 0) {
    if (r < 0.35) return { a: 'fold' };
    if (r < 0.8 || !legal.canRaise) return { a: 'call' };
    var to = Math.min(legal.minRaiseTo, legal.maxRaiseTo);
    return { a: 'raise', amount: to };
  }
  if (legal.canRaise && r >= 0.85) {
    return { a: 'raise', amount: Math.min(legal.minRaiseTo, legal.maxRaiseTo) };
  }
  if (r < 0.7 || !legal.canBet) return { a: 'check' };
  return { a: 'bet', amount: Math.min(legal.minBetTo, legal.maxRaiseTo) };
}

function heroPolicy(table, idx) {
  var p = table.players[idx];
  var legal = table.legalActions(idx);
  if (table.street === 'preflop') {
    var tier = EQ.holeTier(p.hole);
    if (legal.toCall === 0) {
      if (tier <= 3 && legal.canRaise) return { a: 'raise', amount: Math.min(Math.round(table.bb * 2.5), legal.maxRaiseTo) };
      return { a: 'check' };
    }
    if (tier <= 2 && legal.canRaise && Math.random() < 0.5)
      return { a: 'raise', amount: Math.min(legal.minRaiseTo, legal.maxRaiseTo) };
    if (tier <= 4 && legal.callAmount <= p.stack * 0.12) return { a: 'call' };
    if (tier <= 3) return { a: 'call' };
    return { a: 'fold' };
  }
  var liveOpp = table.livePlayers().length - 1;
  var eq = EQ.estimateEquity(p.hole, table.community, liveOpp, 80);
  var pot = table.potTotal();
  if (legal.toCall === 0) {
    if (eq > 0.62 && legal.canBet) return { a: 'bet', amount: Math.max(legal.minBetTo, Math.min(Math.round(pot * 0.6), legal.maxRaiseTo)) };
    return { a: 'check' };
  }
  var need = legal.callAmount / (pot + legal.callAmount);
  if (eq > need) {
    if (eq > 0.75 && legal.canRaise && Math.random() < 0.4)
      return { a: 'raise', amount: Math.min(legal.minRaiseTo, legal.maxRaiseTo) };
    return { a: 'call' };
  }
  return { a: 'fold' };
}

(function () {
  var N = 6, START = 10000;
  var table = new EN.PokerTable({
    players: Array.from({ length: N }, function (_, i) {
      return { name: i === 0 ? 'Hero' : 'Bot' + i, isHero: i === 0 };
    }),
    sb: 50, bb: 100, startingStack: START
  });
  var totalChips = N * START;
  var showdowns = 0, foldWins = 0;
  // CI runs 100 hands (fast); full 300 via SOAK_HANDS=300 for deep checks.
  var soakHands = parseInt(process.env.SOAK_HANDS || '100', 10) || 100;
  for (var h = 0; h < soakHands; h++) {
    if (table.activeCount() < 2) {
      // rebuy everyone for soak purposes
      table.players.forEach(function (p) { p.stack = START; p.sittingOut = false; });
    }
    var okStart = table.startHand();
    if (!okStart) break;
    var guard = 0;
    while (!table.handOver && guard++ < 500) {
      var i = table.acting;
      var mv = table.players[i].isHero ? heroPolicy(table, i) : randomPolicy(table, i);
      table.act(i, mv.a, mv.amount);
    }
    ok(table.handOver, 'hand ' + h + ' finished');
    ok(guard < 500, 'hand ' + h + ' no infinite loop');
    // chip conservation
    var chips = table.players.reduce(function (s, p) { return s + p.stack; }, 0) + table.pot +
      table.players.reduce(function (s, p) { return s + p.bet; }, 0);
    ok(chips === totalChips, 'hand ' + h + ' chip conservation (' + chips + ' vs ' + totalChips + ')');
    var lastEvts = table.eventQueue;
    var end = lastEvts[lastEvts.length - 1];
    if (end.t === 'handEnd') {
      if (end.winners.length === 1 && end.winners[0].byFold) foldWins++;
      else showdowns++;
    }
    table.eventQueue = [];
  }
  console.log('soak: ' + soakHands + ' hands, showdowns=' + showdowns + ', foldWins=' + foldWins);
  ok(showdowns + foldWins === soakHands, 'every hand ended in a showdown or a fold win');
  ok(showdowns > 20, 'enough showdowns happened (' + showdowns + ')');
  // Fold-win occurrence is pinned by a deterministic test below (the count above
  // is inherently random, so it is not thresholded).
})();

// ---------- deterministic side pots (no randomness: rigged cards, direct _showdown) ----------
(function () {
  function mkTable() {
    return new EN.PokerTable({
      players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
      sb: 5, bb: 10, startingStack: 1000
    });
  }
  // _buildPots: A all-in 100, B all-in 300, C bets 600.
  var t = mkTable();
  t.players[0].totalBet = 100; t.players[1].totalBet = 300; t.players[2].totalBet = 600;
  var pots = t._buildPots();
  ok(pots.length === 3, 'three pots built');
  ok(pots[0].amount === 300 && pots[1].amount === 400 && pots[2].amount === 300,
    'pot amounts 300/400/300, got ' + pots.map(function (p) { return p.amount; }).join('/'));
  ok(pots[0].eligible.join() === '0,1,2' && pots[1].eligible.join() === '1,2' && pots[2].eligible.join() === '2',
    'pot eligibility main=[A,B,C] side1=[B,C] side2=[C]');

  // _showdown: A(AA) all-in 100, B(KK) all-in 300, C(QQ) bets 600, board bricks.
  var t2 = mkTable();
  t2.handNo = 1; t2.handOver = false; t2.button = 2;
  t2.community = hand('2d 3d 4d 5d 9c');
  t2.players[0].hole = hand('As Ah'); t2.players[0].totalBet = 100; t2.players[0].stack = 0;
  t2.players[1].hole = hand('Ks Kh'); t2.players[1].totalBet = 300; t2.players[1].stack = 0;
  t2.players[2].hole = hand('Qs Qh'); t2.players[2].totalBet = 600; t2.players[2].stack = 400;
  t2._showdown();
  ok(t2.handOver, 'showdown ends the hand');
  ok(t2.players[0].stack === 300, 'A wins main pot 300, got ' + t2.players[0].stack);
  ok(t2.players[1].stack === 400, 'B wins side pot 400, got ' + t2.players[1].stack);
  ok(t2.players[2].stack === 700, 'C gets uncalled 300 back, got ' + t2.players[2].stack);
  var tot = t2.players[0].stack + t2.players[1].stack + t2.players[2].stack;
  ok(tot === 1400, 'side-pot chip conservation, got ' + tot);
  var endEvts = t2.eventQueue.filter(function (e) { return e.t === 'handEnd'; });
  ok(endEvts.length === 1 && endEvts[0].winners.length === 3, 'handEnd reports all 3 pots');
  ok(endEvts[0].winners[2].uncalled === true, 'third pot flagged uncalled');

  // Odd chip: royal on board => A & B tie; C's folded dead money makes the main pot odd.
  var t3 = mkTable();
  t3.handNo = 1; t3.handOver = false; t3.button = 2;
  t3.community = hand('Ad Kd Qd Jd Td'); // board plays for everyone
  t3.players[0].hole = hand('As Ah'); t3.players[0].totalBet = 100; t3.players[0].stack = 0;
  t3.players[1].hole = hand('Ks Kh'); t3.players[1].totalBet = 100; t3.players[1].stack = 0;
  t3.players[2].hole = hand('2c 3c'); t3.players[2].totalBet = 1; t3.players[2].stack = 900;
  t3.players[2].folded = true;
  t3._showdown();
  // Level-1 pot = 3 (A,B eligible, tie) -> 1 each + 1 odd chip; level-100 pot = 198 -> 99 each.
  // Winners ordered from left of button(2): A first, so A gets the odd chip.
  var w0 = t3.eventQueue.filter(function (e) { return e.t === 'handEnd'; })[0].winners[0];
  ok(w0.winners.join() === '0,1', 'tied winners ordered from left of button');
  ok(t3.players[0].stack === 101, 'A gets the odd chip (2+99), got ' + t3.players[0].stack);
  ok(t3.players[1].stack === 100, 'B gets 100 (1+99), got ' + t3.players[1].stack);
  // Win by fold (deterministic): everyone folds to A's flop bet.
  var t4 = new EN.PokerTable({
    players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
    sb: 5, bb: 10, startingStack: 1000, button: 2 // rotates to 0: B=SB, C=BB, A first
  });
  t4.startHand();
  t4.act(0, 'call');    // A calls 10
  t4.act(1, 'call');    // B calls 5 more
  t4.act(2, 'check');   // C checks option
  // Flop: action starts left of the button (B first).
  t4.act(1, 'check');   // B checks
  t4.act(2, 'check');   // C checks
  t4.act(0, 'bet', 20); // A bets the flop
  t4.act(1, 'fold');
  t4.act(2, 'fold');    // -> win by fold
  ok(t4.handOver, 'fold win ends the hand');
  ok(t4.players[0].stack === 1020, 'A takes the 50 pot (970+50), got ' + t4.players[0].stack);
  var fe = t4.eventQueue.filter(function (e) { return e.t === 'handEnd'; })[0];
  ok(fe.winners.length === 1 && fe.winners[0].byFold === true && fe.winners[0].idx === 0,
    'handEnd flags a lone by-fold winner');
})();

// ---------- engine: uncalled overbet is a take-back, not a second win (v1.8.210) ----------
// Hero QQ bets 600, short villain AA is all-in for 100 and wins the only contested
// pot (main, 200); hero's 500 overbet comes back uncalled. The engine must report
// exactly one contested winner plus one uncalled entry, stacks 900/200.
(function () {
  var t = new EN.PokerTable({
    players: [{ name: 'Hero', isHero: true }, { name: 'Alice' }],
    sb: 5, bb: 10, startingStack: 1000
  });
  t.handNo = 1; t.handOver = false; t.button = 1; t.pot = 0;
  t.community = hand('2d 7c 9h Jd Ks');
  t.players[0].hole = hand('Qs Qh'); t.players[0].totalBet = 600; t.players[0].bet = 600; t.players[0].stack = 400;
  t.players[1].hole = hand('As Ah'); t.players[1].totalBet = 100; t.players[1].bet = 100; t.players[1].stack = 0;
  t._showdown();
  ok(t.handOver, 'uncalled-overbet showdown ends the hand');
  ok(t.players[0].stack === 900, 'hero gets 500 uncalled back (400+500), got ' + t.players[0].stack);
  ok(t.players[1].stack === 200, 'villain wins main pot 200, got ' + t.players[1].stack);
  var end = t.eventQueue.filter(function (e) { return e.t === 'handEnd'; })[0];
  ok(end && end.winners.length === 2, 'handEnd reports 2 entries (1 contested + 1 uncalled)');
  ok(end.winners[0].uncalled === false && end.winners[0].winners.join() === '1' &&
     end.winners[0].amount === 200 && end.winners[0].hand === 'Pair of Aces',
    'only contested winner is the villain, main pot 200');
  ok(end.winners[1].uncalled === true && end.winners[1].winners.join() === '0' &&
     end.winners[1].amount === 500, 'hero overbet reported as a 500 uncalled take-back');
  ok(end.pot === 700, 'handEnd pot is the whole 700, got ' + end.pot);
})();

// ---------- engine: broke players are not live (showdown-crash regression) ----------
// Cash games leave busted bots seated with 0 chips (not sittingOut). They hold no
// cards and must not keep a hand alive: previously the engine ran such hands to a
// showdown with no eligible winner and crashed in _showdown (reduce of empty array).
(function () {
  function mkTable() {
    var t = new EN.PokerTable({
      players: [{ name: 'Hero' }, { name: 'Z1' }, { name: 'Shorty' }, { name: 'Z2' }],
      sb: 50, bb: 100, startingStack: 10000 // default button=3 -> rotates to Hero(0)
    });
    t.players[1].stack = 0; // busted earlier, still seated (cash game)
    t.players[3].stack = 0;
    t.players[2].stack = 17; // short stack
    return t;
  }
  // Heads-up by funding: Hero=SB(50), Shorty=BB(17 all-in). Hero folds.
  var t = mkTable();
  ok(t.startHand(), 'hand starts with broke players seated');
  ok(t.players[1].hole.length === 0 && t.players[3].hole.length === 0, 'broke players are not dealt cards');
  ok(t.livePlayers().length === 2, 'only funded players count as live');
  ok(t.acting === 0, 'hero (SB) acts first');
  var threw = false;
  try { t.act(0, 'fold'); } catch { threw = true; }
  ok(!threw, 'fold into a short-stack blind does not throw');
  ok(t.handOver, 'hand ends by fold instead of running a zombie showdown');
  ok(t.players[2].stack === 67, 'shorty wins the 67 pot by fold, got ' + t.players[2].stack);
  var chips = t.players.reduce(function (s, p) { return s + p.stack; }, 0);
  ok(chips === 10017, 'chip conservation after zombie fold-win, got ' + chips);

  // Same setup, hero calls -> clean all-in showdown, no crash, sane pots.
  var t2 = mkTable();
  t2.startHand();
  t2.players[0].hole = hand('As Ah');
  t2.players[2].hole = hand('7s 2d');
  t2.deck = hand('4c 3s 9h 5d 2c'); // board runs out 2c 5d 9h | 3s | 4c
  threw = false;
  try { t2.act(0, 'call'); } catch { threw = true; }
  var guard = 0;
  try { while (!t2.handOver && guard++ < 50) { t2.act(t2.acting, 'check'); } }
  catch { threw = true; }
  ok(!threw && t2.handOver, 'all-in showdown with broke players seated does not throw');
  ok(t2.players[0].stack === 10017, 'hero (AA) wins the 117 pot, got ' + t2.players[0].stack);
  var chips2 = t2.players.reduce(function (s, p) { return s + p.stack; }, 0);
  ok(chips2 === 10017, 'chip conservation after zombie showdown, got ' + chips2);
})();

// ---------- engine: degenerate showdown level refunds instead of crashing ----------
// _showdown is also invoked directly (tests, future callers): a pot level no live
// player is eligible for must refund contributors, never throw.
(function () {
  var t = new EN.PokerTable({ players: [{ name: 'A' }, { name: 'B' }], sb: 5, bb: 10, startingStack: 1000 });
  t.handNo = 1; t.handOver = false; t.button = 0;
  t.community = hand('2d 3d 4d 5d 9c');
  t.players[0].hole = hand('As Ah'); t.players[0].totalBet = 50; t.players[0].stack = 950; t.players[0].folded = true;
  t.players[1].hole = hand('Ks Kh'); t.players[1].totalBet = 17; t.players[1].stack = 983;
  var threw = false;
  try { t._showdown(); } catch { threw = true; }
  ok(!threw, 'degenerate showdown does not throw');
  ok(t.handOver, 'hand still ends after degenerate showdown');
  // Level 17: B alone eligible -> 34 uncalled. Level 50: nobody eligible -> A's 33 refunded.
  ok(t.players[0].stack === 983, 'folder refunded 33, got ' + t.players[0].stack);
  ok(t.players[1].stack === 1017, 'live player gets 34 uncalled, got ' + t.players[1].stack);
  var tot = t.players[0].stack + t.players[1].stack;
  ok(tot === 2000, 'chip conservation on refund, got ' + tot);
  var end = t.eventQueue.filter(function (e) { return e.t === 'handEnd'; })[0];
  ok(end && end.winners[1].refunded === true && end.winners[1].uncalled === true &&
     end.winners[1].winners.join() === '0' && end.winners[1].amount === 33 &&
     end.winners[1].potIndex === 1,
    'refund recorded on handEnd as a per-player take-back from pot 1');
})();

// ---------- deterministic full hand through act() (rigged deck) ----------
(function () {
  var t = new EN.PokerTable({
    players: [{ name: 'Hero', isHero: true }, { name: 'Villain' }],
    sb: 5, bb: 10, startingStack: 1000, button: 1 // rotates to 0: Hero = SB, acts first
  });
  t.players[0].stack = 100; // short stack
  ok(t.startHand(), 'heads-up hand starts');
  t.players[0].hole = hand('As Ah');
  t.players[1].hole = hand('7s 2d');
  // deck.pop() order: flop1, flop2, flop3, turn, river.
  t.deck = hand('4c 3s 9h 5d 2c'); // board runs out 2c 5d 9h | 3s | 4c
  var guard = 0;
  while (!t.handOver && guard++ < 50) {
    var i = t.acting, legal = t.legalActions(i);
    if (i === 0) t.act(i, 'raise', 100); // Hero shoves
    else if (legal.toCall > 0) t.act(i, 'call');
    else t.act(i, 'check');
  }
  ok(t.handOver, 'rigged hand finished');
  ok(t.players[0].stack === 200, 'Hero doubles to 200, got ' + t.players[0].stack);
  ok(t.players[1].stack === 900, 'Villain left with 900, got ' + t.players[1].stack);
  var end = t.eventQueue.filter(function (e) { return e.t === 'handEnd'; })[0];
  ok(end.winners.length === 1 && end.winners[0].winners.join() === '0', 'Hero wins the only pot');
})();

// ---------- equity vs a shoving range ----------
(function () {
  var t2o = hand('7s 2d'), aa = hand('As Ah');
  var rTight = EQ.estimateEquityVsRange(t2o, 2, 1500);
  var rRandom = EQ.estimateEquity(t2o, [], 1, 1500);
  ok(rTight >= 0 && rTight <= 1, 'range equity in [0,1], got ' + rTight.toFixed(3));
  ok(rTight < rRandom - 0.05,
    '72o does far worse vs a premium-only range than vs random (' +
    rTight.toFixed(3) + ' vs ' + rRandom.toFixed(3) + ')');
  var rAA = EQ.estimateEquityVsRange(aa, 3, 800);
  ok(rAA > 0.6 && rAA < 0.95, 'AA vs tier-3 shoving range sane, got ' + rAA.toFixed(3));
  // Tier 6 ("any two") must approximate equity vs random hands.
  var rAnyTwo = EQ.estimateEquityVsRange(aa, 6, 800);
  var rRandAA = EQ.estimateEquity(aa, [], 1, 800);
  ok(Math.abs(rAnyTwo - rRandAA) < 0.07,
    'tier-6 range ~= random (' + rAnyTwo.toFixed(3) + ' vs ' + rRandAA.toFixed(3) + ')');
})();

// ---------- postflop equity vs a tier-capped range (v1.8.99) ----------
// Kevin disputed the coach's vs-random win-% in the J4-vs-Amogh spot: top
// pair vs random hands looks great, but a tight player's bombing range is
// mostly better pairs. The coach now simulates vs the actual range.
(function () {
  var j4 = hand('Jd 4c'), board = hand('Js 7c 2d');
  // 5000 sims: at 500 the tier2/tier3 ordering was Monte Carlo noise
  // (SE ~0.022 vs a ~0.04 true gap — coin-flip flakiness, caught 2026-10-13).
  var vsRandom = EQ.estimateEquity(j4, board, 1, 5000);
  var vsTier2 = EQ.estimateEquityVsRangePostflop(j4, board, 2, 5000);
  var vsTier3 = EQ.estimateEquityVsRangePostflop(j4, board, 3, 5000);
  ok(vsTier2 >= 0 && vsTier2 <= 1, 'postflop range equity in [0,1], got ' + vsTier2.toFixed(3));
  ok(vsTier2 < vsRandom - 0.15,
    'J4o top pair far worse vs a premium range than vs random (' +
    vsTier2.toFixed(3) + ' vs ' + vsRandom.toFixed(3) + ')');
  ok(vsTier3 > vsTier2 && vsTier3 < vsRandom,
    'wider range tier falls between tight range and random (' +
    vsTier2.toFixed(3) + ' < ' + vsTier3.toFixed(3) + ' < ' + vsRandom.toFixed(3) + ')');
  // Tier 6 on a real board must approximate equity vs random hands.
  var aa = hand('As Ah'), b2 = hand('Ks Qd 2c');
  var r6 = EQ.estimateEquityVsRangePostflop(aa, b2, 6, 2000);
  var rR = EQ.estimateEquity(aa, b2, 1, 2000);
  ok(Math.abs(r6 - rR) < 0.08,
    'postflop tier-6 range ~= random (' + r6.toFixed(3) + ' vs ' + rR.toFixed(3) + ')');
  // Known cards are never dealt to the villain or the board.
  var trips = hand('Ah Ad'), bd = hand('As Ks Qd');
  var e = EQ.estimateEquityVsRangePostflop(trips, bd, 2, 500);
  ok(e > 0.83, 'trip aces vs tier-2 range on A-high board still huge, got ' + e.toFixed(3));
})();

// ---------- push/fold verdicts are consistent with the displayed range equity ----------
(function () {
  function mkScn(holeStr, shover, heroBB, shoverBB) {
    return {
      heroHole: hand(holeStr), stackBB: heroBB || 10, pos: 'BTN', nPlayers: 3,
      opponents: [{}, {}], facingShove: true,
      shover: { name: shover.name, emoji: '🤖', stackBB: shoverBB || 12, pushTier: shover.pushTier },
      potBB: 1.5
    };
  }
  var rock = { name: 'The Rock', pushTier: 3 };
  var maniac = { name: 'The Maniac', pushTier: 6 };

  var r1 = PF.evaluatePushFold(mkScn('As Ah', rock), 'call');
  ok(r1.rangeEquity > r1.need + 0.15, 'AA crushes a rock shoving range');
  ok(r1.correct === true && r1.right === true, 'calling AA vs a rock shove is correct');

  var r2 = PF.evaluatePushFold(mkScn('7s 2d', rock), 'fold');
  ok(r2.rangeEquity < r2.need - 0.1, '72o crushed by a rock shoving range');
  ok(r2.correct === false && r2.right === true, 'folding 72o vs a rock shove is correct');

  // The old bug: folding 94o was marked "correct" while the displayed equity
  // beat the required equity. Now the verdict follows the RANGE equity shown.
  var r3 = PF.evaluatePushFold(mkScn('9s 4d', maniac, 10, 20), 'call');
  ok(r3.explain.indexOf('shoving range') !== -1, 'feedback explains the range-based equity');
  ok(r3.right === (r3.rangeEquity > r3.need + 0.02),
    'verdict agrees with displayed range equity vs required equity');

  // Deep-shover price (v1.8.224): the prize caps at the matched call — a
  // 30bb shove against a 10bb hero is a 21.5bb prize, not 41.5bb.
  var r5 = PF.evaluatePushFold(mkScn('As Ks', rock, 10, 30), 'call');
  ok(Math.abs(r5.need - 10 / 21.5) < 0.005, '10bb vs 30bb shove needs 46.5%, got ' + (r5.need * 100).toFixed(1) + '%');
  ok(r5.explain.indexOf('win 22bb') !== -1, 'explain quotes the matched prize (22bb)');
  // Tier-6 shoving range (Maniac) labels its share instead of '?'.
  ok(r3.explain.indexOf('top 65%') !== -1, 'maniac shove labels the top 65%');

  // Chart branch still works for first-in spots.
  var scn2 = { heroHole: hand('As Ah'), stackBB: 10, pos: 'BTN', nPlayers: 3, opponents: [{}, {}], facingShove: false, potBB: 1.5 };
  var r4 = PF.evaluatePushFold(scn2, 'shove');
  ok(r4.right === true, 'shoving AA first-in is correct');

  // Tier label must not misdescribe the hand (v1.8.296): Q6s is tier 5 but
  // is not a broadway hand, so the feedback must not call it one.
  var scn3 = { heroHole: hand('Qs 6s'), stackBB: 10, pos: 'BTN', nPlayers: 3, opponents: [{}, {}], facingShove: false, potBB: 1.5 };
  var r6 = PF.evaluatePushFold(scn3, 'fold');
  ok(r6.tier === 5, 'Q6s is tier 5, got ' + r6.tier);
  ok(r6.explain.indexOf('Your Q6s is in the Marginal tier (tier 5)') !== -1,
    'first-in feedback names the tier without a descriptor: ' + r6.explain);
  ok(r6.explain.indexOf('weak broadways') === -1, 'first-in feedback never calls Q6s a broadway hand');
  var r7 = PF.evaluatePushFold(mkScn('Qs 6s', rock), 'fold');
  ok(r7.explain.indexOf('Your Q6s (Marginal)') !== -1,
    'facing-shove feedback names the tier without a descriptor: ' + r7.explain);
  ok(r7.explain.indexOf('weak broadways') === -1, 'facing-shove feedback never calls Q6s a broadway hand');
})();

// ---------- push/fold: no duplicate opponents in generated scenarios ----------
(function () {
  // Regression: scenarios once showed the same bot twice (swimkev x2).
  var seenDup = false, poolRespected = true;
  for (var i = 0; i < 60; i++) {
    var scn = PF.newPushFoldScenario();
    var ids = scn.opponents.map(function (o) { return o.id; });
    if (new Set(ids).size !== ids.length) seenDup = true;
  }
  ok(!seenDup, '60 scenarios, no duplicate opponent in any');
  // Caller-supplied pool (roster selection) is honored when big enough.
  var pool = [
    { id: 'a', name: 'A', emoji: '🙂', pushTier: 3 },
    { id: 'b', name: 'B', emoji: '🚀', pushTier: 3 },
    { id: 'c', name: 'C', emoji: '🐢', pushTier: 3 }
  ];
  for (var j = 0; j < 30; j++) {
    var s2 = PF.newPushFoldScenario(pool);
    s2.opponents.forEach(function (o) {
      if (pool.map(function (p) { return p.id; }).indexOf(o.id) === -1) poolRespected = false;
    });
    var ids2 = s2.opponents.map(function (o) { return o.id; });
    if (new Set(ids2).size !== ids2.length) seenDup = true;
  }
  ok(poolRespected, 'scenario opponents come from the roster pool');
  ok(!seenDup, 'no duplicates with a custom pool either');
})();

// ---------- bots always produce legal moves (all archetypes, many tables) ----------
(function () {
  var tried = 0, illegal = 0;
  BOTS.ARCHETYPES.forEach(function (A) {
    for (var k = 0; k < 30; k++) {
      var n = 2 + Math.floor(Math.random() * 4);
      var t = new EN.PokerTable({
        players: Array.from({ length: n }, function (_, i) { return { name: 'P' + i, archetype: A }; }),
        sb: 5, bb: 10, startingStack: 1000
      });
      t.startHand();
      var guard = 0;
      while (!t.handOver && guard++ < 25) {
        var i = t.acting, legal = t.legalActions(i);
        var mv = BOTS.botDecide(t, t.players[i]);
        if (!mv) break;
        var valid;
        if (mv.a === 'fold') valid = true;
        else if (mv.a === 'check') valid = legal.canCheck;
        else if (mv.a === 'call') valid = legal.toCall > 0;
        else if (mv.a === 'bet' || mv.a === 'raise') {
          var lo = legal.canRaise ? legal.minRaiseTo : legal.minBetTo;
          valid = (legal.canRaise || legal.canBet) && mv.amount >= lo && mv.amount <= legal.maxRaiseTo;
        } else valid = false;
        if (!valid) { illegal++; console.log('ILLEGAL: ' + A.id + ' -> ' + mv.a + ' ' + mv.amount); }
        try { t.act(i, mv.a, mv.amount); tried++; }
        catch (e) { illegal++; console.log('THROW: ' + A.id + ' ' + mv.a + ' ' + e.message); break; }
      }
    }
  });
  console.log('bot validity: ' + tried + ' bot decisions, ' + illegal + ' illegal');
  ok(illegal === 0, 'no illegal bot moves across all archetypes');
  ok(tried > 500, 'enough bot decisions sampled (' + tried + ')');
})();

// ---------- new archetypes: Rohan / Amogh / Nathan behavior ----------
(function () {
  function mkTable(id, n) {
    var A = BOTS.getArchetype(id);
    var t = new EN.PokerTable({
      players: Array.from({ length: n || 6 }, function (_, i) { return { name: 'P' + i, archetype: A }; }),
      sb: 5, bb: 10, startingStack: 1000
    });
    t.startHand();
    return t;
  }

  // (a) Rohan never takes an aggressive action on any street.
  // v1.8.112: measured Rohan's true aggression at ~3.9% (271/6975 over 400
  // hands), so a 5% threshold on ~718 decisions flaked ~7% of runs (CI hit it
  // 2026-10-21: 45/718 = 6.3%). Per the v1.8.100 Monte Carlo rule the
  // threshold must sit several sigma above the true rate: 7% on ~1080
  // decisions keeps the flake probability negligible while still catching a
  // real regression (e.g. 15% aggression fails loudly).
  // v1.8.210: the v1.8.209 bot retune moved Rohan's true rate to ~6.8%
  // (sets now lead), so the 8% bar sat ~2 sigma above the mean and flaked
  // (81/1003 = 8.07% on a 2026-11-11 run). Re-measured: 10x60-hand runs
  // mean 6.76% sd 0.57%, 600-hand run 6.35% (621/9780). Bar moves to 10%
  // (mean + 5 sigma ~ 9.6%); 15% aggression still fails loudly.
  var rAggro = 0, rTried = 0;
  for (var k = 0; k < 60; k++) {
    var t = mkTable('rohan');
    var g = 0;
    while (!t.handOver && g++ < 40) {
      var i = t.acting, mv = BOTS.botDecide(t, t.players[i]);
      if (!mv) break;
      rTried++;
      if (mv.a === 'bet' || mv.a === 'raise') rAggro++;
      t.act(i, mv.a, mv.amount);
    }
  }
  ok(rTried > 200, 'rohan decisions sampled (' + rTried + ')');
  // v1.8.76: Rohan sometimes bluffs (15%) — allow rare aggressive actions
  ok(rAggro / rTried < 0.10, 'Rohan rarely bets or raises (' + rAggro + ' aggressive of ' + rTried + ')');

  // (b1) Amogh bombs tier-1 monsters (QQ+/AKs) preflop: shoves relentlessly
  // when facing a raise, and always raises (shove or big open) first-in.
  var shovesFirst = 0, spotsFirst = 0, raisesFirst = 0;
  for (var k2 = 0; k2 < 80; k2++) {
    var t2 = mkTable('amogh');
    var i2 = t2.acting;
    t2.players[i2].hole = hand('As Ah'); // rig the monster
    var legal2 = t2.legalActions(i2);
    if (t2.currentBet === t2.bb && legal2.canRaise) { // first-in spot
      var mv2 = BOTS.botDecide(t2, t2.players[i2]);
      spotsFirst++;
      if (mv2 && mv2.a === 'raise' && mv2.amount >= legal2.maxRaiseTo * 0.97) shovesFirst++;
      else if (mv2 && mv2.a === 'raise') raisesFirst++;
    }
  }
  ok(spotsFirst > 40, 'amogh monster spots sampled (' + spotsFirst + ')');
  ok(shovesFirst + raisesFirst === spotsFirst, 'Amogh always raises QQ+ first-in, never flats/folds');
  // Facing an open: shove rate should be relentless. Measured v1.8.293:
  // 54.3% over 600 spots (per-60 sigma ~6.4pts), so the old >0.40 bar sat
  // only ~2.2 sigma below the mean and flaked (24/60). 0.30 is ~3.8 sigma
  // below the mean and still fails decisively if the shove branch dies.
  var shovesVs = 0, spotsVs = 0;
  for (var k3 = 0; k3 < 60; k3++) {
    var t3 = new EN.PokerTable({
      players: [
        { name: 'You', isHero: true },
        { name: 'Amogh', archetype: BOTS.getArchetype('amogh') },
        { name: 'Z', archetype: BOTS.getArchetype('shark') }
      ], sb: 5, bb: 10, startingStack: 1000
    });
    t3.startHand();
    if (t3.acting !== 0 || t3.currentBet !== 10) { k3--; continue; }
    t3.act(0, 'raise', 30);
    if (t3.acting !== 1) { k3--; continue; }
    t3.players[1].hole = hand('As Ah');
    var legal3 = t3.legalActions(1);
    var mv3 = BOTS.botDecide(t3, t3.players[1]);
    spotsVs++;
    if (mv3 && mv3.a === 'raise' && mv3.amount >= legal3.maxRaiseTo * 0.97) shovesVs++;
  }
  ok(shovesVs / spotsVs > 0.30, 'Amogh shoves QQ+/AKs vs an open relentlessly (' + shovesVs + '/' + spotsVs + ')');

  // (b2) Amogh's postflop sizing: whenever he bets with no one to call, it's
  // an overbet (1.5x+ pot) or an all-in bomb. Tested directly against
  // amoghPostflop with stubbed table/legal — the function only reads
  // table.currentBet and the legal bounds, so no full table is needed.
  var over = 0, bets = 0, bombs = 0;
  for (var k4 = 0; k4 < 60; k4++) {
    var fakeLegal = { toCall: 0, canCheck: true, canBet: true, canRaise: false,
                      minBetTo: 10, maxRaiseTo: 990 };
    var Aam = BOTS.getArchetype('amogh');
    var mvb = BOTS.amoghPostflop({ currentBet: 0 }, {}, Aam, fakeLegal,
                                 0, 100, 0.65, 0.55, 'flop', 2);
    if (mvb && (mvb.a === 'bet' || mvb.a === 'raise')) {
      bets++;
      if (mvb.amount >= 140 || mvb.amount >= 990 * 0.97) over++;
    }
    var mvm = BOTS.amoghPostflop({ currentBet: 0 }, {}, Aam, fakeLegal,
                                 0, 100, 0.9, 0.9, 'turn', 2);
    if (mvm && mvm.amount >= 990 * 0.97) bombs++;
  }
  ok(bets > 2 && bets < 36, 'amogh checks pairs down postflop (v1.8.93: bets a minority, got ' + bets + ')');
  ok(over / bets > 0.9, 'Amogh overbets or bombs when he bets (' + over + '/' + bets + ')');
  ok(bombs > 8, 'Amogh bombs all-in with monsters (' + bombs + '/60)');

  // (c1) Nathan never bets/raises before the river.
  var nAggro = 0, nTried = 0;
  for (var k5 = 0; k5 < 40; k5++) {
    var t4 = mkTable('nathan');
    var g4 = 0;
    while (!t4.handOver && g4++ < 40) {
      if (t4.street === 'river') break; // the trap may spring on the river
      var i4 = t4.acting, mv4 = BOTS.botDecide(t4, t4.players[i4]);
      if (!mv4) break;
      nTried++;
      if (mv4.a === 'bet' || mv4.a === 'raise') nAggro++;
      t4.act(i4, mv4.a, mv4.amount);
    }
  }
  ok(nTried > 100, 'nathan pre-river decisions sampled (' + nTried + ')');
  ok(nAggro === 0, 'Nathan never bets/raises before the river (' + nAggro + ')');

  // (c2) Nathan springs the trap on the river with the nuts.
  var trapBets = 0, trapSpots = 0;
  for (var k6 = 0; k6 < 200; k6++) {
    var t5 = mkTable('nathan');
    var g5 = 0;
    while (!t5.handOver && g5++ < 40) {
      var i5 = t5.acting, p5 = t5.players[i5];
      if (t5.street === 'river') {
        var legal5 = t5.legalActions(i5);
        if (legal5.toCall === 0 && EQ.madeStrength(p5.hole, t5.community) > 0.78) {
          var mv5 = BOTS.botDecide(t5, p5);
          trapSpots++;
          if (mv5 && (mv5.a === 'bet' || mv5.a === 'raise')) trapBets++;
        }
      }
      var mv6 = BOTS.botDecide(t5, p5);
      if (!mv6) break;
      t5.act(i5, mv6.a, mv6.amount);
    }
  }
  ok(trapSpots > 10, 'nathan river-nut spots sampled (' + trapSpots + ')');
  ok(trapBets / trapSpots > 0.4, 'Nathan bets the river with the nuts (' + trapBets + '/' + trapSpots + ')');
})();

// ---------- stats: recordHand / derivedStats ----------
(function () {
  var s = ST.blankStats();
  ok(s.hands === 0 && (s.leaks || []).length === 0, 'blank stats shape');
  var ctx = {
    mode: 'cash', bb: 10, heroHole: hand('As Ah'), community: [], profitChips: 150,
    wonHand: true, vpip: true, pfr: true, postBet: 2, postCall: 1,
    opponents: [{ id: 'rock', name: 'The Rock', emoji: '🪨' }],
    heroStackBB: 115, potBB: 30, resultText: 'Pair of Aces'
  };
  // recordHand hits localStorage; stub it in Node.
  var mem = {};
  global.localStorage = {
    getItem: function (k) { return mem[k] || null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; }
  };
  ST.recordHand(ctx);
  var s2 = ST.loadStats();
  ok(s2.hands === 1 && s2.won === 1, 'hand recorded');
  ok(s2.perArchetype.rock && s2.perArchetype.rock.hands === 1, 'per-archetype record kept');
  ok(Math.abs(s2.profitBB - 15) < 1e-9, 'profit tracked in bb');
  var d = ST.derivedStats(s2);
  ok(d.bbPer100 === 1500, 'bb/100 math');
  ok(ST.blankStats().hands === 0, 'blankStats unaffected');
  delete global.localStorage;
})();

// ---------- stats: recordHand suit mapping (daily QA 2026-10-08) ----------
// Regression: the suit-letter string was ' sdhc' (hearts/diamonds transposed),
// so Stats → Recent hands showed every heart as a diamond and vice versa.
(function () {
  var mem = {};
  global.localStorage = {
    getItem: function (k) { return mem[k] || null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; }
  };
  function holeOf(str) {
    var ctx = {
      mode: 'cash', bb: 10, heroHole: hand(str), community: [], profitChips: 0,
      wonHand: false, vpip: false, pfr: false, postBet: 0, postCall: 0,
      opponents: [], heroStackBB: 100, potBB: 3, resultText: 'Lost'
    };
    ST.recordHand(ctx);
    return ST.loadStats().history[0].hole.join(' ');
  }
  ok(holeOf('Qs Qd') === 'Qs Qd', 'spades->s, diamonds->d (was Qs Qh)');
  ok(holeOf('Th 8h') === 'Th 8h', 'hearts->h (was 8d Td)');
  ok(holeOf('Ac Kc') === 'Ac Kc', 'clubs->c');
  ok(holeOf('2s 3h') === '2s 3h', 'mixed suits map correctly');
  delete global.localStorage;
})();

// ---------- stats: sessionProfitBB regression (header stat units bug) ----------
(function () {
  // Regression: the header once computed (heroChips - startBB) / bb, mixing
  // chips and big blinds — a 10-chip (1 bb) win displayed as +91 bb.
  ok(ST.sessionProfitBB(1010, 100, 10) === 1, '1 bb win reads +1 bb');
  ok(ST.sessionProfitBB(950, 100, 10) === -5, '5 bb loss reads -5 bb');
  ok(ST.sessionProfitBB(1000, 100, 10) === 0, 'breakeven reads 0');
  ok(ST.sessionProfitBB(3000, 100, 20) === 50, 'works at other blind levels');
})();

// ---------- replay.js: capture, storage, state machine ----------
(function () {
  // --- hand 1: preflop shove, hero doubles ---
  // Events are fed to the recorder in emission order, exactly like app.js does.
  var t1 = new EN.PokerTable({
    players: [{ name: 'Hero', isHero: true }, { name: 'Villain' }],
    sb: 5, bb: 10, startingStack: 1000, button: 1
  });
  t1.players[0].stack = 100;
  var ev1 = [];
  t1.onEvent = function (e) { ev1.push(e); };
  ok(t1.startHand(), 'replay hand 1 starts');
  t1.players[0].hole = hand('As Ah');
  t1.players[1].hole = hand('7s 2d');
  t1.deck = hand('4c 3s 9h 5d 2c');
  var s0 = t1.players[0].stack; // 95 after posting SB
  var rec1 = RP.startHandRecord(t1, ev1[0], 'cash');
  ok(rec1.players[0].stack === 100 && rec1.players[1].stack === 1000, 'starting stacks recorded pre-blind');
  ok(JSON.stringify(rec1.heroHole) === JSON.stringify(hand('As Ah')), 'hero hole cards captured');
  var g1 = 0;
  while (!t1.handOver && g1++ < 50) {
    var i1 = t1.acting, lg1 = t1.legalActions(i1);
    if (i1 === 0) t1.act(i1, 'raise', 100);
    else if (lg1.toCall > 0) t1.act(i1, 'call');
    else t1.act(i1, 'check');
  }
  ev1.forEach(function (e) {
    if (e.t === 'actionTaken') RP.recordHandAction(rec1, t1, e);
    else if (e.t === 'street') RP.recordHandStreet(rec1, t1, e);
    else if (e.t === 'handEnd') RP.finishHandRecord(rec1, t1, e, t1.players[0].stack - s0);
  });
  var acts1 = rec1.timeline.filter(function (f) { return f.t === 'action'; });
  // Villain is deep-stacked and hero is all-in: the engine deals flop/turn/
  // river with NO betting actions (v1.8.71 — real poker has no betting round
  // when only one player can act; the old check/check/check was the bug
  // Kevin hit: hero asked to act on the river vs an all-in player).
  ok(rec1.timeline.length === 8, 'timeline: blinds + raise + call + 3 streets + end, got ' + rec1.timeline.length);
  ok(acts1.map(function (a) { return a.action; }).join() === 'sb,bb,raise,call',
    'action sequence, got ' + acts1.map(function (a) { return a.action; }).join());
  ok(acts1.map(function (a) { return a.pot; }).join() === '5,15,110,200',
    'pot evolution, got ' + acts1.map(function (a) { return a.pot; }).join());
  ok(acts1.every(function (a) { return a.street === 'preflop'; }),
    'actions tagged with their street');
  var streets1 = ev1.filter(function (e) { return e.t === 'actionTaken'; }).map(function (e) { return e.street; });
  ok(streets1.join() === 'preflop,preflop',
    'engine actionTaken events carry street, got ' + streets1.join());
  var end1 = rec1.timeline[rec1.timeline.length - 1];
  ok(end1.t === 'end' && end1.winners[0].names.join() === 'You' && end1.pot === 200, 'end frame: hero wins 200');
  ok(rec1.heroNet === 105 && rec1.heroNetBB === 10.5, 'hero net +105 chips (+10.5 bb), got ' + rec1.heroNet);
  ok(rec1.result.indexOf('You win 200') === 0, 'result one-liner, got "' + rec1.result + '"');

  // state machine on the shove hand
  var st = RP.replayState(rec1, 0);
  ok(st.street === 'preflop' && st.community.length === 0 && st.actions.length === 0 && st.pot === 0 && !st.done,
    'frame 0: empty preflop');
  st = RP.replayState(rec1, 2);
  ok(st.actions.length === 2 && st.pot === 15, 'frame 2: blinds posted, pot 15');
  st = RP.replayState(rec1, 4);
  ok(st.actions.length === 4 && st.pot === 200 && !st.done, 'frame 4: all preflop actions, pot 200, not done');
  st = RP.replayState(rec1, 8);
  ok(st.done && st.winners && st.winners[0].names[0] === 'You', 'final frame: done with winners');
  st = RP.replayState(rec1, 7);
  ok(!st.done && st.winners === null, 'stepping back clears winners');
  ok(RP.replayState(rec1, 999).idx === 8 && RP.replayState(rec1, -3).idx === 0, 'frame index clamped');
  ok(RP.frameIndexForStreet(rec1, 'preflop') === 0, 'preflop jump = 0');
  ok(RP.frameIndexForStreet(rec1, 'flop') === 5, 'flop jump lands after street frame');

  // --- hand 2: multi-street, checks all the way ---
  var t2 = new EN.PokerTable({
    players: [{ name: 'Hero', isHero: true }, { name: 'A' }, { name: 'B' }],
    sb: 5, bb: 10, startingStack: 1000, button: 0 // rotates to 1; SB=2, BB=0(hero)
  });
  var ev2 = [];
  t2.onEvent = function (e) { ev2.push(e); };
  ok(t2.startHand(), 'replay hand 2 starts');
  t2.players[0].hole = hand('As Ks');
  t2.players[1].hole = hand('7h 2d');
  t2.players[2].hole = hand('9c 8c');
  t2.deck = hand('4c 3s 9h 5d 2c'); // board: 2c 5d 9h | 3s | 4c
  var s20 = t2.players[0].stack;
  var rec2 = RP.startHandRecord(t2, ev2[0], 'tourney');
  var g2 = 0;
  while (!t2.handOver && g2++ < 80) {
    var i2 = t2.acting, lg2 = t2.legalActions(i2);
    if (lg2.toCall > 0) t2.act(i2, 'call');
    else t2.act(i2, 'check');
  }
  ok(t2.handOver, 'multi-street hand finished');
  ev2.forEach(function (e) {
    if (e.t === 'actionTaken') RP.recordHandAction(rec2, t2, e);
    else if (e.t === 'street') RP.recordHandStreet(rec2, t2, e);
    else if (e.t === 'handEnd') RP.finishHandRecord(rec2, t2, e, t2.players[0].stack - s20);
  });
  var streets = rec2.timeline.filter(function (f) { return f.t === 'street'; });
  ok(streets.map(function (f) { return f.street; }).join() === 'flop,turn,river', 'street frames in order');
  ok(streets[0].community.length === 3 && streets[1].community.length === 4 && streets[2].community.length === 5,
    'community grows 3/4/5');
  ok(JSON.stringify(streets[0].community) === JSON.stringify(hand('2c 5d 9h')), 'flop cards exact');
  var preActs = rec2.timeline.slice(0, 5).filter(function (f) { return f.t === 'action'; });
  ok(preActs.length === 5 && preActs.every(function (a) { return a.street === 'preflop'; }),
    'first 5 timeline entries are preflop actions (sb,bb,call,call,check)');
  var pots = rec2.timeline.map(function (f) { return f.pot; });
  ok(pots.every(function (p, i) { return i === 0 || p >= pots[i - 1]; }), 'pot never decreases along timeline');
  ok(RP.frameIndexForStreet(rec2, 'flop') === 6, 'flop jump lands after street frame');
  ok(RP.frameIndexForStreet(rec2, 'river') === 14, 'river jump index');
  var rs = RP.replayState(rec2, 6);
  ok(rs.street === 'flop' && rs.community.length === 3 && rs.pot === 30, 'frame 6: flop, pot 30');
  rs = RP.replayState(rec2, 5);
  ok(rs.street === 'preflop' && rs.community.length === 0, 'frame 5: still preflop');
  var rend = RP.replayState(rec2, rec2.timeline.length);
  ok(rend.done && rend.winners.length === 1 && rend.winners[0].names[0] === 'You',
    'hero wins with the wheel (A-2-3-4-5)');
  ok(rec2.result.indexOf('You win 30 (Straight, Five high)') === 0,
    'result one-liner, got "' + rec2.result + '"');
  var rback = RP.replayState(rec2, rec2.timeline.length - 1);
  ok(!rback.done && rback.winners === null, 'step back from end clears winners');

  // --- hand 3: antes are synthesized in engine order ---
  var t3 = new EN.PokerTable({
    players: [{ name: 'Hero', isHero: true }, { name: 'V' }],
    sb: 5, bb: 10, ante: 10, startingStack: 1000, button: 1
  });
  var ev3 = [];
  t3.onEvent = function (e) { ev3.push(e); };
  t3.startHand();
  var rec3 = RP.startHandRecord(t3, ev3[0], 'tourney');
  var syn = rec3.timeline.slice(0, 4);
  ok(syn.map(function (a) { return a.action; }).join() === 'ante,ante,sb,bb', 'synth order ante,ante,sb,bb');
  ok(syn.map(function (a) { return a.pot; }).join() === '10,20,25,35', 'synth pots 10,20,25,35');

  // --- storage: cap 50, newest first, clear ---
  var mem = {};
  global.localStorage = {
    getItem: function (k) { return mem[k] || null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; }
  };
  for (var i = 0; i < 55; i++) RP.saveHandRecord({ id: 'r' + i, handNo: i, timeline: [] });
  var list = RP.loadHandRecords();
  ok(list.length === 50, 'storage capped at 50, got ' + list.length);
  ok(list[0].id === 'r54' && list[49].id === 'r5', 'newest first, oldest dropped');
  ok(JSON.parse(mem[RP.HANDS_KEY]).length === 50, 'stored under ' + RP.HANDS_KEY);
  RP.clearHandRecords();
  ok(RP.loadHandRecords().length === 0, 'clearHandRecords empties storage');
  delete global.localStorage;
})();

// ---------- browser global scope: no var/class collisions ----------
// Regression guard for the Online-tab incident (docs/INCIDENTS.md): a hoisted
// `var X` in one script colliding with `class X` in another is a SyntaxError
// in browsers (scripts share one global lexical scope) but invisible to Node
// module tests, where each file gets its own scope. Concatenate index.html's
// scripts in page order and parse as a single classic script — any collision
// fails the parse. (Catches the bug class, not just the instance.)
(function () {
  var vm = require('vm');
  var fs = require('fs');
  var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  var files = [];
  var re = /<script src="([^"]+)"><\/script>/g, m;
  while ((m = re.exec(html))) files.push(m[1]);
  ok(files.length >= 10, 'found page scripts in index.html (' + files.length + ')');
  var combined = files.map(function (f) {
    // Strip the ?v= cache-buster: it is a URL query, not part of the filename.
    return fs.readFileSync(path.join(__dirname, '..', f.split('?')[0]), 'utf8');
  }).join('\n;\n');
  var failed = null;
  try { new vm.Script(combined, { filename: 'browser-bundle.js' }); }
  catch (e) { failed = e.message; }
  ok(!failed, 'page scripts parse as one global scope' + (failed ? ': ' + failed : ''));
})();

// ---------------- NamePrefs (username + bot renames) ----------------
(function () {
  var NP = js('names.js').NamePrefs;
  var mem = {};
  global.localStorage = {
    getItem: function (k) { return mem[k] || null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; }
  };
  NP.resetAll();

  // username
  ok(NP.getUsername() === '', 'username defaults to empty');
  ok(NP.heroName() === 'You', 'hero seat falls back to You');
  NP.setUsername('  Kevin  ');
  ok(NP.getUsername() === 'Kevin', 'username trimmed');
  ok(NP.heroName() === 'Kevin', 'heroName uses the username');
  NP.setUsername('x'.repeat(50));
  ok(NP.getUsername().length === NP.MAX_LEN, 'username capped at MAX_LEN');
  NP.setUsername('');
  ok(NP.heroName() === 'You', 'clearing username restores You');

  // bot renames (keyed by archetype id; archetype objects never mutated)
  var B = js('bots.js');
  var shark = B.ARCHETYPES.filter(function (a) { return a.id === 'shark'; })[0];
  ok(NP.displayName(shark) === shark.name, 'display name defaults to archetype name');
  NP.setBotOverride('shark', 'Nemo');
  ok(NP.displayName(shark) === 'Nemo', 'custom rename applies');
  ok(shark.name !== 'Nemo', 'archetype object not mutated');
  ok(NP.getBotOverrides().shark === 'Nemo', 'override persisted');
  NP.setBotOverride('shark', '   ');
  ok(NP.displayName(shark) === shark.name, 'empty rename resets to default');
  ok(!('shark' in NP.getBotOverrides()), 'reset removes the override key');
  NP.setBotOverride('rohan', 'y'.repeat(40));
  ok(NP.displayName({ id: 'rohan', name: 'Rohan' }) === 'y'.repeat(NP.MAX_LEN), 'bot rename capped at MAX_LEN');
  NP.clearBotOverride('rohan');
  ok(NP.displayName({ id: 'rohan', name: 'Rohan' }) === 'Rohan', 'clearBotOverride resets');

  // corrupted storage degrades gracefully
  mem['ps_bot_names_v1'] = 'not-json{{{';
  ok(NP.displayName(shark) === shark.name, 'corrupt override JSON falls back to default');
  delete global.localStorage;
  NP.resetAll(); // memory fallback still works without localStorage
  NP.setUsername('Zed');
  ok(NP.getUsername() === 'Zed', 'in-memory fallback works when localStorage is absent');
  NP.resetAll();
})();

// ---------- seat geometry (regression: seats clipped by .felt{overflow:hidden}) ----------
(function () {
  // Minimal DOM stubs: ui.js only touches document/window inside functions;
  // seatPos reads window.innerWidth at call time.
  if (typeof document === 'undefined') {
    global.document = {
      getElementById: function () { return null; },
      querySelectorAll: function () { return []; },
      createElement: function () { return { style: {}, dataset: {}, classList: { add: function () {}, toggle: function () {} } }; }
    };
  }
  if (typeof window === 'undefined') global.window = { innerWidth: 1280, scrollTo: function () {} };
  var UI = js('ui.js');

  // Seats are absolutely positioned with translate(-50%,-50%) and the felt has
  // overflow:hidden, so every seat rect must sit fully inside the felt.
  // Geometries calibrated from Kevin's 440x956 iPhone screenshots (2026-11-12):
  // phone felt 411x745 (the 200px bottom reserve is dead, so the felt runs
  // near-full-height); seat 74x96 (max-width 72px + margin, 96 tall with
  // hole cards shown). Desktop felt 460px tall per css/style.css.
  function checkSeats(viewportW, feltW, feltH, seatW, seatH, tag) {
    global.window.innerWidth = viewportW;
    for (var n = 2; n <= 9; n++) {
      for (var i = 0; i < n; i++) {
        var p = UI.seatPos(i, n);
        var cx = p.x / 100 * feltW, cy = p.y / 100 * feltH;
        ok(cx - seatW / 2 >= 0, tag + ': seat ' + i + '/' + n + ' left edge inside');
        ok(cx + seatW / 2 <= feltW, tag + ': seat ' + i + '/' + n + ' right edge inside');
        ok(cy - seatH / 2 >= 0, tag + ': seat ' + i + '/' + n + ' top edge inside');
        ok(cy + seatH / 2 <= feltH, tag + ': seat ' + i + '/' + n + ' bottom edge inside');
      }
    }
  }
  checkSeats(1280, 1100, 520, 100, 90, 'desktop');
  checkSeats(440, 411, 745, 74, 96, 'phone');
})();



// ---------- coach theory helpers (equity.js) ----------
(function () {
  var E = require('../js/equity.js');
  // Bluff break-even: bet/(bet+pot).
  ok(Math.abs(E.bluffBE(50, 100) - 1 / 3) < 1e-9, 'half-pot bluff needs 33% folds');
  ok(Math.abs(E.bluffBE(100, 300) - 0.25) < 1e-9, 'third-pot bluff needs 25% folds');
  ok(Math.abs(E.bluffBE(100, 100) - 0.5) < 1e-9, 'pot bluff needs 50% folds');
  // Villain foldiness from stubbornness.
  ok(Math.abs(E.villainFoldy({ stubborn: 0.9 }) - 0.1) < 1e-9, 'stubborn 0.9 rarely folds to pressure');
  ok(E.villainFoldy({ stubborn: 0.2 }) === 0.8, 'rock folds a lot');
  ok(E.villainFoldy(null) === 0.5, 'unknown villain defaults to 0.5');
  // Exploit lines: every built-in bot has one, customs get a slider read.
  var B = require('../js/bots.js');
  B.ARCHETYPES.forEach(function (a) {
    ok(typeof E.exploitLine(a) === 'string' && E.exploitLine(a).length > 10,
      'exploit line for ' + a.id);
  });
  ok(/never bluff/.test(E.exploitLine({ id: 'station' })), 'station line says never bluff');
  ok(/trap/i.test(E.exploitLine({ id: 'maniac' })), 'maniac line says trap');
  ok(/steal/i.test(E.exploitLine({ id: 'rock' })), 'rock line says steal');
  ok(/bluff target/.test(E.exploitLine({ id: 'custom-1', stubborn: 0.2, bluff: 0.1 })),
    'foldy custom is a bluff target');
  ok(/value bet/.test(E.exploitLine({ id: 'custom-2', stubborn: 0.9, bluff: 0.1 })),
    'sticky custom gets value-bet line');
  ok(/call down lighter/.test(E.exploitLine({ id: 'custom-3', stubborn: 0.5, bluff: 0.8 })),
    'bluffy custom gets trap line');
})();




// ---------- bot realism: tilt, rebuys, tournament archetypes ----------
(function () {
  var B = require('../js/bots.js');
  // effectiveArchetype: no tilt => same object back.
  var shark = B.getArchetype('shark');
  ok(B.effectiveArchetype(shark, 0) === shark, 'zero tilt returns archetype unchanged');
  ok(B.effectiveArchetype(shark, undefined) === shark, 'undefined tilt returns archetype unchanged');
  // Tilt loosens everything and never mutates the base.
  var tilted = B.effectiveArchetype(shark, 1);
  ok(tilted !== shark, 'tilted copy is a new object');
  ok(tilted.openTier > shark.openTier, 'tilt opens more hands');
  ok(tilted.aggression > shark.aggression, 'tilt raises aggression');
  ok(tilted.bluff > shark.bluff, 'tilt bluffs more');
  ok(tilted.stubborn > shark.stubborn, 'tilt calls down lighter');
  ok(shark.openTier === 4 && shark.aggression === 0.70, 'base archetype not mutated');
  ok(tilted.aggression <= 1 && tilted.stubborn <= 1 && tilted.openTier <= 6, 'tilt params clamped');
  var half = B.effectiveArchetype(shark, 0.5);
  ok(half.aggression > shark.aggression && half.aggression < tilted.aggression, 'tilt scales monotonically');
  // Every archetype carries tilt/rebuy traits.
  B.ARCHETYPES.forEach(function (a) {
    ok(typeof a.tiltProne === 'number' && a.tiltProne >= 0 && a.tiltProne <= 1,
      a.id + ' has tiltProne');
    ok(typeof a.rebuy === 'number' && a.rebuy >= 0 && a.rebuy <= 1,
      a.id + ' has rebuy tendency');
  });
  ok(B.getArchetype('maniac').tiltProne > B.getArchetype('rock').tiltProne, 'maniac tilts harder than rock');
  // Tournament archetypes.
  var pro = B.getArchetype('pro'), nit = B.getArchetype('nit');
  ok(pro && pro.openTier <= 3, 'pro is tight preflop (a touch looser since v1.8.45)');
  ok(pro.threeBetTier <= 2, 'pro 3-bets aggressively');
  ok(pro.pushTier >= 5, 'pro shoves short stacks');
  ok(nit && nit.openTier <= 2, 'nit barely plays (a touch looser since v1.8.45)');
  ok(nit.rebuy < 0.3, 'nit rarely rebuys');
  // Custom bots get calibration fields.
  var c = B.customArchetype({ looseness: 40, aggression: 50, bluff: 20, stubborn: 50, tiltProne: 80, rebuy: 30 });
  ok(c.tiltProne === 0.8 && c.rebuy === 0.3, 'custom tilt/rebuy sliders stored');
  var c2 = B.customArchetype({ looseness: 40, aggression: 50, bluff: 20, stubborn: 50 });
  ok(c2.tiltProne === 0.5 && c2.rebuy === 0.7, 'custom tilt/rebuy default when unset');
})();

(function () {
  // B8 regression: bots must not over-fold to good prices.
  function mkTable(players) {
    return new EN.PokerTable({ players: players, sb: 5, bb: 10, startingStack: 1000, onEvent: function () {} });
  }
  // Maniac SB heads-up with Q3o (tier 6): completing 5 to win 15 is mandatory.
  var folds = 0, N = 30;
  for (var i = 0; i < N; i++) {
    var t = mkTable([{ name: 'You', isHero: true }, { name: 'Amogh', archetype: BOTS.getArchetype('amogh') }]);
    t.button = 0; // startHand rotates to 1: Amogh = button = SB heads-up
    t.startHand();
    if (t.sbIdx !== 1) { i--; continue; } // safety: only test Amogh as SB
    t.players[1].hole = [{ r: 12, s: 1 }, { r: 3, s: 3 }];
    var mv = BOTS.botDecide(t, t.players[1]);
    if (mv && mv.a === 'fold') folds++;
  }
  ok(folds === 0, 'maniac never folds SB heads-up getting 3:1 (folded ' + folds + '/' + N + ')');
  // Min-raise defense: 9Ts (tier 3) in BB vs a 20-chip open should usually continue.
  var folds2 = 0;
  for (var j = 0; j < N; j++) {
    var t2 = mkTable([
      { name: 'You', isHero: true },
      { name: 'Station', archetype: BOTS.getArchetype('station') },
      { name: 'Rock', archetype: BOTS.getArchetype('rock') }
    ]);
    t2.startHand();
    t2.act(0, 'raise', 20); // hero min-opens
    // Find a bot facing the open and give it 9Ts.
    var bi = t2.acting;
    t2.players[bi].hole = [{ r: 9, s: 0 }, { r: 10, s: 0 }];
    var mv2 = BOTS.botDecide(t2, t2.players[bi]);
    if (mv2 && mv2.a === 'fold') folds2++;
  }
  ok(folds2 < N / 2, 'bots defend vs min-raises (folded ' + folds2 + '/' + N + ' with 9Ts)');
})();


(function () {
  // B9: Premiums never fold preflop. Tier 1 in this codebase is QQ+ pairs and
  // AKs (AKo is tier 2 — see holeTier). Vs a single open they 3-bet or call;
  // vs a 3-bet they 4-bet or flat. (Amogh folding KK preflop was the bug.)
  function mkTable(players) {
    return new EN.PokerTable({ players: players, sb: 5, bb: 10, startingStack: 1000, onEvent: function () {} });
  }
  var tier1 = [
    [{ r: 14, s: 0 }, { r: 14, s: 1 }], // AA
    [{ r: 13, s: 0 }, { r: 13, s: 1 }], // KK
    [{ r: 12, s: 0 }, { r: 12, s: 1 }], // QQ
    [{ r: 14, s: 0 }, { r: 13, s: 0 }]  // AKs
  ];
  var tier2 = [
    [{ r: 11, s: 0 }, { r: 11, s: 1 }], // JJ
    [{ r: 14, s: 0 }, { r: 13, s: 1 }]  // AKo
  ];
  var noFoldHands = tier1.concat(tier2); // AA KK QQ AKs JJ AKo
  tier1.forEach(function (h) { ok(EQ.holeTier(h) === 1, 'test hand is tier 1'); });
  tier2.forEach(function (h) { ok(EQ.holeTier(h) === 2, 'test hand is tier 2'); });

  BOTS.ARCHETYPES.forEach(function (arch) {
    // Vs a single 3bb open: hero opens, bot (SB) faces it.
    var folds = 0, N = 30;
    for (var i = 0; i < N; i++) {
      var t = mkTable([
        { name: 'You', isHero: true },
        { name: 'T', archetype: BOTS.getArchetype(arch.id) },
        { name: 'Z', archetype: BOTS.getArchetype('shark') }
      ]);
      t.startHand(); // button=2 -> 0; sb=1, bb=2, acting=0
      if (t.acting !== 0 || t.currentBet !== 10) { i--; continue; }
      t.act(0, 'raise', 30);
      if (t.acting !== 1) { i--; continue; }
      t.players[1].hole = tier1[i % tier1.length];
      var mv = BOTS.botDecide(t, t.players[1]);
      if (mv && mv.a === 'fold') folds++;
    }
    ok(folds === 0, arch.id + ' never folds tier-1 to a single open (folded ' + folds + '/' + N + ')');

    // Vs a 3-bet to 9bb: hero opens, shark 3-bets, bot faces it.
    // Tiers 1 AND 2 never fold here (JJ/AKo folding was the same leak class).
    var folds2 = 0;
    for (var j = 0; j < N; j++) {
      var t2 = mkTable([
        { name: 'You', isHero: true },
        { name: 'R', archetype: BOTS.getArchetype('shark') },
        { name: 'T', archetype: BOTS.getArchetype(arch.id) }
      ]);
      t2.startHand();
      if (t2.acting !== 0 || t2.currentBet !== 10) { j--; continue; }
      t2.act(0, 'raise', 30);
      if (t2.acting !== 1) { j--; continue; }
      t2.act(1, 'raise', 90);
      if (t2.acting !== 2) { j--; continue; }
      t2.players[2].hole = noFoldHands[j % noFoldHands.length];
      var mv2 = BOTS.botDecide(t2, t2.players[2]);
      if (mv2 && mv2.a === 'fold') folds2++;
    }
    ok(folds2 === 0, arch.id + ' never folds tier-1/2 to a 3-bet (folded ' + folds2 + '/' + N + ')');
  });
})();

(function () {
  // B10: 4-bets are sized ~2.3x the 3-bet, not automatic all-in shoves.
  function mkTable(players) {
    return new EN.PokerTable({ players: players, sb: 5, bb: 10, startingStack: 1000, onEvent: function () {} });
  }
  var shoves = 0, fours = 0, N = 60;
  for (var i = 0; i < N; i++) {
    var t = mkTable([
      { name: 'You', isHero: true },
      { name: 'R', archetype: BOTS.getArchetype('shark') },
      { name: 'Lag', archetype: BOTS.getArchetype('lag') }
    ]);
    t.startHand();
    if (t.acting !== 0 || t.currentBet !== 10) { i--; continue; }
    t.act(0, 'raise', 30);
    if (t.acting !== 1) { i--; continue; }
    t.act(1, 'raise', 90);
    if (t.acting !== 2) { i--; continue; }
    t.players[2].hole = [{ r: 11, s: 0 }, { r: 11, s: 1 }]; // JJ, tier 2
    var mv = BOTS.botDecide(t, t.players[2]);
    if (mv && mv.a === 'raise') {
      fours++;
      var maxTo = t.players[2].bet + t.players[2].stack;
      if (mv.amount >= maxTo - 1) shoves++;
      else ok(mv.amount <= 90 * 2.6, 'lag 4-bet sized ~2.3x, not a shove (got ' + mv.amount + ')');
    }
  }
  ok(fours > 0, 'lag 4-bets JJ vs 3-bet sometimes (' + fours + '/' + N + ')');
  ok(shoves === 0, 'no 4-bet shoves with 100bb stacks (' + shoves + '/' + fours + ')');
})();

(function () {
  // B11: 3-bet ranges follow the archetype — rock only 3-bets premiums,
  // TAGs 3-bet strong hands, and everyone 3-bets QQ+ at a healthy clip.
  function mkTable(players) {
    return new EN.PokerTable({ players: players, sb: 5, bb: 10, startingStack: 1000, onEvent: function () {} });
  }
  function threeBetRate(archId, hole, N) {
    var n = 0;
    for (var i = 0; i < N; i++) {
      var t = mkTable([
        { name: 'You', isHero: true },
        { name: 'T', archetype: BOTS.getArchetype(archId) },
        { name: 'Z', archetype: BOTS.getArchetype('shark') }
      ]);
      t.startHand();
      if (t.acting !== 0 || t.currentBet !== 10) { i--; continue; }
      t.act(0, 'raise', 30);
      if (t.acting !== 1) { i--; continue; }
      t.players[1].hole = hole;
      var mv = BOTS.botDecide(t, t.players[1]);
      if (mv && mv.a === 'raise') n++;
    }
    return n;
  }
  var JJ = [{ r: 11, s: 0 }, { r: 11, s: 1 }]; // tier 2
  var QQ = [{ r: 12, s: 0 }, { r: 12, s: 1 }]; // tier 1
  var N = 200; // large enough that the 20% rock threshold is statistically meaningful (N=40 flaked ~1/10 runs)
  // Rock's 3-bet range is premiums-only: with JJ it 3-bets far less often than
  // a TAG (the humanize tier-shift can occasionally promote JJ, so this is a
  // rate comparison, not an absolute zero).
  var rockR = threeBetRate('rock', JJ, N);
  var sharkR = threeBetRate('shark', JJ, N);
  ok(rockR <= N * 0.20, 'rock rarely 3-bets JJ (' + rockR + '/' + N + ')');
  ok(sharkR > 0, 'shark 3-bets JJ sometimes (' + sharkR + '/' + N + ')');
  ok(rockR < sharkR, 'rock 3-bets JJ less than shark (' + rockR + ' vs ' + sharkR + ')');
  ok(threeBetRate('lag', JJ, N) > 0, 'lag 3-bets JJ sometimes');
  ['shark', 'lag', 'pro', 'maniac'].forEach(function (id) {
    var r = threeBetRate(id, QQ, N);
    ok(r >= N * 0.3, id + ' 3-bets QQ at a healthy clip (' + r + '/' + N + ')');
  });
})();


// ---------- Alice: the vault (never bluffs, super safe) ----------
// Alice folds almost every weak starting hand, never bluffs, sizes value
// bets unpredictably (small or big), and almost always calls with two pair
// or better (madeStrength >= 0.52). Named bots got slightly looser tiers;
// the classic training archetypes (station/maniac/rock) are untouched.
(function () {
  var AL = BOTS.getArchetype('alice');
  ok(!!AL, 'alice archetype exists');
  ok(AL.bluff === 0, 'alice never bluffs (bluff param is 0)');
  ok(AL.openTier === 1 && AL.callTier === 2 && AL.openTierLate === 3,
    'alice plays strong tiers; defends good hands cheaply (v1.8.95)');
  ok(AL.stubborn >= 0.8, 'alice is stubborn with made hands');

  function mkTable(players) {
    return new EN.PokerTable({ players: players, sb: 5, bb: 10, startingStack: 1000, onEvent: function () {} });
  }
  // Folds trash to a min-open, always continues with QQ+.
  var trash = [{ r: 7, s: 0 }, { r: 2, s: 1 }], prem = [{ r: 12, s: 0 }, { r: 12, s: 1 }];
  var folds = 0, cont = 0, trials = 0;
  for (var i = 0; i < 24 && trials < 40; i++) {
    var t = mkTable([
      { name: 'You', isHero: true },
      { name: 'A', archetype: AL },
      { name: 'Z', archetype: BOTS.getArchetype('shark') }
    ]);
    t.startHand();
    if (t.acting !== 0 || t.currentBet !== 10) continue;
    t.act(0, 'raise', 20);
    if (t.acting !== 1) continue;
    trials++;
    t.players[1].hole = i % 2 ? prem : trash;
    var mv = BOTS.botDecide(t, t.players[1]);
    if (i % 2) { if (mv && (mv.a === 'call' || mv.a === 'raise')) cont++; }
    else if (mv && mv.a === 'fold') folds++;
  }
  var trashTrials = Math.ceil(trials / 2), premTrials = Math.floor(trials / 2);
  ok(folds >= trashTrials - 1, 'alice folds trash preflop (' + folds + '/' + trashTrials + ')');
  ok(cont === premTrials && premTrials > 0, 'alice always continues QQ+ (' + cont + '/' + premTrials + ')');

  // Postflop via alicePostflop directly (mocked table): never bluffs, calls 2p+.
  var mt = { street: 'flop', currentBet: 0, potTotal: function () { return 200; } };
  var p = { stack: 900, bet: 0 };
  var free = { canBet: true, canRaise: false, minBetTo: 20, maxRaiseTo: 980 };
  var faced = { canBet: false, canRaise: true, minRaiseTo: 100, maxRaiseTo: 980 };
  for (var k = 0; k < 10; k++) {
    var chk = BOTS.alicePostflop(mt, p, AL, free, 0, 200, 0.25 + k * 0.01, 0.20);
    if (chk.a !== 'check') break;
  }
  ok(k === 10, 'alice never bluffs: checks air 10/10');
  ok(BOTS.alicePostflop(mt, p, AL, free, 0, 200, 0.80, 0.55).a === 'bet',
    'alice bets two pair');
  var mt2 = { street: 'turn', currentBet: 50, potTotal: function () { return 200; } };
  ok(BOTS.alicePostflop(mt2, p, AL, faced, 50, 200, 0.80, 0.55).a === 'call',
    'alice calls with two pair facing a bet');
  ok(BOTS.alicePostflop(mt2, p, AL, faced, 50, 200, 0.15, 0.25).a === 'fold',
    'alice folds weak hands facing a bet (disciplined)');
  // Unpredictable value sizing: both small and big bets appear.
  var small = 0, big = 0;
  for (var s = 0; s < 40; s++) {
    var bm = BOTS.alicePostflop(mt, p, AL, free, 0, 200, 0.95, 0.85);
    if (bm.a === 'bet' && bm.amount < 120) small++;
    if (bm.a === 'bet' && bm.amount > 220) big++;
  }
  ok(small > 0 && big > 0, 'alice mixes small and big value sizes (' + small + ' small, ' + big + ' big)');

  // Named bots slightly looser; training archetypes untouched.
  ok(BOTS.getArchetype('shark').openTier === 4, 'shark a touch looser (openTier 4)');
  ok(BOTS.getArchetype('pro').openTier === 3, 'pro a touch looser (openTier 3)');
  ok(BOTS.getArchetype('nit').openTier === 2, 'nit a touch looser (openTier 2)');
  ok(BOTS.getArchetype('rohan').callTier === 4, 'rohan tightened by Kevin (callTier 4, v1.8.88)');
  var st = BOTS.getArchetype('station'), ma = BOTS.getArchetype('maniac'), rk = BOTS.getArchetype('rock');
  ok(st.openTier === 4 && st.callTier === 5, 'calling station untouched (training)');
  ok(ma.openTier === 6 && ma.bluff === 0.55, 'maniac untouched (training)');
  ok(rk.openTier === 2 && rk.callTier === 2, 'rock untouched (training)');
})();


// ---------- shuffle randomness ----------
// Real sites (PokerStars: GLI-certified quantum RNG + client entropy) shuffle
// the whole deck from strong entropy before each hand. Ours must at least use
// a CSPRNG + unbiased Fisher-Yates. These tests verify the statistical
// properties, not the entropy source.
(function () {
  function deckKey(c) { return c.r + ':' + c.s; }

  // 1. Every shuffle is a complete, duplicate-free 52-card permutation.
  var i, d, seen;
  for (i = 0; i < 200; i++) {
    d = C.shuffle(C.makeDeck());
    seen = {};
    d.forEach(function (c) { seen[deckKey(c)] = (seen[deckKey(c)] || 0) + 1; });
    if (Object.keys(seen).length !== 52) break;
  }
  ok(Object.keys(seen).length === 52, 'shuffled deck always has 52 unique cards');
  ok(d === C.shuffle(d), 'shuffle returns the same array (in place)');

  // 2. Uniformity: chi-square on the first card's rank over many shuffles.
  // 13 ranks, 12 df. Critical values: 26.2 (99%), 32.9 (99.9%); we assert
  // < 40 (beyond 99.99%) so a fair shuffle essentially never flakes.
  var N = 6500, counts = {};
  for (i = 0; i < N; i++) {
    var top = C.shuffle(C.makeDeck())[0];
    counts[top.r] = (counts[top.r] || 0) + 1;
  }
  var exp = N / 13, chi2 = 0;
  for (var r = 2; r <= 14; r++) {
    var o = counts[r] || 0;
    chi2 += (o - exp) * (o - exp) / exp;
    ok(Math.abs(o - exp) / exp < 0.25, 'rank ' + r + ' within 25% of expected (' + o + ')');
  }
  ok(chi2 < 40, 'first-card rank uniform, chi2=' + chi2.toFixed(1) + ' < 40');

  // 3. Over many deals every one of the 52 cards shows up as a hole card.
  var dealt = {};
  for (i = 0; i < 500; i++) {
    d = C.shuffle(C.makeDeck());
    dealt[deckKey(d[0])] = 1; dealt[deckKey(d[1])] = 1;
  }
  ok(Object.keys(dealt).length === 52, 'all 52 cards dealt over 500 hands');

  // 4. randInt is unbiased over its range (rejection sampling, no modulo bias).
  var bins = [0, 0, 0, 0, 0, 0];
  for (i = 0; i < 6000; i++) bins[C.randInt(6)]++;
  ok(bins.every(function (b) { return b > 700 && b < 1300; }),
    'randInt(6) uniform-ish: ' + bins.join(','));

  // 5. Legacy caller-supplied rng still works (deterministic for tests).
  function fixedRng() { return 0.999999; }
  var a1 = C.shuffle([1, 2, 3, 4, 5], fixedRng);
  var a2 = C.shuffle([1, 2, 3, 4, 5], fixedRng);
  ok(a1.join(',') === a2.join(','), 'seeded rng gives deterministic shuffle');
  ok(a1.join(',') === '1,2,3,4,5', 'rng~1.0 leaves order unchanged (j always = i)');
})();


var freshT = new EN.PokerTable({
  players: [{ name: 'You', isHero: true }, { name: 'V' }],
  sb: 5, bb: 10, startingStack: 2000
});
freshT.currentBet = 400;
freshT.players[0].stack = 2000;
freshT.players[1].bet = 400;
var freshLegal = freshT.legalActions(0);
ok(freshLegal.canRaise && isFinite(freshLegal.minRaiseTo) && freshLegal.minRaiseTo === 410,
  'fresh table (no startHand) still reports a numeric minRaiseTo (got ' + freshLegal.minRaiseTo + ')');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
