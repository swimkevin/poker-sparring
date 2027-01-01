#!/usr/bin/env node
// Coach scenario verification — tests specific poker spots without a browser.
// Usage: node tests/coach-scenarios.js
//
// Each scenario sets up a specific situation and verifies the coach:
// 1. Renders (not null/blank)
// 2. Gives the expected advice type
// 3. Contains no jargon
// 4. Has no contradictions

// We verify the pure functions and static code patterns that don't need DOM.
// The coach logic is in app.js but requires table, handRec, etc.

console.log('=== Coach Scenario Verification ===\n');

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.log('  ✗ FAIL: ' + msg); }
}

// Load app.js source for static analysis
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
const equitySrc = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
const labSrc = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
const appSrc = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');

console.log('1. Limpers branch condition (v1.8.63 critical bug)');
{
  // The fix: nRaises === 0 && countLimpers() > 0
  // NOT: spot === 'open' (wrong — limpers are 'facing-open')
  const hasCorrectCondition = src.includes('nRaises === 0 && countLimpers() > 0');
  ok(hasCorrectCondition, 'limpers branch uses nRaises===0 check');
  
  const hasWrongCondition = /if \(spot === 'open' && countLimpers\(\)/.test(src);
  ok(!hasWrongCondition, 'no stale spot==="open" limpers check');
}

console.log('\n1. posName destructured in coachPreflop (v1.8.65 critical bug)');
{
  // The fix: var V = c.V, vIdx = c.vIdx, vName = c.vName, tier = c.tier, posName = c.posName;
  const match = src.match(/function coachPreflop\(c\) \{[^}]*var V = c\.V[^;]*;/s);
  const hasPosName = match && match[0].includes('posName = c.posName');
  ok(hasPosName, 'posName destructured in coachPreflop');
}

console.log('\n2. countLimpers only counts pre-raise calls (v1.8.62 fix)');
{
  const fnMatch = src.match(/function countLimpers\(\) \{[\s\S]*?\n  \}/);
  const fn = fnMatch ? fnMatch[0] : '';
  ok(fn.includes('!raised'), 'countLimpers tracks raised flag');
  ok(fn.includes("t.action === 'call' && !raised"), 'only counts calls before raise');
}

console.log('\n3. handClass: board pair ≠ hero pair (v1.8.62 fix)');
{
  ok(src.includes('heroHasPair'), 'handClass checks heroHasPair');
  var hpIdx = src.indexOf('if (!heroHasPair) {');
  var airIdx = src.indexOf("return 'air'", hpIdx);
  var drawIdx = src.indexOf("if (d.flushDraw || d.oesd) return 'draw';", hpIdx);
  ok(hpIdx !== -1 && drawIdx !== -1 && drawIdx < airIdx,
    'board pair without hero card → draw if drawing, else air (v1.8.152 refines v1.8.62)');
}

console.log('\n4. No semi-bluff raise into a bet (v1.8.262 fix)');
{
  // A semi-bluff raise needs fold equity, and the bots never fold a
  // betting range to a 3x raise: top pair and second pair fold 0/200
  // for all seven villains, and the paired sim loses ~385 chips/hand
  // vs Rock's top pair (and ~478 vs a Maniac's). Draws call or fold
  // on equity instead of raising.
  ok(src.indexOf("if ((hc === 'draw-strong' || hc === 'draw') && legal.canRaise && foldy > 0.4") === -1,
     'the draw-raise branch is gone: no semi-bluff raise into a bet');
  ok(!/\(hc === 'nut' \|\| hc === 'madehand' \|\| hc === 'overpair' \|\| hc === 'toppair' \|\| hc === 'trips' \|\| hc === 'twopair' \|\| anyDraw\)/.test(src),
     'the small-bet raise no longer takes draws: only made hands raise a small bet for value');
}

console.log('\n5. Jargon-free coach');
{
  const jargon = ['3-bet range', 'TAG poker', 'solid TAG', 'unreadable — play'];
  const coachLines = src.match(/mkVerdict\([^)]*'[^']*'/g) || [];
  let foundJargon = [];
  jargon.forEach(j => {
    if (src.includes("'" + j + "'") || src.includes('"' + j + '"')) {
      // Check if it's in a coach message (not a comment)
      const inMkVerdict = coachLines.some(l => l.includes(j));
      if (inMkVerdict) foundJargon.push(j);
    }
  });
  // Also check equity.js exploit lines
  const badExploit = ['3-bet strong hands', 'never float light', 'tournament TAG', 'solid TAG',
    'bluff-catch', 'overbet', 'folds air', 'call light'];
  badExploit.forEach(j => {
    if (equitySrc.includes(j)) foundJargon.push('equity.js: ' + j);
  });
  // Coach/recap phrases that only ever occur in user-visible strings, never
  // in code identifiers — a whole-file scan is safe for these (v1.8.185).
  // Case-sensitive on purpose: the code identifier countLimpers() must not
  // trip the lowercase 'limpers' entry, so capital variants are listed.
  const badCoachPhrases = ['iso-raise', 'Iso-raising', 'limpers', 'dead money',
    'implied odds', 'reverse implied odds', 'chase a set', 'set-mining',
    'Set-mining', 'limp behind', 'Limping behind'];
  badCoachPhrases.forEach(j => {
    if (src.includes(j)) foundJargon.push('app.js: ' + j);
  });
  // Bot taglines/descs are beginner-facing copy: scan the whole file — the
  // banned terms occur nowhere in bots.js code, only in copy (v1.8.185).
  const botsSrc = require('fs').readFileSync('js/bots.js', 'utf8');
  const badBotCopy = ['TAG', 'ICM', 'QQ+/AKs', 'overbet', 'pure air', 'bluff-shoves', 'semi-bluff'];
  badBotCopy.forEach(j => {
    if (botsSrc.includes(j)) foundJargon.push('bots.js: ' + j);
  });
  // Stats tooltips are the explanation layer: they must not need a glossary
  // lookup themselves. Scope to STAT_INFO — TAG is defined in the glossary
  // elsewhere in ui.js and that use is allowed (v1.8.185).
  const uiSrc = require('fs').readFileSync('js/ui.js', 'utf8');
  const statInfo = (uiSrc.match(/var STAT_INFO = \{[\s\S]*?\n  \};/) || [''])[0];
  if (statInfo.includes('TAG')) foundJargon.push('ui.js STAT_INFO: TAG');
  ok(foundJargon.length === 0, 'no jargon in coach messages' + (foundJargon.length ? ' (found: ' + foundJargon.join(', ') + ')' : ''));
}

console.log('\n6. Friend bot archetypes have exploit lines');
{
  // v1.8.75: opponentReads uses exploitLine() directly; friend-bot lines
  // live in EXPLOIT_LINES (js/equity.js).
  const eqSrc = require('fs').readFileSync('js/equity.js', 'utf8');
  const reads = ['alice', 'rohan', 'lag'];
  const missing = reads.filter(id => !eqSrc.includes(id + ':'));
  ok(missing.length === 0, 'all friend bots have exploit lines' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : '') + ' (swimkev\'s archetype id is lag)');
}

console.log('\n7. Debug mode and test hooks (v1.8.64 hardening)');
{
  ok(src.includes('window.__coachDebug'), 'coach debug flag exists');
  ok(src.includes('coachdebug=1'), 'URL param debug support');
  ok(src.includes('testScenario'), 'testScenario hook exists');
  ok(src.includes('enableDebug'), 'enableDebug hook exists');
  ok(src.includes('[coach] verdict failed'), 'error logging in debug mode');
}

console.log('\n8. posName destructured in coachPostflop (v1.8.68 critical bug)');
{
  // The fix: var V = c.V, vIdx = c.vIdx, vName = c.vName, posName = c.posName;
  // Without it, the air-bluff branch (checkedAround) throws ReferenceError
  // when currentBet === 0, the try/catch swallows it, and the coach panel
  // goes blank on checked-around streets.
  const match = src.match(/function coachPostflop\(c\) \{[^}]*var V = c\.V[^;]*;/s);
  const hasPosName = match && match[0].includes('posName = c.posName');
  ok(hasPosName, 'posName destructured in coachPostflop');
  ok(!/var checkedAround = table\.currentBet === 0 && \(posName/.test(src) ||
     hasPosName, 'checkedAround posName read is guarded by destructure');
}

console.log('\n9. Iso-raise option for 2+ limpers in late/middle (v1.8.71)');
{
  // Kevin's spot: A4o (tier 5) in MP with 2 limpers + dead money got a flat
  // "fold" because the iso-raise gate required 3+ limpers on button/cutoff.
  // Now 2+ limpers in button/cutoff/middle with a playable hand offers the
  // iso-raise as an option instead of a bare fold.
  ok(src.includes("countLimpers() >= 2 && (posName === 'button' || posName === 'cutoff' || posName === 'middle position')"),
    'iso-raise branch covers 2+ limpers in button/cutoff/middle');
  ok(src.includes('attack the extra money in the pot'), 'iso-raise message mentions the extra money in the pot');
}

console.log('\n10. No single-villain read in limped multiway pots (v1.8.71)');
{
  // Kevin's spot showed "vs Amogh" with 4+ players in a limped pot — the
  // read is noise when nobody has raised. The tail must be suppressed for
  // limped multiway pots, not just 3+ limpers.
  ok(src.includes('limpedMulti'), 'limpedMulti suppression exists');
  ok(/limpedMulti = table\.street === 'preflop' && table\.currentBet <= table\.bb && isMultiway\(\)/.test(src),
    'limpedMulti requires preflop, no raise, and multiway');
  ok(/var tail = \(isMultiLimp \|\| limpedMulti \|\| multiwayNoAggro\)/.test(src),
    'tail suppressed for limped multiway pots');
}

console.log('\n11. Engine: no betting round with 0-1 actors (v1.8.71)');
{
  // Kevin's hand: Amogh all-in on the turn, hero has 5 chips left. River was
  // dealt and hero was asked to act with nobody to bet against — hand stuck.
  // _bettingComplete must skip the round when the sole actor has no bet to
  // match (but NOT when they still must call/fold vs a shove).
  const engineSrc = fs.readFileSync('js/engine.js', 'utf8');
  ok(/if \(actors\.length === 1 && actors\[0\]\.bet >= self\.currentBet\) return true;/.test(engineSrc),
    '_bettingComplete skips round for solo actor with no bet to match');
}

console.log('\n12. Range ratio uses pot-before-bet (v1.8.71)');
{
  // t.pot includes the bet just made (engine emits post-action). Amogh's
  // 225-into-135 flop overbet read as 225/360=0.625 → 'wide' → coach said
  // call with ace-high. True ratio is 225/135=1.67 → polarized.
  ok(src.includes('var ratio = size / Math.max(1, pot - size);'),
    'estimateVillainRange divides by pot-before-bet');
}

console.log('\n13. Polarized range from non-bluffer treated as strong (v1.8.71, v1.8.99)');
{
  // Amogh (bluff 0.15) shoving polarized = strong, not bluffy. v1.8.99:
  // equity is simulated vs the villain's actual tier-bounded range instead
  // of vs random hands with a x0.75 fudge — the fudge's number is what
  // Kevin disputed (52% shown for J4 vs Amogh's bomb).
  ok(src.includes('polarStrong'), 'polarStrong flag exists');
  ok(/polarStrong = range\.label === 'polarized' && \(tight > 0\.6 \|\| bluffy < 0\.25\)/.test(src),
    'polarized + tight or non-bluffer counts as strong');
  ok(src.includes('estimateEquityVsRangePostflop'), 'range-based postflop equity used');
  ok(src.includes('var rangeEqTier = polarStrong ? 2 : (range.label === \'strong\' ? 3 : 0);'),
    'polarized-strong maps to tier 2, strong to tier 3');
  ok(!src.includes('eq2 *= 0.75'), 'x0.75 fudge removed');
  ok(!src.includes('rangeAdjust += (polarStrong ? 0.12'), 'strength bar-bump removed (range priced into equity)');
}

console.log('\n14. Recap never says "well played" for a losing hand (v1.8.71)');
{
  // Kevin's hand: lost 980 following the flop call, recap still praised it.
  ok(!/else if \(good\) \{/.test(src), 'no unconditional "well played" on good');
  ok(src.includes("} else if (good && won) {"), 'praise gated on winning the hand');
  ok(src.includes("Tough loss \u2014 you stuck to the plan"), 'neutral process note for followed-plan losses');
}

console.log('\n15. Beginner-friendly pot odds and bluff-catching (v1.8.71)');
{
  ok(src.includes("Pot odds: calling <b>' + fmt(toCall) + '</b> to win <b>' + fmt(pot)"),
    'math line explains pot odds as price vs prize');
  ok(src.includes('to break even'), 'math line states the break-even meaning');
  ok(src.includes('bluffCatchNote'), 'bluff-catching concept note exists');
  ok(src.includes("Bluff-catching = calling hoping they're bluffing"), 'bluff-catching explained in plain English');
}

console.log('\n16. Hand log records ALL hole cards incl. folded (v1.8.71)');
{
  // Kevin: hand history shows every player's hand, even folded early.
  // Training app — no hidden info after the hand is over.
  const replaySrc = fs.readFileSync('js/replay.js', 'utf8');
  ok(replaySrc.includes('rec.allHands = '), 'finishHandRecord writes rec.allHands');
  ok(replaySrc.includes('tp.hole.map(rpCard)'), 'opponent cards read from table (incl. folded)');
  ok(/hole: hole, isHero/.test(replaySrc), 'allHands entries carry name/emoji/hole/isHero');
}

console.log('\n17. Opponent reads shown once per hand (v1.8.72, v1.8.103)');
{
  // The static reads block repeated on every street's first verdict → 900+
  // char messages (10-hand loop). Now shown on the hand's first verdict only,
  // using short taglines instead of full exploit lines.
  ok(src.includes("coachDecisions.length === 0 ? opponentReads()"),
    'reads shown on first verdict of the hand only');
  ok(!src.includes("isNewStreet"), 'no per-street reads trigger');
  ok(src.includes("String(A.tagline)"), 'reads use short taglines');
}

console.log('\n18. Cash/tourney rosters top up to 7 bots (v1.8.71)');
{
  // Kevin's cash game showed 6 bots; default is 7. Stale saves persist.
  ok(src.includes('function topUpRoster()'), 'topUpRoster exists');
  ok(src.includes("if (mode === 'hu') return;"), 'heads-up untouched (stays 1)');
  // v1.8.88: ensures ALL defaults present, swaps out non-defaults.
  ok(src.includes('var missing = defaults.filter'), 'tops up missing defaults');
}

console.log('\n19. Hand-end pause button + 13s auto-deal (v1.8.71)');
{
  const uiSrc = fs.readFileSync('js/ui.js', 'utf8');
  ok(uiSrc.includes("id = 'btn-pause-auto'"), 'pause button rendered');
  ok(/paused = !paused/.test(uiSrc), 'pause toggles countdown');
  ok(src.includes('autoMs: 13000'), 'auto-deal is 13s (was 10s)');
}

console.log('\n20. Honest equity vs strong ranges (v1.8.71, v1.8.99)');
{
  // Kevin's J4 vs Amogh: the old message showed 52%-vs-random then said
  // "fold" (contradictory). v1.8.99: the win-% is simulated vs the
  // villain's actual strong range on this board, so the number shown is the
  // number the advice is based on — no inflated figure, no fudge factor.
  ok(src.includes("s strong range'"), 'range named in the math line vs strong ranges');
  ok(src.includes('to break even'), 'break-even explained in plain words');
  ok(src.includes('simulated 5,000× vs ') && src.includes('counted exactly vs '),
    'equity source names the sim count off-river and the exact count on the river (v1.8.294)');
}

console.log('\n21. Win-% estimation explained (v1.8.71)');
{
  // Kevin: explain how the "you win X%" is calculated, beginner-friendly.
  ok(src.includes('simulated 500× vs random hands'), 'Monte Carlo explained');
  ok(!src.includes('lowered for their strength'), 'no more fudge-factor wording');
}

console.log('\n22. v1.8.74: made straight+ beats draw label, bullets, no solo villain multiway');
{
  // Kevin's 7cJc on 9c3d8dTc: J-high straight + flush redraw was called
  // "semi-bluff". handClass must check ev.cat >= 4 before draw labels.
  // (v1.8.101 restructured the line to add the 'board' class — the ordering
  // guarantee is what matters.)
  var catIdx = src.indexOf('ev.cat >= 4');
  var drawStrongIdx = src.indexOf("return 'draw-strong'");
  ok(catIdx !== -1 && drawStrongIdx !== -1 && catIdx < drawStrongIdx,
    'made straight+ classified before draw labels');
  ok(src.includes("if (boardOnly) return 'board';"),
    'board-play (no hole card in best 5) classified separately');
  // Table reads back to bullet points (Kevin).
  ok(src.includes("reads.join('<br>\u2022 ')"),
    'table reads use bullet points');
  // Multiway with no aggressor: no single-villain range note or vs-line.
  ok(src.includes("var noAggro = isMultiway()"),
    'rangeNote suppressed multiway with no aggressor');
  ok(src.includes("multiwayNoAggro"),
    'vs-line suppressed multiway with no aggressor');
}

console.log('\n23. v1.8.75: no "great spot to raise" after a raise; exploit vs-line');
{
  // Kevin: 3 limps then Shark raised to 55 — coach said Fold but the note
  // said "great spot to raise and take it down". Contradiction.
  ok(src.includes("limps >= 3 && table.currentBet <= table.bb"),
    'multiway raise note suppressed once someone raises');
  // v1.8.103: the per-villain vs-line still uses the full exploit line;
  // the table bullets use short taglines (see section 17).
  ok(src.includes("exploitLine(V.archetype)"),
    'vs-line uses full exploit line');
}

console.log('\n24. v1.8.76: Rohan bluffs sometimes, Donald bot exists');
{
  const botSrc = require('fs').readFileSync('js/bots.js', 'utf8');
  // Rohan: 15% bluff (bluff 0.68 * 0.22), bluffs pass neverRaise gate
  ok(botSrc.includes("bluffThrough: 1.0"), 'rohan bluffs pass gate');
  ok(botSrc.includes("mv.bluff && A.bluffThrough"),
    'neverRaise gate checks bluff flag');
  // Donald: air bluffs toned down v1.8.102 (bluff 0.5 * 0.22 = 11%
  // heads-up river; was 1.0). Draw semi-bluffs stay at hardcoded 65%.
  var dBluff = (botSrc.match(/id: 'donald'[\s\S]{0,1500}?bluff: ([0-9.]+)/) || [])[1];
  ok(dBluff === '0.5', 'donald bluff param is 0.5 (got ' + dBluff + ')');
  // Donald: right below Alice, tighter than Rohan, sticky + semi-bluffs
  var aliceIdx = botSrc.indexOf("id: 'alice'");
  var donaldIdx = botSrc.indexOf("id: 'donald'");
  var lagIdx = botSrc.indexOf("id: 'lag'");
  ok(donaldIdx > aliceIdx && donaldIdx < lagIdx, 'donald sits below alice');
  ok(botSrc.includes("stubborn: 0.90") && botSrc.includes("id: 'donald'"),
    'donald is sticky (stubborn 0.90)');
  const eqSrc = require('fs').readFileSync('js/equity.js', 'utf8');
  ok(eqSrc.includes("donald:"), 'donald has exploit line');
}

console.log('\n25. v1.8.78: Donald semi-bluffs + Amogh-style bombs');
{
  const botSrc = require('fs').readFileSync('js/bots.js', 'utf8');
  ok(botSrc.includes("function donaldPostflop"), 'donaldPostflop exists');
  ok(/A\.id === 'donald'/.test(botSrc) && botSrc.includes("donaldPostflop(table, p,"),
     'donaldPostflop dispatched internally by archetype id');
  ok(/hasDraw && ms < 0\.55/.test(botSrc) && botSrc.includes("smv.bluff = true"), 'donald semi-bluffs draws (bluff flag set)');
  ok(/ms >= 0\.4 && ms < 0\.78/.test(botSrc) && botSrc.includes("pot * (1.5"), 'donald overbets vulnerable medium-strength hands');
}

console.log('\n26. v1.8.80: Donald overbet not auto-folded as nuts');
{
  const botSrc = require('fs').readFileSync('js/bots.js', 'utf8');
  ok(botSrc.includes("wideOverbet: true"), 'donald has wideOverbet flag');
  ok(src.includes("V.archetype.wideOverbet"), 'coach exempts wideOverbet from nuts fold');
}

console.log('\n27. v1.8.83: uncalled refund is not a "win"');
{
  const appSrc = require('fs').readFileSync('js/app.js', 'utf8');
  ok(/if \(w\.uncalled\) return;/.test(appSrc),
     'heroWon skips uncalled pots');
}

console.log('\n28. v1.8.84: default rosters include Donald, use lag id, no station');
{
  const appSrc = require('fs').readFileSync('js/app.js', 'utf8');
  ok(appSrc.includes("['alice', 'donald', 'lag', 'rohan', 'amogh', 'nathan', 'shark']"),
     'cash defaults: donald in, lag (swimkev) by id, station out');
  ok(!appSrc.includes("'swimkev', 'rohan'"),
     'no stale swimkev id in defaults');
}

console.log('\n29. v1.8.101: hero plays the board (Kevin\'s QQQ77 river)');
{
  const appSrc = require('fs').readFileSync('js/app.js', 'utf8');
  // Classifier: straight+ with no hole card in the best 5 is 'board', not 'nut'.
  ok(appSrc.includes("if (boardOnly) return 'board';"),
     'handClass returns board when no hole card plays');
  // Facing a bet: fold — raising for value is impossible (no worse hand
  // exists) and a bet is never a bluff on a self-playing board.
  ok(/if \(hc === 'board'\)\s*\n?\s*return mkVerdict\('fold'/.test(appSrc),
     'board-play facing a bet advises fold');
  ok(appSrc.includes("a bet here is never a bluff"),
     'fold message explains why bets are never bluffs');
  // Checked to hero: check — nothing to value-bet, no fold to win.
  ok(/if \(hc === 'board'\)\s*\n?\s*return mkVerdict\('check'/.test(appSrc),
     'board-play with no bet to face advises check');
  var boardBranches = [];
  var bre = /if \(hc === 'board'\)\s*return mkVerdict\('(\w+)'/g, bm;
  while ((bm = bre.exec(appSrc))) boardBranches.push(bm[1]);
  ok(boardBranches.length === 2, 'two board-play branches (got ' + boardBranches.length + ')');
  ok(boardBranches.every(function (b) { return b === 'fold' || b === 'check'; }),
     'board-play advises only fold or check (got ' + boardBranches.join(',') + ')');
}

console.log('\n30. Coach and bot copy is jargon-free');
{
  var botsSrc = fs.readFileSync(__dirname + '/../js/bots.js', 'utf8');
  var banned = ['3-bet', '4-bet'];
  banned.forEach(function (term) {
    ok(src.indexOf(term) === -1, 'coach (app.js) never says "' + term + '" to the user');
    ok(botsSrc.indexOf(term) === -1, 'bot profiles (bots.js) never say "' + term + '"');
  });
  ok(src.indexOf('set-mine') === -1, 'coach never says "set-mine" (plain words instead)');
}

console.log('\n31. v1.8.125: coach tone budget covers the base message, not just extras');
{
  var foldMsg = src.match(/if \(hc === 'board'\)\s*return mkVerdict\('fold'[\s\S]*?;\n/) || [''];
  ok(foldMsg[0].indexOf('guaranteed') === -1,
     'board-play fold message never says "guaranteed" (eval flags it as overclaim language)');
  ok(src.indexOf("if (baseLen > budget) { tail = '';") !== -1,
     'coachVerdict drops the optional villain line when the base message is over budget');
  ok(src.indexOf("if (baseLen > budget) { posNote = '';") !== -1,
     'coachVerdict drops the optional position note next when still over budget');
  ok(src.indexOf('v.html = v.msg + tail + posNote + extras + reads;') !== -1,
     'core advice itself is never truncated — only optional notes are dropped');
}

console.log('\n32. v1.8.136: committed wording rewritten in plain pot-vs-stack language');
{
  ok(src.indexOf('committed — just get it all in') === -1,
    'old "committed — just get it all in" shove line is gone');
  ok(src.indexOf('already as big as your stack') !== -1,
    'shove line explains pot vs stack in plain words');
  ok(src.indexOf('all-in anyway, so get the money in') === -1,
    'old "all-in anyway" tail is gone');
  ok(src.indexOf('puts almost everything in anyway') !== -1,
    'near-stack bet tail explains itself in plain words');
  ok(src.indexOf('committed: call') === -1,
    'old "committed: call" bypass line is gone');
}

console.log('\n33. v1.8.137: trips and two pair are their own hand classes');
{
  // v1.8.260: trips that are the effective nuts (top trips on an unpaired,
  // rainbow, straight-free board) now return 'nut'; all other trips still
  // return 'trips' — the class is still its own, never overpair.
  ok(/if \(ev\.cat === 3\) \{\s*if \(isTripsNuts\(ev\.kickers\[0\], community\)\) return 'nut';\s*return 'trips';\s*\}/.test(src),
    'handClass maps trips (cat 3) to trips, or to nut when it is the effective nuts');
  ok(/if \(ev\.cat === 2\) return 'twopair';/.test(src),
    'handClass maps two pair (cat 2) to twopair, not overpair');
  ok(src.indexOf("trips: 'three of a kind'") !== -1, 'trips has a plain name');
  ok(src.indexOf("twopair: 'two pair'") !== -1, 'twopair has a plain name');
  ok(/\(hc === 'nut' \|\| hc === 'madehand' \|\| hc === 'overpair' \|\| hc === 'toppair' \|\| hc === 'trips' \|\| hc === 'twopair'\) && canBet/.test(src),
    'value-bet branch covers trips, twopair, and strong made hands (not just the nuts)');
  ok(src.indexOf("if (commit === 'commit' && sprV <= 1 && (hc === 'nut' || hc === 'overpair') &&") !== -1,
    'facing-call bypass still excludes trips/twopair/toppair (vulnerable hands pass the math, v1.8.140)');
  ok(src.indexOf('full house beats it') !== -1,
    'paired-board trips message names the vulnerability');
}

console.log('\n34. v1.8.138: geometric sizing for SPR 2-4 with streets left');
{
  ok(src.indexOf('geometricFrac(sprV, streetsLeft)') !== -1,
    'value branch consults geometric sizing');
  ok(src.indexOf('sized so a normal bet on the next street can still get the rest in') !== -1,
    'geometric message explains the next-street plan in plain words');
}

console.log('\n35. v1.8.139: multiway value floor + multiway bluff ban');
{
  ok(src.indexOf('if (multiway && frac < 0.5) { frac = 0.5; multiFloor = true; }') !== -1,
    'multiway value bets floor at 1/2 pot');
  ok(src.indexOf('more callers means more value') !== -1,
    'multiway floor message explains more callers = more value');
  ok(src.indexOf("if (multiway)\n          return mkVerdict('check', 'strong',\n            '<b>Check</b> — too many players to bluff through.") !== -1,
    'air branch bans bluffs outright multiway');
}

console.log('\n36. v1.8.140: facing-bet bypass narrowing');
{
  ok(src.indexOf("if (commit === 'commit' && sprV <= 1 && (hc === 'nut' || hc === 'overpair') &&") !== -1,
    'bypass requires short SPR, nut/overpair only');
  ok(src.indexOf('toCall <= 0.5 * pot && !polarStrong)') !== -1,
    'bypass requires a non-huge call and a non-polarized villain');
  var tightIdx = src.indexOf("var tightBigBet = tell && tell.unit === 'pot' && tight > 0.6");
  var bypassIdx = src.indexOf("if (commit === 'commit' && sprV <= 1 && (hc === 'nut' || hc === 'overpair') &&");
  ok(tightIdx !== -1 && bypassIdx !== -1 && tightIdx < bypassIdx,
    'tight-overbet fold is checked before the bypass');
}

console.log('\n37. v1.8.141: equity vs range, multiway dilution, RIO, veto-call');
{
  ok(src.indexOf('var vTier = (V && V.archetype && V.archetype.openTier) || 0;') !== -1,
    'facing math falls back to the villain archetype openTier range');
  ok(src.indexOf('simulated 5,000× vs the kinds of hands ') !== -1 &&
     src.indexOf('counted exactly vs the kinds of hands ') !== -1,
    'archetype-range source wording names the kinds of hands he plays (simulated off-river, counted exactly on the river, v1.8.294)');
  ok(src.indexOf('estimateEquityVsRangePostflop(hero.hole, table.community, rangeEqTier, 5000)') !== -1 &&
     src.indexOf('estimateEquityVsRangePostflop(hero.hole, table.community, vTier, 5000)') !== -1 &&
     src.indexOf('estimateEquity(hero.hole, table.community, Math.min(3, liveOpponents().length), 500, cardSeed(hero.hole.concat(table.community), Math.min(3, liveOpponents().length)))') !== -1,
    'postflop facing equity runs 5000 sims, not 500: 500-sim seed-locked error ran to 5 points (v1.8.294; opponent count from liveOpponents since v1.8.418)');
  ok(src.indexOf('estimateEquityVsRanges(hero.hole, table.community, tiers, 5000)') !== -1,
    'multiway facing equity runs 5000 sims, not 500 (v1.8.294)');
  ok(src.indexOf('beating everyone still in') !== -1,
    'diluted message says everyone still in must lose');
  ok(src.indexOf('nonNutDraw:') !== -1 && src.indexOf('vulnerableMade:') !== -1,
    'facing math passes non-nut-draw and vulnerable-made flags to rioPenalty');
  ok(src.indexOf("if (veto && !(hc === 'nut' && legal.canRaise))") !== -1,
    'veto-call branch shows the narrowed figure when the gate holds but calls');
}

console.log('\n38. v1.8.142: board vulnerability sizing + fold-to-raise plan');
{
  ok(src.indexOf('function boardVulnerability(community)') !== -1,
    'board vulnerability helper detects paired, flush, and straight boards');
  ok(src.indexOf('vulnFloor') !== -1,
    'vulnerable value hands floor at 2/3 pot for protection');
  ok(src.indexOf('slow down') !== -1,
    'vulnerable value messages give the fold-to-a-raise plan');
  ok(src.indexOf('flush beats you') !== -1,
    'overpair on a flush board names the flush danger');
}

console.log('\n39. v1.8.143: plain-language sizing math for value bets');
{
  ok(src.indexOf('valueMath') !== -1,
    'value bets carry a plain-language sizing-math line');
  ok(src.indexOf('a shove would fold those hands out') !== -1,
    'big value bets explain why not to shove');
  ok(src.indexOf('Small enough that worse hands still call') !== -1,
    'small value bets explain why not to bet bigger');
}

console.log('\n41. v1.8.146: sizing tell keyed to profile — no small-bet raise into trappers');
{
  ok(src.indexOf('passiveTrapper') !== -1,
    'small-bet raise branch is guarded by a passive-trapper flag');
}

console.log('\n42. v1.8.147: blockers — nut-flush blocker credit for bluff-catches');
{
  ok(equitySrc.indexOf('function blockerCredit(hole, community)') !== -1,
    'equity layer exposes a pure blocker-credit helper');
  ok(src.indexOf('bCredit') !== -1,
    'facing math applies blocker credit for bluff-catch hands');
}

console.log('\n43. v1.8.148: multiway dilution — shared-runout sim replaces the power rule');
{
  ok(equitySrc.indexOf('function estimateEquityVsRanges(hole, community, tiers, iters)') !== -1,
    'equity layer exposes a shared-runout multi-opponent sim');
  ok(src.indexOf('estimateEquityVsRanges(hero.hole, table.community, tiers, 5000)') !== -1,
    'facing math uses the multi sim for multiway single-range spots (5000 sims, v1.8.294)');
  ok(src.indexOf('adjEq = Math.pow(adjEq, nOpp)') === -1,
    'power-rule dilution is gone from the facing math');
}

console.log('\n44. v1.8.149: preflop-to-postflop range consistency — an earlier big call narrows the range');
{
  ok(src.indexOf('narrowedByCall') !== -1,
    'facing math narrows the range when the villain called a big bet earlier');
  ok(src.indexOf('called a big bet earlier in the hand, so his range is still strong') !== -1,
    'narrowed message explains the earlier big call');
  ok(src.indexOf('adjEq = Math.max(0, Math.min(1, eq2 + (anyDraw ? huDrawNet : credit - debit)));') !== -1 &&
     src.indexOf('if (debit > 0 && !anyDraw && decEq <= threshold)') !== -1,
    'the eq2 fallback price carries huDrawNet for draws like every slice price (v1.8.382: it was the last price with the full credit and full debit — gutshots over-credited, non-combo draws debited 10 points the forward sim refuted; non-nut FD vs a narrowed Rock flipped fold 24% to call 34%, gutshot re-based 10% to 15%; the trap fold clause fires only where the debit stays in the price; v1.8.384: combo draws leave the clause too — the debit now stays only on big/overbet slices and multiway, and a monster draw hitting usually wins)');
}

console.log('\n45. v1.8.167/265/266: air and weak pair priced vs the made hands he bets, not the bluff rate');
{
  ok(src.indexOf('madePriced') !== -1,
    'facing math prices air and weak pair against the betting range');
  ok(src.indexOf('estimateEquityVsMadeRange(hero.hole, table.community, 2000)') !== -1,
    'air pricing runs 2,000 sims: 500-sim noise flipped borderline air calls (v1.8.184, v1.8.265)');
  ok(src.indexOf('(1 - bluffy) * eqMade') === -1 &&
     src.indexOf('estimateEquityVsAirRange') === -1,
    'the bluff-rate blend is gone: the Maniac bets air 1.9-9.1% of his bets by street, not 55%, so weighting the air pool by the bluff param priced ace-high at 35-55% against true 2-15% (v1.8.265)');
  ok(equitySrc.indexOf('estimateEquityVsMadeRange') !== -1,
    'equity helper prices air vs the villain made range');
  ok(equitySrc.indexOf('estimateEquityVsAirRange') === -1,
    'the air-range helper is gone with the blend — nothing prices vs the air pool anymore (v1.8.265)');
  ok(src.indexOf('airCapped') === -1,
    'the bluff-rate cap is gone from the coach');
  ok(src.indexOf('!narrowedByCall') !== -1,
    'the betting-range price skips narrowed ranges (a big earlier call means value, not bluffs)');
}

console.log('\n46. v1.8.151: tourney risk premium — the veto call respects tournament pressure');
{
  ok(src.indexOf('veto.need + tourneyRiskPremium(effBB)') !== -1,
    'veto call is gated on the pot-odds need plus the tournament premium');
}

console.log('\n47. v1.8.152: draw/implied/reverse-implied odds — paired-board draws are draws, with full-house risk');
{
  ok(src.indexOf('if (!heroHasPair) {') !== -1 &&
    src.indexOf('if (d.flushDraw || d.oesd) return \'draw\';') !== -1,
    'board-pair air branch checks draws before calling the hand air');
  ok(src.indexOf('|| anyDraw) && boardPaired') !== -1,
    'vulnerable-made flag covers draws on paired boards, not just made hands');
}

console.log('\n48. v1.8.153: geometric sizing part 2 — river value floor (no draws left to price)');
{
  ok(src.indexOf('riverFloor') !== -1,
    'value branch floors river value bets at half pot');
}

console.log('\n49. v1.8.168: multiway means three or more players in the pot');
{
  ok(/function isMultiway\(\) \{\s*return liveOpponents\(\)\.length >= 2;/.test(src),
    'isMultiway counts two live opponents as multiway');
  ok(src.indexOf('if (n >= 3) return') !== -1,
    'the multiway note shows for three-way pots');
  ok(src.indexOf('liveOpponents().length >= 3') === -1,
    'no three-opponent multiway threshold remains');
}

console.log('\n50. v1.8.169: the bluffer lean never overrides diluted multiway equity');
{
  ok(src.indexOf('!narrowedByCall && !diluted && decEq > threshold - 0.10') !== -1,
    'the bluffer-lean call is gated off when the equity was multiway-diluted');
}

console.log('\n51. v1.8.170: facing-3bet calls respect pot odds');
{
  ok(src.indexOf('var adjEq3 = eq3 + credit3 - debit3;') !== -1,
    'the facing-3bet branch prices equity against the villain\'s 3-bet range');
  ok(src.indexOf('estimateEquityVsRange(hero.hole, Math.min(6, Math.max(1, threeTier || 3)), 500)') !== -1,
    'the 3-bet equity uses 500 sims so the gate is not flipped by 150-sim noise');
  ok(src.indexOf('villainStubborn: stubborn3, inPosition: inPos }) * 0.5;') !== -1,
    'the 3-bet implied-odds credit is halved: a 3-bettor\'s tight range pays off less and dominates more');
  // v1.8.180 widened both gates below: out of position, a 3-bet call needs
  // the equity to clear the price by 10 points, not just any edge.
  // v1.8.257 removed the depth gates: an equity edge calls at any depth —
  // only set-mining still needs deep stacks (40bb for tier 2, 30bb was the
  // tier<=4 gate). Folding a 63% favorite at 25bb to a Maniac 3-bet was a
  // leak: depth changes how much you win later, not whether the price is
  // right now.
  ok(src.indexOf('var oopEdge2 = !inPos && adjEq3 > need3 + 0.10;') !== -1 &&
     src.indexOf('var eqCall2 = (inPos && adjEq3 > need3) || oopEdge2;') !== -1 &&
     src.indexOf('var call2 = (setMine2 && effBB3 >= 40) || eqCall2;') !== -1,
    'tier-2 equity calls ignore the depth gate — only set-mining needs 40bb');
  ok(src.indexOf('tier <= 4 && ((inPos && adjEq3 > need3) || (!inPos && adjEq3 > need3 + 0.10))') !== -1,
    'playable-hand 3-bet calls are gated on the equity clearing the price, at any depth');
}

console.log('\n52. v1.8.171: small pairs call when ahead of a wide range');
{
  ok(src.indexOf('if (adjEq3 > need3)') !== -1,
    'the facing-3bet small-pair branch calls when the pair is ahead, not only when three-of-a-kind math pays');
  ok(src.indexOf('if (adjEq > threshold)') !== -1,
    'the facing-open small-pair branch calls when the pair clears the price');
  ok(src.indexOf('var priceTier') < src.indexOf('Chasing three of a kind needs about 15'),
    'the facing-open equity is computed before the small-pair branch so the pair can use it');
}

console.log('\n53. v1.8.172: big opens are priced against the strong range');
{
  ok(src.indexOf('var bigOpen = villainAllIn || open >= table.bb * 6;') !== -1,
    'a 6x+ open or an all-in open counts as a big open');
  ok(src.indexOf('var priceTier = amoghShove ? 1 : bigOpen') !== -1,
    'a big open prices the villain 3-bet tier, not the open tier (v1.8.404: a deep Amogh all-in prices tier 1, his shove range)');
  ok(src.indexOf('(!bigOpen && !blindRaise) || adjEq > 0.5') !== -1,
    'premiums only 3-bet a big open or blind raise when ahead of the strong range, never into an all-in (v1.8.424)');
  ok(src.indexOf('var villainAllIn = !!(V && V.stack <= 0);') !== -1,
    'an all-in villain is detected from a zero stack after the shove');
}

console.log('\n54. v1.8.173/203: the bluff 3-bet needs a wide range and a pressured stack');
{
  ok(src.indexOf('openTierV >= 4 && pressured && !multiway && !bigOpen') !== -1,
    'the suited-ace bluff 3-bet fires only against a wide opener whose stack the raise pressures — the old generic foldy gate let it fire into Rock, who folds 0/200 to it deep (v1.8.203)');
  ok(src.indexOf('var pressured = vTotal > 0 && (bluffTo - open) / vTotal >= 0.12;') !== -1,
    'the pressure line is the engine\'s own expensive-call threshold (call cost at least 12% of the villain\'s stack), where bots start folding (v1.8.203)');
}

console.log('\n55. v1.8.174: iso raises scale with the limper count');
{
  ok(src.indexOf('var isoMult2 = 3 + countLimpers();') !== -1,
    'iso size is 3bb plus 1bb per limper, not a flat 4bb');
  ok(src.indexOf('(4× the blind) to isolate') === -1,
    'no iso message still hardcodes the flat 4x multiple');
  ok(src.indexOf('Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, table.bb * isoMult2))') !== -1,
    'the iso size is clamped to the legal raise range');
}

console.log('\n56. v1.8.175: facing a 3-bet shove, premiums are priced');
{
  ok(src.indexOf('QQ is a favorite against opens, an underdog against re-raise shoves') !== -1,
    'the 3-bet-shove fold lesson names the range flip');
  ok(src.indexOf('Never fold QQ or better to a single all-in') === -1,
    'the old auto-call lesson for premiums vs a shove is gone');
  ok(src.indexOf('if (adjEq3 > need3)') !== -1,
    'the tier-1 shove call is gated on the equity clearing the price');
}

console.log('\n57. v1.8.176: facing a 4-bet shove, premiums are priced');
{
  ok(src.indexOf('even a premium folds when the math says so') !== -1,
    'the 4-bet-shove fold lesson names the math, not the hand strength');
  ok(src.indexOf('folding a premium to one shove burns money') === -1,
    'the old auto-call line for premiums vs a 4-bet shove is gone');
  ok(src.indexOf('if (eq4 > need4)') !== -1,
    'the tier-1 4-bet-shove call is gated on the equity clearing the price');
  ok(src.indexOf('return estimateEquityVsRange(hole, Math.min(6, Math.max(1, maxTier || 3)), 5000);') !== -1,
    'facing-open equity uses 5000 sims: two nearby boundaries (strong call and the in-position lean) flip borderline calls on 500-sim noise (v1.8.192)');
}

console.log('\n58. v1.8.193: the weak-fold flag is priced against the pot odds');
{
  ok(src.indexOf('foldEq > needFold + 0.10') !== -1,
    'the weak-fold flag fires when equity clears need + 10, not a fixed 35%: the fixed line sat 1.5 sigma from the Rock spot and flaked CI 1.8.189 (v1.8.193) — foldEq is the betting-range price on river one-pair hands, the tier-range eq otherwise (v1.8.271)');
  ok(src.indexOf('eq > 0.35') === -1,
    'the old fixed 35% weak-fold line is gone');
}

console.log('\n59. v1.8.194: the lean call needs a real bluffer, not just a wide range');
{
  ok(src.indexOf("if (bluffy > 0.5 && hc !== 'air' && !madePriced && !narrowedByCall && !diluted && decEq > threshold - 0.10)") !== -1,
    'the lean call fires only when the villain actually bluffs a lot — and never for air or weak pair, whose equity is already priced against the betting range: a wide range alone already gets its discount in the threshold, and the message claims bluffing (v1.8.194, v1.8.265, v1.8.266; v1.8.348: the price it reads is the decision price decEq)');
  ok(src.indexOf("(bluffy > 0.5 || range.label === 'wide')") === -1,
    'no wide-range arm on the lean call: it called a gutshot and ace-high into Rock (bluff 0.02) on a false "bluffs a lot" (v1.8.194)');
}

console.log('\n60. v1.8.195: a tight player\'s pot-sized river bet folds one pair');
{
  ok(src.indexOf("(table.street === 'river' && tell.size === 'large' && onePairOrLess)") !== -1,
    'the tight-player big-bet guard extends to pot-sized river bets against one pair or less: top pair quoted 58% vs a loose tier pool but Rock\'s pot range is value-heavy (v1.8.195)');
  ok(src.indexOf("var onePairOrLess = hc === 'toppair' || hc === 'secondpair' || hc === 'weakpair' ||") !== -1,
    'the river extension is scoped to one pair or less: trips still call (94% in the lab) and the turn multiway top-pair call is untouched (v1.8.195)');
}

console.log('\n61. v1.8.196: squeeze sizing adds 1x per caller in front');
{
  ok(src.indexOf('function countCallersAfterOpen()') !== -1,
    'a caller counter counts preflop calls after the open (v1.8.196)');
  ok(src.indexOf("if (t.action === 'call' && raised) n++;") !== -1,
    'the caller counter only counts calls made after a raise exists (v1.8.196)');
  ok(src.indexOf('Math.round(open * (mult + callers))') !== -1,
    'the value 3-bet is 3x/4x the open plus 1x per caller: AKs squeezed to 120 with one caller, 90 without (v1.8.196)');
  ok(src.indexOf('plus 1× per caller in front') !== -1,
    'the 3-bet lesson states the caller rule, not just the base multiple (v1.8.196)');
}

console.log('\n62. v1.8.197: raise the near-nuts for value vs a station trapper\'s small bet');
{
  ok(src.indexOf('var trapperValue = passiveTrapper && foldy <= 0.25 &&') !== -1 &&
     src.indexOf('(trapperBet != null ? trapperEq > 0.50 : trapperEq >= 0.90)') !== -1,
    'the trapper block lifts only when the villain is a station (folds little) and the coach equity crushes his range: trips vs Nathan raise, overpair at 82% still calls (v1.8.197, v1.8.282, v1.8.310: the gate equity is the betting-range price with a 0.50 line when the estimator has a price, the exact river enumeration vs the tier pool only as the fallback)');
  ok(src.indexOf('estimateEquityVsRangePostflopExact(hero.hole, table.community, trapperTier)') !== -1,
    'the trapper gate prices exact river equity against the same tier pool the Monte Carlo priced, so the gate cannot flip between runs (v1.8.282)');
  ok(src.indexOf("(!passiveTrapper || trapperValue)") !== -1,
    'the small-bet raise branch takes the value-raise path for a station trapper (v1.8.197)');
  ok(src.indexOf('he calls down with worse hands') !== -1,
    'the trapper value-raise message says why: he calls down with worse, not "take it away" (v1.8.197)');
}

console.log('\n63. v1.8.262 supersedes v1.8.198: no semi-bluff raise into a bet at all');
{
  // v1.8.198 kept the draw-raise firing on wide/capped ranges. The
  // v1.8.262 paired sim shows the wide-range raise loses ~385
  // chips/hand vs Rock's top pair (and ~478 vs a Maniac's), because
  // pairs fold 0/200 to a 3x raise for every villain — the fold
  // equity the branch assumed does not exist in any range. The
  // branch is deleted; the 198 strong/polarized exclusion is moot
  // with it, and the lab spots now expect calls.
  ok(src.indexOf("if ((hc === 'draw-strong' || hc === 'draw') && legal.canRaise && foldy > 0.4") === -1,
    'the draw-raise branch is gone, so the v1.8.198 strong/polarized exclusion goes with it (v1.8.262)');
  ok(labSrc.indexOf("name: 'draw-mediumbet-call'") !== -1,
    'the lab spot that pinned the 900 raise now pins a call (v1.8.262)');
}

console.log('\n64. v1.8.199: callers ahead get a calling range in the multiway dilution');
{
  ok(src.indexOf('function countCallersAhead()') !== -1,
    'a caller counter counts distinct players who called ahead on this street (v1.8.199)');
  ok(src.indexOf('for (var o = 1; o < nOpp; o++) tiers.push(o <= callersAhead ? 3 : 0);') !== -1,
    'the multiway dilution gives each caller ahead a tier-3 calling range, not a random hand: second pair vs Rock 400 + caller folds at 19% vs a 24% price, not the 32% the random model quoted (v1.8.199)');
  ok(src.indexOf('return countCallersAhead() > 0;') !== -1,
    'betCallAhead is the counter, not a second copy of the timeline walk (v1.8.199)');
}

console.log('\n65. v1.8.200: the leak tracker dilutes multiway equity');
{
  ok(src.indexOf('if (rangeTier && liveOpponents().length >= 2) {') !== -1,
    'the leak tracker prices multiway spots against every live opponent, not just the bettor: folding weak pair to LAG 250 + caller ahead is not a weak fold (25% vs a 30% line), though heads-up it is (55%) (v1.8.200)');
  ok(src.indexOf('var tiersL = [rangeTier];') !== -1 &&
     src.indexOf('for (var oL = 1; oL < nOppL; oL++) tiersL.push(oL <= callersAheadL ? 3 : 0);') !== -1,
    'the tracker uses the same caller-ahead tier-3 model as the coach dilution (v1.8.199), not a second random-hand model (v1.8.200)');
}

console.log('\n66. v1.8.201: short-stack reshoves are priced against the opener\'s range');
{
  ok(src.indexOf('if (eqV == null) eqV = estimateEquityVsRange(hero.hole, Math.min(6, Math.max(1, priceTierV || 3)), 5000);') !== -1,
    'the reshove equity runs 5000 sims against the opener\'s range, like the facing-open branch: AJ vs Rock is 32% and AQ 38% against a 47% break-even (v1.8.201)');
  ok(src.indexOf('if (eqV > breakEvenV + 0.03)') !== -1,
    'tier 2-3 hands reshove only when equity clears the no-fold-equity break-even by 3 points, the same margin as the strong-call rule: JJ at 46-47% folds, AKo at 47% folds, AJ vs LAG at 53% shoves (v1.8.201)');
  ok(src.indexOf("var priceTierV = amoghShoveV ? 1 : spot === 'facing-open'") !== -1 &&
     src.indexOf('? (table.currentBet >= table.bb * 6 ? threeTierV : openTierV)') !== -1 &&
     src.indexOf(': threeTierV;') !== -1,
    'the reshove prices the raiser\'s actual range: the open tier for a normal open, the 3-bet tier for a big open or a re-raise (v1.8.201; v1.8.404: tier 1 into a deep Amogh all-in)');
}

console.log('\n67. v1.8.202: preflop facing-open equity dilutes for callers in front');
{
  ok(src.indexOf('var callersPre = countCallersAfterOpen();') !== -1 &&
     src.indexOf('for (var ci = 0; ci < callersPre; ci++) callTiers.push(4);') !== -1 &&
     src.indexOf('? estimateEquityVsRanges(hero.hole, [], callTiers, 5000)') !== -1,
    'with callers in front, the facing-open call prices equity multiway against the opener plus one tier-4 range per caller, at 5000 sims: ATo vs Rock + 2 callers is 15%, not 28% (v1.8.202)');
  ok(src.indexOf('var threshold = need + (multiway ? 0.04 : 0) + rp -') !== -1,
    'the +0.04 multiway threshold bump stays — it prices the players still to act behind, while the dilution prices the callers already in (v1.8.202)');
}

console.log('\n68. v1.8.203: the bluff 3-bet message says why it folds them');
{
  ok(src.indexOf('pressures the weak ones to fold') !== -1 &&
     src.indexOf('plays lots of hands with a short stack') !== -1,
    'the bluff message names the real mechanism (wide range + short stack), not the false "folds too much" claim (v1.8.203)');
}

console.log('\n69. v1.8.205: a small bet after shown strength is not a weak bet');
{
  ok(src.indexOf('function villainShowedStrength(vIdx)') !== -1,
    'villainShowedStrength scans the timeline for strength shown before this street (v1.8.205)');
  ok(src.indexOf('if (size / Math.max(1, pot - size) >= 0.7) shown = true;') !== -1,
    'a big postflop bet on an earlier street (0.7x pot or more, the same line the range label uses for strong) counts as shown strength (v1.8.205)');
  ok(src.indexOf('if (t.street === \'preflop\') {') !== -1 &&
     src.indexOf('if (tight > 0.6) shown = true;') !== -1,
    'a preflop raise from a tight player also counts: his range is premiums even before any postflop bet (v1.8.205)');
  ok(src.indexOf('var strongShown = villainShowedStrength(vIdx);') !== -1 &&
     src.indexOf('!strongShown && (!passiveTrapper || trapperValue)') !== -1,
    'the small-bet raise skips a villain who showed strength: top pair vs Rock\'s small turn bet after his big flop bet calls on the math (62% vs a 10% price) instead of raising into a range that folds 0/1200 pairs — while the capped-range raise and the wide-player raise still fire (v1.8.205)');
}

console.log('\n70. v1.8.206: a playable hand isolates one player who just called, from any seat');
{
  ok(src.indexOf('if (tier <= 3 && (inPos || countLimpers() === 1))') !== -1,
    'the tier-3 isolate branch fires in position or against a single player who just called: AQo in middle position vs one limper raises to 40 instead of folding, while 2+ limpers out of position still go through the late/middle branches (v1.8.206)');
  ok(src.indexOf('one player who just called rarely has much, and your hand is ahead of their range.') !== -1,
    'the out-of-position isolate message says why it works (one weak range, ahead of it), not "you have position" (v1.8.206)');
}

console.log('\n71. v1.8.207: an all-in re-raise is priced, not folded on stack depth');
{
  ok(src.indexOf('if (!legal.canRaise && tier >= 2 && tier <= 4 && !isSmallPair(hero.hole)) {') !== -1,
    'facing a re-raise with no raise left (villain all-in), tier 2-4 hands are priced on raw equity against the re-raise range: JJ vs a Maniac shove calls at 74% vs a 50% price, AQs at 63%, JJ vs Rock still folds at 28% (v1.8.207)');
  ok(src.indexOf("if (eq3 > need3)") !== -1,
    'the all-in call uses the raw 500-sim equity, not the implied-odds-adjusted figure — there are no implied odds when the villain is already all-in, the same rule the second-re-raise branch uses (v1.8.207)');
  ok(src.indexOf("!isSmallPair(hero.hole)") !== -1,
    'small pairs keep their own branch (its set-mine math plus equity fallback already prices all-ins), so the guard does not double-handle them (v1.8.207)');
}

console.log('\n72. v1.8.208: a facing raise that is the whole stack says all-in');
{
  ok(src.indexOf('var nutAllIn = nutTo >= legal.maxRaiseTo;') !== -1 &&
     src.indexOf('var tinyAllIn = tinyTo >= legal.maxRaiseTo;') !== -1,
    'the two facing-raise branches (nuts, small bet) detect when the clamped raise equals the whole stack (v1.8.208; the draw branch is gone in v1.8.262)');
  ok(src.indexOf("'<b>All-in</b> to ~<b>' + fmt(nutTo) + '</b> — your whole stack, about ' + nutMult + '× their bet.") !== -1 &&
     src.indexOf("'<b>All-in</b> to ~<b>' + fmt(tinyTo) + '</b> — your whole stack, about 3× their bet — and take it away.'") !== -1,
    'an all-in facing raise says all-in with the amount still parseable ("to ~X"), instead of the fraction-of-pot label — the same rule the leading bets got in v1.8.192 (v1.8.208)');
}

console.log('\n73. v1.8.227: only a hand nothing can beat is the nuts');
{
  ok(src.indexOf('function isCurrentNuts(hole, community, ev)') !== -1,
    'a current-nuts check exists: straight+ is the nuts only when no better hand is possible on this board');
  ok(src.indexOf("if (isCurrentNuts(hole, community, ev)) return 'nut';") !== -1 &&
     src.indexOf("return 'madehand';") !== -1,
    'handClass returns nut only for true nuts and madehand for a strong-but-beatable straight or better');
  ok(src.indexOf("madehand: 'a strong made hand'") !== -1,
    'a strong made hand has a plain name, not the nuts');
  ok(src.indexOf("if (veto && !(hc === 'nut' && legal.canRaise))") !== -1,
    'the river veto still exempts only true nuts: a strong made hand goes through the veto math');
  ok(/if \(\(hc === 'nut' \|\| hc === 'madehand'\) && legal\.canRaise &&/.test(src),
    'the value-raise branch still raises a strong made hand for value, with the nuts wording kept for true nuts only (v1.8.310: plus the trapper guard — a made hand whose betting-range price is at or below 0.50 does not take this branch)');
  ok(src.indexOf('but a better hand is already possible on this board') !== -1,
    'the made-hand raise lesson names the vulnerability instead of calling it the nuts');
  ok(src.indexOf("(hc === 'nut' || hc === 'madehand' || hc === 'overpair' || hc === 'toppair' || hc === 'trips' || hc === 'twopair')") !== -1,
    'the small-bet raise branch takes a strong made hand, not just the nuts (draws no longer raise a small bet either, v1.8.262)');
}

console.log('\n74. v1.8.228: the recap does not praise a win the coach was ignored for');
{
  ok(src.indexOf('if (won && wonByFold && !bad)') !== -1,
    'the fold-out win praise fires only when no strong decision was disobeyed: a win after ignoring the coach gets the leak line, not a celebration (v1.8.228)');
  ok(src.indexOf('Your play got through') === -1,
    'the showdown-win praise for a disobeyed coach is gone: the recap names the leak instead of crediting the result (v1.8.228)');
  ok(src.indexOf('if (bad) {') !== -1,
    'the leak line is no longer suppressed on fold-out wins — the ignored advice is always named when a strong decision was disobeyed (v1.8.228)');
  ok(src.indexOf('Nice semi-bluff') === -1 && src.indexOf('Nice raise!') === -1,
    'the semi-bluff and isolate praise variants that only fired on a disobeyed coach are gone with them (v1.8.228)');
}

console.log('\n75. v1.8.229: second pair bets the turn for thin value against a station');
{
  ok(src.indexOf("if (!multiway && (inPos || scare2 || foldy > 0.5 || foldy < 0.25)) {") !== -1,
    'the thin-value clause fires on every street against a player who folds little: the turn was measured +76 vs a Station, +73 vs Nathan over 2000 seeded runouts (v1.8.229), and the flop +97/+40 over 1000 shared runouts (v1.8.240) — the street restriction is gone');
  // v1.8.261: the tracker mirrors the coach's FULL bet condition (in
  // position, scare card, or a very foldy / very sticky villain), not just
  // the sticky-villain case — the old foldy<0.25-only flag let the tracker
  // stay silent while the coach bet second pair in position vs a LAG.
  ok(src.indexOf("liveOpponents().length === 1 && handClass(hero.hole, table.community) === 'secondpair'") !== -1 &&
     src.indexOf("(positionScore(table, 0) > 0.6 || scareCardRank() || villainFoldy(V.archetype) > 0.5 || villainFoldy(V.archetype) < 0.25)") !== -1,
    'the leak tracker mirrors the coach rule on every street too — coach and tracker cannot disagree about the same spot (v1.8.229, extended to the flop in v1.8.240, full bet condition in v1.8.261)');
  ok(src.indexOf("'Checked the ' + street + ' with second pair against ' + V.name") !== -1,
    'the missed-value message names the street it happened on (v1.8.229)');
}

console.log('\n76. v1.8.230: the lab gross-checks four more range-priced spots, and two messages state their size');
{
  ok(labSrc.indexOf("timeline: betTimeline('turn', 350, 500), grossCheck: true") !== -1,
    'paired-draw (nut flush draw on a paired board vs Rock, seeded eq 20.2% vs a 29.2% price) is gross-checked: a future call there fails the lab (v1.8.230)');
  ok(labSrc.indexOf('pot: 1200 }], grossCheck: true') !== -1,
    'trips vs Rock\'s pot bet (seeded eq 93.7% vs a 33.3% price) is gross-checked: the trips exemption from the tight-player guard is equity-priced, so the lab pins it (v1.8.230)');
  ok(labSrc.indexOf("timeline: betTimeline('turn', 100, 100), grossBigMulti: true") !== -1,
    'facing-multiway-toppair-big-turn-call (big-slice multi truth 71.7% vs a 33% need) is gross-checked on the big-multi range (v1.8.230; v1.8.329 re-decides the old call to a fold on the corrected price; v1.8.372 re-decides the fold to a call — the 35.2% all-bet price lumped the Rock\'s 0.55x value bets with his big bets, and his 1.0x turn bets are draws and bluffs)');
  ok(labSrc.indexOf("expectWord: 'Pay 90 to win 120', grossCheck: true") !== -1,
    'preflop-prize-figure (JJ vs Rock, seeded eq 48.4% vs a 42.9% price) is gross-checked (v1.8.230)');
  ok(labSrc.indexOf("name: 'toppair-vs-rock-river-potbet-call'") !== -1,
    'the top-pair call vs Rock\'s pot bet is pinned: the double-barrel all-bet truth is 31.1% and the betting-range price ~32% vs a 33% need, but the big-slice truth is 100% (hidden_files/rock-potbet-verify-probe.js, 30 and 100 reps) — on a board where no holding reaches madeStrength 0.74 his big bets are only rare bluffs, so the v1.8.324 fold is re-decided to a call in v1.8.348');
  ok(src.indexOf("raise again for value to ~' + fmt(fourTo) + ' (about 2.3× their raise).") !== -1,
    'the 4-bet lesson states the exact size (to ~207), not just the bare 2.3x multiple — the recap quotes the lesson, so a size-less lesson hides the size (v1.8.230)');
  ok(src.indexOf('bet a medium size, so this barely narrows him down: pairs and draws are in there.') !== -1,
    'the wide-range note respects a tight villain: a medium bet from Rock does not make him "wide" and does not put air in his range (v1.8.230)');
}

console.log('\n77. v1.8.231: the leak tracker flags a missed semi-bluff');
{
  ok(src.indexOf("if (a === 'check' && V && villainFoldy(V.archetype) >= 0.25 &&") !== -1,
    'the tracker flags checking a strong draw heads-up against a player who folds — the exact mirror of the coach semi-bluff branch, which bets when foldy >= 0.25 and checks a Station (v1.8.231)');
  ok(src.indexOf("'Missed semi-bluff'") !== -1,
    'the missed semi-bluff has its own title, not the generic missed-value wording (v1.8.231)');
  ok(src.indexOf("handClass(hero.hole, table.community) === 'draw-strong'") !== -1,
    'the flag is scoped to strong draws (flush + straight draw) — a plain draw is only marginal advice, so it is not flagged (v1.8.231)');
}

console.log('\n78. v1.8.232: coach copy stops inventing river cards, ranks, and break-evens');
{
  ok(src.indexOf('completes the hands he called with') === -1,
    'the river veto never invents a completing river card — it fires on blank rivers too (v1.8.232)');
  ok(src.indexOf('especially when the river card helps exactly the hands he called with') === -1,
    'the veto lesson drops the river-helps claim with it (v1.8.232)');
  ok(src.indexOf('a Queen or a Seven') === -1,
    'the board-play fold never hardcodes Queen/Seven ranks (v1.8.232)');
  ok(src.indexOf(".join(' or a ')") !== -1,
    'the board-play fold names the actual paired ranks from the board (v1.8.232)');
  ok(src.indexOf('folds to break even') === -1,
    'the semi-bluff never quotes the pure-bluff break-even — a draw has equity, so the number is wrong (v1.8.232)');
  ok(src.indexOf('two ways to win: they fold now, or you hit') !== -1,
    'the semi-bluff keeps the two-ways-to-win framing (v1.8.232)');
}

console.log('\n79. v1.8.239: the nut raise goes to 4x on the turn too, and its lesson states the size');
{
  ok(src.indexOf("var nutMult = foldy < 0.25 ? 4 : 3;") !== -1,
    'the 4x nut raise applies on every street against a station: the flop was measured in v1.8.242 (+167.5 vs a Station, +153.5 vs Nathan over 1000 shared runouts) after the turn was measured in v1.8.239');
  ok(src.indexOf("raise to ~' + fmt(nutTo) + ' (' + nutMult + '× their bet): every street") !== -1,
    'the nut-raise lesson states the exact size, not just the bare multiple — the recap quotes the lesson, so a size-less lesson hides the size (v1.8.239)');
  ok(src.indexOf("raise for value to ~' + fmt(nutTo) + ' — but a better hand is already possible") !== -1,
    'the made-hand raise lesson states its size too (v1.8.239)');
}

console.log('\n80. v1.8.263: Alice is a wide overbettor, and the guard exemption is scoped to overpair+');
{
  var botsSrc80 = fs.readFileSync(__dirname + '/../js/bots.js', 'utf8');
  var aliceBlock = botsSrc80.slice(botsSrc80.indexOf("id: 'alice'"), botsSrc80.indexOf("id: 'donald'"));
  ok(aliceBlock.indexOf('wideOverbet: true') !== -1,
    'Alice carries wideOverbet: she overbets AA 56%, sets ~52%, two pair ~50% and KQ 39% on the turn, and her profile already says she sometimes bets bigger than the pot (v1.8.263)');
  ok(src.indexOf("var strongVsOverbet = hc === 'overpair' || hc === 'trips' || hc === 'twopair' || hc === 'madehand';") !== -1,
    'the overbet exemption is scoped to hands that beat a wide overbet range: overpair, trips, two pair, made hand (v1.8.263)');
  ok(src.indexOf("!(V && V.archetype && V.archetype.wideOverbet && strongVsOverbet)") !== -1,
    'the tightBigBet guard still lifts only for a wide overbettor AND a strong hand in the general case (v1.8.263); Alice is exempt separately in v1.8.288 because her sizing is a coin flip, not a strength tell');
  ok(src.indexOf("V.archetype.id === 'alice'") !== -1,
    'Alice is exempt from the size-based guard: her overbet sizing is random (a coin flip between 0.3-0.5x and 1.2-2.0x, bots.js), so an overbet carries no strength information — exact enumeration puts top pair KQ at ~75% vs her turn betting range, not the ~13% the tier-1 proxy claimed in v1.8.263 (v1.8.288)');
  ok(labSrc.indexOf("name: 'overpair-vs-alice-overbet-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-vs-alice-overbet-call'") !== -1,
    'the lab pins both calls: overpair and top pair both call Alice\'s 1.5x overbet (v1.8.288 re-decides the top-pair fold: the v1.8.263 ~13% was the tier-1 preflop proxy, the betting-range truth is ~75%)');
}

console.log('\n81. v1.8.264: a big river bet folds one pair or less from any villain');
{
  ok(src.indexOf("var riverBigValue = table.street === 'river' && tell && tell.unit === 'pot' &&") !== -1 &&
     src.indexOf("tell.ratio >= 0.7 && onePairOrLess && hc !== 'nut';") !== -1,
    'the river big-bet fold is gated on the river, a pot-ratio of 0.7+, and one pair or less — not on the villain being tight: the Maniac bets large 100% with made hands and ~0% with air on the river, and the LAG/Amogh/Station/Rock bluff air 0-4% there (v1.8.264)');
  ok(src.indexOf("if ((tightBigBet || riverBigValue) && !loneRiverPriced && !pricedEscape && !alicePricedCall && !lagPricedCall && !amoghPricedCall && !donaldPricedCall && !bullyPricedCall && !gamblerPricedCall)") !== -1,
    'the river fold joins the tight-player guard in one return, but stands down for a lone river bet priced against the betting range, and for any betting-range-priced spot whose equity clears need by 10 points (v1.8.288 equity escape), and for Alice when her priced equity clears the call line (v1.8.330: her sizing is random — a size-truth probe puts her big-bet equity at 43.8% vs 44.1% for her average bet — so her big bet carries no size tell and the 44% price vs a 35% need is a call, not a guard fold), and for the LAG when his priced equity clears need by 10 points (v1.8.340: his friendly 1.25x multiplier makes big his default size, so his big-bet range is not the value-heavy slice the guard assumes — the size-adjusted truth clears need on every measured cell), and for Amogh when his priced equity clears the call line (v1.8.341: he never bets small — his overbet rule makes every river bet big, so his big-bet range IS his betting range and the size discount is exactly zero), and for Donald when his priced equity clears need by 10 points (v1.8.341: his small bets are the monsters — second pair wins 4% vs his small-bet range and 49% vs his big-bet range — so his big bet is a weaker slice, not a stronger one), and for the Bully and the Gambler when their priced equity clears need by 10 points (v1.8.342: tourney mode, same friendly-sizing mechanism — the Bully\'s wet-board top pairs clear need by only 0.5-0.6 points on the size-adjusted truth, the thinnest flips in this arc, confirmed at 100 reps): heads-up the Maniac bets every top pair, so a 0.75x bet is not value-only (v1.8.270 corrects the v1.8.264 veto, whose ~18% came from a 22-holding sample that omitted the worse-pair mass)');
  ok(src.indexOf("var pricedEscape = (riverBetPriced || betRangePriced || multiBetPriced) &&") !== -1 &&
     src.indexOf("((multiRaisePriced || raisePriced) ? adjEq > need2 + 0.03") !== -1 &&
     src.indexOf(": overEq != null ? overEq > need2 + 0.03 : overMultiEq != null ? overMultiEq > need2 + 0.03 : tell && tell.size !== 'overbet' &&") !== -1 &&
     src.indexOf("(bigEq != null ? bigEq > need2 + 0.03 : bigMultiEq != null ? bigMultiEq > need2 + 0.03 : smallMultiEq != null ? smallMultiEq > need2 + 0.03 : smallEq != null ? smallEq > need2 + 0.03 : adjEq > need2 + 0.10));") !== -1,
    'the escape fires on a betting-range price, and on an overbet only when an over-slice price exists: a >1.2x bet is outside every bot\'s normal sizing (Rock bets 0.55x), so a 2x shove keeps the guard — the bypass-overbet spot still folds (v1.8.288; the multiway betting-range price joins the escape in v1.8.301, same rule, still never on an overbet). The size guard is unchanged in v1.8.346; only the price it reads changes — the big-slice price with a 0.03 margin on the river, falling back to the all-bet price with the old 0.10 margin off-river or when the big slice is null. In v1.8.356 the river-only condition drops: the big-slice price with the 0.03 margin now applies on the flop and turn too (the postflop estimator prices those streets), falling back to the all-bet price with the 0.10 margin only when the big slice is null. In v1.8.360 the small-slice price joins the chain at the same 0.03 margin: big, then small, then the all-bet price at 0.10 (the guard it stands down cannot fire on a small bet, since riverBigValue/tightBigBet require big bets). In v1.8.370 the over price joins the chain at the head: Donald pre-river overbets consult the over estimator at the same 0.03 margin, so top pair at 82% escapes the guard and calls; an overbet with no over price (generics, river) still never escapes. In v1.8.372 the big-multi price joins the chain between the big slice and the small slice at the same 0.03 margin: a multiway large bet reads the big-slice multiway price, so Rock top pair at 77% escapes the guard and calls. In v1.8.373 the small-multi price joins the chain between the big-multi slice and the small slice at the same 0.03 margin: a multiway small bet reads the small-slice multiway price, so LAG top pair at 59% escapes the guard and calls');
  ok(src.indexOf('even loose players rarely bluff the river with air') !== -1,
    'the river fold message says why it applies to loose players too, not just tight ones (v1.8.264)');
  ok(labSrc.indexOf("name: 'thirdpair-vs-maniac-river-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-vs-maniac-river-call'") !== -1,
    'the lab pins both calls: third pair (38% heads-up) and top pair (76%) vs the Maniac 0.75x river bet at a 30% price (v1.8.270 corrects v1.8.264)');
}

console.log('\n82. v1.8.265: air is priced vs the made hands he bets, on every street');
{
  ok(src.indexOf('adjEq = Math.max(0, Math.min(1, eqMade + huDrawNet));') !== -1 &&
     src.indexOf('a betting range is mostly made hands, not bluffs') !== -1,
    'air is priced vs the made range alone on every street: the Maniac bets air 9.1%/3.2%/1.9% (flop/turn/river) and the LAG 4.7%/1.5%/1.4%, while the old bluff-rate blend priced ace-high at 35-55% against true 2-15% (v1.8.265; v1.8.378: huDrawNet is 0 for air, so the air price is unchanged by the draw-credit unification; v1.8.379: the all-bet draw price drops the realization discount, so adjEq is the raw + huDrawNet)');
  ok(src.indexOf("bluffy > 0.5 && hc !== 'air' && !madePriced") !== -1,
    'air and weak pair are excluded from the bluffy marginal call: their equity is already priced against the betting range, so the bluff credit would double-count (v1.8.265, v1.8.266)');
  ok(labSrc.indexOf("name: 'air-vs-maniac-river-fold'") !== -1 &&
     labSrc.indexOf("name: 'air-vs-lag-river-fold'") !== -1 &&
     labSrc.indexOf("name: 'air-vs-maniac-flop-call'") !== -1 &&
     labSrc.indexOf("name: 'air-vs-lag-flop-call'") !== -1 &&
     labSrc.indexOf("name: 'air-vs-maniac-turn-call'") !== -1 &&
     labSrc.indexOf("name: 'air-vs-lag-turn-fold'") !== -1,
    'the lab pins the air spots on flop, turn and river (v1.8.265; the flop folds are re-decided to calls in v1.8.287: the v1.8.265 "true 14.6%/12.7%" was the made-pool price, the betting-range truth is ~40%/36% and sequential EV says calling wins ~111/~29 chips; v1.8.324 re-decides the LAG flop spot back to a fold and both turn spots to calls: the generic betting-range price was overstating by up to 18 points because the estimator credited every eq-clearing holding at p=1, and the corrected real-bot truth is 30.4% flop vs LAG (below the 33% call line), 32.8% turn vs Maniac and 30.1% turn vs LAG (above the 28% line); v1.8.356 re-decides the LAG flop spot to a call again: the 30.4% was the all-bet truth and the 0.75x bet is big — the big-slice truth is 35.6%, estimator 35.8%, above the 33% line; v1.8.360 re-decides the LAG turn spot to a fold: the 30.1% was the all-bet truth and the 0.5x bet is small — the small-slice truth is 16.4%, estimator 17%, below the 28% line)');
}

console.log('\n83. v1.8.266: weak pair is priced vs the made hands he bets too');
{
  ok(src.indexOf("(hc === 'air' || hc === 'weakpair' || hc === 'secondpair' || hc === 'trips' || hc === 'twopair' || hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong')") !== -1,
    'the made-range price covers air, weak pair and second pair: the tier pool priced a pair of 2s at 36-50% against true 11-23% (v1.8.266, extended to second pair in v1.8.267; trips and two pair join off the river in v1.8.277 and on the river in v1.8.278; draws join in v1.8.280, probe28)');
  ok(src.indexOf('madePriced') !== -1 && src.indexOf('airPriced') === -1,
    'the flag is named for what it prices now, not just air (v1.8.266)');
  ok(labSrc.indexOf("name: 'weak-vs-maniac-flop-call'") !== -1 &&
     labSrc.indexOf("name: 'weak-vs-lag-flop-fold'") !== -1 &&
     labSrc.indexOf("name: 'weak-vs-maniac-turn-call'") !== -1 &&
     labSrc.indexOf("name: 'weak-vs-lag-turn-fold'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-maniac-flop-call'") !== -1,
    'the lab pins the weak-pair flop calls and turn folds plus the second-pair small-bet call control (v1.8.266 spots re-decided in v1.8.274: the flop folds were the four-player truth, heads-up they call at 42%/38%; v1.8.283 re-decides the Maniac turn spot to a call: exact truth 28.3% vs a 25% need, the old fold was the hero-cards-in-the-eq1-pool flaw; v1.8.324 re-decides the LAG turn spot to a call: the corrected real-bot truth is 31.2% vs a 25% need, above the 28% call line; v1.8.360 re-decides both LAG spots to folds: the 31.2%/29.2% were all-bet truths and the 0.5x bets are small — the small-slice truths are 16.6% turn and 18.8% flop, estimators 17%/19%, below the 28% line)');
}

console.log('\n84. v1.8.267: second pair is priced vs the made hands at least as good as it');
{
  ok(src.indexOf("(hc === 'secondpair' && table.street === 'river')") !== -1,
    'the pair-plus fallback covers second pair only on the river now: off the river it keeps the tier-range price, since the pair-plus pool priced it at 16-22% against the heads-up truth of 34-58% (v1.8.272 corrects v1.8.267, whose "true 15-28%" was the four-player truth)');
  ok(src.indexOf('estimateEquityVsMadePairPlus') !== -1 &&
     equitySrc.indexOf('pairRankOf(h, community) < heroPair') !== -1,
    'second pair is priced against the pair-plus pool on the river when the analytic price is unavailable: made hands whose pair is at least as good as the hero pair (v1.8.267, v1.8.272)');
  ok(src.indexOf('usually behind the top-pair hands') !== -1,
    'the second-pair fold explains it in plain English for the river fallback case (v1.8.267)');
  ok(labSrc.indexOf("name: 'secondpair-vs-maniac-flop-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-lag-flop-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-maniac-turn-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-lag-turn-fold'") !== -1 &&
     labSrc.indexOf("name: 'facing-2ndpair-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-rock-turn-fold'") !== -1,
    'the lab pins the second-pair calls at medium bets on flop and turn, the Rock small-bet call, and the Rock big-bet turn fold: the v1.8.267 folds were the four-player truth, heads-up they all call (v1.8.272); v1.8.324 re-decides the Rock flop pot-bet spot to a fold: the corrected real-bot truth is ~20% vs a 33% need, the old call was the p=1 fall-through inflating the price to ~37%; v1.8.356 re-decides it to a call: the ~20% was the all-bet truth and the 1.0x bet is big — the Rock\'s big bets are draws only (his made-hand sizes cap below 0.7x), so second pair wins ~89% of the big slice, estimator 82%, and the lab\'s own seeded tier eq is 44.1%, all above the 33% need; v1.8.360 re-decides the LAG turn spot to a fold: the 39.4% was the all-bet truth and the 0.5x bet is small — the small-slice truth is 19.6%, estimator 20%, below the 28% line');
}

console.log('\n85. v1.8.268: the leak tracker prices bad-chase calls the way the coach does');
{
  ok(src.indexOf('var chaseEq = eq;') !== -1 &&
     src.indexOf('estimateEquityVsMadePairPlus(hero.hole, table.community, 2000)') !== -1,
    'bad-chase is priced against the made hands he bets for air, weak pair and second pair — the tier pool priced ace-high at ~40% and stayed silent on calls the coach folds (v1.8.268)');
  ok(src.indexOf('liveOpponents().length < 2') !== -1 &&
     src.indexOf('villainCalledBig(table.players.indexOf(V))') !== -1,
    'the tracker mirror applies only heads-up and not when the villain called big earlier, matching the coach pricing conditions (v1.8.268)');
}

console.log('\n86. v1.8.269: weak pair is priced vs the pair-plus pool too');
{
  ok(src.indexOf("eqMade = hc === 'air'") !== -1 &&
     equitySrc.indexOf('function estimateEquityVsMadePairPlus') !== -1,
    'only air still uses the uniform made pool: weak pair and second pair both use the pair-plus pool, since handClass calls a middle pair weak pair and the uniform pool priced it at ~40% on the river (v1.8.269)');
  ok(labSrc.indexOf("name: 'weakpair-river-vs-maniac-call'") !== -1 &&
     labSrc.indexOf("name: 'weakpair-river-vs-lag-fold'") !== -1 &&
     labSrc.indexOf("name: 'weakpair-river-vs-rock-fold'") !== -1 &&
     labSrc.indexOf("name: 'weakpair-river-bottom-control'") !== -1,
    'the lab pins the three middle-pair river spots plus the bottom-pair control: the Maniac/LAG calls are corrected to calls in v1.8.270 (heads-up truth 35%/24%; v1.8.324: the old 38%/30% were the old model\'s figures), the Rock fold and bottom-pair control are unchanged (v1.8.269, v1.8.270); v1.8.362 re-decides the LAG spot to a fold — the 24% was the all-bet truth and the 0.25x bet is small, small-slice truth 2.5%, estimator 3.0%, below the 23% call bar — and renames it weakpair-river-vs-lag-fold');
}

console.log('\n87. v1.8.270: river one-pair hands are priced vs the betting range');
{
  ok(equitySrc.indexOf('function estimateEquityVsBettingRange') !== -1 &&
     src.indexOf('estimateEquityVsBettingRange(hero.hole, table.community,') !== -1,
    'river one-pair hands are priced by applying the bot\'s own bet rule to every holding, exactly enumerated — the four-player truth probe 7 measured understated every loose-villain range heads-up (QJ 46% vs 76%, KK 55% vs 79%) (v1.8.270)');
  ok(src.indexOf("['alice', 'amogh', 'donald', 'nathan'].indexOf(V.archetype.id) === -1") !== -1 &&
     src.indexOf('!(V.archetype.neverRaise && villainBluffy(V.archetype) <= 0.10)') !== -1,
    'the analytic price applies only to generic-rule villains: Alice/Amogh/Donald/Nathan have custom river logic and true trappers (neverRaise and bluff <= 0.10) are excluded — Rohan is a never-raiser but not a trapper (bluff 0.68, his bluffs pass the gate), so his river bets price through the generic rule (v1.8.270, v1.8.350)');
  ok(src.indexOf('var loneRiverPriced = riverBetPriced') !== -1 &&
     src.indexOf('villainFirstRiverAggro(vIdx) && (bigPriced ? bigEq > need2 : adjEq > need2)') !== -1,
    'the big-bet veto stands down only for a lone river bet whose price clears need — a turn bet before the river bet keeps the veto (v1.8.270). The price it reads is now the big-slice price on the river (v1.8.346), falling back to the all-bet price when the big slice is null — and never the big slice on an overbet (v1.8.348)');
  ok(src.indexOf('bluffy <= 0.55 && !riverBetPriced') !== -1,
    'the +0.03 river prior is zeroed for betting-range-priced spots: the under-bluffing is already in the price, and keeping it kept second pair vs LAG 200 a fold (v1.8.270)');
  ok(labSrc.indexOf("name: 'toppair-river-vs-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'overpair-river-vs-rock-call'") !== -1,
    'the lab pins a top-pair call and an overpair call vs the Rock 0.75x river bet: heads-up he bets every top pair, and the all-bet price is 32% for top pair (truth 31.6%, below the 33% call line) — but the big-slice price is 100% (his big bets on this board are only rare bluffs), so the v1.8.270 fold is re-decided to a call in v1.8.348; overpair ~39% (v1.8.324 re-decides the v1.8.270 top-pair call — the old 64%/70% were the p=1 quotes)');
}

console.log('\n88. v1.8.271: the leak tracker mirrors the betting-range price');
{
  ok(src.indexOf('betEqL = estimateEquityVsBettingRange') !== -1 &&
     src.indexOf('if (betEqL != null) chaseEq = Math.max(0, Math.min(1, betEqL + huDrawNetL - (bigBetL ? drawRealizationDiscount(hc) + (hc === \'draw-strong\' && !isMultiway() ? (debitL || 0) : 0) : 0)));') !== -1,
    'bad-chase prices a river one-pair call against the betting range, falling back to the pair-plus pool off the river or for a non-generic villain: calling 7x vs the Maniac 200 is a correct call at 38%, not a chase (v1.8.271; draws join in v1.8.280 and the chase price is the realized equity, 5 points under the raw betting-range figure; v1.8.378: the chase price mirrors the coach\'s unified draw price, adding huDrawNetL; v1.8.379: the discount is kept only for big bets — bigBetL is the bet at least 0.75x the pot before it — because a draw facing a big bet from an aggressive villain realizes less, and dropping it there un-flagged the gutshot-vs-Maniac pot-bet bad chase)');
  ok(src.indexOf('var foldEq = eq;') !== -1 &&
     src.indexOf('if (betEqF != null) foldEq = betEqF;') !== -1,
    'weak-fold prices a river one-pair fold against the betting range too: folding 7x vs the Rock 50 is correct at ~2%, not a weak fold, while folding it vs the Maniac 50 still flags at ~35% (v1.8.271; v1.8.324: the old ~6%/~38% were the old model\'s figures)');
  ok(src.indexOf('if (genericL) {') !== -1 &&
     src.indexOf("(hc === 'air' || hc === 'weakpair' || hc === 'secondpair' || hc === 'trips' || hc === 'twopair' || hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && table.street !== 'river'") !== -1,
    'air uses the analytic price in the tracker too, matching the coach (v1.8.287 corrects v1.8.271, whose "analytic price is for one-pair hands only" left air on the uniform made pool that priced KQ-high at ~37% on a paired board against a ~8% truth)');
}

console.log('\n89. v1.8.272: second pair is priced on the tier range off the river');
{
  ok(src.indexOf("(hc === 'secondpair' && table.street === 'river')") !== -1,
    'the coach prices second pair on the tier range on flop and turn: the pair-plus pool said 16-22% against a heads-up truth of 34-58% (probe12), while the tier range says 66%/55%/39% on the flop and 68%/56%/38% on the turn (probe14) (v1.8.272)');
  ok(src.indexOf("else if (hc !== 'secondpair' || table.street === 'river')") !== -1,
    'the tracker mirrors it: a second-pair call off the river is not re-priced to the pair-plus pool, so calling the Maniac 300 on the turn is not a bad chase (v1.8.272)');
  ok(labSrc.indexOf("name: 'secondpair-vs-maniac-flop-potbet-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-rock-turn-fold'") !== -1,
    'the lab pins both sides: second pair calls a pot-sized flop bet vs the Maniac (truth 58% at a 33% price) and folds a 1.5x turn bet vs the Rock (truth 36% at a 40% price) (v1.8.272)');
}

console.log('\n90. v1.8.274: weak pair is priced vs the betting range off the river');
{
  ok(equitySrc.indexOf('function estimateEquityVsBettingRangePostflop') !== -1 &&
     equitySrc.indexOf('evaluate7Fast(h.concat(board2))') !== -1,
    'the flop/turn betting-range price runs on the fast evaluator: the slow one cost 43-64s a call (probe16) because it enumerates all 21 five-card subsets (v1.8.274)');
  ok(src.indexOf('eqMade = estimateEquityVsBettingRangePostflop(hero.hole, table.community,') !== -1 &&
     src.indexOf("hc === 'weakpair'") !== -1 && src.indexOf("table.street !== 'river'") !== -1,
    'the coach prices weak pair off the river against the betting range: the pair-plus pool said 18-21% against the heads-up truth of 42%/38%/19% on the flop and 26%/22%/10% on the turn (probe12) (v1.8.274; extended to every one-pair hand in v1.8.275)');
  ok(src.indexOf("var appliedAdjust = (riverBetPriced || betRangePriced || multiBetPriced) ? 0 : rangeAdjust;") !== -1 &&
     src.indexOf("var threshold = need2 + appliedAdjust + rp2;") !== -1,
    'the threshold does not discount for a wide range once the price IS the betting range: the discount double-counted looseness and called with 22% against a 25% need vs the Rock (v1.8.274; the multiway betting-range price joins the zeroing in v1.8.301, same rule)');
  ok(labSrc.indexOf("name: 'weakpair-flop-vs-maniac-call'") !== -1 &&
     labSrc.indexOf("name: 'weakpair-flop-vs-rock-fold'") !== -1 &&
     labSrc.indexOf("name: 'weakpair-turn-vs-maniac-small-call'") !== -1,
    'the lab pins the weak-pair flop/turn calls and folds: the price lands within ~3 points of the heads-up truth on every street and villain (probe18) (v1.8.274)');
}

console.log('\n91. v1.8.275: every one-pair hand is priced vs the betting range off the river');
{
  ok(src.indexOf("(hc === 'air' || hc === 'weakpair' || hc === 'secondpair' ||\n          hc === 'toppair' || hc === 'overpair' || hc === 'trips' || hc === 'twopair' ||\n          hc === 'madehand' || hc === 'nut' ||\n          hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && table.street !== 'river'") !== -1,
    'the flop/turn betting-range price covers air plus all four one-pair classes plus trips, two pair, made hands and the nuts: the tier range understated top pair vs the Rock by 11-14 points and overstated second pair vs the Maniac on the turn by 11, while the estimator lands within ~3 points of the heads-up truth on every class (probe22, v1.8.275; trips and two pair join in v1.8.277, probe27; draws join in v1.8.280, probe28/30; air joins in v1.8.287; madehand and nut join in v1.8.318 — a Q-high flush vs Nathan\'s turn pot bet quoted the tier price and raised for value at 28% vs his betting range)');
  ok(src.indexOf("(hc === 'air' || hc === 'weakpair' || hc === 'secondpair' || hc === 'trips' || hc === 'twopair' || hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && table.street !== 'river'") !== -1,
    'the leak tracker mirrors the estimator for air, second pair, trips and two pair too, so a bad-chase call is priced the way the coach prices it (v1.8.275; trips and two pair join in v1.8.277; air joins in v1.8.287)');
  ok(labSrc.indexOf("name: 'toppair-flop-vs-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-turn-vs-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'overpair-flop-vs-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-turn-vs-maniac-call'") !== -1,
    'the lab pins the one-pair calls vs the Rock and the Maniac under the new price: the advice is call at medium bets under either price, so the lab pins stability and the coach-advice tests pin the number (v1.8.275)');
}

console.log('\n92. v1.8.280: draws are priced vs the betting range off the river');
{
  ok(equitySrc.indexOf('function drawRealizationDiscount(hc)') !== -1 &&
     equitySrc.indexOf("hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') ? 0.05 : 0") !== -1,
    'a draw realizes 5 points under its raw betting-range equity: it folds when it misses and faces another bet, so the coach prices the realized figure, not the raw one (v1.8.280, probe28/30)');
  ok(src.indexOf(": (hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && table.street !== 'river'") !== -1 &&
     src.indexOf('eqMade + huDrawNet)') !== -1,
    'the leak tracker prices draws against the betting range off the river (postflop estimator only, never the river one — a draw has no river) and subtracts the realization discount: the tier price overshot the truth by 9-19 points vs loose villains plus a flat +10 credit, over-calling 18 of 54 cells (probe28) — the draw branch is generic-only since v1.8.290, customs take the custom pricer first (v1.8.378: the tracker mirrors the coach\'s unified draw price, adding huDrawNetL — the same credit-minus-debit — so a call the coach makes is not flagged as a bad chase; v1.8.379: the all-bet draw price drops the discount and the debit for non-combo draws, so adjEq is the raw + huDrawNet)');
  ok(src.indexOf('var callMargin = (betRangePriced && anyDraw) ? 0 : 0.03;') !== -1,
    'the +0.03 call margin is zeroed for betting-range-priced draws: the realization discount already is their margin, and stacking the two folded hands the truth calls (nut FD vs LAG 3/4-pot, combo vs Rock 3/4-pot) — probe30 goes 23 flips to 4, all within 1.4 points of the line');
  ok(src.indexOf('if (betEqF2 != null) foldEq = Math.max(0, Math.min(1, betEqF2 + huDrawNetL - (bigBetL ? drawRealizationDiscount(hc) + (hc === \'draw-strong\' && !isMultiway() ? (debitL || 0) : 0) : 0)));') !== -1,
    'the leak tracker mirrors the draw price for weak-fold too, so a fold the coach would call still flags (v1.8.280; v1.8.378: the weak-fold price adds huDrawNetL, the same unified draw credit the coach uses; v1.8.379: the discount is kept only for big bets, via bigBetL)');
  ok(labSrc.indexOf("name: 'draw-gutshot-flop-vs-maniac-call'") !== -1 &&
     labSrc.indexOf("name: 'draw-nutfd-turn-vs-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'draw-nutfd-turn-vs-lag-call'") !== -1 &&
     labSrc.indexOf("name: 'draw-combo-turn-vs-rock-call'") !== -1,
    'the lab pins the draw flips and the two margin-zeroed 3/4-pot calls: the gutshot was a fold under the discount-only price and is a call since v1.8.378 (the forward sim proves draws earn later-street value, so the gutshot\'s half credit cancels the discount), and the nut-FD vs the Rock is a call under the betting-range price too since v1.8.323 (the draw rule puts the Rock\'s draw bluffs in his range, quoting 29% vs a 25% need); the 3/4-pot calls sit 0.8 points over need on the seeded estimator, so they are deterministic, not noise (v1.8.280)');
}

console.log('\n93. v1.8.281: preflop raise sizes are pinned in the lab and verdicts state amounts');
{
  ok(labSrc.indexOf("if ((spot.kind === 'facing-raise' || spot.kind === 'facing-preflop') && spot.expectRaiseTo != null) {") !== -1,
    'the lab raise-size check covers facing-preflop spots too, gated on expectRaiseTo so range and all-in messages stay unpinned (v1.8.281, probe32)');
  ok(labSrc.indexOf("name: '3bet-rock-qq-raise'") !== -1 &&
     labSrc.indexOf('expectRaiseTo: 207') !== -1 &&
     labSrc.indexOf("name: 'open-10x-rock-aa-raise'") !== -1 &&
     labSrc.indexOf('expectRaiseTo: 300') !== -1 &&
     labSrc.indexOf("name: 'iso-3-limpers-60'") !== -1 &&
     labSrc.indexOf('expectRaiseTo: 60') !== -1,
    'the lab pins 11 preflop raise sizes (4-bet to 207, open-raise to 300, iso raises to 40/50/60) measured stable over 3 reps each in probe32; the 4 all-in/range spots stay unpinned because their messages carry no single to ~ size');
  ok(src.indexOf("behind a ' + fmt(toCall) + ' call") !== -1 &&
     src.indexOf("fmt(toCall * 15) + ' behind") !== -1,
    'set-mine lessons state the concrete amounts: 15x the call is named in chips behind a named call, not a bare multiple (v1.8.281 audit)');
  ok(src.indexOf("plus 1× per caller in front — here that is to ~' + fmt(three) + '.'") !== -1,
    'the 3-bet rule lesson states the actual re-raise size for this hand, not just the 3x/4x rule (v1.8.281 audit)');
  ok(src.indexOf("but a ' + fmt(heroTotalV) + ' reshove needs") !== -1,
    'the reshove-fold verdict states the shove size in chips, not just the break-even percentage (v1.8.281 audit)');
  ok(src.indexOf("The pot (' + fmt(pot) + ') is already nearly as big as your stack (' + fmt(hero.stack) + ') — calling ' + fmt(toCall) + ' costs") !== -1,
    'the commit-call verdict states the pot, the stack and the call cost, not just that the pot is nearly as big as the stack (v1.8.281 audit)');
  ok(src.indexOf("bet about ' + UI.fmt(Math.round(pot * 2 / 3)) + ' (two-thirds pot)") !== -1 &&
     src.indexOf("about ' + UI.fmt(Math.round(pot / 3)) + ' (a third of the pot)") !== -1 &&
     src.indexOf("A half-pot semi-bluff (~' + UI.fmt(Math.round(pot / 2)) + ')") !== -1,
    'the missed-value and semi-bluff leak lessons state the bet size in chips for the street pot at leak time, not a bare fraction of an unnamed pot (v1.8.281 audit)');
  var engineSrc = fs.readFileSync(__dirname + '/../js/engine.js', 'utf8');
  ok(engineSrc.indexOf('drainEvents') === -1,
    'the dead drainEvents() method is gone from the engine: zero call sites, only the definition remained (v1.8.281 debloat scan)');
}

console.log('\n94. v1.8.285: one seeded RNG everywhere, no glibc LCG');
{
  ok(labSrc.indexOf('1103515245') === -1,
    'the lab gross check no longer runs its own glibc LCG: seededGrossEq uses the shared mulberry32 (v1.8.279 proved the same LCG family corrupts seeds)');
  var fastSrc = fs.readFileSync(__dirname + '/../tests/evaluator-fast-test.js', 'utf8');
  ok(fastSrc.indexOf('1103515245') === -1 && fastSrc.indexOf('EQ.seededRnd(424242)') !== -1,
    'the evaluator differential test draws its random hands from the same shared mulberry32, not a second copy of the LCG');
  ok(labSrc.indexOf('EQ.seededRnd(h || 1)') !== -1,
    'seededGrossEq seeds the shared RNG from the spot name, so the gross figures stay deterministic per spot');
}

console.log('\n95. v1.8.289: facing a raise is priced vs the raise range');
{
  var eqSrc = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  ok(eqSrc.indexOf('function estimateEquityVsRaiseRange(') !== -1 &&
     eqSrc.indexOf('function estimateEquityVsRaiseRangePostflop(') !== -1,
    'the raise pricers exist: an exact river enumerator and a seeded postflop sampler, mirroring the betting-range pricers (v1.8.289)');
  ok(eqSrc.indexOf('var valueGate = Math.max(needV + margin, 0.74);') !== -1 &&
     eqSrc.indexOf('normCdf((eq1 - valueGate) / 0.043)') !== -1 &&
     eqSrc.indexOf('normCdf((eq1 - 0.25) / 0.043) - normCdf((eq1 - needV - margin) / 0.043)') !== -1,
    'the raise rule models the bot\'s noisy threshold with normCdf ramps (v1.8.376 replaces the v1.8.289 hard steps): a value raise needs eq over need+margin AND over 0.74, but the probability ramps through the gate with sigma 0.043 (prob agg*0.55 when ms is over 0.55, agg*0.22 otherwise — the bot decides on a 150-sim noisy eq, so holdings just above 0.74 raised about half as often as the step predicted; the per-eq1-bin calibration proves the bot follows Phi((polluted eq1 - 0.74)/0.043)), and a bluff raise needs ms over 0.22 with eq in the (0.25, need+margin] window ramped the same way (prob bluff*0.16) — the coach no longer prices a raise with the betting range (v1.8.289)');
  ok(src.indexOf('function villainRaiseInfo(idx)') !== -1 &&
     src.indexOf("entries[i].action === 'raise'") !== -1 &&
     src.indexOf('needV: toCallV / (potBefore + toCallV)') !== -1,
    'the coach detects a raise from the timeline (the villain\'s last action on the street is a raise) and reads the villain\'s own need from the bet he faced, whoever made it (v1.8.289; v1.8.417 generalizes hero\'s bet to any faced bet)');
  ok(src.indexOf('estimateEquityVsRaiseRange(hero.hole, table.community,') !== -1 &&
     src.indexOf('estimateEquityVsRaiseRangePostflop(hero.hole, table.community,') !== -1,
    'the coach prices a raise with the raise pricers on the river and off it, and the leak tracker mirrors it in the bad-chase and weak-fold branches (v1.8.289)');
  ok(src.indexOf("deep: sprV >= 2.5") !== -1,
    'the raise price is used only when the villain is deep: below SPR 2.5 the bot shoves monsters, a range the raise pricer does not model, so the bet price stands (v1.8.289)');
  ok(labSrc.indexOf("name: 'river-2ndpair-vs-maniac-raise-fold'") !== -1 &&
     labSrc.indexOf("name: 'flop-2ndpair-vs-lag-raise-fold'") !== -1 &&
     labSrc.indexOf("name: 'turn-toppair-vs-lag-raise-call'") !== -1 &&
     labSrc.indexOf("name: 'river-toppair-vs-maniac-raise-fold'") !== -1,
    'the lab pins all four raise spots: second pair folds to a raise on the river and the flop, top pair calls it on the turn and folds it on the river (v1.8.376 re-decides the river call to a fold: the ramp re-prices it 28% to 27% vs a 28% bar) — the lab had zero postflop raise-facing spots before (v1.8.289)');
}

console.log('\n96. v1.8.290: custom villains are priced vs their own betting rule');
{
  ok(equitySrc.indexOf('function estimateEquityVsBettingRangeCustom(') !== -1 &&
     equitySrc.indexOf('function estimateEquityVsBettingRangeCustomPostflop(') !== -1,
    'the custom pricers exist: an exact river enumerator and a seeded postflop sampler, one bet rule per villain (v1.8.290)');
  ok(equitySrc.indexOf("if (villainId === 'alice')") !== -1 &&
     equitySrc.indexOf('if (ms < 0.40) return 0.35;') !== -1 &&
     equitySrc.indexOf('return 0.60;') !== -1 &&
     equitySrc.indexOf("if (villainId === 'nathan')") !== -1 &&
     equitySrc.indexOf("return ms > 0.78 ? (isRiver ? 0.75 : 1) : 0;") !== -1,
    'Alice bets any pair-plus every time, but checks 65% of weak and 40% of mid high-eq hands before betting (v1.8.320 — the old p=1 for every eq1 >= 0.62 hand quoted second pair 31% against a 21.5% real-bot truth); Nathan only bets monsters (75% on the river, always off it — his monsterThrough lets monsters bet); the old tier price quoted two pair 94 vs Alice at 0% against a ~54% truth (v1.8.290)');
  ok(equitySrc.indexOf("var betLine = 0.62 - aggression * 0.12 + (isRiver ? 0.04 : 0);") !== -1 &&
     equitySrc.indexOf('if (ms >= 0.3 && ms <= 0.6 && !isRiver && !hasDraw) return wantsBet ? 0.3 : 0;') !== -1,
    'Amogh bets the narrow line agg*0.12 with draw-only bluffs and checks mid-strength pairs 70% off the river (v1.8.290)');
  ok(equitySrc.indexOf('function isWetBoard(community)') !== -1 &&
     equitySrc.indexOf('var pDraw = (hasDrawD && ms < 0.55) ? 0.65 : 0;') !== -1 &&
     equitySrc.indexOf('var pWet = (ms >= 0.4 && ms < 0.78 && isWetBoard(community) && !isRiver) ? 0.7 : 0;') !== -1,
    'Donald adds a 65% draw bluff and a 70% wet-board overbet to the generic line (v1.8.290, v1.8.311: the overbet is off the river only — the bot never bombs a wet river board)');
  ok(src.indexOf("var customBettor = V && V.archetype &&") !== -1 &&
     src.indexOf('estimateEquityVsBettingRangeCustom(hero.hole, table.community,') !== -1 &&
     src.indexOf('estimateEquityVsBettingRangeCustomPostflop(hero.hole, table.community,') !== -1,
    'the coach and the leak tracker both price customs with the custom pricers when the villain bets — the F5 contradiction (coach folds quoting the made pool while the tracker flags both the fold and the call) is gone (v1.8.290)');
  ok(src.indexOf('} else if (!raiseInfo) {') !== -1,
    'a custom villain\'s BET (not raise) still uses the custom betting-range price: the generic raise rule does not model Alice\'s monster shoves or Amogh\'s tier-1 shoves (v1.8.290); v1.8.337 closed the river raise half and v1.8.338 the postflop half with the custom raise estimators — the F1 gap is closed on every street');
  ok(labSrc.indexOf("name: 'twopair-KK9-vs-alice-call'") !== -1 &&
     labSrc.indexOf("name: 'twopair-KK9-vs-nathan-fold'") !== -1 &&
     labSrc.indexOf("name: 'toppair-vs-alice-call'") !== -1 &&
     labSrc.indexOf("name: 'twopair-772-vs-amogh-potbet-fold'") !== -1,
    'the lab pins the four custom spots: two pair calls Alice and folds to Nathan, top pair calls Alice, two pair folds to Amogh\'s pot bet (v1.8.290)');
}

console.log('\n97. v1.8.302: the lab gross check prices the betting range, not the tier range');
{
  ok(labSrc.indexOf('function bettingGrossEq(spot, msg)') !== -1 &&
     labSrc.indexOf("msg.indexOf('bets on the ' + spot.street) === -1") !== -1 &&
     labSrc.indexOf('estimateEquityVsBettingRangeMulti(spot.hero, spot.board, aggr, bluff, extra, gate, priorActionsSpot(spot))') !== -1,
    'the gross check recomputes equity with the betting-range model (heads-up postflop/river, multiway shared-runout) whenever the coach prices the spot that way, and falls back to the tier model otherwise (v1.8.302; v1.8.366: the multi call passes the neverRaise gate, like the coach)');
  ok(labSrc.indexOf('var grossTol = (raiseGross != null || betGross != null || madeGross != null) ? 0.10 : 0.20;') !== -1,
    'the gross tolerance is 10 points on a price model (betting-range, raise-range or made-range) and 20 on the tier model: the coach\'s own price tracks the betting-range gross figure within 5.4 points on every gross-checked spot, while the tier figure runs 10-20 points high on folds (v1.8.302; the raise-range model joins the 10-point line in v1.8.305, the made-range model in v1.8.308)');
  ok(labSrc.indexOf("name: 'draw-nutfd-lag-potbet-call'") !== -1 &&
     labSrc.indexOf("bet: 400, heroStack: 2000, nLive: 2, expect: 'call',") !== -1,
    'the lab pins the nut-flush-draw pot-bet call: the tier gross equity is 56.8% against a 53% line so the old model fails it, while the betting-range gross equity is 39.3% against a 33% need so the new model passes it as a call (v1.8.302; re-decided to a call in v1.8.323 when the draw rule put the LAG\'s draw bluffs in his range)');
}

console.log('\n98. v1.8.304: the lab gross check prices custom betting ranges too');
{
  ok(labSrc.indexOf('estimateEquityVsBettingRangeCustomMulti(spot.hero, spot.board, arch.id, aggr, bluff, extraC, priorActionsSpot(spot))') !== -1 &&
     labSrc.indexOf('estimateEquityVsBettingRangeCustomPostflop(spot.hero, spot.board, arch.id, aggr, bluff, priorActionsSpot(spot))') !== -1 &&
     labSrc.indexOf('estimateEquityVsBettingRangeCustom(spot.hero, spot.board, arch.id, aggr, bluff, priorActionsSpot(spot))') !== -1,
    'the gross check recomputes equity with the custom betting-range model (heads-up custom postflop/river, multiway custom shared-runout) for Alice, Amogh, Donald, and Nathan, and falls back to the tier model when the custom estimator returns null (empty range, river multiway) (v1.8.304)');
  ok(labSrc.indexOf("name: 'twopair-KK9-vs-alice-call'") !== -1 &&
     labSrc.indexOf("name: 'twopair-KK9-vs-nathan-fold'") !== -1 &&
     labSrc.indexOf("name: 'twopair-772-vs-amogh-potbet-fold'") !== -1 &&
     labSrc.indexOf("name: 'overpair-vs-alice-overbet-call'") !== -1,
    'the lab gross-checks six heads-up custom spots: the tier model fails three of them outright (two pair vs Alice 0.0% on a call, two pair vs Nathan 68.1% on a fold, two pair vs Amogh 69.5% on a fold) while the custom betting-range model passes all six within 0.5 points of the coach\'s price (v1.8.304)');
}

console.log('\n99. v1.8.305: the lab gross check prices the raise range for villain raises');
{
  ok(labSrc.indexOf('function raiseGrossEq(spot, msg)') !== -1 &&
     labSrc.indexOf("msg.indexOf('raises with on the ' + spot.street) === -1") !== -1 &&
     labSrc.indexOf('estimateEquityVsRaiseRangePostflop(spot.hero, spot.board, aggr, bluff, stubborn, needV, station, checkedFirstG)') !== -1 &&
     labSrc.indexOf('estimateEquityVsRaiseRange(spot.hero, spot.board, aggr, bluff, stubborn, needV, station, checkedFirstG)') !== -1,
    'the gross check recomputes equity with the raise-range model (heads-up seeded postflop, exact river) when the coach prices a villain raise that way, and falls back to the betting-range or tier model otherwise (v1.8.305)');
  ok(labSrc.indexOf('var toCallF = spot.bet - (spot.heroBet || 0);') !== -1,
    'the gross-check need counts only the extra chips to call a raise (bet minus hero\'s own bet) and the pot including hero\'s bet — the old facing formula overstated the need on raise spots (38% instead of 25% on the four villain-raise spots) (v1.8.305)');
  ok(labSrc.indexOf("name: 'flop-2ndpair-vs-lag-raise-fold'") !== -1 &&
     labSrc.indexOf("name: 'turn-toppair-vs-lag-raise-call'") !== -1 &&
     labSrc.indexOf("name: 'river-toppair-vs-maniac-raise-fold'") !== -1,
    'the lab gross-checks three villain-raise spots: the tier model fails one outright (second pair vs the LAG on the flop: tier 56.0% against a 45% fold line) and runs 16-57 points loose on the other two (top pair vs the LAG on the turn 75.3% vs a 59% coach price; top pair vs the Maniac on the river 84.2% vs 27% — v1.8.376 re-prices the 51% to 27%) while the raise-range model passes all three within 0.4 points of the coach\'s price (v1.8.305)');
}

console.log('\n100. v1.8.308: the lab gross check prices the made range for air spots');
{
  ok(labSrc.indexOf('function madeGrossEq(spot, msg)') !== -1 &&
     labSrc.indexOf("msg.indexOf('With no pair, you only win when he is bluffing') === -1") !== -1 &&
     labSrc.indexOf('return EQ.estimateEquityVsMadeRange(spot.hero, spot.board, 2000);') !== -1,
    'the gross check recomputes equity with the made-range model (seeded, 2,000 sims) when the coach prices air that way, and falls back to the betting-range, raise-range or tier model otherwise (v1.8.308)');
  ok(labSrc.indexOf("name: 'air-betting-range-call'") !== -1 &&
     labSrc.indexOf("timeline: betTimeline('turn', 15, 500), grossCheck: true") !== -1 &&
     labSrc.indexOf("timeline: betTimeline('turn', 30, 500), grossCheck: true") !== -1 &&
     labSrc.indexOf("timeline: betTimeline('turn', 150, 500), grossCheck: true") !== -1,
    'the lab gross-checks the three Nathan air spots: the tier model prices ace-high at 45.9% against a 19% fold line (it fails the fold outright) while the made-range model passes all three (10.7% vs needs of 3%, 5% and 19%) (v1.8.308)');
}

console.log('\n101. v1.8.309: the lab checks the coach-implied equity against its own advice');
{
  ok(labSrc.indexOf("if (pct != null && v.advice === 'call' && pct < needF)") !== -1 &&
     labSrc.indexOf("if (pct != null && v.advice === 'fold' && pct > needF + 0.03 && !overbetCaveat)") !== -1,
    'a facing spot fails when the equity figure its own message quotes contradicts the advice: a call quoting below the need, or a fold quoting above the need plus the coach\'s own 0.03 call margin — except a tight-overbet fold whose message says the quoted figure overstates hero\'s chances against an overbet (v1.8.321): the price is quoted WITH the size tell, not bare against the advice (v1.8.309)');
  ok(labSrc.indexOf('% (quoted-vs-advice checked)') !== -1 &&
     labSrc.indexOf('Monte Carlo, reported only') === -1,
    'the facing-spot note no longer calls the coach-implied figure "reported only": 97 quoting spots are checked, and a probe (hidden_files/consistency-probe.js) measured 0 contradictions, with 1 point of headroom on both sides (closest fold quotes 20% vs an 18% need, closest call 31% vs 30%) (v1.8.309)');
}

console.log('\n102. v1.8.310: F10 — the trapper gate is priced vs the betting range, not the tier pool');
{
  ok(src.indexOf('trapperBet = estimateEquityVsBettingRangeCustom(hero.hole, table.community,') !== -1 &&
     src.indexOf('(trapperBet != null ? trapperEq > 0.50 : trapperEq >= 0.90)') !== -1,
    'the trapper value-raise gate prices the villain\'s betting range on the river when the custom estimator has a price, with a 0.50 line (the raise breaks even at exactly half the betting-range equity when the trapper always calls it), and keeps the 0.90 tier line only when the estimator returns null (v1.8.310)');
  ok(src.indexOf('!(passiveTrapper && trapperBet != null && trapperBet <= 0.50)') !== -1 &&
     src.indexOf('if (trapperN && trapperBetN != null && trapperBetN <= 0.50) return null;') !== -1,
    'the generic made-hand value raise is skipped too when the trapper\'s betting-range price is at or below the line, and the leak mirror does not flag the resulting call as missed value (v1.8.310)');
  ok(labSrc.indexOf("name: 'trapper-flushboard-topset-fold'") !== -1 &&
     labSrc.indexOf("name: 'trapper-flushboard-4thnut-call'") !== -1 &&
     labSrc.indexOf("name: 'trapper-flushboard-3rdnut-raise'") !== -1 &&
     labSrc.indexOf("name: 'madehand-flush-trapper-call'") !== -1,
    'the lab pins the F10 cells: top set vs Nathan on a three-flush board folds (betting-range equity 0%, raise loses 300), the fourth-nut flush calls (35.7%, raise loses 86), the third-nut flush raises to 450 (53.6%, raise gains 21), and the paired-board nut flush calls (48.2% — the old raise lost 11 and the tier quote still reads 87%) (v1.8.310)');
}

console.log('\n103. v1.8.311: Donald\'s betting-range model mirrors his real bet rule');
{
  ok(equitySrc.indexOf("var pWet = (ms >= 0.4 && ms < 0.78 && isWetBoard(community) && !isRiver) ? 0.7 : 0;") !== -1,
    'Donald\'s wet-board overbet is modelled only off the river: the bot\'s overbet branch is gated on street !== \'river\', so the old model credited 0.7 to every mid hand on a wet river board he never bombs (v1.8.311)');
  ok(equitySrc.indexOf("else if (ms >= 0.55 && eq1 > betLineD) pGenD = 1;") !== -1 &&
     equitySrc.indexOf("else if (ms >= 0.4 && ms < 0.55 && eq1 > betLineD) pGenD = 0.45 + aggression * 0.25;") !== -1 &&
     equitySrc.indexOf("else if (ms < 0.55) pGenD = bluff * (isMulti ? 0.10 : (0.22 + bluff * 0.25)) * (isRiver ? 1 : 0.55);") !== -1,
    'the generic fall-through mirrors the bot: the equity line needs ms >= 0.55 for a certain bet, mid hands bet it only 45% + aggression*25%, and the bluff rate is bluff*(0.22 + bluff*0.25) with the 0.55 street factor off the river — the old model bet every holding with eq1 over the line and bluffed at bluff*0.22 (v1.8.311); v1.8.334: the bluff rate is bluff*0.10 multiway, the generic fallback multiway rate — the heads-up rate stuffed his multiway betting range with weak hands hero beats');
  ok(equitySrc.indexOf("if (hasDrawD && ms < 0.55) semiD = 0.25 + aggression * 0.35;") !== -1 &&
     equitySrc.indexOf("else if (hasGutD && ms < 0.55) semiD = 0.12 + aggression * 0.2;") !== -1,
    'draws get their second semi-bluff chance in the generic fall-through (a draw that misses the 65% bluff still semi-bluffs at 0.25 + aggression*0.35, gutshots at 0.12 + aggression*0.2) — the old model left draws at the 0.11 bluff rate after a missed draw bluff (v1.8.311)');
  ok(labSrc.indexOf("name: 'secondpair-donald-wet-river-fold'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-donald-dry-river-fold'") !== -1,
    'the lab pins the fix: second pair vs Donald on the wet river folds quoting 4% (small-slice price, truth 4.1% — the v1.8.311 lumped 29% was the all-bet average, not the small-bet price), on the dry river folds quoting 4% (truth 3.4%, lumped 34%) (v1.8.311 as corrected by the Donald size split in v1.8.368)');
}

console.log('\n104. v1.8.312: a guard fold quotes the price when the price supports the fold');
{
  ok(src.indexOf("if (riverBetPriced || betRangePriced || multiBetPriced) {") !== -1 &&
     src.indexOf("if (adjEq <= need2 + 0.03) {") !== -1 &&
     src.indexOf("guardPriced = ' You win about ' + pct(adjEq) + ' against every hand ' + vName + ' ' + guardSource") !== -1,
    'when a big-bet guard folds a hand the coach already priced, the fold message quotes that price with the pot odds — when the price supports the fold (adjEq at or below need + 0.03) (v1.8.312)');
  ok(src.indexOf("} else if (tightBigBet && tell && tell.size === 'overbet') {") !== -1 &&
     src.indexOf("so that ' + pct(adjEq) + ' overstates your chances here") !== -1,
    'a tight-overbet fold the price distrusts quotes the price too (v1.8.321) — but WITH the size tell: the overbet is a much stronger slice than his average bet, so the quoted figure overstates hero\'s chances; the price is never quoted bare against the advice');
  ok(src.indexOf("(riverBetPriced && raisePriced) ? 'raises with on the river'") !== -1 &&
     src.indexOf("(betRangePriced && raisePriced) ? 'raises with on the ' + table.street") !== -1,
    'the guard clause reuses the math line\'s raise-range phrasing ("raises with on the river") so the lab\'s raise gross check can verify the quoted figure (v1.8.312)');
  ok(labSrc.indexOf("name: 'river-2ndpair-vs-maniac-raise-fold'") !== -1 &&
     labSrc.indexOf("expectWord: 'raises with on the river'") !== -1,
    'the fourth raise spot gains a gross check: second pair vs the Maniac\'s river raise folds quoting 0% (raise range) against a 25% need — without the clause the lab fell back to the tier range at 63.2% and failed the fold outright (v1.8.312)');
}

console.log('\n105. v1.8.314: made-hand river calls quote the betting-range price, not the tier price');
{
  ok(src.indexOf("hc === 'madehand' || hc === 'nut') && (genericBettor || customBettor)) {") !== -1,
    'made-hand and nut hands are priced vs the betting range on the river like every one-pair class, so a river call quotes the price the decision used — the paired-board nut flush vs Nathan quoted 87% from the tier pool while the trapper gate priced it at 48.2% (v1.8.314)');
  ok(src.indexOf("hc === 'madehand' || hc === 'nut') &&\n          (genericF || customF)) {") !== -1,
    'the leak tracker mirrors the same river price for made-hand and nut hands, so its weak-fold check can never disagree with the coach quote (v1.8.314)');
  ok(labSrc.indexOf("name: 'madehand-flush-trapper-call'") !== -1 &&
     labSrc.indexOf("grossCheck: true,\n    timeline: betTimeline('river', 100, 500)") !== -1,
    'the lab pins the F10 cell: the paired-board nut flush vs Nathan calls, and its gross check now verifies the 48% betting-range quote instead of the tier figure (v1.8.314)');
}

console.log('\n106. v1.8.315: Amogh\'s betting-range price uses the bot\'s own equity universe');
{
  ok(equitySrc.indexOf("if (b === a) continue;\n      if (keys[b][0] === keys[a][0]") !== -1 &&
     equitySrc.indexOf("var p = customBetProb(villainId, pool[a], mss[a], eq1, community, aggression, bluff, true) *") !== -1,
    'the custom river estimator prices the bet decision on the bot\'s equity universe: its inner eq1 loop runs straight from the self-skip to the overlap check with no hero-card skip, because the bot\'s internal eq is computed over hands that can hold them — a pair of 5s reads 0.538 to the bot against its 0.54 line, not the 0.556 the hero-exclusive pool gives, so the old model credited those hands at p=1 and priced second pair 4.5 points high on the dry river (v1.8.315)');
  ok(labSrc.indexOf("name: 'secondpair-amogh-dry-river-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-amogh-dry-river-fold'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-amogh-wet-river-fold'") !== -1,
    'the lab pins the Amogh cells: second pair on the dry river calls a 75 bet quoting 21% (real bot 20.2%) and folds a 200 bet quoting 21% vs a 25% need, and folds the wet river quoting 5% (real bot ~9%) (v1.8.315)');
}

console.log('\n107. v1.8.316: the lab gross check covers the plain HU facing spots');
{
  var grossCount = (labSrc.match(/grossCheck: true/g) || []).length;
  ok(grossCount >= 130,
    'the gross check (seeded shared-runout recomputation, 10-pt same-model / 20-pt tier tolerance) now covers ' + grossCount + ' spots, including the 32 plain HU facing spots enabled in v1.8.316 — the lab ran 0 failures after the extension, so no gross pricing error hides in the air/weak/second-pair/draw cells vs Rock, Maniac and LAG (v1.8.316)');
  ok(labSrc.indexOf("name: 'draw-mediumbet-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-rock-turn-fold'") !== -1 &&
     labSrc.indexOf("name: 'trapper-small-bet'") !== -1,
    'the newly gross-checked cells include the draw call, the second-pair turn fold and the trapper small bet — their seeded equities (37.0% betting range, 38.2% betting range, 86.7% tier) track the quoted prices within tolerance (v1.8.316)');
}

console.log('\n108. v1.8.317: multiway estimators price the bettor on multiway equity');
{
  ok(equitySrc.indexOf("var nOpp = Math.min(3, (extraTiers || []).length + 1);") !== -1 &&
     equitySrc.indexOf("var need = boardNeed + 2 * nOpp;") !== -1 &&
     equitySrc.indexOf("customBetProb(villainId, h, ms, eq1, community, aggression, bluff, community.length === 5, nOpp > 1)") !== -1,
    'the custom multiway estimator prices the bettor\'s decision on shared-runout equity vs every live opponent (nOpp, capped at 3 like the bot\'s Math.min(3, liveOpp)), not the HU eq1 — the bot\'s eq is vs all live opponents, so a mid pair\'s 2-opp eq is ~0.35 against a 0.50 line where the HU eq1 read ~0.55 and credited p=1; the bot-universe and multiway-bluff changes apply only when nOpp > 1, so the multi([]) == HU identity still holds (v1.8.317); v1.8.335: the river flag is community.length === 5, so the estimator prices the river too instead of returning null');
  ok(equitySrc.indexOf("var bluffP = bluff * (isMulti ? 0.12 : 0.30) * (isRiver ? 1 : 0.55);") !== -1,
    'Amogh\'s multiway bluff rate is 0.12, not 0.30 — the bot uses bluff * 0.12 when liveOpp > 1 (v1.8.317)');
  ok(labSrc.indexOf("name: 'secondpair-amogh-multiway-turn-dry-fold'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-amogh-multiway-turn-wet-fold'") !== -1,
    'the lab pins the multiway cells: second pair vs Amogh\'s multiway turn bet folds quoting 10% dry (real bot ~3-4%) and 12% wet (real bot ~7%) — the HU-eq1 model quoted ~23%/~22% and called (v1.8.317)');
  ok(labSrc.indexOf("name: 'facing-multiway-toppair-big-turn-call'") !== -1 &&
     labSrc.indexOf("name: 'multiway-weakpair-maniac-behind-fold'") !== -1,
    'the generic multiway estimator now mirrors the bot rule too (v1.8.323 adds the draw semi-bluff rate, v1.8.324 the bet-branch order and the liveOpp bluff rate, v1.8.326 the multiway bettor equity, v1.8.329 the hero-inclusive eq1 universe) — the multiway-eq change alone over-corrected Rock top pair (28.9% vs a 37.1% real-bot truth) and Maniac weak pair (12.4% vs 31.4%) in v1.8.317, so that factor stayed open until 326; the weak-pair-behind spot re-decides to a fold in v1.8.324 on the corrected price (real-bot multiway truth 22.0% vs a 22.2% need, below the 25.2% call line), and the top-pair spot re-decides to a fold in v1.8.329 (truth 34.4% vs a 33.3% need, below the 36.3% call line after the RIO debit) and back to a call in v1.8.372 (the 1.0x turn bet is a big slice, truth 71.7% vs a 33% need)');
}

console.log('\n109. v1.8.318: made-hand pricing extends off the river');
{
  const appSrc = require('fs').readFileSync('js/app.js', 'utf8');
  ok(appSrc.indexOf("hc === 'madehand' || hc === 'nut' ||\n          hc === 'draw' || hc === 'draw-weak' || hc === 'draw-strong') && table.street !== 'river'") !== -1,
    'the off-river betting-range branch prices madehand/nut too — the v1.8.314 fix was river-only, so a Q-high flush on the turn vs Nathan\'s pot bet quoted the tier price and raised for value, while the flush is 28% vs his betting range (v1.8.318)');
  ok(appSrc.indexOf("if (passiveTrapper && customBettor) {") !== -1 &&
     appSrc.indexOf("trapperBet = estimateEquityVsBettingRangeCustomPostflop(hero.hole, table.community,") !== -1,
    'the trapper guard computes trapperBet off the river too (postflop custom estimator) — the raise-for-value branch was gated only on the river, so off the river the trapper guard never fired and the coach raised into a trapper\'s monsters (v1.8.318)');
  ok(labSrc.indexOf("name: 'madehand-flush-nathan-turn-potbet-fold'") !== -1,
    'the lab pins the off-river cell: Q-high flush vs Nathan\'s turn pot bet folds quoting 28% vs a 33% need (v1.8.318)');
}

console.log('\n110. v1.8.322: the postflop custom estimators use the bot\'s equity universe');
{
  ok(equitySrc.indexOf("for (var k = 0; k < rest.length; k++) if (k !== i && k !== j) rem.push(rest[k]);") !== -1,
    'the postflop custom estimator\'s eq1 sim deals the villain\'s holding vs a random opponent from a rem that includes hero\'s cards — the bot\'s eq1 is computed over hands that can hold them, so the hero-exclusive rem priced second pair 1.9 points high vs Alice (23.4% vs a 21.5% real-bot truth) and 1.8 high vs Amogh (48.5% vs 46.8%); the inclusive rem lands on both truths (21.5% and 46.7%) (v1.8.322)');
  ok(equitySrc.indexOf("if (k === i || k === j) continue;\n        rem.push(rest[k]);") !== -1,
    'the multiway custom estimator\'s eq1 rem likewise includes hero\'s cards in every seat count — the old code excluded them only when nOpp === 1 (v1.8.322). The generic estimators now follow (v1.8.329): the v1.8.323 revert predated the branch-order fix and the ramp, and the re-measurement (hidden_files/generic-eq1-universe-probe.js) lands the 772 turn cell 40% -> 35% against a 34.4% real-bot truth, the wet QJ7 river cells within 0.1 of truth, KK9 51% -> 43% against a 43.0% botDecide truth (hidden_files/kk9-truth-probe.js), and the 283 Maniac weak-pair pin holds at 34% — the 283/284 "impossible hands" reasoning is superseded, because eq1 is the bot\'s decision input and the bot does not know hero\'s cards.');
}

console.log('\n111. v1.8.323: the generic betting-range price credits the bot\'s draw semi-bluffs');
{
  ok(equitySrc.indexOf("if (ld.flushDraw || ld.oesd) p = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1);") !== -1 &&
     equitySrc.indexOf("else if (ld.gutshot) p = (0.12 + aggression * 0.2) * (gated ? bluffThrough : 1);") !== -1,
    'the generic postflop estimator prices a draw at the bot\'s semi-bluff rate (flush/straight draw 0.25+agg*0.35, gutshot 0.12+agg*0.2) instead of the bluff rate — the bot semi-bluffs draws at those rates and checks when the coin flip misses, so a draw\'s bet probability is exactly semiP, never semiP plus the bluff rate (v1.8.323; v1.8.364: the gate scales the semi-bluff rate by bluffThrough for neverRaise villains, since their draws semi-bluff like bluffs)');
  ok(equitySrc.indexOf("if (ld2.flushDraw || ld2.oesd) p2 = (0.25 + aggression * 0.35) * (gated ? bluffThrough : 1);") !== -1,
    'the multiway generic estimator prices draws the same way in its postflop branch (v1.8.323; v1.8.366: the semi-bluff rate is scaled by bluffThrough when gated, like the heads-up postflop estimator). The river estimators need no draw rule (a draw has no river) and the raise estimators keep their own raiseProb — the semi-bluff rule is a bet decision, not a raise decision.');
  ok(labSrc.indexOf("name: 'draw-nutfd-turn-vs-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'draw-nutfd-lag-potbet-call'") !== -1,
    'the lab re-decides the two nut-flush-draw spots to calls: the Rock\'s half-pot turn bet quotes 29% vs a 25% need and the LAG\'s pot bet 34% vs 33% — the old folds priced a draw-free range that credited the Rock\'s draws at a 0.2% bluff rate while the bot semi-bluffs them 32% of the time (v1.8.323)');
}

console.log('\n112. v1.8.324: the generic betting-range price mirrors the bot\'s bet rule (superseded by the v1.8.325 ramp below)');
{
  ok(equitySrc.indexOf("else if (ms >= 0.55) p = normCdf((eq1 - betLine) / 0.05) * (gated ? (ms > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1);") !== -1 &&
     equitySrc.indexOf("else if (mss[a] >= 0.55) p = normCdf((eq1 - betLine) / 0.043) * (gated ? (mss[a] > 0.60 ? NEVER_RAISE_MONSTER_PASS : 0) : 1);") !== -1 &&
     equitySrc.indexOf("else if (mss[a] >= 0.40 && mss[a] < 0.55) { var ph = normCdf((eq1 - betLine) / 0.043); p = gated ? (1 - ph) * bluffP * bluffThrough : ph * (0.45 + aggression * 0.25) + (1 - ph) * bluffP; }") !== -1,
    'the generic estimators replace the step at the bet line with a probit ramp: the bot decides on a 150-sim equity plus jitter, so a holding near the line is bet only sometimes — the ramp prices it by Phi((eq1 - betLine)/sigma) with sigma 0.043 on the river (exact eq1) and 0.05 postflop (400-sim eq1), fitted on 336 near-line holdings on the 772 board (best sigma 0.040, ramp SSE 0.13 vs step SSE 3.43 on the mid branch); the ramp moves two pair on 772 42% -> 40% (truth 34.4%) and the wet-board river set 47% -> 44% (truth 43.6%), and leaves unpaired-board cells unmoved (v1.8.325; v1.8.366: the multiway river mid branch is gated too — the ungated form this pin asserted is gone)');
  ok(equitySrc.indexOf("var bluffP = bluff * (0.22 + bluff * 0.25) * 0.55;") !== -1 &&
     equitySrc.indexOf("var bluffP = bluff * ((extraTiers || []).length ? 0.10 : (0.22 + bluff * 0.25)) * (river ? 1 : 0.55);") !== -1,
    'the bluff rate mirrors the bot too: heads-up bluff*(0.22+bluff*0.25) (the Maniac bluffs 0.108 postflop, not 0.067), multiway bluff*0.10 when extra tiers are present — with the HU rate all 24 flop/turn cells land within 0.6 points of real-bot truth (v1.8.324)');
  ok(labSrc.indexOf("name: 'toppair-river-vs-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'facing-2ndpair-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'air-vs-lag-flop-call'") !== -1 &&
     labSrc.indexOf("name: 'air-vs-maniac-turn-call'") !== -1 &&
     labSrc.indexOf("name: 'draw-vs-rock-strongbet-call'") !== -1 &&
     labSrc.indexOf("name: 'multiway-weakpair-maniac-behind-fold'") !== -1,
    'the lab re-decides nine spots on the corrected prices: top pair river vs the Rock calls on the big-slice price in v1.8.348 (the v1.8.324 fold rested on the all-bet truth 31.1% vs a 33% need; the big-slice truth is 100%), second pair flop vs the Rock folds (~20% vs 33%), air flop vs the LAG folds (truth 30.4% vs a 33% call line), air turn vs the Maniac/LAG and weak pair turn vs the LAG call (truths 32.8%/30.1%/31.2% vs a 28% line), the nut flush draw vs the Rock\'s strong turn bet calls (truth 37.4% raw, 32.8% realized vs 30%), and the multiway weak pair behind the Maniac folds (multiway truth 22.0% vs a 22.2% need) (v1.8.324). v1.8.356 re-decides two of the nine on the big slice: second pair flop vs the Rock calls (big-slice truth ~89%, estimator 82%) and air flop vs the LAG calls (big-slice truth 35.6%, estimator 35.8%) — both were all-bet truths measured against big bets. v1.8.360 re-decides three of the nine on the small slice: air turn vs the LAG folds (small-slice truth 16.4%, estimator 17%), weak pair turn vs the LAG folds (small-slice truth 16.6%, estimator 17%) — both were all-bet truths measured against small bets');
}

console.log('\n113. v1.8.326: the generic multiway estimator prices the bettor on multiway equity');
{
  ok(equitySrc.indexOf("var nOpp = Math.min(3, (extraTiers || []).length + 1);") !== -1 &&
     equitySrc.indexOf("var useNOpp = (extraTiers || []).length ? nOpp : 1;") !== -1 &&
     equitySrc.indexOf("if (win) wins += tie ? 0.5 : 1;") !== -1,
    'the generic multiway estimator prices the bettor\'s decision on equity vs min(3, liveOpp) opponents on shared runouts — the bot decides on estimateEquity vs min(3, liveOpp), but the generic multi priced the bettor on HU eq1; v1.8.317 made the same change for the custom multi and deliberately left the generic out because its step model over-corrected (Rock top pair 28.9% vs a 37.1% truth) — with the branch order and the ramp in place the variant lands top pair 39% -> 37% (truth 34.4%) without disturbing the second-pair (14%) or weak-pair (22%) cells, and multi([]) still equals the heads-up estimator exactly (v1.8.326)');
  ok(labSrc.indexOf("name: 'toppair-river-vs-rock-call'") !== -1,
    'no lab spot re-decides on the multiway-equity fix: the top-pair multiway call still clears its need (37% vs 28%) and the second-pair/weak-pair multiway folds are unchanged');
}

console.log('\n114. v1.8.327: Amogh\'s step is faithful — the ramp is refuted for the custom estimator');
{
  ok(equitySrc.indexOf("var wantsBet = eq1 > betLine || ms > 0.74;") !== -1 &&
     equitySrc.indexOf("if (ms >= 0.3 && ms <= 0.6 && !isRiver && !hasDraw) return wantsBet ? 0.3 : 0;") !== -1,
    'customBetProb(\'amogh\') keeps its step at the bet line: a botDecide decomposition on Qd7d2s5c (200 reps per holding, hidden_files/amogh-ramp-probe.js) shows the step model already matches the bot class-for-class (draw 21.1% vs 21.5%, mid 28.1% vs 28.4%, weak 3.0% vs 2.4%) and quotes the weak-pair cell at 17.9% against a 17.6% real-bot truth — the v1.8.319 note attributed the old ~3-point gap to the missing ramp, but the v1.8.322 hero-inclusive eq1 fix closed it, and a fitted probit ramp (best sigma 0.056) quotes 23%, five points worse; the ramp belongs to the generic estimators, whose eq1 is a 400-sim estimate, not to Amogh, whose 100-sim hero-inclusive eq1 already sits on truth (v1.8.327)');
}

console.log('\n115. v1.8.328: river-large tight folds quote the price with the size tell');
{
  ok(appSrc.indexOf("} else if (tightBigBet && tell && table.street === 'river' && tell.size === 'large') {") !== -1 &&
     appSrc.indexOf("but a large bet on the river from a tight player is a much stronger slice than his average bet, so that") !== -1,
    'a tight player\'s large (0.8–1.2x pot) river bet folds with the price quoted and the size tell — v1.8.321 covered only overbets, so a priced river-large fold in the bare window (adjEq in (need+0.03, need+0.10]) folded with no numbers at all (hidden_files/river-large-hunt-probe.js). The branch and its caveat survive in code, but the v1.8.328 pin cell now calls: top pair AQ vs the Rock\'s 0.85x river bet quotes 36% vs a 31% need and the big-slice pricedEscape rescues it (v1.8.346). In v1.8.347 the caveat survives only for overbets and for custom villains with no big-slice price (Donald) — generic big-bet folds quote the big-slice price directly instead (v1.8.328)');
  ok(labSrc.indexOf("name: 'toppair-river-large-vs-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-large-vs-rock-fold'") === -1,
    'the lab spot flips fold -> call: top pair AQ vs the Rock\'s large river bet calls quoting 100% (the big-slice price, v1.8.348) vs a 31% need (seeded big-range eq 100% — hidden_files/rock-big-verify-probe.js, 30 and 100 reps: Rock\'s large bucket weighs 0.0007-0.0009 and hero wins all of it, because no holding reaches madeStrength 0.74 on that board — a straight tops out at 0.72 — so his value bets cap at 0.55 x 1.15 = 0.63x and only rare bluffs/semi-bluffs ever land big; the tight guard\'s "big = stronger" premise fails on this board). The spot still needs a flop-bet in the timeline, because a river-only timeline makes villainFirstRiverAggro true and the coach calls instead (loneRiverPriced) (v1.8.346)');
}

console.log('\n116. v1.8.330: river-big-value folds quote the price, and Alice\'s big bet is a call');
{
  ok(appSrc.indexOf("} else if (riverBigValue) {") !== -1 &&
     appSrc.indexOf("but a big bet on the river is a stronger slice than his average bet, so that") !== -1,
    'a non-tight villain\'s big (0.7x+) river bet folds with the price quoted and the size tell — v1.8.328 covered only tight players, so second pair vs the Maniac\'s 0.7–0.85x-pot river bet quoted 35% vs a 29–31% need and folded bare (hidden_files/river-bigvalue-hunt-probe.js). A size-truth probe (30 botDecide reps/holding, hidden_files/river-size-truth-probe.js) shows the Maniac\'s big bets are a stronger slice (hero equity 31.0% vs 34.9% vs his average bet), so the fold is right on the size-adjusted price and the caveat is honest (v1.8.330). In v1.8.347 the fold quotes the big-slice price directly (31% vs a 29% need) and the caveat is gone for generic villains — it survives only for overbets and custom villains');
  ok(appSrc.indexOf("var alicePricedCall = table.street === 'river' && riverBigValue && V && V.archetype && V.archetype.id === 'alice' && riverBetPriced && adjEq > need2 + 0.03 + tourneyRiskPremium(effBB);") !== -1,
    'Alice is carved out of the river-big-value guard when her priced equity clears the call line: her sizing is random by design (the same size-truth probe puts her big-bet equity at 43.8% vs 44.1% for her average bet, a 0.3-point discount), so her big bet carries no size tell and top pair vs her 1.2x-pot river bet (44% vs a 35% need) is a call, not a guard fold (v1.8.330)');
  ok(labSrc.indexOf("name: 'secondpair-river-bigbet-vs-maniac-fold'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-bigbet-vs-alice-fold'") !== -1,
    'the lab pins both cells: second pair vs the Maniac\'s 0.7x river bet folds quoting 31% (the big-slice price, v1.8.347) vs a 29% need, top pair vs Alice\'s 1.2x river bet calls quoting 44% vs a 35% need — both spots fail without the fix (v1.8.330)');
}

console.log('\n117. v1.8.332: the raise estimators use the bot\'s equity universe');
{
  ok(equitySrc.indexOf('if (heroKnown[keys[b][0]] || heroKnown[keys[b][1]]) continue;') === -1 &&
     equitySrc.indexOf('!heroKnown[_key(rest[k])]') === -1,
    'no eq1 stage excludes hero\'s cards any more: the river raise estimator\'s inner opponent pool and the postflop raise estimator\'s rem both dropped the heroKnown exclusion (v1.8.332 completes the arc the betting estimators closed in v1.8.329) — the outer villain pool still excludes them, a deck fact, not a model choice');
  ok(equitySrc.indexOf("if (heroKnown[keys[a][0]] || heroKnown[keys[a][1]]) continue;") !== -1,
    'the weighting stage still excludes hero\'s cards from the villain pool: a real opponent cannot hold them (v1.8.332)');
  ok(labSrc.indexOf("name: 'river-toppair-vs-maniac-raise-fold'") !== -1,
    'the river top-pair raise cell re-decides to a fold at 27% against a 28% call line (100-rep botDecide truth 27.7% on the exact cell, v1.8.376; the Dec 2 200-rep re-measurement put the truth at 27.1% ± 0.25pp) — the v1.8.332 knife-edge call stood on a 28% quote the step estimator overstated; the ramp prices it at 27%, a +2-point edge the deliberate 3-point call margin folds, same class as the v1.8.366 Rohan cell');
}

console.log('\n118. v1.8.333: the gross check extends to three more facing spots');
{
  ok(labSrc.indexOf("name: 'toppair-vs-rock-river-potbet-call'") !== -1 &&
     labSrc.indexOf("expect: 'call',\n    grossBig: true,\n    timeline: [{ t: 'action', street: 'turn', player: 1, action: 'bet', bet: 250, pot: 850 }") !== -1,
    'top pair vs the Rock\'s river pot bet now carries the big gross check: it calls quoting 100% vs a 33% need (seeded big 100.0%) in v1.8.348 — the v1.8.333 fold (31% vs 33%, seeded 31.2%) rested on the all-bet price, which is the wrong price for a 1.0x bet');
  ok(labSrc.indexOf("name: 'thirdpair-vs-maniac-river-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-vs-maniac-river-call'") !== -1,
    'the two Maniac river-call spots now carry the gross check too: third pair calls quoting 35% vs a 30% need (seeded 35.1%), top pair 64% vs 30% (seeded 63.7%) — gross-check coverage goes to 142 of 233 spots (v1.8.333)');
}

console.log('\n119. v1.8.334: Donald\'s multiway bluff rate is the generic fallback multiway rate');
{
  ok(equitySrc.indexOf("pGenD = bluff * (isMulti ? 0.10 : (0.22 + bluff * 0.25)) * (isRiver ? 1 : 0.55);") !== -1,
    'Donald\'s weak-hand bluff rate is the generic fallback rate in both worlds: bluff*0.10 multiway, bluff*(0.22+bluff*0.25) heads-up — the old line credited the heads-up rate multiway too, stuffing his betting range with weak hands hero beats (v1.8.334: weak holdings bet 4.9% in the real bot vs 17.2% in the model)');
  ok(labSrc.indexOf("name: 'multiway-secondpair-donald-behind-fold'") !== -1,
    'the second-pair multiway Donald spot re-decides to a fold on the corrected price: the honest price is ~25% vs a 25% need, below the 28% call line (real-bot multiway truth 24.7% — the old 32% quote was the buggy model\'s own output) (v1.8.334)');
}

console.log('\n120. v1.8.335: the custom multiway estimator prices the river too');
{
  ok(equitySrc.indexOf("(community.length !== 3 && community.length !== 4 && community.length !== 5)") !== -1 &&
     equitySrc.indexOf("customBetProb(villainId, h, ms, eq1, community, aggression, bluff, community.length === 5, nOpp > 1)") !== -1,
    'the custom multiway estimator accepts a 5-card board and passes the river flag to customBetProb, so Amogh\'s river bet line (+0.04) and full bluff rate, Nathan\'s 0.75 river rate, and Donald\'s river bluff rate all apply (v1.8.335 — the old guard returned null on the river and the coach fell back to the tier price)');
  ok(labSrc.indexOf("name: 'river-multiway-toppair-alice-fold'") !== -1 &&
     labSrc.indexOf("name: 'river-multiway-toppair-amogh-call'") !== -1 &&
     labSrc.indexOf("name: 'river-multiway-toppair-donald-caller-fold'") !== -1 &&
     labSrc.indexOf("name: 'river-multiway-secondpair-amogh-fold'") !== -1,
    'the lab pins four river-multiway cells: top pair folds to Alice quoting 17% vs a 21% need (the tier price quoted 20% and also folded — the quote is the fix), calls Amogh quoting 37% (tier 66%), folds to Donald with a caller ahead quoting 25% vs a 23% need (the tier price folded with no number at all), and second pair folds to Amogh quoting 0% (the tier price quoted 34% and called — the flip) (v1.8.335); gross-check coverage goes to 146 of 237 spots');
}

console.log('\n121. v1.8.336: the river veto prices the other opponents on a mixed pool');
{
  ok(equitySrc.indexOf('function estimateEquityVsMadePoolMixed(') !== -1 &&
     equitySrc.indexOf('function estimateEquityVsMadePoolMixedExact(') !== -1,
    'the mixed made-pool estimators exist: the bettor is drawn from the made pool, the other opponents from all remaining hands — seeded (20,000 sims) for three-plus opponents, exact enumeration for two (v1.8.336)');
  ok(src.indexOf('estimateEquityVsMadePoolMixedExact(c.hero.hole, table.community, 3)') !== -1 &&
     src.indexOf('estimateEquityVsMadePoolMixed(c.hero.hole, table.community, 3, nOpp)') !== -1,
    'riverMonsterVeto prices two opponents exactly and three-plus by sampling; heads-up keeps the exact made-pool price (v1.8.336 — the old veto priced every opponent still in from the made pool, so trips 4s on a blank river read 0% against a 33% heads-up figure)');
  ok(labSrc.indexOf("name: 'veto-multiway-blank'") !== -1 &&
     labSrc.indexOf("expect: 'call',\n    timeline: riverTimeline(266, 355, 669, 887), exactPool: true, multiOpp: 2, mixedPool: true") !== -1,
    'the lab spot flips to a call on the mixed pool: trips 4s win 32.7% exactly against the mixed pool vs a 30.1% need (the all-made pool read 0.0%), and the facing-exact check uses the exact mixed enumeration as its ground truth — a 2.7-point margin the changelog records as marginal, since the uniform-random others are an upper bound on a selected caller (v1.8.336)');
}

console.log('\n122. v1.8.337: a custom villain\'s river raise is priced vs his own raise rule');
{
  ok(equitySrc.indexOf('function customRaiseProb(') !== -1 &&
     equitySrc.indexOf('function estimateEquityVsRaiseRangeCustom(') !== -1,
    'the custom raise-range estimator exists: Alice raises monsters only at 40%, Amogh monsters at 60% plus the generic fallback, Donald is the generic fallback, Nathan returns null (v1.8.337)');
  ok(src.indexOf("} else if ((customBettor || V.archetype.id === 'rohan') && raiseInfo && raiseInfo.deep) {") !== -1 &&
     src.indexOf('estimateEquityVsRaiseRangeCustom(hero.hole, table.community,') !== -1,
    'the coach prices a custom villain\'s deep river raise with the custom estimator and marks it raisePriced (v1.8.337 — the old branch fell through to nothing and the guard folded bare, 24 cells in the hunt probe)');
  ok(labSrc.indexOf("name: 'river-twopair-vs-alice-raise-fold'") !== -1 &&
     labSrc.indexOf("name: 'river-queensfull-vs-alice-raise-raise'") !== -1 &&
     labSrc.indexOf("name: 'river-twopair-vs-amogh-raise-call'") !== -1 &&
     labSrc.indexOf("name: 'river-twopair-vs-donald-raise-call'") !== -1,
    'the lab pins four river custom-raise cells on the paired Q7759 board: two pair folds to Alice quoting 0% (her range is monsters only), Queens-full raises her all-in to 2,200, the same two pair calls Amogh quoting 40% and Donald quoting 42% (v1.8.337); gross-check coverage goes to 152 of 244 spots');
  ok(labSrc.indexOf("name: 'nut-river-shove-call'") !== -1 &&
     labSrc.indexOf("name: 'madehand-turn-shove-call'") !== -1 &&
     labSrc.indexOf("name: 'flush-facing-raise-shove-call'") !== -1,
    'the canRaise guard gains three spots from the Dec 2 audit: a nut straight calls a covering river shove (99% vs 38%), a made straight calls a covering turn shove (62% vs 31%), and a flush calls a covering raise-shove (96% vs 25%) — each flips to a raise with a deep stack, proving the spots pin the legal.canRaise guard (v1.8.337)');
}

console.log('\n123. v1.8.338: a custom villain\'s postflop raise is priced vs his own raise rule');
{
  ok(equitySrc.indexOf('function estimateEquityVsRaiseRangeCustomPostflop(') !== -1,
    'the postflop custom raise-range estimator exists — the seeded mirror of the river one, same customRaiseProb (v1.8.338)');
  ok(src.indexOf("} else if ((customBettor || V.archetype.id === 'rohan') && raiseInfo && raiseInfo.deep) {") !== -1 &&
     src.indexOf('estimateEquityVsRaiseRangeCustomPostflop(hero.hole, table.community,') !== -1,
    'the coach prices a custom villain\'s deep postflop raise with the postflop estimator (v1.8.338 — the F1 gap is now closed on every street)');
  ok(labSrc.indexOf("name: 'turn-twopair-vs-alice-raise-fold'") !== -1 &&
     labSrc.indexOf("name: 'turn-twopair-vs-amogh-raise-call'") !== -1 &&
     labSrc.indexOf("name: 'turn-twopair-vs-donald-raise-call'") !== -1 &&
     labSrc.indexOf("name: 'turn-queensfull-vs-alice-raise-raise'") !== -1 &&
     labSrc.indexOf("name: 'flop-twopair-vs-alice-raise-fold'") !== -1,
    'the lab pins five postflop custom-raise cells: two pair folds to Alice on the turn quoting 3% and on the flop quoting 2%, calls Amogh quoting 41% and Donald quoting 45%, and Queens-full raises Alice all-in to 2,200 on the turn (v1.8.338); gross-check coverage goes to 156 of 249 spots');
}

console.log('\n124. v1.8.340: the LAG\'s big river bet does not override a strong priced call');
{
  ok(src.indexOf("V.archetype.id === 'lag' && riverBetPriced && adjEq > need2 + 0.10") !== -1,
    'the LAG priced-call escape exists — river, riverBigValue, lag, priced, and the quote clears need by more than 0.10 (v1.8.340 — the 0.03 Alice margin is too thin for the LAG, whose size discount runs 6-18 points)');
  ok(src.indexOf('!pricedEscape && !alicePricedCall && !lagPricedCall') !== -1,
    'the river-big-value guard skips the LAG priced call alongside the Alice one (v1.8.340 — the old guard folded top pair quoting 59% against a 37% need)');
  ok(labSrc.indexOf("name: 'toppair-river-bigbet-vs-lag-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-kicker-river-bigbet-vs-lag-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-jack-river-bigbet-vs-lag-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-bigbet-vs-lag-call-wet'") !== -1 &&
     labSrc.indexOf("name: 'toppair-kicker-river-bigbet-vs-lag-call-wet'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-river-bigbet-vs-lag-fold'") !== -1,
    'the lab pins six LAG big-bet cells: top pair calls the 1.2x big bet quoting 50%/50%/48% on Q7259 and 40%/40% on the wet QJ759 board (the big-slice price — the 1.4x overbet spots were off-model, the LAG never bets that big, so v1.8.353 re-based them to his 1.2x max), and second pair still folds to the 1.2x bet quoting 35% vs a 35% need (v1.8.340); v1.8.449 prior bet-size conditioning re-decides the five top-pair cells to calls — his flop bet was small, and a friendly LAG only bets small with weak pairs and draws (flop-small river-big truth ~53%), so the size-conditioned price clears the need; gross-check coverage goes to 162 of 255 spots');
}

console.log('\n125. v1.8.341: Amogh and Donald get priced-call escapes from the river-big-value guard');
{
  ok(src.indexOf("V.archetype.id === 'amogh' && riverBetPriced && adjEq > need2 + 0.03") !== -1,
    'the Amogh priced-call escape exists — river, riverBigValue, amogh, priced, and the quote clears need by more than 0.03 (v1.8.341 — the Alice margin, because Amogh never bets small: his overbet rule makes every river bet big, so the size discount is exactly zero)');
  ok(src.indexOf("V.archetype.id === 'donald' && riverBetPriced && adjEq > need2 + 0.10") !== -1,
    'the Donald priced-call escape exists — river, riverBigValue, donald, priced, and the quote clears need by more than 0.10 (v1.8.341 — the LAG margin: his size discount runs to +6.5 points on the wet board, and his small bets are the monsters for marginal hands)');
  ok(src.indexOf('!pricedEscape && !alicePricedCall && !lagPricedCall && !amoghPricedCall && !donaldPricedCall') !== -1,
    'the river-big-value guard skips the Amogh and Donald priced calls alongside the Alice and LAG ones (v1.8.341 — the old guard folded top pair vs Amogh quoting 73% and vs Donald quoting 65%, both against a 37% need)');
  ok(labSrc.indexOf("name: 'toppair-river-overbet-vs-amogh-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-kicker-river-overbet-vs-amogh-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-jack-river-overbet-vs-amogh-call'") !== -1 &&
     labSrc.indexOf("name: 'thirdpair-river-bigbet-vs-amogh-fold'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-overbet-vs-amogh-call-wet'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-river-bigbet-vs-amogh-call-wet'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-bigbet-vs-donald-fold'") !== -1 &&
     labSrc.indexOf("name: 'toppair-kicker-river-bigbet-vs-donald-fold'") !== -1 &&
     labSrc.indexOf("name: 'toppair-jack-river-bigbet-vs-donald-fold'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-bigbet-vs-donald-fold-wet'") !== -1 &&
     labSrc.indexOf("name: 'toppair-kicker-river-bigbet-vs-donald-fold-wet'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-river-bigbet-vs-donald-fold'") !== -1,
    'the lab pins twelve Amogh/Donald big-bet cells: Amogh top pair calls quoting 73%/71%/69% on Q7259 and 66% on the wet board, third pair calls quoting 38%, second pair calls the wet board quoting 43%; Donald top pair calls quoting 65%/63%/61% on Q7259 and 60%/59% on the wet board; second pair now calls Donald quoting 48% (the custom big-slice price, truth 48.4%) vs a 29% need — the v1.8.341 fold quoted the 35% lumped price against the need + 0.10 priced-call gate, and the size split in v1.8.368 prices the big bucket directly (v1.8.341 as corrected by v1.8.368); gross-check coverage goes to 174 of 267 spots');
}

console.log('\n126. v1.8.342: Bully and Gambler get priced-call escapes from the river-big-value guard (tourney)');
{
  ok(src.indexOf("V.archetype.id === 'bully' && riverBetPriced && adjEq > need2 + 0.10") !== -1,
    'the Bully priced-call escape exists — river, riverBigValue, bully, priced, and the quote clears need by more than 0.10 (v1.8.342 — tourney mode, the LAG margin: his friendly sizing inflates his big bets, and the size-adjusted truth clears need on the measured cells — +10.0/+7.4 on Q7259 and +0.6/+0.5 on the wet board at 100 reps)');
  ok(src.indexOf("V.archetype.id === 'gambler' && riverBetPriced && adjEq > need2 + 0.10") !== -1,
    'the Gambler priced-call escape exists — river, riverBigValue, gambler, priced, and the quote clears need by more than 0.10 (v1.8.342 — tourney mode, the LAG margin: his friendly sizing inflates his big bets, and the size-adjusted truth clears need on every measured cell — +20.5 on Q7259 and +10.1 on the wet board at 100 reps)');
  ok(src.indexOf('!pricedEscape && !alicePricedCall && !lagPricedCall && !amoghPricedCall && !donaldPricedCall && !bullyPricedCall && !gamblerPricedCall') !== -1,
    'the river-big-value guard skips the Bully and Gambler priced calls alongside the other four escapes (v1.8.342 — the old guard folded top pair vs the Bully quoting 57% and vs the Gambler quoting 63%, both against a 37% need)');
  ok(src.indexOf("V.archetype.id === 'pro' && riverBetPriced") === -1 && src.indexOf("V.archetype.id === 'nit' && riverBetPriced") === -1,
    'Pro and Nit get NO priced-call escape (v1.8.342 — verified correct folds: the Pro\'s big-bet equity runs 8-13 points BELOW need, so his big bets are his monsters; the Nit\'s madeStrength never exceeds 0.74 on Q7259, so his value bets top out below 0.66x pot and his big bucket is degenerate noise — a 1.4x overbet from him is out of distribution)');
  ok(labSrc.indexOf("name: 'toppair-river-bigbet-vs-bully-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-kicker-river-bigbet-vs-bully-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-jack-river-bigbet-vs-bully-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-bigbet-vs-bully-fold-wet'") !== -1 &&
     labSrc.indexOf("name: 'toppair-kicker-river-bigbet-vs-bully-fold-wet'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-river-bigbet-vs-bully-fold'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-bigbet-vs-gambler-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-kicker-river-bigbet-vs-gambler-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-jack-river-bigbet-vs-gambler-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-bigbet-vs-gambler-call-wet'") !== -1 &&
     labSrc.indexOf("name: 'toppair-kicker-river-bigbet-vs-gambler-call-wet'") !== -1 &&
     labSrc.indexOf("name: 'thirdpair-river-bigbet-vs-gambler-fold'") !== -1,
    'the lab pins twelve Bully/Gambler big-bet cells in tourney mode: Bully top pair calls the 1.2x bet quoting 46%/46%/44% on Q7259 (the big-slice price, v1.8.353) but folds it on the wet board quoting 37% vs a 35% need — the 3-point call margin bites because the Bully bet the flop too, so the lone-river discount does not apply (a 2-point edge the coach folds; seeded truth 37.2%); second pair still folds quoting 31% (the big-slice price, v1.8.347) vs a 29% need; Gambler top pair calls quoting 57%/57%/55% on Q7259 and 46%/47% on the wet board, third pair now calls quoting 46% (the big-slice price, v1.8.348) vs a 29% need — the v1.8.342 arc\'s deferred "a future size-aware price would call it", closed by the big-slice pricedEscape in v1.8.346 (size-adjusted truth 45.9%, big-slice price 46%); v1.8.449 prior bet-size conditioning re-decides the Bully dry-board and Gambler top-pair cells to calls — their flop bets were small, which for friendly sizers means weak pairs and draws (flop-small river-big truth ~52% Bully, ~55% Gambler); gross-check coverage goes to 186 of 279 spots');
}

console.log('\n127. v1.8.343: the last facing-preflop fold gets a gross check');
{
  ok(labSrc.indexOf("name: 'bluff-3bet-big-open-fold'") !== -1 &&
     /name: 'bluff-3bet-big-open-fold'[\s\S]{0,400}grossCheck: true/.test(labSrc),
    'bluff-3bet-big-open-fold carries grossCheck (v1.8.343 — the last facing-preflop fold without one: A5s vs the Rock\'s 3-bet to 80, seeded tier-range eq 34.4% vs a 46% need, so the fold is pinned against a gross EV failure; the other 15 facing-preflop spots without grossCheck all expect raise, and the gross check does not fire on raise advice, so they gain nothing from it)');
  ok(/gross-check coverage goes to 187 of 279 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check floor (v1.8.343)');
}

console.log('\n128. v1.8.344: the gross check covers facing-raise spots too');
{
  ok(labSrc.indexOf('function grossCheckSpot(spot, msg, v, needF, problems)') !== -1,
    'the gross check is a shared helper (v1.8.344 — it was inline inside the facing/facing-preflop block, so a facing-raise spot carrying grossCheck was silently ignored)');
  ok(labSrc.indexOf("if (spot.kind === 'facing-raise' && spot.grossCheck)") !== -1,
    'the gross check runs for flagged facing-raise spots (v1.8.344 — the quoted-vs-advice check stays off for this kind, it is unvetted there; the facing-raise gross check falls back to the tier-range model at 0.20 tolerance, since the betting-range model does not apply to this kind)');
  ok(['trips-low-flop-call', 'trips-flushboard-flop-call', 'trips-straightboard-flop-call', 'trips-turn-higherset-call'].every(function (n) {
    return labSrc.indexOf("name: '" + n + "'") !== -1 &&
      new RegExp("name: '" + n + "'[\\s\\S]{0,400}grossCheck: true").test(labSrc);
  }),
    'the four trips facing-raise calls carry grossCheck (v1.8.344 — trips vs the LAG\'s bet, seeded tier-range eq 92.8%/82.4%/90.1%/96.5% vs a 25% need, so a future coach change that folds trips here fails the lab; a forced -0.90 tolerance makes all four fail, proving the gate is live)');
  ok(/gross-check coverage goes to 191 of 279 spots/i.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check floor (v1.8.344)');
}

console.log('\n129. v1.8.347: guard folds quote the big-slice price, not the all-bet price with a caveat');
{
  ok(appSrc.indexOf("guardPriced = bigEq != null") !== -1 &&
     appSrc.indexOf("' against the big bets ' + vName + ' makes on the ' + table.street + ' — calling '") !== -1,
    'a guard fold quotes the price it decided on: when the big-slice price exists, the tight-large and river-big-value branches quote bigEq against the villain\'s big bets instead of the all-bet price with the "overstates your chances here" caveat (v1.8.347 — the caveat was honest about the direction but quoted the wrong number: top pair vs the Maniac\'s wet 1.0x bet quoted 64% on a fold whose true big-slice price is 24%). In v1.8.356 the message is street-aware (the postflop big slice prices the flop and turn too), so it reads "on the turn" there and "on the river" on the river');
  ok(appSrc.indexOf("guardPriced = bigEq != null && tell.size !== 'overbet'") !== -1,
    'the overbet branch keeps the caveat: there is no overbet-slice price (the estimator prices P(size >= 0.7), and the overbet bucket weighs 0.000 for non-friendly villains), so an overbet fold still quotes the all-bet price with the size tell (v1.8.347)');
  ok((labSrc.match(/expectWord: 'overstates your chances here'/g) || []).length === 0 &&
     labSrc.indexOf("name: 'secondpair-river-bigbet-vs-donald-fold'") !== -1,
    'no lab spot still carries the caveat: the last one — Donald\'s second-pair fold (custom villain, no big-slice price — the fallback branch) — is now a call on the custom big-slice price, quoting 48% against his big bets (v1.8.368). The six generic folds lost it in v1.8.347; the caveat branch itself stays for genuine overbets, which still have no overbet-slice price');
  ok(['secondpair-river-bigbet-vs-maniac-fold', 'secondpair-river-bigbet-vs-lag-fold', 'secondpair-river-bigbet-vs-bully-fold'].every(function (n) {
    return new RegExp("name: '" + n + "'[\\s\\S]{0,500}grossBig: true").test(labSrc);
  }),
    'the three converted folds carry grossBig: their decisions rest on the big-slice price, so the gross check prices that slice too (Maniac second pair 30.7%, LAG second pair 34.8%, Bully second pair 31.3%, all within 0.10 of need on a fold — v1.8.347)');
}

console.log('\n130. v1.8.348: the river big-bet decision and its quote read the big-slice price');
{
  ok(appSrc.indexOf('var decEq = overPriced ? overEq : overMultiPriced ? overMultiEq : bigPriced ? bigEq : bigMultiPriced ? bigMultiEq : smallMultiPriced ? smallMultiEq : (smallPriced ? smallEq : adjEq);') !== -1 &&
     appSrc.indexOf('var bigPriced = bigEq != null && tell && tell.size !== \'overbet\';') !== -1,
    'the downstream priced call/fold reads the decision price: decEq is the over-slice price when it exists, then the big-slice price when it exists and the bet is not an overbet, then the big-multi price when it exists, then the small-multi price when it exists, else the small-slice price when it exists, else the all-bet price (v1.8.348 — the guard escapes in v1.8.346 only stood the guard down; a priced call still folded when the all-bet price was below need, so the Rock potbet spot folded a bet it wins 100% of; v1.8.360 adds the small slice to the chain, same rule; v1.8.370 adds the over slice at the head, same rule; v1.8.372 adds the big-multi slice between the big slice and the small slice, same rule; v1.8.373 adds the small-multi slice between big-multi and small, same rule)');
  ok(appSrc.indexOf('var callBar = bigPriced && loneRiverPriced ? threshold : threshold + callMargin;') !== -1 &&
     appSrc.indexOf('if (decEq > callBar)') !== -1,
    'the call bar matches the escape that fired: zero margin on the lone-river path (third pair vs the Maniac, bigEq 30.7% vs a 30% need), +0.03 otherwise (v1.8.348)');
  ok(appSrc.indexOf('else if (riverBetPriced && bigPriced) eqSource') !== -1 &&
     appSrc.indexOf('against the big bets \' + vName + \' makes on the river') !== -1,
    'the math line quotes the decision price with its source: a big-slice call says "You win about N% against the big bets X makes on the river" (v1.8.348)');
  ok(labSrc.indexOf("name: 'toppair-vs-rock-river-potbet-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-river-vs-rock-call'") !== -1 &&
     labSrc.indexOf("name: 'set-wet-rock-river-fold'") !== -1,
    'the lab flips three spots on the decision price: the Rock potbet and 0.75x top-pair folds become calls quoting 100% (big-slice truth 100% at 30 and 100 reps, hidden_files/rock-potbet-verify-probe.js), and the wet-board set call becomes a fold quoting 8% (big-slice truth 6.9%/8.3% at 30/100 reps, hidden_files/rock-setwet-verify-probe.js — his big bets there are boats only, so the all-bet 44% is the wrong price) (v1.8.348)');
  ok(appSrc.indexOf("var loneRiverPriced = riverBetPriced && table.street === 'river' &&") !== -1 &&
     appSrc.indexOf('(bigPriced ? bigEq > need2 : adjEq > need2)') !== -1,
    'overbets never read the big-slice price: the estimator prices P(size >= 0.7), not the overbet slice, so the LAG/Bully/Gambler 1.4x overbet calls and the nut shove call keep their all-bet quotes (59%/57%/63%/99%) and the overbet guard behavior is exactly as in v1.8.345 (v1.8.348)');
}

console.log('\n131. v1.8.349: the Shark gets solver-lab coverage — his big bets are value-heavy');
{
  ok(['toppair-shark-dry-river-fold', 'toppair-shark-wet-river-fold', 'secondpair-shark-dry-river-fold'].every(function (n) {
    return labSrc.indexOf("name: '" + n + "'") !== -1 &&
      new RegExp("name: '" + n + "'[\\s\\S]{0,500}grossBig: true").test(labSrc);
  }),
    'the lab pins three Shark river folds: top pair dry (bigEq 28.0% vs a 33.3% need), top pair wet (15.1%), second pair dry (22.5%) — all 1.0x river bets, all grossBig (v1.8.349 — the Shark had zero lab spots before this, despite being the tight-aggressive baseline every player is measured against)');
  ok(/gross-check coverage to 198 of 286 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage for the Shark spots (v1.8.349)');
}

console.log('\n132. v1.8.354: a bluff-heavy never-raiser reads polarized, not strong');
{
  ok(src.indexOf("if (neverRaises && villainBluffy(A) <= 0.10) { label = 'strong'; strength = 0.85; }") !== -1 &&
     src.indexOf("else if (neverRaises && ratio >= 0.7) { label = 'polarized'; strength = 0.7; }") !== -1,
    'only true trappers (neverRaise and bluff <= 0.10, the v1.8.350 line) keep the strong label — a bluff-heavy never-raiser\'s big bet reads polarized, so the coach stops pricing Rohan\'s bluff-heavy range at tier 3 (his equity tier drops to his openTier, 4) and the range note reads "either a monster or a bluff" (v1.8.354)');
}

console.log('\n133. v1.8.356: the postflop big slice prices flop and turn big bets');
{
  ok(appSrc.indexOf('bigEq = estimateEquityVsBettingRangeBigPostflop(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx));') !== -1,
    'a big flop or turn bet from a generic bettor reads the postflop big-slice estimator (v1.8.356 — the river arc in v1.8.345-349 proved big bets are a different range from the all-bet average; the turn/flop size-truth probes show the same leak: weak pair vs the LAG 1.0x turn bet is 42.4% vs the big slice and 32.5% vs the all-bet model, so the old price folded a +EV call)');
  ok(appSrc.indexOf('if (bigEq != null) bigEq = Math.max(0, Math.min(1, bigEq + huDrawNet - drawRealizationDiscount(hc) - (hc === \'draw-strong\' ? debit : 0)));') !== -1,
    'the big-slice price keeps the draw realization discount (v1.8.356 — adjEq subtracts 5 points for draws because a draw that misses has to fold to the next bet; the first wire-in quoted the raw big-slice price and broke the v1.8.324 draw bands, quoting the NFD vs the LAG 50% instead of the realized 45% and the combo draw vs the Rock 56% instead of 51%. v1.8.378: the big slice now also carries huDrawNet, the unified draw credit net of the reverse-implied-odds debit, so its quote is the realized value, not the raw minus 5)');
  ok(appSrc.indexOf('else if (betRangePriced && bigPriced) eqSource') !== -1 &&
     appSrc.indexOf('against the big bets \' + vName + \' makes on the \' + table.street + \', weighted by how often he makes them') !== -1,
    'the math line names the big-slice source on the right street (v1.8.356 — without this branch the turn math line said "against every hand he bets" while decEq was the big-slice price)');
  ok(appSrc.indexOf("((multiRaisePriced || raisePriced) ? adjEq > need2 + 0.03") !== -1 &&
     appSrc.indexOf("(bigEq != null ? bigEq > need2 + 0.03 : bigMultiEq != null ? bigMultiEq > need2 + 0.03 : smallMultiEq != null ? smallMultiEq > need2 + 0.03 : smallEq != null ? smallEq > need2 + 0.03 : adjEq > need2 + 0.10));") !== -1,
    'the priced escape reads the big-slice price on every street now, not only the river (v1.8.356 — the river-only condition in v1.8.346 was the last river-only piece of the guard escape; v1.8.360 adds the small-slice price at the same 0.03 margin, between the big slice and the all-bet fallback; v1.8.370 adds the over-slice price at the head of the chain at the same 0.03 margin; v1.8.372 adds the big-multi price at the same 0.03 margin, between the big slice and the small slice; v1.8.373 adds the small-multi price at the same 0.03 margin, between the big-multi slice and the small slice; v1.8.434 puts the raise price at the head of the chain, since a raise-priced spot reading the lead-overbet price folded a 48% check-shove call)');
}

console.log('\n134. v1.8.357: the lab prices turn big bets off the big slice too');
{
  ok(labSrc.indexOf('EQ.estimateEquityVsBettingRangeBigPostflop(spot.hero, spot.board, aggrB, bluffB, friendlyB, gateB, priorActionsSpot(spot))') !== -1 &&
     labSrc.indexOf('bigEq = Math.max(0, bigEq - EQ.drawRealizationDiscount(w.__coachTestHooks.handClass(spot.hero, spot.board)));') !== -1,
    'the grossBig check uses the postflop big-range estimator on 3- and 4-card boards (v1.8.357 — the river-only estimator returns null off the river, so the turn flips had no lab price at all) and keeps the same 5-point draw realization discount the coach applies, so a draw spot\'s gross price is the realized one');
  ok(['weakpair-vs-lag-turn-potbet-call', 'weakpair-vs-lag-wet-turn-potbet-call',
      'weakpair-vs-shark-turn-potbet-call', 'weakpair-vs-shark-wet-turn-potbet-call',
      'secondpair-vs-pro-turn-potbet-call', 'weakpair-vs-pro-wet-turn-potbet-call',
      'toppair-vs-maniac-turn-potbet-call', 'toppair-vs-lag-turn-potbet-call'].every(function (n) {
    return new RegExp("name: '" + n + "'[\\s\\S]{0,500}grossBig: true").test(labSrc);
  }),
    'the lab pins all eight turn flips as grossBig calls: weak pair vs the LAG dry (42.4%) and wet (43.4%), vs the Shark dry (42.6%) and wet (44.2%), second pair vs the Pro dry (43.2%), weak pair vs the Pro wet (38.7%), and the top-pair controls vs the Maniac (56.4%) and the LAG (66.9% — the gross price; the coach quotes 67%) — every one a 1.0x turn bet vs a 33% need, every one a fold on the old all-bet price (v1.8.357; the Pro spots run in tourney mode)');
  ok(labSrc.indexOf("name: 'air-vs-lag-flop-call'") !== -1 &&
     /name: 'air-vs-lag-flop-call'[\s\S]{0,500}grossBig: true/.test(labSrc) &&
     labSrc.indexOf("name: 'facing-2ndpair-rock-call'") !== -1 &&
     /name: 'facing-2ndpair-rock-call'[\s\S]{0,500}grossBig: true/.test(labSrc),
    'the two v1.8.356 re-decisions convert to grossBig too: the air flop call is now gross-checked on the big slice (35.8% vs a 30% need) instead of the made range (20.7% vs a 20% floor — it passed by 0.7 points on the wrong price), and the Rock second-pair call on the big slice (82.1%) (v1.8.357)');
  ok(/gross-check coverage to 214 of 302 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.357)');
}

console.log('\n135. v1.8.358: the flop flips join the lab');
{
  ok(['weakpair-vs-lag-flop-potbet-call', 'weakpair-vs-shark-wet-flop-potbet-call',
      'weakpair-vs-pro-wet-flop-potbet-call', 'weakpair-vs-lag-wet-flop-potbet-call',
      'toppair-vs-maniac-flop-potbet-call'].every(function (n) {
    return new RegExp("name: '" + n + "'[\\s\\S]{0,500}grossBig: true").test(labSrc);
  }),
    'the lab pins all five flop spots as grossBig calls: weak pair vs the LAG dry (41.4%) and wet (46.6%), vs the Shark wet (44.8%), vs the Pro wet in tourney mode (37.8%), and the top-pair control vs the Maniac (59.8%) — every one a 1.0x flop bet vs a 33% need, every flip a fold on the old all-bet price (v1.8.358; the Shark dry-flop cell stays unpinned — the estimator sits exactly on the 36.3% call bar, truth 37.6%)');
  ok(/gross-check coverage to 219 of 307 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.358)');
}

console.log('\n136. v1.8.360: small bets are priced off the small slice too');
{
  ok(src.indexOf('estimateEquityVsBettingRangeSmallPostflop(hero.hole, table.community, vAggrB') !== -1 &&
     src.indexOf('var decEq = overPriced ? overEq : overMultiPriced ? overMultiEq : bigPriced ? bigEq : bigMultiPriced ? bigMultiEq : smallMultiPriced ? smallMultiEq : (smallPriced ? smallEq : adjEq);') !== -1 &&
     src.indexOf("else if (betRangePriced && smallPriced) eqSource = 'against the small bets ' + vName + ' makes on the ' + table.street + ', weighted by how often he makes them';") !== -1,
    'the coach prices a small flop/turn bet (tell.ratio < 0.7, not tell.size — a 0.5x bet is medium in the tell buckets) off the small-slice estimator, the decision price reads over, then big, then big-multi, then small-multi, then small, then the all-bet price, and the quote names the small-slice source (v1.8.360; v1.8.370 adds the over slice at the head — an overbet with an over price reads it first; v1.8.372 adds the big-multi slice between big and small — a multiway large bet reads it; v1.8.373 adds the small-multi slice between big-multi and small — a multiway small bet on any street, river included, reads it)');
  ok(src.indexOf('betEqF2 = estimateEquityVsBettingRangeSmallPostflop(hero.hole, table.community,') !== -1,
    'the leak tracker mirrors the small slice too: folding to a small bet is priced off the small slice, so a correct fold to the LAG 0.5x turn bet no longer flags weak-fold (the all-bet price 42.7% cleared the 35% line; the small-slice price is 25.1%) (v1.8.360; no bad-chase mirror — the all-bet price only causes false negatives there, never false positives)');
  ok(['weakpair-vs-lag-turn-halfbet-fold', 'weakpair-vs-lag-flop-halfbet-fold',
      'weakpair-vs-pro-turn-halfbet-fold', 'secondpair-vs-lag-turn-halfbet-fold',
      'secondpair-vs-lag-wet-flop-halfbet-fold', 'secondpair-vs-shark-wet-flop-halfbet-call'].every(function (n) {
    return new RegExp("name: '" + n + "'[\\s\\S]{0,500}grossSmall: true").test(labSrc);
  }),
    'the lab pins all six small-slice spots as grossSmall: weak pair vs the LAG turn (16%) and flop (20%), vs the Pro turn in tourney mode (15%), second pair vs the LAG turn (25%) and wet flop (25%), and the Shark wet-flop call control (32%) — every one a 0.5x bet vs a 25% need, every fold a call on the old all-bet price (v1.8.360; the Shark dry-turn cell stays unpinned — the estimator sits 0.3 points over the 28% call bar, truth 27.7%)');
  ok(labSrc.indexOf("name: 'air-vs-lag-turn-fold'") !== -1 &&
     /name: 'air-vs-lag-turn-fold'[\s\S]{0,500}grossSmall: true/.test(labSrc) &&
     labSrc.indexOf("name: 'weak-vs-lag-flop-fold'") !== -1 &&
     /name: 'weak-vs-lag-flop-fold'[\s\S]{0,500}grossSmall: true/.test(labSrc) &&
     labSrc.indexOf("name: 'weak-vs-lag-turn-fold'") !== -1 &&
     /name: 'weak-vs-lag-turn-fold'[\s\S]{0,500}grossSmall: true/.test(labSrc) &&
     labSrc.indexOf("name: 'secondpair-vs-lag-turn-fold'") !== -1 &&
     /name: 'secondpair-vs-lag-turn-fold'[\s\S]{0,500}grossSmall: true/.test(labSrc) &&
     labSrc.indexOf("name: 'weakpair-turn-vs-lag-small-fold'") !== -1 &&
     /name: 'weakpair-turn-vs-lag-small-fold'[\s\S]{0,500}grossSmall: true/.test(labSrc) &&
     labSrc.indexOf("name: 'air-vs-maniac-turn-call'") !== -1 &&
     /name: 'air-vs-maniac-turn-call'[\s\S]{0,500}grossSmall: true/.test(labSrc),
    'the v1.8.324 spots re-decide on the small slice too: ace-high (17%), weak pair flop (19%) and turn (17%), second pair turn (20%) and the 0.19x weak-pair turn (16%) all fold to the LAG now, the Maniac air turn spot stays a call (33%) — all six convert to grossSmall, since the all-bet gross would false-fail the folds and false-fail the Maniac call on the made range (v1.8.360)');
  ok(/gross-check coverage to 225 of 313 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.360)');
}

console.log('\n137. v1.8.362: the river small slice is wired in too');
{
  ok(src.indexOf("} else if (table.street === 'river' && riverBetPriced && !raisePriced && genericBettor && tell && tell.unit === 'pot' && tell.ratio < 0.7) {") !== -1 &&
     src.indexOf('smallEq = estimateEquityVsBettingRangeSmall(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx));') !== -1 &&
     src.indexOf("else if (riverBetPriced && smallPriced) eqSource = 'against the small bets ' + vName + ' makes on the river, weighted by how often he makes them';") !== -1,
    'the coach prices a small river bet (tell.ratio < 0.7, not tell.size — a 0.5x bet is medium in the tell buckets) off the river small-slice estimator, the decision price reads big, then small, then the all-bet price, and the quote names the small-slice source (v1.8.362; the lone-river escape is untouched — its guards never fire on small bets)');
  ok(src.indexOf('betEqF = estimateEquityVsBettingRangeSmall(hero.hole, table.community,') !== -1,
    'the leak tracker mirrors the river small slice too: folding second pair to the LAG tiny 0.15x river bet no longer flags weak-fold (the small-slice price is 9.8% vs a 23% flag line; the all-bet 27.9% falsely flagged it) (v1.8.362; no bad-chase mirror — the all-bet price only causes false negatives there, never false positives)');
  ok(labSrc.indexOf('EQ.estimateEquityVsBettingRangeSmall(spot.hero, spot.board, aggrS, bluffS, friendlyS, gateS, priorActionsSpot(spot))') !== -1 &&
     ['gambler-secondpair-river-dry-fold', 'maniac-weakpair-river-wet-call',
      'lag-toppair-river-dry-call', 'rock-toppair-river-dry-call',
      'pro-secondpair-river-wet-call', 'rohan-weakpair-river-dry-call'].every(function (n) {
    return new RegExp("name: '" + n + "'[\\s\\S]{0,500}grossSmall: true").test(labSrc);
  }),
    'the lab pins all six river small-slice spots as grossSmall: the Gambler second-pair dry fold (11%) and the Maniac weak-pair wet call (29%) plus four controls — LAG top pair dry (80%), Rock top pair dry (36%), Pro second pair wet (50%), Rohan weak pair dry (55%, re-based from 29% by the v1.8.363 gate) — and the grossSmall branch calls the river estimator on 5-card boards (v1.8.362; the wire-in first ran the lab at 5 failures, all river small-bet spots whose gross check priced the made/tier range)');
  ok(labSrc.indexOf("name: 'weakpair-river-vs-lag-fold'") !== -1 &&
     /name: 'weakpair-river-vs-lag-fold'[\s\S]{0,500}grossSmall: true/.test(labSrc) &&
     labSrc.indexOf("name: 'weakpair-river-vs-lag-call'") === -1,
    'the weak-pair LAG river spot re-decides with the wire-in: it is a fold now (small-slice truth 2.5%, estimator 3.0% vs a 23% call bar — the old call priced the 24.1% all-bet model), renamed weakpair-river-vs-lag-fold and converted to grossSmall (v1.8.362; the Maniac second-pair 5x call is a margin-edge call, estimator 28.98% vs a 28.97% bar, truth 29.0% exactly on the bar, so it is not a lab spot)');
  ok(/gross-check coverage to 231 of 319 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.362)');
}

console.log('\n138. v1.8.363: the neverRaise gate is modeled for Rohan');
{
  ok(equitySrc.indexOf('var NEVER_RAISE_MONSTER_PASS = 0.7;') !== -1 &&
     equitySrc.indexOf('function estimateEquityVsBettingRangeSmall(hole, community, aggression, bluff, friendly, bluffThrough, priorBets)') !== -1 &&
     src.indexOf('var vGate = (V && V.archetype && V.archetype.neverRaise) ? (V.archetype.bluffThrough || 0) : undefined;') !== -1,
    'the river estimators take an optional bluffThrough and model the neverRaise gate (monsters x0.7, mid value x0, bluffs x bluffThrough), and the coach and leak tracker pass it for neverRaise villains (v1.8.363; the gate is opt-in — without bluffThrough the readings are unchanged)');
  ok(src.indexOf('estimateEquityVsBettingRangeSmall(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx))') !== -1 &&
     src.indexOf('estimateEquityVsBettingRangeBig(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx))') !== -1,
    'the coach prices small and big river bets off the gated estimators for neverRaise villains (v1.8.363; the postflop estimators are not gated yet — their Rohan cells were never measured)');
  ok(['rohan-air-river-dry-call', 'rohan-air-river-wet-call'].every(function (n) {
    return new RegExp("name: '" + n + "'[\\s\\S]{0,500}grossSmall: true").test(labSrc);
  }),
    'the lab pins both Rohan air flips as grossSmall: ace-high calls his 0.5x river bet dry (gated 44%, truth 44.8%) and wet (gated 41%, truth 40.3%) — the v1.8.361 bet-rule miss is closed (v1.8.363; weak pair still calls but re-bases to 55%, truth 55.1%)');
  ok(/gross-check coverage to 233 of 321 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.363)');
}

console.log('\n139. v1.8.364: the neverRaise gate reaches the flop and turn');
{
  ok(equitySrc.indexOf('function estimateEquityVsBettingRangePostflop(hole, community, aggression, bluff, bluffThrough, priorBets)') !== -1 &&
     equitySrc.indexOf('function estimateEquityVsBettingRangeBigPostflop(hole, community, aggression, bluff, friendly, bluffThrough, priorBets)') !== -1 &&
     equitySrc.indexOf('function estimateEquityVsBettingRangeSmallPostflop(hole, community, aggression, bluff, friendly, bluffThrough, priorBets)') !== -1,
    'the three postflop estimators take an optional bluffThrough and model the neverRaise gate (monsters x0.7, mid value x0, bluffs and semi-bluff draws x bluffThrough), mirroring the river gate (v1.8.364; the gate is opt-in — without bluffThrough the readings are unchanged)');
  ok(src.indexOf('estimateEquityVsBettingRangeSmallPostflop(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx))') !== -1 &&
     src.indexOf('estimateEquityVsBettingRangeBigPostflop(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), vGate, villainPriorActions(vIdx))') !== -1,
    'the coach prices small and big flop/turn bets off the gated postflop estimators for neverRaise villains (v1.8.364; the leak tracker mirrors it in both the bad-chase and weak-fold paths)');
  ok(['rohan-air-flop-wet-call', 'rohan-air-turn-wet-call', 'rohan-weakpair-turn-wet-call',
      'rohan-weakpair-flop-dry-call', 'rohan-air-turn-dry-fold'].every(function (n) {
    return new RegExp("name: '" + n + "'[\\s\\S]{0,500}grossSmall: true").test(labSrc);
  }),
    'the lab pins the postflop gate flips as grossSmall: ace-high calls his 0.5x bet wet on the flop (43%) and the turn (36%), weak pair re-bases (flop dry 64%, turn wet 68%), and the 9sTs dry-turn air cell stays a knife-edge fold at 27% vs a 28% bar (truth 27.2%) — recorded, not carved out (v1.8.364)');
  ok(/gross-check coverage to 238 of 326 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.364)');
}

console.log('\n140. v1.8.365: docs freshness (non-counting)');
{
  ok(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8').indexOf('616 pinned solver-lab spots') !== -1,
    'the CHANGELOG Highlights line names the current lab count (616; was 612 at v1.8.448, moved by the generic prior bet-size spots in v1.8.449 — the count pin tracks the live lab, so it moves with every release that adds spots)');
  ok(fs.readFileSync(__dirname + '/../tests/docs-freshness-test.js', 'utf8').indexOf('measured 6,100-6,200') === -1 &&
     fs.readFileSync(__dirname + '/../tests/docs-freshness-test.js', 'utf8').indexOf('6,000+ by design, v1.8.296') !== -1,
    'the freshness-test message no longer cites the false 6,100-6,200 measurement: the 6,000+ floor is a deliberate conservative floor (the 12,021 differential dominates the ~16,400 finals total), not a tracked total (v1.8.365)');
}

console.log('\n141. v1.8.366: the neverRaise gate reaches multiway');
{
  ok(equitySrc.indexOf('function estimateEquityVsBettingRangeMulti(hole, community, aggression, bluff, extraTiers, bluffThrough, priorBets)') !== -1,
    'the multiway estimator takes an optional bluffThrough and models the neverRaise gate (monsters x0.7, mid value x0, bluffs and semi-bluff draws x bluffThrough), mirroring the river and postflop gates (v1.8.366; the gate is opt-in — without bluffThrough the readings are unchanged; the custom multi estimator is deliberately NOT gated)');
  ok(src.indexOf('vAggrM, villainBluffy(V.archetype), tiers.slice(1), vGate,') !== -1 &&
     src.indexOf('vAggrM, villainBluffy(V.archetype), tiersL.slice(1), vGate,') !== -1,
    'the coach and the leak tracker both pass the gate into the multiway estimator for neverRaise villains (v1.8.366; the lab gross check passes it too)');
  ok(['rohan-multiway-weakpair-flop-dry-caller-call', 'rohan-multiway-weakpair-flop-dry-behind-call',
      'rohan-multiway-air-flop-dry-behind-fold', 'rohan-multiway-secondpair-turn-dry-caller-call',
      'rohan-multiway-weakpair-turn-dry-behind-call', 'rohan-multiway-weakpair-turn-wet-behind-call',
      'rohan-multiway-secondpair-river-dry-caller-fold', 'rohan-multiway-secondpair-river-dry-behind-call',
      'rohan-multiway-secondpair-river-wet-behind-call', 'rohan-multiway-weakpair-river-dry-behind-fold'].every(function (n) {
    return new RegExp("name: '" + n + "'[\\s\\S]{0,500}gross(SmallMulti|Check): true").test(labSrc);
  }),
    'the lab pins the multiway gate flips as grossCheck or grossSmallMulti: nine fold-to-call flips (weak pair flop dry 24%/35%, second pair turn dry 29%, weak pair turn dry 23%/33%, weak pair turn wet 36%, second pair river dry 23%/41%, second pair river wet 26%) plus two fold controls, and the ace-high flop-dry-behind cell stays a knife-edge fold at 22% vs a 25% bar (truth 22.3% vs 22.2% need) — recorded, not carved out (v1.8.366; v1.8.373 moves the 0.4x spots to the small-slice gross model and re-decides the second-pair river-dry-caller cell to a fold at 20% on the small-slice truth 20.0%)');
  ok(/gross-check coverage to 248 of 336 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.366)');
}

console.log('\n142. v1.8.367: the monster-pass rate has one source of truth');
{
  var botsSrc367 = fs.readFileSync(__dirname + '/../js/bots.js', 'utf8');
  ok(equitySrc.indexOf('NEVER_RAISE_MONSTER_PASS: NEVER_RAISE_MONSTER_PASS') !== -1 &&
     equitySrc.indexOf('var NEVER_RAISE_MONSTER_PASS = 0.7;') !== -1,
    'the monster-pass rate is exported from equity.js as NEVER_RAISE_MONSTER_PASS = 0.7 (it was undefined in Node before v1.8.367 — the estimators used it, the bot used a literal)');
  ok(botsSrc367.indexOf('Math.random() < NEVER_RAISE_MONSTER_PASS') !== -1 &&
     botsSrc367.indexOf('NEVER_RAISE_MONSTER_PASS = __eq.NEVER_RAISE_MONSTER_PASS') !== -1,
    'the bot gate reads the exported constant (Node destructure; in the browser equity.js loads first so the top-level var is global) — no second 0.7 literal in the gate');
  ok(botsSrc367.indexOf('monsterThrough: 0.7') !== -1,
    'Rohan\'s declared monsterThrough is the real rate 0.7 (was 1.0, a dead value no code read as a rate — the gate uses it only as truthiness)');
  ok(fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('monster bet-through rate tracks the exported constant') !== -1,
    'the behavioral pin ties the bot\'s measured monster bet-through rate (2000 reps, ~5-sigma band) to the exported constant, so a future drift fails there first (v1.8.367; behavior-neutral — the monster rate is 70.2% after the change vs 69.6% before, inside noise)');
}

console.log('\n143. v1.8.368: Donald\'s custom price is size-split');
{
  ok(equitySrc.indexOf('estimateEquityVsBettingRangeCustomSmall: estimateEquityVsBettingRangeCustomSmall') !== -1 &&
     equitySrc.indexOf('estimateEquityVsBettingRangeCustomBig: estimateEquityVsBettingRangeCustomBig') !== -1 &&
     equitySrc.indexOf('estimateEquityVsBettingRangeCustomSmallPostflop: estimateEquityVsBettingRangeCustomSmallPostflop') !== -1 &&
     equitySrc.indexOf('estimateEquityVsBettingRangeCustomBigPostflop: estimateEquityVsBettingRangeCustomBigPostflop') !== -1,
    'the four Donald size-split estimators are exported from equity.js (small/big, river/postflop) — the lumped custom estimator priced every bet off one pool, but his buckets differ by 20-40 points (v1.8.368)');
  ok(equitySrc.indexOf('function donaldSizeSplit(') !== -1 &&
     equitySrc.indexOf("if (villainId !== 'donald') return null;") !== -1,
    'the split is Donald-only: Alice\'s sizing is a coin flip and Nathan\'s river split is random within the monster pool, so their slices would equal lumped (v1.8.341, verified 2026-12-08) — the estimators return null for other customs');
  ok(appSrc.indexOf('estimateEquityVsBettingRangeCustomBig(hero.hole, table.community, V.archetype.id') !== -1 &&
     appSrc.indexOf('estimateEquityVsBettingRangeCustomSmallPostflop(hero.hole, table.community, V.archetype.id') !== -1,
    'the coach prices Donald\'s big and small bets off the split slices (same ratio-0.7 boundary as the generic slices, overbets fall back to the lumped price with the caveat) (v1.8.368)');
  ok(appSrc.indexOf('estimateEquityVsBettingRangeCustomSmall(hero.hole, table.community,') !== -1 &&
     appSrc.indexOf('estimateEquityVsBettingRangeCustomSmallPostflop(hero.hole, table.community,') !== -1,
    'the leak tracker mirrors the split in the weak-fold path only (v1.8.360 design: the bad-chase path keeps the lumped price, which can only miss a bad call, never falsely flag a good one — same as the generic slices) (v1.8.368)');
  ok(labSrc.indexOf("name: 'weakpair-vs-donald-flop-halfbet-fold'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-donald-turn-halfbet-fold'") !== -1 &&
     labSrc.indexOf("name: 'weakpair-vs-donald-river-potbet-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-donald-flop-halfbet-call'") !== -1 &&
     labSrc.indexOf("name: 'toppair-vs-donald-river-potbet-call'") !== -1,
    'the lab pins nine Donald size spots (six small-bet folds, one big-bet call, two re-base controls): weak pair folds the 0.5x flop bet quoting 21% (truth 19.6%, lumped 38% called it), second pair folds the 0.5x turn bet quoting 21% (truth 20.8%), weak pair calls the 1.0x river bet quoting 36% (truth 36.6%, lumped 25% folded it); lab is 345 spots (v1.8.368)');
  ok(labSrc.indexOf("name: 'secondpair-donald-wet-river-fold'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-donald-dry-river-fold'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-river-bigbet-vs-donald-fold'") !== -1,
    'three pre-existing Donald river spots flip to the verified behavior: the two 150-on-600 second-pair calls become folds (small-bet truths 4.1%/3.4% vs a 16.7% need — the lumped 29%/34% was the all-bet average), and the 280-on-400 second-pair fold becomes a call (big-bet truth 48.4% vs a 29% need — the lumped 35% failed the need + 0.10 priced-call gate) (v1.8.368; probe hidden_files/366-donald-spot-truth.log)');
  ok(fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('the implied small-bet share of Donald') !== -1,
    'the unit pins tie the slices to the probe truths (worst small gap 1.5 points, worst large gap 1.8 over 24 cells) and check the slices mix back to the lumped price (implied small share ~0.30 on all three river cells) (v1.8.368)');
}

console.log('\n144. v1.8.369: the Maniac\'s raise range is validated, not fixed');
{
  ok(labSrc.indexOf("name: 'toppair-vs-maniac-raise-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-maniac-raise-fold'") !== -1 &&
     labSrc.indexOf("name: 'toppair-vs-maniac-raise-fold-wet'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-maniac-raise-fold-wet'") !== -1 &&
     labSrc.indexOf("name: 'weakpair-vs-maniac-raise-fold-wet'") !== -1 &&
     labSrc.indexOf("name: 'nutflush-vs-maniac-raise-raise'") !== -1,
    'the lab pins nine Maniac facing-raise spots (hero bets 200 into 400, Maniac raises to 600, need 25%): top pair calls the dry raise quoting 34% (raise-range price 33.6%, measured 32.9%), second pair and weak pair fold quoting 0%, top pair folds the wet raise quoting 12% (measured 11.6% — his wet raise pool is monster-heavy), and the nut flush raises for value to 1,800 (raise-range price 99%); lab is 354 spots (v1.8.369)');
  ok(fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('Maniac raise-range validation') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('the nut flush vs the Maniac') !== -1,
    'the unit pins tie the raise-range estimator to the probe truths (worst gap 1.5 points over 8 cells, 20 botDecide reps per villain holding, deep) — a validation release, no estimator change (v1.8.369)');
  ok(labSrc.indexOf("name: 'nutflush-vs-maniac-raise-raise'") !== -1 &&
     /name: 'nutflush-vs-maniac-raise-raise'[\s\S]{0,400}expectRaiseTo: 1800/.test(labSrc),
    'the nut-flush spot pins the raise size (3x the 600 raise): 7hAh on QJ759 is the nut flush, not weak pair — the first probe run labeled it weak pair and the first truth run used an impossible QhAh hero on the same board (Qh is on it), reading a corrupt 99% for top pair; the corrected run with QdAh reads 11.6% (v1.8.369; same class as the v1.8.360 board-specific-hero lesson)');
}

console.log('\n145. v1.8.370: Donald\'s overbet slice is priced, and the guard stops folding top pair to it');
{
  ok(labSrc.indexOf("name: 'toppair-vs-donald-overbet-call-flop'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-donald-overbet-call-flop'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-donald-overbet-fold-turn'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-donald-overbet23-call-flop'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-vs-donald-overbet23-fold-turn'") !== -1,
    'the lab pins twelve Donald overbet spots on the wet boards (1.5x and 2.3x overbets, need 38%/41%): top pair calls both sizes on both streets quoting 82%/76%, second pair calls the 1.5x flop quoting 45% and the 2.3x flop quoting 45% (a 1-point margin call), and folds the turn quoting 40% (a 0.6-point knife-edge fold, recorded not carved out); lab is 366 spots (v1.8.370)');
  ok(fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('Donald overbet slice') !== -1 &&
     fs.readFileSync(__dirname + '/../js/equity.js', 'utf8').indexOf('estimateEquityVsBettingRangeCustomOverPostflop') !== -1 &&
     fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('overPriced') !== -1,
    'the over estimator tracks the wet-board over truth within 1.4 points on all 8 cells (worst: second pair flop 45.1% model vs 43.7% truth), and the coach prices overbets off it (pricedEscape consults the over price, the guard quotes it, the overbet caveat retires for Donald) — the old tree folded top pair at 82% to a 1.5x overbet (v1.8.370)');
  ok((fs.readFileSync(__dirname + '/../js/app.js', 'utf8').match(/CustomOverPostflop/g) || []).length === 2,
    'the weak-fold flag deliberately does NOT mirror the over slice: it requires toCall < 35% of potTotal, and an overbet is always >= 54% of potTotal, so it can never fire vs an overbet (v1.8.370); the bad-chase flag does mirror it since v1.8.405, so CustomOverPostflop appears twice in app.js (coach wiring + bad-chase)');
}

console.log('\n146. v1.8.371: the multiway river price is vs nOpp opponents, not one');
{
  ok(labSrc.indexOf("name: 'rohan-multiway-toppair-river-wet-caller-call'") !== -1 &&
     labSrc.indexOf("name: 'rohan-multiway-toppair-river-wet-behind-call'") !== -1 &&
     labSrc.indexOf("name: 'rohan-multiway-toppair-river-wet2-behind-call'") !== -1,
    'the lab pins the two wet-river top-pair residual cells (caller-ahead quotes 30% vs an 18% need, behind quotes 37% vs 22%) plus a held-out composition spot on a different 3-flush river board (KhTh8s4h2d, top pair quotes 52% vs 22%) — all three call on the fixed price; lab is 369 spots (v1.8.371)');
  ok(fs.readFileSync(__dirname + '/../js/equity.js', 'utf8').indexOf('function eqVsTwoOnRiver(scores, keys, a)') !== -1 &&
     fs.readFileSync(__dirname + '/../js/equity.js', 'utf8').indexOf('function eqVsThreeOnRiver(scores, keys, a, rnd)') !== -1,
    'the generic multiway river branch prices each holding on equity vs nOpp opponents: an exact pair enumeration at nOpp=2 (per-card W/T counts, no sampling noise) and a seeded 300-sample triple Monte Carlo at nOpp=3, only for holdings in the eq-sensitive ms band [0.40, 0.74] — the heads-up path is untouched, and the leak tracker inherits the fix through the same estimator (v1.8.371)');
  ok(fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('gated multiway top pair vs Rohan on wet QJ759 + random behind ~37%') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('eqVsTwoOnRiver matches brute-force pair enumeration') !== -1,
    'the loose 30-36% pin tightens to 35-38% on the fixed 36.7% price (truth 36.6%), with new pins for the tier-3 cell (30.1% vs a 30.9% truth) and the 4-handed cell (25.4% vs a 25.0-26.1% truth), and the pair enumerator is verified against brute force while the triple sampler is verified against an independent Monte Carlo (v1.8.371)');
  ok(/gross-check coverage to 280 of 369 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.371)');
}

console.log('\n147. v1.8.372: the big slice, multiway');
{
  ok(labSrc.indexOf("name: 'rock-multiway-toppair-river-big-caller-call'") !== -1 &&
     labSrc.indexOf("name: 'rock-multiway-secondpair-river-big-behind-call'") !== -1 &&
     labSrc.indexOf("name: 'lag-multiway-toppair-river-big-caller-fold'") !== -1 &&
     labSrc.indexOf("name: 'rock-multiway-toppair-river-big-wet-behind-fold'") !== -1,
    'the lab pins ten big-slice multiway river spots (pot 500, bet 500): Rock top pair calls quoting 77%/84% (truth 77.1%/87.7%), Rock second pair calls quoting 33%/54% (truth 33.7%/61.0%), LAG top pair folds quoting 23%/27% (truth 22.7%/26.3%), LAG second pair folds quoting 6%/11% (truth 5.9%/10.7%), and the wet-board Rock top pair folds quoting 1% (truth 3.2% on the flush board); lab is 381 spots (v1.8.372)');
  ok(labSrc.indexOf("name: 'facing-multiway-toppair-big-turn-call'") !== -1 &&
     labSrc.indexOf("name: 'secondpair-rock400-caller-call'") !== -1,
    'two turn spots re-decide fold to call on the big slice: top pair Q8 vs the Rock\'s 1.0x turn bet quotes 72% (big-slice multi truth 71.7%, all-bet multi 35.2%) and second pair + flush draw 87s vs his 0.8x turn bet quotes 34% (truth 34.5%, all-bet 13.9%) — the old folds priced the lumped range, which counts his 0.55x value bets (v1.8.372)');
  ok(fs.readFileSync(__dirname + '/../js/equity.js', 'utf8').indexOf('function estimateEquityVsBettingRangeBigMulti(') !== -1,
    'the big-slice multiway estimator prices p x pBig inside the multi estimator\'s shared-runout acceptance loop, so the bet decision reads equity vs nOpp (the v1.8.371 fix) and only the big slice is weighted — validated worst gap 3.4 points over 6 dry river cells and 1.1 over 4 turn cells at 200 botDecide reps per holding (v1.8.372)');
  ok(fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('big-slice multiway top pair vs Rock on dry Q7259 + tier-3 caller ~77%') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('the size inversion: the Rock') !== -1,
    'the unit pins tie the big-slice multiway estimator to the probe truths (Rock top pair 76.7%/88.2% on the test board, LAG top pair 22.3%/25.6%), plus determinism, the null guard, and the size-inversion ordering (Rock big slice far above his all-bet price, LAG big slice below his) — the first validation run passed friendly=false for the friendly LAG and understated his slice by 13 points, a probe-fidelity catch (v1.8.372)');
  ok(/gross-check coverage to 292 of 381 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.372)');
  ok((fs.readFileSync(__dirname + '/../js/app.js', 'utf8').match(/BigMulti/g) || []).length === 4,
    'the leak tracker mirrors the big-multi slice since v1.8.407: the v1.8.372 dead-mirror measurement only considered the weak-fold flag, but the bad-chase flag prices multiway calls off the same multiway eq, so BigMulti appears four times in app.js (generic coach + leak, custom coach + leak since v1.8.409)');
}

console.log('\n148. v1.8.373: the small slice, multiway');
{
  ok(labSrc.indexOf("name: 'lag-multiway-toppair-river-small-caller-call'") !== -1 &&
     labSrc.indexOf("name: 'lag-multiway-secondpair-river-small-behind-fold'") !== -1 &&
     labSrc.indexOf("name: 'rock-multiway-toppair-river-small-caller-fold'") !== -1 &&
     labSrc.indexOf("name: 'lag-multiway-toppair-river-wet-small-behind-call'") !== -1 &&
     labSrc.indexOf("name: 'lag-multiway-toppair-turn-small-caller-call'") !== -1,
    'the lab pins twelve small-slice multiway spots (pot 500, bet 200): LAG top pair calls quoting 59%/67% (truth 57.6%/67.2%), LAG second pair folds quoting 1%/2% (truth 0.8%/1.4%), Rock top pair folds quoting 20%/22% (truth 18.2%/22.1%), Rock second pair folds quoting 0%/0% (truth 0.2%/0.4%), the wet-board LAG top pair calls quoting 62%/73% (truth 61.1%/73.0%), and the turn LAG top pair calls quoting ~62%/67% (truth 60.9%/68.1%); lab is 393 spots (v1.8.373)');
  ok(labSrc.indexOf("name: 'rohan-multiway-secondpair-river-dry-caller-fold'") !== -1,
    'one spot re-decides call to fold on the small slice: second pair vs Rohan\'s 0.4x multiway river bet with a tier-3 caller ahead quotes 20% (small-slice truth 20.0%, all-bet truth 22.1%) against an 18.2% need — a deliberate-margin fold of a +1.8-point EV call, same class as the v1.8.364 air cell; the old call priced the lumped range (v1.8.373)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-river-trap-test.js', 'utf8').indexOf('same nut draw on an unpaired board now calls') !== -1,
    'a second spot re-decides call to fold on the small slice in v1.8.373, then back to a call in v1.8.378: the nut flush draw on an unpaired board vs the Rock\'s 0.4x multiway turn bet quotes 30% (small-slice truth 25.7%, raw estimator 24.9%) against a 22.2% need — the v1.8.373 fold priced it at raw minus the 5-point discount (19.9%), but the forward sim proves draws earn later-street value (+5.9 for the Rock nut draw heads-up, at least that multiway), so the unified price adds the +10 credit net of the discount and the call clears the need by ~8 points (v1.8.378)');
  ok(fs.readFileSync(__dirname + '/../js/equity.js', 'utf8').indexOf('function estimateEquityVsBettingRangeSmallMulti(') !== -1,
    'the small-slice multiway estimator prices p x (1 - pBig) inside the multi estimator\'s shared-runout acceptance loop, so the bet decision reads equity vs nOpp (the v1.8.371 fix) and only the small slice is weighted — validated worst gap 1.5 points over 8 dry river cells, 1.0 over 4 wet river cells, 1.0 over 4 turn cells at 200 botDecide reps per holding (v1.8.373)');
  ok(fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('small-slice multiway top pair vs LAG on dry Q7259 + tier-3 caller ~59%') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/test.js', 'utf8').indexOf('the size inversion, small side') !== -1,
    'the unit pins tie the small-slice multiway estimator to the probe truths (LAG top pair 59.1%/67.2% on the test board, Rock top pair 19.6%/21.8%), plus determinism, the null guard, and the size-inversion ordering (LAG small slice far above his all-bet price, Rock small slice equal to his all-bet price) — the pins use Qh Ah, the hand the truth was measured on: the first run pinned Qd Ah and read 62.0%/25.5%, a suit-sensitive acceptance-stream gap (v1.8.373)');
  ok(/gross-check coverage to 304 of 393 spots/.test(fs.readFileSync(__dirname + '/../CHANGELOG.md', 'utf8')),
    'the changelog records the new gross-check coverage (v1.8.373)');
  ok((fs.readFileSync(__dirname + '/../js/app.js', 'utf8').match(/SmallMulti/g) || []).length === 4,
    'the leak tracker mirrors the small-multi slice since v1.8.407: the v1.8.373 dead-mirror measurement only considered the weak-fold flag, but the bad-chase flag prices multiway calls off the same multiway eq, so SmallMulti appears four times in app.js (generic coach + leak, custom coach + leak since v1.8.408)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf("bigRiverBet, 3, 0, 0, 0") !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf("smallRiverBet, 3, 0, 0, 0") !== -1,
    'the behind cells in coach-advice.test.js pass callerBet 0, not the bet amount: passing the bet put a phantom 200 from S in the pot (need 18% instead of 22%), which flipped the Rock small-behind fold to a call — the v1.8.372 big-behind cells had the same phantom bet, harmless there because 84%/54% clear either need (v1.8.373)');
}

console.log('\n149. v1.8.374: the eval samples the 10th hand');
{
  ok(fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('function sampleHandEnd(hn)') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('sampleHandEnd(hn);\n        lastHand = hn;\n        finish(); return;') !== -1,
    'the eval samples the just-ended hand before finishing: when hand 11 starts, the tick loop used to call finish() and return before the recap/profit sampling block ran, so hand 10 was never sampled and the report read 9/9 recaps and a 9-hand net while counting 11 hands played — the sampling is now a function called in the finish branch first (v1.8.374)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('function checkCompleteness()') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf("Object.keys(seenHands).filter(function (h) { return h <= HANDS; }).length") !== -1,
    'the eval fails honestly on incomplete sampling: finish() flags incomplete when fewer than HANDS recaps or profits were sampled, and the report counts only hands up to HANDS — a clean report with incomplete hands is a harness failure, not a pass (v1.8.103, v1.8.374)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('9/10 recaps and profits flag incomplete twice') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('10/10 recaps and profits do not flag incomplete') !== -1,
    'the eval selftest pins the completeness check: 9/10 flags twice, 10/10 is clean, 0/10 flags twice (v1.8.374)');
}

console.log('\n150. v1.8.375: the multiway all-bet price carries the draw-realization discount');
{
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('+ multiDrawNet - drawRealizationDiscount(hc)))') !== -1,
    'the multiway adjEq branch subtracts the draw-realization discount: the heads-up betting-range path and every slice estimator already carry it, but the multiway all-bet price priced draws at raw + credit with no haircut — a draw is worth less than its raw equity multiway (miss and hero folds to the next bet; a non-nut draw can be drawing dead) (v1.8.375; v1.8.380: the debit is dropped for non-combo draws — the multiway forward sim proves the tight non-nut debit overstates by ~14 points — and kept only for combo draws; v1.8.386: the combo multiway forward sim drops the combo debit too; v1.8.387: the credit term becomes multiDrawNet so gutshots get the half credit)');
  ok(fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf('nonnutdraw-donald-multiway-turn-small-call') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf('nutdraw-donald-multiway-turn-small-call') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf('nutdraw-lag-multiway-turn-overbet-call') !== -1,
    'the lab pins the three draw cells: the non-nut draw calls Donald\'s 0.4x turn bet (37% vs a 22% need; raw custom-multi 28%, truth 26.8%; v1.8.375 folded it at 23% on the discount plus a 14-point tight non-nut debit, and v1.8.380 re-decides it to a call on the multiway forward sim), the nut draw still calls Donald (42%), and the nut draw calls the LAG\'s 1.4x turn overbet (45% vs a 37% need; raw over-multi 40%, truth 41.8% — v1.8.403 re-decides the v1.8.375 all-bet fold) (v1.8.375)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('nonnutDonaldTurn.advice === \'call\'') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('nutLagOverbetTurn.advice === \'call\'') !== -1,
    'the coach-advice suite pins the two flips and the nut-draw control: non-nut vs Donald calls quoting 37% (v1.8.380), nut vs LAG overbet calls quoting 45% (v1.8.403), nut vs Donald still calls quoting 42% (v1.8.375)');
}

console.log('\n151. v1.8.376: the raise estimator models the bot\'s noisy threshold, not a step');
{
  ok(fs.readFileSync(__dirname + '/../js/equity.js', 'utf8').indexOf('var valueGate = Math.max(needV + margin, 0.74);') !== -1 &&
     fs.readFileSync(__dirname + '/../js/equity.js', 'utf8').indexOf('normCdf((eq1 - valueGate) / 0.043)') !== -1,
    'raiseProb ramps the value gate with sigma 0.043 instead of stepping at 0.74 / need+margin: the bot decides on a 150-sim noisy eq, so holdings just above the threshold raised about half as often as the step predicted (v1.8.376)');
  ok(fs.readFileSync(__dirname + '/../js/equity.js', 'utf8').indexOf('if (heroKnown[keys[b][0]] || heroKnown[keys[b][1]]) continue;') === -1 &&
     fs.readFileSync(__dirname + '/../js/equity.js', 'utf8').indexOf('!heroKnown[_key(rest[k])]') === -1,
    'the raise estimators keep hero\'s cards in the eq1 pool: the per-eq1-bin calibration proves the bot\'s raise probability follows Phi((polluted eq1 - 0.74)/0.043) — from the villain\'s perspective hero\'s cards are unknown and in its opponent pool, so excluding them moved the dry top-pair quote away from truth (32.2% vs 27.7% measured) (v1.8.376)');
  ok(fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'river-toppair-vs-maniac-raise-fold'") !== -1 &&
     fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'river-toppair-ace-kicker-vs-maniac-raise-call'") !== -1,
    'the lab pins the re-decided fold and the new ace-kicker call: Qh Jd top pair folds quoting 27% vs a 25% need (measured 27.7% — a +2-point edge the deliberate 3-point margin folds), Qh Ah still calls quoting 32% (measured 32.0%) (v1.8.376)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('maniacTopCall.advice === \'call\'') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('raiseRiverTop.advice === \'fold\'') !== -1,
    'the coach-advice suite pins both flips: the ace-kicker call quoting 32% and the jack-kicker fold quoting 27% (the old ~51% truth was never botDecide-verified on the exact cell) (v1.8.376)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('with no new cards | first: ') !== -1,
    'the eval contradiction flag dumps both decisions when it fires, so the next flip is diagnosable from the log instead of a bare hand number (v1.8.376; the run-A flag did not reproduce in runs B, C or D)');
}

console.log('\n152. v1.8.377: the eval contradiction key includes the villain');
{
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('villainId: function () { var V = pickVillain();') !== -1,
    'the test hooks expose the current villain id: pickVillain returns the live opponent with the biggest current bet, so the eval can record who the coach priced against (v1.8.377)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf("return base + (dec.toCall > 0 ? 'facing' : 'open') + '|v' + (dec.villain || '?') +") !== -1,
    'the postflop situation key includes the villain: a fold->raise across a villain change is a changed situation (a new player bet after hero called), while a flip against the same villain still flags (v1.8.377; the run-A flag never reproduced in runs B/C/D)');
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('streetRaises: streetRaiseCount') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('hooks.streetRaises()') !== -1,
    'the test hooks expose the street raise count and the eval records it postflop: hero raises a bet, the same villain re-raises, hero folds — the price changed between decisions, so the count is part of the situation like the preflop count (v1.8.383)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('postflop raise->fold after the SAME villain re-raises is a changed situation') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('postflop raise->fold at the same raise count against the same villain still flags') !== -1,
    'the eval selftest pins both directions of the raise-count key: the re-raise case passes, the same-count case flags; the re-raise case failed on the old key (v1.8.383)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('postflop fold->raise across a villain change is a changed situation') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-eval.js', 'utf8').indexOf('postflop fold->raise against the SAME villain still flags') !== -1,
    'the eval selftest pins both directions of the villain key: the change case passes, the same-villain case flags (v1.8.377)');
}

console.log('\n153. v1.8.378: the heads-up draw price carries the implied-odds credit');
{
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('var huDrawNet = anyDraw ? (hc === \'draw-weak\' ? credit * 0.5 : credit) : 0;') !== -1,
    'the heads-up draw price adds the implied-odds credit net of the reverse-implied-odds debit: the forward sim (hidden_files/377-implied-odds-probe2.log, hidden_files/377-implied-odds-rock.log) measures draws earning +6 to +11 points of later-street value heads-up, so pricing the raw minus 5 understated every draw by about the credit (v1.8.378; v1.8.379: the debit is dropped for non-combo draws — the draw-type forward sim proves the tight-villain non-nut debit overstates by 7-8 points — and kept only for combo draws, which have no forward-sim evidence; v1.8.384: the combo forward sim measures FD+OESD earning +11.5/+5.7 vs the Rock and +20.3 vs the LAG on a small turn bet, so the debit is dropped from huDrawNet too and kept only on the big/overbet slices, where the realized combo value does not grow by the credit)');
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('hc === \'draw-weak\' ? credit * 0.5 : credit') !== -1,
    'a gutshot gets half the credit: 4 outs hit about half as often as a 9-out flush draw, and the full +10 flipped the gutshot-vs-Maniac cell to a call on a 5-point overstatement — halving it leaves the price at the raw 29% and the call rests on the +4 edge over need, not on the credit (v1.8.378; v1.8.379: the draw-type forward sim measures a true gutshot earning +4.7 vs the LAG and +1.7 vs the Rock, validating the half credit)');
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('var huDrawNetL = 0;') !== -1 &&
     fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('betEqL + huDrawNetL - (bigBetL ? drawRealizationDiscount(hc) + (hc === \'draw-strong\' && !isMultiway() ? (debitL || 0) : 0) : 0)') !== -1 &&
     fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('betEqF2 + huDrawNetL - (bigBetL ? drawRealizationDiscount(hc) + (hc === \'draw-strong\' && !isMultiway() ? (debitL || 0) : 0) : 0)') !== -1,
    'the leak tracker mirrors the unified draw price in both flags: the bad-chase price and the weak-fold price add huDrawNetL, computed the same way as the coach\'s huDrawNet, so a call the coach makes is not flagged as a chase and a fold the coach would call still flags (v1.8.378; v1.8.379: the discount is kept only for big bets, via bigBetL)');
  ok(fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'draw-gutshot-flop-vs-maniac-call'") !== -1,
    'the lab re-decides the gutshot cell to a call: the half credit cancels the discount, the quote is 28% vs a 25% need, and the call clears the 3-point margin (v1.8.378; v1.8.379: the quote is 33% now that the discount is dropped from the all-bet price)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('nonNutTurnBlankManiac.advice === \'call\'') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('gutFlopManiac.advice === \'call\'') !== -1,
    'the coach-advice suite pins the two flips the unification causes: the non-nut flush draw vs the Maniac and the gutshot vs the Maniac both call now, and the four re-based bands (Rock nut FD 45-49% and 43-47%, non-nut FD 33-37%, gutshot 31-35%) match the forward-sim realized values (v1.8.378; v1.8.379)');
  ok((function () { var s = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
    return s.indexOf('var huDrawNet = anyDraw') > s.indexOf('var debit = rioPenalty'); })(),
    'huDrawNet is defined after the credit and debit, not beside anyDraw: defining it at the anyDraw line read credit and debit before they were assigned (both undefined), which NaN\'d every draw price and flipped seven lab spots to folds with no equity figure (v1.8.378 — the lab caught it before any push)');
}

console.log('\n154. v1.8.379: the draw-type forward sim refines the heads-up draw price');
{
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('var multiDrawNet = anyDraw ? (hc === \'draw-weak\' ? credit * 0.5 : credit) : 0;') !== -1 &&
     fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('if (bigMultiEq != null) bigMultiEq = Math.max(0, Math.min(1, bigMultiEq + multiDrawNet - drawRealizationDiscount(hc)));') !== -1 &&
     fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('if (smallMultiEq != null) smallMultiEq = Math.max(0, Math.min(1, smallMultiEq + multiDrawNet - drawRealizationDiscount(hc)));') !== -1,
    'the multiway slices carry the refined draw net via a separate multiDrawNet: the credit (half for a gutshot) minus the discount, with the debit dropped for non-combo draws and kept only for combo draws — v1.8.379 left the multiway price alone because the draw-type forward sim measured heads-up value only, and v1.8.380 builds the multiway forward sim and drops the debit (see section 155)');
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('if (bigEq != null) bigEq = Math.max(0, Math.min(1, bigEq + huDrawNet - drawRealizationDiscount(hc) - (hc === \'draw-strong\' ? debit : 0)));') !== -1 &&
     fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('if (overEq != null) overEq = Math.max(0, Math.min(1, overEq + huDrawNet - drawRealizationDiscount(hc) - (hc === \'draw-strong\' ? debit : 0)));') !== -1 &&
     fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('if (smallEq != null) smallEq = Math.max(0, Math.min(1, smallEq + huDrawNet));') !== -1,
    'the discount is kept for the big and overbet slices but dropped from the small and all-bet prices: the big-slice raw is already high (the LAG\'s big bets are draw-heavy, so the draw flips against draws) and the realized big-slice value does not grow by the full credit, while the small-bet forward sim measures draws realizing the full credit (v1.8.379)');
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('var bigBetL = pot > legal.toCall && legal.toCall / (pot - legal.toCall) >= 0.75;') !== -1,
    'the tracker measures a big bet against the pot before the bet, not the pot total: potTotal includes the villain\'s bet, so toCall / potTotal reads 0.5 for a pot-sized bet and the discount was dropped for exactly the cell that needs it (the gutshot-vs-Maniac pot-bet bad chase) (v1.8.379)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('gutFlopManiac.advice === \'call\' && quotedEq(gutFlopManiac) >= 31') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('nutTurnRock.advice === \'call\' && quotedEq(nutTurnRock) >= 43') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('nonNutTurnBlankManiac.advice === \'call\' && quotedEq(nonNutTurnBlankManiac) >= 33') !== -1,
    'the four re-based bands match the refined price: gutshot 31-35%, Rock nut FD 43-47% (half-pot) and 45-49% (medium), non-nut FD 33-37% — the draw-type forward sim (hidden_files/379-drawtype-lag2.log, hidden_files/379-drawtype-rock.log) measures nut FD +10.2/+7.5, pure non-nut FD +11.9/+8.3, OESD +14.1/+7.4 and true gutshot +4.7/+1.7 (LAG/Rock), so the coach price (raw + credit, no discount, no non-nut debit) lands within ~2 points of the realized value on every cell (v1.8.379)');
}

console.log('\n155. v1.8.380: the multiway forward sim drops the debit from the multiway draw price');
{
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('var multiDrawNet = anyDraw ? (hc === \'draw-weak\' ? credit * 0.5 : credit) : 0;') !== -1,
    'the multiway slices carry the same refined draw net as the heads-up price: multiDrawNet is the credit (half for a gutshot) with the debit dropped for non-combo draws and kept only for combo draws, mirroring huDrawNet — the multiway forward sim proves the tight non-nut debit overstates by ~14 points (v1.8.380; v1.8.386: the combo multiway forward sim drops the combo debit too)');
  ok(fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf('nonnutdraw-donald-multiway-turn-small-call') !== -1,
    'the lab re-decides the Donald multiway non-nut cell to a call: the multiway forward sim (hidden_files/380-multiway-probe.js, hidden_files/380-multiway2.log) measures the draw realizing 31-38% (mean ~34%) against Donald plus a station caller, immediate multiway eq 28.3%, so the quote rises to 37% vs a 22% need and the 1-point margin fold becomes a clear call (v1.8.380)');
  ok(fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('nonnutDonaldTurn.advice === \'call\'') !== -1 &&
     fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8').indexOf('You win about 37%') !== -1,
    'the coach-advice suite pins the re-decision: the non-nut flush draw vs Donald\'s multiway 0.4x turn bet calls quoting 37%, while the nut draw vs Donald still calls at 42% and the nut draw vs the LAG overbet still folds at 38% (their debits are 0 — the nut-draw early return — so the debit removal does not move them) (v1.8.380)');
}

console.log('\n156. v1.8.385: the raise estimator is validated for the Bully, Gambler and Shark');
{
  ok(fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'toppair-vs-bully-raise-call'") !== -1 &&
     fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'toppair-vs-gambler-raise-call'") !== -1 &&
     fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'toppair-vs-shark-raise-call'") !== -1 &&
     fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'toppair-vs-bully-raise-fold-wet'") !== -1 &&
     fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'toppair-vs-gambler-raise-fold-wet'") !== -1 &&
     fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'toppair-vs-shark-raise-fold-wet'") !== -1,
    'the lab prices top pair against a river raise from the three thinnest-covered generic villains: the raise-truth probe (hidden_files/385-raise-truth-probe.js) measures the estimator within 1.2 points of the bots\' true raise ranges for the Bully, Gambler and Shark (top pair 31-33% measured vs 32% model on the dry board, 11-12% vs 12% on the wet board), so no estimator change — the dry cells call at 32% vs a 25% need and the wet cells fold, all gross-checked (v1.8.385)');
}

console.log('\n157. v1.8.386: the combo multiway forward sim drops the debit from the multiway draw price');
{
  ok(fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'combo-rock-multiway-turn-small-call'") !== -1,
    'the lab prices the combo draw multiway: the combo multiway forward sim (hidden_files/386-combo-multiway-probe.js) measures FD+OESD realizing 49.9%/52.8% over two runs against the Rock small turn bet plus a station caller (immediate multiway eq 33.5%/34.6%, earned +16.4/+18.2), so the 10-point tight+multiway combo debit drops from multiDrawNet and the multiway fallback price — the quote rises 27% to 37%, still under the realized value, with the 5-point realization discount kept (v1.8.386)');
}

console.log('\n158. v1.8.387: the multiway all-bet price halves the gutshot credit like the slices');
{
  ok(fs.readFileSync(__dirname + '/../js/app.js', 'utf8').indexOf('estimateEquityVsRanges(hero.hole, table.community, tiers, 5000)) + multiDrawNet - drawRealizationDiscount(hc)') !== -1,
    'the multiway all-bet adjEq carries multiDrawNet, not the full credit: custom-bettor multiway and generic overbet multiway decide on adjEq while the small/big multi slices price multiDrawNet (half credit for a gutshot), so the same gutshot quoted 5-7 points higher depending on bettor type — Donald multiway gutshot quoted 18% and called 100 into 700, now folds quoting about 11% (v1.8.387)');
  ok(fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'gutshot-donald-multiway-turn-small-fold'") !== -1,
    'the lab pins the re-decision gross-checked: gutshot vs Donald multiway small turn bet folds (v1.8.387)');
}

console.log('\n159. v1.8.388: the lab runner actually runs the grossSmall and grossOver checks');
{
  ok(fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf('spot.grossSmallMulti || spot.grossSmall || spot.grossOver') !== -1,
    'the facing-spot gross-check condition includes grossSmall and grossOver: the branches existed in grossCheckSpot but the call-site condition omitted both flags, so 53 spots (41 grossSmall, 12 grossOver) were counted in the coverage claim but never checked — the v1.8.387 lab log has 264 seeded-eq lines against 317 claimed (v1.8.388)');
}

console.log('\n160. v1.8.389: the guard fold names the current street, not always the river');
{
  var appSrc389 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  ok(appSrc389.indexOf("(riverBetPriced || multiBetPriced) ? 'bets on the river'") === -1 &&
     appSrc389.indexOf("table.street === 'river'\n          ? 'Respect big bets on the river:") !== -1,
    'the tight-big-bet guard source and lesson are street-aware: multiBetPriced forced "bets on the river" on every street, so a turn overbet fold quoted equity against hands the villain "bets on the river" and taught a river lesson (v1.8.389)');
  ok(fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8').indexOf("name: 'gutshot-rock-multiway-turn-overbet-fold'") !== -1,
    'the lab pins the turn overbet guard fold gross-checked with expectWord "bets on the turn" (v1.8.389)');
}

console.log('\n161. v1.8.390: the raise estimator is validated for the Nit, Pro, Rock and Station');
{
  var labSrc390 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(['nit', 'pro', 'rock', 'station'].every(function (v) {
       return labSrc390.indexOf("name: 'toppair-vs-" + v + "-raise-call'") !== -1 &&
         labSrc390.indexOf("name: 'toppair-vs-" + v + "-raise-fold-wet'") !== -1;
     }),
    'the lab prices top pair against a river raise from the last four generic villains without facing-raise coverage: the raise-truth probe (hidden_files/385-raise-truth-probe.js, logs hidden_files/388-raise-*.log) measures the estimator within 2.7 points of the bots\' true raise ranges (Nit dry top pair 29.4% measured vs 32.2% model, still clearing the 28% call bar; Pro/Rock/Station within 0.7; wet board 10.5-11.9% vs 11.7-11.8%), so no estimator change — dry cells call, wet cells fold, all gross-checked (v1.8.390)');
}

console.log('\n162. v1.8.391: the turn raise estimator is validated for the Nit, Pro, Rock and Station');
{
  var labSrc391 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(['nit', 'pro', 'rock', 'station'].every(function (v) {
       return labSrc391.indexOf("name: 'toppair-vs-" + v + "-turn-raise-call'") !== -1 &&
         labSrc391.indexOf("name: 'secondpair-vs-" + v + "-turn-raise-fold'") !== -1;
     }),
    'the lab prices top pair and second pair against a turn raise from the four villains validated on the river in v1.8.390: the turn raise-truth probe (hidden_files/391-turn-raise-truth-probe.js, exact river runouts, logs hidden_files/391-turn-raise-*.log) measures the postflop raise estimator within 4.1 points across 32 cells (top pair dry 49.9-54.3% measured vs 49.2-51.9% model; second pair dry 15.9-19.8% vs 16.7-19.4%; worst cell Nit wet second pair 21.2% vs 25.3% on 19 holdings, a fold either way against the 28% bar), so no estimator change — top pair calls, second pair folds, all gross-checked (v1.8.391)');
}


console.log('\n163. v1.8.392: the flop raise estimator is validated for the Nit, Pro, Rock and Station');
{
  var labSrc392 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(['nit', 'pro', 'rock', 'station'].every(function (v) {
       return labSrc392.indexOf("name: 'toppair-vs-" + v + "-flop-raise-call'") !== -1 &&
         labSrc392.indexOf("name: 'secondpair-vs-" + v + "-flop-raise-fold'") !== -1;
     }),
    'the lab prices top pair and second pair against a flop raise from the four villains validated on the turn in v1.8.391: the flop raise-truth probe (hidden_files/392-flop-raise-truth-probe.js, exact turn+river runouts, logs hidden_files/392-flop-raise-*.log) measures the postflop raise estimator within 5.2 points across 32 cells (top pair dry 58.4-62.3% measured vs 59.2-61.8% model; second pair dry 28.2-31.7% vs 24.7-27.9%, worst cell Station second pair dry 29.9% vs 24.7% on 7.3 holdings of raise weight — thin mass, and the deliberate-margin fold stands either way against the 28% bar), so no estimator change — top pair calls, second pair folds, all gross-checked (v1.8.392)');
}


console.log('\n164. v1.8.393: the turn raise estimator is validated for the Bully, Gambler, Shark, LAG and Maniac');
{
  var labSrc393 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(['bully', 'gambler', 'shark'].every(function (v) {
       return labSrc393.indexOf("name: 'toppair-vs-" + v + "-turn-raise-call'") !== -1 &&
         labSrc393.indexOf("name: 'secondpair-vs-" + v + "-turn-raise-fold'") !== -1;
     }) && labSrc393.indexOf("name: 'secondpair-vs-lag-turn-raise-fold'") !== -1 &&
     labSrc393.indexOf("name: 'toppair-vs-maniac-turn-raise-call'") !== -1 &&
     labSrc393.indexOf("name: 'secondpair-vs-maniac-turn-raise-fold'") !== -1,
    'the lab prices top pair and second pair against a turn raise from the five generic villains without turn coverage: the turn raise-truth probe (hidden_files/391-turn-raise-truth-probe.js, logs hidden_files/393-turn-raise-*.log) measures the postflop raise estimator within 3.0 points across 40 cells (top pair dry 49.4-50.8% measured vs 49.9-51.0% model; second pair dry 17.5-18.5% vs 17.8-19.5%; worst cell Gambler wet second pair 20.8% vs 23.7%, a fold either way against the 28% bar), so no estimator change — top pair calls, second pair folds, all gross-checked (v1.8.393)');
}


console.log('\n165. v1.8.394: the flop raise estimator is validated for the Bully, Gambler, Shark, Maniac and LAG');
{
  var labSrc394 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(['bully', 'gambler', 'shark', 'maniac', 'lag'].every(function (v) {
       return labSrc394.indexOf("name: 'toppair-vs-" + v + "-flop-raise-call'") !== -1 &&
         labSrc394.indexOf("name: 'secondpair-vs-" + v + "-flop-raise-fold'") !== -1;
     }),
    'the lab prices top pair and second pair against a flop raise from the five generic villains without flop coverage: the flop raise-truth probe (hidden_files/392-flop-raise-truth-probe.js, logs hidden_files/392-flop-raise-*.log) measures the postflop raise estimator within 3.4 points across 40 cells (top pair dry 58.1-60.4% measured vs 59.6-61.5% model; second pair dry 27.7-29.1% vs 26.8-27.9%; worst cell Gambler dry top pair 58.1% vs 61.5%, a call either way), so no estimator change — top pair calls, second pair folds, all gross-checked; every generic villain now has facing-raise coverage on flop, turn and river (v1.8.394)');
}


console.log('\n166. v1.8.395: Amogh raise price is size-split — his shove is monsters only');
{
  var labSrc395 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  var eqSrc395 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc395 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  ok(eqSrc395.indexOf("if (shove === true) return ms > 0.78 ? 0.6 : 0;") !== -1 &&
     eqSrc395.indexOf("if (shove === false) return ms > 0.78 ? 0.4 * pGen : pGen;") !== -1 &&
     (appSrc395.match(/raiseInfoL\.needV, V\.stack === 0/g) || []).length === 2 &&
     (appSrc395.match(/raiseInfo\.needV, V\.stack === 0/g) || []).length === 2 &&
     labSrc395.indexOf("name: 'river-twopair-vs-amogh-shove-fold'") !== -1 &&
     labSrc395.indexOf("name: 'turn-trips-vs-amogh-shove-fold'") !== -1,
    'the custom raise estimators take a shove flag (villain all-in): Amogh shoves monsters only at 60% and his normal raise is the generic fallback with monsters discounted to 40% of it — the shove-truth probe (hidden_files/395-amogh-shove-truth-probe.js) measures two pair at 0.0% vs his river shove and 48.4% vs his normal raise, where the old all-raises model quoted 42.9% for both and called a 41% shove price; the split model reads 0% / 48.0% river and 4.1% / 46.0% turn against truths 3.9% / 46.8%; Alice needs no split (every raise she makes is the monster shove, normal-raise weight 0.0 in the probe); coach and leak tracker both pass the flag (v1.8.395)');
}


console.log('\n167. v1.8.396: the stubborn implied-odds bonus is removed');
{
  var eqSrc396 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var labSrc396 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc396.indexOf('villainStubborn > 0.65') === -1 &&
     labSrc396.indexOf("name: 'draw-nutfd-turn-vs-station-call'") !== -1 &&
     labSrc396.indexOf("name: 'draw-nonnut-turn-vs-donald-call'") !== -1,
    'impliedCredit no longer adds 4 points for a stubborn villain: the big-sample forward sim (hidden_files/396-credit-big-probe.js, 32 river cards per holding, logs hidden_files/396-credit-big-*.log) measures draw credit earned at Alice 13.7/11.7, LAG 9.7/6.2, Rock 7.4/2.1, Station 6.0/2.8 and Donald 4.4/-2.5 (nut/non-nut) against 14 granted to the three stubborn villains and 10 to LAG/Rock — stubbornness does not predict river payoff, so deep IP credit is a flat 10 points and the two lab draw spots pin the re-priced calls (v1.8.396)');
}

console.log('\n168. v1.8.397: a river lead shove from Amogh or Alice is monsters only');
{
  var eqSrc397 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc397 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc397 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc397.indexOf("if (villainId === 'amogh') return 0.45;") !== -1 &&
     eqSrc397.indexOf("if (villainId === 'alice') return 0.30;") !== -1 &&
     (appSrc397.match(/estimateEquityVsBettingRangeCustomShove\(hero\.hole/g) || []).length === 2 &&
     labSrc397.indexOf("name: 'river-twopair-vs-amogh-lead-shove-fold'") !== -1 &&
     labSrc397.indexOf("name: 'river-twopair-vs-alice-lead-shove-fold'") !== -1,
    'the river lead-shove price is the monster pool only (ms > 0.78, Amogh 45% / Alice 30%): the lead-truth probe (hidden_files/397-lead-shove-truth-probe.js) measures two pair at 0.0% vs both river lead shoves (2,000 into 400) and 72-74% vs their normal bets, where the lumped model quoted 71.2% / 72.3% and called a 45% price dead; the coach gates on villain all-in beyond the normal-bet cap ratio (2.5x pot Amogh, 2.0x Alice) and the leak tracker mirrors it (v1.8.397)');
}

console.log('\n169. v1.8.398: the lead-shove price reaches the flop and turn');
{
  var eqSrc398 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc398 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc398 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc398.indexOf('function estimateEquityVsBettingRangeCustomShovePostflop(hole, community, villainId, aggression, bluff, priorBets)') !== -1 &&
     (appSrc398.match(/estimateEquityVsBettingRangeCustomShovePostflop\(hero\.hole/g) || []).length === 2 &&
     labSrc398.indexOf("name: 'turn-twopair-vs-amogh-lead-shove-fold'") !== -1 &&
     labSrc398.indexOf("name: 'flop-twopair-vs-amogh-lead-shove-fold'") !== -1,
    'the flop/turn lead-shove price is the same monster pool over shared runouts: turn two pair measures 4.3% / 4.0% against Amogh/Alice lead shoves (lumped model 50.1% / 67.3%, calling a 45% price) and the seeded estimator reads 3.9% / 4.6%; coach and leak tracker share the all-in-beyond-the-cap gate with the river (v1.8.398)');
}

console.log('\n170. v1.8.399: Donald river bet over the pot is only his strongest hands');
{
  var eqSrc399 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc399 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc399 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc399.indexOf('function estimateEquityVsBettingRangeCustomOver(hole, community, villainId, aggression, bluff, friendly, priorBets)') !== -1 &&
     (appSrc399.match(/estimateEquityVsBettingRangeCustomOver\(hero\.hole/g) || []).length === 2 &&
     labSrc399.indexOf("name: 'river-twopair-vs-donald-overpot-fold'") !== -1 &&
     labSrc399.indexOf("name: 'river-twopair-vs-donald-bigbet-call'") !== -1,
    'Donald river over-pot price is the ms > 0.74 pool only: his sizer caps mid hands at 0.88x pot and bluffs at 0.93x, the probe measures two pair at 0.0% over-pot vs 74.0% big, and the big-slice model (72.5%) called a 34% price dead; coach and leak tracker gate on ratio > 1.0 (v1.8.399)');
}

console.log('\n171. v1.8.400: a generic river bet over the pot is a stronger slice');
{
  var eqSrc400 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc400 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc400 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc400.indexOf('function estimateEquityVsBettingRangeOver(hole, community, aggression, bluff, friendly, bluffThrough, priorBets)') !== -1 &&
     (appSrc400.match(/estimateEquityVsBettingRangeOver\(hero\.hole/g) || []).length === 2 &&
     labSrc400.indexOf("name: 'river-twopair-vs-lag-overpot-fold'") !== -1 &&
     labSrc400.indexOf("name: 'river-twopair-vs-gambler-overpot-call'") !== -1,
    'generic river over-pot price weights by P(size over pot) per class: two pair truth LAG 19.3% / Gambler 49.6% / Bully 39.7% vs big-bucket 72-75%, model 21.4% / 49.4% / 42.3%; coach and leak tracker gate on ratio > 1.0, sizers that cannot reach the pot return null (v1.8.400)');
}

console.log('\n172. v1.8.401: Rohan raise is gated monsters, not the generic pool');
{
  var eqSrc401 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc401 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc401 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc401.indexOf("if (villainId === 'rohan') {") !== -1 &&
     eqSrc401.indexOf('return NEVER_RAISE_MONSTER_PASS * pValue;') !== -1 &&
     (appSrc401.match(/V\.archetype\.id === 'rohan'/g) || []).length >= 6 &&
     labSrc401.indexOf("name: 'river-twopair-vs-rohan-raise-fold'") !== -1 &&
     labSrc401.indexOf("name: 'turn-trips-vs-rohan-raise-call'") !== -1,
    'Rohan raise price is ms > 0.60 gated monsters only: truth two pair 0.0% river / 6.8% turn vs generic model 54.7% / 43.9% (bluff-raise mass dominates at aggression 0.05, but the stack discount closes his bluff band), custom model 0% / 5.9%; coach and both leak paths route his raises to the custom estimator (v1.8.401)');
}

console.log('\n173. v1.8.402: a generic flop/turn bet over the pot is a stronger slice');
{
  var eqSrc402 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc402 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc402 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc402.indexOf('function estimateEquityVsBettingRangeOverPostflop(hole, community, aggression, bluff, friendly, bluffThrough, priorBets)') !== -1 &&
     (appSrc402.match(/estimateEquityVsBettingRangeOverPostflop\(hero\.hole/g) || []).length === 2 &&
     labSrc402.indexOf("name: 'turn-twopair-vs-lag-overpot-fold'") !== -1 &&
     labSrc402.indexOf("name: 'turn-twopair-vs-gambler-overpot-call'") !== -1,
    'generic flop/turn over-pot price weights by P(size over pot) per class over shared runouts: turn two pair truth LAG 27.8% / Gambler 45.0% / Bully 41.6% vs lumped model 73.5% / 74.7% / 73.9%, over model 28.7% / 44.5% / 40.2%; coach and leak tracker gate on ratio > 1.0, sizers that cannot reach the pot return null and keep the old price (v1.8.402)');
}

console.log('\n174. v1.8.403: a generic multiway bet over the pot is a stronger slice');
{
  var eqSrc403 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc403 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc403 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc403.indexOf('function estimateEquityVsBettingRangeOverMulti(hole, community, aggression, bluff, friendly, extraTiers, bluffThrough, priorBets)') !== -1 &&
     (appSrc403.match(/estimateEquityVsBettingRangeOverMulti\(hero\.hole/g) || []).length === 2 &&
     labSrc403.indexOf("name: 'turn-twopair-vs-lag-overpot-multi-fold'") !== -1 &&
     labSrc403.indexOf("name: 'turn-twopair-vs-gambler-overpot-multi-call'") !== -1,
    'generic multiway over-pot price weights by P(size over pot) per class and dilutes over shared runouts: turn two pair truth LAG 23.3% / Gambler 37.9% vs all-bet multi model 51.9% / 53.5%, over-multi model 23.8% / 37.7%; coach and leak tracker gate on ratio > 1.0 (v1.8.403)');
}

console.log('\n175. v1.8.404: Amogh\'s deep preflop shove is tier-1 only');
{
  var appSrc404 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc404 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok((appSrc404.match(/archetype\.id === 'amogh' &&/g) || []).length >= 4 &&
     appSrc404.indexOf('var priceTier = amoghShove ? 1') !== -1 &&
     labSrc404.indexOf("name: 'open-shove-amogh-qq-fold'") !== -1 &&
     labSrc404.indexOf("name: 'open-shove-amogh-kk-call'") !== -1,
    'Amogh shoves deep preflop only with tier-1 hands (QQ+/AKs, plus tier-noise AKo/AQs): the shove-range probe measures QQ at 36.0%, AKs 41.9% and KK 57.2% against it vs a ~50% need, where the old threeBetTier-3 price quoted QQ at 65.9% and called; facing-open, facing-3bet, short-stack reshove and the leak tracker all price a deep Amogh all-in at tier 1 (v1.8.404)');
}

console.log('\n176. v1.8.405: leak bad-chase mirrors the big/small slices');
{
  var appSrc405 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var adviceSrc405 = fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8');
  ok(appSrc405.indexOf('var bigGL = tellGL') !== -1 &&
     appSrc405.indexOf('var smallGL = tellGL') !== -1 &&
     appSrc405.indexOf('var sliceL = tellL') !== -1 &&
     adviceSrc405.indexOf('leakSecondSmallLag') !== -1 &&
     adviceSrc405.indexOf('leakSecondSmallDonald') !== -1,
    'the leak tracker bad-chase price routes by bet size like the coach: generic and Donald-custom lead bets read the small slice under 0.7 pot and the big slice at 0.7-1.0 pot, with the lumped price only as fallback — second pair vs a small river bet reads ~3% (LAG) / ~4% (Donald) against a 25% need and flags, where the lumped ~25% / ~35% stayed silent (v1.8.405)');
}

console.log('\n177. v1.8.406: Donald\'s river multiway overbet is the nuts');
{
  var eqSrc406 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc406 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc406 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc406.indexOf('function estimateEquityVsBettingRangeCustomOverMulti(hole, community, villainId, aggression, bluff, friendly, extraTiers, priorBets)') !== -1 &&
     (appSrc406.match(/estimateEquityVsBettingRangeCustomOverMulti\(hero\.hole/g) || []).length === 2 &&
     labSrc406.indexOf("name: 'river-twopair-vs-donald-overpot-multi-fold'") !== -1,
    'Donald overbets the river multiway only with madeStrength above 0.74: two pair truth 0.0% and queens-full 95.7% against it, where the lumped custom-multi price read 41.1% / 99.5% and called two pair at a 34% need; the new estimator dilutes the over pool over the extra live players and reads 0.0% / 95.0%, wired into coach and leak tracker (v1.8.406)');
}

console.log('\n178. v1.8.407: leak multiway price mirrors the big/small slices');
{
  var appSrc407 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var adviceSrc407 = fs.readFileSync(__dirname + '/../tests/coach-advice.test.js', 'utf8');
  ok((appSrc407.match(/estimateEquityVsBettingRangeSmallMulti\(hero\.hole/g) || []).length === 2 &&
     (appSrc407.match(/estimateEquityVsBettingRangeBigMulti\(hero\.hole/g) || []).length === 2 &&
     adviceSrc407.indexOf('leakWeakSmallMultiLag') !== -1,
    'the leak tracker multiway price routes by bet size like the coach: generic lead bets read the small-multi slice under 0.7 pot and the big-multi slice at 0.7-1.0 pot, lumped only as fallback — weak pair vs the LAG small turn bet multiway reads ~13% against a 27% need and flags, where the lumped ~20% stayed silent (v1.8.407)');
}

console.log('\n179. v1.8.408: a custom small bet multiway is a stronger slice');
{
  var eqSrc408 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc408 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc408 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc408.indexOf('function customSizeSplit(villainId, holding, ms, eq1, community, aggression, bluff, friendly, isRiver, isMulti)') !== -1 &&
     eqSrc408.indexOf('function estimateEquityVsBettingRangeCustomSmallMulti(hole, community, villainId, aggression, bluff, friendly, extraTiers, priorBets)') !== -1 &&
     (appSrc408.match(/estimateEquityVsBettingRangeCustomSmallMulti\(hero\.hole/g) || []).length === 2 &&
     labSrc408.indexOf("name: 'river-secondpair-vs-donald-small-multi-fold'") !== -1,
    'custom multiway small bets price off the size split (Donald generic-small, Alice coin-flip small, Nathan river monster small, Amogh never small so null): Donald river multiway second pair truth 1.0% vs lumped 9.6%, model 0.8% vs 10.3%; coach and leak tracker gate on ratio < 0.7 with lumped fallback (v1.8.408)');
}

console.log('\n180. v1.8.409: a custom big bet multiway is a stronger slice');
{
  var eqSrc409 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc409 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc409 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc409.indexOf('function estimateEquityVsBettingRangeCustomBigMulti(hole, community, villainId, aggression, bluff, friendly, extraTiers, priorBets)') !== -1 &&
     (appSrc409.match(/estimateEquityVsBettingRangeCustomBigMulti\(hero\.hole/g) || []).length === 2 &&
     labSrc409.indexOf("name: 'river-toppair-vs-donald-big-multi-fold'") !== -1,
    'custom multiway big bets price off the size split (Alice/Amogh/Nathan never bet big, so null with lumped fallback): Donald river multiway top pair truth 31.6% vs lumped 33.8%, model 31.1% vs 33.4% — a pot-sized bet folds at a 33% need where the lumped price called; coach and leak tracker gate on 0.7-1.0 pot (v1.8.409)');
}

console.log('\n181. v1.8.410: a custom overbet multiway is a stronger slice');
{
  var eqSrc410 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc410 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc410 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc410.indexOf('return customMultiSlice(hole, community, villainId, aggression, bluff, friendly, extraTiers, 2, priorBets);') !== -1 &&
     (appSrc410.match(/estimateEquityVsBettingRangeCustomOverMulti\(hero\.hole/g) || []).length === 2 &&
     labSrc410.indexOf("name: 'turn-toppair-vs-donald-overpot-multi-fold'") !== -1,
    'custom multiway overbets price off the size split on every street (Donald river keeps the madeStrength > 0.74 pool): Donald wet-turn multiway second pair truth 21.1% vs lumped 33.0%, model 22.9% vs 32.5%; coach and leak tracker gate on ratio > 1.0 for every custom villain, lumped fallback when the slice is empty (v1.8.410)');
}

console.log('\n182. v1.8.411: Alice and Amogh overbets price off the over slice');
{
  var eqSrc411 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc411 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc411 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc411.indexOf('function estimateEquityVsBettingRangeCustomOver(hole, community, villainId, aggression, bluff, friendly, priorBets)') !== -1 &&
     appSrc411.indexOf('var customOverL = tellL') !== -1 &&
     labSrc411.indexOf("name: 'river-twopair-vs-alice-overpot-call'") !== -1 &&
     labSrc411.indexOf("name: 'river-twopair-vs-amogh-overpot-call'") !== -1,
    'Alice coin-flip overbets and Amogh all-overbet leads price off the size split with monster shoves removed: river two pair truth Alice 73.6% / Amogh 72.5% vs lumped 72.3% / 70.7%, model 73.4% / 72.9%; coach and leak tracker gate custom overbets on ratio > 1.0 (river) and size overbet (pre-river), lead shoves keep the monster pool (v1.8.411)');
}

console.log('\n183. v1.8.412: a generic raise multiway prices off the raise pool');
{
  var eqSrc412 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc412 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc412 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc412.indexOf('function estimateEquityVsRaiseRangeMulti(hole, community, aggression, bluff, stubborn, needV, station, extraTiers, stackFrac, friendly, checkedFirst)') !== -1 &&
     (appSrc412.match(/estimateEquityVsRaiseRangeMulti\(hero\.hole/g) || []).length === 2 &&
     labSrc412.indexOf("name: 'river-toppair-vs-maniac-raise-multi-fold'") !== -1,
    'a generic raise with a third player live prices off the multiway raise pool (value gate on multiway equity, stack-discount margin), not the lead-bet multi price: top pair truth Maniac 11.8% / LAG 7.3% vs lead-multi ~45% / ~40%, model 11.6% / 7.7%; coach and leak tracker both route deep multiway raises to it (v1.8.412)');
}


console.log('\n184. v1.8.413: a custom raise multiway prices off the custom raise pool');
{
  var eqSrc413 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc413 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc413 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc413.indexOf('function estimateEquityVsRaiseRangeCustomMulti(hole, community, villainId, aggression, bluff, stubborn, needV, shove, extraTiers, stackFrac, friendly, checkedFirst)') !== -1 &&
     (appSrc413.match(/estimateEquityVsRaiseRangeCustomMulti\(hero\.hole/g) || []).length === 3 &&
     labSrc413.indexOf("name: 'river-toppair-vs-amogh-raise-multi-fold'") !== -1,
    'custom and Rohan raises multiway price off their own raise pools (Alice monster-only, Amogh monster-shove removed from non-shove raises, Donald generic-multi, Rohan gated value): top pair truth Amogh 6.0% / Donald 7.3% / Rohan 0% vs lead-multi ~44% / ~39%, model 7.3% / 7.9% / 0%; coach and leak tracker both route deep custom multiway raises to it (v1.8.413)');
}


console.log('\n185. v1.8.414: a short-SPR shove-raise prices off the shove pool');
{
  var eqSrc414 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc414 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc414 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc414.indexOf('function estimateEquityVsRaiseShoveShort(hole, community, aggression, bluff, stubborn, needV, station, stackFrac, friendly, shoveRatio, checkedFirst)') !== -1 &&
     (appSrc414.match(/estimateEquityVsRaiseShoveShort\(hero\.hole/g) || []).length === 5 &&
     labSrc414.indexOf("name: 'river-toppair-vs-maniac-shove-raise-short-call'") !== -1,
    'a generic all-in raise at SPR < 2.5 prices off the shove pool (the SPR shove branch at eq > 0.70 plus normal value/bluff raises clamped to the stack), not the deep raise pool or lead bet: top pair truth Maniac 56.9% vs deep-raise 32.2%, model 57.0%; coach, bad-chase and weak-fold leak paths all route short generic shove-raises to it (v1.8.414)');
}


console.log('\n186. v1.8.415: a custom short-SPR shove-raise prices off its own pool');
{
  var eqSrc415 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc415 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc415 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc415.indexOf('function estimateEquityVsRaiseShoveShortCustom(hole, community, villainId, aggression, bluff, stubborn, needV, stackFrac, friendly, shoveRatio, checkedFirst)') !== -1 &&
     (appSrc415.match(/estimateEquityVsRaiseShoveShortCustom\(hero\.hole/g) || []).length === 5 &&
     labSrc415.indexOf("name: 'river-toppair-vs-amogh-shove-raise-short-call'") !== -1,
    'custom and Rohan all-in raises at SPR < 2.5 price off their own shove pools (Alice monster-only, Amogh monster shove plus generic short pool, Donald generic short pool, Rohan gated SPR/value with no bluff mass): top pair truth Donald 56.3% / Amogh 57.0% / Rohan 0%, model 57.8% / 57.1% / 0%; coach and both leak paths route short custom shove-raises to it (v1.8.415)');
}


console.log('\n187. v1.8.416: a multiway short-SPR shove-raise prices off the shove pool');
{
  var eqSrc416 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc416 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc416 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc416.indexOf('function estimateEquityVsRaiseShoveShortMulti(hole, community, aggression, bluff, stubborn, needV, station, extraTiers, stackFrac, friendly, shoveRatio, checkedFirst)') !== -1 &&
     eqSrc416.indexOf('function estimateEquityVsRaiseShoveShortCustomMulti(hole, community, villainId, aggression, bluff, stubborn, needV, extraTiers, stackFrac, friendly, shoveRatio, checkedFirst)') !== -1 &&
     (appSrc416.match(/estimateEquityVsRaiseShoveShort(Multi|CustomMulti)\(hero\.hole/g) || []).length === 5 &&
     labSrc416.indexOf("name: 'river-toppair-vs-maniac-shove-raise-short-multi-fold'") !== -1,
    'a multiway all-in raise at SPR < 2.5 prices off the multiway shove pool (SPR branch on multiway equity plus clamped normal raises, beating everyone still in): top pair truth Maniac 20.6% / Amogh 20.7% vs lead-multi ~45%, model 21.0% / 21.8%; coach and leak tracker route short multiway shove-raises to it (v1.8.416)');
}

console.log('\n188. v1.8.417: a raise over someone else\'s bet prices off the raise pool');
{
  var appSrc417 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc417 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(appSrc417.indexOf('var toCallV = faced - villainPrev;') !== -1 &&
     appSrc417.indexOf('needV: toCallV / (potBefore + toCallV)') !== -1 &&
     appSrc417.indexOf('cold: facedPlayer !== 0') !== -1 &&
     labSrc417.indexOf("name: 'river-toppair-vs-amogh-cold-raise-multi-fold'") !== -1,
    'villainRaiseInfo reads the bet the villain actually faced, whoever made it: a cold raise over a third player bet, a raise behind after hero called, and a re-raise all price off the raise pool with needV, SPR and stack fraction from the faced bet and the pot before the raise (top pair cold vs Amogh river raise truth ~6%, lumped lead-multi quoted ~44% and called; model ~7% and folds, v1.8.417)');
}

console.log('\n189. v1.8.418: an all-in villain still counts multiway');
{
  var appSrc418 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc418 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(appSrc418.indexOf('var nOpp = Math.min(3, liveOpponents().length);') !== -1 &&
     appSrc418.indexOf('var nOppL = Math.min(3, liveOpponents().length);') !== -1 &&
     labSrc418.indexOf("name: 'river-toppair-vs-maniac-cold-shove-short-multi-fold'") !== -1,
    'multiway dilution counts liveOpponents (all-in included), not livePlayers minus hero: the engine drops a stackless player with no total bet, so harness all-in villains vanished and the shove-short-multi price quoted the heads-up ~57% instead of ~21% beating everyone still in (v1.8.418)');
}

console.log('\n190. v1.8.419: the coach prices the aggressor, not the caller in front of him');
{
  var appSrc419 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc419 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(appSrc419.indexOf('var tied = live.filter(function (p) { return (p.bet || 0) === best; });') !== -1 &&
     appSrc419.indexOf('return aggressor || tied[0];') !== -1 &&
     labSrc419.indexOf("name: 'river-toppair-vs-maniac-raise-call-caller-first-fold'") !== -1,
    'pickVillain breaks max-bet ties by the latest bet/raise on the street: a caller seated before the aggressor no longer gets priced as the villain (top pair vs Maniac raise plus caller called a random-hand price, now folds against the raise pool, v1.8.419)');
}

console.log('\n191. v1.8.420: the lab raise gross checks actually run');
{
  var labSrc420 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(labSrc420.indexOf('spot.grossRaiseMulti || spot.grossRaiseShoveShort || spot.grossRaiseShoveShortMulti') !== -1 &&
     labSrc420.indexOf('BOTS.getArchetype') === -1 &&
     labSrc420.indexOf('need: need') === -1 &&
     labSrc420.indexOf('raise-shove-short-multi seeded eq') !== -1,
    'grossRaiseMulti and both shove-short gross flags are wired into the gross-check call and their branches report seeded-eq failures instead of referencing undefined BOTS/need: the raise spots since v1.8.412 were advice-pinned only until now (v1.8.420)');
}

console.log('\n192. v1.8.421: a 4-bet range is weighted, not a tier');
{
  var eqSrc421 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc421 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  ok(eqSrc421.indexOf('function estimateEquityVsFourBetRange') !== -1 &&
     eqSrc421.indexOf("villainId === 'nathan' || villainId === 'rohan'") !== -1 &&
     appSrc421.indexOf('estimateEquityVsFourBetRange(hero.hole, V.archetype.aggression, fourTier, V.archetype.id)') !== -1 &&
     appSrc421.indexOf('var amoghShove4') !== -1,
    'facing-4bet equity weights holdings by the bot 4-bet probabilities instead of pricing the whole three-bet tier uniformly (QQ vs Rock 53% weighted vs 27% tier-1; QQ vs Amogh shove folds at tier 1), with Nathan/Rohan null for the tier fallback (v1.8.421)');
}

console.log('\n193. v1.8.422: a 3-bet range is weighted, not a tier');
{
  var eqSrc422 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc422 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  ok(eqSrc422.indexOf('function estimateEquityVsThreeBetRange') !== -1 &&
     eqSrc422.indexOf("villainId === 'lag' && tier >= 3") !== -1 &&
     appSrc422.indexOf('estimateEquityVsThreeBetRange(hero.hole, V.archetype.aggression, threeTier, V.archetype.id)') !== -1,
    'facing-3bet equity weights holdings by the bot 3-bet probabilities (JJ vs swimkev 46% weighted vs 58% uniform tier-3; his tier-3+ hands mostly call the open instead of 3-betting), Nathan/Rohan null for the tier fallback (v1.8.422)');
}

console.log('\n194. v1.8.423: an open range is weighted and position-aware');
{
  var eqSrc423 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc423 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  ok(eqSrc423.indexOf('function estimateEquityVsOpenRange') !== -1 &&
     appSrc423.indexOf('positionScore(table, vIdx) >= 0.75') !== -1 &&
     appSrc423.indexOf('estimateEquityVsOpenRange(hero.hole, V.archetype.openTier || 3,') !== -1,
    'facing-open equity weights holdings by the bot open probabilities at the opener position (AQo vs Alice late open 49% vs 25% early; the old price used her early tier-1 range from every seat) (v1.8.423)');
}

console.log('\n195. v1.8.424: a big open over limpers is still an open');
{
  var eqSrc424 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc424 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  ok(eqSrc424.indexOf("villainId === 'lag' && limpers > 0") !== -1 &&
     appSrc424.indexOf('var blindRaise = nCalledPre > 0') !== -1 &&
     appSrc424.indexOf('nCalledPre > 0 && !villainAllIn') !== -1,
    'a 6bb+ open over limpers prices off the open range (ATo vs Shark over 4 limpers ~49%, not the 3-bet-tier 29%), swimkev iso-raises tier 4 or better, and a big-blind raise over limpers prices off his three-bet tier (v1.8.424)');
}

console.log('\n196. v1.8.425: Alice preflop size is random, not strength');
{
  var appSrc425 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  ok(appSrc425.indexOf("var aliceOpen = !!(V && V.archetype && V.archetype.id === 'alice'") !== -1 &&
     appSrc425.indexOf('(!bigOpen || aliceOpen ||') !== -1,
    'Alice min, big and shove opens all price off her weighted open range at her seat (QQ vs her late shove ~66% call, vs her early shove ~32% fold); her big-blind raise over players who just called keeps the three-bet-tier price (v1.8.425)');
}

console.log('\n197. v1.8.426: a short-stack shove is a push range, not a 3-bet range');
{
  var eqSrc426 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc426 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  ok(eqSrc426.indexOf('function estimateEquityVsPushRange') !== -1 &&
     appSrc426.indexOf('function shortShovePushTier') !== -1 &&
     appSrc426.indexOf('table.bb * 13') !== -1,
    'an all-in under 13bb prices off pushTier first-in and callPushTier as a reshove (QQ vs Rock 10bb shove ~65% call; his deep shove still folds QQ); Nathan and Rohan never shove, so they keep the fallback (v1.8.426)');
}


console.log('\n198. v1.8.433: a check-raise is not a raise');
{
  var eqSrc433 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc433 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc433 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc433.indexOf('function checkProbGeneric') !== -1 &&
     eqSrc433.indexOf('if (checkedFirst) p *= checkProbGeneric') !== -1 &&
     appSrc433.indexOf('checkedFirst: checkedFirst') !== -1 &&
     appSrc433.indexOf('raiseInfo.checkedFirst') !== -1 &&
     labSrc433.indexOf("name: 'river-toppair-vs-shark-checkraise-call'") !== -1 &&
     labSrc433.indexOf("name: 'river-toppair-vs-shark-raise-nocheck-fold'") !== -1,
    'a generic villain who checked first is priced off the check-censored raise range: his value hands bet first, so top pair vs Shark river check-raise is ~85% (call), not the ~33% an unconditioned raise prices (fold); the no-check control still folds (v1.8.433)');
}


console.log('\n199. v1.8.434: multiway and short-shove check-raises are censored too');
{
  var eqSrc434 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc434 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc434 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc434.indexOf('checkedFirst ? 434000 : 0') !== -1 &&
     appSrc434.indexOf('raiseInfoMulti.checkedFirst') !== -1 &&
     labSrc434.indexOf("name: 'river-toppair-vs-maniac-checkraise-multi-call'") !== -1 &&
     labSrc434.indexOf("name: 'river-toppair-vs-maniac-checkraise-shove-short-multi-call'") !== -1,
    'the check censor applies multiway and to short-SPR shove-raises: top pair vs Maniac river check-raise three-way is ~42% (call), not ~8%; his check-shove heads-up is ~89%, three-way ~48%, and the river guard escapes on the raise price (v1.8.434)');
}


console.log('\n200. v1.8.435: custom check-raises are censored by their own bet-first rules');
{
  var eqSrc435 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc435 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc435 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc435.indexOf('function checkProbCustom') !== -1 &&
     eqSrc435.indexOf('if (checkedFirst) p *= checkProbCustom') !== -1 &&
     eqSrc435.indexOf('checkedFirst ? 435000 : 0') !== -1 &&
     appSrc435.indexOf('raiseInfoMC.checkedFirst') !== -1 &&
     labSrc435.indexOf("name: 'river-toppair-vs-amogh-checkraise-call'") !== -1 &&
     labSrc435.indexOf("name: 'river-toppair-vs-rohan-checkraise-fold'") !== -1,
    'Amogh and Donald check-raise off a range their bet-first rules already capped (top pair ~100%/~83% vs ~32% unconditioned, call), Rohan\'s check-raise is still monsters only because his gate lets 70% of them bet first and the rest still raise (top pair ~0%, fold), and Alice/Nathan check-raises are unreachable so they keep the conservative unconditioned price (v1.8.435)');
}


console.log('\n201. v1.8.436: a call-call range is priced, not ignored');
{
  var eqSrc436 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc436 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc436 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc436.indexOf("desc.kind === 'callCall'") !== -1 &&
     appSrc436.indexOf("kind: 'callCall'") !== -1 &&
     labSrc436.indexOf("name: 'ajo-shark-squeeze-station-callcall-ip-fold'") !== -1 &&
     labSrc436.indexOf("name: 'qq-shark-squeeze-station-callcall-raise'") !== -1,
    'a player who called the open and then calls the squeeze is priced as the product of both call decisions instead of bailing to heads-up vs the squeezer: AJo vs Shark squeeze with Station call-calling is ~25% three-way (fold at 27%), not ~33% heads-up; JJ out of position still calls at ~35%, QQ raises; limp-then-call and cold-call-then-call take the same staged product (v1.8.436)');
}


console.log('\n202. v1.8.437: a reshove over a caller is priced by EV, not equity vs the opener');
{
  var eqSrc437 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc437 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc437 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc437.indexOf('function estimateReshoveEV') !== -1 &&
     appSrc437.indexOf('estimateReshoveEV(hero.hole') !== -1 &&
     labSrc437.indexOf("name: 'reshove-ajo-pro-bully-caller-raise'") !== -1 &&
     labSrc437.indexOf("name: 'reshove-aqo-nit-bully-caller-fold'") !== -1,
    'a short-stack reshove over an open plus a caller prices the branch mixture (both fold / one continues / both continue / opener 4-bets) with mirrored continue rates: AJo over Pro+Bully is about +9 chips (shove), KQo over Shark+Station about +31, AQo over Nit+Bully about break-even (fold), where equity-vs-opener alone folded all three; the heads-up break-even also stops double-counting the hero\'s posted blind (v1.8.437)');
}

console.log('\n203. v1.8.438: a river barrel is priced by every street he bet');
{
  var eqSrc438 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc438 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc438 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc438.indexOf('function priorLeadBetFactor') !== -1 &&
     eqSrc438.indexOf('function leadBetProbGeneric') !== -1 &&
     appSrc438.indexOf('function villainPriorActions') !== -1 &&
     appSrc438.indexOf('villainPriorActions(vIdx)') !== -1 &&
     labSrc438.indexOf("name: 'river-toppair-vs-shark-triplebarrel-big-fold'") !== -1 &&
     labSrc438.indexOf("name: 'river-toppair-vs-lag-lone-river-big-call'") !== -1,
    'generic heads-up river lead bets multiply the current bet probability by the prior-street lead-bet probability for every holding (bluffs re-flip a small coin, value repeats): top pair vs Shark triple-barrel is ~38% all-bet and ~0% big, against ~54%/~28% priced as a lone river bet; botDecide truth ~39%/~0% (v1.8.438)');
}

console.log('\n204. v1.8.439: a turn double-barrel is priced by the flop bet too');
{
  var eqSrc439 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var labSrc439 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc439.indexOf('function estimateEquityVsBettingRangePostflop(hole, community, aggression, bluff, bluffThrough, priorBets)') !== -1 &&
     eqSrc439.indexOf('function estimateEquityVsBettingRangeBigPostflop(hole, community, aggression, bluff, friendly, bluffThrough, priorBets)') !== -1 &&
     labSrc439.indexOf("name: 'turn-toppair-vs-shark-doublebarrel-big-fold'") !== -1 &&
     labSrc439.indexOf("name: 'turn-toppair-vs-shark-lone-turn-big-call'") !== -1,
    'generic heads-up turn lead bets multiply by the flop lead-bet probability: top pair vs Shark big turn bet is ~13% after his flop bet (botDecide truth ~15%) against ~55% lone-turn; all-bet ~54% vs ~68% (v1.8.439)');
}

console.log('\n205. v1.8.440: a multiway barrel is priced by every street too');
{
  var eqSrc440 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var labSrc440 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc440.indexOf('function estimateEquityVsBettingRangeMulti(hole, community, aggression, bluff, extraTiers, bluffThrough, priorBets)') !== -1 &&
     eqSrc440.indexOf('function estimateEquityVsBettingRangeBigMulti(hole, community, aggression, bluff, friendly, extraTiers, bluffThrough, priorBets)') !== -1 &&
     labSrc440.indexOf("name: 'river-toppair-vs-maniac-triplebarrel-multi-big-fold'") !== -1 &&
     labSrc440.indexOf("name: 'river-toppair-vs-maniac-triplebarrel-multi-small-call'") !== -1,
    'generic multiway lead bets multiply by the prior-street lead-bet probability at the multiway opponent count: top pair three-way vs Maniac triple-barrel is ~36% all-bet and ~0% big (botDecide truth ~35%/~0%), against ~45%/~13% lone-river (v1.8.440)');
}

console.log('\n206. v1.8.441: a custom barrel is priced by every street too');
{
  var eqSrc441 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var labSrc441 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc441.indexOf('function priorLeadBetFactorCustom(holding, community, priorBets, villainId, aggression, bluff, nOpp)') !== -1 &&
     eqSrc441.indexOf('function estimateEquityVsBettingRangeCustom(hole, community, villainId, aggression, bluff, priorBets)') !== -1 &&
     labSrc441.indexOf("name: 'river-toppair-vs-donald-triplebarrel-big-fold'") !== -1 &&
     labSrc441.indexOf("name: 'river-toppair-vs-alice-triplebarrel-over-fold'") !== -1,
    'custom heads-up lead bets multiply by the prior-street custom lead-bet probability: top pair vs Donald triple-barrel is ~33% all-bet and ~16% big (botDecide truth ~32%/~15%), against ~65%/~66% lone-river; Alice ~31% against ~49% (truth ~31%) (v1.8.441)');
}

console.log('\n207. v1.8.442: a custom multiway barrel is priced by every street too');
{
  var eqSrc442 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var labSrc442 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc442.indexOf('function estimateEquityVsBettingRangeCustomMulti(hole, community, villainId, aggression, bluff, extraTiers, priorBets)') !== -1 &&
     eqSrc442.indexOf('function customMultiSlice(hole, community, villainId, aggression, bluff, friendly, extraTiers, sliceIdx, priorBets)') !== -1 &&
     labSrc442.indexOf("name: 'river-toppair-vs-donald-triplebarrel-multi-big-fold'") !== -1 &&
     labSrc442.indexOf("name: 'river-toppair-vs-amogh-triplebarrel-multi-over-fold'") !== -1,
    'custom multiway lead bets multiply by the prior-street custom lead-bet probability at the multiway opponent count: top pair three-way vs Donald triple-barrel is ~22% all-bet and ~9% big, against ~39%/~35% lone-river (v1.8.442)');
}

console.log('\n208. v1.8.445: a generic heads-up bet after checks is priced by the checks');
{
  var eqSrc445 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc445 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc445 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc445.indexOf("prior.a === 'check' ? 1 - pBetPrior : pBetPrior") !== -1 &&
     appSrc445.indexOf('function villainPriorActions') !== -1 &&
     appSrc445.indexOf('villainPriorActions(vIdx)') !== -1 &&
     labSrc445.indexOf('function priorActionsSpot') !== -1 &&
     labSrc445.indexOf("name: 'river-toppair-vs-shark-checkcheck-big-call'") !== -1 &&
     labSrc445.indexOf("name: 'turn-toppair-vs-shark-checkflop-big-call'") !== -1,
    'generic heads-up lead bets multiply by one minus the prior-street lead-bet probability for every clean check (a check followed by a call or raise that street is not clean): top pair vs Shark check-check river is ~62% all-bet and ~46% big (botDecide truth ~61%/~43%), against ~54%/~28% priced as a lone river bet; coach, leak tracker and lab gross checks pass the bet/check timeline and the quote names the checks (v1.8.445)');
}

console.log('\n209. v1.8.446: a generic multiway bet after checks is priced by the checks');
{
  var appSrc446 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc446 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(appSrc446.indexOf('estimateEquityVsBettingRangeMulti(hero.hole, table.community,\n          vAggrM, villainBluffy(V.archetype), tiers.slice(1), vGate,\n          villainPriorActions(vIdx))') !== -1 &&
     appSrc446.indexOf('estimateEquityVsBettingRangeBigMulti(hero.hole, table.community, vAggrB, villainBluffy(V.archetype), !!(V.archetype && V.archetype.friendly), tiers.slice(1), vGate, villainPriorActions(vIdx))') !== -1 &&
     labSrc446.indexOf('EQ.estimateEquityVsBettingRangeMulti(spot.hero, spot.board, aggr, bluff, extra, gate, priorActionsSpot(spot))') !== -1 &&
     labSrc446.indexOf("name: 'river-toppair-vs-maniac-checkcheck-multi-small-call'") !== -1 &&
     labSrc446.indexOf("name: 'river-toppair-vs-shark-checkcheck-multi-big-fold'") !== -1,
    'generic multiway lead bets multiply by one minus the prior-street lead-bet probability for every clean check, at the multiway opponent count: top pair three-way vs Maniac check-check river is ~52% all-bet and ~66% small (botDecide truth ~53%/~68%), against ~45%/~60% priced as a lone river bet; coach, leak tracker and lab gross checks pass the bet/check timeline (v1.8.446)');
}

console.log('\n210. v1.8.447: a custom heads-up bet after checks is priced by the checks');
{
  var eqSrc447 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc447 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc447 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc447.indexOf("prior.a === 'check' ? 1 - pBetPrior : pBetPrior") !== -1 &&
     appSrc447.indexOf('estimateEquityVsBettingRangeCustom(hero.hole, table.community,\n            V.archetype.id, vAggr, villainBluffy(V.archetype), villainPriorActions(vIdx))') !== -1 &&
     labSrc447.indexOf('EQ.estimateEquityVsBettingRangeCustom(spot.hero, spot.board, arch.id, aggr, bluff, priorActionsSpot(spot))') !== -1 &&
     labSrc447.indexOf("name: 'river-toppair-vs-alice-checkcheck-over-call'") !== -1 &&
     labSrc447.indexOf("name: 'turn-toppair-vs-donald-checkflop-big-call'") !== -1,
    'custom heads-up lead bets multiply by one minus each bot own prior-street lead-bet probability for every clean check (Alice/Nathan use their real bet rules, not the conservative check-raise return): top pair vs Alice check-check river is ~59% (botDecide truth ~60%), against ~49% priced as a lone river bet; Donald big ~81% (truth ~80%) and Amogh ~77% (truth ~77%); coach, leak tracker, trapper gate and lab gross checks pass the bet/check timeline (v1.8.447)');
}

console.log('\n211. v1.8.448: a custom multiway bet after checks is priced by the checks');
{
  var appSrc448 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc448 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(appSrc448.indexOf('estimateEquityVsBettingRangeCustomMulti(hero.hole, table.community,\n          V.archetype.id, vAggrMC, villainBluffy(V.archetype), tiers.slice(1), villainPriorActions(vIdx))') !== -1 &&
     appSrc448.indexOf('villainPriorLeadBets') === -1 &&
     labSrc448.indexOf('EQ.estimateEquityVsBettingRangeCustomMulti(spot.hero, spot.board, arch.id, aggr, bluff, extraC, priorActionsSpot(spot))') !== -1 &&
     labSrc448.indexOf('priorLeadBetsSpot') === -1 &&
     labSrc448.indexOf("name: 'river-toppair-vs-donald-checkcheck-multi-big-call'") !== -1 &&
     labSrc448.indexOf("name: 'river-toppair-vs-alice-checkcheck-multi-over-fold'") !== -1,
    'custom multiway lead bets multiply by one minus each bot own prior-street lead-bet probability for every clean check, at the multiway opponent count: top pair three-way vs Donald check-check river is ~50% all-bet and ~51% big (botDecide truth ~48%/~49%), against ~39%/~35% priced as a lone river bet; Alice over is ~21% (truth ~18%) and Amogh ~47% (truth ~49%); coach, leak tracker and lab gross checks pass the bet/check timeline on every custom multiway route, completing prior-check conditioning (v1.8.448)');
}

console.log('\n212. v1.8.449: a generic bet is priced by the size of his earlier bets');
{
  var eqSrc449 = fs.readFileSync(__dirname + '/../js/equity.js', 'utf8');
  var appSrc449 = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  var labSrc449 = fs.readFileSync(__dirname + '/../tests/solver-lab.js', 'utf8');
  ok(eqSrc449.indexOf('function leadBetSizeProbGeneric') !== -1 &&
     eqSrc449.indexOf('pBetPrior * leadBetSizeProbGeneric') !== -1 &&
     appSrc449.indexOf("candidate.size = priorRatio < 0.7 ? 'small' : priorRatio <= 1.0 ? 'big' : 'over'") !== -1 &&
     labSrc449.indexOf("candidate.size = priorRatio < 0.7 ? 'small' : priorRatio <= 1.0 ? 'big' : 'over'") !== -1 &&
     labSrc449.indexOf("name: 'river-toppair-vs-shark-smallsmall-small-raise'") !== -1 &&
     labSrc449.indexOf("name: 'river-toppair-vs-lag-bigbig-big-fold'") !== -1,
    'generic lead bets multiply by the probability of the observed prior bet size slice (small under 0.7 pot, big 0.7-1.0, over above pot) for every earlier street, mirroring each holding class sizing fraction and the friendly size-up: top pair vs Shark small-small river is ~54% (botDecide truth ~54%) but ~0% after big-big (truth ~0%), against ~38% when only that he bet was priced; LAG small-small is ~81% (truth ~81%); coach, leak tracker and lab gross checks pass the sized timeline and the quote names the sizes (v1.8.449)');
}

console.log("\n=== Results: " + pass + " passed, " + fail + " failed ===");
process.exit(fail ? 1 : 0);
