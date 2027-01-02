// Benchmark grading against frozen fixtures. CI never runs the
// offline generation (tests/benchmark-generate.js); it re-derives the
// certificates from the frozen strategies and matrix, so a fixture
// that stops being an equilibrium fails here.
'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var B = require('./benchmark-lib.js');

var fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'benchmark-fixtures.json'), 'utf8'));
var failures = 0;
function check(name, cond, detail) {
  if (cond) console.log('ok: ' + name);
  else { failures++; console.log('FAIL: ' + name + (detail ? ' — ' + detail : '')); }
}
function near(a, b, tol) { return Math.abs(a - b) <= tol; }

// Held-out protocol manifest.
var hash = crypto.createHash('sha256')
  .update(fixture.manifest.procedure + ':' + fixture.manifest.seed).digest('hex');
check('held-out procedure hash matches manifest', hash === fixture.manifest.procedureHash);
check('coach version frozen in manifest', /^\d+\.\d+\.\d+$/.test(fixture.manifest.coachVersion));

// Tier 0: toy games against known equilibria.
var kuhn = B.solveKuhn(5000);
check('kuhn value near -1/18', near(kuhn.value, -1 / 18, 0.01), String(kuhn.value));
check('kuhn king:jack bet ratio near 3:1',
  near(kuhn.kingBet / Math.max(kuhn.jackBet, 1e-9), 3, 0.35),
  kuhn.kingBet + '/' + kuhn.jackBet);
fixture.toys.akq.forEach(function (row) {
  check('akq bluff freq bet ' + row.bet, near(row.queenBluff, row.bet / (row.pot + row.bet), 0.03),
    String(row.queenBluff));
  check('akq king call bet ' + row.bet, near(row.kingCall, row.pot / (row.pot + row.bet), 0.03),
    String(row.kingCall));
});
fixture.toys.polarized.forEach(function (row) {
  check('polarized defender call bet ' + row.bet,
    near(row.defenderCall, 1 / (1 + row.bet / row.pot), 0.03), String(row.defenderCall));
});

// Tier 1: push/fold re-solved from the frozen equity matrix.
check('pushfold matrix is 169x169', fixture.pushfold.matrix.length === 169 &&
  fixture.pushfold.matrix.every(function (r) { return r.length === 169; }));
fixture.pushfold.solutions.forEach(function (sol) {
  var r = B.solvePushFold(fixture.pushfold.matrix, sol.stackBB, 3000);
  check('pushfold ' + sol.stackBB + 'bb SB range reproduces',
    near(r.sbRangePct, sol.sbRangePct, 1.5), r.sbRangePct + ' vs ' + sol.sbRangePct);
  check('pushfold ' + sol.stackBB + 'bb BB call range reproduces',
    near(r.bbCallPct, sol.bbCallPct, 1.5), r.bbCallPct + ' vs ' + sol.bbCallPct);
  check('pushfold ' + sol.stackBB + 'bb exploitability small',
    r.exploitabilityBB < 0.02, String(r.exploitabilityBB));
});
var sb10 = fixture.pushfold.solutions.filter(function (s) { return s.stackBB === 10; })[0];
check('pushfold 10bb SB range in Nash-chart sanity band',
  sb10.sbRangePct > 45 && sb10.sbRangePct < 70, String(sb10.sbRangePct));

// Tier 2: river subgame certificates re-derived from frozen strategies.
function parseBoard(str) {
  return str.split(' ').map(function (code) {
    return { r: '23456789TJQKA'.indexOf(code[0]) + 2, s: 'shdc'.indexOf(code[1]) };
  });
}
check('at least 8 river subgames', fixture.river.length >= 8);
fixture.river.forEach(function (sub) {
  var game = B.makeRiverGame({
    name: sub.name, board: parseBoard(sub.board), pot: sub.pot, bet: sub.bet,
    stack: sub.stack, oopTier: sub.oopTier, ipTier: sub.ipTier
  });
  check(sub.name + ' range sizes match fixture',
    game.oopRange.length === sub.oopCombos.length && game.ipRange.length === sub.ipCombos.length);
  var strat = {
    oopRoot: Float64Array.from(sub.strategy.oopRoot),
    oopCall: Float64Array.from(sub.strategy.oopCall),
    ipVsCheck: Float64Array.from(sub.strategy.ipVsCheck),
    ipCall: Float64Array.from(sub.strategy.ipCall)
  };
  var cert = B.riverExploitability(game, strat);
  var pct = cert.exploitability / sub.pot * 100;
  check(sub.name + ' exploitability at most 0.1% of pot', pct <= 0.1, pct.toFixed(5) + '%');
  check(sub.name + ' certificate reproduces',
    near(cert.exploitability, sub.certificate.exploitabilityChips, 0.05),
    cert.exploitability + ' vs ' + sub.certificate.exploitabilityChips);
});

// Coach grading arithmetic (soundness, vs equilibrium).
var spots = fixture.coach.spots;
check('coach decisions graded', spots.length === fixture.coach.summary.decisions && spots.length >= 200);
check('coach losses nonnegative', spots.every(function (s) { return s.lossBB >= -1e-9; }));
var mean = spots.reduce(function (a, s) { return a + s.lossBB * s.reach; }, 0) /
  spots.reduce(function (a, s) { return a + s.reach; }, 0);
check('coach reach-weighted mean reproduces',
  near(mean, fixture.coach.summary.reachWeightedMeanLossBB, 0.01), String(mean));
check('coach bootstrap CI brackets mean',
  fixture.coach.summary.bootstrap95CI[0] <= mean + 0.01 &&
  fixture.coach.summary.bootstrap95CI[1] >= mean - 0.01);

// Bot probing rows (profitability side, reported separately).
check('bot rows present', fixture.bots.length >= 4 &&
  fixture.bots.every(function (r) { return isFinite(r.meanLossBB) && r.spots > 0; }));

if (failures) {
  console.log('BENCHMARK TEST: ' + failures + ' failures');
  process.exit(1);
}
console.log('BENCHMARK TEST OK');
