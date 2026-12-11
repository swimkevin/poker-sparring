// Coach evaluation harness (2026-10-08): plays 10 full hands in jsdom with a
// mixed hero policy (50% follow the coach, 50% deviate), captures every
// coachVerdict() at every hero decision, and flags:
//   (a) self-contradictions across decisions on the same street
//   (b) advice recommending illegal actions (cross-checked vs legalActions)
//   (c) pot-odds math errors (independent recompute of need vs stated %)
//   (d) tone problems (over-long messages, unexplained jargon, solver claims)
// Also reports per-hand results and whether following advice made money.
// Usage: node tests/coach-eval.js  (takes a few minutes; exits non-zero on flags)
var path = require('path');
var fs = require('fs');
var jsdom = require('jsdom');
var JSDOM = jsdom.JSDOM;

var HANDS = parseInt(process.argv[2] || '10', 10) || 10;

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

function click(id) {
  var el = d.getElementById(id);
  if (el && !el.disabled && typeof el.onclick === 'function') el.onclick();
  else if (el && !el.disabled) el.click();
}
function strip(html) {
  return String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
function handNo() {
  var m = /#(\d+)/.exec(d.getElementById('hand-info').textContent || '');
  return m ? +m[1] : 0;
}

var decisions = [];   // every hero decision with verdict + action
var recaps = [];      // per-hand recap presence/content
var flags = [];
var handStartStack = {};
var handProfit = {};
var seenHands = {};
var done = false;

function flag(kind, detail) { flags.push({ kind: kind, detail: detail }); }

function legalActionsFor(st) {
  var out = ['fold'];
  if (st.toCall === 0) out.push('check'); else out.push('call');
  if (st.canBet || st.canRaise) out.push('bet');
  if (st.canRaise) out.push('raise');
  return out;
}
function adviceLegal(advice, st) {
  switch (advice) {
    case 'fold': return true;
    case 'check': return st.toCall === 0;
    case 'call': return st.toCall > 0;
    case 'bet': return !!(st.canBet || st.canRaise);
    case 'raise': return !!st.canRaise;
    default: return true; // null advice: no recommendation
  }
}
// 'bet' advice while facing a bet is really a raise — the engine treats
// bet/raise interchangeably for the hero, so only flag truly illegal ones.

function checkMath(dec) {
  var txt = dec.msgText;
  var mNeed = /need to win <b>(\d+)%/.exec(dec.msgHtml) || /need <b>(\d+)%/.exec(dec.msgHtml) || /need (\d+)%/.exec(txt);
  if (mNeed && dec.toCall > 0) {
    var stated = +mNeed[1] / 100;
    var actual = dec.toCall / (dec.pot + dec.toCall);
    if (Math.abs(stated - actual) > 0.015)
      flag('math', 'hand ' + dec.hand + ' ' + dec.street + ': stated need ' +
        mNeed[1] + '% but price is ' + (actual * 100).toFixed(1) + '% — "' +
        txt.slice(0, 90) + '"');
  }
  var mEq = /has ~<b>(\d+)%/.exec(dec.msgHtml) || /~\s*(\d+)%/.exec(txt);
  if (mEq && (+mEq[1] < 0 || +mEq[1] > 100))
    flag('math', 'hand ' + dec.hand + ': impossible equity ' + mEq[1] + '%');
}

var JARGON = ['SPR', 'implied odds', 'reverse implied', 'polarized', 'capped', 'blocker'];
function checkTone(dec) {
  var txt = dec.msgText;
  var limit = txt.indexOf('Table:') !== -1 ? 850 : 500;
  if (txt.length > limit)
    flag('tone', 'hand ' + dec.hand + ' ' + dec.street + ': message too long (' +
      txt.length + ' chars) — "' + txt.slice(0, 80) + '..."');
  if (/GTO|solver|guaranteed|always win/i.test(txt))
    flag('tone', 'hand ' + dec.hand + ': solver-grade/overclaim language — "' +
      txt.slice(0, 90) + '"');
  JARGON.forEach(function (j) {
    if (txt.indexOf(j) !== -1) {
      // explained if an em-dash, colon, paren, or "means/is" gloss follows nearby
      var i = txt.indexOf(j);
      var near = txt.slice(i, i + 120);
      if (!/[—:\(]/.test(near) && !/means|is the|refers to/.test(near))
        flag('tone', 'hand ' + dec.hand + ': jargon "' + j + '" without explanation — "' +
          txt.slice(Math.max(0, i - 30), i + 60) + '"');
    }
  });
}

function situationKey(dec) {
  // Preflop, the spot (open / facing-open / facing-3bet / facing-4bet+) plus the
  // raise count is the situation: 'facing-open' covers both "no raise yet"
  // (facing limpers, or folded-to in the blinds) and "one raise", and the coach
  // correctly flips raise->fold between them (isolate limpers, then fold when
  // someone raises behind). Keying on the count keeps that from flagging as a
  // contradiction while same-count flips still flag.
  // (v1.8.107: the old hand|street|facing bucket flagged raise->fold across
  // facing-open->facing-3bet; v1.8.113: the spot alone still conflated r0/r1.)
  // Postflop, the villain is the situation too (v1.8.377): pickVillain returns
  // the live opponent with the biggest current bet, so the aggressor changes
  // when a new player bets after hero calls — and the coach prices against
  // THAT villain's range, so a fold->raise across the change is correct
  // coaching, not a contradiction (the run-A flag, never reproduced in
  // runs B/C/D). A flip against the same villain still flags.
  // The street raise count is part of the situation too (v1.8.383): hero
  // raises a bet, the same villain re-raises, hero folds — the price changed
  // between decisions, mirroring the preflop raise count. Same-count flips
  // against the same villain still flag.
  var base = dec.hand + '|' + dec.street + '|';
  if (dec.street === 'preflop' && dec.spot)
    return base + dec.spot + '|r' + (dec.raises == null ? '?' : dec.raises);
  return base + (dec.toCall > 0 ? 'facing' : 'open') + '|v' + (dec.villain || '?') +
    '|r' + (dec.raises == null ? '?' : dec.raises);
}

function checkContradictions() {
  // Group by hand+street+situation; flag fold<->bet/raise flips between
  // consecutive hero decisions in the SAME situation. A bet->fold after
  // getting raised is correct coaching (situation changed), not a
  // contradiction (v1.8.71: chaotic hero found this false positive).
  var byKey = {};
  decisions.forEach(function (dec, i) {
    var k = situationKey(dec);
    (byKey[k] = byKey[k] || []).push(i);
  });
  Object.keys(byKey).forEach(function (k) {
    var idxs = byKey[k];
    for (var n = 1; n < idxs.length; n++) {
      var a = decisions[idxs[n - 1]].advice, b = decisions[idxs[n]].advice;
      var strong = function (x) { return x === 'fold' || x === 'bet' || x === 'raise'; };
      if (strong(a) && strong(b) &&
          ((a === 'fold') !== (b === 'fold'))) {
        var da = decisions[idxs[n - 1]], db = decisions[idxs[n]];
        var summ = function (x) {
          return x.advice + ' vs ' + (x.villain || '?') + ' (toCall=' + x.toCall + ' pot=' + x.pot +
            ' action=' + (x.action || '?') + '): ' + String(x.msgText || '').slice(0, 220);
        };
        flag('contradiction', 'hand ' + decisions[idxs[n]].hand + ' ' +
          decisions[idxs[n]].street + ': advice flipped ' + a + ' -> ' + b +
          ' with no new cards | first: ' + summ(da) + ' | second: ' + summ(db));
      }
    }
  });
}

function heroAct(dec) {
  // Round 2 (v1.8.71): 30% follow the coach, 70% random legal action — more
  // chaotic hero drives edge cases (weird calls, spewy bets, nitty folds)
  // and exercises the deviation path of the recap.
  // v1.8.74: HERO_MODE='loose' — classic beginner leak: plays too many hands,
  // calls down too light, raises marginal hands (Kevin's request to expose
  // huge bugs in the spots where beginners need the coach most).
  var HERO_MODE = 'loose';
  var st = dec.state;
  var legal = legalActionsFor(st);
  var action;
  function pickLoose() {
    var weights = { fold: 1, check: 3, call: 5, bet: 3, raise: 3, 'all-in': 0.2 };
    var total = 0, avail = [];
    legal.forEach(function (a) {
      var w = weights[a] || 1; total += w; avail.push([a, w]);
    });
    var r = Math.random() * total;
    for (var i = 0; i < avail.length; i++) {
      r -= avail[i][1];
      if (r <= 0) return avail[i][0];
    }
    return avail[avail.length - 1][0];
  }
  if (HERO_MODE === 'loose') {
    action = pickLoose();
  } else if (dec.advice && Math.random() < 0.3) {
    action = dec.advice === 'bet' ? 'bet' : dec.advice === 'raise' ? 'raise' :
      dec.advice === 'check' ? 'check' : dec.advice === 'call' ? 'call' : 'fold';
    if (legal.indexOf(action) === -1) action = legal[Math.floor(Math.random() * legal.length)];
  } else {
    action = legal[Math.floor(Math.random() * legal.length)];
  }
  dec.followIntended = (action === dec.advice) ||
    ((dec.advice === 'bet' || dec.advice === 'raise') && (action === 'bet' || action === 'raise'));
  dec.action = action;
  if (action === 'fold') click('btn-fold');
  else if (action === 'check' || action === 'call') click('btn-checkcall');
  else if (action === 'bet' || action === 'raise') {
    click('btn-betraise');
    setTimeout(function () { click('btn-bet-confirm'); }, 250);
  }
}

// ---- deterministic self-test for the contradiction detector ----
// Usage: node tests/coach-eval.js --selftest (fast, no browser run).
// The full eval is stochastic; this pins the bucketing logic directly.
if (process.argv[2] === '--selftest') {
  var selfFails = 0;
  function selfCheck(cond, msg) {
    if (!cond) { selfFails++; console.log('SELFTEST FAIL: ' + msg); }
    else console.log('SELFTEST ok: ' + msg);
  }
  function synth(advice, street, toCall, spot, raises, villain) {
    return { hand: 1, street: street, toCall: toCall, advice: advice, spot: spot, raises: raises, villain: villain };
  }
  decisions = [synth('raise', 'preflop', 20, 'facing-open', 1),
               synth('fold', 'preflop', 80, 'facing-3bet', 2)];
  flags = [];
  checkContradictions();
  selfCheck(flags.length === 0,
    'raise->fold across facing-open->facing-3bet is a changed situation, not a contradiction');
  decisions = [synth('raise', 'preflop', 20, 'facing-open', 1),
               synth('fold', 'preflop', 20, 'facing-open', 1)];
  flags = [];
  checkContradictions();
  selfCheck(flags.length === 1 && flags[0].kind === 'contradiction',
    'raise->fold with nothing changed still flags');
  decisions = [synth('raise', 'preflop', 20, 'facing-open', 0),
               synth('fold', 'preflop', 40, 'facing-open', 1)];
  flags = [];
  checkContradictions();
  selfCheck(flags.length === 0,
    'raise->fold across no-raise-yet->facing-raise is a changed situation, not a contradiction (v1.8.113)');
  decisions = [synth('bet', 'flop', 0, null), synth('fold', 'flop', 50, null)];
  flags = [];
  checkContradictions();
  selfCheck(flags.length === 0,
    'postflop bet->fold across open->facing is not a contradiction');
  decisions = [synth('bet', 'flop', 50, null), synth('fold', 'flop', 60, null)];
  flags = [];
  checkContradictions();
  selfCheck(flags.length === 1,
    'postflop bet->fold while facing still flags');
  decisions = [synth('fold', 'turn', 200, null, null, 'rock'),
               synth('raise', 'turn', 400, null, null, 'maniac')];
  flags = [];
  checkContradictions();
  selfCheck(flags.length === 0,
    'postflop fold->raise across a villain change is a changed situation, not a contradiction (v1.8.377: pickVillain returns the biggest current bettor, so the aggressor changes when a new player bets after hero calls)');
  decisions = [synth('fold', 'turn', 200, null, null, 'rock'),
               synth('raise', 'turn', 400, null, null, 'rock')];
  flags = [];
  checkContradictions();
  selfCheck(flags.length === 1 && flags[0].kind === 'contradiction',
    'postflop fold->raise against the SAME villain still flags');
  decisions = [synth('raise', 'turn', 200, null, 1, 'rock'),
               synth('fold', 'turn', 600, null, 3, 'rock')];
  flags = [];
  checkContradictions();
  selfCheck(flags.length === 0,
    'postflop raise->fold after the SAME villain re-raises is a changed situation, not a contradiction (v1.8.383: the price tripled between decisions; the street raise count is part of the situation, mirroring the preflop count)');
  decisions = [synth('raise', 'turn', 200, null, 1, 'rock'),
               synth('fold', 'turn', 200, null, 1, 'rock')];
  flags = [];
  checkContradictions();
  selfCheck(flags.length === 1 && flags[0].kind === 'contradiction',
    'postflop raise->fold at the same raise count against the same villain still flags');
  recaps = []; handProfit = {};
  for (var ri = 1; ri <= 9; ri++) { recaps.push({ hand: ri, hasRecap: true }); handProfit[ri] = 0; }
  flags = [];
  checkCompleteness();
  selfCheck(flags.length === 2 && flags.every(function (f) { return f.kind === 'incomplete'; }),
    '9/10 recaps and profits flag incomplete twice (v1.8.374: the old finish() sampled hand 10 only when hand 11 started, after the early return — the report read 9/9 and looked clean)');
  recaps = []; handProfit = {};
  for (var rj = 1; rj <= 10; rj++) { recaps.push({ hand: rj, hasRecap: true }); handProfit[rj] = 0; }
  flags = [];
  checkCompleteness();
  selfCheck(flags.length === 0,
    '10/10 recaps and profits do not flag incomplete');
  recaps = []; handProfit = {};
  flags = [];
  checkCompleteness();
  selfCheck(flags.length === 2,
    '0/10 recaps and profits flag incomplete (a clean eval with no completed hands is a harness failure, v1.8.103)');
  console.log(selfFails ? 'COACH-EVAL SELFTEST FAILED' : 'COACH-EVAL SELFTEST PASSED');
  process.exit(selfFails ? 1 : 0);
}

// Hand just ended: the recap lands in #coach-tip. Sample it once.
function sampleHandEnd(hn) {
  if (!lastHand || !(hn > lastHand)) return;
  var tipHtml = d.getElementById('coach-tip').innerHTML || '';
  recaps.push({ hand: lastHand, hasRecap: tipHtml.indexOf('recap') !== -1,
    text: strip(tipHtml).slice(0, 160) });
  var stE = w.coachState();
  handProfit[lastHand] = stE.stack - (handStartStack[lastHand] || stE.stack);
}

// A clean report with fewer than HANDS sampled hands is a harness
// failure, not a pass (v1.8.103): the eval must fail honestly instead
// of reporting 9/9 recaps as clean.
function checkCompleteness() {
  var profitHands = Object.keys(handProfit).length;
  if (recaps.length < HANDS)
    flag('incomplete', 'only ' + recaps.length + '/' + HANDS + ' hand recaps sampled');
  if (profitHands < HANDS)
    flag('incomplete', 'only ' + profitHands + '/' + HANDS + ' hand profits sampled');
}

// ---- drive the game ----
if (d.getElementById('btn-quick')) click('btn-quick'); else click('btn-start');
var lastHand = 0, ticks = 0, confirmPending = false;

var iv = setInterval(function () {
  if (ticks % 40 === 0) console.log("tick", ticks, "hand", handNo());
  ticks++;
  try {
    var hn = handNo();
    if (hn > 0 && !seenHands[hn]) {
      seenHands[hn] = true;
      var st0 = w.coachState();
      handStartStack[hn] = st0.stack;
      if (hn > HANDS) {
        sampleHandEnd(hn);
        lastHand = hn;
        finish(); return;
      }
      console.log('--- hand #' + hn + ' ---');
    }
    // Felted modal: hero busted — click Rebuy so the loop keeps going.
    // (Round 1 found hands stalling here: the modal blocks the next hand.)
    var mr = d.getElementById('modal-root');
    if (mr && /felted/i.test(mr.textContent || '')) {
      var mb = mr.querySelectorAll('button');
      for (var mi = 0; mi < mb.length; mi++) {
        if (/rebuy/i.test(mb[mi].textContent || '')) { mb[mi].click(); break; }
      }
    }
    // Skip the results pause quickly so 10 hands don't take forever.
    var nx = d.getElementById('btn-next-hand');
    if (nx && !nx.hidden && nx.offsetParent !== null) { nx.click(); }
    var foldBtn = d.getElementById('btn-fold');
    var heroLive = foldBtn && !foldBtn.disabled;
    if (heroLive && !confirmPending) {
      var vd = w.coachVerdict();
      var st = w.coachState();
      var hooks = w.__coachTestHooks;
      var dec = {
        hand: hn, street: st.street, toCall: st.toCall, pot: st.pot,
        canBet: st.canBet, canRaise: st.canRaise,
        spot: st.street === 'preflop' && hooks ? hooks.preflopSpot() : null,
        raises: hooks ? (st.street === 'preflop' ? hooks.preflopRaises() : hooks.streetRaises()) : null,
        villain: hooks ? hooks.villainId() : null,
        advice: vd.advice, strength: vd.strength, lesson: vd.lesson,
        msgHtml: vd.html || '', msgText: strip(vd.html),
        state: st, stackBefore: st.stack
      };
      decisions.push(dec);
      if (!adviceLegal(dec.advice, st))
        flag('illegal', 'hand ' + hn + ' ' + st.street + ': advice "' + dec.advice +
          '" illegal (toCall=' + st.toCall + ', canBet=' + st.canBet +
          ', canRaise=' + st.canRaise + ')');
      checkMath(dec);
      checkTone(dec);
      heroAct(dec);
      if (dec.advice === 'bet' || dec.advice === 'raise' || dec.action === 'bet' || dec.action === 'raise') {
        confirmPending = true;
        setTimeout(function () { confirmPending = false; }, 600);
      }
    }
    // Hand just ended: the recap lands in #coach-tip. Sample it once.
    sampleHandEnd(hn);
    lastHand = hn;
  } catch (e) { errors.push('tick: ' + e.message); }
  if (ticks > 2400) { console.log('TIMEOUT waiting for 10 hands'); finish(); }
}, 250);

function finish() {
  if (done) return;
  done = true;
  clearInterval(iv);
  checkCompleteness();
  checkContradictions();
  setTimeout(function () {
    var followed = decisions.filter(function (x) { return x.followIntended; }).length;
    console.log('\n===== COACH EVAL REPORT =====');
    console.log('hands played: ' + Object.keys(seenHands).filter(function (h) { return h <= HANDS; }).length +
      ', hero decisions: ' + decisions.length +
      ', followed advice: ' + followed + ' (' +
      Math.round(100 * followed / Math.max(1, decisions.length)) + '%)');
    var adv = {};
    decisions.forEach(function (x) { adv[x.advice || 'none'] = (adv[x.advice || 'none'] || 0) + 1; });
    console.log('advice distribution: ' + JSON.stringify(adv));
    var withRecap = recaps.filter(function (r) { return r.hasRecap; }).length;
    console.log('post-hand recaps shown: ' + withRecap + '/' + recaps.length);
    recaps.slice(0, 3).forEach(function (r) {
      console.log('  hand ' + r.hand + ' recap: ' + (r.hasRecap ? r.text : '(none)'));
    });
    var prof = Object.keys(handProfit).map(function (h) { return handProfit[h]; });
    var tot = prof.reduce(function (a, b) { return a + b; }, 0);
    console.log('hero net over eval: ' + tot + ' chips across ' + prof.length + ' hands');
    console.log('decisions:');
    decisions.forEach(function (x) {
      console.log('  h' + x.hand + ' ' + x.street + ' vs ' + (x.villain || '?') + ' toCall=' + x.toCall +
        ' pot=' + x.pot + ' advice=' + x.advice + ' action=' + (x.action || '?'));
    });
    var kinds = {};
    flags.forEach(function (f) { kinds[f.kind] = (kinds[f.kind] || 0) + 1; });
    console.log('flags: ' + flags.length + ' ' + JSON.stringify(kinds));
    flags.slice(0, 25).forEach(function (f) { console.log('  [' + f.kind + '] ' + f.detail); });
    var jsErrs = errors.filter(function (m) { return m.indexOf('navigation') === -1; });
    console.log('js errors: ' + (jsErrs.length ? jsErrs.join(' | ').slice(0, 300) : 'none'));
    var fail = flags.length > 0 || jsErrs.length > 0;
    console.log(fail ? 'EVAL FAILED' : 'EVAL CLEAN');
    process.exit(fail ? 1 : 0);
  }, 1500);
}
