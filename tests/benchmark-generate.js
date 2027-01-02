// Offline benchmark generation. Run manually, never in CI:
//   node tests/benchmark-generate.js
// Writes tests/benchmark-fixtures.json. The spot-generation procedure
// and seed below are the held-out protocol: they are recorded and
// hashed in the fixture manifest before the coach is graded, the coach
// version is frozen for the reported run, and any coach change
// motivated by these spots retires this set (regenerate with a fresh
// seed). Benchmark releases must not change coach code.
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var B = require('./benchmark-lib.js');

var SEED = 20270102;
var PROCEDURE = 'seeded mulberry32 sample without replacement: per river subgame ' +
  '16 IP combos facing the bet and 16 OOP combos at the root for coach grading; ' +
  '12 IP combos facing the bet for bot probing, 24 probes each';
var COACH_VERSION = fs.readFileSync(path.join(__dirname, '..', 'version.txt'), 'utf8').trim();

function cardCode(c) { return '23456789TJQKA'[c.r - 2] + 'shdc'[c.s]; }
function parseBoard(str) {
  return str.split(' ').map(function (code) {
    return { r: '23456789TJQKA'.indexOf(code[0]) + 2, s: 'shdc'.indexOf(code[1]) };
  });
}
function round(x, n) { var f = Math.pow(10, n); return Math.round(x * f) / f; }
function sample(rng, arr, n) {
  var idx = arr.map(function (_, i) { return i; });
  for (var i = idx.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1)), t = idx[i]; idx[i] = idx[j]; idx[j] = t;
  }
  return idx.slice(0, n).sort(function (a, b) { return a - b; });
}

var SUBGAMES = [
  { name: 'dry king-high', board: 'Ks 7h 2c 9d 4h', pot: 100, bet: 75, stack: 300 },
  { name: 'wet jack-ten-nine', board: 'Jh Th 9c 3d 2s', pot: 100, bet: 75, stack: 200 },
  { name: 'paired queens', board: 'Qs Qd 7c 4h 2s', pot: 100, bet: 50, stack: 150 },
  { name: 'monotone ace-king', board: 'Ah Kh 5h 9c 3d', pot: 100, bet: 75, stack: 400 },
  { name: 'straight-heavy nine-eight-seven', board: '9s 8d 7c 6h 2s', pot: 100, bet: 100, stack: 100 },
  { name: 'dry ace-high', board: 'As 8d 3c Kh 6s', pot: 100, bet: 33, stack: 500 },
  { name: 'low connected six-five-four', board: '6s 5d 4c Kh 2d', pot: 100, bet: 75, stack: 250 },
  { name: 'broadway king-queen-jack', board: 'Ks Qd Jc 4h 2s', pot: 100, bet: 75, stack: 300 }
];

function bootCoach() {
  var JSDOM = require('jsdom').JSDOM;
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
  return w;
}

function coachAdvice(w, board, heroHole, bet, pot) {
  var script = [
    'window.__benchTable = new PokerTable({ players: [',
    '  { name: "hero", isHero: true }, { name: "V", archetype: ARCHETYPES.filter(function (a) { return a.id === "shark"; })[0] }, { name: "B" }, { name: "C" },',
    '  { name: "E" }, { name: "F" }, { name: "G" }, { name: "H" }',
    '], sb: 5, bb: 10, startingStack: 3000 });',
    'var t = window.__benchTable;',
    't.button = 0; t.sbIdx = 1; t.bbIdx = 2; t.street = "river";',
    't.currentBet = ' + bet + '; t.pot = ' + pot + ';',
    't.players[0].hole = ' + JSON.stringify(heroHole) + ';',
    't.players[0].stack = 925; t.players[0].bet = 0; t.players[0].totalBet = 0;',
    't.players[1].stack = 925; t.players[1].bet = ' + bet + '; t.players[1].totalBet = ' + bet + ';',
    't.community = ' + JSON.stringify(board) + ';',
    'for (var i = 2; i < 8; i++) t.players[i].folded = true;'
  ].join('\n');
  var s = w.document.createElement('script');
  s.textContent = script;
  w.document.head.appendChild(s);
  w.__coachTestHooks.setTable(w.__benchTable);
  w.__coachTestHooks.setHandRec({ timeline: [] });
  w.__coachTestHooks.setDecisions([]);
  w.__coachTestHooks.setGameMode('cash');
  var v = w.coachVerdict();
  return v && v.advice;
}

function main() {
  var started = Date.now();
  var manifest = {
    seed: SEED, procedure: PROCEDURE, coachVersion: COACH_VERSION,
    procedureHash: crypto.createHash('sha256').update(PROCEDURE + ':' + SEED).digest('hex'),
    generated: '2027-01-02'
  };
  console.log('manifest', manifest.procedureHash.slice(0, 12), 'coach', COACH_VERSION);

  var toys = {
    kuhn: B.solveKuhn(5000),
    akq: [33, 75, 150].map(function (bet) {
      var r = B.solveAKQ(100, bet, 20000);
      return { pot: 100, bet: bet, aceBet: r.aceBet, queenBluff: r.queenBluff, kingCall: r.kingCall };
    }),
    polarized: [33, 75, 150].map(function (bet) {
      var r = B.solvePolarized(100, bet, 100, 5000);
      return { pot: 100, bet: bet, defenderCall: r.defenderCall, valueBetFreq: r.valueBetFreq, bluffBetFreq: r.bluffBetFreq };
    })
  };
  console.log('toys done', Date.now() - started);

  var trials = 4000;
  var matrix = B.buildEquityMatrix(trials, SEED);
  console.log('matrix done', Date.now() - started);
  var pushfold = {
    trialsPerPair: trials,
    classes: B.handClasses().map(function (c) { return c.name; }),
    matrix: matrix.map(function (row) { return row.map(function (x) { return round(x, 4); }); }),
    solutions: [5, 10, 15, 20].map(function (stack) {
      var r = B.solvePushFold(matrix, stack, 3000);
      return {
        stackBB: stack, sbRangePct: round(r.sbRangePct, 2), bbCallPct: round(r.bbCallPct, 2),
        valueBB: round(r.valueBB, 4), exploitabilityBB: round(r.exploitabilityBB, 5),
        sbShove: r.sbShove.map(function (x) { return round(x, 4); }),
        bbCall: r.bbCall.map(function (x) { return round(x, 4); })
      };
    })
  };
  console.log('pushfold', pushfold.solutions.map(function (s) {
    return s.stackBB + 'bb SB ' + s.sbRangePct + '% BB ' + s.bbCallPct + '% expl ' + s.exploitabilityBB;
  }).join('; '));

  var rng = B.mulberry32(SEED);
  var river = [], games = [], coachSpots = [], botRows = [];
  var w = bootCoach();
  var PokerTable = require('../js/engine.js').PokerTable;
  var bots = require('../js/bots.js');
  var archetypes = ['shark', 'station', 'rock', 'lag'];
  var botLoss = {};
  archetypes.forEach(function (id) { botLoss[id] = { total: 0, weight: 0, spots: 0 }; });

  SUBGAMES.forEach(function (spec) {
    var board = parseBoard(spec.board);
    var game = B.makeRiverGame({
      name: spec.name, board: board, pot: spec.pot, bet: spec.bet,
      stack: spec.stack, oopTier: 4, ipTier: 4
    });
    var solved = B.solveRiver(game, 3000);
    var strat = solved.strategy;
    var cert = solved.certificate;
    console.log(spec.name, 'ranges', game.oopRange.length, game.ipRange.length,
      'expl chips', cert.exploitability.toFixed(4),
      'pct pot', (cert.exploitability / spec.pot * 100).toFixed(4));
    games.push({ spec: spec, board: board, game: game, strat: strat, cert: cert });
    river.push({
      name: spec.name, board: spec.board, pot: spec.pot, bet: spec.bet, stack: spec.stack,
      oopTier: 4, ipTier: 4, iterations: 3000,
      oopCombos: game.oopRange.map(function (c) { return c.hole.map(cardCode).join(' '); }),
      ipCombos: game.ipRange.map(function (c) { return c.hole.map(cardCode).join(' '); }),
      strategy: {
        oopRoot: Array.from(strat.oopRoot).map(function (x) { return round(x, 4); }),
        oopCall: Array.from(strat.oopCall).map(function (x) { return round(x, 4); }),
        ipVsCheck: Array.from(strat.ipVsCheck).map(function (x) { return round(x, 4); }),
        ipCall: Array.from(strat.ipCall).map(function (x) { return round(x, 4); })
      },
      certificate: {
        valueChips: round(cert.value, 4),
        exploitabilityChips: round(cert.exploitability, 5),
        exploitabilityPctPot: round(cert.exploitability / spec.pot * 100, 5)
      }
    });

    var av = B.riverActionValues(game, strat);
    // Coach: IP facing the bet.
    sample(rng, game.ipRange, 16).forEach(function (j) {
      var hero = game.ipRange[j].hole;
      var advice = coachAdvice(w, board, hero, spec.bet, spec.pot);
      var reach = Math.max(av.oopBetReach[j], 1e-9);
      var foldEV = av.ipFoldVsBet[j] / reach, callEV = av.ipCallVsBet[j] / reach;
      var coachEV = advice === 'call' || advice === 'raise' ? callEV : foldEV;
      coachSpots.push({
        game: spec.name, node: 'ip-facing-bet', hero: hero.map(cardCode).join(' '),
        advice: advice, lossBB: round((Math.max(foldEV, callEV) - coachEV) / 10, 4),
        reach: round(reach, 4)
      });
    });
    // Coach: OOP at the root (check or bet).
    sample(rng, game.oopRange, 16).forEach(function (i) {
      var hero = game.oopRange[i].hole;
      var advice = coachAdvice(w, board, hero, 0, spec.pot);
      var checkEV = av.oopCheck[i], betEV = av.oopBet[i];
      var coachEV = advice === 'bet' || advice === 'raise' ? betEV : checkEV;
      coachSpots.push({
        game: spec.name, node: 'oop-root', hero: hero.map(cardCode).join(' '),
        advice: advice, lossBB: round((Math.max(checkEV, betEV) - coachEV) / 10, 4),
        reach: 1
      });
    });
    // Bots: probed action distribution facing the bet.
    var botIdx = sample(rng, game.ipRange, 12);
    archetypes.forEach(function (id) {
      var arch = bots.getArchetype(id);
      botIdx.forEach(function (j) {
        var hero = game.ipRange[j].hole;
        var counts = { fold: 0, call: 0, raise: 0, check: 0 };
        for (var p = 0; p < 24; p++) {
          var t = new PokerTable({
            players: [{ name: 'hero', isHero: true, archetype: arch }, { name: 'V' },
              { name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }, { name: 'e' }, { name: 'f' }],
            sb: 5, bb: 10, startingStack: 3000
          });
          t.street = 'river'; t.community = board;
          t.pot = spec.pot; t.currentBet = spec.bet;
          t.players[0].hole = hero; t.players[0].stack = 925;
          t.players[1].hole = [{ r: 2, s: 0 }, { r: 3, s: 1 }].filter(function (c) {
            return !board.some(function (b) { return b.r === c.r && b.s === c.s; }) &&
              !hero.some(function (h) { return h.r === c.r && h.s === c.s; });
          });
          if (t.players[1].hole.length < 2) t.players[1].hole = [{ r: 2, s: 2 }, { r: 3, s: 3 }];
          t.players[1].bet = spec.bet; t.players[1].totalBet = spec.bet; t.players[1].stack = 925;
          for (var k = 2; k < 8; k++) t.players[k].folded = true;
          var mv = bots.botDecide(t, t.players[0]);
          if (mv && counts[mv.a] !== undefined) counts[mv.a]++;
        }
        var reach = Math.max(av.oopBetReach[j], 1e-9);
        var foldEV = av.ipFoldVsBet[j] / reach, callEV = av.ipCallVsBet[j] / reach;
        var best = Math.max(foldEV, callEV);
        var botEV = (counts.fold * foldEV + (counts.call + counts.raise) * callEV) / 24;
        botLoss[id].total += (best - botEV) / 10;
        botLoss[id].weight += 1;
        botLoss[id].spots++;
      });
    });
    console.log(spec.name, 'coach+bot grading done', Date.now() - started);
  });

  archetypes.forEach(function (id) {
    botRows.push({
      archetype: id === 'lag' ? 'swimkev (LAG)' : id, spots: botLoss[id].spots,
      meanLossBB: round(botLoss[id].total / botLoss[id].weight, 4)
    });
  });

  var losses = coachSpots.map(function (s) { return s.lossBB; }).sort(function (a, b) { return a - b; });
  function quantile(q) { return losses[Math.min(losses.length - 1, Math.floor(q * losses.length))]; }
  var reachWeighted = coachSpots.reduce(function (a, s) { return a + s.lossBB * s.reach; }, 0) /
    coachSpots.reduce(function (a, s) { return a + s.reach; }, 0);
  var byGame = {};
  coachSpots.forEach(function (s) {
    (byGame[s.game] = byGame[s.game] || []).push(s);
  });
  var gameMeans = Object.keys(byGame).map(function (g) {
    var spots = byGame[g];
    return spots.reduce(function (a, s) { return a + s.lossBB * s.reach; }, 0) /
      spots.reduce(function (a, s) { return a + s.reach; }, 0);
  });
  var bootRng = B.mulberry32(SEED + 1), bootMeans = [];
  for (var b = 0; b < 2000; b++) {
    var sum = 0;
    for (var g2 = 0; g2 < gameMeans.length; g2++) {
      sum += gameMeans[Math.floor(bootRng() * gameMeans.length)];
    }
    bootMeans.push(sum / gameMeans.length);
  }
  bootMeans.sort(function (a, b2) { return a - b2; });
  var coach = {
    spots: coachSpots,
    summary: {
      decisions: coachSpots.length,
      reachWeightedMeanLossBB: round(reachWeighted, 4),
      medianLossBB: round(quantile(0.5), 4),
      p90LossBB: round(quantile(0.9), 4),
      maxLossBB: round(losses[losses.length - 1], 4),
      shareAbove005BB: round(losses.filter(function (x) { return x > 0.05; }).length / losses.length, 4),
      bootstrap95CI: [round(bootMeans[50], 4), round(bootMeans[1949], 4)]
    }
  };
  console.log('coach summary', coach.summary);
  console.log('bots', botRows);

  var fixture = {
    manifest: manifest, toys: toys, pushfold: pushfold, river: river,
    coach: coach, bots: botRows
  };
  var out = path.join(__dirname, 'benchmark-fixtures.json');
  fs.writeFileSync(out, JSON.stringify(fixture));
  console.log('wrote', out, fs.statSync(out).size, 'bytes in', Date.now() - started, 'ms');
  process.exit(0);
}

main();
