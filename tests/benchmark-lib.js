// Benchmark library: ground truth built in-repo, never scraped.
// Tier 0 toy games validate the CFR machinery against known equilibria.
// Tier 1 solves heads-up push/fold over the 169 hand classes from a
// seeded Monte Carlo equity matrix (frozen in the fixture).
// Tier 2 runs vector-form CFR+ on fixed-board river subgames and
// certifies convergence by exact best-response traversal.
// Generation is offline (tests/benchmark-generate.js); CI only grades
// the frozen fixture, so it never runs CFR and never flakes.
'use strict';
var EQ = require('../js/equity.js');
var EV = require('../js/evaluator.js');

function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Tier 0: toy games ----------

// Kuhn poker: 3 cards J/Q/K, ante 1, one bet of 1. Known value for
// player 1 is -1/18; king bets three times as often as jack bluffs.
function solveKuhn(iterations) {
  var cards = [0, 1, 2];
  var regret = {}, stratSum = {};
  function infoset(key) {
    if (!regret[key]) { regret[key] = [0, 0]; stratSum[key] = [0, 0]; }
    return key;
  }
  function strategy(key) {
    var r = regret[key], pos = [Math.max(r[0], 0), Math.max(r[1], 0)];
    var s = pos[0] + pos[1];
    return s > 0 ? [pos[0] / s, pos[1] / s] : [0.5, 0.5];
  }
  function cfr(c1, c2, history, p1reach, p2reach) {
    var terminal = history === 'pp' || history === 'bp' || history === 'bb' ||
      history === 'pbp' || history === 'pbb';
    if (terminal) {
      var showdown = history === 'pp' || history === 'bb' || history === 'pbb';
      var pot = history === 'pp' ? 2 : 4;
      if (!showdown) return history === 'bp' ? 1 : -1;
      return (c1 > c2 ? 1 : -1) * pot / 2;
    }
    var player = (history.length % 2 === 0) ? 0 : 1;
    var card = player === 0 ? c1 : c2;
    var key = infoset(card + ':' + history);
    var strat = strategy(key);
    var util = [0, 0], nodeUtil = 0;
    for (var a = 0; a < 2; a++) {
      var next = history + (a === 0 ? 'p' : 'b');
      util[a] = player === 0
        ? cfr(c1, c2, next, p1reach * strat[a], p2reach)
        : cfr(c1, c2, next, p1reach, p2reach * strat[a]);
      nodeUtil += strat[a] * util[a];
    }
    var oppReach = player === 0 ? p2reach : p1reach;
    var ownReach = player === 0 ? p1reach : p2reach;
    for (var b = 0; b < 2; b++) {
      var regretDelta = (player === 0 ? util[b] - nodeUtil : nodeUtil - util[b]) * oppReach;
      regret[key][b] = Math.max(0, regret[key][b] + regretDelta);
      stratSum[key][b] += curIter * ownReach * strat[b];
    }
    return nodeUtil;
  }
  var value = 0, curIter = 1;
  for (var it = 0; it < iterations; it++) {
    curIter = it + 1;
    value = 0;
    for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) {
      if (i !== j) value += cfr(cards[i], cards[j], '', 1, 1) / 6;
    }
  }
  function avg(key) {
    var s = stratSum[key], t = s[0] + s[1];
    return t > 0 ? [s[0] / t, s[1] / t] : [0.5, 0.5];
  }
  function evalAvg(c1, c2, history) {
    var terminal = history === 'pp' || history === 'bp' || history === 'bb' ||
      history === 'pbp' || history === 'pbb';
    if (terminal) {
      var showdown = history === 'pp' || history === 'bb' || history === 'pbb';
      var pot = history === 'pp' ? 2 : 4;
      if (!showdown) return history === 'bp' ? 1 : -1;
      return (c1 > c2 ? 1 : -1) * pot / 2;
    }
    var player = (history.length % 2 === 0) ? 0 : 1;
    var strat = avg((player === 0 ? c1 : c2) + ':' + history);
    return strat[0] * evalAvg(c1, c2, history + 'p') +
      strat[1] * evalAvg(c1, c2, history + 'b');
  }
  value = 0;
  for (var i2 = 0; i2 < 3; i2++) for (var j2 = 0; j2 < 3; j2++) {
    if (i2 !== j2) value += evalAvg(cards[i2], cards[j2], '') / 6;
  }
  return {
    value: value,
    jackBet: avg('0:')[1],
    queenBet: avg('1:')[1],
    kingBet: avg('2:')[1],
    queenCallVsBet: avg('1:b')[1]
  };
}

// AKQ half-street: player 1 holds A or Q, checks or bets B into pot
// P; player 2 holds K (the bluff-catcher) and folds or calls.
// Equilibrium: A always bets, Q bluffs B/(P+B), K calls P/(P+B).
function solveAKQ(pot, bet, iterations) {
  var regret = { A: [0, 0], K: [0, 0], Q: [0, 0], callA: [0, 0], callK: [0, 0], callQ: [0, 0] };
  var stratSum = JSON.parse(JSON.stringify(regret));
  var strength = { A: 2, K: 1, Q: 0 };
  function strategy(key) {
    var r = regret[key], pos = [Math.max(r[0], 0), Math.max(r[1], 0)];
    var s = pos[0] + pos[1];
    return s > 0 ? [pos[0] / s, pos[1] / s] : [0.5, 0.5];
  }
  for (var it = 0; it < iterations; it++) {
    ['A', 'Q'].forEach(function (c1) {
      ['K'].forEach(function (c2) {
        if (c1 === c2) return;
        var s1 = strategy(c1), s2 = strategy('call' + c2);
        var showdown = strength[c1] > strength[c2] ? pot / 2 : -pot / 2;
        var betUtil = s2[0] * (pot / 2) + s2[1] * (strength[c1] > strength[c2] ? pot / 2 + bet : -(pot / 2 + bet));
        var nodeUtil = s1[0] * showdown + s1[1] * betUtil;
        regret[c1][0] += (showdown - nodeUtil) / 6;
        regret[c1][1] += (betUtil - nodeUtil) / 6;
        stratSum[c1][0] += (it + 1) * s1[0] / 6; stratSum[c1][1] += (it + 1) * s1[1] / 6;
        var callUtil = strength[c2] > strength[c1] ? pot / 2 + bet : -(pot / 2 + bet);
        var foldUtil = -pot / 2;
        var defUtil = s2[0] * foldUtil + s2[1] * callUtil;
        regret['call' + c2][0] += s1[1] * (foldUtil - defUtil) / 6;
        regret['call' + c2][1] += s1[1] * (callUtil - defUtil) / 6;
        stratSum['call' + c2][0] += (it + 1) * s1[1] * s2[0] / 6; stratSum['call' + c2][1] += (it + 1) * s1[1] * s2[1] / 6;
      });
    });
  }
  function avg(key) {
    var s = stratSum[key], t = s[0] + s[1];
    return [s[0] / t, s[1] / t];
  }
  return {
    aceBet: avg('A')[1], queenBluff: avg('Q')[1],
    kingCall: avg('callK')[1]
  };
}

// Polarized [0,1] game: bettor strength s ~ U[0,1] checks or bets B
// into pot P; defender holds a bluff-catcher (beats bluffs, loses to
// value). Discretized to bins and solved by CFR. Equilibrium defender
// call frequency is P/(P+B) = 1/(1+x) for x = B/P.
function solvePolarized(pot, bet, bins, iterations) {
  var regretB = [], sumB = [], regretD = [0, 0], sumD = [0, 0];
  for (var i = 0; i < bins; i++) { regretB.push([0, 0]); sumB.push([0, 0]); }
  function strat(r) {
    var pos = [Math.max(r[0], 0), Math.max(r[1], 0)], s = pos[0] + pos[1];
    return s > 0 ? [pos[0] / s, pos[1] / s] : [0.5, 0.5];
  }
  for (var it = 0; it < iterations; it++) {
    var sd = strat(regretD);
    var dUtil = [0, 0];
    for (var b = 0; b < bins; b++) {
      var s = (b + 0.5) / bins;
      var sb = strat(regretB[b]);
      var checkUtil = s > 0.5 ? pot / 2 : -pot / 2;
      var betUtil = sd[0] * (pot / 2) + sd[1] * (s > 0.5 ? pot / 2 + bet : -(pot / 2 + bet));
      var node = sb[0] * checkUtil + sb[1] * betUtil;
      regretB[b][0] = Math.max(0, regretB[b][0] + (checkUtil - node) / bins);
      regretB[b][1] = Math.max(0, regretB[b][1] + (betUtil - node) / bins);
      sumB[b][0] += sb[0] / bins; sumB[b][1] += sb[1] / bins;
      var foldUtil = -pot / 2;
      var callUtil = s > 0.5 ? -(pot / 2 + bet) : pot / 2 + bet;
      dUtil[0] += sb[1] * foldUtil / bins;
      dUtil[1] += sb[1] * callUtil / bins;
    }
    var dNode = sd[0] * dUtil[0] + sd[1] * dUtil[1];
    regretD[0] = Math.max(0, regretD[0] + (dUtil[0] - dNode));
    regretD[1] = Math.max(0, regretD[1] + (dUtil[1] - dNode));
    sumD[0] += sd[0]; sumD[1] += sd[1];
  }
  var bluffBins = 0, bluffBet = 0, valueBet = 0, valueBins = 0;
  for (var k = 0; k < bins; k++) {
    var t = sumB[k][0] + sumB[k][1], betFreq = sumB[k][1] / t;
    if ((k + 0.5) / bins > 0.5) { valueBet += betFreq; valueBins++; }
    else { bluffBet += betFreq; bluffBins++; }
  }
  return {
    defenderCall: sumD[1] / (sumD[0] + sumD[1]),
    valueBetFreq: valueBet / valueBins,
    bluffBetFreq: bluffBet / bluffBins
  };
}

// ---------- Tier 1: heads-up push/fold over 169 classes ----------

var RANKS = 'AKQJT98765432';
function handClasses() {
  var out = [];
  for (var i = 0; i < 13; i++) for (var j = 0; j < 13; j++) {
    if (i === j) out.push({ name: RANKS[i] + RANKS[j], combos: 6, hi: 14 - i, lo: 14 - j, kind: 'pair' });
    else if (i < j) out.push({ name: RANKS[i] + RANKS[j] + 's', combos: 4, hi: 14 - i, lo: 14 - j, kind: 'suited' });
    else out.push({ name: RANKS[j] + RANKS[i] + 'o', combos: 12, hi: 14 - j, lo: 14 - i, kind: 'offsuit' });
  }
  return out;
}
function classCombos(cls) {
  var out = [], s1, s2;
  if (cls.kind === 'pair') {
    for (s1 = 0; s1 < 4; s1++) for (s2 = s1 + 1; s2 < 4; s2++) {
      out.push([{ r: cls.hi, s: s1 }, { r: cls.hi, s: s2 }]);
    }
  } else if (cls.kind === 'suited') {
    for (s1 = 0; s1 < 4; s1++) out.push([{ r: cls.hi, s: s1 }, { r: cls.lo, s: s1 }]);
  } else {
    for (s1 = 0; s1 < 4; s1++) for (s2 = 0; s2 < 4; s2++) {
      if (s1 !== s2) out.push([{ r: cls.hi, s: s1 }, { r: cls.lo, s: s2 }]);
    }
  }
  return out;
}
function cardKey(c) { return c.r * 4 + c.s; }

// Seeded Monte Carlo equity matrix: equity[i][j] = class i all-in
// equity vs class j, sampling combo pairs (blockers respected) and
// boards. Offline only; the matrix is frozen into the fixture.
function buildEquityMatrix(trialsPerPair, seed) {
  var classes = handClasses();
  var combos = classes.map(classCombos);
  var rng = mulberry32(seed);
  var deck = [];
  for (var r = 2; r <= 14; r++) for (var s = 0; s < 4; s++) deck.push({ r: r, s: s });
  var matrix = [];
  for (var i = 0; i < 169; i++) {
    matrix.push(new Array(169).fill(0.5));
  }
  for (var a = 0; a < 169; a++) {
    for (var b = a; b < 169; b++) {
      var score = 0, done = 0, guard = 0;
      while (done < trialsPerPair && guard < trialsPerPair * 30) {
        guard++;
        var ha = combos[a][Math.floor(rng() * combos[a].length)];
        var hb = combos[b][Math.floor(rng() * combos[b].length)];
        var used = {};
        used[cardKey(ha[0])] = 1; used[cardKey(ha[1])] = 1;
        if (used[cardKey(hb[0])] || used[cardKey(hb[1])]) continue;
        used[cardKey(hb[0])] = 1; used[cardKey(hb[1])] = 1;
        var rest = deck.filter(function (c) { return !used[cardKey(c)]; });
        for (var k = rest.length - 1; k > 0; k--) {
          var m = Math.floor(rng() * (k + 1)), tmp = rest[k]; rest[k] = rest[m]; rest[m] = tmp;
        }
        var board = rest.slice(0, 5);
        var sa = EV.evaluate7Fast(ha.concat(board)).score;
        var sb = EV.evaluate7Fast(hb.concat(board)).score;
        score += sa > sb ? 1 : (sa === sb ? 0.5 : 0);
        done++;
      }
      var eq = done ? score / done : 0.5;
      matrix[a][b] = eq;
      matrix[b][a] = 1 - eq;
    }
  }
  return matrix;
}

// Solve SB shove/fold vs BB call/fold at an effective stack (bb) by
// CFR+ over classes weighted by combo counts. Payoffs in bb, SB view:
// fold -0.5; shove and BB folds +1; showdown equity*2S - S.
function solvePushFold(matrix, stackBB, iterations) {
  var classes = handClasses();
  var w = classes.map(function (c) { return c.combos / 1326; });
  var regretSB = new Float64Array(169 * 2), regretBB = new Float64Array(169 * 2);
  var sumSB = new Float64Array(169 * 2), sumBB = new Float64Array(169 * 2);
  function strat(regret, i) {
    var x = Math.max(regret[i * 2], 0), y = Math.max(regret[i * 2 + 1], 0);
    var t = x + y;
    return t > 0 ? [x / t, y / t] : [0.5, 0.5];
  }
  for (var it = 1; it <= iterations; it++) {
    var sbStrat = [], bbStrat = [], i, j;
    for (i = 0; i < 169; i++) { sbStrat.push(strat(regretSB, i)); bbStrat.push(strat(regretBB, i)); }
    // SB update
    for (i = 0; i < 169; i++) {
      var shoveUtil = 0;
      for (j = 0; j < 169; j++) {
        var showdown = matrix[i][j] * 2 * stackBB - stackBB;
        shoveUtil += w[j] * (bbStrat[j][0] * 1 + bbStrat[j][1] * showdown);
      }
      var foldUtil = -0.5;
      var node = sbStrat[i][0] * foldUtil + sbStrat[i][1] * shoveUtil;
      regretSB[i * 2] = Math.max(0, regretSB[i * 2] + foldUtil - node);
      regretSB[i * 2 + 1] = Math.max(0, regretSB[i * 2 + 1] + shoveUtil - node);
      sumSB[i * 2] += it * sbStrat[i][0];
      sumSB[i * 2 + 1] += it * sbStrat[i][1];
    }
    for (i = 0; i < 169; i++) sbStrat[i] = strat(regretSB, i);
    // BB update
    for (j = 0; j < 169; j++) {
      var callUtil = 0, foldUtilBB = 0, reach = 0;
      for (i = 0; i < 169; i++) {
        var p = w[i] * sbStrat[i][1];
        reach += p;
        callUtil += p * -(matrix[i][j] * 2 * stackBB - stackBB);
        foldUtilBB += p * -1;
      }
      if (reach <= 0) continue;
      var nodeBB = bbStrat[j][0] * foldUtilBB + bbStrat[j][1] * callUtil;
      regretBB[j * 2] = Math.max(0, regretBB[j * 2] + foldUtilBB - nodeBB);
      regretBB[j * 2 + 1] = Math.max(0, regretBB[j * 2 + 1] + callUtil - nodeBB);
      sumBB[j * 2] += it * reach * bbStrat[j][0];
      sumBB[j * 2 + 1] += it * reach * bbStrat[j][1];
    }
  }
  function avg(sum, i) {
    var t = sum[i * 2] + sum[i * 2 + 1];
    return t > 0 ? [sum[i * 2] / t, sum[i * 2 + 1] / t] : [0.5, 0.5];
  }
  var sb = [], bb = [], sbRange = 0, bbRange = 0;
  for (var k = 0; k < 169; k++) {
    sb.push(avg(sumSB, k)[1]);
    bb.push(avg(sumBB, k)[1]);
    sbRange += w[k] * sb[k];
    bbRange += w[k] * bb[k];
  }
  // Exact best-response exploitability of the average strategies.
  var value = 0, brSB = 0, brBB = 0, a, b2;
  for (a = 0; a < 169; a++) {
    var shove = 0;
    for (b2 = 0; b2 < 169; b2++) {
      shove += w[b2] * ((1 - bb[b2]) * 1 + bb[b2] * (matrix[a][b2] * 2 * stackBB - stackBB));
    }
    value += w[a] * ((1 - sb[a]) * -0.5 + sb[a] * shove);
    brSB += w[a] * Math.max(-0.5, shove);
  }
  var sbFoldMass = 0;
  for (a = 0; a < 169; a++) sbFoldMass += w[a] * (1 - sb[a]);
  for (b2 = 0; b2 < 169; b2++) {
    var call = 0, fold = 0;
    for (a = 0; a < 169; a++) {
      var p2 = w[a] * sb[a];
      call += p2 * -(matrix[a][b2] * 2 * stackBB - stackBB);
      fold += p2 * -1;
    }
    brBB += w[b2] * (sbFoldMass * 0.5 + Math.max(call, fold));
  }
  var exploitability = ((brSB - value) + (brBB - (-value))) / 2;
  return {
    stackBB: stackBB, sbShove: sb, bbCall: bb,
    sbRangePct: sbRange * 100, bbCallPct: bbRange * 100,
    valueBB: value, exploitabilityBB: exploitability
  };
}

// ---------- Tier 2: river CFR+ subgames ----------

function buildRange(board, maxTier) {
  var used = {};
  board.forEach(function (c) { used[cardKey(c)] = 1; });
  var deck = [];
  for (var r = 2; r <= 14; r++) for (var s = 0; s < 4; s++) {
    if (!used[r * 4 + s]) deck.push({ r: r, s: s });
  }
  var combos = [];
  for (var i = 0; i < deck.length; i++) for (var j = i + 1; j < deck.length; j++) {
    var hole = [deck[i], deck[j]];
    if (EQ.holeTier(hole) <= maxTier) {
      combos.push({
        hole: hole,
        score: EV.evaluate7Fast(hole.concat(board)).score,
        weight: 1
      });
    }
  }
  return combos;
}

// Precompute blocker lists and sorted-by-score order for one direction.
function direction(myRange, oppRange) {
  var oppByCard = {};
  oppRange.forEach(function (c, idx) {
    c.hole.forEach(function (card) {
      var k = cardKey(card);
      (oppByCard[k] = oppByCard[k] || []).push(idx);
    });
  });
  var blockers = myRange.map(function (c) {
    var set = {};
    c.hole.forEach(function (card) {
      (oppByCard[cardKey(card)] || []).forEach(function (idx) { set[idx] = 1; });
    });
    return Object.keys(set).map(Number);
  });
  var sorted = oppRange.map(function (_, idx) { return idx; })
    .sort(function (x, y) { return oppRange[x].score - oppRange[y].score; });
  var sortedScores = sorted.map(function (idx) { return oppRange[idx].score; });
  var compatWeight = myRange.map(function (c, i) {
    var total = 0;
    oppRange.forEach(function (o) { total += o.weight; });
    blockers[i].forEach(function (idx) { total -= oppRange[idx].weight; });
    return total;
  });
  return { blockers: blockers, sorted: sorted, sortedScores: sortedScores, compatWeight: compatWeight };
}

// For each of my combos: sum over compatible opp combos of
// oppWeights[j] * sign(myScore - oppScore), divided by compatible
// range weight. Sorted cumulative sums plus explicit blocker removal.
function showdownVector(myRange, oppRange, dir, oppWeights) {
  var prefix = new Float64Array(oppRange.length + 1);
  for (var i = 0; i < dir.sorted.length; i++) {
    prefix[i + 1] = prefix[i] + oppWeights[dir.sorted[i]];
  }
  var total = prefix[oppRange.length];
  var out = new Float64Array(myRange.length);
  for (var m = 0; m < myRange.length; m++) {
    var score = myRange[m].score;
    var lo = 0, hi = dir.sortedScores.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (dir.sortedScores[mid] < score) lo = mid + 1; else hi = mid; }
    var less = prefix[lo];
    var hi2 = lo, end = dir.sortedScores.length;
    while (hi2 < end) { var mid2 = (hi2 + end) >> 1; if (dir.sortedScores[mid2] <= score) hi2 = mid2 + 1; else end = mid2; }
    var greater = total - prefix[hi2];
    var bl = dir.blockers[m];
    for (var k = 0; k < bl.length; k++) {
      var idx = bl[k], wgt = oppWeights[idx], os = oppRange[idx].score;
      if (os < score) less -= wgt; else if (os > score) greater -= wgt;
    }
    out[m] = (less - greater) / dir.compatWeight[m];
  }
  return out;
}

// Probability opponent takes an action, per my combo, blocker-aware.
function reachVector(myRange, oppRange, dir, oppActionProbs) {
  var weights = oppRange.map(function (o, i) { return o.weight * oppActionProbs[i]; });
  var total = weights.reduce(function (a, b) { return a + b; }, 0);
  var out = new Float64Array(myRange.length);
  for (var m = 0; m < myRange.length; m++) {
    var sum = total;
    var bl = dir.blockers[m];
    for (var k = 0; k < bl.length; k++) sum -= weights[bl[k]];
    out[m] = sum / dir.compatWeight[m];
  }
  return out;
}

function scaleVec(vec, factor) {
  var out = new Float64Array(vec.length);
  for (var i = 0; i < vec.length; i++) out[i] = vec[i] * factor;
  return out;
}
function addVec(a, b) {
  var out = new Float64Array(a.length);
  for (var i = 0; i < a.length; i++) out[i] = a[i] + b[i];
  return out;
}

// Action values (branch values: opponent reach included) for every
// decision node, given both players' strategies.
// Strategies: oopRoot[i]=P(bet), ipVsCheck[j]=P(bet),
// oopCall[i]=P(call vs bet), ipCall[j]=P(call vs bet).
function riverActionValues(game, strat) {
  var P = game.pot, B = game.bet;
  var oop = game.oopRange, ip = game.ipRange;
  function weights(range, probs, invert) {
    return range.map(function (c, i) { return c.weight * (invert ? 1 - probs[i] : probs[i]); });
  }
  // OOP perspective
  var ipCheckW = weights(ip, strat.ipVsCheck, true);
  var ipBetW = weights(ip, strat.ipVsCheck, false);
  var ipCallW = weights(ip, strat.ipCall, false);
  var ipFoldReach = reachVector(oop, ip, game.dirOop, strat.ipCall.map(function (p) { return 1 - p; }));
  var ipBetReach = reachVector(oop, ip, game.dirOop, strat.ipVsCheck);
  var oopBet = addVec(scaleVec(ipFoldReach, P / 2),
    scaleVec(showdownVector(oop, ip, game.dirOop, ipCallW), P / 2 + B));
  var oopCallShowdown = scaleVec(showdownVector(oop, ip, game.dirOop, ipBetW), P / 2 + B);
  var oopFoldVsBet = scaleVec(ipBetReach, -P / 2);
  var oopCheck = addVec(
    scaleVec(showdownVector(oop, ip, game.dirOop, ipCheckW), P / 2),
    addVec(scaleVec(oopFoldVsBet, 0), oopCallShowdown.map(function (v, i) {
      return (1 - strat.oopCall[i]) * oopFoldVsBet[i] + strat.oopCall[i] * v;
    })));
  // IP perspective
  var oopCheckW = weights(oop, strat.oopRoot, true);
  var oopBetW = weights(oop, strat.oopRoot, false);
  var oopCheckCallW = oop.map(function (c, i) { return c.weight * (1 - strat.oopRoot[i]) * strat.oopCall[i]; });
  var oopFoldReach = reachVector(ip, oop, game.dirIp,
    oop.map(function (_, i) { return (1 - strat.oopRoot[i]) * (1 - strat.oopCall[i]); }));
  var oopBetReach = reachVector(ip, oop, game.dirIp, strat.oopRoot);
  var ipCheck = scaleVec(showdownVector(ip, oop, game.dirIp, oopCheckW), P / 2);
  var ipBet = addVec(scaleVec(oopFoldReach, P / 2),
    scaleVec(showdownVector(ip, oop, game.dirIp, oopCheckCallW), P / 2 + B));
  var ipCallShowdown = scaleVec(showdownVector(ip, oop, game.dirIp, oopBetW), P / 2 + B);
  var ipFoldVsBet = scaleVec(oopBetReach, -P / 2);
  return {
    oopCheck: oopCheck, oopBet: oopBet,
    oopFoldVsBet: oopFoldVsBet, oopCallVsBet: oopCallShowdown,
    ipCheck: ipCheck, ipBet: ipBet,
    ipFoldVsBet: ipFoldVsBet, ipCallVsBet: ipCallShowdown,
    ipBetReach: ipBetReach, oopBetReach: oopBetReach
  };
}

function rangeMean(range, values, dir) {
  var total = 0, weight = 0;
  range.forEach(function (c, i) {
    var w = c.weight * (dir ? dir.compatWeight[i] : 1);
    total += w * values[i]; weight += w;
  });
  return total / weight;
}

// Game value (OOP view) and exact best-response exploitability.
function riverExploitability(game, strat) {
  var av = riverActionValues(game, strat);
  var oopNode = av.oopCheck.map(function (v, i) {
    return (1 - strat.oopRoot[i]) * v + strat.oopRoot[i] * av.oopBet[i];
  });
  var value = rangeMean(game.oopRange, oopNode, game.dirOop);
  var oopBRCheck = av.oopCheck.map(function (_, i) {
    var vsBet = Math.max(av.oopFoldVsBet[i], av.oopCallVsBet[i]);
    var checkShowdown = av.oopCheck[i] -
      ((1 - strat.oopCall[i]) * av.oopFoldVsBet[i] + strat.oopCall[i] * av.oopCallVsBet[i]) + vsBet;
    return checkShowdown;
  });
  var oopBR = rangeMean(game.oopRange, oopBRCheck.map(function (v, i) {
    return Math.max(v, av.oopBet[i]);
  }), game.dirOop);
  var ipBR = rangeMean(game.ipRange, av.ipCheck.map(function (_, j) {
    return Math.max(av.ipCheck[j], av.ipBet[j]) + Math.max(av.ipFoldVsBet[j], av.ipCallVsBet[j]);
  }), game.dirIp);
  var gainOop = oopBR - value;
  var gainIp = ipBR - (-value);
  return {
    value: value, gainOop: gainOop, gainIp: gainIp,
    exploitability: (gainOop + gainIp) / 2
  };
}

function makeRiverGame(spec) {
  var oopRange = buildRange(spec.board, spec.oopTier);
  var ipRange = buildRange(spec.board, spec.ipTier);
  return {
    name: spec.name, board: spec.board, pot: spec.pot, bet: spec.bet,
    stack: spec.stack, oopTier: spec.oopTier, ipTier: spec.ipTier,
    oopRange: oopRange, ipRange: ipRange,
    dirOop: direction(oopRange, ipRange),
    dirIp: direction(ipRange, oopRange)
  };
}

// Vector CFR+ with alternating updates and linear averaging.
function solveRiver(game, iterations) {
  var nO = game.oopRange.length, nI = game.ipRange.length;
  function zeros(n) { return new Float64Array(n); }
  var regret = {
    oopRoot: [zeros(nO), zeros(nO)], oopCall: [zeros(nO), zeros(nO)],
    ipVsCheck: [zeros(nI), zeros(nI)], ipCall: [zeros(nI), zeros(nI)]
  };
  var sum = {
    oopRoot: [zeros(nO), zeros(nO)], oopCall: [zeros(nO), zeros(nO)],
    ipVsCheck: [zeros(nI), zeros(nI)], ipCall: [zeros(nI), zeros(nI)]
  };
  function probs(reg) {
    var out = new Float64Array(reg[0].length);
    for (var i = 0; i < out.length; i++) {
      var x = Math.max(reg[0][i], 0), y = Math.max(reg[1][i], 0), t = x + y;
      out[i] = t > 0 ? y / t : 0.5;
    }
    return out;
  }
  function update(reg, sumNode, action0, action1, currentProb1, weight) {
    for (var i = 0; i < action0.length; i++) {
      var node = (1 - currentProb1[i]) * action0[i] + currentProb1[i] * action1[i];
      reg[0][i] = Math.max(0, reg[0][i] + action0[i] - node);
      reg[1][i] = Math.max(0, reg[1][i] + action1[i] - node);
      sumNode[0][i] += weight * (1 - currentProb1[i]);
      sumNode[1][i] += weight * currentProb1[i];
    }
  }
  var strat = null;
  for (var it = 1; it <= iterations; it++) {
    strat = {
      oopRoot: probs(regret.oopRoot), oopCall: probs(regret.oopCall),
      ipVsCheck: probs(regret.ipVsCheck), ipCall: probs(regret.ipCall)
    };
    var av = riverActionValues(game, strat);
    update(regret.oopRoot, sum.oopRoot, av.oopCheck, av.oopBet, strat.oopRoot, it);
    update(regret.oopCall, sum.oopCall, av.oopFoldVsBet, av.oopCallVsBet, strat.oopCall,
      it);
    strat.oopRoot = probs(regret.oopRoot);
    strat.oopCall = probs(regret.oopCall);
    av = riverActionValues(game, strat);
    update(regret.ipVsCheck, sum.ipVsCheck, av.ipCheck, av.ipBet, strat.ipVsCheck, it);
    update(regret.ipCall, sum.ipCall, av.ipFoldVsBet, av.ipCallVsBet, strat.ipCall, it);
  }
  function avg(sumNode) {
    var out = new Float64Array(sumNode[0].length);
    for (var i = 0; i < out.length; i++) {
      var t = sumNode[0][i] + sumNode[1][i];
      out[i] = t > 0 ? sumNode[1][i] / t : 0.5;
    }
    return out;
  }
  var average = {
    oopRoot: avg(sum.oopRoot), oopCall: avg(sum.oopCall),
    ipVsCheck: avg(sum.ipVsCheck), ipCall: avg(sum.ipCall)
  };
  var cert = riverExploitability(game, average);
  return { strategy: average, certificate: cert, iterations: iterations };
}

module.exports = {
  mulberry32: mulberry32,
  solveKuhn: solveKuhn, solveAKQ: solveAKQ, solvePolarized: solvePolarized,
  handClasses: handClasses, buildEquityMatrix: buildEquityMatrix,
  solvePushFold: solvePushFold,
  buildRange: buildRange, makeRiverGame: makeRiverGame,
  riverActionValues: riverActionValues, riverExploitability: riverExploitability,
  solveRiver: solveRiver, showdownVector: showdownVector, direction: direction
};
