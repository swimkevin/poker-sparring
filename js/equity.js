if (typeof module !== 'undefined' && module.exports) {
  var __ev = require('./evaluator.js');
  var evaluate7Fast = __ev.evaluate7Fast;
  var __cd = require('./cards.js');
  var rankChar = __cd.rankChar;
}

function _key(c) { return c.r * 10 + c.s; }

function drawRealizationDiscount(hc) {
  return (hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') ? 0.05 : 0;
}

var NEVER_RAISE_MONSTER_PASS = 0.7;

function seededRnd(seed) {
  var a = seed | 0;
  return function () {
    a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function normCdf(z) {
  var t = 1 / (1 + 0.2316419 * Math.abs(z));
  var d = 0.3989423 * Math.exp(-z * z / 2);
  var p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

function cardSeed(cards, extra) {
  var seed = 987654321;
  cards.forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + (extra || 0)) % 2147483647;
  return seed;
}

function estimateEquity(hole, community, opponents, iters, seed) {
  iters = iters || 300;
  opponents = Math.max(1, opponents || 1);
  var rnd = typeof seed === 'number' ? seededRnd(seed) : Math.random;
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var full = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) full.push({ r: r, s: s });

  var boardNeed = 5 - community.length;
  var need = boardNeed + opponents * 2;
  var score = 0;

  for (var i = 0; i < iters; i++) {

    var deck = full.slice();
    for (var d = 0; d < need; d++) {
      var j = d + Math.floor(rnd() * (deck.length - d));
      var t = deck[d]; deck[d] = deck[j]; deck[j] = t;
    }
    var board = community.concat(deck.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(board)).score;
    var win = true, tie = false;
    for (var o = 0; o < opponents; o++) {
      var oh = [deck[boardNeed + o * 2], deck[boardNeed + o * 2 + 1]];
      var os = evaluate7Fast(oh.concat(board)).score;
      if (os > myScore) { win = false; break; }
      if (os === myScore) tie = true;
    }
    if (win) score += tie ? 0.5 : 1;
  }
  return score / iters;
}

function estimateEquityVsRange(hole, maxTier, iters) {
  iters = iters || 300;
  var seed = 987654321;
  hole.forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + maxTier) % 2147483647;
  var rnd = seededRnd(seed);
  var known = {};
  hole.forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });

  var pool = [];
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (holeTier(h) <= maxTier) pool.push(h);
    }
  if (!pool.length) return 0;

  var score = 0;
  for (var k = 0; k < iters; k++) {
    var vh = pool[Math.floor(rnd() * pool.length)];
    var vknown = {};
    vknown[_key(vh[0])] = 1; vknown[_key(vh[1])] = 1;
    hole.forEach(function (c) { vknown[_key(c)] = 1; });
    var deck = [];
    for (var s2 = 0; s2 < 4; s2++)
      for (var r2 = 2; r2 <= 14; r2++)
        if (!vknown[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });

    for (var d = 0; d < 5; d++) {
      var jj = d + Math.floor(rnd() * (deck.length - d));
      var t = deck[d]; deck[d] = deck[jj]; deck[jj] = t;
    }
    var board = deck.slice(0, 5);
    var myScore = evaluate7Fast(hole.concat(board)).score;
    var opScore = evaluate7Fast(vh.concat(board)).score;
    if (myScore > opScore) score += 1;
    else if (myScore === opScore) score += 0.5;
  }
  return score / iters;
}

function fourBetProb(tier, aggression, threeBetTier, villainId) {
  if (villainId === 'amogh') {
    if (tier === 1) return 0.45;
    if (tier === 2) return 0.25 + aggression * 0.4;
    return 0;
  }
  if (tier === 1) return 0.45 + aggression * 0.4;
  if (tier === 2) return 0.25 + aggression * 0.4;
  if (tier <= Math.max(1, threeBetTier - 1)) return 0.3 + aggression * 0.4;
  return 0;
}
function estimateEquityVsFourBetRange(hole, aggression, threeBetTier, villainId) {
  if (!hole || typeof aggression !== 'number' || typeof threeBetTier !== 'number') return null;
  if (villainId === 'nathan' || villainId === 'rohan') return null;
  var seed = 987654321;
  hole.forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + threeBetTier * 17 +
    (villainId ? villainId.length : 0)) % 2147483647;
  var rnd = seededRnd(seed);
  var known = {};
  hole.forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var pool = [], weights = [], wTot = 0;
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      var t = holeTier(h);
      var isPair = h[0].r === h[1].r;
      var p = fourBetProb(t, aggression, threeBetTier, villainId);
      var pUp = fourBetProb(Math.min(6, t + 1), aggression, threeBetTier, villainId);
      var pDown = fourBetProb(Math.max(1, t - 1), aggression, threeBetTier, villainId);
      var w = (t > 2 && !isPair)
        ? 0.86 * p + 0.08 * pUp + 0.06 * pDown
        : 0.94 * p + 0.06 * pDown;
      if (w > 0) { pool.push(h); weights.push(w); wTot += w; }
    }
  if (!pool.length || !(wTot > 0)) return null;
  var score = 0, iters = 4000;
  for (var k = 0; k < iters; k++) {
    var pick = rnd() * wTot, idx = 0;
    while (idx < weights.length - 1 && pick > weights[idx]) { pick -= weights[idx]; idx++; }
    var vh = pool[idx];
    var vknown = {};
    vknown[_key(vh[0])] = 1; vknown[_key(vh[1])] = 1;
    hole.forEach(function (c) { vknown[_key(c)] = 1; });
    var deck = [];
    for (var s2 = 0; s2 < 4; s2++)
      for (var r2 = 2; r2 <= 14; r2++)
        if (!vknown[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
    for (var d = 0; d < 5; d++) {
      var jj = d + Math.floor(rnd() * (deck.length - d));
      var tmp = deck[d]; deck[d] = deck[jj]; deck[jj] = tmp;
    }
    var board = deck.slice(0, 5);
    var myScore = evaluate7Fast(hole.concat(board)).score;
    var opScore = evaluate7Fast(vh.concat(board)).score;
    if (myScore > opScore) score += 1;
    else if (myScore === opScore) score += 0.5;
  }
  return score / iters;
}

function weightedPreflopEq(hole, probFn, seedExtra) {
  var seed = 987654321;
  hole.forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + seedExtra) % 2147483647;
  var rnd = seededRnd(seed);
  var known = {};
  hole.forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var pool = [], weights = [], wTot = 0;
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      var t = holeTier(h);
      var isPair = h[0].r === h[1].r;
      var p = probFn(t);
      var pUp = probFn(Math.min(6, t + 1));
      var pDown = probFn(Math.max(1, t - 1));
      var w = (t > 2 && !isPair)
        ? 0.86 * p + 0.08 * pUp + 0.06 * pDown
        : 0.94 * p + 0.06 * pDown;
      if (w > 0) { pool.push(h); weights.push(w); wTot += w; }
    }
  if (!pool.length || !(wTot > 0)) return null;
  var score = 0, iters = 4000;
  for (var k = 0; k < iters; k++) {
    var pick = rnd() * wTot, idx = 0;
    while (idx < weights.length - 1 && pick > weights[idx]) { pick -= weights[idx]; idx++; }
    var vh = pool[idx];
    var vknown = {};
    vknown[_key(vh[0])] = 1; vknown[_key(vh[1])] = 1;
    hole.forEach(function (c) { vknown[_key(c)] = 1; });
    var deck = [];
    for (var s2 = 0; s2 < 4; s2++)
      for (var r2 = 2; r2 <= 14; r2++)
        if (!vknown[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
    for (var d = 0; d < 5; d++) {
      var jj = d + Math.floor(rnd() * (deck.length - d));
      var tmp = deck[d]; deck[d] = deck[jj]; deck[jj] = tmp;
    }
    var board = deck.slice(0, 5);
    var myScore = evaluate7Fast(hole.concat(board)).score;
    var opScore = evaluate7Fast(vh.concat(board)).score;
    if (myScore > opScore) score += 1;
    else if (myScore === opScore) score += 0.5;
  }
  return score / iters;
}
function threeBetProb(tier, aggression, threeBetTier, villainId) {
  if (villainId === 'nathan' || villainId === 'rohan') return 0;
  if (villainId === 'amogh' && tier <= 1) return 0.45;
  if (tier > threeBetTier) return 0;
  var p = 0.15 + aggression * 0.35 + (tier <= 1 ? 0.35 : 0);
  if (tier === 3) p *= 0.7;
  else if (tier === 4) p *= 0.45;
  else if (tier >= 5) p *= 0.25;
  if (villainId === 'lag' && tier >= 3) p *= 0.2;
  return p;
}
function estimateEquityVsThreeBetRange(hole, aggression, threeBetTier, villainId) {
  if (!hole || typeof aggression !== 'number' || typeof threeBetTier !== 'number') return null;
  if (villainId === 'nathan' || villainId === 'rohan') return null;
  return weightedPreflopEq(hole, function (t) {
    return threeBetProb(t, aggression, threeBetTier, villainId);
  }, 422000 + Math.round(aggression * 1000) + threeBetTier * 17 +
    (villainId ? villainId.length : 0));
}
function openProb(tier, openTier, limp, villainId) {
  if (villainId === 'amogh' && tier <= 1) return 0.45;
  if (tier > openTier) return 0;
  var topP = 1;
  if (tier === openTier && openTier >= 5) topP = openTier === 6 ? 0.3 : 0.55;
  return topP * (1 - (limp || 0));
}
function estimateEquityVsOpenRange(hole, openTier, openTierLate, limp, villainId, late, limpers) {
  if (!hole || typeof openTier !== 'number') return null;
  var tier = late && typeof openTierLate === 'number' ? openTierLate : openTier;
  return weightedPreflopEq(hole, function (t) {
    if (villainId === 'lag' && limpers > 0) return t <= 4 ? 0.85 : 0;
    return openProb(t, tier, limp, villainId);
  }, 423000 + tier * 17 + Math.round((limp || 0) * 100) + (late ? 1 : 0) +
    (limpers || 0) * 131 + (villainId ? villainId.length : 0));
}
function estimateEquityVsPushRange(hole, pushTier) {
  if (!hole || typeof pushTier !== 'number') return null;
  return weightedPreflopEq(hole, function (t) {
    return t <= pushTier ? 1 : 0;
  }, 426000 + pushTier * 17);
}
function coldCallProb(tier, isPair, suited, aggression, callTier, threeBetTier, villainId, pos, need, openBB, sd) {
  if (villainId === 'amogh' && tier <= 1) return 0;
  var pre = 0, rest = 1;
  if (villainId === 'lag' && tier >= 3 && openBB < 7) { pre = 0.8; rest = 0.2; }
  var p3 = 0;
  if (villainId !== 'nathan' && villainId !== 'rohan' && tier <= threeBetTier) {
    p3 = 0.15 + aggression * 0.35 + (tier <= 1 ? 0.35 : 0);
    if (tier === 3) p3 *= 0.7;
    else if (tier === 4) p3 *= 0.45;
    else if (tier >= 5) p3 *= 0.25;
  }
  var alive = rest * (1 - p3);
  if (tier <= 1 || isPair) return pre + alive;
  var callLine = Math.max(1, callTier + (pos >= 0.75 ? 1 : 0) - (pos >= 0.3 && pos < 0.55 ? 1 : 0));
  var called = pre;
  if (tier === 3 && need < 0.45) {
    var contP = Math.min(0.95, (callTier >= 3 ? 0.85 : 0.55) + (pos >= 0.75 ? 0.1 : 0));
    called += alive * contP;
    alive *= (1 - contP);
  }
  if (sd > 0.3 && suited && tier <= callLine + 1 && need < 0.42 && pos >= 0.3) {
    called += alive * 0.6;
    alive *= 0.4;
  }
  if (tier <= callLine) {
    var pLine = (need < 0.33 || tier <= 2) ? 1 : callTier / 12;
    called += alive * pLine;
    alive *= (1 - pLine);
  }
  if (openBB <= 2.5 && tier <= callLine + 1 && need < 0.42) {
    var pSmall = tier <= callLine ? 1 : 0.5;
    called += alive * pSmall;
    alive *= (1 - pSmall);
  }
  if (need < 0.12 && tier <= 5) called += alive;
  return called;
}
function weightedPreflopEqMulti(hole, probFns, seedExtra) {
  var seed = 987654321;
  hole.forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + seedExtra) % 2147483647;
  var rnd = seededRnd(seed);
  var known = {};
  hole.forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var pools = probFns.map(function (probFn) {
    var pool = [], weights = [], wTot = 0;
    for (var i = 0; i < rest.length; i++)
      for (var j = i + 1; j < rest.length; j++) {
        var h = [rest[i], rest[j]];
        var t = holeTier(h);
        var isPair = h[0].r === h[1].r;
        var suited = h[0].s === h[1].s;
        var p = probFn(t, isPair, suited);
        var pUp = probFn(Math.min(6, t + 1), isPair, suited);
        var pDown = probFn(Math.max(1, t - 1), isPair, suited);
        var w = (t > 2 && !isPair)
          ? 0.86 * p + 0.08 * pUp + 0.06 * pDown
          : 0.86 * p + 0.14 * pDown;
        if (w > 0) { pool.push(h); weights.push(w); wTot += w; }
      }
    return { pool: pool, weights: weights, wTot: wTot };
  });
  for (var q = 0; q < pools.length; q++)
    if (!pools[q].pool.length || !(pools[q].wTot > 0)) return null;
  var score = 0, used = 0, iters = 4000;
  for (var k = 0; k < iters; k++) {
    var picked = {}, hands = [], okHand = true;
    for (var o = 0; o < pools.length; o++) {
      var P = pools[o], vh = null;
      for (var tr = 0; tr < 80 && !vh; tr++) {
        var pick = rnd() * P.wTot, idx = 0;
        while (idx < P.weights.length - 1 && pick > P.weights[idx]) { pick -= P.weights[idx]; idx++; }
        var cand = P.pool[idx];
        if (!picked[_key(cand[0])] && !picked[_key(cand[1])]) vh = cand;
      }
      if (!vh) { okHand = false; break; }
      picked[_key(vh[0])] = 1;
      picked[_key(vh[1])] = 1;
      hands.push(vh);
    }
    if (!okHand) continue;
    var vknown = {};
    Object.keys(picked).forEach(function (kk) { vknown[kk] = 1; });
    hole.forEach(function (c) { vknown[_key(c)] = 1; });
    var deck = [];
    for (var s2 = 0; s2 < 4; s2++)
      for (var r2 = 2; r2 <= 14; r2++)
        if (!vknown[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
    for (var d = 0; d < 5; d++) {
      var jj = d + Math.floor(rnd() * (deck.length - d));
      var tmp = deck[d]; deck[d] = deck[jj]; deck[jj] = tmp;
    }
    var board = deck.slice(0, 5);
    var myScore = evaluate7Fast(hole.concat(board)).score;
    var best = true, strict = true;
    hands.forEach(function (hh) {
      var os = evaluate7Fast(hh.concat(board)).score;
      if (os > myScore) { best = false; strict = false; }
      else if (os === myScore) strict = false;
    });
    if (strict) score += 1;
    else if (best) score += 0.5;
    used++;
  }
  return used ? score / used : null;
}
function coldCallBigProb(tier, isPair, suited, aggression, callTier, threeBetTier, stubborn, need, pos, sd) {
  if (tier <= 2) {
    var fourP = (tier <= 1 ? 0.45 : 0.25) + aggression * 0.4;
    return 1 - Math.min(1, fourP);
  }
  var raiseP = tier <= Math.max(1, threeBetTier - 1) ? 0.3 + aggression * 0.4 : 0;
  var noCall = 1;
  if (tier <= callTier) noCall *= 1 - (need < 0.30 ? 1 : stubborn * 0.5);
  if (tier <= 3 && need < 0.45) noCall *= 1 - (need < 0.35 ? 0.9 : 0.45);
  if (isPair && need < 0.30) noCall = 0;
  if ((isPair || suited) && callTier >= 4 && tier <= 4 && sd > 0.15 &&
      need < 0.42 && pos >= 0.5) noCall *= 0.5;
  return (1 - Math.min(1, raiseP)) * (1 - noCall);
}
function limpProb(tier, openTier, callTier, limp, pos, nJustCalled, villainId) {
  if (villainId === 'amogh' && tier <= 1) return 0;
  var limpP2 = 0;
  if (tier <= callTier + 1) {
    if (tier === 6) {
      limpP2 = 0.05 + 0.1 * (limp || 0) + (pos >= 0.75 ? 0.05 : 0);
    } else {
      limpP2 = 0.3 + 0.45 * (limp || 0) + (pos >= 0.75 ? 0.2 : 0) -
        0.06 * (tier - openTier) + (nJustCalled > 0 ? 0.15 : 0);
      limpP2 = Math.max(0.05, Math.min(0.9, limpP2));
    }
  }
  var base;
  if (tier <= openTier) {
    var topP = 1;
    if (tier === openTier && openTier >= 5) topP = openTier === 6 ? 0.3 : 0.55;
    base = topP * (limp || 0) + (1 - topP) * limpP2;
  } else {
    base = limpP2;
  }
  if (villainId === 'lag' && tier <= 4 && nJustCalled > 0) base *= 0.15;
  return base;
}
function preflopRangeProbFn(desc) {
  if (!desc || !desc.kind) return null;
  if (desc.kind === 'open') {
    if (typeof desc.openTier !== 'number') return null;
    var tier = desc.late && typeof desc.openTierLate === 'number' ? desc.openTierLate : desc.openTier;
    return function (t) {
      if (desc.villainId === 'lag' && desc.nJustCalled > 0) return t <= 4 ? 0.85 : 0;
      return openProb(t, tier, desc.limp, desc.villainId);
    };
  }
  if (desc.kind === 'call') {
    if (typeof desc.aggression !== 'number' || typeof desc.callTier !== 'number' ||
        typeof desc.threeBetTier !== 'number') return null;
    return function (t, isPair, suited) {
      return coldCallProb(t, isPair, suited, desc.aggression, desc.callTier,
        desc.threeBetTier, desc.villainId, desc.pos, desc.need, desc.openBB, desc.sd);
    };
  }
  if (desc.kind === 'limpCall') {
    if (typeof desc.aggression !== 'number' || typeof desc.callTier !== 'number' ||
        typeof desc.threeBetTier !== 'number' || typeof desc.openTier !== 'number') return null;
    return function (t, isPair, suited) {
      return limpProb(t, desc.openTier, desc.callTier, desc.limp, desc.pos,
        desc.nJustCalled || 0, desc.villainId) *
        coldCallProb(t, isPair, suited, desc.aggression, desc.callTier,
          desc.threeBetTier, desc.villainId, desc.pos, desc.need, desc.openBB, desc.sd);
    };
  }
  if (desc.kind === 'callBig') {
    if (typeof desc.aggression !== 'number' || typeof desc.callTier !== 'number' ||
        typeof desc.threeBetTier !== 'number') return null;
    return function (t, isPair, suited) {
      return coldCallBigProb(t, isPair, suited, desc.aggression, desc.callTier,
        desc.threeBetTier, typeof desc.stubborn === 'number' ? desc.stubborn : 0.5,
        desc.need, desc.pos, desc.sd);
    };
  }
  if (desc.kind === 'callCall') {
    if (typeof desc.aggression !== 'number' || typeof desc.callTier !== 'number' ||
        typeof desc.threeBetTier !== 'number') return null;
    return function (t, isPair, suited) {
      var p = 1;
      if (desc.limpStage) p *= limpProb(t, desc.limpStage.openTier, desc.callTier,
        desc.limpStage.limp, desc.pos, desc.limpStage.nJustCalled || 0, desc.villainId);
      if (desc.callStage) p *= coldCallProb(t, isPair, suited, desc.aggression,
        desc.callTier, desc.threeBetTier, desc.villainId, desc.pos,
        desc.callStage.need, desc.callStage.openBB, desc.callStage.sd);
      (desc.bigStages || []).forEach(function (bs) {
        p *= coldCallBigProb(t, isPair, suited, desc.aggression, desc.callTier,
          desc.threeBetTier, typeof desc.stubborn === 'number' ? desc.stubborn : 0.5,
          bs.need, desc.pos, bs.sd);
      });
      return p;
    };
  }
  if (desc.kind === 'threeBet') {
    if (typeof desc.aggression !== 'number' || typeof desc.threeBetTier !== 'number') return null;
    return function (t) {
      return threeBetProb(t, desc.aggression, desc.threeBetTier, desc.villainId);
    };
  }
  if (desc.kind === 'fourBet') {
    if (typeof desc.aggression !== 'number' || typeof desc.threeBetTier !== 'number') return null;
    return function (t) {
      return fourBetProb(t, desc.aggression, desc.threeBetTier, desc.villainId);
    };
  }
  return null;
}
function estimateEquityVsPreflopRanges(hole, descs, seedExtra) {
  if (!hole || !descs || !descs.length) return null;
  var probFns = [];
  for (var i = 0; i < descs.length; i++) {
    var fn = preflopRangeProbFn(descs[i]);
    if (!fn) return null;
    probFns.push(fn);
  }
  return weightedPreflopEqMulti(hole, probFns, seedExtra || 428000);
}
function reshoveContinueParts(desc, tier, isPair, suited, need, sd) {
  if (desc.shortStack) {
    var contShort = tier <= (desc.callPushTier || 3) ? 1 :
      (need < 0.16 && tier <= 5 ? 1 : 0);
    return { pRaise: tier <= (desc.callPushTier || 3) ? 1 : 0,
      pCall: contShort - (tier <= (desc.callPushTier || 3) ? 1 : 0) };
  }
  if (desc.villainId === 'amogh' && tier <= 1) return { pRaise: 0.85, pCall: 0.15 };
  var pRaise = tier <= 2
    ? Math.min(1, (tier <= 1 ? 0.45 : 0.25) + desc.aggression * 0.4)
    : tier <= Math.max(1, desc.threeBetTier - 1)
    ? Math.min(1, 0.3 + desc.aggression * 0.4) : 0;
  var pCall = coldCallBigProb(tier, isPair, suited, desc.aggression, desc.callTier,
    desc.threeBetTier, typeof desc.stubborn === 'number' ? desc.stubborn : 0.5,
    need, desc.pos, sd);
  return { pRaise: pRaise, pCall: Math.max(0, Math.min(1 - pRaise, pCall)) };
}
function estimateReshoveEV(hole, opener, caller, opts) {
  if (!hole || !opener || !opts) return null;
  var heroTotal = opts.heroTotal, heroBet = opts.heroBet || 0;
  var potNow = opts.potNow, openBet = opts.openBet;
  if (!(heroTotal > openBet) || !(potNow > 0)) return null;
  var heroAdd = heroTotal - heroBet;
  var callerBet = caller ? (opts.callerBet || openBet) : 0;
  var toCallO = heroTotal - openBet;
  var toCallC = heroTotal - callerBet;
  var dead = potNow - openBet - callerBet - heroBet;
  var fourBetTo = heroTotal * 2.3;
  var needO = toCallO / (potNow + heroAdd + toCallO);
  var needCfold = toCallC / (potNow + heroAdd + toCallC);
  var needCcall = toCallC / (potNow + heroAdd + toCallO + toCallC);
  var needC4 = (fourBetTo - callerBet) /
    (potNow + heroAdd + (fourBetTo - openBet) + (fourBetTo - callerBet));
  var seed = 437000 + Math.round(heroTotal) + Math.round(potNow);
  hole.forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  var rnd = seededRnd(seed);
  var known = {};
  hole.forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  function poolFor(desc) {
    var fn = preflopRangeProbFn(desc.rangeDesc);
    if (!fn) return null;
    var pool = [], weights = [], wTot = 0;
    for (var i = 0; i < rest.length; i++)
      for (var j = i + 1; j < rest.length; j++) {
        var h = [rest[i], rest[j]];
        var t = holeTier(h);
        var isPair = h[0].r === h[1].r;
        var suited = h[0].s === h[1].s;
        var p = fn(t, isPair, suited);
        var pUp = fn(Math.min(6, t + 1), isPair, suited);
        var pDown = fn(Math.max(1, t - 1), isPair, suited);
        var w = (t > 2 && !isPair)
          ? 0.86 * p + 0.08 * pUp + 0.06 * pDown
          : 0.86 * p + 0.14 * pDown;
        if (w > 0) { pool.push(h); weights.push(w); wTot += w; }
      }
    return pool.length && wTot > 0 ? { pool: pool, weights: weights, wTot: wTot } : null;
  }
  var poolO = poolFor(opener);
  var poolC = caller ? poolFor(caller) : null;
  if (!poolO || (caller && !poolC)) return null;
  function pick(P, used) {
    for (var tr = 0; tr < 80; tr++) {
      var pickW = rnd() * P.wTot, idx = 0;
      while (idx < P.weights.length - 1 && pickW > P.weights[idx]) {
        pickW -= P.weights[idx]; idx++;
      }
      var cand = P.pool[idx];
      if (!used[_key(cand[0])] && !used[_key(cand[1])]) return cand;
    }
    return null;
  }
  var ev = 0, pBothFold = 0, usedN = 0, iters = 4000;
  for (var k = 0; k < iters; k++) {
    var used = {};
    hole.forEach(function (c) { used[_key(c)] = 1; });
    var hO = pick(poolO, used);
    if (!hO) continue;
    hO.forEach(function (c) { used[_key(c)] = 1; });
    var hC = caller ? pick(poolC, used) : null;
    if (caller && !hC) continue;
    if (hC) hC.forEach(function (c) { used[_key(c)] = 1; });
    var deck = rest.filter(function (c) { return !used[_key(c)]; });
    for (var d = 0; d < 5; d++) {
      var jj = d + Math.floor(rnd() * (deck.length - d));
      var tmp = deck[d]; deck[d] = deck[jj]; deck[jj] = tmp;
    }
    var board = deck.slice(0, 5);
    var my = evaluate7Fast(hole.concat(board)).score;
    var sO = evaluate7Fast(hO.concat(board)).score;
    var shareO = my > sO ? 1 : my === sO ? 0.5 : 0;
    var partsO = reshoveContinueParts(opener, holeTier(hO),
      hO[0].r === hO[1].r, hO[0].s === hO[1].s, needO, opts.sdOpener || 0);
    var pfO = Math.max(0, 1 - partsO.pRaise - partsO.pCall);
    var sample = 0, foldShare = pfO;
    if (!caller) {
      sample += pfO * potNow;
      sample += partsO.pCall * (-heroAdd + shareO * (potNow + heroAdd + toCallO));
      sample += partsO.pRaise * (-heroAdd + shareO * (dead + 2 * heroTotal));
    } else {
      var sC = evaluate7Fast(hC.concat(board)).score;
      var shareC = my > sC ? 1 : my === sC ? 0.5 : 0;
      var share3 = (my > sO && my > sC) ? 1 : (my >= sO && my >= sC) ? 0.5 : 0;
      var tC = holeTier(hC), pairC = hC[0].r === hC[1].r, suitC = hC[0].s === hC[1].s;
      var pcCfold = reshoveContinueParts(caller, tC, pairC, suitC, needCfold, opts.sdCaller || 0);
      var pcCcall = reshoveContinueParts(caller, tC, pairC, suitC, needCcall, opts.sdCaller || 0);
      var pcC4 = reshoveContinueParts(caller, tC, pairC, suitC, needC4, opts.sdCaller || 0);
      var contCfold = pcCfold.pRaise + pcCfold.pCall;
      var contCcall = pcCcall.pRaise + pcCcall.pCall;
      var contC4 = pcC4.pRaise + pcC4.pCall;
      sample += pfO * (1 - contCfold) * potNow;
      sample += pfO * contCfold * (-heroAdd + shareC * (potNow + heroAdd + toCallC));
      sample += partsO.pCall * (1 - contCcall) *
        (-heroAdd + shareO * (potNow + heroAdd + toCallO));
      sample += partsO.pCall * contCcall *
        (-heroAdd + share3 * (potNow + heroAdd + toCallO + toCallC));
      sample += partsO.pRaise * (1 - contC4) *
        (-heroAdd + shareO * (dead + 2 * heroTotal));
      sample += partsO.pRaise * contC4 *
        (-heroAdd + share3 * (dead + 3 * heroTotal));
      foldShare = pfO * (1 - contCfold);
    }
    ev += sample;
    pBothFold += foldShare;
    usedN++;
  }
  if (!usedN) return null;
  return { ev: ev / usedN, pBothFold: pBothFold / usedN };
}
function estimateEquityVsOpenAndCallers(hole, opener, callers) {
  if (!hole || !opener || typeof opener.openTier !== 'number' || !callers || !callers.length) return null;
  var tier = opener.late && typeof opener.openTierLate === 'number' ? opener.openTierLate : opener.openTier;
  var descs = [{
    kind: 'open', openTier: opener.openTier, openTierLate: opener.openTierLate,
    limp: opener.limp, villainId: opener.villainId, late: opener.late,
    nJustCalled: opener.nJustCalled
  }];
  var seedExtra = 427000 + tier * 17 + (opener.late ? 1 : 0);
  for (var i = 0; i < callers.length; i++) {
    var ca = callers[i];
    if (typeof ca.aggression !== 'number' || typeof ca.callTier !== 'number' ||
        typeof ca.threeBetTier !== 'number') return null;
    seedExtra += (i + 1) * (ca.callTier * 131 + Math.round(ca.pos * 100) +
      (ca.villainId ? ca.villainId.length : 0));
    descs.push(ca.kind === 'limpCall' ? {
      kind: 'limpCall', aggression: ca.aggression, callTier: ca.callTier,
      threeBetTier: ca.threeBetTier, openTier: ca.openTier, limp: ca.limp,
      nJustCalled: ca.nJustCalled, villainId: ca.villainId, pos: ca.pos,
      need: ca.need, openBB: ca.openBB, sd: ca.sd
    } : {
      kind: 'call', aggression: ca.aggression, callTier: ca.callTier,
      threeBetTier: ca.threeBetTier, villainId: ca.villainId, pos: ca.pos,
      need: ca.need, openBB: ca.openBB, sd: ca.sd
    });
  }
  return estimateEquityVsPreflopRanges(hole, descs, seedExtra);
}
function estimateEquityVsBoardClass(hole, community, iters, wantMade) {
  iters = iters || 150;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + (wantMade ? 1 : 0)) % 2147483647;
  var rnd = seededRnd(seed);
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      var made = evaluate7Fast(h.concat(community)).cat >= 1;
      if (made === wantMade) pool.push(h);
    }
  if (!pool.length) return null;
  var boardNeed = 5 - community.length;
  var score = 0;
  for (var k = 0; k < iters; k++) {
    var vh = pool[Math.floor(rnd() * pool.length)];
    var vknown = {};
    vknown[_key(vh[0])] = 1; vknown[_key(vh[1])] = 1;
    hole.concat(community).forEach(function (c) { vknown[_key(c)] = 1; });
    var deck = [];
    for (var s2 = 0; s2 < 4; s2++)
      for (var r2 = 2; r2 <= 14; r2++)
        if (!vknown[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
    for (var d = 0; d < boardNeed; d++) {
      var jj = d + Math.floor(rnd() * (deck.length - d));
      var tmp = deck[d]; deck[d] = deck[jj]; deck[jj] = tmp;
    }
    var board = community.concat(deck.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(board)).score;
    var opScore = evaluate7Fast(vh.concat(board)).score;
    if (myScore > opScore) score += 1;
    else if (myScore === opScore) score += 0.5;
  }
  return score / iters;
}
function estimateEquityVsMadeRange(hole, community, iters) {
  return estimateEquityVsBoardClass(hole, community, iters, true);
}
function pairRankOf(hole, community) {
  if (hole[0].r === hole[1].r) return hole[0].r;
  var ranks = {};
  community.forEach(function (c) { ranks[c.r] = 1; });
  if (ranks[hole[0].r]) return hole[0].r;
  if (ranks[hole[1].r]) return hole[1].r;
  return 0;
}
function estimateEquityVsMadePairPlus(hole, community, iters) {
  iters = iters || 150;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  var rnd = seededRnd(seed);
  var heroPair = pairRankOf(hole, community);
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      var ev = evaluate7Fast(h.concat(community));
      if (ev.cat < 1) continue;
      if (ev.cat === 1 && heroPair > 0 && pairRankOf(h, community) < heroPair) continue;
      pool.push(h);
    }
  if (!pool.length) return null;
  var boardNeed = 5 - community.length;
  var score = 0;
  for (var k = 0; k < iters; k++) {
    var vh = pool[Math.floor(rnd() * pool.length)];
    var vknown = {};
    vknown[_key(vh[0])] = 1; vknown[_key(vh[1])] = 1;
    hole.concat(community).forEach(function (c) { vknown[_key(c)] = 1; });
    var deck = [];
    for (var s2 = 0; s2 < 4; s2++)
      for (var r2 = 2; r2 <= 14; r2++)
        if (!vknown[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
    for (var d = 0; d < boardNeed; d++) {
      var jj = d + Math.floor(rnd() * (deck.length - d));
      var tmp = deck[d]; deck[d] = deck[jj]; deck[jj] = tmp;
    }
    var board = community.concat(deck.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(board)).score;
    var opScore = evaluate7Fast(vh.concat(board)).score;
    if (myScore > opScore) score += 1;
    else if (myScore === opScore) score += 0.5;
  }
  return score / iters;
}
function leadBetProbGeneric(holding, ms, eq1, community, aggression, bluff, nOpp, bluffThrough) {
  var river = community.length === 5;
  var betLine = 0.62 - aggression * 0.22 + (river ? 0.04 : 0);
  var bluffP = bluff * ((nOpp || 1) === 1 ? 0.22 + bluff * 0.25 : 0.10) * (river ? 1 : 0.55);
  var gated = typeof bluffThrough === 'number';
  if (ms > 0.74) return gated ? NEVER_RAISE_MONSTER_PASS : 1;
  if (ms >= 0.55) return normCdf((eq1 - betLine) / 0.043) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1);
  var d = detectDraws(holding, community);
  if (d.flushDraw || d.oesd) return (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1);
  if (d.gutshot) return (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1);
  if (ms >= 0.40) {
    var ph = normCdf((eq1 - betLine) / 0.043);
    return gated ? (1 - ph) * bluffP * bluffThrough : ph * (0.45 + aggression * 0.25) + (1 - ph) * bluffP;
  }
  return gated ? bluffP * bluffThrough : bluffP;
}
function leadBetSizeProbGeneric(holding, ms, eq1, community, aggression, bluff, nOpp, bluffThrough, friendly, size) {
  function sliceProb(frac) {
    var f = friendly ? Math.min(1.2, frac * 1.25) : frac;
    var pSmall = Math.max(0, Math.min(1, (0.7 / f - 0.85) / 0.3));
    var pNotOver = Math.max(0, Math.min(1, (1.0 / f - 0.85) / 0.3));
    if (size === 'small') return pSmall;
    if (size === 'big') return Math.max(0, pNotOver - pSmall);
    return 1 - pNotOver;
  }
  function rangeProb(lo, hi) {
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += sliceProb(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  if (ms > 0.74) return sliceProb(0.65 + aggression * 0.25);
  if (ms >= 0.55) return sliceProb(0.5 + aggression * 0.25);
  var d = detectDraws(holding, community);
  if (d.flushDraw || d.oesd || d.gutshot) return rangeProb(0.55, 0.75);
  if (ms >= 0.40) {
    var river = community.length === 5;
    var betLine = 0.62 - aggression * 0.22 + (river ? 0.04 : 0);
    var bluffP = bluff * ((nOpp || 1) === 1 ? 0.22 + bluff * 0.25 : 0.10) * (river ? 1 : 0.55);
    var ph = normCdf((eq1 - betLine) / 0.043);
    var gated = typeof bluffThrough === 'number';
    var pWeak = gated ? 0 : ph * (0.45 + aggression * 0.25);
    var pBluff = (1 - ph) * bluffP * (gated ? bluffThrough : 1);
    if (!(pWeak + pBluff > 0)) return 0;
    return (pWeak * rangeProb(0.4, 0.6) + pBluff * sliceProb(0.65)) / (pWeak + pBluff);
  }
  return sliceProb(0.65);
}
var _priorFactorCache = {};
var _priorFactorCacheSize = 0;
function priorLeadBetFactor(holding, community, priorBets, aggression, bluff, nOpp, bluffThrough) {
  if (!priorBets || !priorBets.length) return 1;
  var cacheKey = community.map(_key).join(',') + '|' +
    priorBets.map(function (p) { return typeof p === 'number' ? 'bet:' + p : p.a + ':' + p.n + ':' + (p.size || '') + ':' + (p.friendly ? 'f' : ''); }).join(',') + '|' +
    aggression + '|' + bluff + '|' + (nOpp || 1) + '|' +
    (typeof bluffThrough === 'number' ? bluffThrough : 'x') + '|' +
    holding.map(_key).join(',');
  var cached = _priorFactorCache[cacheKey];
  if (typeof cached === 'number') return cached;
  var factor = 1;
  for (var pi = 0; pi < priorBets.length; pi++) {
    var prior = priorBets[pi];
    var nCards = typeof prior === 'number' ? prior : prior.n;
    if (!(nCards >= 3 && nCards < community.length)) continue;
    var boardPrior = community.slice(0, nCards);
    var msPrior = madeStrength(holding, boardPrior);
    var eqPrior = estimateEquity(holding, boardPrior, Math.min(3, nOpp || 1), 400,
      cardSeed(holding.concat(boardPrior), 438000 + nCards * 977 + Math.min(3, nOpp || 1)));
    var pBetPrior = leadBetProbGeneric(holding, msPrior, eqPrior, boardPrior, aggression, bluff, nOpp, bluffThrough);
    if (typeof prior !== 'number' && prior.a === 'check') factor *= 1 - pBetPrior;
    else if (typeof prior !== 'number' && prior.size)
      factor *= pBetPrior * leadBetSizeProbGeneric(holding, msPrior, eqPrior, boardPrior,
        aggression, bluff, nOpp, bluffThrough, !!prior.friendly, prior.size);
    else factor *= pBetPrior;
    if (factor <= 0) break;
  }
  if (_priorFactorCacheSize > 40000) { _priorFactorCache = {}; _priorFactorCacheSize = 0; }
  _priorFactorCache[cacheKey] = factor;
  _priorFactorCacheSize++;
  return factor;
}
function priorLeadBetFactorCustom(holding, community, priorBets, villainId, aggression, bluff, nOpp) {
  if (!priorBets || !priorBets.length) return 1;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return 1;
  var cacheKey = 'custom|' + villainId + '|' + community.map(_key).join(',') + '|' +
    priorBets.map(function (p) { return typeof p === 'number' ? 'bet:' + p : p.a + ':' + p.n; }).join(',') + '|' +
    aggression + '|' + bluff + '|' + (nOpp || 1) + '|' +
    holding.map(_key).join(',');
  var cached = _priorFactorCache[cacheKey];
  if (typeof cached === 'number') return cached;
  var factor = 1;
  for (var pi = 0; pi < priorBets.length; pi++) {
    var prior = priorBets[pi];
    var nCards = typeof prior === 'number' ? prior : prior.n;
    if (!(nCards >= 3 && nCards < community.length)) continue;
    var boardPrior = community.slice(0, nCards);
    var msPrior = madeStrength(holding, boardPrior);
    var eqPrior = estimateEquity(holding, boardPrior, Math.min(3, nOpp || 1), 400,
      cardSeed(holding.concat(boardPrior), 441000 + nCards * 977 + Math.min(3, nOpp || 1)));
    var pBetPrior = customBetProb(villainId, holding, msPrior, eqPrior, boardPrior,
      aggression, bluff, false, (nOpp || 1) > 1);
    factor *= typeof prior !== 'number' && prior.a === 'check' ? 1 - pBetPrior : pBetPrior;
    if (factor <= 0) break;
  }
  if (_priorFactorCacheSize > 40000) { _priorFactorCache = {}; _priorFactorCacheSize = 0; }
  _priorFactorCache[cacheKey] = factor;
  _priorFactorCacheSize++;
  return factor;
}
function estimateEquityVsBettingRange(hole, community, aggression, bluff, nOpp, bluffThrough, priorBets) {
  if (!hole || !community || community.length !== 5) return null;
  if (nOpp !== 1) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var betLine = 0.62 - aggression * 0.22 + 0.04;
  var bluffP = bluff * (0.22 + bluff * 0.25);
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
          keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      tot++;
      if (scores[a] > scores[b]) sc += 1;
      else if (scores[a] === scores[b]) sc += 0.5;
    }
    var eq1 = tot ? sc / tot : 0;
    var p = 0;
    if (mss[a] > 0.74) p = gated ? NEVER_RAISE_MONSTER_PASS : 1;
    else if (mss[a] >= 0.55) p = normCdf((eq1 - betLine) / 0.043) * (gated ? (mss[a] > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1);
    else if (mss[a] >= 0.40 && mss[a] < 0.55) { var ph = normCdf((eq1 - betLine) / 0.043); p = gated ? (1 - ph) * bluffP * bluffThrough : ph * (0.45 + aggression * 0.25) + (1 - ph) * bluffP; }
    else if (mss[a] < 0.55) p = gated ? bluffP * bluffThrough : bluffP;
    if (p <= 0) continue;
    p *= priorLeadBetFactor(pool[a], community, priorBets, aggression, bluff, 1, bluffThrough);
    if (p <= 0) continue;
    wTot += p;
    if (myScore > scores[a]) wEq += p;
    else if (myScore === scores[a]) wEq += p * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeBig(hole, community, aggression, bluff, friendly, bluffThrough, priorBets) {
  if (!hole || !community || community.length !== 5) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var betLine = 0.62 - aggression * 0.22 + 0.04;
  var bluffP = bluff * (0.22 + bluff * 0.25);
  var myScore = evaluate7Fast(hole.concat(community)).score;
  function bigProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 0.7 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function bigProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return bigProbRaw(frac);
  }
  function bigProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += bigProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var bigValue = bigProb(0.65 + aggression * 0.25);
  var bigMid = bigProb(0.5 + aggression * 0.25);
  var bigWeak = bigProbRange(0.4, 0.6);
  var bigBluff = bigProb(0.65);
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
          keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      tot++;
      if (scores[a] > scores[b]) sc += 1;
      else if (scores[a] === scores[b]) sc += 0.5;
    }
    var eq1 = tot ? sc / tot : 0;
    var p = 0, pBig = 0;
    if (mss[a] > 0.74) { p = gated ? NEVER_RAISE_MONSTER_PASS : 1; pBig = bigValue; }
    else if (mss[a] >= 0.55) { p = normCdf((eq1 - betLine) / 0.043) * (gated ? (mss[a] > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pBig = bigMid; }
    else if (mss[a] >= 0.40 && mss[a] < 0.55) {
      var ph = normCdf((eq1 - betLine) / 0.043);
      var pWeak = ph * (0.45 + aggression * 0.25);
      var pBluff = (1 - ph) * bluffP;
      if (gated) { pWeak = 0; pBluff = pBluff * bluffThrough; }
      p = pWeak + pBluff;
      pBig = p > 0 ? (pWeak * bigWeak + pBluff * bigBluff) / p : 0;
    }
    else if (mss[a] < 0.55) { p = gated ? bluffP * bluffThrough : bluffP; pBig = bigBluff; }
    var w = p * pBig * priorLeadBetFactor(pool[a], community, priorBets, aggression, bluff, 1, bluffThrough);
    if (w <= 0) continue;
    wTot += w;
    if (myScore > scores[a]) wEq += w;
    else if (myScore === scores[a]) wEq += w * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeOver(hole, community, aggression, bluff, friendly, bluffThrough, priorBets) {
  if (!hole || !community || community.length !== 5) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var betLine = 0.62 - aggression * 0.22 + 0.04;
  var bluffP = bluff * (0.22 + bluff * 0.25);
  var myScore = evaluate7Fast(hole.concat(community)).score;
  function overProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 1.0 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function overProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return overProbRaw(frac);
  }
  function overProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += overProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var overValue = overProb(0.65 + aggression * 0.25);
  var overMid = overProb(0.5 + aggression * 0.25);
  var overWeak = overProbRange(0.4, 0.6);
  var overBluff = overProb(0.65);
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
          keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      tot++;
      if (scores[a] > scores[b]) sc += 1;
      else if (scores[a] === scores[b]) sc += 0.5;
    }
    var eq1 = tot ? sc / tot : 0;
    var p = 0, pOver = 0;
    if (mss[a] > 0.74) { p = gated ? NEVER_RAISE_MONSTER_PASS : 1; pOver = overValue; }
    else if (mss[a] >= 0.55) { p = normCdf((eq1 - betLine) / 0.043) * (gated ? (mss[a] > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pOver = overMid; }
    else if (mss[a] >= 0.40 && mss[a] < 0.55) {
      var ph = normCdf((eq1 - betLine) / 0.043);
      var pWeak = ph * (0.45 + aggression * 0.25);
      var pBluff = (1 - ph) * bluffP;
      if (gated) { pWeak = 0; pBluff = pBluff * bluffThrough; }
      p = pWeak + pBluff;
      pOver = p > 0 ? (pWeak * overWeak + pBluff * overBluff) / p : 0;
    }
    else if (mss[a] < 0.55) { p = gated ? bluffP * bluffThrough : bluffP; pOver = overBluff; }
    var w = p * pOver * priorLeadBetFactor(pool[a], community, priorBets, aggression, bluff, 1, bluffThrough);
    if (w <= 0) continue;
    wTot += w;
    if (myScore > scores[a]) wEq += w;
    else if (myScore === scores[a]) wEq += w * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeSmall(hole, community, aggression, bluff, friendly, bluffThrough, priorBets) {
  if (!hole || !community || community.length !== 5) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var betLine = 0.62 - aggression * 0.22 + 0.04;
  var bluffP = bluff * (0.22 + bluff * 0.25);
  var myScore = evaluate7Fast(hole.concat(community)).score;
  function bigProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 0.7 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function bigProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return bigProbRaw(frac);
  }
  function bigProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += bigProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var bigValue = bigProb(0.65 + aggression * 0.25);
  var bigMid = bigProb(0.5 + aggression * 0.25);
  var bigWeak = bigProbRange(0.4, 0.6);
  var bigBluff = bigProb(0.65);
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
          keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      tot++;
      if (scores[a] > scores[b]) sc += 1;
      else if (scores[a] === scores[b]) sc += 0.5;
    }
    var eq1 = tot ? sc / tot : 0;
    var p = 0, pSmall = 0;
    if (mss[a] > 0.74) { p = gated ? NEVER_RAISE_MONSTER_PASS : 1; pSmall = 1 - bigValue; }
    else if (mss[a] >= 0.55) { p = normCdf((eq1 - betLine) / 0.043) * (gated ? (mss[a] > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pSmall = 1 - bigMid; }
    else if (mss[a] >= 0.40 && mss[a] < 0.55) {
      var ph = normCdf((eq1 - betLine) / 0.043);
      var pWeak = ph * (0.45 + aggression * 0.25);
      var pBluff = (1 - ph) * bluffP;
      if (gated) { pWeak = 0; pBluff = pBluff * bluffThrough; }
      p = pWeak + pBluff;
      pSmall = p > 0 ? 1 - (pWeak * bigWeak + pBluff * bigBluff) / p : 0;
    }
    else if (mss[a] < 0.55) { p = gated ? bluffP * bluffThrough : bluffP; pSmall = 1 - bigBluff; }
    var w = p * pSmall * priorLeadBetFactor(pool[a], community, priorBets, aggression, bluff, 1, bluffThrough);
    if (w <= 0) continue;
    wTot += w;
    if (myScore > scores[a]) wEq += w;
    else if (myScore === scores[a]) wEq += w * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangePostflop(hole, community, aggression, bluff, bluffThrough, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000)) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var betLine = 0.62 - aggression * 0.22;
  var bluffP = bluff * (0.22 + bluff * 0.25) * 0.55;
  var holdings = [];
  var pBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 400; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 400;
      var p = 0;
      if (ms > 0.74) p = gated ? NEVER_RAISE_MONSTER_PASS : 1;
      else if (ms >= 0.55) p = normCdf((eq1 - betLine) / 0.05) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1);
      else if (ms < 0.55) {
        var ld = detectDraws(h, community);
        if (ld.flushDraw || ld.oesd) p = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1);
        else if (ld.gutshot) p = (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1);
        else if (ms >= 0.40) { var ph = normCdf((eq1 - betLine) / 0.05); p = gated ? (1 - ph) * bluffP * bluffThrough : ph * (0.45 + aggression * 0.25) + (1 - ph) * bluffP; }
        else p = gated ? bluffP * bluffThrough : bluffP;
      }
      pBet.push(p * priorLeadBetFactor(h, community, priorBets, aggression, bluff, 1, bluffThrough));
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 24000 && att < 720000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeBigPostflop(hole, community, aggression, bluff, friendly, bluffThrough, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000)) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var betLine = 0.62 - aggression * 0.22;
  var bluffP = bluff * (0.22 + bluff * 0.25) * 0.55;
  function bigProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 0.7 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function bigProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return bigProbRaw(frac);
  }
  function bigProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += bigProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var bigValue = bigProb(0.65 + aggression * 0.25);
  var bigMid = bigProb(0.5 + aggression * 0.25);
  var bigDraw = bigProbRange(0.55, 0.75);
  var bigWeak = bigProbRange(0.4, 0.6);
  var bigBluff = bigProb(0.65);
  var holdings = [];
  var pBet = [];
  var pBigBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 400; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 400;
      var p = 0, pBig = 0;
      if (ms > 0.74) { p = gated ? NEVER_RAISE_MONSTER_PASS : 1; pBig = bigValue; }
      else if (ms >= 0.55) { p = normCdf((eq1 - betLine) / 0.05) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pBig = bigMid; }
      else if (ms < 0.55) {
        var ld = detectDraws(h, community);
        if (ld.flushDraw || ld.oesd) { p = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1); pBig = bigDraw; }
        else if (ld.gutshot) { p = (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1); pBig = bigDraw; }
        else if (ms >= 0.40) {
          var ph = normCdf((eq1 - betLine) / 0.05);
          var pWeak = ph * (0.45 + aggression * 0.25);
          var pBluff = (1 - ph) * bluffP;
          if (gated) { pWeak = 0; pBluff = pBluff * bluffThrough; }
          p = pWeak + pBluff;
          pBig = p > 0 ? (pWeak * bigWeak + pBluff * bigBluff) / p : 0;
        }
        else { p = gated ? bluffP * bluffThrough : bluffP; pBig = bigBluff; }
      }
      pBet.push(p * priorLeadBetFactor(h, community, priorBets, aggression, bluff, 1, bluffThrough));
      pBigBet.push(pBig);
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 24000 && att < 720000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx] * pBigBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeOverPostflop(hole, community, aggression, bluff, friendly, bluffThrough, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000)) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var betLine = 0.62 - aggression * 0.22;
  var bluffP = bluff * (0.22 + bluff * 0.25) * 0.55;
  function overProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 1.0 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function overProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return overProbRaw(frac);
  }
  function overProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += overProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var overValue = overProb(0.65 + aggression * 0.25);
  var overMid = overProb(0.5 + aggression * 0.25);
  var overDraw = overProbRange(0.55, 0.75);
  var overWeak = overProbRange(0.4, 0.6);
  var overBluff = overProb(0.65);
  var holdings = [];
  var pBet = [];
  var pOverBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 400; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 400;
      var p = 0, pOver = 0;
      if (ms > 0.74) { p = gated ? NEVER_RAISE_MONSTER_PASS : 1; pOver = overValue; }
      else if (ms >= 0.55) { p = normCdf((eq1 - betLine) / 0.05) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pOver = overMid; }
      else if (ms < 0.55) {
        var ld = detectDraws(h, community);
        if (ld.flushDraw || ld.oesd) { p = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1); pOver = overDraw; }
        else if (ld.gutshot) { p = (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1); pOver = overDraw; }
        else if (ms >= 0.40) {
          var ph = normCdf((eq1 - betLine) / 0.05);
          var pWeak = ph * (0.45 + aggression * 0.25);
          var pBluff = (1 - ph) * bluffP;
          if (gated) { pWeak = 0; pBluff = pBluff * bluffThrough; }
          p = pWeak + pBluff;
          pOver = p > 0 ? (pWeak * overWeak + pBluff * overBluff) / p : 0;
        }
        else { p = gated ? bluffP * bluffThrough : bluffP; pOver = overBluff; }
      }
      pBet.push(p * priorLeadBetFactor(h, community, priorBets, aggression, bluff, 1, bluffThrough));
      pOverBet.push(pOver);
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 24000 && att < 720000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx] * pOverBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeSmallPostflop(hole, community, aggression, bluff, friendly, bluffThrough, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000)) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var betLine = 0.62 - aggression * 0.22;
  var bluffP = bluff * (0.22 + bluff * 0.25) * 0.55;
  function bigProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 0.7 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function bigProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return bigProbRaw(frac);
  }
  function bigProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += bigProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var bigValue = bigProb(0.65 + aggression * 0.25);
  var bigMid = bigProb(0.5 + aggression * 0.25);
  var bigDraw = bigProbRange(0.55, 0.75);
  var bigWeak = bigProbRange(0.4, 0.6);
  var bigBluff = bigProb(0.65);
  var holdings = [];
  var pBet = [];
  var pSmallBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 400; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 400;
      var p = 0, pBig = 0;
      if (ms > 0.74) { p = gated ? NEVER_RAISE_MONSTER_PASS : 1; pBig = bigValue; }
      else if (ms >= 0.55) { p = normCdf((eq1 - betLine) / 0.05) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pBig = bigMid; }
      else if (ms < 0.55) {
        var ld = detectDraws(h, community);
        if (ld.flushDraw || ld.oesd) { p = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1); pBig = bigDraw; }
        else if (ld.gutshot) { p = (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1); pBig = bigDraw; }
        else if (ms >= 0.40) {
          var ph = normCdf((eq1 - betLine) / 0.05);
          var pWeak = ph * (0.45 + aggression * 0.25);
          var pBluff = (1 - ph) * bluffP;
          if (gated) { pWeak = 0; pBluff = pBluff * bluffThrough; }
          p = pWeak + pBluff;
          pBig = p > 0 ? (pWeak * bigWeak + pBluff * bigBluff) / p : 0;
        }
        else { p = gated ? bluffP * bluffThrough : bluffP; pBig = bigBluff; }
      }
      pBet.push(p * priorLeadBetFactor(h, community, priorBets, aggression, bluff, 1, bluffThrough));
      pSmallBet.push(1 - pBig);
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 24000 && att < 720000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx] * pSmallBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function eqVsTwoOnRiver(scores, keys, a) {
  var n = scores.length;
  var cntW = [], cntT = [], cntS = [];
  var k;
  for (k = 0; k < 144; k++) { cntW[k] = 0; cntT[k] = 0; cntS[k] = 0; }
  var sTot = 0, wTot = 0, tTot = 0;
  var sa = scores[a], ka0 = keys[a][0], ka1 = keys[a][1];
  var b;
  for (b = 0; b < n; b++) {
    if (b === a) continue;
    if (keys[b][0] === ka0 || keys[b][0] === ka1 || keys[b][1] === ka0 || keys[b][1] === ka1) continue;
    sTot++;
    cntS[keys[b][0]]++; cntS[keys[b][1]]++;
    if (scores[b] < sa) { wTot++; cntW[keys[b][0]]++; cntW[keys[b][1]]++; }
    else if (scores[b] === sa) { tTot++; cntT[keys[b][0]]++; cntT[keys[b][1]]++; }
  }
  var pairTot = 0, pairSc = 0;
  for (b = 0; b < n; b++) {
    if (b === a) continue;
    if (keys[b][0] === ka0 || keys[b][0] === ka1 || keys[b][1] === ka0 || keys[b][1] === ka1) continue;
    var kb0 = keys[b][0], kb1 = keys[b][1];
    var cAll = sTot - cntS[kb0] - cntS[kb1];
    var cW = wTot - cntW[kb0] - cntW[kb1] + (scores[b] < sa ? 1 : 0);
    var cT = tTot - cntT[kb0] - cntT[kb1] + (scores[b] === sa ? 1 : 0);
    pairTot += cAll;
    if (scores[b] < sa) pairSc += cW + 0.5 * cT;
    else if (scores[b] === sa) pairSc += 0.5 * (cW + cT);
  }
  return pairTot ? pairSc / pairTot : 0;
}
function eqVsThreeOnRiver(scores, keys, a, rnd) {
  var n = scores.length;
  var sa = scores[a], ka0 = keys[a][0], ka1 = keys[a][1];
  var sims = 300, wins = 0, done = 0, att = 0;
  while (done < sims && att < sims * 20) {
    att++;
    var bi = Math.floor(rnd() * n);
    if (bi === a || keys[bi][0] === ka0 || keys[bi][0] === ka1 || keys[bi][1] === ka0 || keys[bi][1] === ka1) continue;
    var ci = Math.floor(rnd() * n);
    if (ci === a || ci === bi || keys[ci][0] === ka0 || keys[ci][0] === ka1 || keys[ci][1] === ka0 || keys[ci][1] === ka1 ||
        keys[ci][0] === keys[bi][0] || keys[ci][0] === keys[bi][1] || keys[ci][1] === keys[bi][0] || keys[ci][1] === keys[bi][1]) continue;
    var di = Math.floor(rnd() * n);
    if (di === a || di === bi || di === ci || keys[di][0] === ka0 || keys[di][0] === ka1 || keys[di][1] === ka0 || keys[di][1] === ka1 ||
        keys[di][0] === keys[bi][0] || keys[di][0] === keys[bi][1] || keys[di][1] === keys[bi][0] || keys[di][1] === keys[bi][1] ||
        keys[di][0] === keys[ci][0] || keys[di][0] === keys[ci][1] || keys[di][1] === keys[ci][0] || keys[di][1] === keys[ci][1]) continue;
    var win = true, tie = false;
    if (scores[bi] > sa || scores[ci] > sa || scores[di] > sa) win = false;
    else if (scores[bi] === sa || scores[ci] === sa || scores[di] === sa) tie = true;
    done++;
    if (win) wins += tie ? 0.5 : 1;
  }
  return done ? wins / done : 0;
}
function estimateEquityVsBettingRangeMulti(hole, community, aggression, bluff, extraTiers, bluffThrough, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var river = community.length === 5;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000)) % 2147483647;
  (extraTiers || []).forEach(function (t) { seed = (seed * 31 + (t || 0)) % 2147483647; });
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var betLine = 0.62 - aggression * 0.22 + (river ? 0.04 : 0);
  var bluffP = bluff * ((extraTiers || []).length ? 0.10 : (0.22 + bluff * 0.25)) * (river ? 1 : 0.55);
  var nOpp = Math.min(3, (extraTiers || []).length + 1);
  var holdings = [];
  var pBet = [];
  if (river) {
    var pool = [];
    for (var i = 0; i < rest.length; i++)
      for (var j = i + 1; j < rest.length; j++) pool.push([rest[i], rest[j]]);
    var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
    var mss = pool.map(function (h) { return madeStrength(h, community); });
    var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
    for (var a = 0; a < pool.length; a++) {
      if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
      var eq1 = 0;
      if (mss[a] >= 0.40 && mss[a] <= 0.74) {
        if (nOpp === 2) eq1 = eqVsTwoOnRiver(scores, keys, a);
        else if (nOpp === 3) eq1 = eqVsThreeOnRiver(scores, keys, a, rnd);
        else {
          var tot = 0, sc = 0;
          for (var b = 0; b < pool.length; b++) {
            if (b === a) continue;
            if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
                keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
            tot++;
            if (scores[a] > scores[b]) sc += 1;
            else if (scores[a] === scores[b]) sc += 0.5;
          }
          eq1 = tot ? sc / tot : 0;
        }
      }
      var p = 0;
      if (mss[a] > 0.74) p = gated ? NEVER_RAISE_MONSTER_PASS : 1;
      else if (mss[a] >= 0.55) p = normCdf((eq1 - betLine) / 0.043) * (gated ? (mss[a] > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1);
      else if (mss[a] >= 0.40 && mss[a] < 0.55) { var ph = normCdf((eq1 - betLine) / 0.043); p = gated ? (1 - ph) * bluffP * bluffThrough : ph * (0.45 + aggression * 0.25) + (1 - ph) * bluffP; }
      else if (mss[a] < 0.55) p = gated ? bluffP * bluffThrough : bluffP;
      holdings.push(pool[a]);
      pBet.push(p * priorLeadBetFactor(pool[a], community, priorBets, aggression, bluff, nOpp, bluffThrough));
    }
  } else {
    for (var i2 = 0; i2 < rest.length; i2++) {
      for (var j2 = i2 + 1; j2 < rest.length; j2++) {
        var h = [rest[i2], rest[j2]];
        if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
        holdings.push(h);
        var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
        var rem = [];
        for (var k = 0; k < rest.length; k++) if (k !== i2 && k !== j2) rem.push(rest[k]);
        var wins = 0;
        var useNOpp = (extraTiers || []).length ? nOpp : 1;
        for (var q = 0; q < 400; q++) {
          var need = boardNeed + 2 * useNOpp;
          for (var d = 0; d < need; d++) {
            var jj = d + Math.floor(rnd() * (rem.length - d));
            var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
          }
          var board2 = community.concat(rem.slice(0, boardNeed));
          var hs = evaluate7Fast(h.concat(board2)).score;
          var win = true, tie = false;
          for (var o = 0; o < useNOpp; o++) {
            var opp = [rem[boardNeed + o * 2], rem[boardNeed + o * 2 + 1]];
            var os = evaluate7Fast(opp.concat(board2)).score;
            if (os > hs) { win = false; break; }
            if (os === hs) tie = true;
          }
          if (win) wins += tie ? 0.5 : 1;
        }
        var eq1b = wins / 400;
        var p2 = 0;
        if (ms > 0.74) p2 = gated ? NEVER_RAISE_MONSTER_PASS : 1;
        else if (ms >= 0.55) p2 = normCdf((eq1b - betLine) / 0.05) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1);
        else if (ms < 0.55) {
          var ld2 = detectDraws(h, community);
          if (ld2.flushDraw || ld2.oesd) p2 = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1);
          else if (ld2.gutshot) p2 = (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1);
          else if (ms >= 0.40) { var ph2 = normCdf((eq1b - betLine) / 0.05); p2 = gated ? (1 - ph2) * bluffP * bluffThrough : ph2 * (0.45 + aggression * 0.25) + (1 - ph2) * bluffP; }
          else p2 = gated ? bluffP * bluffThrough : bluffP;
        }
        pBet.push(p2 * priorLeadBetFactor(h, community, priorBets, aggression, bluff, nOpp, bluffThrough));
      }
    }
  }
  var extraPools = (extraTiers || []).map(function (tier) {
    if (!tier) return null;
    var p3 = [];
    for (var i3 = 0; i3 < rest.length; i3++)
      for (var j3 = i3 + 1; j3 < rest.length; j3++) {
        var h3 = [rest[i3], rest[j3]];
        if (heroKnown[_key(h3[0])] || heroKnown[_key(h3[1])]) continue;
        if (holeTier(h3) <= Math.min(6, Math.max(1, tier))) p3.push(h3);
      }
    return p3;
  });
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 24000 && att < 720000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var picked = {};
    picked[_key(vh[0])] = 1; picked[_key(vh[1])] = 1;
    var hands = [vh];
    var ok = true;
    for (var e = 0; e < extraPools.length; e++) {
      var h2 = null;
      for (var t = 0; t < 60; t++) {
        var cand;
        if (extraPools[e]) cand = extraPools[e][Math.floor(rnd() * extraPools[e].length)];
        else {
          var a2 = Math.floor(rnd() * rest.length);
          var b2 = Math.floor(rnd() * rest.length);
          if (a2 === b2) continue;
          cand = [rest[a2], rest[b2]];
        }
        if (heroKnown[_key(cand[0])] || heroKnown[_key(cand[1])]) continue;
        if (!picked[_key(cand[0])] && !picked[_key(cand[1])]) { h2 = cand; break; }
      }
      if (!h2) { ok = false; break; }
      picked[_key(h2[0])] = 1; picked[_key(h2[1])] = 1;
      hands.push(h2);
    }
    if (!ok) continue;
    var pool2 = deck.filter(function (c) { return !picked[_key(c)]; });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var jj2 = d2 + Math.floor(rnd() * (pool2.length - d2));
      var tmp2 = pool2[d2]; pool2[d2] = pool2[jj2]; pool2[jj2] = tmp2;
    }
    var full = community.concat(pool2.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(full)).score;
    var best = true, strict = true;
    hands.forEach(function (hh) {
      var os2 = evaluate7Fast(hh.concat(full)).score;
      if (os2 > myScore) { best = false; strict = false; }
      else if (os2 === myScore) strict = false;
    });
    acc++;
    wTot += 1;
    if (strict) wEq += 1;
    else if (best) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeBigMulti(hole, community, aggression, bluff, friendly, extraTiers, bluffThrough, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var river = community.length === 5;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000)) % 2147483647;
  (extraTiers || []).forEach(function (t) { seed = (seed * 31 + (t || 0)) % 2147483647; });
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var betLine = 0.62 - aggression * 0.22 + (river ? 0.04 : 0);
  var bluffP = bluff * ((extraTiers || []).length ? 0.10 : (0.22 + bluff * 0.25)) * (river ? 1 : 0.55);
  var nOpp = Math.min(3, (extraTiers || []).length + 1);
  function bigProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 0.7 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function bigProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return bigProbRaw(frac);
  }
  function bigProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += bigProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var bigValue = bigProb(0.65 + aggression * 0.25);
  var bigMid = bigProb(0.5 + aggression * 0.25);
  var bigDraw = bigProbRange(0.55, 0.75);
  var bigWeak = bigProbRange(0.4, 0.6);
  var bigBluff = bigProb(0.65);
  var holdings = [];
  var pBet = [];
  if (river) {
    var pool = [];
    for (var i = 0; i < rest.length; i++)
      for (var j = i + 1; j < rest.length; j++) pool.push([rest[i], rest[j]]);
    var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
    var mss = pool.map(function (h) { return madeStrength(h, community); });
    var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
    for (var a = 0; a < pool.length; a++) {
      if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
      var eq1 = 0;
      if (mss[a] >= 0.40 && mss[a] <= 0.74) {
        if (nOpp === 2) eq1 = eqVsTwoOnRiver(scores, keys, a);
        else if (nOpp === 3) eq1 = eqVsThreeOnRiver(scores, keys, a, rnd);
        else {
          var tot = 0, sc = 0;
          for (var b = 0; b < pool.length; b++) {
            if (b === a) continue;
            if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
                keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
            tot++;
            if (scores[a] > scores[b]) sc += 1;
            else if (scores[a] === scores[b]) sc += 0.5;
          }
          eq1 = tot ? sc / tot : 0;
        }
      }
      var p = 0, pBig = 0;
      if (mss[a] > 0.74) { p = gated ? NEVER_RAISE_MONSTER_PASS : 1; pBig = bigValue; }
      else if (mss[a] >= 0.55) { p = normCdf((eq1 - betLine) / 0.043) * (gated ? (mss[a] > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pBig = bigMid; }
      else if (mss[a] >= 0.40 && mss[a] < 0.55) {
        var ph = normCdf((eq1 - betLine) / 0.043);
        var pWeak = ph * (0.45 + aggression * 0.25);
        var pBluff = (1 - ph) * bluffP;
        if (gated) { pWeak = 0; pBluff = pBluff * bluffThrough; }
        p = pWeak + pBluff;
        pBig = p > 0 ? (pWeak * bigWeak + pBluff * bigBluff) / p : 0;
      }
      else if (mss[a] < 0.55) { p = gated ? bluffP * bluffThrough : bluffP; pBig = bigBluff; }
      holdings.push(pool[a]);
      pBet.push(p * pBig * priorLeadBetFactor(pool[a], community, priorBets, aggression, bluff, nOpp, bluffThrough));
    }
  } else {
    for (var i2 = 0; i2 < rest.length; i2++) {
      for (var j2 = i2 + 1; j2 < rest.length; j2++) {
        var h = [rest[i2], rest[j2]];
        if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
        holdings.push(h);
        var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
        var rem = [];
        for (var k = 0; k < rest.length; k++) if (k !== i2 && k !== j2) rem.push(rest[k]);
        var wins = 0;
        var useNOpp = (extraTiers || []).length ? nOpp : 1;
        for (var q = 0; q < 400; q++) {
          var need = boardNeed + 2 * useNOpp;
          for (var d = 0; d < need; d++) {
            var jj = d + Math.floor(rnd() * (rem.length - d));
            var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
          }
          var board2 = community.concat(rem.slice(0, boardNeed));
          var hs = evaluate7Fast(h.concat(board2)).score;
          var win = true, tie = false;
          for (var o = 0; o < useNOpp; o++) {
            var opp = [rem[boardNeed + o * 2], rem[boardNeed + o * 2 + 1]];
            var os = evaluate7Fast(opp.concat(board2)).score;
            if (os > hs) { win = false; break; }
            if (os === hs) tie = true;
          }
          if (win) wins += tie ? 0.5 : 1;
        }
        var eq1b = wins / 400;
        var p2 = 0, pBig2 = 0;
        if (ms > 0.74) { p2 = gated ? NEVER_RAISE_MONSTER_PASS : 1; pBig2 = bigValue; }
        else if (ms >= 0.55) { p2 = normCdf((eq1b - betLine) / 0.05) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pBig2 = bigMid; }
        else if (ms < 0.55) {
          var ld2 = detectDraws(h, community);
          if (ld2.flushDraw || ld2.oesd) { p2 = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1); pBig2 = bigDraw; }
          else if (ld2.gutshot) { p2 = (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1); pBig2 = bigDraw; }
          else if (ms >= 0.40) {
            var ph2 = normCdf((eq1b - betLine) / 0.05);
            var pWeak2 = ph2 * (0.45 + aggression * 0.25);
            var pBluff2 = (1 - ph2) * bluffP;
            if (gated) { pWeak2 = 0; pBluff2 = pBluff2 * bluffThrough; }
            p2 = pWeak2 + pBluff2;
            pBig2 = p2 > 0 ? (pWeak2 * bigWeak + pBluff2 * bigBluff) / p2 : 0;
          }
          else { p2 = gated ? bluffP * bluffThrough : bluffP; pBig2 = bigBluff; }
        }
        pBet.push(p2 * pBig2 * priorLeadBetFactor(h, community, priorBets, aggression, bluff, nOpp, bluffThrough));
      }
    }
  }
  var extraPools = (extraTiers || []).map(function (tier) {
    if (!tier) return null;
    var p3 = [];
    for (var i3 = 0; i3 < rest.length; i3++)
      for (var j3 = i3 + 1; j3 < rest.length; j3++) {
        var h3 = [rest[i3], rest[j3]];
        if (heroKnown[_key(h3[0])] || heroKnown[_key(h3[1])]) continue;
        if (holeTier(h3) <= Math.min(6, Math.max(1, tier))) p3.push(h3);
      }
    return p3;
  });
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 24000 && att < 720000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var picked = {};
    picked[_key(vh[0])] = 1; picked[_key(vh[1])] = 1;
    var hands = [vh];
    var ok = true;
    for (var e = 0; e < extraPools.length; e++) {
      var h2 = null;
      for (var t = 0; t < 60; t++) {
        var cand;
        if (extraPools[e]) cand = extraPools[e][Math.floor(rnd() * extraPools[e].length)];
        else {
          var a2 = Math.floor(rnd() * rest.length);
          var b2 = Math.floor(rnd() * rest.length);
          if (a2 === b2) continue;
          cand = [rest[a2], rest[b2]];
        }
        if (heroKnown[_key(cand[0])] || heroKnown[_key(cand[1])]) continue;
        if (!picked[_key(cand[0])] && !picked[_key(cand[1])]) { h2 = cand; break; }
      }
      if (!h2) { ok = false; break; }
      picked[_key(h2[0])] = 1; picked[_key(h2[1])] = 1;
      hands.push(h2);
    }
    if (!ok) continue;
    var pool2 = deck.filter(function (c) { return !picked[_key(c)]; });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var jj2 = d2 + Math.floor(rnd() * (pool2.length - d2));
      var tmp2 = pool2[d2]; pool2[d2] = pool2[jj2]; pool2[jj2] = tmp2;
    }
    var full = community.concat(pool2.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(full)).score;
    var best = true, strict = true;
    hands.forEach(function (hh) {
      var os2 = evaluate7Fast(hh.concat(full)).score;
      if (os2 > myScore) { best = false; strict = false; }
      else if (os2 === myScore) strict = false;
    });
    acc++;
    wTot += 1;
    if (strict) wEq += 1;
    else if (best) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeOverMulti(hole, community, aggression, bluff, friendly, extraTiers, bluffThrough, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var river = community.length === 5;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000)) % 2147483647;
  (extraTiers || []).forEach(function (t) { seed = (seed * 31 + (t || 0)) % 2147483647; });
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var betLine = 0.62 - aggression * 0.22 + (river ? 0.04 : 0);
  var bluffP = bluff * ((extraTiers || []).length ? 0.10 : (0.22 + bluff * 0.25)) * (river ? 1 : 0.55);
  var nOpp = Math.min(3, (extraTiers || []).length + 1);
  function overProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 1.0 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function overProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return overProbRaw(frac);
  }
  function overProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += overProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var overValue = overProb(0.65 + aggression * 0.25);
  var overMid = overProb(0.5 + aggression * 0.25);
  var overDraw = overProbRange(0.55, 0.75);
  var overWeak = overProbRange(0.4, 0.6);
  var overBluff = overProb(0.65);
  var holdings = [];
  var pBet = [];
  if (river) {
    var pool = [];
    for (var i = 0; i < rest.length; i++)
      for (var j = i + 1; j < rest.length; j++) pool.push([rest[i], rest[j]]);
    var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
    var mss = pool.map(function (h) { return madeStrength(h, community); });
    var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
    for (var a = 0; a < pool.length; a++) {
      if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
      var eq1 = 0;
      if (mss[a] >= 0.40 && mss[a] <= 0.74) {
        if (nOpp === 2) eq1 = eqVsTwoOnRiver(scores, keys, a);
        else if (nOpp === 3) eq1 = eqVsThreeOnRiver(scores, keys, a, rnd);
        else {
          var tot = 0, sc = 0;
          for (var b = 0; b < pool.length; b++) {
            if (b === a) continue;
            if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
                keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
            tot++;
            if (scores[a] > scores[b]) sc += 1;
            else if (scores[a] === scores[b]) sc += 0.5;
          }
          eq1 = tot ? sc / tot : 0;
        }
      }
      var p = 0, pOver = 0;
      if (mss[a] > 0.74) { p = gated ? NEVER_RAISE_MONSTER_PASS : 1; pOver = overValue; }
      else if (mss[a] >= 0.55) { p = normCdf((eq1 - betLine) / 0.043) * (gated ? (mss[a] > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pOver = overMid; }
      else if (mss[a] >= 0.40 && mss[a] < 0.55) {
        var ph = normCdf((eq1 - betLine) / 0.043);
        var pWeak = ph * (0.45 + aggression * 0.25);
        var pBluff = (1 - ph) * bluffP;
        if (gated) { pWeak = 0; pBluff = pBluff * bluffThrough; }
        p = pWeak + pBluff;
        pOver = p > 0 ? (pWeak * overWeak + pBluff * overBluff) / p : 0;
      }
      else if (mss[a] < 0.55) { p = gated ? bluffP * bluffThrough : bluffP; pOver = overBluff; }
      holdings.push(pool[a]);
      pBet.push(p * pOver * priorLeadBetFactor(pool[a], community, priorBets, aggression, bluff, nOpp, bluffThrough));
    }
  } else {
    for (var i2 = 0; i2 < rest.length; i2++) {
      for (var j2 = i2 + 1; j2 < rest.length; j2++) {
        var h = [rest[i2], rest[j2]];
        if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
        holdings.push(h);
        var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
        var rem = [];
        for (var k = 0; k < rest.length; k++) if (k !== i2 && k !== j2) rem.push(rest[k]);
        var wins = 0;
        var useNOpp = (extraTiers || []).length ? nOpp : 1;
        for (var q = 0; q < 400; q++) {
          var need = boardNeed + 2 * useNOpp;
          for (var d = 0; d < need; d++) {
            var jj = d + Math.floor(rnd() * (rem.length - d));
            var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
          }
          var board2 = community.concat(rem.slice(0, boardNeed));
          var hs = evaluate7Fast(h.concat(board2)).score;
          var win = true, tie = false;
          for (var o = 0; o < useNOpp; o++) {
            var opp = [rem[boardNeed + o * 2], rem[boardNeed + o * 2 + 1]];
            var os = evaluate7Fast(opp.concat(board2)).score;
            if (os > hs) { win = false; break; }
            if (os === hs) tie = true;
          }
          if (win) wins += tie ? 0.5 : 1;
        }
        var eq1b = wins / 400;
        var p2 = 0, pOver2 = 0;
        if (ms > 0.74) { p2 = gated ? NEVER_RAISE_MONSTER_PASS : 1; pOver2 = overValue; }
        else if (ms >= 0.55) { p2 = normCdf((eq1b - betLine) / 0.05) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pOver2 = overMid; }
        else if (ms < 0.55) {
          var ld2 = detectDraws(h, community);
          if (ld2.flushDraw || ld2.oesd) { p2 = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1); pOver2 = overDraw; }
          else if (ld2.gutshot) { p2 = (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1); pOver2 = overDraw; }
          else if (ms >= 0.40) {
            var ph2 = normCdf((eq1b - betLine) / 0.05);
            var pWeak2 = ph2 * (0.45 + aggression * 0.25);
            var pBluff2 = (1 - ph2) * bluffP;
            if (gated) { pWeak2 = 0; pBluff2 = pBluff2 * bluffThrough; }
            p2 = pWeak2 + pBluff2;
            pOver2 = p2 > 0 ? (pWeak2 * overWeak + pBluff2 * overBluff) / p2 : 0;
          }
          else { p2 = gated ? bluffP * bluffThrough : bluffP; pOver2 = overBluff; }
        }
        pBet.push(p2 * pOver2 * priorLeadBetFactor(h, community, priorBets, aggression, bluff, nOpp, bluffThrough));
      }
    }
  }
  var extraPools = (extraTiers || []).map(function (tier) {
    if (!tier) return null;
    var p3 = [];
    for (var i3 = 0; i3 < rest.length; i3++)
      for (var j3 = i3 + 1; j3 < rest.length; j3++) {
        var h3 = [rest[i3], rest[j3]];
        if (heroKnown[_key(h3[0])] || heroKnown[_key(h3[1])]) continue;
        if (holeTier(h3) <= Math.min(6, Math.max(1, tier))) p3.push(h3);
      }
    return p3;
  });
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 24000 && att < 720000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var picked = {};
    picked[_key(vh[0])] = 1; picked[_key(vh[1])] = 1;
    var hands = [vh];
    var ok = true;
    for (var e = 0; e < extraPools.length; e++) {
      var h2 = null;
      for (var t = 0; t < 60; t++) {
        var cand;
        if (extraPools[e]) cand = extraPools[e][Math.floor(rnd() * extraPools[e].length)];
        else {
          var a2 = Math.floor(rnd() * rest.length);
          var b2 = Math.floor(rnd() * rest.length);
          if (a2 === b2) continue;
          cand = [rest[a2], rest[b2]];
        }
        if (heroKnown[_key(cand[0])] || heroKnown[_key(cand[1])]) continue;
        if (!picked[_key(cand[0])] && !picked[_key(cand[1])]) { h2 = cand; break; }
      }
      if (!h2) { ok = false; break; }
      picked[_key(h2[0])] = 1; picked[_key(h2[1])] = 1;
      hands.push(h2);
    }
    if (!ok) continue;
    var pool2 = deck.filter(function (c) { return !picked[_key(c)]; });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var jj2 = d2 + Math.floor(rnd() * (pool2.length - d2));
      var tmp2 = pool2[d2]; pool2[d2] = pool2[jj2]; pool2[jj2] = tmp2;
    }
    var full = community.concat(pool2.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(full)).score;
    var best = true, strict = true;
    hands.forEach(function (hh) {
      var os2 = evaluate7Fast(hh.concat(full)).score;
      if (os2 > myScore) { best = false; strict = false; }
      else if (os2 === myScore) strict = false;
    });
    acc++;
    wTot += 1;
    if (strict) wEq += 1;
    else if (best) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeSmallMulti(hole, community, aggression, bluff, friendly, extraTiers, bluffThrough, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var gated = typeof bluffThrough === 'number';
  var river = community.length === 5;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000)) % 2147483647;
  (extraTiers || []).forEach(function (t) { seed = (seed * 31 + (t || 0)) % 2147483647; });
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var betLine = 0.62 - aggression * 0.22 + (river ? 0.04 : 0);
  var bluffP = bluff * ((extraTiers || []).length ? 0.10 : (0.22 + bluff * 0.25)) * (river ? 1 : 0.55);
  var nOpp = Math.min(3, (extraTiers || []).length + 1);
  function bigProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 0.7 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function bigProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return bigProbRaw(frac);
  }
  function bigProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += bigProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var bigValue = bigProb(0.65 + aggression * 0.25);
  var bigMid = bigProb(0.5 + aggression * 0.25);
  var bigDraw = bigProbRange(0.55, 0.75);
  var bigWeak = bigProbRange(0.4, 0.6);
  var bigBluff = bigProb(0.65);
  var holdings = [];
  var pBet = [];
  if (river) {
    var pool = [];
    for (var i = 0; i < rest.length; i++)
      for (var j = i + 1; j < rest.length; j++) pool.push([rest[i], rest[j]]);
    var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
    var mss = pool.map(function (h) { return madeStrength(h, community); });
    var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
    for (var a = 0; a < pool.length; a++) {
      if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
      var eq1 = 0;
      if (mss[a] >= 0.40 && mss[a] <= 0.74) {
        if (nOpp === 2) eq1 = eqVsTwoOnRiver(scores, keys, a);
        else if (nOpp === 3) eq1 = eqVsThreeOnRiver(scores, keys, a, rnd);
        else {
          var tot = 0, sc = 0;
          for (var b = 0; b < pool.length; b++) {
            if (b === a) continue;
            if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
                keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
            tot++;
            if (scores[a] > scores[b]) sc += 1;
            else if (scores[a] === scores[b]) sc += 0.5;
          }
          eq1 = tot ? sc / tot : 0;
        }
      }
      var p = 0, pSmall = 0;
      if (mss[a] > 0.74) { p = gated ? NEVER_RAISE_MONSTER_PASS : 1; pSmall = 1 - bigValue; }
      else if (mss[a] >= 0.55) { p = normCdf((eq1 - betLine) / 0.043) * (gated ? (mss[a] > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pSmall = 1 - bigMid; }
      else if (mss[a] >= 0.40 && mss[a] < 0.55) {
        var ph = normCdf((eq1 - betLine) / 0.043);
        var pWeak = ph * (0.45 + aggression * 0.25);
        var pBluff = (1 - ph) * bluffP;
        if (gated) { pWeak = 0; pBluff = pBluff * bluffThrough; }
        p = pWeak + pBluff;
        pSmall = p > 0 ? (pWeak * (1 - bigWeak) + pBluff * (1 - bigBluff)) / p : 0;
      }
      else if (mss[a] < 0.55) { p = gated ? bluffP * bluffThrough : bluffP; pSmall = 1 - bigBluff; }
      holdings.push(pool[a]);
      pBet.push(p * pSmall * priorLeadBetFactor(pool[a], community, priorBets, aggression, bluff, nOpp, bluffThrough));
    }
  } else {
    for (var i2 = 0; i2 < rest.length; i2++) {
      for (var j2 = i2 + 1; j2 < rest.length; j2++) {
        var h = [rest[i2], rest[j2]];
        if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
        holdings.push(h);
        var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
        var rem = [];
        for (var k = 0; k < rest.length; k++) if (k !== i2 && k !== j2) rem.push(rest[k]);
        var wins = 0;
        var useNOpp = (extraTiers || []).length ? nOpp : 1;
        for (var q = 0; q < 400; q++) {
          var need = boardNeed + 2 * useNOpp;
          for (var d = 0; d < need; d++) {
            var jj = d + Math.floor(rnd() * (rem.length - d));
            var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
          }
          var board2 = community.concat(rem.slice(0, boardNeed));
          var hs = evaluate7Fast(h.concat(board2)).score;
          var win = true, tie = false;
          for (var o = 0; o < useNOpp; o++) {
            var opp = [rem[boardNeed + o * 2], rem[boardNeed + o * 2 + 1]];
            var os = evaluate7Fast(opp.concat(board2)).score;
            if (os > hs) { win = false; break; }
            if (os === hs) tie = true;
          }
          if (win) wins += tie ? 0.5 : 1;
        }
        var eq1b = wins / 400;
        var p2 = 0, pSmall2 = 0;
        if (ms > 0.74) { p2 = gated ? NEVER_RAISE_MONSTER_PASS : 1; pSmall2 = 1 - bigValue; }
        else if (ms >= 0.55) { p2 = normCdf((eq1b - betLine) / 0.05) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1); pSmall2 = 1 - bigMid; }
        else if (ms < 0.55) {
          var ld2 = detectDraws(h, community);
          if (ld2.flushDraw || ld2.oesd) { p2 = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1); pSmall2 = 1 - bigDraw; }
          else if (ld2.gutshot) { p2 = (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1); pSmall2 = 1 - bigDraw; }
          else if (ms >= 0.40) {
            var ph2 = normCdf((eq1b - betLine) / 0.05);
            var pWeak2 = ph2 * (0.45 + aggression * 0.25);
            var pBluff2 = (1 - ph2) * bluffP;
            if (gated) { pWeak2 = 0; pBluff2 = pBluff2 * bluffThrough; }
            p2 = pWeak2 + pBluff2;
            pSmall2 = p2 > 0 ? (pWeak2 * (1 - bigWeak) + pBluff2 * (1 - bigBluff)) / p2 : 0;
          }
          else { p2 = gated ? bluffP * bluffThrough : bluffP; pSmall2 = 1 - bigBluff; }
        }
        pBet.push(p2 * pSmall2 * priorLeadBetFactor(h, community, priorBets, aggression, bluff, nOpp, bluffThrough));
      }
    }
  }
  var extraPools = (extraTiers || []).map(function (tier) {
    if (!tier) return null;
    var p3 = [];
    for (var i3 = 0; i3 < rest.length; i3++)
      for (var j3 = i3 + 1; j3 < rest.length; j3++) {
        var h3 = [rest[i3], rest[j3]];
        if (heroKnown[_key(h3[0])] || heroKnown[_key(h3[1])]) continue;
        if (holeTier(h3) <= Math.min(6, Math.max(1, tier))) p3.push(h3);
      }
    return p3;
  });
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 24000 && att < 720000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var picked = {};
    picked[_key(vh[0])] = 1; picked[_key(vh[1])] = 1;
    var hands = [vh];
    var ok = true;
    for (var e = 0; e < extraPools.length; e++) {
      var h2 = null;
      for (var t = 0; t < 60; t++) {
        var cand;
        if (extraPools[e]) cand = extraPools[e][Math.floor(rnd() * extraPools[e].length)];
        else {
          var a2 = Math.floor(rnd() * rest.length);
          var b2 = Math.floor(rnd() * rest.length);
          if (a2 === b2) continue;
          cand = [rest[a2], rest[b2]];
        }
        if (heroKnown[_key(cand[0])] || heroKnown[_key(cand[1])]) continue;
        if (!picked[_key(cand[0])] && !picked[_key(cand[1])]) { h2 = cand; break; }
      }
      if (!h2) { ok = false; break; }
      picked[_key(h2[0])] = 1; picked[_key(h2[1])] = 1;
      hands.push(h2);
    }
    if (!ok) continue;
    var pool2 = deck.filter(function (c) { return !picked[_key(c)]; });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var jj2 = d2 + Math.floor(rnd() * (pool2.length - d2));
      var tmp2 = pool2[d2]; pool2[d2] = pool2[jj2]; pool2[jj2] = tmp2;
    }
    var full = community.concat(pool2.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(full)).score;
    var best = true, strict = true;
    hands.forEach(function (hh) {
      var os2 = evaluate7Fast(hh.concat(full)).score;
      if (os2 > myScore) { best = false; strict = false; }
      else if (os2 === myScore) strict = false;
    });
    acc++;
    wTot += 1;
    if (strict) wEq += 1;
    else if (best) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function raiseProb(holding, ms, eq1, community, aggression, bluff, margin, needV, station) {
  var d = detectDraws(holding, community);
  var noDraw = !d.flushDraw && !d.oesd;
  var foldMs = station ? 0.15 : 0.30;
  var foldNeed = station ? 0.30 : 0.25;
  if (ms < foldMs && noDraw && needV >= foldNeed) return 0;
  var valueGate = Math.max(needV + margin, 0.74);
  var pValue = (ms > 0.55 ? aggression * 0.55 : aggression * 0.22) * normCdf((eq1 - valueGate) / 0.043);
  if (ms <= 0.22) return pValue;
  var pBluff = bluff * 0.16 * Math.max(0, normCdf((eq1 - 0.25) / 0.043) - normCdf((eq1 - needV - margin) / 0.043));
  return pValue + pBluff;
}
function raiseProbMulti(holding, ms, eqN, community, aggression, bluff, margin, needV, station) {
  var d = detectDraws(holding, community);
  var noDraw = !d.flushDraw && !d.oesd;
  var foldMs = station ? 0.15 : 0.30;
  var foldNeed = station ? 0.30 : 0.25;
  if (ms < foldMs && noDraw && needV >= foldNeed) return 0;
  var m = margin + (ms < 0.45 && !station ? 0.08 : 0);
  var valueGate = Math.max(needV + m, 0.74);
  var pValue = (ms > 0.55 ? aggression * 0.55 : aggression * 0.22) * normCdf((eqN - valueGate) / 0.043);
  if (ms <= 0.22) return pValue;
  var pBluff = bluff * 0.16 * Math.max(0, normCdf((eqN - 0.25) / 0.043) - normCdf((eqN - needV - m) / 0.043));
  return pValue + pBluff;
}
function checkProbGeneric(holding, ms, eq1, community, aggression, bluff, nOpp) {
  if (ms > 0.74) return 0;
  var river = community.length === 5;
  var betLine = 0.62 - aggression * 0.22 + (river ? 0.04 : 0);
  var bluffP = bluff * ((nOpp || 1) === 1 ? 0.22 + bluff * 0.25 : 0.10) * (river ? 1 : 0.55);
  if (ms >= 0.55) return 1 - normCdf((eq1 - betLine) / 0.043);
  var d = detectDraws(holding, community);
  if (d.flushDraw || d.oesd) return 1 - (0.25 + aggression * 0.35);
  if (d.gutshot) return 1 - (0.12 + aggression * 0.2);
  if (ms >= 0.40) {
    var ph = normCdf((eq1 - betLine) / 0.043);
    return 1 - (ph * (0.45 + aggression * 0.25) + (1 - ph) * bluffP);
  }
  return 1 - bluffP;
}
function checkProbCustom(villainId, holding, ms, eq1, community, aggression, bluff, nOpp) {
  if (villainId === 'alice' || villainId === 'nathan') return 1;
  if (villainId === 'rohan') {
    var pBetGen = 1 - checkProbGeneric(holding, ms, eq1, community, aggression, bluff, nOpp);
    if (ms <= 0.60) return checkProbGeneric(holding, ms, eq1, community, aggression, bluff, nOpp);
    return 1 - pBetGen * NEVER_RAISE_MONSTER_PASS;
  }
  return 1 - customBetProb(villainId, holding, ms, eq1, community, aggression, bluff,
    community.length === 5, (nOpp || 1) > 1);
}
function estimateEquityVsRaiseRange(hole, community, aggression, bluff, stubborn, needV, station, checkedFirst) {
  if (!hole || !community || community.length !== 5) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' || typeof needV !== 'number') return null;
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var margin = (0.5 - stubborn) * 0.12 + 0.03;
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
          keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      tot++;
      if (scores[a] > scores[b]) sc += 1;
      else if (scores[a] === scores[b]) sc += 0.5;
    }
    var eq1 = tot ? sc / tot : 0;
    var p = raiseProb(pool[a], mss[a], eq1, community, aggression, bluff, margin, needV, station);
    if (checkedFirst) p *= checkProbGeneric(pool[a], mss[a], eq1, community, aggression, bluff, 1);
    if (p <= 0) continue;
    wTot += p;
    if (myScore > scores[a]) wEq += p;
    else if (myScore === scores[a]) wEq += p * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function customRaiseProb(villainId, holding, ms, eq1, community, aggression, bluff, margin, needV, shove) {
  if (villainId === 'nathan') return 0;
  if (villainId === 'alice') return ms > 0.78 ? 0.40 : 0;
  var pGen = raiseProb(holding, ms, eq1, community, aggression, bluff, margin, needV, false);
  if (villainId === 'rohan') {
    if (ms <= 0.60) return 0;
    var valueGate = Math.max(needV + margin, 0.74);
    var pValue = aggression * 0.55 * normCdf((eq1 - valueGate) / 0.043);
    return NEVER_RAISE_MONSTER_PASS * pValue;
  }
  if (villainId === 'amogh') {
    if (shove === true) return ms > 0.78 ? 0.6 : 0;
    if (shove === false) return ms > 0.78 ? 0.4 * pGen : pGen;
    return ms > 0.78 ? 0.6 + 0.4 * pGen : pGen;
  }
  return pGen;
}
function estimateEquityVsRaiseRangeCustom(hole, community, villainId, aggression, bluff, stubborn, needV, shove, checkedFirst) {
  if (!hole || !community || community.length !== 5) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' || typeof needV !== 'number') return null;
  if (villainId === 'nathan') return null;
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var margin = (0.5 - stubborn) * 0.12 + 0.03;
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
          keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      tot++;
      if (scores[a] > scores[b]) sc += 1;
      else if (scores[a] === scores[b]) sc += 0.5;
    }
    var eq1 = tot ? sc / tot : 0;
    var p = customRaiseProb(villainId, pool[a], mss[a], eq1, community, aggression, bluff, margin, needV, shove);
    if (checkedFirst) p *= checkProbCustom(villainId, pool[a], mss[a], eq1, community, aggression, bluff, 1);
    if (p <= 0) continue;
    wTot += p;
    if (myScore > scores[a]) wEq += p;
    else if (myScore === scores[a]) wEq += p * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsRaiseRangeCustomPostflop(hole, community, villainId, aggression, bluff, stubborn, needV, shove, checkedFirst) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' || typeof needV !== 'number') return null;
  if (villainId === 'nathan') return null;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000) + Math.round(stubborn * 1000) + Math.round(needV * 1000) + villainId.length + (checkedFirst ? 435000 : 0)) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var margin = (0.5 - stubborn) * 0.12;
  var holdings = [];
  var pRaise = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 100; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 100;
      var pR = customRaiseProb(villainId, h, ms, eq1, community, aggression, bluff, margin, needV, shove);
      if (checkedFirst) pR *= checkProbCustom(villainId, h, ms, eq1, community, aggression, bluff, 1);
      pRaise.push(pR);
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pRaise[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsRaiseRangePostflop(hole, community, aggression, bluff, stubborn, needV, station, checkedFirst) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' || typeof needV !== 'number') return null;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000) + Math.round(stubborn * 1000) + Math.round(needV * 1000) + (checkedFirst ? 433000 : 0)) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var margin = (0.5 - stubborn) * 0.12;
  var holdings = [];
  var pRaise = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 100; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 100;
      var pR = raiseProb(h, ms, eq1, community, aggression, bluff, margin, needV, station);
      if (checkedFirst) pR *= checkProbGeneric(h, ms, eq1, community, aggression, bluff, 1);
      pRaise.push(pR);
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pRaise[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function raiseStackDiscount(stackFrac, friendly) {
  if (!(stackFrac > 0)) return 0;
  var base = stackFrac >= 0.12 ? 0 : stackFrac >= 0.08 ? 0.2 : stackFrac >= 0.05 ? 0.35 :
    stackFrac >= 0.03 ? 0.5 : stackFrac >= 0.015 ? 0.65 : 0.8;
  if (friendly) base = Math.min(0.9, base * 1.8);
  return base;
}
function raiseMultiCore(hole, community, extraTiers, seed, probFn) {
  var boardNeed = 5 - community.length;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var nOpp = Math.min(3, (extraTiers || []).length + 1);
  var holdings = [];
  var pRaise = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 400; q++) {
        var need = boardNeed + 2 * nOpp;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var hs = evaluate7Fast(h.concat(board2)).score;
        var win = true, tie = false;
        for (var o = 0; o < nOpp; o++) {
          var opp = [rem[boardNeed + o * 2], rem[boardNeed + o * 2 + 1]];
          var os = evaluate7Fast(opp.concat(board2)).score;
          if (os > hs) { win = false; break; }
          if (os === hs) tie = true;
        }
        if (win) wins += tie ? 0.5 : 1;
      }
      pRaise.push(probFn(h, ms, wins / 400));
    }
  }
  var extraPools = (extraTiers || []).map(function (tier) {
    if (!tier) return null;
    var p3 = [];
    for (var i3 = 0; i3 < rest.length; i3++)
      for (var j3 = i3 + 1; j3 < rest.length; j3++) {
        var h3 = [rest[i3], rest[j3]];
        if (heroKnown[_key(h3[0])] || heroKnown[_key(h3[1])]) continue;
        if (holeTier(h3) <= Math.min(6, Math.max(1, tier))) p3.push(h3);
      }
    return p3;
  });
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var pSum = 0;
  pRaise.forEach(function (pv0) { pSum += pv0; });
  var pMean = holdings.length ? pSum / holdings.length : 0;
  if (pMean > 0 && pMean < 0.05) {
    var pScale = 0.05 / pMean;
    pRaise = pRaise.map(function (pv0) { return Math.min(1, pv0 * pScale); });
  }
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pRaise[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var picked = {};
    picked[_key(vh[0])] = 1; picked[_key(vh[1])] = 1;
    var hands = [vh];
    var ok = true;
    for (var e = 0; e < extraPools.length; e++) {
      var h2 = null;
      for (var t = 0; t < 60; t++) {
        var cand;
        if (extraPools[e]) cand = extraPools[e][Math.floor(rnd() * extraPools[e].length)];
        else {
          var a2 = Math.floor(rnd() * rest.length);
          var b2 = Math.floor(rnd() * rest.length);
          if (a2 === b2) continue;
          cand = [rest[a2], rest[b2]];
        }
        if (heroKnown[_key(cand[0])] || heroKnown[_key(cand[1])]) continue;
        if (!picked[_key(cand[0])] && !picked[_key(cand[1])]) { h2 = cand; break; }
      }
      if (!h2) { ok = false; break; }
      picked[_key(h2[0])] = 1; picked[_key(h2[1])] = 1;
      hands.push(h2);
    }
    if (!ok) continue;
    var pool = deck.filter(function (c) { return !picked[_key(c)]; });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(full)).score;
    var best = true, strict = true;
    hands.forEach(function (hh) {
      var os2 = evaluate7Fast(hh.concat(full)).score;
      if (os2 > myScore) { best = false; strict = false; }
      else if (os2 === myScore) strict = false;
    });
    acc++;
    wTot += 1;
    if (strict) wEq += 1;
    else if (best) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function raiseMultiSeed(hole, community, aggression, bluff, stubborn, needV, extraTiers, villainId) {
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000) + Math.round(stubborn * 1000) + Math.round(needV * 1000) + (villainId ? villainId.length : 0)) % 2147483647;
  (extraTiers || []).forEach(function (t) { seed = (seed * 31 + (t || 0)) % 2147483647; });
  return seed;
}
function raiseMultiMargin(community, stubborn, stackFrac, friendly) {
  return (0.5 - stubborn) * 0.12 + (community.length === 5 ? 0.03 : 0) -
    Math.min(0.12, raiseStackDiscount(stackFrac, friendly) * 0.25);
}
function estimateEquityVsRaiseRangeMulti(hole, community, aggression, bluff, stubborn, needV, station, extraTiers, stackFrac, friendly, checkedFirst) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' || typeof needV !== 'number') return null;
  var margin = raiseMultiMargin(community, stubborn, stackFrac, friendly);
  var nOpp = Math.min(3, (extraTiers || []).length + 1);
  return raiseMultiCore(hole, community, extraTiers,
    raiseMultiSeed(hole, community, aggression, bluff, stubborn, needV, extraTiers, null) +
      (checkedFirst ? 434000 : 0),
    function (h, ms, eqN) {
      var p = raiseProbMulti(h, ms, eqN, community, aggression, bluff, margin, needV, station);
      if (checkedFirst) p *= checkProbGeneric(h, ms, eqN, community, aggression, bluff, nOpp);
      return p;
    });
}
function customRaiseProbMulti(villainId, holding, ms, eqN, community, aggression, bluff, margin, needV, shove) {
  if (villainId === 'nathan') return 0;
  if (villainId === 'alice') return ms > 0.78 ? 0.40 : 0;
  var pGen = raiseProbMulti(holding, ms, eqN, community, aggression, bluff, margin, needV, false);
  if (villainId === 'rohan') {
    if (ms <= 0.60) return 0;
    var valueGate = Math.max(needV + margin, 0.74);
    var pValue = aggression * 0.55 * normCdf((eqN - valueGate) / 0.043);
    return NEVER_RAISE_MONSTER_PASS * pValue;
  }
  if (villainId === 'amogh') {
    if (shove === true) return ms > 0.78 ? 0.6 : 0;
    if (shove === false) return ms > 0.78 ? 0.4 * pGen : pGen;
    return ms > 0.78 ? 0.6 + 0.4 * pGen : pGen;
  }
  return pGen;
}
function estimateEquityVsRaiseRangeCustomMulti(hole, community, villainId, aggression, bluff, stubborn, needV, shove, extraTiers, stackFrac, friendly, checkedFirst) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' || typeof needV !== 'number') return null;
  if (villainId === 'nathan') return null;
  var margin = raiseMultiMargin(community, stubborn, stackFrac, friendly);
  var nOppC = Math.min(3, (extraTiers || []).length + 1);
  return raiseMultiCore(hole, community, extraTiers,
    raiseMultiSeed(hole, community, aggression, bluff, stubborn, needV, extraTiers, villainId) +
      (checkedFirst ? 435000 : 0),
    function (h, ms, eqN) {
      var p = customRaiseProbMulti(villainId, h, ms, eqN, community, aggression, bluff, margin, needV, shove);
      if (checkedFirst) p *= checkProbCustom(villainId, h, ms, eqN, community, aggression, bluff, nOppC);
      return p;
    });
}
function raiseProbShoveShortParts(holding, ms, eq1, community, aggression, bluff, margin, needV, station, shoveRatio) {
  var d = detectDraws(holding, community);
  var foldMs = station ? 0.15 : 0.30;
  var foldNeed = station ? 0.30 : 0.25;
  if (ms < foldMs && !d.flushDraw && !d.oesd && needV >= foldNeed) return null;
  var pSpr = (0.35 + aggression * 0.45) * normCdf((eq1 - 0.70) / 0.043);
  var valueGate = Math.max(needV + margin, 0.74);
  var pValue = (ms > 0.55 ? aggression * 0.55 : aggression * 0.22) * normCdf((eq1 - valueGate) / 0.043);
  var pBluff = 0;
  if (ms > 0.22) {
    var band = normCdf((eq1 - 0.25) / 0.043) - normCdf((eq1 - needV - margin) / 0.043);
    if (band > 0) pBluff = bluff * 0.16 * band;
  }
  var valueClamp = shoveRatio <= 0.7 ? 1 : shoveRatio >= 1.2 ? 0 : (1.2 - shoveRatio) / 0.5;
  var bluffClamp = shoveRatio <= 0.9 ? 1 : 0;
  return { pSpr: pSpr, pValue: pValue * valueClamp, pBluff: pBluff * bluffClamp };
}
function raiseProbShoveShort(holding, ms, eq1, community, aggression, bluff, margin, needV, station, shoveRatio) {
  var parts = raiseProbShoveShortParts(holding, ms, eq1, community, aggression, bluff, margin, needV, station, shoveRatio);
  if (!parts) return 0;
  return parts.pSpr + (1 - parts.pSpr) * (parts.pValue + parts.pBluff);
}
function customRaiseProbShoveShort(villainId, holding, ms, eq1, community, aggression, bluff, margin, needV, shoveRatio) {
  if (villainId === 'nathan') return 0;
  if (villainId === 'alice') return ms > 0.78 ? 0.40 : 0;
  var parts = raiseProbShoveShortParts(holding, ms, eq1, community, aggression, bluff, margin, needV, false, shoveRatio);
  if (!parts) return 0;
  var pGen = parts.pSpr + (1 - parts.pSpr) * (parts.pValue + parts.pBluff);
  if (villainId === 'rohan') {
    if (ms <= 0.60) return 0;
    return NEVER_RAISE_MONSTER_PASS * (parts.pSpr + (1 - parts.pSpr) * parts.pValue);
  }
  if (villainId === 'amogh') return ms > 0.78 ? 0.6 + 0.4 * pGen : pGen;
  return pGen;
}
function estimateEquityVsRaiseShoveShortCustom(hole, community, villainId, aggression, bluff, stubborn, needV, stackFrac, friendly, shoveRatio, checkedFirst) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' ||
      typeof needV !== 'number' || typeof shoveRatio !== 'number' || !(shoveRatio > 0)) return null;
  if (villainId === 'nathan') return null;
  var margin = raiseMultiMargin(community, stubborn, stackFrac, friendly);
  var seed = raiseMultiSeed(hole, community, aggression, bluff, stubborn, needV, [], villainId) +
    Math.round(shoveRatio * 1000) + (checkedFirst ? 435000 : 0);
  return raiseMultiCore(hole, community, [], seed,
    function (h, ms, eq1) {
      var p = customRaiseProbShoveShort(villainId, h, ms, eq1, community, aggression, bluff, margin, needV, shoveRatio);
      if (checkedFirst) p *= checkProbCustom(villainId, h, ms, eq1, community, aggression, bluff, 1);
      return p;
    });
}
function estimateEquityVsRaiseShoveShort(hole, community, aggression, bluff, stubborn, needV, station, stackFrac, friendly, shoveRatio, checkedFirst) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' ||
      typeof needV !== 'number' || typeof shoveRatio !== 'number' || !(shoveRatio > 0)) return null;
  var margin = raiseMultiMargin(community, stubborn, stackFrac, friendly);
  var seed = raiseMultiSeed(hole, community, aggression, bluff, stubborn, needV, [], null) +
    Math.round(shoveRatio * 1000) + (checkedFirst ? 434000 : 0);
  return raiseMultiCore(hole, community, [], seed,
    function (h, ms, eq1) {
      var p = raiseProbShoveShort(h, ms, eq1, community, aggression, bluff, margin, needV, station, shoveRatio);
      if (checkedFirst) p *= checkProbGeneric(h, ms, eq1, community, aggression, bluff, 1);
      return p;
    });
}
function estimateEquityVsRaiseShoveShortMulti(hole, community, aggression, bluff, stubborn, needV, station, extraTiers, stackFrac, friendly, shoveRatio, checkedFirst) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' ||
      typeof needV !== 'number' || typeof shoveRatio !== 'number' || !(shoveRatio > 0)) return null;
  var margin = raiseMultiMargin(community, stubborn, stackFrac, friendly);
  var seed = raiseMultiSeed(hole, community, aggression, bluff, stubborn, needV, extraTiers, null) +
    Math.round(shoveRatio * 1000) + (checkedFirst ? 434000 : 0);
  var nOppS = Math.min(3, (extraTiers || []).length + 1);
  return raiseMultiCore(hole, community, extraTiers, seed,
    function (h, ms, eqN) {
      var m = margin + (ms < 0.45 && !station ? 0.08 : 0);
      var parts = raiseProbShoveShortParts(h, ms, eqN, community, aggression, bluff, m, needV, station, shoveRatio);
      if (!parts) return 0;
      var p = parts.pSpr + (1 - parts.pSpr) * (parts.pValue + parts.pBluff);
      if (checkedFirst) p *= checkProbGeneric(h, ms, eqN, community, aggression, bluff, nOppS);
      return p;
    });
}
function estimateEquityVsRaiseShoveShortCustomMulti(hole, community, villainId, aggression, bluff, stubborn, needV, extraTiers, stackFrac, friendly, shoveRatio, checkedFirst) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number' || typeof stubborn !== 'number' ||
      typeof needV !== 'number' || typeof shoveRatio !== 'number' || !(shoveRatio > 0)) return null;
  if (villainId === 'nathan') return null;
  var margin = raiseMultiMargin(community, stubborn, stackFrac, friendly);
  var seed = raiseMultiSeed(hole, community, aggression, bluff, stubborn, needV, extraTiers, villainId) +
    Math.round(shoveRatio * 1000) + (checkedFirst ? 435000 : 0);
  var nOppCS = Math.min(3, (extraTiers || []).length + 1);
  return raiseMultiCore(hole, community, extraTiers, seed,
    function (h, ms, eqN) {
      if (villainId === 'alice') return ms > 0.78 ? 0.40 : 0;
      var m = margin + (ms < 0.45 ? 0.08 : 0);
      var parts = raiseProbShoveShortParts(h, ms, eqN, community, aggression, bluff, m, needV, false, shoveRatio);
      if (!parts) return 0;
      var pGen = parts.pSpr + (1 - parts.pSpr) * (parts.pValue + parts.pBluff);
      if (villainId === 'rohan') {
        if (ms <= 0.60) return 0;
        var pRohan = NEVER_RAISE_MONSTER_PASS * (parts.pSpr + (1 - parts.pSpr) * parts.pValue);
        if (checkedFirst) pRohan *= checkProbCustom(villainId, h, ms, eqN, community, aggression, bluff, nOppCS);
        return pRohan;
      }
      var pOut;
      if (villainId === 'amogh') pOut = ms > 0.78 ? 0.6 + 0.4 * pGen : pGen;
      else pOut = pGen;
      if (checkedFirst) pOut *= checkProbCustom(villainId, h, ms, eqN, community, aggression, bluff, nOppCS);
      return pOut;
    });
}
function isWetBoard(community) {
  var suits = [0, 0, 0, 0];
  community.forEach(function (c) { suits[c.s]++; });
  if (suits.some(function (n) { return n === 3; })) return true;
  var seen = {};
  community.forEach(function (c) { seen[c.r] = true; });
  var rs = Object.keys(seen).map(Number).sort(function (a, b) { return a - b; });
  for (var i = 0; i + 2 < rs.length; i++) {
    if (rs[i + 2] - rs[i] <= 4) return true;
  }
  return false;
}
function customBetProb(villainId, holding, ms, eq1, community, aggression, bluff, isRiver, isMulti) {
  if (villainId === 'alice') {
    if (ms >= 0.52) return 1;
    if (eq1 < 0.62) return 0;
    if (ms < 0.40) return 0.35;
    return 0.60;
  }
  if (villainId === 'nathan') {
    return ms > 0.78 ? (isRiver ? 0.75 : 1) : 0;
  }
  if (villainId === 'amogh') {
    var betLine = 0.62 - aggression * 0.12 + (isRiver ? 0.04 : 0);
    var wantsBet = eq1 > betLine || ms > 0.74;
    var d = detectDraws(holding, community);
    var hasDraw = d.flushDraw || d.oesd;
    if (ms >= 0.3 && ms <= 0.6 && !isRiver && !hasDraw) return wantsBet ? 0.3 : 0;
    if (!wantsBet) {
      if (ms >= 0.3) return 0;
      var bluffP = bluff * (isMulti ? 0.12 : 0.30) * (isRiver ? 1 : 0.55);
      return (hasDraw && ms < 0.55) ? bluffP * 0.65 : 0;
    }
    return (hasDraw && ms < 0.55) ? 0.65 : 1;
  }
  if (villainId === 'donald') {
    var dd = detectDraws(holding, community);
    var hasDrawD = dd.flushDraw || dd.oesd;
    var hasGutD = !hasDrawD && dd.gutshot;
    var pDraw = (hasDrawD && ms < 0.55) ? 0.65 : 0;
    var pWet = (ms >= 0.4 && ms < 0.78 && isWetBoard(community) && !isRiver) ? 0.7 : 0;
    var betLineD = 0.62 - aggression * 0.22 + (isRiver ? 0.04 : 0);
    var semiD = 0;
    if (hasDrawD && ms < 0.55) semiD = 0.25 + aggression * 0.35;
    else if (hasGutD && ms < 0.55) semiD = 0.12 + aggression * 0.2;
    var pGenD = 0;
    if (ms > 0.74) pGenD = 1;
    else if (ms >= 0.55 && eq1 > betLineD) pGenD = 1;
    else if (semiD > 0) pGenD = semiD;
    else if (ms >= 0.4 && ms < 0.55 && eq1 > betLineD) pGenD = 0.45 + aggression * 0.25;
    else if (ms < 0.55) pGenD = bluff * (isMulti ? 0.10 : (0.22 + bluff * 0.25)) * (isRiver ? 1 : 0.55);
    var baseD = pDraw + (1 - pDraw) * pWet;
    return baseD + (1 - baseD) * pGenD;
  }
  return 0;
}
function estimateEquityVsBettingRangeCustom(hole, community, villainId, aggression, bluff, priorBets) {
  if (!hole || !community || community.length !== 5) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
          keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      tot++;
      if (scores[a] > scores[b]) sc += 1;
      else if (scores[a] === scores[b]) sc += 0.5;
    }
    var eq1 = tot ? sc / tot : 0;
    var p = customBetProb(villainId, pool[a], mss[a], eq1, community, aggression, bluff, true) *
      priorLeadBetFactorCustom(pool[a], community, priorBets, villainId, aggression, bluff, 1);
    if (p <= 0) continue;
    wTot += p;
    if (myScore > scores[a]) wEq += p;
    else if (myScore === scores[a]) wEq += p * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function customShoveBetProb(villainId, ms) {
  if (ms <= 0.78) return 0;
  if (villainId === 'amogh') return 0.45;
  if (villainId === 'alice') return 0.30;
  return 0;
}
function estimateEquityVsBettingRangeCustomShove(hole, community, villainId, aggression, bluff, priorBets) {
  if (!hole || !community || community.length !== 5) return null;
  if (villainId !== 'amogh' && villainId !== 'alice') return null;
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var p = customShoveBetProb(villainId, mss[a]) *
      priorLeadBetFactorCustom(pool[a], community, priorBets, villainId, aggression, bluff, 1);
    if (p <= 0) continue;
    wTot += p;
    if (myScore > scores[a]) wEq += p;
    else if (myScore === scores[a]) wEq += p * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeCustomPostflop(hole, community, villainId, aggression, bluff, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000) + villainId.length) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var holdings = [];
  var pBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 100; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 100;
      pBet.push(customBetProb(villainId, h, ms, eq1, community, aggression, bluff, false) *
        priorLeadBetFactorCustom(h, community, priorBets, villainId, aggression, bluff, 1));
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeCustomShovePostflop(hole, community, villainId, aggression, bluff, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (villainId !== 'amogh' && villainId !== 'alice') return null;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + villainId.length) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var holdings = [];
  var pBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var p = customShoveBetProb(villainId, ms) *
        priorLeadBetFactorCustom(h, community, priorBets, villainId, aggression, bluff, 1);
      if (p <= 0) continue;
      holdings.push(h);
      pBet.push(p);
    }
  }
  if (!holdings.length) return null;
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    if (rnd() > pBet[idx]) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function genericBigProb(ms, eq1, holding, community, aggression, bluff, friendly, isRiver) {
  function bigProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 0.7 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function bigProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return bigProbRaw(frac);
  }
  function bigProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += bigProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var betLine = 0.62 - aggression * 0.22 + (isRiver ? 0.04 : 0);
  var bluffP = bluff * (0.22 + bluff * 0.25) * (isRiver ? 1 : 0.55);
  if (ms > 0.74) return bigProb(0.65 + aggression * 0.25);
  if (ms >= 0.55) return bigProb(0.5 + aggression * 0.25);
  var ld = detectDraws(holding, community);
  if (!isRiver && (ld.flushDraw || ld.oesd || ld.gutshot)) return bigProbRange(0.55, 0.75);
  if (ms >= 0.40) {
    var ph = normCdf((eq1 - betLine) / (isRiver ? 0.043 : 0.05));
    var pWeak = ph * (0.45 + aggression * 0.25);
    var pBluff = (1 - ph) * bluffP;
    if (pWeak + pBluff <= 0) return 0;
    return (pWeak * bigProbRange(0.4, 0.6) + pBluff * bigProb(0.65)) / (pWeak + pBluff);
  }
  return bigProb(0.65);
}
function genericOverProb(ms, eq1, holding, community, aggression, bluff, friendly, isRiver) {
  function overProbRaw(frac) {
    if (!(frac > 0)) return 0;
    var x = 1.2 / frac;
    if (x <= 0.85) return 1;
    if (x >= 1.15) return 0;
    return (1.15 - x) / 0.3;
  }
  function overProb(frac) {
    if (friendly) frac = Math.min(1.2, frac * 1.25);
    return overProbRaw(frac);
  }
  function overProbRange(lo, hi) {
    if (friendly) { lo = Math.min(1.2, lo * 1.25); hi = Math.min(1.2, hi * 1.25); }
    var steps = 100, tot = 0;
    for (var q = 0; q < steps; q++) tot += overProbRaw(lo + (hi - lo) * (q + 0.5) / steps);
    return tot / steps;
  }
  var betLine = 0.62 - aggression * 0.22 + (isRiver ? 0.04 : 0);
  var bluffP = bluff * (0.22 + bluff * 0.25) * (isRiver ? 1 : 0.55);
  if (ms > 0.74) return overProb(0.65 + aggression * 0.25);
  if (ms >= 0.55) return overProb(0.5 + aggression * 0.25);
  var ld = detectDraws(holding, community);
  if (!isRiver && (ld.flushDraw || ld.oesd || ld.gutshot)) return overProbRange(0.55, 0.75);
  if (ms >= 0.40) {
    var ph = normCdf((eq1 - betLine) / (isRiver ? 0.043 : 0.05));
    var pWeak = ph * (0.45 + aggression * 0.25);
    var pBluff = (1 - ph) * bluffP;
    if (pWeak + pBluff <= 0) return 0;
    return (pWeak * overProbRange(0.4, 0.6) + pBluff * overProb(0.65)) / (pWeak + pBluff);
  }
  return overProb(0.65);
}
function donaldSizeSplit(holding, ms, eq1, community, aggression, bluff, friendly, isRiver, isMulti) {
  var dd = detectDraws(holding, community);
  var hasDrawD = dd.flushDraw || dd.oesd;
  var hasGutD = !hasDrawD && dd.gutshot;
  var pDraw = (hasDrawD && ms < 0.55) ? 0.65 : 0;
  var pWet = (ms >= 0.4 && ms < 0.78 && isWetBoard(community) && !isRiver) ? 0.7 : 0;
  var betLineD = 0.62 - aggression * 0.22 + (isRiver ? 0.04 : 0);
  var semiD = 0;
  if (hasDrawD && ms < 0.55) semiD = 0.25 + aggression * 0.35;
  else if (hasGutD && ms < 0.55) semiD = 0.12 + aggression * 0.2;
  var pGenD = 0;
  if (ms > 0.74) pGenD = 1;
  else if (ms >= 0.55 && eq1 > betLineD) pGenD = 1;
  else if (semiD > 0) pGenD = semiD;
  else if (ms >= 0.4 && ms < 0.55 && eq1 > betLineD) pGenD = 0.45 + aggression * 0.25;
  else if (ms < 0.55) pGenD = bluff * (isMulti ? 0.10 : (0.22 + bluff * 0.25)) * (isRiver ? 1 : 0.55);
  var baseD = pDraw + (1 - pDraw) * pWet;
  var pBigGen = genericBigProb(ms, eq1, holding, community, aggression, bluff, friendly, isRiver);
  var pOverGen = genericOverProb(ms, eq1, holding, community, aggression, bluff, friendly, isRiver);
  return [(1 - baseD) * pGenD * (1 - pBigGen),
    pDraw + (1 - baseD) * pGenD * (pBigGen - pOverGen),
    (1 - pDraw) * pWet + (1 - baseD) * pGenD * pOverGen];
}
function customSizeSplit(villainId, holding, ms, eq1, community, aggression, bluff, friendly, isRiver, isMulti) {
  if (villainId === 'donald')
    return donaldSizeSplit(holding, ms, eq1, community, aggression, bluff, friendly, isRiver, isMulti);
  if (villainId === 'alice') {
    var pA = customBetProb(villainId, holding, ms, eq1, community, aggression, bluff, isRiver, isMulti);
    var keepA = ms > 0.78 ? 0.7 : 1;
    return [pA * keepA * 0.5, 0, pA * keepA * 0.5];
  }
  if (villainId === 'amogh') {
    var pM = customBetProb(villainId, holding, ms, eq1, community, aggression, bluff, isRiver, isMulti);
    var keepM = ms > 0.78 ? 0.55 : 1;
    return [0, 0, pM * keepM];
  }
  if (villainId === 'nathan') {
    if (!isRiver) return [0, 0, 0];
    return ms > 0.78 ? [0.585, 0, 0] : [0, 0, 0];
  }
  return [0, 0, 0];
}
function estimateEquityVsBettingRangeCustomSmall(hole, community, villainId, aggression, bluff, friendly, priorBets) {
  if (!hole || !community || community.length !== 5) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  if (villainId !== 'donald') return null;
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
          keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      tot++;
      if (scores[a] > scores[b]) sc += 1;
      else if (scores[a] === scores[b]) sc += 0.5;
    }
    var eq1 = tot ? sc / tot : 0;
    var p = donaldSizeSplit(pool[a], mss[a], eq1, community, aggression, bluff, friendly, true)[0] *
      priorLeadBetFactorCustom(pool[a], community, priorBets, villainId, aggression, bluff, 1);
    if (p <= 0) continue;
    wTot += p;
    if (myScore > scores[a]) wEq += p;
    else if (myScore === scores[a]) wEq += p * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeCustomBig(hole, community, villainId, aggression, bluff, friendly, priorBets) {
  if (!hole || !community || community.length !== 5) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  if (villainId !== 'donald') return null;
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var tot = 0, sc = 0;
    for (var b = 0; b < pool.length; b++) {
      if (b === a) continue;
      if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
          keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
      tot++;
      if (scores[a] > scores[b]) sc += 1;
      else if (scores[a] === scores[b]) sc += 0.5;
    }
    var eq1 = tot ? sc / tot : 0;
    var p = donaldSizeSplit(pool[a], mss[a], eq1, community, aggression, bluff, friendly, true)[1] *
      priorLeadBetFactorCustom(pool[a], community, priorBets, villainId, aggression, bluff, 1);
    if (p <= 0) continue;
    wTot += p;
    if (myScore > scores[a]) wEq += p;
    else if (myScore === scores[a]) wEq += p * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeCustomOver(hole, community, villainId, aggression, bluff, friendly, priorBets) {
  if (!hole || !community || community.length !== 5) return null;
  if (villainId !== 'donald' && villainId !== 'alice' && villainId !== 'amogh') return null;
  if (villainId !== 'donald' && (typeof aggression !== 'number' || typeof bluff !== 'number')) return null;
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var deck = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) deck.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < deck.length; i++)
    for (var j = i + 1; j < deck.length; j++) pool.push([deck[i], deck[j]]);
  var scores = pool.map(function (h) { return evaluate7Fast(h.concat(community)).score; });
  var mss = pool.map(function (h) { return madeStrength(h, community); });
  var keys = pool.map(function (h) { return [_key(h[0]), _key(h[1])]; });
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var wTot = 0, wEq = 0;
  for (var a = 0; a < pool.length; a++) {
    if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;
    var p = 1;
    if (villainId === 'donald') {
      if (mss[a] <= 0.74) continue;
    } else {
      var tot = 0, sc = 0;
      for (var b = 0; b < pool.length; b++) {
        if (b === a) continue;
        if (keys[b][0] === keys[a][0] || keys[b][0] === keys[a][1] ||
            keys[b][1] === keys[a][0] || keys[b][1] === keys[a][1]) continue;
        tot++;
        if (scores[a] > scores[b]) sc += 1;
        else if (scores[a] === scores[b]) sc += 0.5;
      }
      var eq1 = tot ? sc / tot : 0;
      p = customSizeSplit(villainId, pool[a], mss[a], eq1, community, aggression, bluff, friendly, true, false)[2];
      if (p <= 0) continue;
    }
    p *= priorLeadBetFactorCustom(pool[a], community, priorBets, villainId, aggression, bluff, 1);
    if (p <= 0) continue;
    wTot += p;
    if (myScore > scores[a]) wEq += p;
    else if (myScore === scores[a]) wEq += p * 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeCustomOverMulti(hole, community, villainId, aggression, bluff, friendly, extraTiers, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (!(villainId === 'donald' && community.length === 5))
    return customMultiSlice(hole, community, villainId, aggression, bluff, friendly, extraTiers, 2, priorBets);
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + villainId.length) % 2147483647;
  (extraTiers || []).forEach(function (t) { seed = (seed * 31 + (t || 0)) % 2147483647; });
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var pool = [];
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      if (madeStrength(h, community) > 0.74) pool.push(h);
    }
  if (!pool.length) return null;
  var extraPools = (extraTiers || []).map(function (tier) {
    if (!tier) return null;
    var p3 = [];
    for (var i3 = 0; i3 < rest.length; i3++)
      for (var j3 = i3 + 1; j3 < rest.length; j3++) {
        var h3 = [rest[i3], rest[j3]];
        if (heroKnown[_key(h3[0])] || heroKnown[_key(h3[1])]) continue;
        if (holeTier(h3) <= Math.min(6, Math.max(1, tier))) p3.push(h3);
      }
    return p3;
  });
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var vh = pool[Math.floor(rnd() * pool.length)];
    if (rnd() > priorLeadBetFactorCustom(vh, community, priorBets, villainId, aggression, bluff,
        Math.min(3, (extraTiers || []).length + 1))) continue;
    var picked = {};
    picked[_key(vh[0])] = 1; picked[_key(vh[1])] = 1;
    var hands = [vh];
    var ok = true;
    for (var e = 0; e < extraPools.length; e++) {
      var h2 = null;
      for (var t = 0; t < 60; t++) {
        var cand;
        if (extraPools[e]) cand = extraPools[e][Math.floor(rnd() * extraPools[e].length)];
        else {
          var a2 = Math.floor(rnd() * rest.length);
          var b2 = Math.floor(rnd() * rest.length);
          if (a2 === b2) continue;
          cand = [rest[a2], rest[b2]];
        }
        if (heroKnown[_key(cand[0])] || heroKnown[_key(cand[1])]) continue;
        if (!picked[_key(cand[0])] && !picked[_key(cand[1])]) { h2 = cand; break; }
      }
      if (!h2) { ok = false; break; }
      picked[_key(h2[0])] = 1; picked[_key(h2[1])] = 1;
      hands.push(h2);
    }
    if (!ok) continue;
    var best = true, strict = true;
    hands.forEach(function (hh) {
      var os = evaluate7Fast(hh.concat(community)).score;
      if (os > myScore) { best = false; strict = false; }
      else if (os === myScore) strict = false;
    });
    acc++;
    wTot += 1;
    if (best) wEq += strict ? 1 : 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeCustomSmallPostflop(hole, community, villainId, aggression, bluff, friendly, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  if (villainId !== 'donald') return null;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000) + villainId.length) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var holdings = [];
  var pBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 100; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 100;
      pBet.push(donaldSizeSplit(h, ms, eq1, community, aggression, bluff, friendly, false)[0] *
        priorLeadBetFactorCustom(h, community, priorBets, villainId, aggression, bluff, 1));
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeCustomBigPostflop(hole, community, villainId, aggression, bluff, friendly, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  if (villainId !== 'donald') return null;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000) + villainId.length) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var holdings = [];
  var pBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 100; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 100;
      pBet.push(donaldSizeSplit(h, ms, eq1, community, aggression, bluff, friendly, false)[1] *
        priorLeadBetFactorCustom(h, community, priorBets, villainId, aggression, bluff, 1));
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeCustomOverPostflop(hole, community, villainId, aggression, bluff, friendly, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000) + villainId.length) % 2147483647;
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var holdings = [];
  var pBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);
      var wins = 0;
      for (var q = 0; q < 100; q++) {
        var need = boardNeed + 2;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var opp = [rem[boardNeed], rem[boardNeed + 1]];
        var hs = evaluate7Fast(h.concat(board2)).score;
        var os = evaluate7Fast(opp.concat(board2)).score;
        if (hs > os) wins += 1;
        else if (hs === os) wins += 0.5;
      }
      var eq1 = wins / 100;
      pBet.push(customSizeSplit(villainId, h, ms, eq1, community, aggression, bluff, friendly, false, false)[2] *
        priorLeadBetFactorCustom(h, community, priorBets, villainId, aggression, bluff, 1));
    }
  }
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var pool = deck.filter(function (c) { return _key(c) !== _key(vh[0]) && _key(c) !== _key(vh[1]); });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var j2 = d2 + Math.floor(rnd() * (pool.length - d2));
      var tmp2 = pool[d2]; pool[d2] = pool[j2]; pool[j2] = tmp2;
    }
    var full = community.concat(pool.slice(0, boardNeed));
    var hs2 = evaluate7Fast(hole.concat(full)).score;
    var vs2 = evaluate7Fast(vh.concat(full)).score;
    acc++;
    wTot += 1;
    if (hs2 > vs2) wEq += 1;
    else if (hs2 === vs2) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function customMultiSlice(hole, community, villainId, aggression, bluff, friendly, extraTiers, sliceIdx, priorBets) {
  if (!hole || !community || (community.length !== 3 && community.length !== 4 && community.length !== 5)) return null;
  if (typeof aggression !== 'number' || typeof bluff !== 'number') return null;
  var boardNeed = 5 - community.length;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + Math.round(aggression * 1000) + Math.round(bluff * 1000) + villainId.length) % 2147483647;
  (extraTiers || []).forEach(function (t) { seed = (seed * 31 + (t || 0)) % 2147483647; });
  var rnd = seededRnd(seed);
  var boardKnown = {};
  community.forEach(function (c) { boardKnown[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!boardKnown[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var heroKnown = {};
  hole.forEach(function (c) { heroKnown[_key(c)] = 1; });
  var nOpp = Math.min(3, (extraTiers || []).length + 1);
  var holdings = [];
  var pBet = [];
  for (var i = 0; i < rest.length; i++) {
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (heroKnown[_key(h[0])] || heroKnown[_key(h[1])]) continue;
      holdings.push(h);
      var ms = madeStrengthEv(evaluate7Fast(h.concat(community)), h, community);
      var rem = [];
      for (var k = 0; k < rest.length; k++) {
        if (k === i || k === j) continue;
        rem.push(rest[k]);
      }
      var wins = 0;
      for (var q = 0; q < 100; q++) {
        var need = boardNeed + 2 * nOpp;
        for (var d = 0; d < need; d++) {
          var jj = d + Math.floor(rnd() * (rem.length - d));
          var tmp = rem[d]; rem[d] = rem[jj]; rem[jj] = tmp;
        }
        var board2 = community.concat(rem.slice(0, boardNeed));
        var hs = evaluate7Fast(h.concat(board2)).score;
        var win = true, tie = false;
        for (var o = 0; o < nOpp; o++) {
          var opp = [rem[boardNeed + o * 2], rem[boardNeed + o * 2 + 1]];
          var os = evaluate7Fast(opp.concat(board2)).score;
          if (os > hs) { win = false; break; }
          if (os === hs) tie = true;
        }
        if (win) wins += tie ? 0.5 : 1;
      }
      var eq1 = wins / 100;
      pBet.push((sliceIdx == null ? customBetProb(villainId, h, ms, eq1, community, aggression, bluff, community.length === 5, nOpp > 1) : customSizeSplit(villainId, h, ms, eq1, community, aggression, bluff, friendly, community.length === 5, nOpp > 1)[sliceIdx]) *
        priorLeadBetFactorCustom(h, community, priorBets, villainId, aggression, bluff, nOpp));
    }
  }
  var extraPools = (extraTiers || []).map(function (tier) {
    if (!tier) return null;
    var p3 = [];
    for (var i3 = 0; i3 < rest.length; i3++)
      for (var j3 = i3 + 1; j3 < rest.length; j3++) {
        var h3 = [rest[i3], rest[j3]];
        if (heroKnown[_key(h3[0])] || heroKnown[_key(h3[1])]) continue;
        if (holeTier(h3) <= Math.min(6, Math.max(1, tier))) p3.push(h3);
      }
    return p3;
  });
  var deck = [];
  var hk = {};
  hole.concat(community).forEach(function (c) { hk[_key(c)] = 1; });
  for (var s2 = 0; s2 < 4; s2++)
    for (var r2 = 2; r2 <= 14; r2++)
      if (!hk[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
  var wTot = 0, wEq = 0, acc = 0, att = 0;
  while (acc < 6000 && att < 180000) {
    att++;
    var idx = Math.floor(rnd() * holdings.length);
    var vh = holdings[idx];
    var pv = pBet[idx];
    if (pv <= 0 || rnd() > pv) continue;
    var picked = {};
    picked[_key(vh[0])] = 1; picked[_key(vh[1])] = 1;
    var hands = [vh];
    var ok = true;
    for (var e = 0; e < extraPools.length; e++) {
      var h2 = null;
      for (var t = 0; t < 60; t++) {
        var cand;
        if (extraPools[e]) cand = extraPools[e][Math.floor(rnd() * extraPools[e].length)];
        else {
          var a2 = Math.floor(rnd() * rest.length);
          var b2 = Math.floor(rnd() * rest.length);
          if (a2 === b2) continue;
          cand = [rest[a2], rest[b2]];
        }
        if (heroKnown[_key(cand[0])] || heroKnown[_key(cand[1])]) continue;
        if (!picked[_key(cand[0])] && !picked[_key(cand[1])]) { h2 = cand; break; }
      }
      if (!h2) { ok = false; break; }
      picked[_key(h2[0])] = 1; picked[_key(h2[1])] = 1;
      hands.push(h2);
    }
    if (!ok) continue;
    var pool2 = deck.filter(function (c) { return !picked[_key(c)]; });
    for (var d2 = 0; d2 < boardNeed; d2++) {
      var jj2 = d2 + Math.floor(rnd() * (pool2.length - d2));
      var tmp2 = pool2[d2]; pool2[d2] = pool2[jj2]; pool2[jj2] = tmp2;
    }
    var full = community.concat(pool2.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(full)).score;
    var best = true, strict = true;
    hands.forEach(function (hh) {
      var os2 = evaluate7Fast(hh.concat(full)).score;
      if (os2 > myScore) { best = false; strict = false; }
      else if (os2 === myScore) strict = false;
    });
    acc++;
    wTot += 1;
    if (strict) wEq += 1;
    else if (best) wEq += 0.5;
  }
  if (!wTot) return null;
  return wEq / wTot;
}
function estimateEquityVsBettingRangeCustomMulti(hole, community, villainId, aggression, bluff, extraTiers, priorBets) {
  return customMultiSlice(hole, community, villainId, aggression, bluff, false, extraTiers, null, priorBets);
}
function estimateEquityVsBettingRangeCustomSmallMulti(hole, community, villainId, aggression, bluff, friendly, extraTiers, priorBets) {
  return customMultiSlice(hole, community, villainId, aggression, bluff, friendly, extraTiers, 0, priorBets);
}
function estimateEquityVsBettingRangeCustomBigMulti(hole, community, villainId, aggression, bluff, friendly, extraTiers, priorBets) {
  return customMultiSlice(hole, community, villainId, aggression, bluff, friendly, extraTiers, 1, priorBets);
}
function estimateEquityVsRangePostflop(hole, community, maxTier, iters) {
  iters = iters || 150;
  maxTier = Math.min(6, Math.max(1, maxTier || 3));
  if (community.length === 5) {
    var exact = estimateEquityVsRangePostflopExact(hole, community, maxTier);
    if (exact != null) return exact;
  }
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + maxTier) % 2147483647;
  var rnd = seededRnd(seed);
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });

  var pool = [];
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (holeTier(h) <= maxTier) pool.push(h);
    }
  if (!pool.length) return 0;
  var boardNeed = 5 - community.length;
  var score = 0;
  for (var k = 0; k < iters; k++) {
    var vh = pool[Math.floor(rnd() * pool.length)];
    var vknown = {};
    vknown[_key(vh[0])] = 1; vknown[_key(vh[1])] = 1;
    hole.concat(community).forEach(function (c) { vknown[_key(c)] = 1; });
    var deck = [];
    for (var s2 = 0; s2 < 4; s2++)
      for (var r2 = 2; r2 <= 14; r2++)
        if (!vknown[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });

    for (var d = 0; d < boardNeed; d++) {
      var jj = d + Math.floor(rnd() * (deck.length - d));
      var tmp = deck[d]; deck[d] = deck[jj]; deck[jj] = tmp;
    }
    var board = community.concat(deck.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(board)).score;
    var opScore = evaluate7Fast(vh.concat(board)).score;
    if (myScore > opScore) score += 1;
    else if (myScore === opScore) score += 0.5;
  }
  return score / iters;
}

function estimateEquityVsRangePostflopExact(hole, community, maxTier) {
  if (!hole || !community || community.length !== 5) return null;
  maxTier = Math.min(6, Math.max(1, maxTier || 3));
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var total = 0, score = 0;
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var h = [rest[i], rest[j]];
      if (holeTier(h) > maxTier) continue;
      total++;
      var os = evaluate7Fast(h.concat(community)).score;
      if (myScore > os) score += 1;
      else if (myScore === os) score += 0.5;
    }
  if (!total) return null;
  return score / total;
}

function estimateEquityVsRanges(hole, community, tiers, iters) {
  iters = iters || 300;
  var seed = 987654321;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  tiers.forEach(function (t) { seed = (seed * 31 + (t || 0)) % 2147483647; });
  var rnd = seededRnd(seed);
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var pools = tiers.map(function (tier) {
    if (!tier) return null;
    var p = [];
    for (var i = 0; i < rest.length; i++)
      for (var j = i + 1; j < rest.length; j++) {
        var h = [rest[i], rest[j]];
        if (holeTier(h) <= Math.min(6, Math.max(1, tier))) p.push(h);
      }
    return p;
  });
  var boardNeed = 5 - community.length;
  var score = 0, used = 0;
  for (var k = 0; k < iters; k++) {
    var picked = {}, hands = [], okHand = true;
    for (var o = 0; o < tiers.length; o++) {
      var h = null;
      for (var t = 0; t < 60; t++) {
        var cand;
        if (pools[o]) cand = pools[o][Math.floor(rnd() * pools[o].length)];
        else {
          var a = Math.floor(rnd() * rest.length);
          var b = Math.floor(rnd() * rest.length);
          if (a === b) continue;
          cand = [rest[a], rest[b]];
        }
        if (!picked[_key(cand[0])] && !picked[_key(cand[1])]) { h = cand; break; }
      }
      if (!h) { okHand = false; break; }
      picked[_key(h[0])] = 1; picked[_key(h[1])] = 1;
      hands.push(h);
    }
    if (!okHand) continue;
    var vknown = {};
    Object.keys(picked).forEach(function (kk) { vknown[kk] = 1; });
    hole.concat(community).forEach(function (c) { vknown[_key(c)] = 1; });
    var deck = [];
    for (var s2 = 0; s2 < 4; s2++)
      for (var r2 = 2; r2 <= 14; r2++)
        if (!vknown[_key({ r: r2, s: s2 })]) deck.push({ r: r2, s: s2 });
    for (var d = 0; d < boardNeed; d++) {
      var jj = d + Math.floor(rnd() * (deck.length - d));
      var tmp = deck[d]; deck[d] = deck[jj]; deck[jj] = tmp;
    }
    var board = community.concat(deck.slice(0, boardNeed));
    var myScore = evaluate7Fast(hole.concat(board)).score;
    var best = true, strict = true;
    hands.forEach(function (hh) {
      var os = evaluate7Fast(hh.concat(board)).score;
      if (os > myScore) { best = false; strict = false; }
      else if (os === myScore) strict = false;
    });
    if (strict) score += 1;
    else if (best) score += 0.5;
    used++;
  }
  return used ? score / used : 0;
}

function estimateEquityVsMadePool(hole, community, minCat) {
  if (!hole || !community || community.length < 5) return null;
  minCat = minCat || 3;
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var total = 0, score = 0;
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var vh = [rest[i], rest[j]];
      var op = evaluate7Fast(vh.concat(community));
      if (op.cat < minCat) continue;
      total++;
      if (myScore > op.score) score += 1;
      else if (myScore === op.score) score += 0.5;
    }
  if (!total) return null;
  return score / total;
}

function estimateEquityVsMadePoolMulti(hole, community, minCat, nOpp) {
  if (!hole || !community || community.length < 5) return null;
  nOpp = nOpp || 1;
  if (nOpp <= 1) return estimateEquityVsMadePool(hole, community, minCat);
  minCat = minCat || 3;
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var pool = [], scores = [];
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var vh = [rest[i], rest[j]];
      var op = evaluate7Fast(vh.concat(community));
      if (op.cat < minCat) continue;
      pool.push(vh);
      scores.push(op.score);
    }
  if (!pool.length) return null;
  var myScore = evaluate7Fast(hole.concat(community)).score;
  function scoreCombo(idx) {
    var beaten = true, tied = false;
    for (var k = 0; k < idx.length; k++) {
      if (scores[idx[k]] > myScore) { beaten = false; break; }
      if (scores[idx[k]] === myScore) tied = true;
    }
    if (!beaten) return 0;
    return tied ? 0.5 : 1;
  }
  function disjoint(idx) {
    var seen = {};
    for (var k = 0; k < idx.length; k++) {
      var h = pool[idx[k]];
      if (seen[_key(h[0])] || seen[_key(h[1])]) return false;
      seen[_key(h[0])] = 1;
      seen[_key(h[1])] = 1;
    }
    return true;
  }
  if (nOpp <= 3) {
    var total = 0, score = 0, idx = [];
    function walk(start, depth) {
      if (depth === nOpp) {
        if (!disjoint(idx)) return;
        total++;
        score += scoreCombo(idx);
        return;
      }
      for (var p = start; p < pool.length; p++) {
        idx.push(p);
        walk(p + 1, depth + 1);
        idx.pop();
      }
    }
    walk(0, 0);
    if (!total) return null;
    return score / total;
  }
  var seed = 1234567;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  var rnd = seededRnd(seed);
  var sims = 20000, sTotal = 0, sScore = 0;
  for (var n = 0; n < sims; n++) {
    var picked = [], used = {};
    var okHand = true;
    for (var o = 0; o < nOpp; o++) {
      var h = null;
      for (var t = 0; t < 200; t++) {
        var cand = pool[Math.floor(rnd() * pool.length)];
        if (!used[_key(cand[0])] && !used[_key(cand[1])]) { h = cand; break; }
      }
      if (!h) { okHand = false; break; }
      used[_key(h[0])] = 1;
      used[_key(h[1])] = 1;
      picked.push(pool.indexOf(h));
    }
    if (!okHand) continue;
    sTotal++;
    sScore += scoreCombo(picked);
  }
  if (!sTotal) return null;
  return sScore / sTotal;
}

function estimateEquityVsMadePoolMixed(hole, community, minCat, nOpp) {
  if (!hole || !community || community.length < 5) return null;
  nOpp = nOpp || 1;
  if (nOpp <= 1) return estimateEquityVsMadePool(hole, community, minCat);
  minCat = minCat || 3;
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var made = [], madeScores = [], all = [], allScores = [];
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var vh = [rest[i], rest[j]];
      var op = evaluate7Fast(vh.concat(community));
      all.push(vh); allScores.push(op.score);
      if (op.cat >= minCat) { made.push(vh); madeScores.push(op.score); }
    }
  if (!made.length) return null;
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var seed = 1234567;
  hole.concat(community).forEach(function (c) { seed = (seed * 31 + c.r * 7 + c.s) % 2147483647; });
  seed = (seed * 31 + nOpp) % 2147483647;
  var rnd = seededRnd(seed);
  var sims = 20000, sTotal = 0, sScore = 0;
  for (var n = 0; n < sims; n++) {
    var used = {};
    var bi = Math.floor(rnd() * made.length);
    used[_key(made[bi][0])] = 1; used[_key(made[bi][1])] = 1;
    var beaten = true, tied = false, okHand = true;
    if (madeScores[bi] > myScore) beaten = false;
    else if (madeScores[bi] === myScore) tied = true;
    for (var o = 1; o < nOpp && beaten; o++) {
      var h = null;
      for (var t = 0; t < 200; t++) {
        var cand = Math.floor(rnd() * all.length);
        if (!used[_key(all[cand][0])] && !used[_key(all[cand][1])]) { h = cand; break; }
      }
      if (h == null) { okHand = false; break; }
      used[_key(all[h][0])] = 1; used[_key(all[h][1])] = 1;
      if (allScores[h] > myScore) beaten = false;
      else if (allScores[h] === myScore) tied = true;
    }
    if (!okHand) continue;
    sTotal++;
    if (beaten) sScore += tied ? 0.5 : 1;
  }
  if (!sTotal) return null;
  return sScore / sTotal;
}

function estimateEquityVsMadePoolMixedExact(hole, community, minCat) {
  if (!hole || !community || community.length < 5) return null;
  minCat = minCat || 3;
  var known = {};
  hole.concat(community).forEach(function (c) { known[_key(c)] = 1; });
  var rest = [];
  for (var s = 0; s < 4; s++)
    for (var r = 2; r <= 14; r++)
      if (!known[_key({ r: r, s: s })]) rest.push({ r: r, s: s });
  var made = [], madeScores = [], all = [], allScores = [];
  for (var i = 0; i < rest.length; i++)
    for (var j = i + 1; j < rest.length; j++) {
      var vh = [rest[i], rest[j]];
      var op = evaluate7Fast(vh.concat(community));
      all.push(vh); allScores.push(op.score);
      if (op.cat >= minCat) { made.push(vh); madeScores.push(op.score); }
    }
  if (!made.length) return null;
  var myScore = evaluate7Fast(hole.concat(community)).score;
  var total = 0, score = 0;
  for (var a = 0; a < made.length; a++) {
    for (var b = 0; b < all.length; b++) {
      if (_key(all[b][0]) === _key(made[a][0]) || _key(all[b][0]) === _key(made[a][1]) ||
          _key(all[b][1]) === _key(made[a][0]) || _key(all[b][1]) === _key(made[a][1])) continue;
      total++;
      if (madeScores[a] > myScore || allScores[b] > myScore) continue;
      score += (madeScores[a] === myScore || allScores[b] === myScore) ? 0.5 : 1;
    }
  }
  if (!total) return null;
  return score / total;
}

function madeStrengthEv(ev, hole, community) {
  var base = 0;
  if (ev) {
    switch (ev.cat) {
      case 8: base = 1.0; break;
      case 7: base = 0.95; break;
      case 6: base = 0.88; break;
      case 5: base = 0.80; break;
      case 4: base = 0.72; break;
      case 3: base = 0.62 + (ev.kickers[0] / 14) * 0.06; break;
      case 2: base = 0.50 + (ev.kickers[0] / 14) * 0.08; break;
      case 1: {
        var pr = ev.kickers[0];
        var overpair = community.length >= 3 &&
          Math.min.apply(null, community.map(function (c) { return c.r; })) > 0 &&
          pr > Math.max.apply(null, community.map(function (c) { return c.r; }));
        base = 0.28 + (pr / 14) * 0.14 + (overpair ? 0.10 : 0) +
               (ev.kickers[1] / 14) * 0.03;
        break;
      }
      default: base = 0.05 + (ev.kickers[0] / 14) * 0.08;
    }
  } else {

    base = 0.55 - holeTier(hole) * 0.07;
  }
  var d = detectDraws(hole, community);
  if (d.flushDraw) base += 0.12;
  if (!ev || ev.cat < 4) {
    if (d.oesd) base += 0.10;
    else if (d.gutshot) base += 0.05;
  }
  base += d.overcards * 0.03;
  return Math.max(0, Math.min(1, base));
}

function madeStrength(hole, community) {
  var cards = hole.concat(community);
  var ev = cards.length >= 5 ? evaluate7Fast(cards) : null;
  return madeStrengthEv(ev, hole, community);
}

function detectDraws(hole, community) {

  if (!hole || !community) return { flushDraw: false, oesd: false, gutshot: false, overcards: 0 };
  var cards = hole.concat(community);
  var suitCount = [0, 0, 0, 0];
  cards.forEach(function (c) { suitCount[c.s]++; });
  var flushDraw = suitCount.some(function (n) { return n === 4; }) && community.length < 5;

  var uniq = {};
  cards.forEach(function (c) { uniq[c.r] = 1; if (c.r === 14) uniq[1] = 1; });
  var rs = Object.keys(uniq).map(Number).sort(function (a, b) { return a - b; });
  var oesd = false, gutshot = false;
  for (var i = 0; i + 3 < rs.length; i++) {
    var span = rs[i + 3] - rs[i];
    if (span === 3) { oesd = true; break; }
    if (span === 4 && !oesd) {

      gutshot = true;
    }
  }
  var overcards = 0;
  if (community.length >= 3) {
    var bmax = Math.max.apply(null, community.map(function (c) { return c.r; }));
    hole.forEach(function (c) { if (c.r > bmax) overcards++; });
  }
  return { flushDraw: flushDraw, oesd: oesd && community.length < 5, gutshot: gutshot && community.length < 5, overcards: overcards };
}

function holeTier(hole) {
  var a = hole[0], b = hole[1];
  var hi = Math.max(a.r, b.r), lo = Math.min(a.r, b.r);
  var suited = a.s === b.s, pair = a.r === b.r;
  if (pair) {
    if (hi >= 12) return 1;
    if (hi >= 10) return 2;
    if (hi >= 7) return 3;
    return 4;
  }
  var key = rankChar(hi) + rankChar(lo) + (suited ? 's' : 'o');
  var T1 = { 'AKs': 1 };
  var T2 = { 'AKo': 1, 'AQs': 1, 'AJs': 1, 'KQs': 1 };
  if (T1[key]) return 1;
  if (T2[key]) return 2;
  var T3 = { 'AQo': 1, 'AJo': 1, 'ATs': 1, 'KJs': 1, 'QJs': 1, 'JTs': 1, 'KQo': 1 };
  if (T3[key]) return 3;
  var T4 = {
    'ATo': 1, 'A9s': 1, 'A8s': 1, 'A7s': 1, 'A6s': 1, 'A5s': 1, 'A4s': 1, 'A3s': 1, 'A2s': 1,
    'KJo': 1, 'KQo': 0, 'KTs': 1, 'QJo': 1, 'QTs': 1, 'JTo': 1, 'J9s': 1, 'T9s': 1,
    '98s': 1, '87s': 1, '76s': 1, '65s': 1, 'KQd': 0
  };
  if (T4[key]) return 4;

  if (suited) return 5;
  if (hi >= 11 && lo >= 9) return 5;
  if (hi - lo <= 2 && hi >= 8) return 5;
  if (a.r === 14 || b.r === 14) return 5;
  return 6;
}

var TIER_NAMES = {
  1: 'Premium (QQ+, AK)',
  2: 'Strong (JJ-TT, AQ, KQ suited)',
  3: 'Playable (99-77, AJ, KJ/QJ suited)',
  4: 'Speculative (small pairs, suited aces, suited connectors)',
  5: 'Marginal (weak suited, weak broadways)',
  6: 'Trash'
};
function tierName(t) { return TIER_NAMES[t] || 'Unknown'; }

function bluffBE(size, pot) { return size / (size + pot); }

function spr(effStack, pot) {
  if (!(pot > 0)) return 99;
  return Math.max(0, effStack / pot);
}

function sprVerdict(s, handClass, opts) {
  opts = opts || {};
  var commitAt = 1;
  if (opts.multiway) commitAt = 0.75;
  if (opts.streetsLeft === 0) commitAt = 1.5;
  switch (handClass) {
    case 'nut': return s <= commitAt ? 'commit' : 'decide';
    case 'overpair': return s <= commitAt ? 'commit' : (s <= 6 ? 'decide' : 'pot-control');
    case 'toppair': return s <= commitAt ? 'commit' : (s <= 5 ? 'decide' : 'pot-control');
    case 'trips': return s <= commitAt ? 'commit' : (s <= 6 ? 'decide' : 'pot-control');
    case 'twopair': return s <= commitAt ? 'commit' : (s <= 5 ? 'decide' : 'pot-control');
    case 'secondpair': return s <= 1 ? 'decide' : 'pot-control';
    case 'draw-strong': return s <= commitAt ? 'commit' : 'implied';
    case 'draw': return s >= 6 ? 'implied' : 'decide';
    case 'draw-weak': return s >= 8 ? 'implied' : 'pot-control';
    default: return 'decide';
  }
}

function impliedCredit(o) {
  o = o || {};
  if (!(o.effStackBB >= 12)) return 0;
  if (!(o.draw || o.smallPair)) return 0;
  var c = 0.05;
  if (o.effStackBB >= 30) c += 0.03;
  if (o.inPosition) c += 0.02;
  if (o.smallPair) c += 0.01;
  return Math.min(0.15, c);
}

function blockerCredit(hole, community) {
  var suits = {};
  community.forEach(function (c) { suits[c.s] = (suits[c.s] || 0) + 1; });
  for (var s = 0; s < 4; s++) {
    if (!(suits[s] >= 3)) continue;
    var heroSuited = hole.filter(function (c) { return c.s === s; }).length;
    if (heroSuited + suits[s] >= 5) continue;
    if (hole.some(function (c) { return c.s === s && c.r === 14; })) return 0.04;
  }
  return 0;
}

function rioPenalty(o) {
  o = o || {};
  if (o.nutDraw && !o.vulnerableMade) return 0;
  var p = 0;
  if (o.villainTight > 0.6) p += 0.06;
  if (o.multiway) p += 0.04;
  if (o.nonNutDraw && o.villainTight > 0.6) p += 0.04;
  if (o.vulnerableMade && o.villainTight > 0.6) p += 0.03;
  return Math.min(0.14, p);
}

function villainFoldy(archetype) {
  var a = archetype || {};
  return 1 - ((typeof a.stubborn === 'number') ? a.stubborn : 0.5);
}
function villainBluffy(archetype) {
  var a = archetype || {};
  return (typeof a.bluff === 'number') ? a.bluff : 0.3;
}

var EXPLOIT_LINES = {
  lag: 'loose-aggressive, plays lots of hands with pressure — re-raise your strong hands, never call with a weak hand',
  rohan: 'loose-passive — plays lots of hands, rarely raises. Value bet big; he calls with pairs but folds when he has nothing, and bluffs sometimes so don\'t auto-fold to his bets',
  amogh: 'straightforward — bombs pots with real hands. Let him bet into you, don\'t call his big bets hoping he\'s bluffing',
  nathan: 'trap player — never raises before the river. Value bet relentlessly, believe his river bet',
  shark: 'solid all-around — stay balanced, steal when he shows weakness',
  station: 'calling station — calls down with anything. Value bet big, never bluff',
  maniac: 'maniac — raises everything. Trap strong hands, call down lighter, never bluff',
  rock: 'rock — only plays monsters. Steal his blinds, fold when he bets',
  alice: 'never bluffs — believe every bet, steal her blinds relentlessly',
  donald: 'tight but sticky — folds preflop, never folds postflop. His bets are often draws, or bets bigger than the pot when ahead; steal his blinds, don\'t try to push him off',
  pro: 'tournament pro — plays few hands but re-raises the best ones hard. Take his blinds, never bluff into his re-raise',
  nit: 'extreme tight — folds almost everything. Take his blinds constantly, fold the moment he bets',
  bully: 'big-stack bully — pushes medium stacks around but backs down to other big stacks. Stand up to him with a real hand',
  gambler: 'super-aggressive — bluffs every street and plays lots of hands. Call down lighter with any decent hand, never bluff him'
};
function exploitLine(archetype) {
  var a = archetype || {};
  if (EXPLOIT_LINES[a.id]) return EXPLOIT_LINES[a.id];
  var st = (typeof a.stubborn === 'number') ? a.stubborn : 0.5;
  var bl = (typeof a.bluff === 'number') ? a.bluff : 0.3;
  return st > 0.75 ? 'calls down a lot — value bet, rarely bluff'
    : st < 0.35 ? 'folds too much — a good bluff target'
    : bl > 0.5 ? 'bluffs a lot — call down lighter, trap your monsters' : 'hard to read — play straightforward';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    estimateEquity: estimateEquity, estimateEquityVsRange: estimateEquityVsRange,
    estimateEquityVsFourBetRange: estimateEquityVsFourBetRange,
    estimateEquityVsThreeBetRange: estimateEquityVsThreeBetRange,
    estimateEquityVsOpenRange: estimateEquityVsOpenRange,
    estimateEquityVsPushRange: estimateEquityVsPushRange,
    checkProbGeneric: checkProbGeneric, checkProbCustom: checkProbCustom,
    raiseProb: raiseProb,
    leadBetProbGeneric: leadBetProbGeneric, priorLeadBetFactor: priorLeadBetFactor,
    priorLeadBetFactorCustom: priorLeadBetFactorCustom,
    coldCallProb: coldCallProb,
    coldCallBigProb: coldCallBigProb,
    limpProb: limpProb,
    estimateEquityVsOpenAndCallers: estimateEquityVsOpenAndCallers,
    estimateEquityVsPreflopRanges: estimateEquityVsPreflopRanges,
    estimateReshoveEV: estimateReshoveEV,
    seededRnd: seededRnd, cardSeed: cardSeed, normCdf: normCdf,
    estimateEquityVsRangePostflop: estimateEquityVsRangePostflop,
    estimateEquityVsRangePostflopExact: estimateEquityVsRangePostflopExact,
    estimateEquityVsMadeRange: estimateEquityVsMadeRange,
    estimateEquityVsMadePairPlus: estimateEquityVsMadePairPlus,
    estimateEquityVsBettingRange: estimateEquityVsBettingRange,
    estimateEquityVsBettingRangeBig: estimateEquityVsBettingRangeBig,
    estimateEquityVsBettingRangeOver: estimateEquityVsBettingRangeOver,
    estimateEquityVsBettingRangeSmall: estimateEquityVsBettingRangeSmall,
    estimateEquityVsBettingRangePostflop: estimateEquityVsBettingRangePostflop,
    estimateEquityVsBettingRangeBigPostflop: estimateEquityVsBettingRangeBigPostflop,
    estimateEquityVsBettingRangeSmallPostflop: estimateEquityVsBettingRangeSmallPostflop,
    estimateEquityVsBettingRangeOverPostflop: estimateEquityVsBettingRangeOverPostflop,
    estimateEquityVsRaiseRange: estimateEquityVsRaiseRange,
    estimateEquityVsRaiseRangePostflop: estimateEquityVsRaiseRangePostflop,
    estimateEquityVsRaiseRangeCustom: estimateEquityVsRaiseRangeCustom,
    estimateEquityVsRaiseRangeCustomPostflop: estimateEquityVsRaiseRangeCustomPostflop,
    estimateEquityVsRaiseRangeMulti: estimateEquityVsRaiseRangeMulti,
    estimateEquityVsRaiseRangeCustomMulti: estimateEquityVsRaiseRangeCustomMulti,
    estimateEquityVsRaiseShoveShort: estimateEquityVsRaiseShoveShort,
    estimateEquityVsRaiseShoveShortCustom: estimateEquityVsRaiseShoveShortCustom,
    estimateEquityVsRaiseShoveShortMulti: estimateEquityVsRaiseShoveShortMulti,
    estimateEquityVsRaiseShoveShortCustomMulti: estimateEquityVsRaiseShoveShortCustomMulti,
    estimateEquityVsBettingRangeCustom: estimateEquityVsBettingRangeCustom,
    estimateEquityVsBettingRangeCustomPostflop: estimateEquityVsBettingRangeCustomPostflop,
    estimateEquityVsBettingRangeCustomSmall: estimateEquityVsBettingRangeCustomSmall,
    estimateEquityVsBettingRangeCustomBig: estimateEquityVsBettingRangeCustomBig,
    estimateEquityVsBettingRangeCustomSmallPostflop: estimateEquityVsBettingRangeCustomSmallPostflop,
    estimateEquityVsBettingRangeCustomBigPostflop: estimateEquityVsBettingRangeCustomBigPostflop,
    estimateEquityVsBettingRangeCustomOverPostflop: estimateEquityVsBettingRangeCustomOverPostflop,
    estimateEquityVsBettingRangeCustomOver: estimateEquityVsBettingRangeCustomOver,
    estimateEquityVsBettingRangeCustomShove: estimateEquityVsBettingRangeCustomShove,
    estimateEquityVsBettingRangeCustomShovePostflop: estimateEquityVsBettingRangeCustomShovePostflop,
    customShoveBetProb: customShoveBetProb,
    estimateEquityVsBettingRangeCustomMulti: estimateEquityVsBettingRangeCustomMulti,
    estimateEquityVsBettingRangeCustomOverMulti: estimateEquityVsBettingRangeCustomOverMulti,
    estimateEquityVsBettingRangeCustomSmallMulti: estimateEquityVsBettingRangeCustomSmallMulti,
    estimateEquityVsBettingRangeCustomBigMulti: estimateEquityVsBettingRangeCustomBigMulti,
    customBetProb: customBetProb, customSizeSplit: customSizeSplit,
    estimateEquityVsBettingRangeMulti: estimateEquityVsBettingRangeMulti,
    estimateEquityVsBettingRangeBigMulti: estimateEquityVsBettingRangeBigMulti,
    estimateEquityVsBettingRangeSmallMulti: estimateEquityVsBettingRangeSmallMulti,
    estimateEquityVsBettingRangeOverMulti: estimateEquityVsBettingRangeOverMulti,
    eqVsTwoOnRiver: eqVsTwoOnRiver, eqVsThreeOnRiver: eqVsThreeOnRiver,
    estimateEquityVsRanges: estimateEquityVsRanges,
    estimateEquityVsMadePool: estimateEquityVsMadePool,
    estimateEquityVsMadePoolMulti: estimateEquityVsMadePoolMulti,
    estimateEquityVsMadePoolMixed: estimateEquityVsMadePoolMixed,
    estimateEquityVsMadePoolMixedExact: estimateEquityVsMadePoolMixedExact,
    madeStrength: madeStrength, madeStrengthEv: madeStrengthEv,
    detectDraws: detectDraws, holeTier: holeTier, tierName: tierName, TIER_NAMES: TIER_NAMES,
    bluffBE: bluffBE, villainFoldy: villainFoldy, villainBluffy: villainBluffy,
    exploitLine: exploitLine, EXPLOIT_LINES: EXPLOIT_LINES,
    spr: spr, sprVerdict: sprVerdict, impliedCredit: impliedCredit, rioPenalty: rioPenalty,
    blockerCredit: blockerCredit, drawRealizationDiscount: drawRealizationDiscount,
    NEVER_RAISE_MONSTER_PASS: NEVER_RAISE_MONSTER_PASS
  };
}
