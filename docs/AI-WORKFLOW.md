# How AI-assisted development works on this repo

This project is deliberately built with AI agents — and deliberately built
so a hiring manager can see *how*. The workflow below is the actual practice
used for every release, not an aspiration.

## The setup

The repo ships executable guardrails, not vibes:

- **`AGENTS.md`** (30-second version) and **`CLAUDE.md`** (full guide) bound
  agent behavior: the layering rule (`cards → evaluator → equity → engine →
  bots` stay DOM-free), engine contracts (`table.legalActions()`,
  bet/raise `amount` is the total street target), and conventions (guarded
  `require` blocks, no emojis in code comments, and no comments at all in
  shipped `js/`/`css/`/`index.html` — test-enforced, with version history
  kept in `CHANGELOG.md` only).
- **Standing rules agents must follow:** `npm test` must pass before any
  push; every engine/bot/equity change ships with a targeted test; never
  `innerHTML` user-controlled strings without `UI.escapeHtml`; keep
  functions small, and ship no comments in `js/`/`css/`/`index.html`
  (test-enforced zero-comment rule — decision history lives in
  `CHANGELOG.md`).

## What agents may do

Implement, refactor, and draft docs **within a brief**: a bounded task with
the files, constraints, and acceptance criteria spelled out. Agents write
code, write tests, run the suite, and report diffs.

## What agents may never do

- **Push without authorization.** Two-tier model: (1) Ad-hoc agent work —
  every push to GitHub goes through an explicit human approval step; agents
  prepare commits, the human ships. (2) Daily improvement loop — operates
  under standing authorization from Kevin (2026-10-18) to push within its
  guardrails: full suite green, atomic version identity, every commit
  verified green, CI confirmed green post-push. Kevin reviews the report
  after each run; any push outside these guardrails needs explicit approval.
- **Invent metrics, dates, or events.** Test counts, version numbers, and
  incident details come from tool output or the changelog — never from
  plausible-sounding generation. (The changelog once carried an inflated
  fuzzer claim; it was corrected to the defensible figure rather than
  shipped.)
- **Reverse an ADR decision or change honest labeling.** The "offline bot
  AI, never ML" rule (ADR 0003) is a human decision; an agent doesn't get to
  rebrand it.

## Verification

Every agent change goes through the same gate: the full `npm test` suite
(46 suites, 6,000+ assertions) **plus human diff review** before commit. Agents have been
observed catching real bugs this way — e.g. a smoke-test ordering flake the
agent introduced was caught by the suite, diagnosed, and fixed with a
regression guard in the same session.

## Authorship

Architecture decisions stay human. ADRs (`docs/adr/`) record decisions the
human made; agents may draft the write-up but never invent or reverse the
decision itself. **Kevin Song owns every result** — the agents are leverage,
the judgment is his. That division of labor is the skill being demonstrated:
directing and verifying AI output the way a senior engineer directs a team.

## Loop operations

Moved from AGENTS.md in v1.8.235 — AGENTS.md is the 30-second version; this is the long-form home for loop operations and the lessons log. New lessons go here. One moved lesson (v1.8.193) still names AGENTS.md as the lessons home; that was true until this move.
- **Rollback procedure.** If a bad push reaches production: (1) Identify the
  last good commit SHA via the GitHub API. (2) Use `push.py` to push the good
  versions of the affected files (fetch them via the Contents API at the good
  SHA). (3) Bump to a new version (never reuse a version number) so
  cache-busters invalidate. (4) Verify live `version.txt` and CI green.
  For a full revert, Kevin can use GitHub's "Revert" button on the bad commit.
- `push.py` pushes via the GitHub API and never updates local git refs, so the local
  index is permanently stale: `git status` shows every API-pushed file as modified and
  `git diff origin/main` misreports untracked-but-identical files as deleted. Do NOT use
  local git to detect what changed — track changed files manually during the run and
  verify the push via the API response and the live `version.txt`.
- Service-worker rule (v1.8.107): the update check fetches `version.txt?v=<timestamp>`,
  so a SW must NOT treat `?v=` as an immutability signal — `version.txt` is network-first,
  versioned static assets are cache-first. `PS_VERSION` in `sw.js` joins the version-bump
  list (enforced by `tests/sw-test.js`), and the SW file must change every release or
  browsers will never pick up the new cache.
- `push.py` hardcodes `sys.path` to a template dir for `dynamic_credentials` that may not
  exist in the deployment; if it throws `ModuleNotFoundError`, retry with
  `PYTHONPATH=/opt/muse/skills/custom-connector-setup/bin`.
- Service-restart resilience (v1.8.109): a backgrounded `npm test` can be killed by a
  runtime service restart with no trace. Always redirect to a log file
  (`npm test > /tmp/npm-test-<ver>.log 2>&1; echo "NPM_EXIT:$?" >> log`) so the exit
  state survives; if the session disappears, re-run the full chain from scratch —
  never assume the partial run was green.
- Log persistence (v1.8.113): `/tmp` itself is wiped by a service restart, so a
  redirected log there vanishes too. Keep run logs under the repo
  (`hidden_files/*.log` — gitignored) instead of `/tmp`.
- Debloat-scan discipline (v1.8.109): naive dead-code scans lie. Verify each candidate
  with word-boundary grep across js/ tests/ index.html, including assignment usages
  (`onclick = fn`, `onEvent: fn`), string-concatenated class names
  (`'coach-recap-' + kind`), and named IIFEs (the name is only a stack-trace label).
- Docs-freshness gate (v1.8.109): `tests/docs-freshness-test.js` asserts README/ROADMAP
  suite counts match the `npm test` chain and README's `(vX.Y.Z)` matches package.json.
  Keep those numbers accurate — the test enforces it now.
- Real event dispatch in jsdom tests (v1.8.110): tests that depend on
  document-level capture/bubble listeners (e.g. online's `wireNavAway`) MUST use
  real `el.click()` dispatch — calling `el.onclick()` directly silently skips those
  listeners and can false-pass (a navigate-away check passed for the wrong reason
  until this was caught). Prefer `el.click()` everywhere in DOM tests.
- Every jsdom test must end with an explicit `process.exit(...)` (v1.8.110):
  jsdom leaves a `Socket` handle open even with zero clicks, so a test without an
  explicit exit hangs the runner instead of finishing. All existing tests do this;
  new ones must too.
- Detached runs cannot real-browser-repro localhost issues (v1.8.110):
  `browser.browse` rejects loopback addresses at the tool level, so a transient
  UI report can't be reproduced in a real browser from a scheduled run. Encode
  the reported symptom as a jsdom regression test instead — and verify the new
  test FAILS with the bug injected before shipping it.
- Probe-board fidelity (v1.8.114): when a headless probe measures "air" fold
  rates, verify the hero hand is truly air with NO draws before trusting the
  numbers — print `madeStrength`/`detectDraws` on the probe setup. Two probe
  bugs in one run: Qs on a Ks board is a flush draw, and a 4-card same-suit
  turn board gives the "air" hand a draw; both measured 0/40 folds and looked
  like a turn leak, but the bots were correctly continuing with draws. The
  v1.8.111/113 probe-fidelity rules extend to the board/hole-card construction.
- Verify-before-fixing cosmetic issues too (v1.8.114): nathan's "Never raises"
  tagline looked stale but measurement proved it honest (0/40 raises on every
  street, leading and facing). Don't "fix" profile text without measuring the
  actual behavior first — extends the v1.8.104 verify-open-issues rule to
  cosmetic changes.
- Phantom-stall probes (v1.8.118): a headless DOM probe reported a "stuck" game
  three times; all three were probe bugs. (1) `UI.clearLog()` wipes `#hand-log`
  on every hand start, so counting `Hand #` in the log can never exceed 1 —
  count completed hands via `#hand-info` instead. (2) The "You are felted!"
  rebuy modal is correct behavior, not a stall — handle it (click Rebuy) like
  the feature sweep does. (3) Bot think pacing (650-1400ms per action) plus
  coach Monte Carlo makes headless play look frozen on short horizons — run
  longer before concluding. Extends the v1.8.111/113/114 probe-fidelity rules:
  verify the probe's measurement method before concluding the app is broken.
- First-in rates are not game rates (v1.8.120): a probe measuring "VPIP"
  first-in facing only the blind reported 100% for six loose bots — but that
  does not contradict desc claims like "sees ~45% of flops", which describe
  real games with raises in front. When a profile claim names a game-wide
  rate, either simulate full games or assert on the narrower spot you actually
  measured (the new bot-identity test asserts first-in trash/aces tendencies,
  not overall VPIP). Do not "fix" a profile on a mismatched measurement.
- Bot-identity bands (v1.8.120): when asserting bot tendencies, classify bots
  into tendency groups first, measure each group's true rate over ~1000
  trials, then set bands many sigma away (measured clusters were 0% vs
  95-100%, bands at 20%/80%). Exempt genuine outliers explicitly (Station
  raises aces only ~24% — loose-passive calls them down) rather than
  widening the band for everyone.
- Unpushed-doc link rot (v1.8.123): README linked docs/competitive-analysis-2026-10-09.md while the file sat untracked locally for weeks — push.py only pushes listed files, so a linked doc is never shipped by merely existing. Guard: docs-freshness-test now asserts every README-linked docs/ file exists in the tree (fails in CI on a tree missing it). When adding a doc, list it in the push.
- CSS debloat verification (v1.8.118): when removing a superseded declaration,
  prove it dead by specificity — both rules must apply under identical
  conditions and the surviving rule must win on every property being removed.
  The v1.8.116 `overflow-y: auto` on `#online-view.online-scroll` died because
  the v1.8.117 `:has()` rule sets `overflow: visible` at higher specificity
  (3,2,0 vs 2,1,0) under the same `.online-scroll` condition.
- Backup-restore version trap (v1.8.156–157, 2026-11-03): restoring a
  file from a pre-bump backup silently reverts its version identity
  (APP_VERSION went back to 1.8.155 while version.txt said 1.8.156) —
  the v1.8.154 lesson in reverse. After ANY restore/copy from a
  backup, re-verify version identity (APP_VERSION vs version.txt)
  before testing or pushing. Prefer rebuilding the iteration's
  edits onto the current tree over wholesale file restores.
- push.py file-arg form (v1.8.156, 2026-11-03): each file arg must be
  `repo-path:local-path` (e.g. `js/app.js:js/app.js`); bare paths
  fail with ValueError. The loop body's shorthand omits the colons.
- push.py full invocation (v1.8.187, 2026-11-06): the four leading
  args are mandatory — `push.py <owner> <repo> <branch> <message>
  <repo-path:local-path> ...` (e.g. `push.py swimkevin poker-sparring
  main "v1.8.187: ..." "js/app.js:/home/hatch/workspace/poker-sparring/js/app.js"`).
  Calling it with only file pairs 404s on the refs lookup (the first
  pair is read as the owner) and nothing lands, so it is safe to
  retry with the full form. Retry with
  PYTHONPATH=/opt/muse/skills/custom-connector-setup/bin on
  ModuleNotFoundError. Double-check typed paths — a typo in a local
  path fails the whole push with FileNotFoundError before any commit.
- CI tests timing (2026-11-03): the tests workflow took up to ~20
  min to go green on some commits, longer than the ~10 min local
  suite. Do not conclude a run is dropped before ~20 min; re-check
  rather than retriggering.
- Eval tone is msg-internal stacking (v1.8.161, 2026-11-04): the
  v1.8.113 budget gate covered stage/multiway extras, but the
  value-bet message itself stacked why + vulnerability note +
  sizing math + tail past the eval's 500-char limit. The lab now
  has a `maxMsgLen` budget for leading spots; a value message
  must fit 400 chars so the full panel stays under 500.
- River commitment inversion (v1.8.162, 2026-11-04): SPR
  commitment is a multi-street concept — on the river there are
  no later streets, so a commit-shove only folds the worse hands
  the value bet targets. `sprVerdict`'s river commitAt of 1.5 was
  the trap; the shove branch now skips the river entirely.
- Hero-stack vs effective stack (v1.8.164, 2026-11-04): the
  tourney short-stack branch keyed on the effective stack, so a
  deep hero facing a short villain got shove-or-fold advice for
  hero's whole stack. Push/fold charts are hero-stack charts;
  key the branch on hero's stack. Hero-short behavior is
  unchanged (hero was the minimum there anyway).
- Pot-odds prize convention (v1.8.165, 2026-11-04): preflop
  quoted pot+toCall while postflop and the veto quote potTotal.
  One convention now: the prize is the pot before your call,
  matching Kevin's own "call 669 to win 1,556" framing. The lab
  gains its first preflop spot pinning the figure.
- Lab gross-check scope (2026-11-04): do NOT extend seeded
  gross checks to bypass/narrowed/air-cap spots — those decisions
  rest on non-range factors (overbet rule, narrowed-by-call,
  air cap) that an openTier sim misjudges and would false-fail.
  Gross checks belong only where the range sim is the decision
  basis.
- Probe hand-class fidelity (2026-11-04): a probe that calls AK
  on a Q-high board "top pair" is measuring air — verify every
  probe hand with `handClass` before trusting numbers (extends
  v1.8.114). Keep jsdom probes lean with an explicit
  `process.exit`: full verdict sweeps with equity sims take 10+
  minutes; the solver-lab harness is the fast path.
- Pin sizes from definitions, not intuition (2026-11-04): a
  river test first expected 50, but `boardTexture` correctly
  calls 5-7-9 wet (three ranks in a straight window), so the
  value bet is 67. Read the sizing function before pinning a
  size.
- Braced-block syntax (2026-11-04): converting a single-return
  `if` into a braced block needs the closing brace — run
  `node --check` after any structural edit before the test run.
- Leading bet amounts need a stack clamp too (v1.8.192, 2026-11-07): the
  facing branches all clamp raise sizes to `legal.maxRaiseTo`, but the
  leading branch computed fraction-of-pot bets with no clamp — trips at
  SPR 0.5 was advised a 1,340 bet from a 1,000 stack, and the three
  half-pot bets (semi-bluff, second pair, bluff) advised 1,500 from 1,000
  at SPR 0.33. Rule: every advised bet amount is clamped to the hero's
  stack, and when the clamped amount IS the whole stack the message says
  all-in, not a fraction-of-pot label. The v1.8.166 canRaise guard covers
  raises; this covers leading bets.
- Unguarded raise advice (v1.8.166, 2026-11-04): the eval
  flagged a preflop "raise" with canRaise false — a 10-chip hero
  told to steal-raise to 25. The steal and limpers branches
  never checked `legal.canRaise`, and the tourney shove branch
  told a short hero facing a shove to "shove" when only
  call/fold exist. Rule: every raise advice must be guarded by
  canRaise; when it is not available, premiums call it off and
  everything else folds. The 'open' branch is safe (toCall 0
  with posted blinds means canRaise is stack > 0), and all
  postflop raise lines already checked.
- Probe pot-odds need (2026-11-05): the correct need is
  `toCall / (potTotal + toCall)`, NOT `bet / (pot + bet)`.
  The engine convention is `t.pot` excludes current-street
  bets (they live in `player.bet`); `potTotal() = pot +
  sum(player bets)`. A probe that puts bets into `t.pot`
  double-counts the pot. Also `mkVerdict` returns
  `{advice, ...}` — the field is `advice`, not `action`.
- Probe reference noise (2026-11-05): a probe's SEEDED
  reference equity is itself one Monte Carlo draw. A flag
  near the threshold can be probe noise, not a coach bug:
  measure the call rate over repeated runs (3/20 calls at a
  2-point deficit = noise; 17/20 = systematic). Monte Carlo
  sims must match the asserted gap — the 3-bet equity gate
  needed 500 sims because 150-sim noise flipped borderline
  calls, and the implied-odds credit is calibrated for
  facing-opens, not 3-bets: it is halved for 3-bet pots
  (tighter range, lower SPR, more reverse implied odds).
- Branches that return before the equity (2026-11-05): the
  facing-open small-pair branch returned before `adjEq` was
  computed, so a small pair could never get an equity-based
  call. When adding an equity condition to a branch, verify
  the equity is computed BEFORE the branch, not after it.
- Edit-tool duplicate matches (2026-11-05): when old_text
  matches twice, the edit replaces the FIRST occurrence — a
  move-then-delete sequence clobbered the just-inserted block.
  Always include enough surrounding context to make the
  match unique.
- /tmp is wiped by restarts (2026-11-05): probe files in
  /tmp vanished mid-run. Keep run-critical probes under the
  repo (`hidden_files/`) or be ready to recreate them.
- CI tests timing (2026-11-05): the tests workflow took
  ~35 min on one commit (v1.8.167). Do not conclude a run is
  dropped before ~35 min; re-check rather than retriggering.
- Close-band lab spots flake on 150-sim noise (v1.8.176, 2026-11-06):
  open-55-ahead flipped about 1 run in 10 because 55's edge over the call
  threshold was ~1 sigma on 150 sims. Keep lab assertions at least 3 sigma
  from the close-band edge — e.g. kill the implied-odds credit with a
  shallow stack, as the bluff-3bet spot does at 10bb. Facing-open equity
  now uses 500 sims like the 3-bet branch, for the same reason.
- Service-restart loss, second sighting (v1.8.174, 2026-11-06): a restart
  killed the full suite mid-run with no trace; the log file showed the
  stall and the suite was re-run from scratch. If a backgrounded suite's
  log stops advancing and no process is alive, re-run — never trust the
  partial log as green.
- Jargon literals in coach copy (v1.8.175, 2026-11-06): the scenario test
  bans the literals '3-bet' and '4-bet' anywhere in app.js. A lesson that
  said "3-bet shoves" failed the build — say "re-raise shoves" instead.
- Push-list completeness, second sighting (v1.8.177/178, 2026-11-06): the
  177 push omitted js/app.js because its logic was unchanged — but the bump
  had touched its APP_VERSION, so live served 1.8.176 against version.txt
  1.8.177 and CI failed. The push list is ALWAYS the changed files PLUS
  all six bump-touched files (version.txt, app.js, package.json, sw.js,
  index.html, README.md), even on a test-only repair. Verify the list
  against the bump output file by file before pushing.
- Push-list check, automated (v1.8.179, 2026-11-06): the manual
  file-by-file check failed twice, so it is now a script —
  `node hidden_files/verify-push-list.js <x.y.z> <repo-path>...` checks
  version identity across all six bump files, requires all six in the
  push list, and diffs the working tree against the `origin/main` tip
  to catch any omitted changed file. It exits nonzero listing exactly
  what is missing. Run it before EVERY push.py call; a failed check
  blocks the push. Verified: passes a complete list, fails when
  js/app.js is omitted, fails on version drift.
- Facing-open sims to 5000 (v1.8.191-192, 2026-11-07): the facing-open branch
  has TWO nearby boundaries (the strong-call price and the in-position
  close-call lean 5 points below it), so 500-sim noise (~2 points) flipped
  the lean on borderline suited hands — T9s vs Alice's 6x open called 5/20
  identical runs. At 2000 sims it still flipped ~12% and at 5000 sims ~5%,
  because the spot sits ~1 point from the lean boundary — the honest-limit
  zone, where no sim count stabilizes it. Exception to the 500-sim rule,
  not a new rule: the other facing branches have a single boundary and
  stay at 500. Lesson: never gate a ~1-point-edge spot with a binary
  run-count test — v1.8.191's 20-run stability test (at most 2 calls in
  20) flaked on CI and locally at a ~8-14% rate, and failed the 191 CI
  run. Pin the sim count literally in the scenario test instead; measure
  flip rates with a probe, don't assert on them in the suite.
- Postflop facing sims (v1.8.179, 2026-11-06): the preflop branches moved
  to 500 sims in v1.8.176, but the postflop facing branch still ran 150 —
  and a probe caught the same flip: second pair vs a big bet quoted
  32–49% over 20 identical runs and flip-flopped call/fold 2/20. All
  three facing equity calls now run 500 sims (probe repeats 20/20 call).
  Rule: every equity estimate that feeds a call/fold boundary runs 500
  sims; 150 is only for report-only figures.
- Probe spots must carry the board (v1.8.179, 2026-11-06): a flip probe
  omitted `board` from its spots, so `t.community` was undefined and
  `handClass` threw on every run — all null advice, which looked like a
  coach failure. The earlier raise probe never caught it because preflop
  spots never touch the community. When a probe returns null advice,
  print `v.error` first and check the probe setup before concluding
  anything about the app (extends the v1.8.111/113 probe-fidelity rules).
- Out-of-position re-raise calls need a 10-point edge (v1.8.180,
  2026-11-06): the tier-2 and tier<=4 facing-re-raise branches required
  `inPos` for any equity-based call, so JJ vs a Maniac re-raise folded
  out of position at 74% equity vs a 31% price. Position is a discount
  on realized equity, not a veto: out of position the call now needs
  equity above need + 0.10. The set-mine escape stays
  position-independent (it never depended on position, only on the
  `inPos` gate around it). The lab harness now takes `spot.button`
  (default 0) so out-of-position spots can be pinned.
- Leak tracker prices the villain's range (v1.8.181, 2026-11-06):
  `detectLeak` used 120-sim random-hand equity for its bad-chase /
  weak-fold flags — the banned pattern, in the last place that still
  had it. Measured: J9 overcards calling Rock's big turn bet showed
  ~30% vs a random hand (no flag) but ~6% vs his strong range; second
  pair folding to Alice's small river bet showed ~62% vs a random hand
  (false weak-fold flag) but ~22% vs her tight range. The tracker now
  mirrors the coach's facing-branch tier logic (range from the hand
  timeline, 500 sims) with a 500-sim random fallback. Note the tier
  fallback is the villain's `openTier`, not `threeBetTier` — Rock opens
  tier 2, so the same fold against him IS a weak fold (39% vs 25%
  need); Alice opens tier 1 (22%). `detectLeak` is now exposed in
  `__coachTestHooks` so the flags are directly testable.
- Threshold audit: measure, then move (v1.8.182, 2026-11-06): a
  read-only audit replicated every rate/MC threshold's exact
  measurement and reported mean/sigma and the threshold's distance in
  sigma (bar: >=5 sigma = safe). Eleven sat below 5 sigma and were
  moved with their measured numbers in the CHANGELOG entry — e.g. the
  Alice 165 that replaced the flaking 170 was itself only 4.5 sigma on
  re-measurement (182.6 +/- 3.93), so it moved to 160 (5.8 sigma).
  Every moved threshold keeps a regression catch: the rock-JJ cap of
  40 still fails shark (86/200) and lag (94/200); the Amogh bands
  still exclude 0 and 60; the Alice 160 still fails if the facingBig
  bug returns (continuation collapses toward 0, big-bet control 9/200
  in the test). The audit report is saved at
  hidden_files/threshold-audit-report.md. Borderline-safe (>=5 sigma
  but close: AA equity, 72o-vs-tight gap, push/fold 72o margin,
  narrowed-range lab spot, Alice small value bets) were measured and
  left alone — watch them if they ever flake.
- Multiway facing sims to 500 (v1.8.183, 2026-11-06): the multiway
  diluted equity was the last facing-branch estimate still at 300 sims
  (everything else moved to 500 in v1.8.176/179), and it flaked the
  river-trap control on CI — the nut draw's diluted equity (31-40%)
  sat ~2 points above the 29% price, folding ~1 run in 20. The sims
  go to 500 and the control spot is re-margined to a 200 bet (22%
  price, 20/20 calls, equity 34-40%). Honest limit: a probe spot whose
  true edge is only ~1.5 points (second pair multiway vs a 100 bet)
  still flips ~25% of the time at 500 sims — no sim count fixes a
  1.5-point edge; the fix narrows noise for mid-edge spots and the
  CI failure itself was fixed by the spot margin, not the sims.
- Flagged-modes timeout is CI-only (v1.8.183, 2026-11-06): stage 2
  (one heads-up hand) took >120s on CI once while 23 local runs all
  finish in 22-25s. No stall reproduces: the equity paths are bounded
  (fixed iteration counts, no rejection sampling) and a leak flag only
  writes a log line, never a modal. The tick budget widens 300 to 600
  (240s) so a slow-but-progressing hand passes and a genuine stall
  still fails. The instrumented probe with per-tick logging is kept at
  hidden_files/flagged-probe.js for the next diagnosis if it recurs.
- Air pricing sims to 500 (v1.8.184, 2026-11-06): the air mixture
  (made-hands vs bluffs blend for no-pair hands) was the last facing
  estimate at 300 sims. Probe: AKo vs Nathan's 60-into-500 turn bet
  quoted 8-17% over 20 runs and flipped 11/9; at 500 sims it quotes
  10-14%. Same honest limit as v1.8.183: the spot's true edge is
  ~1 point, so it still flips — 500 sims narrows noise, it doesn't
  manufacture an edge. The 500-sim rule now covers every boundary
  equity estimate in the coach and leak tracker; 150/300 survive only
  for report-only figures.
- Grounding: plain language is test-enforced (v1.8.185, 2026-11-06):
  the jargon test only scanned coach-verdict literals and four exploit
  phrases, so jargon lived in the recap, exploit lines, bot descs, and
  tooltips uncaught. It now scans coach/recap phrases whole-file
  (case-sensitive on purpose — the code identifier countLimpers() must
  not trip the lowercase 'limpers' entry), bot taglines/descs
  whole-file, and the STAT_INFO tooltips (scoped — TAG is allowed in
  the glossary itself). All 14 archetypes have exploit lines; the dead
  grinder/bubble/swimkev keys are deleted. Watch the trap: the old
  §6 check looked for a 'swimkev:' exploit key, but swimkev's
  archetype id is lag — deleting the dead key required fixing the
  check to ['alice', 'rohan', 'lag']. The component test pins the
  glossary count (29 -> 37 when 8 terms were added) — update the pin
  when the glossary grows. README's "2,000+ assertions" verified
  against the 1.8.183 run: 5,188 passed, 0 failed (a lower bound —
  only suites printing "N passed" are counted).
- Mobile first-run (v1.8.186, 2026-11-06): the coach-intro "seen"
  flag was marked at the first hero action even on mobile, where the
  intro renders into a side panel the phone never shows. It is now
  gated on visibility — desktop marks seen at the first hero action
  (side panel visible), mobile only when the Coach panel is open or
  the player opens the Coach tab (UI.markCoachIntroSeen, exposed by
  app.js). A gold dot on the Coach tab signals new advice; coachTip
  adds it unless the coach panel is already open. Test with a
  matchMedia stub (jsdom's returns matches:false); the mobile
  scenario polls for the verdict replacing the intro so the
  "hero action happened" premise is proven, not assumed.
- CI diagnosis: ONE stable tool (v1.8.193, 2026-11-07): every CI
  failure in Nov spawned a brand-new one-off script (ci-logs.py,
  ci-logs2.py, ci-logs3.py, ci-steps.py, ci-checkruns.py,
  ci-annotations.py, ci-jobs.py) and every novel exec command
  triggered a FRESH permission card for Kevin — that is the prompt
  spam he reported ("keeps asking for permission to read daily
  improvement.txt": there is no such file; the cards were exec
  approvals for new CI-log scripts from the scheduled task).
  `hidden_files/ci-diagnose.py` is now the only CI tool, with
  subcommands check/jobs/steps/checks/logs; the loop must use ONLY
  it. HARD RULE: never write a new *.py/*.js investigation script
  per failure; never run a novel inline heredoc exec to fetch CI
  logs; reuse the stable helper or plain API calls with no new
  files. If the helper is broken, fix the helper itself. Two
  breakages found while consolidating: ci-annotations.py 404d —
  `/actions/jobs/{id}/checks` is not a real endpoint (check-runs
  live under `/commits/{sha}/check-runs`); and the logs endpoint
  does NOT always return a zip — it 302-redirects to a blob host
  and the body is sometimes a plain-text log, so assuming zip
  crashes the parse (and the auth header must be stripped on the
  redirect or the blob store 401s). The helper handles both
  formats and saves the raw bytes.
- NEVER read, open, or edit the cron definition (v1.8.193,
  2026-11-07): loop workers must never touch
  `~/workspace/cron.d/` or any cron definition file — the Phase 5
  "update THESE instructions" line kept sending workers to read
  the loop's own definition, which is the other suspect for the
  "read daily improvement" prompts (the cron file is literally
  named poker-coach-daily-improvement). Lessons go ONLY to
  `~/memory/YYYY-MM-DD.md` and repo AGENTS.md; the main agent
  applies cron-body edits. HARD RULE, no exceptions.
- Weak-fold flag is priced, not fixed (v1.8.193, 2026-11-07):
  the 1.8.189 CI failure was the Rock weak-fold test — measured
  88/100 flags at 500 sims because the fixed 0.35 line sat only
  1.47 sigma above the spot's true equity (0.379 +/- 0.020). The
  flag now fires when equity clears need + 0.10 (the same eq-vs-
  need math the coach uses everywhere; the old fixed line was the
  only place that didn't price the bet) and the leak-tracker's
  range estimate runs 2000 sims: Rock 100/100 flags, Alice 0/100,
  Maniac 100/100. The scenario test pins the rule literally
  (`eq > needFold + 0.10` present, `eq > 0.35` absent). The
  1.8.191 CI failure was the T9s run-count test (4/20 calls, same
  on CI and locally); the 1.8.192 worker already resolved it per
  the recorded lesson — run-count test removed, sim count pinned
  literally at 5000 in the scenario test (and the 1.8.192
  CHANGELOG entry does document the bump — the earlier claim that
  it was undocumented was wrong; the entry's second paragraph
  covers it). Note the 1.8.192 full-suite log is stale evidence:
  it was run before the test removal, so its T9s FAIL does not
  describe the shipped tree. Re-measured 2026-11-07: T9s calls
  3/200 verdicts at 5000 sims (p = 1.5%).
- Lean call needs a real bluffer (v1.8.194, 2026-11-08): the
  lean-call branch fired on a 'wide' range label OR high bluff
  frequency, but a wide range is not a bluffing range — the
  looseness is already priced into the call threshold (a 6-point
  discount), so the extra 10-point lean window double-counted it
  and the message ("bluffs a lot") was false for Rock (bluff
  0.02). The branch now requires bluffy > 0.5. The two probe
  spots (gutshot and ace-high into Rock's half-pot turn bet)
  fold at 14%/10% vs a 25% price.
- Tight-player pot-sized river bet (v1.8.195, 2026-11-08): the
  tier-3 range pool overstates equity vs a tight player's big
  bet (top pair quoted 59% vs Rock's pot range, true ~25%).
  The overbet guard now also folds one pair or less to a
  pot-sized ('large', 0.8-1.2x) river bet from a tight player.
  Scoped river-only and one-pair-or-less on purpose: an
  injection run with the guard turn-scoped failed the
  multiway top-pair call the lab pins, and trips still call
  (94%). The guard's refactor into `tightBigBet` broke the
  v1.8.140 scenario test's literal assertion — refactoring a
  guarded condition means updating the pattern assertion to
  the new shape, same intent (v1.8.198's draw-raise edit did
  the same to the v1.8.62 multiway assertion). The full suite
  catches both; that is the gate working.
- Squeeze sizing (v1.8.196, 2026-11-08): a value 3-bet with
  callers in front must add 1x the open per caller (AKs: 120
  with one caller, 90 without) — the same "plus 1x per
  limper" logic the iso-raise already uses. New helper
  `countCallersAfterOpen` mirrors `countLimpers` with the
  raised flag flipped.
- Trapper value raise (v1.8.197, 2026-11-08): the v1.8.146
  passive-trapper block assumes the trapper folds worse hands
  to a raise. Nathan is a station (stubborn 0.9), so a raise
  with a crushing hand is pure value — the block now lifts
  when the villain folds little (foldy <= 0.25) AND the
  coach equity crushes his range (adjEq >= 0.90), with its
  own "for value" message. Overpair at 82% still calls, so
  the v1.8.146 behavior is intact. Only Nathan qualifies as
  a passive trapper (Rohan bluffs 0.68).
- Profile rates are not in-hand rates (v1.8.198, 2026-11-08):
  Rock's generic foldy is 0.8 (1 - stubborn), but measured
  0/200 folds of top pair to a 3x raise after betting 3/4
  pot — the semi-bluff raise's fold equity was fiction, worth
  ~160 chips less than calling. The draw-raise branch now
  skips strong/polarized ranges. Measure the fold rate in the
  actual spot before trusting a semi-bluff; the probe is kept
  at hidden_files/rock-fold-probe.js. Injection-check
  discipline: a sed pattern spanning two lines silently
  no-ops — verify the injected tree actually fails the lab
  before trusting the check.
- Stale backlog verified 2026-11-08: the river veto IS
  multiway-diluted already (estimateEquityVsMadePoolMulti,
  shipped v1.8.156-160) and facing-raise advice DOES state
  explicit sizes in every main message (only lesson lines
  state bare multiples) — both backlog items are closed,
  not open.
- Probe-board fidelity (2026-11-08): exact made-pool equity
  for trip Queens on an unpaired board is only 0.43 — the 16
  straight combos dominate the made pool. The made pool
  conditions on "villain has trips+", which understates a hand
  that beats the villain's whole betting range (mostly
  one-pair hands). Use the coach's own adjEq vs the full
  range for "crushes the range" gates, not the made pool
  alone.
- Callers ahead are a range, not random hands (v1.8.199,
  2026-11-09): the multiway dilution modeled every non-bettor
  as a random hand (tier 0), but a player who called the bet
  has a calling range — second pair vs Rock's 400 + caller
  quoted 32% (true 19%), weak pair 24% (true 18%). Callers
  ahead now get tier 3 in the dilution; players who have not
  acted stay tier 0. The +0.05 call-ahead threshold bump stays
  (it prices the players still to act behind, not the caller).
  The lab's gross check mirrors the coach: tier 3 for callers
  ahead, and its pot includes their bets (runSpot now applies
  current-street calls to the table, so potTotal is right).
  Lab-spot margin rule, re-learned: the turn weak-pair spot
  flipped 1/40 runs (quoted equity 1.6 points under the
  strong-call bar) — moving it to the river, where the
  under-bluffed prior adds 3 points, took it to 0/40. A river
  card that pairs the hero (the first river 9 made two pair
  and quoted 87%) breaks the spot — verify the hand class
  after any board change, same as the v1.8.114 probe-board
  rule.
- The leak tracker prices the same hand the same way
  (v1.8.200, 2026-11-09): detectLeak used heads-up range
  equity even multiway, so it flagged correct multiway folds
  as weak folds (weak pair vs LAG 250 + caller: 55% heads-up
  vs 25% multiway truth, line 30%). It now dilutes with the
  same caller-ahead tier-3 model as the coach. The bad-chase
  flag gets the same dilution for free (more flags multiway,
  the correct direction). Injection-check discipline: the new
  multiway test was verified to fail with the dilution
  disabled (85 passed, 1 failed) before shipping.
- Reshoves are priced, not charted (v1.8.201, 2026-11-09):
  the short-stack branch reshoved tier 2-3 hands over ANY
  open at <=12bb, never looking at the opener — AJ/AQ/JJ/TT
  over Rock's open are all losing (32/38/46/39% vs a 47%
  break-even, no fold equity since Rock calls every reshove).
  Tier 2-3 hands now need equity above the no-fold-equity
  break-even + 0.03 (5000 sims), priced against the open tier
  for a normal open and the 3-bet tier for a big open or a
  re-raise. Tier 1 stays auto-shove; AKs shoves, AKo folds
  (47% vs a 49.5% bar — exactly break-even is a fold). The
  AKo lab spot caught a tier mistake: AKo is tier 2, not
  tier 1 (only AKs is tier 1) — the first version of the spot
  expected a shove and failed, which is the lab working.
- Preflop facing-open dilution (v1.8.202, 2026-11-09): the
  v1.8.199 fix was postflop-only — preflop, a facing-open
  call was priced heads-up with only a flat +0.04 threshold
  bump. ATo vs Rock + 2 callers quoted 28% and called (true
  15%, EV about -10); KQo the same (25% vs 17%). The call
  now prices equity multiway against the opener plus tier 4
  per caller (5000 sims); the +0.04 bump stays because it
  prices players still to act behind, not the callers in.
  The lab's gross check mirrors it (tier 4 per caller in
  the facing-preflop branch). Same-bug-three-places lesson:
  postflop dilution, the leak tracker, and preflop
  facing-open each priced one opponent and patched the rest
  with a constant — a constant cannot replace equity.
- A trait is not a prediction (v1.8.203, 2026-11-09): the
  suited-ace bluff 3-bet fired on villainFoldy > 0.5, but
  foldiness does not predict folding to a small 3-bet —
  Rock folds 0/1200 across his opening range deep (and LAG
  and Pro 0/200 each), because the call is cheap and the
  whole range is priced in; EV about -52 chips vs Rock.
  The branch now needs two gates that DO predict folds in
  the engine: opener wide (openTier >= 4) AND the raise
  pressures the stack (call cost >= 12% of villain total —
  the engine's expensive-call line). Shallow, Maniac's 72o
  folds 197/200 and LAG folds 15-21% of weak hands. The old
  lab spot pinning the bug was renamed to a fold (hero
  stack 100, so no implied-odds credit muddies the pin —
  A5s vs Rock deep sits 1 point from the call bar); the new
  Maniac-shallow spot pins the raise. Message updated:
  "folds too much" was false; the new wording names the
  mechanism.
- A small bet after shown strength is not a weak bet
  (v1.8.205, 2026-11-10): the small-bet raise branch read
  every small bet as a marginal hand begging for a cheap
  showdown — even after the villain bet 3/4 pot on the
  flop, so the verdict contradicted its own range read in
  one message. Measured: Rock folds 0/200 to the raise
  with every pair (AQ, KQ, QJ, Q9, sets, middle pair) and
  only folds pure air — the raise never "takes it away"
  from a hand that matters, and his opening range on that
  board is overpairs, better-kicker top pair, and sets.
  New `villainShowedStrength` timeline scan: a 0.7x-pot or
  bigger bet on an earlier street, or a preflop raise from
  a tight player, counts as shown strength and the raise
  branch skips it (falls to the equity call). Scoped: the
  capped-range raise still fires, a wide player's preflop
  raise does not count as strength (LAG still gets
  raised), and the never-raising trappers keep their value
  raise. Probe kept at hidden_files/rock-smallbet-fold-
  probe.js. Lesson: read the whole hand, not the last bet.
- One weak range in front is a raise, not a fold
  (v1.8.206, 2026-11-10): the tier-3 isolate branch fired
  only in position, so AQo folded in middle position vs a
  single player who just called — while 2+ limpers in the
  same seat already raised through the late/middle branch.
  The branch now also fires against exactly one limper
  (`inPos || countLimpers() === 1`), with its own message
  (no false "you have position"). Position against the
  button is not position against the limper.
- Stack-depth gates do not price all-ins (v1.8.207,
  2026-11-10): facing an all-in re-raise, tier 2-4 hands
  folded on the 40bb effective-stack gate — an all-in
  villain has no stack, so the gate read zero. JJ folded
  to a Maniac shove at 72% equity vs a 50% price, AQs at
  64%. A guard between the premium and tier-2 branches now
  prices it on raw equity when no raise is left
  (`!legal.canRaise`, tier 2-4, not a small pair): call iff
  eq3 > need3. Raw equity on purpose — implied-odds credit
  and reverse-implied debit are postflop concepts, and the
  second-re-raise branch prices its all-ins the same way.
  Small pairs keep their own branch (equity fallback
  already prices all-ins). Same hole class as v1.8.188,
  one raise earlier.
- A raise to your whole stack is an all-in (v1.8.208,
  2026-11-10): the facing-raise branches (nuts, draw,
  small bet) labeled a whole-stack raise "~3× their bet"
  — the nuts with 1,200 facing a 400 bet, the draw raise
  of 900 from 900. The leading bets got this fix in
  v1.8.192; the facing branches never did. Each now checks
  `raiseTo >= legal.maxRaiseTo` and says all-in with the
  amount in the same "to ~X" shape, so the lab's size
  check still parses it.
- Push-path typo is a safe retry (v1.8.208, 2026-11-10):
  a typo in the local-path half of a push.py pair
  (`poker-sparsing`) fails the whole push with
  FileNotFoundError BEFORE any commit lands, so correcting
  the path and retrying is safe. But
  verify-push-list.js only checks the repo-path half of
  each pair and version identity — it cannot catch a
  local-path typo. Double-check the typed local paths.
- Service-restart loss, third sighting (v1.8.208,
  2026-11-10): a runtime restart killed the full suite
  mid-run at the unit-test soak stage with no exit line
  and no live process; the hidden_files log showed the
  stall and the suite was re-run from scratch (green).
  Same as v1.8.174 — the log-file discipline is what
  makes the loss visible instead of silent.
- First-in is a mixed strategy, not auto-call (v1.8.209,
  2026-11-11): five bots played 100% of hands first-in
  (cheap-call branch aggression>=0.8 widened to tier 6
  plus the callTier+1 limp branch). Top-tier hands now
  raise with prob 0.55 (tier 5) / 0.30 (tier 6) instead
  of always; limping is a probability band by tier/limp/
  position. Measured N=2000/bot: lag 100 to 43.1% VPIP,
  station 100 to 50.1%, maniac PFR 95.2 to 65.2%.
  Ordering rock < shark < lag < station < maniac now
  holds (7.3 < 25.8 < 43.1 < 50.1 < 70.5).
- Facing raises are priced, not called on tier alone
  (v1.8.209, 2026-11-11): stackDiscount let deep
  stacks call anything (+3 tiers; friendly x1.8
  multiplier pushed the facing-big branch over
  threshold) — donald called Q9s/A2o vs 3x ~98%,
  alice A5s 98.3%; lag auto-called 80% of ANY raise
  with tier>=3 (AQo vs 7x 91%). The discount is now
  capped to pairs/suited, tier<=callLine+1, need<0.42,
  60% prob; lag's auto-call is gated to raises <7x;
  3-bet probability is tier-scaled.
- Postflop leading is a hand-class mixed strategy
  (v1.8.209, 2026-11-11): everyone bet 100% with
  top/second/weak pair when checked to at one fixed
  size per bot; nut flush draws semi-bluffed 91-100%;
  Rohan never led anything (monsterThrough 0.78 vs set
  strength 0.66). Now monsters bet big, medium pairs
  ~45-70%, draws semi-bluff ~25-60%, air bluffs at a
  HU-scaled rate; sizes jitter +/-15%. Rohan
  monsterThrough 0.78 to 0.60 at 0.7 prob (sets lead
  ~64-70%); Nathan still traps at 0%.
- Amogh shove discipline (v1.8.209, 2026-11-11): Amogh
  shoved AA 95% facing a 3x open, 100% first-in (a
  100bb shove vs a 3bb open). Premiums now shove 55%
  (else a normal 2.5x raise, never flat/fold) and draws
  check 35%; desc updated ("sometimes shoves").
- Station-air band sat ~1 sigma from the truth
  (v1.8.209, 2026-11-11): the fold-realism threshold
  flaked because the true fold rate is 29.3% and the
  old band sat ~1 sigma away. Moved to N=200/folds<=90
  (~4.9 sigma). Measure first, bands many sigma away
  (the v1.8.120 rule, re-learned).
- /tmp does not survive restarts (v1.8.209, 2026-11-11):
  a restart wiped a whole workstream's working copy,
  probes, and patch mid-session; the fix was re-applied
  from a recorded edit list (~/workspace/ws3-reapply.py).
  Save patches and re-apply scripts under ~/workspace,
  never only /tmp.
- An uncalled take-back is not a win (v1.8.210,
  2026-11-11, Kevin iPhone "2 people won"): hero bets
  600 with QQ, a short villain is all-in for 100 with
  AA and wins the only contested pot (200); hero's 500
  overbet returns uncalled. The engine is correct — one
  contested winner plus one uncalled entry — but the
  banner read "Alice & You take 700". `onHandEnd`
  built winnerIdx as the union over ALL e.winners
  entries including uncalled take-backs, the one place
  that didn't apply the uncalled filter everything else
  already uses. That list feeds the banner title, the
  gold seat rings, and the tilt wonSet. Fix: skip
  w.uncalled when building winnerIdx (fallback to the
  full union only if no pot was contested, so the title
  can never render empty); title amount is the sum of
  contested pots, not e.pot. Soak rate ~1% of showdowns.
  Bonus: engine _showdown refund entries carried
  potIndex 0 (inner forEach param shadowed the pot
  index) — renamed pi to idx.
- Rohan aggression threshold re-measured (v1.8.210,
  2026-11-11): the v1.8.209 bot retune moved Rohan's
  true aggression 3.9% to ~6.8% (sets now lead), so
  the 8% bar sat ~2 sigma above the mean and flaked
  (81/1003 = 8.07%). Measured 10x60-hand runs: mean
  6.76% sd 0.57%; 600-hand run 6.35% (621/9780). Bar
  moved to 10% (mean + 5 sigma ~ 9.6%). Same v1.8.182
  discipline: measure first, threshold >=5 sigma above
  the true rate — a bot retune moves test thresholds
  too, so re-measure the pinned rates after any
  retune.
- Revert the v1.8.211 layout (v1.8.212, 2026-11-11, Kevin
  iPhone "looks worse"): the in-flow hero bar shrank the felt
  and the seat ring percentages assume a near-full-height
  felt, so the seats bunched at the top with a huge empty
  green below and the pot pill overlapping Rohan's seat.
  Restored the v1.8.210 layout exactly (fixed hero bar,
  visible topbar, 200px reserve, original folded-card
  dimming). The v1.8.209 bot retune and v1.8.210
  two-winners fix are untouched. KEPT from 211: the
  fold-realism top-pair bar >=29 (test calibration for
  the 209 retune, not visual — reverting it reintroduces
  the station 33/40 flake). Correction to this entry's
  first draft: the 211 diagnosis of the dead 200px reserve
  was RIGHT — the `#screen-table { padding: 0.5rem; }`
  shorthand (later 900px block) resets padding-bottom to
  8px, so the felt runs ~200px too tall and the bottom
  seats sit at the panel edge. Restoring the reserve is
  still NOT the fix: it would shrink the felt and bunch
  the ring (the 211 look). The card fix ships separately
  in v1.8.213 as a seat nudge instead. Revert mechanics:
  restore the good-SHA files via git archive, bump to a
  NEW version, and delete a release-only test file with
  github-delete.py AFTER the push — push.py cannot
  delete, and deleting locally first makes
  verify-push-list.js fail (it diffs against the tip
  and demands the deleted file in the push list).
- Bottom-seat cards clear the panel with a seat nudge,
  not a reserve restore (v1.8.213, 2026-11-11, Kevin
  iPhone on the restored 210 layout): measured on the
  screenshot, the bottom-ring cards' centers sit at ~464
  CSS px against the panel top at ~474, so the bottom
  ~30% of each 48px card is covered. Root cause is the
  dead 200px reserve — the `#screen-table { padding:
  0.5rem; }` shorthand (later 900px block) resets
  padding-bottom to 8px, so the felt runs ~200px too
  tall. Restoring the reserve is the WRONG fix: it
  shrinks the felt and bunches the ring (the 211 look
  Kevin rejected). The fix moves only the two
  bottom-ring seats up in mobilePos (y 45 -> 40, ~40px
  on a phone felt) and raises folded/dimmed opacity on
  mobile only (0.75 / 0.55, from the 0.45 x 0.35 double
  -dim). Test-first: the new component assertions fail
  exactly 4 checks on the unfixed tree (2 seat
  positions, 2 mobile opacities) and pass after. Lesson:
  when a layout reserve is dead, restoring it changes
  every percentage that assumed the tall container —
  move the content instead. Also: a grep for a
  single-line pattern misses multi-line CSS blocks —
  the shorthand that kills the reserve was found by
  reading the block, not by grepping `padding-bottom`.
- Emergency rollback to the device-proven version
  (v1.8.214, 2026-11-12): Kevin reported the app stuck
  on dark mode and not dealing after the 212/213
  revert. Diagnosis found no code break: live files
  byte-match the tip, version identity exact, livetest
  10/10, full suite 0 FAIL lines, the 212 revert
  restored 210's code files exactly, and 213 changed
  only 4 lines. The symptoms match a phone still
  rendering stale 211 assets exactly — 211 hides the
  topbar, which holds the theme toggle, so that page
  has no way out of dark mode. Rollback target is the
  last version Kevin himself verified on his phone
  (1.8.208, Nov 11 showdown played through), NOT the
  last version that looks right on paper (210 was
  never played on-device). The 209 bot retune and 210
  two-winners fix ride out temporarily and return in
  small verified steps once 214 is confirmed on the
  phone. Two mechanics learned: (1) never blanket-sed
  a version string across the repo — `sed s/1.8.208/
  1.8.214/g` rewrote historical references in
  AGENTS.md, CHANGELOG.md, and a test comment; bump
  version strings only in the six bump files, and
  check the rest by hand. (2) A backgrounded suite
  can die with the wrapper shell before the NPM_EXIT
  echo (service-restart pattern, fourth sighting) —
  the stage evidence (every suite printing pass, 0
  FAIL lines, final stage re-run directly exiting 0)
  still stands, but the exit code must be re-captured
  by re-running; never report a suite green on stage
  output alone without saying the exit capture was
  lost.
- Card fix re-applied on the rollback (v1.8.215,
  2026-11-12): the v1.8.213 seat nudge + mobile
  opacity fix, re-applied unchanged onto the v1.8.214
  (v1.8.208) tree — two seat lines, two CSS lines,
  the same 9 component assertions (header re-pointed
  at 215/208). The fix is layout-independent of the
  209/210 changes, so it ports cleanly; the test
  pins the fixed hero bar against the 211 in-flow
  regression on the 208 layout too.
- Phone ring re-spaced on a true ellipse (v1.8.216,
  2026-11-12, round 1 of the mobile polish): the
  old hand-placed mobilePos bunched the left/right
  pairs (Alice-Donald -14px, board-Alice -27px,
  adjacent gaps -14..+41px). The ring is now an
  even ellipse (ax 36.5, ay 22, centre 30%) in
  `seatPos` only — no CSS, no hero-bar move, no
  211 change. Two model corrections made the fix
  possible: mobile seats are 72px wide (max-width
  72px, border-box, final 900px block), NOT 102px,
  and community cards are 38x54 (final cascade),
  NOT 44x62 — the earlier "impossible at 390px"
  conclusion was an artifact of the wrong sizes.
  A CSS file with a dozen competing same-specificity
  900px blocks must be read last-rule-wins: the
  live value is the LAST block's, and the hero
  cards measuring exactly 36x50 on the screenshot
  proves the cascade reading (that is the final
  block's value). The geometry harness is
  `tests/seat-ring-geometry-test.js` (39 suites):
  felt vw-29 x vh-211, seat 74x96 (showdown-tall,
  the binding state), board (50%, 32%), panel top
  vh-502 — it fails 13 checks on the unfixed tree.
  The old `tests/test.js` seat check assumed a
  440px-tall phone felt; the live felt is ~745px
  (the dead 200px reserve), so it is re-calibrated
  to 411x745. Pixel-component screenshot analysis
  is unreliable at 3x downsample (JPEG + text
  blending merges seats into the felt gradient and
  splits them at glyphs) — use it only for coarse
  anchors (felt top/height, pot centre, panel top)
  and trust the cascade + the analytic harness for
  sizes. Short-screen limits, pinned in the test:
  390x844 has the river community touching
  Donald/Nathan ~10px and the hero 35px under the
  panel; 375x812 a 2px pair corner touch, hero
  51px under; 375x667 is out of scope (visible
  felt ~165px, no ring fits under a 224px action
  bar — the hero bar still carries the hero, so
  play is unaffected). Round 2 is the short-screen
  panel boundary (compact the hero bar under 900px
  height) + folded-seat label contrast in light
  theme.
- Short-screen hero-bar compaction (v1.8.217, 2026-11-12, round 2 of the
  mobile polish): under 900px height the bar compacts (one-row controls at
  22% each, hero cards 32x44, hero-meta on one line, tighter padding;
  panel top vh-316 -> vh-257) and the community cards shrink 38x54 ->
  32x46, clearing the hero at 390x844 (+24px, was -35px) and 375x812
  (+9px, was -51px) and the board-Donald touch (+5px at 390, was -10px;
  375 a 0.7px corner graze, was -16px). The geometry suite reads the CSS
  for the compaction block and only models the compact panel when it is
  present, so it fails 4 checks on the pre-fix tree; the community row's
  top edge is fixed by the pot (boardTop+39), the shrink eats from the
  bottom edge only. Two planned levers were killed by measurement: the
  turn-status is ALREADY display:none on mobile (line ~1565), so hiding
  it saves nothing, and moving the board 32% -> 30% pushes the pot 4px
  into swimkev's seat at 390px, so the board stays at 32%. The mobile
  bet label needed no fix either: it is already hardcoded bright blue
  (#7db8ff) — only the light-theme stack colour (dark gold #8a6d1f on the
  dark seat) and the folded opacity (0.85, light theme, mobile only)
  were real. Edit-tool lesson, second sighting: an old_text that ends
  mid-branch leaves the original branch body behind and duplicates it —
  include the whole branch (or the whole function) in the match, and run
  node --check after any structural test edit before the suite.
- Position is measured over live players only (v1.8.220, 2026-11-12):
  `positionScore` built its acting order over every seat including
  players who had already folded — with the villain on the button and
  six folded, a late-seat hero scored 0.8 ("in position") while acting
  first, so the coach advised as if the hero had position in a common
  heads-up-after-folds spot. It now skips folded players alongside
  sitting-out ones. Found because lab spots that should have pinned an
  out-of-position check all advised "bet" pre-fix; the Lag control
  failing pre-fix was the injection evidence, and the mid-fix lab run
  (position fix alone: Lag passes, Station/Nathan fail "check") proved
  the causal chain before the thin-value fix landed.
- Paired probes remove re-sampling noise (v1.8.219, 2026-11-12): the
  first unpaired EV probe said Station 1.0x was WORSE than 0.75x (-33)
  — re-sampling noise; the paired design (same 1,000 hands at every
  size) said +33. Same-hands-at-every-size is the design for size
  comparisons. Tie EV must be size-correct: a called tie splits the
  (500+S) pot, net (500-S)/2 — the first probe hardcoded +250 (tie
  counts were tiny, conclusions stood, but the formula is fixed in the
  paired probes).
- Bluff sizing vs overfolders is already optimal (v1.8.220 negative,
  2026-11-12): a 1/2-pot bluff folds ~40% vs rock/lag/maniac, 1/3-pot
  only ~13-22%, 2/3-pot the same ~40% at higher cost and far more
  raises. No change; the probe is kept at
  hidden_files/bluff-size-probe-219.js.
- Literal source assertions break on refactors (v1.8.221, 2026-11-12):
  the v1.8.208 scenario test pins the all-in nut-raise message as a
  source literal ("about 3x their bet"); the variable multiplier broke
  it (first suite run 207 passed, 1 failed). Update the assertion to
  the new shape, same intent — the v1.8.195 lesson, re-learned.
- Shell-precedence trap, re-learned twice (2026-11-12): `cd X &&
  (cmd) &` backgrounds the ENTIRE `cd && (...)` list, so the foreground
  shell never changes directory and a later relative-path command fails
  with "no such file". Use absolute paths in status checks; never chain
  a backgrounded command with a foreground one in the same exec.
- ci-diagnose `check` can omit the pages run (v1.8.219, 2026-11-12):
  for c0c7ff69 it listed only the tests run even though the deploy had
  happened (live version.txt and app.js both served 219). Verify the
  deploy from the live files, not only from the run list.
- Solver-lab 3-failure baseline was flake, not a bug (2026-11-12):
  the fresh-eyes coordinator's lab run on the 1.8.218 tree showed 98
  spots, 3 failures — Monte Carlo flake on close spots (runs 2-4:
  98/98 pass) plus mid-iteration state (spots added before their fix).
  All five of the day's lab runs on stable trees passed (95, 98, 101,
  104, 104 spots, 0 failures each, EV loss 0).
- Push/fold prize caps at the matched call (v1.8.224, 2026-11-12): the
  drill priced a call against the shover's FULL stack — a 30bb shove vs
  a 10bb hero quoted a 41.5bb prize (need 24%) when the unmatched 20bb
  returns and the true prize is 21.5bb (need 46.5%). Rule: the prize is
  the pot plus the matched call from each side; an all-in shove's excess
  is not money you can win. The tier-6 range label was '?' (Maniac) —
  tier labels are cumulative shares, and the Maniac's own desc says
  ~65%.
- Card-count street mapping is not arithmetic (v1.8.225, 2026-11-12):
  history labeled the street as `['preflop','flop','turn','river']
  [Math.floor(board / 2)]`, so a 5-card board read "saw turn" — the
  counts 0/3/4/5 do not divide evenly into the four streets. Map the
  count explicitly (0 preflop, 3 flop, 4 turn, 5 river) instead of
  deriving the street from a formula.
- Scope CSS flattening rules to the class they mean (v1.8.226,
  2026-11-12): `.bet-panel button` flattened EVERY panel button —
  including gold Confirm — because the rule was written for the
  quick-chip buttons but addressed the container. A flattening rule
  with `!important` must name the exact class (`.bet-panel
  .chip-btn`); a container-wide selector silently swallows later
  primary/ghost styles. The same release caught light theme drifting
  the winner ring gold→green and folded seats at 0.85 (barely
  distinguishable) — pin the intended values in the component suite
  or a later release re-drifts them.
- Coach copy must not state what it cannot know (v1.8.232,
  2026-11-13): the river veto claimed the river "completes the hands
  he called with" on blank rivers; the board-play fold hardcoded
  "a Queen or a Seven" for every board; the semi-bluff quoted the
  pure-bluff break-even for a hand with ~35% equity when called.
  Each was a plausible-sounding sentence that was false in the
  general case. When a claim depends on the specific cards, compute
  it from the board (paired ranks) or drop it — never hardcode a
  rank, a card, or a number the situation does not guarantee.
- One visible label per screen (v1.8.233, 2026-11-13): the hand log
  was Hands / History / Hand history / Recent hands across five
  places. A disabled button with no reason is the same class of bug
  as a wrong label: the online lobby's Start button now says why it
  is disabled. When renaming, grep the whole tree for every variant
  — the modal title and the tab aria-label were two more instances
  the first pass missed.
- Count assertions from per-suite finals, not from the log's progress
  lines (v1.8.234, 2026-11-13): the component suite prints its
  running total 11 times per run, so summing every "N passed" line
  in the log overcounts by ~1,800. The honest total is the sum of
  each suite's FINAL count (4,114 in the v1.8.233 run, before the
  suites that print no count) — so README says "4,000+", not the
  "5,000+" a naive sum suggests. Same rule as the docs' own warning:
  exact numbers rot; floors survive.
- Flag-gated UI hides in HTML, not in JS (v1.8.234, 2026-11-13):
  the Heads-Up and Push/Fold mode cards rendered and were then
  hidden by JS — a flash of shipped-but-hidden UI. Put `hidden` on
  the element and let JS un-hide it when the flag is on. Check the
  CSS first: an author `display` rule beats the `hidden`
  attribute, so this only works when the class sets no display.
- Real nuts need a board check, not a category (v1.8.227, 2026-11-13):
  any straight-plus hand was 'the nuts', so a Ten-high straight on a
  three-flush board got the near-nuts lesson and the river-veto exemption
  and was shoved into a trapper's big bet. `isCurrentNuts` decides from
  the board (flush possible, board paired, a higher straight/flush/full
  house/quads/straight-flush still makeable, counting the cards left in
  the deck); anything straight-plus that fails it is 'madehand'. The
  quads check must count what the board rank still needs: board trips
  need 1 more card, not 2 (the first draft missed it and the full suite
  caught it). Near-nut full houses that lose only to a one-combination
  quad now call on veto math instead of raising in trapper spots — the
  trade-off is documented, not hidden.
- A recap grades the decision, not the result (v1.8.228, 2026-11-13):
  praising a win after the coach was ignored ("Your play got through")
  teaches the wrong thing — the win is luck, the leak is the lesson.
  When a strong decision was disobeyed, the recap names the ignored
  advice and says nothing about the win; praise survives only when the
  coach was followed or no strong decision was recorded.
- Measure the turn before extending a river rule to it (v1.8.229,
  2026-11-13): second pair vs a station bets the turn (+76/+73 over
  2000 seeded runouts) — but only with the river bet included in the
  model, since that is what the coach actually does there. A
  checked-through river understates both lines out of position. The
  leak tracker mirrors every coach extension in the same release, or
  coach and tracker disagree about the same spot.
- Gross checks belong only where the range sim decides (v1.8.230,
  2026-11-13): measure the seeded equity BEFORE adding a grossCheck
  flag. The top-pair fold vs Rock's pot bet measured 62.8% seeded eq
  against a 33.3% price — the check would false-fail a correct fold,
  because the open range cannot price a tight player's pot bet (that is
  why the tight-player guard exists). Bypass, narrowed-range, air-cap,
  veto, and trapper spots are excluded for the same reason: their
  decisions rest on non-range factors the open-range sim cannot see.
  The seeded sim is deterministic (seeded by spot name), so a passing
  gross check cannot flake.
- A range note describes the bet-size range, not the profile
  (v1.8.230, 2026-11-13): a medium bet from Rock was labeled 'wide'
  and the note claimed he "plays a wide range... some air are all in
  there" in the same verdict as "only plays monsters". Qualify the note
  by tightness when the two conflict.
- A tracker rule must mirror the coach branch exactly (v1.8.231,
  2026-11-13): the missed semi-bluff flag fires only on draw-strong
  (flush + straight draw), heads-up, villain folds (>= 0.25) — the
  coach's own gates. A plain draw is only marginal advice, so it is
  not flagged; a Station or a multiway pot is not flagged either.
  Measured first: the semi-bluff is worth ~180 chips over checking
  (combo draw vs a loose range, 2000 seeded runouts).
- Separate stacked iterations by revert-and-reapply, never by file
  restore (v1.8.228–231, 2026-11-13): when two iterations land in one
  tree, revert the later one's edits, run the suite, bump, and push the
  earlier one, then re-apply the later edits with the edit tool and
  diff against a saved backup to prove the re-apply is exact. A file
  restore would revert APP_VERSION to the pre-bump value (the
  v1.8.156–157 trap). Keep the backup under hidden_files/ (gitignored)
  as a reference, not a restore source.
- verify-push-list.js runs before EVERY push (v1.8.228, 2026-11-13):
  it was skipped once (v1.8.227) and the manual list happened to be
  right — run the script anyway; it diffs the tree against the tip and
  catches an omitted file the manual check can miss.
- Service-restart loss, fifth sighting (v1.8.229, 2026-11-13): the
  full suite died by SIGTERM 2.4 minutes in with a 9-line log. Re-ran
  from scratch; green. The log-file discipline is what makes the loss
  visible instead of silent.
- AGENTS.md is the 30-second version again (v1.8.235, 2026-11-13): the loop-ops lore (1002 lines, 112 bullets) moved verbatim to docs/AI-WORKFLOW.md — verify the move by bullet count, not by reading. Two stale bits fixed in the trim: the checklist said "five places" (it is six — README's (vX) was missing) and "push via the GitHub connector" (the loop uses push.py). The diagnostic-branch CI trick is gone, superseded by ci-diagnose.py.
- The big blind is an 'open' spot too (v1.8.236, 2026-11-13): preflopSpot() returns 'open' whenever toCall is 0, which includes the BB facing limpers — the branch returned the free-flop check before the isolate logic ran. The BB now gets the isolate raise (same 3 + limpers sizing as the facing-open branch) for tier <= 3 vs 1–2 limpers. The lab could not represent the BB until the harness took an optional heroBet (it hardcoded the hero's bet to 0, so currentBet was 0 and minRaiseTo undefined) — a spot that cannot post the blind cannot pin BB advice.
- Missed-value monster line is a flush or better (v1.8.237, 2026-11-13): the leak tracker only flagged quads+ (madeStrength > 0.88); a full house is exactly 0.88 and a flush is 0.80, so both slipped through while the coach bets both for value. The line is now >= 0.80; a straight (0.72) and trips (~0.65) still do not flag. Mirror checked first: the river value branch bets every made hand from trips up when first to act, and the maniac-trap check that would break the mirror never fires for any shipped bot (needs bluff > 0.6 with aggression > 0.5; Maniac bluffs 0.55, Rohan 0.68 but aggression 0.05).
- ESLint is not in the test chain or CI (v1.8.238, 2026-11-14): v1.8.236 shipped a duplicate `var isoMult`/`isoTo` in coachPreflop that only the loop's Phase 0 eslint gate caught — the full suite and CI were green with the lint error present. Phase 0 is the only gate for lint; never skip it.
- Service-restart loss, sixth sighting (v1.8.238, 2026-11-14): the full suite died mid-run by service restart with a 9-line log and no exitcode file. Re-ran from scratch; green. The log-file discipline is what makes the loss visible instead of silent.
- madeStrength double-counts a made straight's draw (v1.8.241, 2026-11-14): detectDraws reports oesd for any 4-rank span-3 window even when the straight is already made, so a 9-high straight priced at 0.82 — flush territory — on the turn and flagged as a monster. The river forces oesd off, which is why the river control never caught it. A made straight or better no longer takes the oesd/gutshot bonus; the flush-draw and overcard bonuses stay, since those are genuine improvements.
- Backlog items verified stale (2026-11-14): the river veto already uses estimateEquityVsMadePoolMulti (shared-board exact enumeration, not the power rule), and every non-gross-checked facing spot is in a deliberately excluded class (bypass, narrowed-range, air-cap, veto, trapper, tight-guard) per the v1.8.230 exclusions. Verify each carried-forward item against current code before working it.
- Station fold cliff is a need threshold (v1.8.240, 2026-11-14): the Station folds air only when need >= 0.30; a half-pot bet prices 0.25, so it calls with nearly everything including overcards. Sizing conclusions from probes must state the need they price — the same bet size folds a different share at different pot ratios.
- Probe accounting check (v1.8.239/242, 2026-11-14): potTotal() is pot plus current-street bets, so a probe's t.pot must exclude a villain bet already counted in the players' bets — setting t.pot to 750 with the villain's 250 bet in place double-counts. Read potTotal() before trusting a probe's pot.
- The maniac trap never fires (open, 2026-11-14): the coach's trap branch needs bluff above 0.6 with aggression above 0.5, and no shipped bot satisfies both (the Maniac bluffs 0.55, Rohan bluffs 0.68 but never raises). Whether the threshold should admit the Maniac is an open question for a future run — it needs a trap-vs-bet EV measurement first, not a threshold tweak on principle.
- Coach dot is a fresh-advice signal, not a tip-written signal (v1.8.243, 2026-11-15): coachTip lit the Coach tab dot for any tip written while the panel was closed, so the first-run intro lit it before any decision existed. The dot now lights only when the conductor passes a fresh flag, set solely by the on-action verdict call; the intro and the hand-end recap do not light it, and clearing the tip clears the dot. Same version: advice persists in the Coach tab because the tip HTML is kept in the DOM when the strip hides — the tab renders the last advice until new advice replaces it — and hand end gains a one-tap Show hands reveal (display-only; the engine-revealed map still drives tilt and hand records, and the next hand starts mucked).
- Solver-lab flake, another sighting (v1.8.243, 2026-11-15): the lab failed 1 spot once (EV loss 0) on a tree whose only changes are UI display logic, then passed twice consecutively (126/0, 126/0). The failing spot name was lost because the run's output was tailed; always save full lab output when a run flakes so the spot can be identified and seeded.
- Probe handRec shape (v1.8.244, 2026-11-15): setHandRec takes { timeline }, not the bare array — passing the array makes handRec.timeline undefined, so villainSizingTell returns null and the coach silently falls through to the nut branch (4x) instead of the small-bet branch (3x). The probe then "proves" the wrong mult. Any probe that builds a table must pass the object, and a coach verdict that ignores an obviously small bet is a sign the timeline never arrived.
- Sizing flags run before the advice-followed return (v1.8.244, 2026-11-15): detectLeak returns null when the action word matches the advice, so a bet or raise that is the right action at the wrong size is swallowed — the sizing checks (under-raised nuts, under-bet value) must run before that early return, with the amount passed through from heroAct. Same version: the nut-raise mult is universal, not station-gated — the coach raises the nuts 4x vs a station and 3x vs everyone else (3x on a small bet), so a call is a leak against a Rock too; the foldy gate that limited the flag to stations was wrong and a probe caught it.
- Board-playing hands are not monsters (v1.8.244, 2026-11-15): when the board itself is the flush, the hero plays the board and the coach checks — but madeStrength 0.80 flagged the check as a missed value bet. The monster line now skips handClass 'board'; on the flop and turn 'board' is impossible (best-5 needs five cards), so the guard only matters on the river.
- Bare sed on a threshold prefix-matches longer numbers (v1.8.246, 2026-11-15): reverting the maniac gate with a sed that replaced `> 0.6` with `> 0.5` also rewrote an unrelated `> 0.65` to `> 0.55` on a different line — sed replaces a prefix of a longer number. Never bare-sed a numeric literal; use an exact edit with full-line context, and re-grep every match of the pattern after any sed. Caught by grepping the threshold lines before the gates; the corrupted line was restored and the gates re-run.
- The maniac trap now fires (v1.8.246, 2026-11-15): closes the 2026-11-14 open item — measured, not tweaked on principle: trap +353.2 chips/hand (SE 11.5, N=2000 paired) on the flopped nut flush vs the Maniac. Gate is bluff > 0.5 with aggression > 0.5, admitting exactly the Maniac among shipped bots.
- Turn-status restore is geometrically unsafe (v1.8.251, 2026-11-15): restoring #screen-table .turn-status on mobile adds ~23px (1.3em min-height + 0.3rem margin) to the hero bar, moving the action-panel top up by that much. The geometry test's heroPanel margins are 7.1–23.8px across the four measured viewports (440x956: 18.6, 430x932: 7.1, 390x844: 23.8, 375x812: 8.5) — every viewport would drop below the >=4px clearance, reintroducing the v1.8.215 hero-seat overlap. The geometry test uses hardcoded panelTop (vh-502/vh-443), so it would NOT catch this — the margin must be checked arithmetically from the test's printed heroPanel values before restoring any hero-bar row. Dropped as an iteration; the coach-dot bump shipped instead.
- Leak tracker trusts pendingAdvice (v1.8.256, 2026-11-15): detectLeak's advice-followed early return reads pendingAdvice, which onAction sets from the live verdict — so in the live app a trap-check vs the Maniac is correctly not flagged, but in the test harness pendingAdvice is null and the monster line flags it. A test that asserts "no flag" must set the advice first (new __coachTestHooks.setPendingAdvice, reset to null after so later leak tests see the default). Do not "fix" this by recomputing the verdict inside detectLeak — that would double the equity sims on every hero action; the cached advice is the design.
- Depth gates block equity calls (v1.8.257/258, 2026-11-16): the facing-3bet and facing-4bet branches gated every call behind a stack-depth threshold (40bb / 30bb) even when the hand was a big equity favorite at the price — AKo vs a Maniac 3-bet at 25bb folded at 63% vs a 43% price. Depth changes implied odds (set-mining), not whether a favorite's price is right. Fix: gate only the set-mining path on depth; an equity edge calls at any depth. The small-pair branch already did it right and is the model.
- Probe-villain fidelity in preflopVerdict (v1.8.257, 2026-11-16): with liveCount 3, pickVillain takes the archetype-less player 2 (bigger bet) and prices the hand against tier 3, not the named villain's 3-bet tier — the KQs-vs-Rock control called until liveCount was 2. The 4-bet test needed the same care plus a reframe, because the helper hardcodes hero bet 0 (so the all-in branch, which was never gated, would have swallowed the test). When a test names a villain, verify pickVillain actually returns that villain's archetype — check which player holds the biggest bet, and which branch the setup really reaches.
- Probe labels can be wrong — verify the board, don't inherit the name (v1.8.260, 2026-11-16): the probe's "trips-nuts-turn" board 7-2-5-9 is NOT the nuts — a set of 9s and a 6-8 straight both beat trip 7s. The turn raise spot uses trip Kings on K-9-2-5 instead, and 7-2-5-9 ships as a call control. A probe's name is a claim, not evidence; re-derive the classification from the board before pinning it.
- Effective-nuts definition for trips (v1.8.260, 2026-11-16): trips are the effective nuts iff the trips rank is the board's top rank on an unpaired board with no 3-flush and no three board ranks inside a 5-rank window (ace counts low, so A-2-3 is straight-possible). Then the nut-raise branch, commit-call branch, river-veto carve-out and tracker nut-call flag all follow from the same handClass — one classification change, four mirrors. Two pair and overpair can never be the nuts (a set of the top board rank is always possible).
- Tracker mirrors must copy the coach's full condition, not the common case (v1.8.261, 2026-11-16): the second-pair flag only covered foldy < 0.25, but the coach bets on a four-way disjunction (in position, scare card, foldy > 0.5, foldy < 0.25) — so it stayed silent while the coach bet second pair in position vs a LAG on every street. Three LAG no-flag tests had the wrong premise baked in ("coach checks there too"). When a tracker test asserts "no flag", verify the coach takes the same action in that exact setup, button included — postflopLeak hardcoded button 0, so the OOP controls needed a button parameter.
- Pattern tests pin code shape, not intent (v1.8.257/260/261, 2026-11-16): three releases each broke a coach-scenarios pattern test that pinned the old expression verbatim (the call2 gate, the cat-3 one-liner, the foldy<0.25 tracker line). Updating the pattern test is part of the change, not a regression — but the new pattern must still pin the invariant (trips still map to 'trips' unless the effective nuts; the tracker still names the street).
- Full-suite runtime varies 5–14 minutes (2026-11-16): the same suite took 5.4 minutes once and 13.5 another time (randomized sweeps), so judge a run by its exit code and FAIL count, never by the clock. A runtime restart also killed one CI-check command mid-flight with no recorded result; re-running a read-only check is safe, but never re-run a push blind.
- A semi-bluff raise needs fold equity against the BETTING range, not the generic fold rate (v1.8.262, 2026-11-17): the draw-raise branch used foldy (1 - stubborn), but a villain who bet has a made-hand range — top pair and second pair fold 0/200 to a 3x raise for every villain, and the paired sim loses 385 chips/hand vs Rock's top pair (478 vs a Maniac's). The branch is deleted; draws call or fold on equity. The leading semi-bluff (betting a draw when checked to) is a different spot — the villain has shown no strength there — and is unchanged. Same lesson for the tightBigBet guard: a wide-overbet exemption must be scoped to hands that beat the overbet range (overpair+), because the coach's "strong range" sim prices one pair vs a tier pool that includes hands the villain never bets — KQ looks like 70% but its true equity vs Alice's overbet range is ~13%.
- Probe-stub fidelity, jsdom edition (v1.8.262, 2026-11-17): `new w.PokerTable(...)` from Node throws (the constructor is not a window property from outside the jsdom context) and `botDecide(table, 1)` silently misbehaves — it takes the player OBJECT, not an index — while `evaluate7` returns an object, so comparing two results directly is always false and exactEq reads 0.0%. The working pattern is the Node require guard (`require('../js/engine.js')`, `require('../js/bots.js')`, `require('../js/evaluator.js')`), `t.startHand()` then the street/board/pot, `t.acting = 1`, `BOTS.botDecide(t, v)` with the player object, and `.score` from evaluate7. Run any probe against one known-good hand first: the overbet probe's AA 56% and the exactEq AA-vs-AA 50.0% are the controls.
- Shell-precedence trap, backgrounded lists (2026-11-17): `cd X && (cmd) &` backgrounds the whole list, so later commands run in the wrong cwd and logs land nowhere. Use absolute paths and `nohup <cmd> > <abs log> 2>&1 &` with no `cd &&` prefix.
- A wide-overbet exemption must be scoped to hands that beat the overbet range (v1.8.263, 2026-11-17): Alice overbets AA 56%, sets ~52%, two pair ~50% and KQ 39% on the turn, so the tightBigBet guard wrongly folded her overpair — but a broad exemption flips top pair KQ to a call at 70% coach-implied equity, while its true equity vs her overbet range is ~13% (exact enumeration, frequency-weighted over her tier-1 overbet range; calling loses ~392). The coach's "strong range" sim overstates one pair because its tier pool includes hands Alice never bets (JJ, TT, AT, AJ bet 0% on Q-7-2-5). The exemption lifts only for overpair/trips/twopair/madehand; the exact enumeration, not the sim, is the evidence. The overbet probe's control is the botDecide setup (startHand, acting=1, player object) — the first version passed an index and measured 0% everywhere.
- A big river bet is value-heavy from every villain, not just tight ones (v1.8.264, 2026-11-17): the Maniac bets large 100% with made hands and ~0% with air on the river (and the LAG/Amogh/Station/Rock bluff air 0-4% there), yet the coach called third pair at 41-44% vs a tier-6 pool. The tier pool and the Pair+ pool both overstate marginal hands on the river — the Pair+ pool gives third pair 37.8% because it is dominated by weak-pair combos the villain would never bet — so the fix is a guard, not a re-pricing: one pair or less folds to a river bet of 0.7x pot or more from any villain. The 0.7x threshold matters (the tell's 'large' bucket starts above 0.8x, missing the Maniac's standard 0.74x bet), and the kevin-river spots are unaffected because their heroes hold trips+. Lab flake, same class as v1.8.243: madehand-flush-trapper-raise failed once (raise to 300, not 400) then passed — the trapperValue gate sits on a Monte Carlo adjEq threshold (≥0.90) that wobbles for the nut flush on a paired board. A spot that pins an exact size through a Monte Carlo threshold will flake; re-run before concluding it is a regression.
- Pricing vs the betting range, not the playing range (v1.8.265–269, 2026-11-18): the tier pool is the villain's PLAYING range — it includes weak hands he checks — so it overstates every marginal hand facing a bet. The fix, in order: air vs the made range (Maniac bets air 9.1%/3.2%/1.9% flop/turn/river, LAG 4.7%/1.5%/1.4%; ace-high was priced 35–55% vs true 2–15%); weak pair vs the made range (pair of 2s priced 36–50% vs true 11–23%); second pair vs the pair-plus pool (uniform made is bottom-pair heavy — villain bets weak pairs 1–6% — so it priced second pair 42–49% vs true 15–28%; pair-plus gives 22% flop / 16% turn); weak pair vs the pair-plus pool too (handClass only knows top/second/bottom, so a middle pair like 7s on a Q-9-7 river is 'weakpair' and the uniform made pool priced it ~40% vs true 1–16%). Probe 3 (96 flop/turn spots, exact enumeration) went 21 → 0 flags; the river audit (72 spots) went 12 → 7. The tracker mirrors each price for bad-chase (v1.8.268) with a separate chaseEq so the weak-fold check keeps the tier equity — reassigning eq would have dropped real weak-fold flags.
- A lab spot can encode the tier-pool error (v1.8.267, 2026-11-18): facing-2ndpair-rock-call expected a call from tier-pool seeded eq 40.1%, but exact enumeration shows second pair 8-7 wins 19.5% vs the Rock's flop betting range at a 33% price. When a pricing fix flips a lab spot, measure the truth (probe 6: Rock bets 126/1081 on the flop, 11.7%) before assuming a regression — the spot was wrong, the fix was right.
- Test-fixture hoisting trap (v1.8.268, 2026-11-18): using a `var` fixture before its declaration makes it undefined; JSON.stringify(undefined) writes the literal `undefined` into an injected script, so the table's community is undefined, handClass throws inside detectLeak, and the catch swallows it — the test sees a null leak with no error. Declare shared fixtures before first use; a null leak result with no error is the signature of the swallowed exception.
- Top pair / overpair on the river needs a villain-aware betting-range model (open, 2026-11-18): QJ wins 46% vs Maniac, 34% vs LAG, 7% vs Rock on the river; KK wins 55%/47%/22%. The tier pool understates QJ vs Maniac/LAG and overstates it vs Rock; the uniform made pool quotes ~70% and the pair-plus pool ~15% — the pools bracket the truth from opposite sides and no single pool matches the spread. Do not ship a hardcoded tight-villain river cap.
- Suite-chain stops at the first failure (2026-11-18): npm test is &&-linked, so a short run with few log lines means it stopped early, not that it was fast. Check the tail and the exit file, not the runtime. A mid-suite CHANGELOG edit is harmless — no test reads CHANGELOG except the version-heading check, which keys off version.txt.
- Preflop Monte Carlo close-spot flake (v1.8.188 spot pf4Ctl, 2026-11-18): QQ vs Rock 4-bet to 300 failed once (got 'call', expects 'fold') and passed on the same code before and after. Same class as the lab flakes — re-run, do not fix coach code to chase it.
- Betting-range truth must be measured at the coach spot's game size (v1.8.270, 2026-11-19): probe 7 and the flop/turn full-enum probe both built a FOUR-player table, so the bot's bet line ran on equity vs THREE random opponents — but the coach spots they audited are heads-up, where the bot's equity is vs ONE random opponent and every villain bets far wider (Rock bets 16.8% of holdings 4-handed, 40.9% heads-up). The heads-up truth on Q-7-2-5-9: QJ 76%/74%/64% vs Maniac/LAG/Rock (not 46%/34%/7%), KK 79%/77%/70% (not 55%/47%/22%), second pair 38%/30%/6% (not 16%/9%/1%). Four of probe 8's seven flags were false flags from the mismatch. A probe's table size IS part of its contract — the truth probe must use the same live-opponent count as the coach spot it audits. Closes the open 2026-11-18 top-pair/overpair item: no pool matches the spread because the spread itself was mismeasured; the analytic betting-range price matches all 18 hero x villain combinations exactly.
- Analytic betting-range price (v1.8.270, 2026-11-19): `estimateEquityVsBettingRange` in js/equity.js prices a river one-pair hand against the villain's actual betting range by applying the bot's own bet rule (bet if equity vs one random opponent > 0.62 - aggression*0.22 + 0.04 or madeStrength > 0.74, else bluff at bluff*0.22 when madeStrength < 0.55) to every holding, exactly enumerated. It reproduces the heads-up truth to 0.1% on all 18 combinations and costs ~180ms per call in Node. Two fidelity details matter: the equity-vs-one-opponent universe must include holdings with the hero's cards (the bot does not know the hero's hand — excluding them cost 2.2 points on second pair vs Maniac), and it applies ONLY to generic-rule villains — Alice/Amogh/Donald/Nathan have custom river logic and Rohan/Station have neverRaise (their river bets are only bluffs and monsters), so they keep the pool price. The riverBigValue/tightBigBet vetoes stand down only for a LONE river bet (villainFirstRiverAggro) whose analytic price clears need, and the +0.03 river prior is zeroed for analytic-priced spots (the under-bluffing is already in the price — keeping it kept second pair vs LAG 200 a fold). The v1.8.264 veto and its tests/lab spots are corrected, not just overridden: the "~18%" behind the veto came from a 22-holding sample that omitted the worse-pair mass; value-only enumeration still gives QJ 74% vs the Maniac.
- Probe labels vs handClass, again (v1.8.270, 2026-11-19): the probe calls 7x on Q-7-2-5-9 "second pair" but handClass returns 'weakpair' (7 is the third board rank), so the first version of the analytic branch (secondpair/toppair/overpair) silently skipped it and the audit stayed at 6 flags. When a probe label and handClass disagree, handClass wins — verify the class from the code, not the label. (Same family as the v1.8.260 probe-name lesson.)
- Leak tracker must mirror the coach's price (v1.8.271, 2026-11-19): v1.8.270 fixed the coach's river price but left detectLeak on the old pools, so it contradicted the coach — flagging a correct call of the Maniac's 200 with second pair as bad-chase (pair-plus ~3%) and a correct fold to the Rock's 50 as a weak fold (tier ~38%). Both checks now use the analytic betting-range price on the river heads-up for one-pair hands vs generic-rule villains, with the pool prices as the fallback. When a price changes, grep for every consumer of the old price — the coach and the tracker price the same decision twice.
- Flop/turn heads-up truth (probe12, 2026-11-19): the same game-size error applied off the river. On Q-7-2, heads-up truth vs Maniac/LAG/Rock: second pair 58%/56%/34%, top pair QJ 77%/76%/67%, weak pair 42%/38%/19%, overpair 79%/77%/73%, air AK 41%/38%/23%. On the Q-7-2-5 turn: second pair 56%/54%/36%, QJ 79%/78%/72%, weak pair 26%/22%/10%, KK 80%/81%/78%, air 25%/19%/12%. The flop/turn audit against this truth is the next iteration — but note the realization gap: raw flop/turn equity vs the betting range assumes the hand reaches showdown with no further betting, so it overstates call EV for air (which folds unimproved) and understates nothing for made pairs (which realize ~85-90%). The river price was exact because there are no future streets; a flop/turn proxy must discount for realization, not copy the raw number.
- Second pair off the river wants the tier price, not the pair-plus pool (v1.8.272, 2026-11-19): probe12's heads-up truth puts second pair at 34-58% on flop/turn, but the pair-plus pool priced it at 15-24% — the pool is uniform over made hands, while heads-up the villain bets worse pairs and air too. The tier range (probe14: 66%/55%/39% flop, 68%/56%/38% turn) is within 12 points of the truth with the same advice at every realistic need, so second pair keeps the tier price off the river and uses pair-plus only as the river fallback. Weak pair is the exception that proves the rule: the tier price overshoots it by up to 28 points (turn vs Rock: 38% vs a 9.7% truth), so it keeps pair-plus pending a betting-range estimator — do not extend a pool fix to a hand class without measuring that class. The v1.8.267 "true 15-28%" and the v1.8.265/266 flop/turn "true" figures were the four-player truth and are superseded by probe12; the air folds still hold (realization), and the weak-pair 0.75x folds still hold, but their cited numbers are stale.
- A pot-sized bet reads as a strong range (v1.8.272, 2026-11-19): the coach's math-line wording for a second-pair call changes with bet size — a 200 bet says "vs the kinds of hands V plays", a 400-into-400 bet says "vs V's strong range" (rangeEqTier). Wording assertions must pin the invariant (e.g. the made-pool line is gone), not the size-dependent phrasing.
- Raising top pair vs a tight player's small river bet loses money (probe15, 2026-11-19): QJ vs the Rock's 100-into-400 river bet — calling is +271, raising to 300 is ~+162. The Rock folds only 0.2% of his betting range to the raise (200 to win 1000 is a 17% price, so almost any pair calls) and re-raises 36.9% of the time, forcing hero to fold top pair. The coach correctly calls; do not add a value-raise branch for top pair vs tight small bets. (Note: the first EV_raise formula omitted the re-raise branch — a raise EV that ignores the villain's re-raise is not an EV at all. Any future raise analysis must price the 3-bet branch, including hero folding to it.)
- A raise EV that ignores the 3-bet branch is not an EV (probe15/17, 2026-11-19): the first raise-vs-call analysis said raising QJ vs the Rock's 100 river bet loses ~109 chips — but it assumed hero folds to any re-raise. Probe17 prices the re-raise range: hero's equity vs it is 44.9% (QJ) / 53.8% (KK), high enough to call a 3-bet profitably at any size the Rock can make, so the raise is actually +EV by ~30 chips and the coach was right to raise. The Rock re-raises 37-41% of his betting range and the Maniac 43-48% — with a wide range, not just monsters — so a one-pair hand can stand the 3-bet. Never conclude a raise is -EV from the fold/call branches alone; always price hero's equity vs the re-raising range and the 3-bet size. (The probe15 note in this file's earlier entry is superseded on the conclusion, not the method: the fold/call measurement was right, the missing branch was the error.)
- The MC betting-range estimator is accurate but too slow live (probe16, 2026-11-19): two-stage Monte Carlo (per-holding eq1 at 100 sims, then 20k joint samples) reproduces the heads-up truth within 1.5 points for weak pair on flop/turn, but costs 43-64s per call — per-sim array allocation and shuffling dominate. A live version needs precomputed scores and no per-sim allocation, a fundamentally faster implementation, not a parameter tweak. Weak pair on flop/turn stays open.
- Fast 7-card evaluator (v1.8.273, 2026-11-20): evaluate7 costs ~110us per call (it enumerates all 21 five-card subsets with sorting and string keys), which is why the flop/turn betting-range estimator cost 43-64s per call. evaluate7Fast composes the best hand directly from rank/suit counts with straights from a rank bitmask — same score encoding, categories and kickers — at ~1.76us per call (~84x faster), verified bit-exact by a seeded differential test (12,021 assertions: 8,000 random 7-card hands, 2,000 each 5- and 6-card, 20 targeted edge cases). The game still uses evaluate7 for showdowns; the fast path is estimator-only. Note for the worker: evaluator.js is imported by the worker bundle, but an additive export does not change worker behavior, so no wrangler deploy is needed for a pure addition.
- Weak pair priced vs the betting range off the river (v1.8.274, 2026-11-20): closes the v1.8.272 open item — the estimator exists now that the fast evaluator unblocks it. estimateEquityVsBettingRangePostflop applies the bot's own bet rule to every holding (seeded, deterministic; 100 sims per holding for the bet line, 6,000 joint draws on shared runouts) and lands within ~3 points of the heads-up truth on all six street x villain combinations (probe18), at ~300-440ms a call — no slower than the pair-plus call it replaces. Two things the lab caught: the range threshold was discounting 6 points for a "wide" range on top of a price that already IS the betting range, so the coach called with 22% against a 25% need vs the Rock — the discount is now zeroed whenever the price is a betting-range price, river or earlier — and the four v1.8.266 lab spots were re-decided (the flop folds were the four-player truth; heads-up they call). The estimator price is board-suit-sensitive (a 7 of spades vs clubs shifts the price ~3 points), so lab and test boards must match the probe boards exactly.
- Every one-pair hand priced vs the betting range off the river (v1.8.275, 2026-11-20): the probe21 audit showed the tier price was off by up to 14 points where it matters — top pair vs the Rock quoted 53% on the flop against a 67% truth, second pair vs the Maniac on the turn quoted 67% against a 56% truth — while the advice was still right at realistic bet sizes (the overbet guard and the threshold absorbed the error). Probe22 validated the estimator for top pair, overpair and second pair first (worst gap 3.0 points), then the coach and the leak tracker both switched to it for all four one-pair classes off the river; the river already priced them this way (v1.8.270), so the coach is now uniform. Trips and two pair stay on the tier price (probe25: within 5 points of the estimator everywhere, same advice — do not extend a price fix to a class without measuring it, per v1.8.272). The archetype-range spot's expected wording had to move from 'kinds of hands' to 'bets on the turn' in BOTH solver-lab and the river-trap test — a wording assertion can live in two files, so grep every test file after a message change, not just the one that failed. Test-fixture hoisting trap, second sighting (v1.8.268 again): the new price-band tests used the Q72 fixture before its var declaration, so the board was undefined and the verdict quoted no price — the test failed on the band, not with an exception. Declare shared fixtures before first use.
- River veto multiway re-confirmed (2026-11-20): the structural-backlog claim was already closed 2026-11-08 (riverMonsterVeto uses estimateEquityVsMadePoolMulti); re-verified against the code and measured (probe19b): the all-made model vs a mixed model differs hugely (trips 7s with 2 opponents 2.8% vs 22.0%), but the other live opponents also called the same big bet, so all-made is a defensible premise, not a bug. No change.
- The bare-multiple lesson line (v1.8.276, 2026-11-20): closes the last sub-part of the 2026-11-08 facing-raises item — the "Didn't raise the nuts" lesson said "raise to about 3x their bet" with no amount while the spot line above it had the number; the lesson now states the amount. A wording-only fix: it ships as a version but does not count toward the daily five.
- River trips/two-pair pricing (v1.8.278, 2026-11-21): probe28 found the river tier price off by up to 60 points with 4 advice flips — the v1.8.277 "off the river only" scope was a measurement gap, not a design choice; the river stayed tier-priced only because it was unmeasured. When a fix is scoped to flop/turn, the river is the next probe, not a closed item. Probe-label trap again (v1.8.270): the KK9 "two-pair K9" hero was a full house (KQ on KK9+4) — the subagent caught it via the handClass hook and re-ran with 9+4. Verify the class from the code before trusting a cell. Pattern-test churn: the v1.8.266 pattern test had to move twice in two releases as the bad-chase condition grew (street guard added in v1.8.277, removed in v1.8.278) — a pattern that pins a condition verbatim breaks on every extension of that condition; that is the documented cost of pattern tests, not a regression.
- Trips/two-pair pricing (v1.8.277, 2026-11-21): probe25's "within 5 points" held only on the dry board it measured — probe27 (wet QJ7, paired 772/KK9) found the tier price off by up to 12.6 points. A "measured everywhere" claim is only as broad as the boards measured; when a probe's scope is one board, say so. The estimator's one miss (772 two-pair turn vs Rock, 36% vs 44–46% truth) is a knife-edge in the 100-sim bet-line classification — holdings near the line get p=0 instead of p=bluffP — and is a known open item (raise the sims or soften the line), not a reason to hold the extension. Old-code quote bands are noisy: estimateEquityVsRangePostflop is unseeded Math.random, so the old displayed % varies ±3 points run to run — a band must sit ~2.5σ from the old mean or it flakes (the QJ band at 78–90 passed on old code once). The estimator is seeded/deterministic, so the new value is exact; set bands around it with the old mean + 2.5σ as the floor. The trapper flake (v1.8.264) sighted again: madehand-flush-trapper-raise failed once (raise to 300, not 400) across seven lab runs this run; 20/20 repeat verdicts in one process gave 400 — the spot pins an exact size through a Monte Carlo threshold, so re-run before concluding regression (standing guidance). Probes belong in hidden_files/ from the start: probe27's /tmp files were wiped by a restart before they were copied, and only the handoff numbers survived.
- Estimator seed pathology (v1.8.279, 2026-11-21): probe28's draws work found the blocker first — estimateEquityVsBettingRangePostflop ran on a glibc LCG whose stream is seed-corrupted on ~1 in 9 cells (gutshot vs LAG on wet QJ7 returned 12.8% against a 28.4% truth; the other 8 suit variants were within 3 points). Probe22's "worst gap 3.0" only sampled lucky seeds, so a validated estimator can still carry a latent seed defect — validate with a suit/variant sweep, not just the measured grid. Fix: mulberry32 via a seededRnd helper in js/equity.js, applied to the betting-range estimator and the multiway made-pool estimator (same LCG); seed derivation unchanged, so calls stay deterministic. After the fix the gutshot cell reads 27.6%, all 9 sweep variants land 27.3–29.6%, and probe22 re-validates at worst gap 3.2. The lab's own seededGrossEq and evaluator-fast-test still use the same LCG pattern (test-only, unproven-suspect — follow-up, not fixed here). This unblocks the draws extension, which needs a trustworthy estimator first.
- Draws priced vs the betting range (v1.8.280, 2026-11-21): probe28 measured 54 draw cells — the tier price overshoots by 9-19 points vs loose villains plus a flat +10 credit, 18 cells flip. The fix wires draws to the estimator and prices realized equity (raw minus 5, a drawRealizationDiscount helper in js/equity.js) with the +0.03 call margin zeroed for betting-range-priced draws (stacking discount + margin folded hands the truth calls). Probe30: 23 flips become 4, all within 1.4 points of the line. Two traps on the way: (1) the lab spot draw-vs-rock-strongbet-call pinned the old overcall and had to be re-decided to a fold and renamed — a lab spot that pins wrong advice is a bug, not coverage; (2) the 8d6d lab spot looked 10 points mispriced (est 36.4% for a "plain" flush draw) but probe31 proved the truth is 36.9% — 8d6d on Qd7d2s5c is a combo draw (flush + double-gutshot to the 9/4), while JdTd is just a flush draw (truth 25.5%). Verify the hand's actual outs before doubting the estimator — and verify a suspicious estimator value against independent truth before "fixing" it. The eq1 random-opponent pool including hero's cards (a real fidelity gap in the estimator) was suspected and cleared by the same probe: both heroes' ests land within 0.8 points of truth.
- Preflop raise sizes pinned in the lab (v1.8.281, 2026-11-21): the lab's raise-size check only ran on facing-raise spots, so the 4-bet to 207 and every other preflop raise size were unasserted. Probe32 measured all 15 facing-preflop raise spots 3 reps each: 11 stable and pinned (4-bet 207, open-raise 300, iso 40/50/60); the check now covers facing-preflop too, gated on expectRaiseTo so the range message (25-30), all-in shoves ("shove 2,000", no "to ~") and MC-variable sizes stay unpinned. Negative control: 207 -> 208 fails the lab with "expected raise to 208, got 207". Wording assertions live in two files, again (v1.8.275 lesson, third sighting): the commit-call message change broke the lab spot's expectWord as well as the coach-advice test — grep every test file after a message change, including the lab. The bare-multiple audit is closed in the same release (set-mine, 3-bet rule, reshove-fold, commit-call, missed-value/semi-bluff lessons all state amounts) and dead drainEvents() is removed. Open: trapper determinism (madehand-flush-trapper-raise flakes on the MC adjEq >= 0.90 gate — use exact equity for the river trapper check), the 772 two-pair turn knife-edge (estimator 36% vs 44-46% truth), the lab's own LCG in seededGrossEq and evaluator-fast-test (test-only, unproven-suspect).
- Determinism arc + the eq1 pool flaw (v1.8.282–286, 2026-11-22): five releases, one theme — every number the coach quotes is now deterministic, and a systematic flaw in both betting-range estimators is fixed. (1) Trapper determinism (v1.8.282): probe33 showed the flush spot's MC tier equity spanning 0.842–0.912 across runs, flipping the 0.90 gate ~1 in 20 — but the lab still passed, because both branches raise to 400 and only the message flips. A gate that only changes the message still needs determinism. New `estimateEquityVsRangePostflopExact` enumerates the tier pool on the river (66/76 = 0.8684 for the flush spot, 1.0 for top set) and prices the gate from it in the coach and the leak mirror. (2) The 772 knife-edge diagnosis was wrong (v1.8.283): probe34's hard-3000 sims (30.2%) disagreed with the ramp variant (48–50%), and probe35's exact enumeration put the truth at 48.3% — the gap was not classification noise but the eq1 opponent pool containing hero's cards, which enriches the pool with strong hands holding hero's card and depresses eq1 systematically. Probe36/37 isolated it to the eq1 stage (3000-sim pBets + exact second stage = 47.1%; the sampling stage alone gives 47–49%). The fix is one line in the postflop estimator; the 772 spot moves 35.9% → 45.9% and the weak-vs-Maniac turn spot re-decides to a call on exact truth 28.3% vs a 25% need. Probe35's "both pool variants give 48.3%" was bogus — its rest already excluded hero cards, so the flag varied nothing. A probe that claims to vary a factor must actually vary it; check the varying code path, not the label. (3) Same flaw in the river estimator (v1.8.284): one line in the inner loop; two-pair values vs the Rock move up to 14 points (KK9 41.0% → 54.6%), no decision flips, but three coach-advice quote bands move — grep every test file after a value change, including the lab. The 772 bad-chase leak flag now sits on a 0.1-point margin (12.9% vs a 13% line): exact and deterministic, not noise, but a future estimator change flips it. (4) Lab LCG removal (v1.8.285): seededGrossEq and evaluator-fast-test now share mulberry32 `seededRnd`; the 71 gross-check figures move at most 5.3 points. No glibc LCG remains in js/ or tests/. (5) Seeded Monte Carlo (v1.8.286): five MC equity functions are seeded from their inputs; probe41 measured up to 8.4 points of wobble on the same input before, 0.0 after, and no test band broke — the v1.8.277 2.5σ band margins paid off. The sixth, estimateEquity, is seeded only when the caller passes an explicit seed (new cardSeed helper; the coach fallback and leak tracker pass it) — seeding it internally broke fold-realism: Station folded overcard air 40/40 instead of calling, because the test repeats one hand 40 times and the seeded equity collapsed the bot's decision to a single value below its call threshold. Bots need stochastic equity (their behavior is a distribution over repeated identical spots); the coach needs deterministic equity (one quoted number per hand). Same function, different callers, different needs — an optional seed parameter, not a global switch. Process: piping a probe through `tail` hides all output until the process exits, and jsdom app timers keep node alive, so a piped probe looks hung — write probe output to a log file and add process.exit(0). Also: v1.8.280's "cleared" verdict on the hero-cards pool flaw was board-specific (the 8d6d spot) — a clearing on one board does not clear the flaw class. Open: none from this arc; remaining known items are the 772 bad-chase 0.1-point margin note above and the structural-backlog idea of seeded-sim EV failure thresholds in the lab.

- Re-applying rolled-back releases (v1.8.291/292, 2026-11-22): v1.8.209/210 were lost in the v1.8.214 emergency rollback to v1.8.208, and re-applying them from `git show` of the original commits worked — but the rollback also reverted their follow-ups, which then had to be re-applied too: v1.8.211's fold-realism top-pair bar (>=35 -> >=29) and v1.8.210's Rohan aggression bar (8% -> 10%) were both still at their pre-retune values in the current tree, and both flaked under the retuned bots (fold-realism 4/20, Rohan bar ~2 sigma). When re-applying a rolled-back release, grep the current tree for every follow-up that cited it and check whether each survived the rollback — the release's own diff is not the whole change set. Also verify the "pre-209 mechanisms still in tree" claim per hunk, not per file: the 209 bots.js hunks all mapped cleanly, but the Amogh desc had lost its "(v1.8.97)" suffix in v1.8.233, so the first edit failed on a stale string — read the current text before editing, don't copy old_text from the diff.
- Rigged-event tests and the event pump (v1.8.291, 2026-11-22): driving a fabricated handEnd through hooks.emitEvent only works when the pump is idle — while a real hand waits on the hero (waitingForHero), queued events never run, and the test reads the stale banner with zero errors to explain it. Worse, a rigged handEnd paints a stale Next-hand button: the sweep loop treats any #btn-next-hand as "hand over" and clicks it mid-hand, which double-deals and corrupts the engine ("not player 3 turn"). The 223 fold-win block does the same (it calls onHandEnd directly on a live hand). Order in winner-highlight-test.js is now: sweep -> play out the in-flight hand (clicking check/call until a genuine Next-hand appears) -> 223 fold-win block -> rigged 210 scenarios last, exiting right after. Any future rigged-event test goes last, after a play-out, and never before a sweep.
- Injection checks need the fix's exact revert (v1.8.291, 2026-11-22): reverting the app.js banner fix gave 7/9 banner failures ("Alice & You take 700" / "Alice & Bob & You take 1,000", plus 2 extra gold rings) and reverting the engine potIndex rename gave exactly 1 failure (the potIndex===1 assertion) — but the revert/restore must go through a saved backup file, never `git checkout`, because local HEAD is permanently stale and checkout would restore the wrong version. Save the fixed file to hidden_files/ first, revert, test, copy back, diff to confirm identical.
- Retune test bands are measured, not chosen (v1.8.292, 2026-11-22): the 209 VPIP bands were re-measured on the current tree before trusting them — post-retune VPIP reproduced the original 209 numbers almost exactly (lag 42.9 vs 43.1, station 50.1 vs 50.1, maniac 69.3/64.7 PFR vs 70.5/65.2) and the ordering rock 8.0 < shark 27.5 < lag 42.9 < station 50.1 < maniac 69.3 held. But two bands sit close to their means and deserve a note: swimkev-iso's big-raise bar (>=24 on N=40, true rate ~75%, ~2.2 sigma) failed once in 26 runs (18/40) then passed 25 straight — the original 209 band, kept as-is, but a future flake there is a band problem, not a bot regression. And N=40 bars in general: fold-realism's top-pair bar at >=35 flaked 4/20 at a ~94% true rate (~1.7 sigma) until the 211 >=29 bar (>=5 sigma) was re-applied. A bar under ~3 sigma from the measured mean is a flake waiting for a CI run; measure the true rate over N>=400 before setting it.
- Push-path typos fail late (v1.8.292, 2026-11-22): a `poker-sparsing` typo in one push.py local path failed the whole push with FileNotFoundError — nothing was pushed (tip stayed at the previous SHA, verified via ls-remote), and the retry with correct paths pushed cleanly. A failed push.py call is not a partial push, but verify the tip before retrying rather than assuming.
- The estimator's divisor is part of the change (v1.8.293, 2026-11-22): raising the eq1 loop bound in estimateEquityVsBettingRangePostflop from 100 to 400 without touching the hardcoded `wins / 100` divisor inflated eq1 up to 4.0 and the estimator read 70.7%. A variant probe that divided by its own `sims` parameter masked it; a verbatim-source debug probe caught it. When a loop bound changes, grep the function for every literal of the old bound — the divisor, the cap, the att cap (180000 -> 720000 here) — not just the loop header.
- Second-stage noise flips knife-edge coach spots (v1.8.293, 2026-11-22): after the eq1 fix, the 6,000-sample second stage's ±0.65-point noise still flipped three coach cells the wrong way (weakpair-audit 28.6 truth called at 27.8, nutFD cells 29.9 truth folded at 30.5/30.2 — the 0.03 call margin and the 0.05 draw discount make the decision line razor-thin). Raising the second stage to 24,000 samples costs nothing in wall time (the eq1 stage dominates at ~1.3s/call; 1600 eq1 sims cost ~4.5s and was rejected as too slow). When a fix lands the estimator within a point of truth but the decisions still flip, measure the second stage's noise before doubting the first.
- A pinned test can encode the wrong suits' truth (v1.8.293, 2026-11-22): tests/test.js:88 pinned 48.3% for the 772 turn cell, but that was probe35's DIFFERENT suits (5h2d on 7s7h2c5d), not the pinned cards (5d2s on 7c7d2h5s, truth 47.2%). Re-derive the truth by exact enumeration / high-sim probe for the exact cards in the test before trusting a pinned band — the probe decides, not the precedent.
- Test bands are re-measured per release, not carried (v1.8.293, 2026-11-22): the v1.8.292 retune shifted the true ATs continuation rate from ~182.6 to ~164.5 (16 runs, mean 164.5, sd 6.5), so the 160 bar sat 0.7 sigma below the mean — a flake factory. The new bar is 135 (~mean - 4.5 sigma) and still fails decisively if the facingBig bug returns (continuation collapses toward 0). Same for the Amogh facing-open shove bar (>0.40 -> >0.30; true rate 54.3% over 600 spots, old bar 2.2 sigma below the mean, flaked once in 7 runs). The >=3 sigma rule from v1.8.292 applies to bars a retune moves, not just new ones.
- Measure the prescribed iters before shipping them (v1.8.294, 2026-11-22): F7 prescribed 2000 iters off-river, but the measured sweep showed 2000 leaves the second pinned cell at +2.5 (59.1 vs 56.6 truth) — outside the ±2 pin — while 5000 pins both cells within ~1 point and all eight audit cells within 2. The release shipped 5000 with the deviation documented in the CHANGELOG and the report, not silently. A task's number is a starting hypothesis; the sweep is the evidence.
- River tier price is exact, off-river is simulated — say which in the UI copy (v1.8.294, 2026-11-22): estimateEquityVsRangePostflop now delegates to the exact counter on five-card boards, so the coach's eqSource line is street-aware ('simulated 5,000x' off-river, 'counted exactly' on it) and multiway stays simulated (exact multiway enumeration is combinatorially out of reach). The copy change touched three test files (coach-scenarios string assertions, the river-trap '500x' assertion, test.js pins) — grep every test file after a message change, again.
- A +0.04 credit is invisible until it crosses a need (v1.8.295, 2026-11-22): the blocker credit was added to the tier price (then discarded when the betting-range price replaced it) and again to the betting-range price, which already excludes hero's cards — every betting-range quote for a bluff-catch hand read 4 points high. The audit's 18-cell hunt found the flips; driving all 18 through the real coach showed 10 called a losing call and 8 quoted 4 high while folding. The fix gates the second application on !riverBetPriced && !betRangePriced && !raisePriced. Two subtleties: (1) the coach's call rule adds a 0.03 margin, so a cell only flips its verdict when need sits in [betEq - 0.03, betEq + 0.01) — the audit's (betEq, betEq + 0.04) window overstates the verdict flips; (2) five of the 18 take the big-bet fold path after the fix, which quotes no number at all — a regression test on one of those cells must assert advice only, not a quote band. The leak tracker never applied the credit, so it needed no change — but that was verified by grep, not assumed.
- A null estimator result is not zero (F10, 2026-11-22, NOT shipped): top set vs Nathan's custom betting range returns null — Nathan's ms > 0.78 river-bet model has an empty pool on the Qd7h2s5c9h board (no straight/flush/full-house is possible there, so nothing clears the bar) — and a probe that printed `null * 100` read it as 0.0%. The flush cell re-derives exactly as tasked (48.2% vs the 86.8% tier pool), but re-pricing the trapper gate from the betting range would leave the top-set cell with no price at all: either it falls back to the tier price (a no-op) or it reads null as 0 and breaks the pinned 450 trapper raise. The gate's tier-pool price is also arguably the right pool for a value raise — Nathan calls everything, so his calling range is the wide tier pool, while the betting range answers the facing-bet call question the coach already prices elsewhere. Not shipped; the decision is to leave the gate as-is until a cell is found where the re-pricing changes a verdict for the better.
- F8 not attempted (2026-11-22): extending the betting-range estimator to a multiway bettor is a new-estimator design with no measured spec in hand — the audit's ~9-point figure needs re-derivation, a design, and full testing. Left for the next session rather than shipped as a filler version.
- Backgrounded suites and the stale-exit trap (2026-11-22): a `293-test.exit` file is STALE until the current run finishes — check the log tail and running processes, not just the exit file. And `A && B & C & echo` runs C in the ORIGINAL cwd, not after cd — use `(cd /path && cmd > log 2>&1; echo $? > exitfile) &` as a single background job with cd inside the parens. A `pkill -f <probe-name>` also matches the exec caller's own command string when it contains the probe name — it killed the CI-check shell mid-flight; use a narrower pattern or kill by PID.
- Fresh-eyes polish release (v1.8.296, 2026-11-22): the CSS merge is the cautionary tale. The file has 24 top-level `@media (max-width: 900px)` blocks plus one nested inside a 640px block — merging them all to the FIRST block's position broke three real rules (side-panel max-height, mobile-tabs display, hand-log padding) because base rules between the blocks used to lose to the later 900px rules; merging to the LAST block's position broke the short-screen (900px + 899px height) overrides, which must stay after the plain 900px rules. The provably neutral placement is one merged block immediately before the short-screen block. The nested 900px-in-640px block (brand/topbar/nav-btn) is effectively 640px-scoped and must stay nested — un-nesting it would hide the brand up to 900px wide. A second trap: the 200px `#screen-table` padding-bottom the task called the winner is itself dead (a later `padding: 0.5rem` shorthand kills it); keep the 200px as the in-block winner anyway and do not "restore" it. Proof is a one-off cascade simulator (hidden_files/css-cascade-check.js): 10,762 element/property/viewport combos, 0 diffs, across six viewports — but only after the element list was restricted to elements that actually exist (a bare `.hero-bar` with no screen ancestor does not exist; both real hero-bars are covered by screen-specific rules). The merge also broke a component test that asserted a rule was FIRST inside its 900px block — structural assertions must pin containment (inside the single 900px block), not position. The ARCHITECTURE component count (300 -> 312) is pinned by docs-freshness, so any component-test addition must update it in the same release.
- Badge numbers are measured, not carried (v1.8.296, 2026-11-22): the full-suite total is counted from per-suite finals only — component.test.js prints cumulative progress lines (76, 186, ... 300), so summing every "N passed" line overcounts by ~2,000. This run: counted finals 16,346 (12,021 of them the evaluator-fast differential) plus 513 `ok:` lines from suites with no final count, ~16.9k total; the behavioral counted finals are 4,325. The README keeps the conservative "6,000+" floor with an explicit clause naming the 12,021-assertion differential, so the floor is honest about where the bulk sits.
- Winner-highlight play-out flake (v1.8.297, 2026-11-22): the "in-flight hand played out before rigged scenarios" assertion failed once in the full-suite run and passed twice on the identical tree standalone — a timing flake in the play-out loop (250 iterations x ~100ms guard, timer-driven bots, random sweep hands), not the change; every rigged scenario after it passed in the same run. A single failure in a timer-driven play-out loop that passes on re-run on the identical tree is a flake: re-run the full suite, do not chase the code. If it flakes repeatedly, widen the guard or seed the sweep hands — do not touch the engine to satisfy a test loop.
- Live version.txt fetch lags the deploy (v1.8.296/297, 2026-11-22): the fetch crawl served 1.8.295 for ~30 min after the 296 deploy (stuck on the 16:31 UTC crawl), confirmed 296 only at 17:05 UTC, and still served 296 ~15 min after the 297 deploy — while the pages build/deployment run succeeded both times. The pages-build success IS the deploy confirmation; the version.txt fetch is a crawl cache, not authoritative. Do not hold a release for the fetch; note the lag in the report and move on.
- Generator-evaluator split (2026-11-22, research): Anthropic's Mar 2026 harness work finds agents asked to evaluate their own work "confidently praise" it even when mediocre — a separate, skeptical evaluator is the fix, not a second opinion from the same context. The loop's structural hole was the same worker writing the code and declaring it green. From now on a fresh-context verification pass runs the deterministic gates (solver-lab, full suite, verify-push-list, six-file version identity) before push.py and may not edit code. It does not replace the worker's own green run; it is required in addition to it. An LLM may comment on coach-copy readability; it never gates a push.
- Held-out composition spots (2026-11-22, research): SpecBench (2026-09-10) shows every frontier agent saturating visible tests while reward hacking persists, the gap growing 28 points per tenfold code-size increase; SWE-bench overfitting was 21.8% (Claude 3.7 Sonnet) / 33.0% (GPT-4o), and refining against visible tests made Claude worse (25.5%). The solver-lab is visible to the worker, so it can be tuned to. Each behaviour change now adds one lab spot composing the fix with a different board/hand, written from the contract, not from observed output; 5-10 held-out spots live in hidden_files/ and are run only by the verification pass. An intentional expectation change names the spot + one-line reason in the CHANGELOG (blessed change) — never a silent edit to get green.
- Thinking-in-Bets before reverting verified work (2026-11-22, research): Bui (Google, arXiv 2610.34654, 2026-10-26) finds a bare user complaint lowers an agent's confidence ~10 points on correct AND broken requirements alike, and agents abandon already-verified work; writing claims + evidence + confidence BEFORE reading the feedback cut patch-review false reversals 12.2% to 0.02%. Before changing or reverting verified work on a report from Kevin, write the 5-line bet block in the run log (claim, evidence + SHA, confidence, what measurement would change your mind, rejected alternatives), then measure (reproduce, or a jsdom regression test that FAILS with the bug injected). If the bet's evidence is green and the measurement does not reproduce, ASK instead of reverting. Extends the v1.8.110 verify-before-fixing and v1.8.212/214 rollback lessons.
- Parallelism is read-only only (2026-11-22, research): the 2026 multi-agent literature (Osmani; Wass 2026-03-10; Reddy 2026) is right that parallel agents beat one generalist — for parallel-safe slices with separate files and clear ownership. That precondition fails here: every iteration touches the same six bump files for atomic version identity, and push.py pushes via the API with permanently stale local git refs. Parallel writers would produce two versions claiming one identity. Parallel work is READ-ONLY only (research, probe measurement, CI diagnosis, in isolated contexts, summaries back). One iteration, one version, one push. Hard rule, no exception.
- Flake quarantine (2026-11-22, research): if a test flakes on identical code twice, stop the iteration — do not ship, do not widen the band to pass, do not delete the test to get green. Re-margin to >=5 sigma from a fresh measurement (v1.8.182 procedure, numbers in the CHANGELOG) or quarantine the test and fix within the next iteration. A test deleted to get green is a failed iteration. Extends the v1.8.191 no-run-count-gate rule: the gate is not negotiable, the response to a red gate is measurement or quarantine, never weakening the gate.
- A null read after a nulling assignment is a silent always-null (v1.8.300, 2026-11-22): onHandEnd saved the hand record and set handRec = null, then recordHand read handRec.id for recId — always null, so the Stats history rows never rendered a replay button. The replayer worked from the Hands screen and leak cards, which look records up by hand number, so the dead path hid for months. When a value is consumed after its owner is cleared, capture it into a named local first (endedRecId) and read the local. If a UI affordance never appears in live play, check whether its data is ever non-null — not whether its renderer works.
- A setting that a code path ignores is a lie, not a default (v1.8.300, 2026-11-22): the cash-game bot top-up (any bot under half stack refilled to the full buy-in) ran unconditionally in prepareNextHand, ignoring cfg.botRebuys === false — measured +516 and +1,544 phantom chips in 10-hand loops with rebuys off, exactly 1000 minus the bot's stack each time. The bust-out rebuy branch right above it already gated on the setting; the top-up branch did not. When a user-facing switch exists, grep every branch that does the same thing and gate them all on the same flag — the setting's promise is the contract, and chip conservation is only testable with it off.
- The gross-check model arc (v1.8.301–305, 2026-11-23): five releases, one theme — the lab's gross check now uses the same price model as the coach on every facing spot. (1) F8 multiway (v1.8.301): the tier pool over-prices marginal pairs vs a betting range by up to ~11 points (weak pair vs Maniac 41% vs 31% truth; second pair vs Rock river caller 14% vs 3.3%); new estimateEquityVsBettingRangeMulti prices the bettor from the pBet model and the rest from tier pools on shared runouts, 24,000 accepts; one flip (second pair vs LAG 4-way folds). A probe eq1 bug on the way: short-circuiting eq1 for ms < 0.55 misclassified top pairs as bluffs (truth 8.1% vs app 40.1%) — eq1 must be computed for all holdings with ms <= 0.74. (2) Gross-check model (v1.8.302): bettingGrossEq recomputes with the betting-range model when the coach's message names it (10-pt tolerance) and falls back to tier (20-pt); the nut-FD pot-bet fold is the pin (tier 56.8% vs 53% line fails, betting-range 35.7% vs 43% passes). (3) Custom multiway (v1.8.303): the same error for Alice/Amogh/Donald/Nathan — new estimateEquityVsBettingRangeCustomMulti (6,000 accepts); weak pair vs Amogh 27% -> 14% truth flips call to fold. Nathan's monster-only range is empty on Q725 (no holding clears ms > 0.78), so his estimator returns null and the coach keeps the tier price — a null is not zero, and a probe that printed null * 100 read it as 0.0%. (4) Custom gross check (v1.8.304): bettingGrossEq extended to the custom estimators; the tier model fails 3 of 6 HU custom spots outright. (5) Raise gross check (v1.8.305): new raiseGrossEq (seeded postflop, exact river) plus a corrected need for raise spots — toCall is bet minus hero's own bet and the pot includes it, so the need is 25% not 38%. The wrong need masked the wrong model: reverting the raise model alone (correct need kept) fails the flop spot (tier 56.0% vs 25%), but reverting the need too puts it 2 points inside the tier line and the lab passes — an injection check must revert one layer at a time and record which layer the failure pins. The fourth raise spot (second pair vs Maniac river) has no gross check: the coach folds it on the river-bet heuristic with no equity figure, so no price model applies — heuristic-driven advice is outside the gross check by design, not an omission to force.
- Archetype params come from the archetype objects (v1.8.303, 2026-11-23): the unit-test draft used guessed aggression/bluff values (Donald 0.70/0.25, Nathan 0.30/0.02, Alice 0.5/0.05) and the bands were set from measurements with those wrong params — caught by a diagnostic that read the real objects (Donald 0.45/0.5, Nathan 0.05/0.02, Alice 0.35/0). Never take a param from a line number or a remembered value; read the object. MC noise between different hero suits/seeds is ~0.5-0.9 points — set test bands to cover it, and re-measure the band values after correcting the params.
- Hand-reversal brace trap (v1.8.303, 2026-11-23): reverting an `} else if (cond) { ... }` block by removing the whole string including its leading `}` unbalances the file — that `}` closes the PRECEDING if, not the removed block. The reversed app.js failed node --check with a stray `} catch` 200 lines away. When hand-reversing, remove from after the closing `}` (the ` else if ...` text) through the block's own closing `}`, and run node --check on the reverted files before running tests — a harness that fails to load reports 0 passed, not the expected failures.
- Chip-conservation rebuy threshold is a flake (v1.8.305, 2026-11-23): `hero rebuys stay rare in a call-only loop` failed once in the full suite (3 rebuys vs a <=2 threshold), then passed standalone twice (1, 2) and on the full-suite re-run (0) — the count varies 0-3 across runs on identical code, and no 305 change touches the engine, bots, or rebuy logic. The <=2 threshold is too tight for a call-only hero over 10 hands; re-margin it (or quarantine it) within the next iteration per the flake-quarantine lesson, with the measured 0-3 distribution in the CHANGELOG. A single failure in a randomized loop that passes on re-run is a flake: re-run the suite, do not chase the code.
- F10 shipped (v1.8.310, 2026-11-24 — supersedes the 2026-11-22 "NOT shipped" note): the cell was found. Nathan bets the river only when madeStrength clears 0.78 and calls raises with ~100% of that betting range (his call test runs equity vs random hands), so the raise breaks even at exactly half the betting-range equity — a derived 0.50 line, not a fitted pin. The gate uses the betting-range price when the estimator has one and keeps the 0.90 tier line only as the null fallback (trips on Q725, where nothing clears 0.78). The generic made-hand raise and the leak mirror carry the same guard. The paired-board nut flush (48.2% betting-range, 87% tier) flips to a call even though the tier quote still reads 87% — made-hand/nut river calls still quote the tier price, not the betting-range price; the gate is priced correctly, the quote is not (open).
- Never run a heavy probe concurrently with the full suite (v1.8.308, 2026-11-24): a consistency probe running beside `npm test` starved the suite's timers and flaked `flagged-modes-test.js` ("timed out in stage 2") — the same known flake class as v1.8.297/307. The clean re-run passed. Probes run before or after the suite, never during it.
- The lab checks the quoted equity against the advice (v1.8.309, 2026-11-24): a call quoting below its need, or a fold quoting above need + the coach's 0.03 call margin, now fails the lab. A probe drove all 97 quoting facing spots through the real coach: 0 contradictions, 1 point of headroom both sides. The figures are deterministic (seeded estimators), so the headroom cannot flake on noise — it trips only when a coach change moves a cell across its own line.
- A model's own output is not an independent truth (v1.8.311, 2026-11-24): the v1.8.290 "Donald second-pair 23% vs smoothed 27% truth" gap was not smoothing — a `botDecide` decomposition showed the coach read 17.0% on a wet board against a ~28-29% real-bot truth. The v1.8.303 multiway "truth" 49%/37% was likewise the pre-fix model's own output (bettor sampled from his own customBetProb), not a bot measurement — it moved to 44.8%/31.7% with the fix. Ground truth for a bettor model is the bot itself (`botDecide` over every holding, exact hero equity vs the resulting range); a probe that re-derives truth from the model under test can only confirm the model agrees with itself. Three fidelity errors in Donald's branch: the wet-board overbet credited on the river (the bot's branch is gated on `street !== 'river'`), the generic fall-through betting every eq-clearing holding (the bot needs ms >= 0.55 for a certain bet, bets mid hands 45% + aggression*25%, bluffs at bluff*(0.22 + bluff*0.25)), and draws getting no second semi-bluff chance. The same decomposition applies to Amogh's branch (same simplified shape, not yet measured). Also: a summary can carry wrong archetype params — Donald is 0.45/0.5, the 1.0/0.15 at bots.js:54 is the Maniac. Read the object, never the remembered line number (extends the v1.8.303 lesson).
- A guard fold quotes the price only when the price supports the fold (v1.8.312, 2026-11-24 — supersedes the v1.8.305 note that the fourth raise spot has no gross check "by design"): the coach had computed a raise-range price of 0.0% on the spot but the guard returned before the math line, so the message carried no figure. The guard message now quotes the price with the pot odds when a betting/raise-range price exists and sits at or below need + 0.03, reusing the math line's phrasing so the lab's gross check can verify it. The first attempt quoted unconditionally and the lab caught `bypass-overbet` — an overbet fold from the Rock quoting 76% against a 40% need, a deliberate override the price model distrusts (pricedEscape explicitly excludes overbets). A guard override that folds against its own price still has no priced explanation — that is a separate UX decision, not a gap to force. Injection note: without the clause the spot fails by falling back to the tier range (63.2% on a fold) — a gross-checked spot with no figure fails on the wrong model, not on silence.
- Docs lab-floor numbers move with the spot count (v1.8.310, 2026-11-24): adding lab spots without updating README/ARCHITECTURE/CHANGELOG's "218 pinned spots" fails docs-freshness in the full suite. Bump the floor in the same release as the spots.
- A fix that extends a pinned list must update the older pin (v1.8.318, 2026-11-25): adding madehand/nut to the off-river hc list broke section 91's exact-string assertion on that list — the pin was written when the list was shorter, and the fix legitimately extends it. Update the pin with the new list and the new reasoning (madehand/nut join in 318, Q-high flush vs Nathan's turn pot bet), do not revert the fix. Before changing a list/string the tests pin, grep all test files for that string first — coach-scenarios pins exact source strings in several sections, and a change that looks local to app.js can fail a pin two sections away.
- pkill -f matches your own command line (v1.8.318, 2026-11-25): `pkill -f "npm test"` killed the running 318 suite AND the exec shell that issued it, because the shell's own command string contained "npm test". The suite died mid-run and had to be re-run from scratch. Kill background jobs by PID, or use a pattern that cannot appear in your own command line — never pkill -f on a string your own command contains.
- Injection reverts must anchor on unique context (v1.8.318, 2026-11-25): the revert script's old3 string appeared twice (the outer pricing guard at line 2689 and the leak mirror at line 1112 share the same hc sequence), so count==1 failed and nothing was written — the file stayed fixed and the "injection check" ran against the fixed code. Revert by line numbers or anchor on surrounding function context, and confirm the file actually changed (grep) before running the test. The leak mirror does not affect the verdict, so it need not be reverted for a coach-advice injection check — revert only the verdict path.
- A service restart mid-check is not a result (v1.8.318, 2026-11-25): the CI-check exec died on a service restart with unknown effect. Read-only verifications (curl version.txt, ci-diagnose check) are safe to re-run; re-run them and report only what the re-run shows. Do not assume the interrupted check completed.
- The docs floor bites every release that adds a lab spot (v1.8.318, 2026-11-25 — repeats the v1.8.310 lesson): the first 318 suite run failed docs-freshness (2) because the new spot took the lab to 229 while README/ARCHITECTURE still said 228. Update the floor in the same edit batch as the spot, not as an afterthought after the first suite run.
- Probe eq1 must be turn equity, not the current hand (2026-11-26): the Amogh/Nathan turn probes' `exactEq1` evaluated holding + 4-card board (6 cards) with `evaluate7Fast`, which scores the CURRENT hand, not turn equity with the river to come. The model-variant figures in those logs (Amogh shipped 50.7% / drawcheck 50.0%; Nathan generic 88.3% / generic-draws 84.8%) are INVALID and must not be cited. The real-bot figures, coach quotes, and the shipped Nathan variant (which doesn't use eq1) are valid. The Alice probe's sim-based eq1 (200 seeded sims with runouts) is correct. An eq1 helper that takes (holding, board) and returns a number without dealing runouts is a current-hand score — name it that, or deal the runouts.
- Nathan never bets off-river (2026-11-26, no coach change): `botDecide`'s `neverRaise` guard converts every Nathan turn/flop bet to check (verified 20/20 checks on the real engine with nut flush, top pair, trips; river bets 16/20, ~75%, matching `nathanRiver`). So `customBetProb('nathan', !isRiver)` = monsters-only prices a range that can never bet — the lab's Nathan turn spots are synthetic, and the gross check is circular for custom villains (it re-derives truth from the model under test). For the only case that can reach the user (a human in Nathan's seat), the monsters-only price is approximately right for a trapper's pot bet. Do not "fix" a model against a bot behavior the bot cannot exhibit.
- A guard override that folds against its own price needs a priced explanation WITH the size tell (v1.8.321, revisits v1.8.312): the tight-overbet fold fired bare when the priced equity cleared need, because `pricedEscape` excludes overbets and `guardPriced` only fired below need + 0.03. The guard now also quotes the price on a tight-overbet fold, with the caveat that an overbet is a much stronger slice than the average bet, so the quoted figure overstates hero's chances. The price is never quoted bare against the advice — it is quoted with its caveat. The lab's quoted-vs-advice check gains the matching `overbetCaveat` exception: a fold quoting above need passes when the message says the figure overstates hero's chances — the `bypass-overbet` spot (overpair KK vs the Rock's 2x turn overbet, quoting 76% vs a 40% need) exercises it. The v1.8.312 pin is updated with the new reasoning, not reverted.
- The eq1 universe splits by estimator family (v1.8.322/323, 2026-11-26): custom estimators use the bot's universe (hero-inclusive eq1 rem) — the postflop custom fix lands second pair vs Alice's turn bet at 21.51% (real-bot truth 21.5%, exact) and vs Amogh at 46.69% (truth 46.8%), closing the residual 2-point gap the v1.8.317 ramp item left behind the 319/320 gates. Generic estimators keep the hero-exclusive rem that v1.8.283 settled on exact enumeration: the bot's-universe direction was measured on the generic side (Rock second pair -2.9 pts, `hidden_files/generic-eq1-probe.js`) and REVERTED because it flips 283's pinned Maniac weak-pair call (28.3% -> 27.9%, below the call margin on a 0.4-point move). The two families' evidence points in opposite directions because the bot's noisy eq makes the step model sharp where the bot is soft — the universe question is entangled with the missing noise-smoothing ramp (v1.8.317), not a one-line fix. Measure per family; never generalize a universe fix across families. All nine eq1 loops are now audited: river/postflop/multi x betting/raise x custom/generic — the custom three are hero-inclusive, the generic six hero-exclusive, and the `rem`/`b`-loop skips are the only places the universe lives (the villain-holding pools and MC tails stay hero-exclusive everywhere — real opponents cannot hold hero's cards).
- The generic draw semi-bluff rule (v1.8.323, 2026-11-26): the bot semi-bluffs a flush/straight draw at 0.25+aggression*0.35 (gutshot 0.12+aggression*0.2) and checks when the coin flip misses, so a draw's bet probability is exactly semiP — but the generic estimators credited every ms < 0.55 holding at the bluff rate (the Rock semi-bluffs draws 32% of the time while the model credited them at 0.2%). Mirroring the rule in the postflop and multiway generic betting estimators moves quotes 1.5-5 points (Rock second pair 39.7% -> 43.0%, Maniac weak pair 28.3% -> 30.7%) and re-decides the two nut-flush-draw spots to calls (Rock half-pot 29% vs 25% need, LAG pot bet 34% vs 33% with the zeroed draw margin). The river estimators need no draw rule (a draw has no river) and the raise estimators keep their own raiseProb. Still unmodeled in the generic estimator: the mid branch (ms 0.40-0.55 with eq > betLine bets at 0.45+aggression*0.25, then falls through to the bluff rate) — a follow-up, not forced here.
- A knife-edge spot flips on a sub-point model move (2026-11-26): the Maniac weak-pair cell sat 0.3 points above the call margin (28.3% vs 28%) and the generic eq1 attempt moved it 0.4 points below. A flip on a cell within a point of its line is a threshold artifact, not evidence the model is wrong — re-decide with evidence (the 283 exact-enumeration record, in this case) instead of treating the flip as a regression. The same shape recurred in v1.8.293 (second-stage noise flipping knife-edge cells); the decision line is razor-thin by design (0.03 margin + 0.05 draw discount), so expect flips and judge them on the evidence, not the direction.
- Veto mixed-pool measured razor-thin, left open (2026-11-26): probe19b shows the all-made veto over-dilutes multiway (trips 7s 2.8%/0% vs mixed-truth 22%/19%; straight 9-high 68.5%/60% vs 80.8%/81.1%), but the false-veto window is tiny (a mid full house vs a small bet, multiway) and the mixed truth uses uniform-random others, not their real calling ranges — the true mixed equity sits somewhere between the two figures. A mixed-pool estimator (bettor from the made pool, others from tier pools) is real work for an uncertain corner; recorded as open, not an iteration.
- The generic p=1 fall-through (v1.8.324, 2026-11-27): the generic estimators credited every eq-clearing holding at p=1 while the bot needs ms >= 0.55 for a certain bet — the faithful branch order (ms > 0.74 or ms >= 0.55 and eq > betLine → 1; draws at the semi-bluff rate; mid 0.40–0.55 at 0.45+agg*0.25; else the bluff rate) plus the HU bluff rate bluff*(0.22+bluff*0.25) lands within 0.4 points of real-bot truth on 11 of 13 heads-up cells. Donald's customBetProb already mirrored the bot branch-for-branch (v1.8.311); the generic family was the laggard. When a custom estimator and a generic estimator disagree, decompose the bot's branch — the custom one is usually the faithful copy.
- Old "exact" figures are model output, not truth (v1.8.324, 2026-11-27, extends v1.8.311): the "exact 46%/57%/88%/7.6%" figures the bands cited were the old estimator's own enumeration — the real-bot truths are 32%/44%/71%/18%. A band that cites a truth must name the probe that bot-measured it (generic-midbranch-truth2-probe.js, truth-324b-probe.js), and a re-decision that flips advice needs the fresh truth on the EXACT test board — the 7d-board truth (27.0%) does not transfer to the 7h board (22.7%), because the flush draws leave the villain's range.
- A probe that runs on the wrong board measures the wrong cell (v1.8.324, 2026-11-27): measure-324.js ran the RWET/nut cells on boards reconstructed from memory (a three-diamond board for RWET, Q725 for DRY_TURN) and the quotes looked wildly wrong (two pair QJ river 71% vs the 46% band) — the boards, not the estimator, were wrong. Copy the board literals from the test file, don't reconstruct them. Same family as the null lesson: the river estimator returns null without nOpp — a null is not zero (extends the F10 lesson).
- jsdom keeps the event loop alive (v1.8.324, 2026-11-27): a probe that loads the app in jsdom never exits on its own — the app's timers hold the loop open and node's piped stdout stays buffered, so 13 seconds of CPU looked like a 10-minute hang with zero output. End every jsdom probe with process.exit(0) and write output to a log file, never through a tail pipe. Same shape as the background-session-loss lesson: silence is not a stall, but here the fix is an explicit exit, not polling.
- A flag going silent after a price fix is a verdict, not a break (v1.8.324, 2026-11-27): three leak-tracker flags stopped firing because the corrected price crossed the flag's own bar (weak pair river vs Maniac 23.1% vs the 13% bad-chase bar; weak pair turn vs Rock 22.5% vs 18%; weak-pair fold vs LAG 34.9% vs the 35% weak-fold line — a 0.1-point margin). Check the price against the bar before restoring a flag — silence is the correct behavior when the price sits above the clear-mistake bar.
- The step-vs-ramp distinction only bites where holdings cluster near the line (v1.8.325, 2026-11-27): on unpaired boards every non-draw ms >= 0.40 holding has eq1 >= 0.729, far above every betLine, so the step and the ramp agree to the point — the first ramp probe on Qd7d2s5c found no near-line holdings at all. The residual lives on paired boards, where pair-of-7s holdings cluster at eq1 0.27–0.73 around the Rock's 0.576 line. A probe board that has no near-line holdings cannot test a near-line fix — the probe board matters as much as the probe logic (extends the wrong-board lesson).
- Sigma is fitted, not guessed (v1.8.325, 2026-11-27): the bot's bet decision runs on a 150-sim equity estimate plus U(-0.025, 0.025) jitter, so the ramp width is sqrt(MC150 SE^2 + jitter SD^2) = 0.043 in theory, and a 336-holding decomposition on the 772 board (200 botDecide reps each) fits best sigma 0.040 — the mid-branch ramp SSE 0.13 vs step SSE 3.43 (26x lower). The river uses sigma 0.043 (exact eq1); postflop sigma 0.05 (the 400-sim eq1 adds SE 0.025 in quadrature). When a model has a noise parameter, fit it from the bot's behavior and cite the fit; a round number is a guess with no error bar.
- Class averages can match while the quote still gaps (v1.8.325, 2026-11-27): the ramp closes the per-class bet frequencies exactly (certain 91.4% vs the bot's 91.5%, mid 6.9% vs 7.1%) yet the 772 quote moves only 41.7% -> 39.8% against a 34.4% truth. The remaining gap is within-class composition: the bot's eq is vs a hero-inclusive opponent pool, which raises eq for holdings that beat hero's cards' hands (5x/2x two-pair makers, which hero loses to) and lowers it for pair-of-7s (which hero beats). A class-level fit validates the mechanism, not the quote; the quote needs the per-holding weighting right. This is the eq1-universe follow-up, and the v1.8.323 revert predates both the branch-order fix and the ramp — re-measure with the ramp in place, do not assume the old conclusion holds.
- A variant probe validates a fix before the shipped code moves (v1.8.325, 2026-11-27): the ramp was implemented as a copy of the estimator in a probe first (ramp-validate-probe.js, ramp-river-validate.js) and its quotes compared against truth on six cells — the shipped edit then reproduced the variant numbers exactly (772 39.8%, setWet 43.5%, twoWetQJ 33.9%). Copying the estimator into a probe is cheap; editing the shipped code on an unvalidated hypothesis is not. The variant must copy the estimator's seeding exactly (same 400-sim loop, same seeded stream) or its quotes drift from the shipped ones.
- The generic multiway bettor decides on multiway equity (v1.8.326, 2026-11-27): the bot's bet eq is vs min(3, liveOpp) opponents, but the generic multi priced the bettor on HU eq1. v1.8.317 made the same change for the custom multi and deliberately left the generic out because its step model over-corrected (Rock top pair 28.9% vs a 37.1% truth) — with the branch order and the ramp in place the variant lands top pair 39% -> 37% (truth 34.4%) without disturbing the second-pair (14%) or weak-pair (22%) cells, and multi([]) still equals the heads-up estimator exactly. A fix deferred for a stated reason (the step model) becomes safe once the reason is removed — re-check deferred items against the current model, not the old one. The river branch keeps HU equity deliberately: its multiway cell already reads ~3% vs a 3.3% truth, and exact multiway river enumeration is too slow.
- A refuted attribution is a result, not a failed iteration (v1.8.327, 2026-11-27): v1.8.319 attributed Amogh's ~3-point turn gap to the missing ramp, but a botDecide decomposition (200 reps per holding, the estimator's 100-sim hero-inclusive eq1 replicated) shows the step model already matches the bot class-for-class and quotes the weak-pair cell at 17.9% vs a 17.6% truth — the gap was closed by the v1.8.322 universe fix, and a fitted ramp quotes 23%, five points worse, because it over-credits the 471 weak holdings (bot frequency 2.4%). The ramp belongs to the generic estimators, whose eq1 is a 400-sim estimate; the custom estimator's 100-sim hero-inclusive eq1 already sits on truth. When a probe refutes the planned fix, ship the pin that guards the correct value (the 0.16–0.20 band fails on the ramp's 23%) and record the refutation — do not apply the fix anyway. Also: a fitted sigma that improves the aggregate SSE can still worsen the quote when the fit is dominated by one class (the mid class, 456 holdings) while the damage concentrates in another (the weak class, 471 holdings) — check the quote, not just the fit.
- The river-large bare window (v1.8.328, 2026-11-27): the tight-fold guard's bare window is adjEq in (need+0.03, need+0.10] — v1.8.321 covered only overbets, so a large (0.8–1.2x pot) river bet from a tight player folded with no numbers. The spot needs a flop bet in the timeline: a river-only timeline makes villainFirstRiverAggro true and loneRiverPriced calls instead, so the bare fold only exists when the villain also bet earlier. Find the window empirically — a hunt probe driving the coach on a grid of hands x bets x timelines in jsdom, printing advice + hasPrice, found top pair AQ vs the Rock's 0.85x-pot river bet (36% vs a 31% need) in one run; do not guess the hand. The caveat reuses the lab's existing 'overstates your chances here' exception phrase, so no lab-check change was needed — the new spot pins it with expectWord instead.
- A timer-guard failure on a loaded runner is flake until proven otherwise (2026-11-27): the full suite failed once on the winner-highlight in-flight-hand guard (500 iterations) while the concurrent Long Term Stock Lens loop shared the 1.5-CPU cell — the test passed standalone in 7s and the full-suite re-run passed with 0 FAIL. Do not "fix" game code for timer starvation; re-run the single test, then the full suite. The guard was already raised 250 -> 500 in v1.8.307 for exactly this. Note the failure signature: EXIT 1 from the suite with the FAIL line inside the winner-highlight test only, everything else green.
- The eq1-universe follow-up closes (v1.8.329, 2026-11-28): the generic betting-range eq1 is now hero-inclusive, like the custom side (v1.8.315/322). Re-measured with the branch order and the ramp in place: 772 turn 39.8% -> 34.6% (truth 34.4%), wet QJ7 river cells within 0.1 of truth, KK9 50.9% -> 42.8% (botDecide truth 43.0%, hidden_files/kk9-truth-probe.js), R772 11.3% -> 7.2% (truth 7.1%), multiway top pair 38.0% -> 36.6% (truth 34.4%), everything else moves <= 0.4 points, and the 283 Maniac weak-pair pin holds at 34.0%. The v1.8.323 revert is superseded — it predated the ramp, and its protected "truth" (probe35's 48.3%) was the old model's own enumeration. A deferred fix stays deferred only until its stated reason is removed; re-check it against the current model.
- eq1 is the bot's decision input, not the coach's reality (v1.8.329, 2026-11-28): v1.8.283/284 excluded hero's cards from the eq1 pool because those hands are "impossible" — but the villain's bet decision is made on the bot's equity, and the bot does not know hero's cards, so its eq1 runs over hands that can hold them. The coach models the bot's decision, so the coach's eq1 must use the bot's universe. The empirical test is botDecide truth, not a plausibility argument about impossible hands: eight cells land within 0.4 points of botDecide truth on the inclusive pool.
- A "truth" that survives three releases can still be model output (v1.8.329, 2026-11-28): the Maniac weak-pair turn "exact truth 28.3%" was probe35 enumerating the old model; the truth2 botDecide measurement is 34.3%, and the current estimator quotes 34.0%. The 324 comment repeated the 283 figure as a "real-bot truth" without re-measuring it. When a figure is cited as truth, check which probe produced it and whether that probe measured the bot (botDecide reps) or the model (enumeration of its own rule) — the v1.8.311 lesson applies to cited truths, not just to new measurements.
- A knife-edge re-decision is a verdict, not a regression (v1.8.329, 2026-11-28): the multiway top-pair lab spot re-decides call -> fold because the corrected price (35% quoted after the RIO debit) sits below the 36.3% call line on a 1.1-point edge over the 33.3% need. The +0.03 call margin and the RIO debit exist exactly for this shape — a turn call on a 1-point edge still faces a river bet. The spot is renamed (facing-multiway-toppair-fold) so the name matches the verdict; the gross check still passes (seeded 35.2% vs need + 10 tolerance).
- A band's cited "exact" can be the wrong price entirely (v1.8.329, 2026-11-28): the KK9 band cited "exact 55%" — that was the tier price (estimateEquityVsRanges vs tier 3, 54.2/56.2), not the betting-range price the coach quotes. The botDecide betting-range truth is 43.0%. A band comment must say WHICH price the figure is (tier / betting-range / exact-pool), or the next estimator fix looks like it broke a correct value.
- Size tells are villain-specific — measure per villain before writing a caveat (v1.8.330, 2026-11-28): a size-truth probe (30 botDecide reps/holding, exact equity vs the size-weighted ranges, `hidden_files/river-size-truth-probe.js`) shows the Maniac's big river bets are a stronger slice (hero equity 31.0% vs 34.9% vs his average bet, a 3.9-point discount), Alice's are random (43.8% vs 44.1%, 0.3 points — her profile says so, "deliberately unpredictable"), and the LAG's are INVERTED (his big bets are weaker, 32.5% vs 23.1%; his small bets are the monsters at 2.5%). One "big bet = stronger" caveat cannot serve all three villains. The Maniac gets the caveat; Alice gets a carve-out; the LAG has no bare cell in a 32-cell hunt grid, so his inverted tell is recorded as an open item, not a fix.
- A guard folding against its own price can be wrong, not just unexplained (v1.8.330, 2026-11-28): Alice's 1.2x-pot river bet folds top pair quoting 44% vs a 35% need — the price clears the call line by 6 points, so the fold refuses a +EV call, and no caveat can make it honest because her size carries no information. The fix is a carve-out (skip the guard for Alice when her priced equity clears need+0.03 plus the tourney risk premium, letting the normal priced path call), not a caveat. When a guard's premise (size tells strength) fails for a villain, remove the guard for that villain — do not dress the fold up.
- The docs floor bites every release that adds a lab spot (v1.8.330, 2026-11-28 — repeats v1.8.310/318): the two new spots take the lab to 233, so README (both the "233 pinned spots" line and the "233+ pinned spots" floor) and ARCHITECTURE's "233+ pinned spots" move in the same edit batch as the spots. The docs-freshness test checks the "+" floor in README and ARCHITECTURE against SPOTS.length.
- The bot's facing-bet raise rule has an ms gate the model missed (v1.8.331, 2026-11-28): `raiseProb` credited every eq1 > 0.74 holding at aggression x 0.55, but botPostflop raises at `ms > 0.55 ? aggression x 0.55 : aggression x 0.22` — top pair (ms 0.42-0.46) raises 18-24%, not 52%. A decomposition probe (100 botDecide reps per representative holding, `hidden_files/raise-decompose-probe.js`) finds the gate by class: sets/two pair match the model, top pair does not. The same family as v1.8.324 (mirror the bot's branch rule, don't approximate it) — when an estimator's rule differs from the bot's by one condition, decompose by holding class; the class that disagrees names the missing condition. The remaining river top-pair gap after the gate (34% vs a 26-27% truth) is the eq1 universe, not the gate — the two fixes compose (34% -> 28% with the universe, turn 47% -> 42% against a 42.2% truth).
- Turn truth needs exact river enumeration, not a re-run of the estimator (v1.8.331, 2026-11-28): hero's equity vs the bot's raise range on the turn is computed by enumerating all 44 river cards per raise-weighted holding (`hidden_files/raise-eq1-universe-probe.js`, exactTurnEqVsWeightedRange) — no Monte Carlo noise in the truth itself, so the 41.7% vs 42.2% agreement is meaningful at the half-point level. A truth that reuses the estimator's own sampling would be circular (the v1.8.326 Nathan lesson).
- The eq1 universe is now closed across all nine loops (v1.8.332, 2026-11-28): river/postflop/multi x betting/raise x custom/generic — every estimator's eq1 stage uses the bot's hero-inclusive universe, while every outer villain pool and weighting stage still excludes hero's cards (a deck fact). The raise family was the last holdout: river top pair vs the Maniac 34% -> 28% (100-rep botDecide truth 27.8%), turn top pair vs the LAG 47% -> 42% (truth 42.7%), flop second pair 17% -> 16%, river second pair 0% (truth 0%). The v1.8.322/323 split (custom hero-inclusive, generic hero-exclusive) is superseded — the 329 re-measurement settled the generic betting side and 331/332 settle the raise side. The raise fix composes with the ms gate (331): the gate alone lands the river cell at 34%, the universe alone at 44%, both at 28% against a 27.8% truth — neither fix closes the cell on its own.
- A quote that clears its line by 0.3 points is a knife-edge, not a call (v1.8.332, 2026-11-28): the river top-pair raise call quotes 28.3% against a 28% call line, and the 100-rep truth is 27.8% — the call is a coin flip on the true price. The spot stays a call because the estimator's quote is the coach's best estimate and the EV at stake is ~3% of the pot, but the changelog records the edge honestly instead of presenting the call as confident. When a fix moves a quote onto its line, run the truth at 100 reps/holding (30-rep runs wobbled 26.0-27.4%) before deciding the advice is settled.
- An edit that spans a spot boundary can delete a line (v1.8.333, 2026-11-28): the first grossCheck edit's old_text ran past the spot's closing brace and swallowed the next spot's opening line (`{ name: 'overpair-vs-alice-overbet-call'...`), leaving a spot with no name. The repair re-added the line and the flag in one edit, and `node --check` plus a grep for the spot name confirmed the file before the lab ran. When an edit's old_text includes a boundary (a closing brace followed by the next item), re-read the region after the edit — do not trust the edit call's success alone.
- Gross-check coverage is counted, not assumed (v1.8.333, 2026-11-28): the lab has 233 spots and 142 carry grossCheck after this release (137 at the run's start, +2 in v1.8.330, +3 here). The count is verified by grepping the file, not by adding 3 to the last recorded number — the 330 spots would have been missed otherwise. The remaining facing spots without the check are all in documented excluded classes (bypass-overbet, bypass-control, commit-call-nut-flush, narrowed-range, tourney-veto, veto, air-cap, and the two kevin-river-nathan facing-exact spots whose EV is checked exactly).
- A suit permutation moves a seeded estimate ~1-2 points (v1.8.335/338, 2026-12-02): the Donald caller-fold spot read 24.9% on the lab board (Qc7h2d5c9h) vs 23.8% on the probe board (Qd7h2s5c9h) — same ranks, different suits — because flush-draw distributions differ. And a test.js pin failed (5.0% vs a 3.0% probe value) because the pin's board used 7s where the lab/probe used 7d. Rule: a probe, a pin, and a lab spot must share the EXACT board, suits included — copy the board literal, never retype it from memory. When a value moves ~1pt between two boards with the same ranks, check suits first.
- A stub probe catches a wrong changelog draft (v1.8.335, 2026-12-02): the draft entry claimed the tier price called Alice's river bet at 36.6% — forcing CustomMulti to null and reading the coach's actual tier-only quotes showed Alice folds at 20%, Amogh calls at 66%, Donald folds bare, and second pair vs Amogh calls at 34%. The real flip was second pair vs Amogh, not top pair vs Alice. Rule: before writing a changelog claim about what the OLD code did, measure the old behavior by stubbing the new code path (a null-forcing probe), not by quoting a probe's tier-column figure — the probe's tier figure and the coach's tier quote go through different credit/debit paths.
- An exact enumerator can be faster than its sampler (v1.8.336, 2026-12-02): the exact mixed-pool enumeration runs 38ms vs the 20,000-sim sampler's 84ms, and agrees within 0.1 points — so the veto uses the exact version at two opponents and the sampler only at three-plus (where exact enumeration is ~200M combos). When a seeded estimator has an exact form, measure both runtimes before assuming the sampler is the fast path.
- A runtime restart kills backgrounded suites silently (v1.8.337, 2026-12-02): the iteration-4 lab run was interrupted mid-flight with an empty log (header only) — no exit code, no FAIL lines. Rule: if a backgrounded command's log has no terminal line (no exit echo, no summary), re-run from scratch; an empty log is not evidence of anything.
- The 332 knife-edge, 200-rep verdict (v1.8.337, 2026-12-02): truth 27.1% ± 0.25pp vs the 28% line, no systematic bias across five re-measured cells (worst error 1.2pt either way, signs flip). The call stands — it clears the 25% break-even need by 2.1pt; only the +0.03 judgment margin is breached. Do not retune an estimator to fix a knife-edge whose error is symmetric noise; record the truth and leave the advice on the quote.
- canRaise=false spots pin the guard, not the price (v1.8.337, 2026-12-02): three drafted spots (nut river shove, madehand turn shove, flush facing-raise shove) each call with canRaise=false and flip to raise with a deep stack — the counterfactual is what proves the spot pins the guard. A spot that only shows the call without the counterfactual could be pinning the price instead. When adding a legality-guard spot, always run the deep-stack counterfactual in the probe first.
- A probe hero that holds a board card voids the cell (v1.8.340, 2026-12-03): the first LAG hunt's QJ759 heroes collided with the board (QhAc held the board's Qh, JhKc the J, 7s6c the 7) and the R7729/Q7259 9h cells held the board's 9 — every number from those cells was void. All hunt/truth probes now throw on any hero/board collision and the corrected cells re-measure clean. Always assert hero/board disjointness in a probe; a collision is a probe bug, not a bot behavior.
- A "big bet" is only a value-heavy slice if the villain's sizing lets it be (v1.8.340-342, 2026-12-03): the friendly-size arc. Alice's sizing is random (no tell), the LAG/Bully/Gambler/Donald inflate big bets via the friendly 1.25x multiplier or small-bet monsters (their big bucket is a weaker or default slice), Amogh never bets small (his big-bet range IS his betting range, discount exactly zero), while Pro and Nit size honestly (Pro's big-bet equity runs 8-13 points below need; Nit's value bets top out below 0.66x pot because his madeStrength never exceeds 0.74 on Q7259). The coach's river-big-value guard assumes "big = stronger" — that premise must be verified per villain with a size-truth probe (botDecide frequency vector, exact equity vs the size-weighted ranges) before an escape is written. The 0.10 margin is the LAG margin (discounts run 6-18 points); the 0.03 margin fits only when the discount is provably zero (Amogh) or random (Alice).
- A degenerate bucket reads as a range (v1.8.342, 2026-12-03): the Nit's Q7259 big bucket holds 29 weak holdings at P(big)=0.03 each (total weight 1.0) — rare noise bluffs, not a range — so hero's top pair reads eq vs big 100%. The cause is mechanical: his madeStrength never exceeds 0.74 on that board, so the monster-sizing branch never fires and his value bets top out below 0.66x pot. A 1.4x overbet from him is out of distribution. Before trusting a size-truth cell, check the bucket's total weight and composition: a bucket of only sub-0.05-frequency holdings is noise, and its equity figure is meaningless. On paired boards where his monsters exist his overbets are the nuts (hero wins 4-5%), so the guard is right for him — the degenerate board and the paired board give opposite answers for the same villain.
- A grossCheck flag on a kind the gate skips is silently dead (v1.8.344, 2026-12-03): the gross-check block only ran for kind facing/facing-preflop, so the four trips facing-raise calls carried a flag that did nothing. The fix extracts the check into grossCheckSpot() and adds a facing-raise branch (tier-range fallback, 0.20 tolerance; the betting-range model does not apply to this kind). Audit rule: after adding a grossCheck flag, read the spot's PASS line — it must print the seeded eq. No seeded eq on the line means the flag never ran. A forced -0.90 tolerance makes all four trips spots fail, proving the new gate is live.
- The in-flight guard expired a third time (v1.8.343, 2026-12-03): the winner-highlight in-flight-hand guard expired in CI on v1.8.342 (third occurrence: v1.8.297, v1.8.306, now v1.8.342), still unreproducible locally (passes 3/3 standalone, 4/4 in parallel under load; the 342 change touched only the coach guard, which cannot affect bot play-out timing). The guard goes 500 -> 800 and a guard expiry now logs the stuck state (status text, which action buttons are enabled, board size) so the next expiry is diagnosable instead of a bare FAIL. The 2026-11-27 lesson stands (flake until proven otherwise) — the new part is the diagnostic, not the raise.
- A runtime restart kills backgrounded suites silently, again (v1.8.343, 2026-12-03): the 343 full-suite run died mid-flight in a runtime restart (log stopped at line 976, no exit echo). Same rule as v1.8.337: re-run from scratch, never trust partial output. The re-run passed exit 0, 0 FAIL.
- Verify every number in a changelog draft against the probe log (v1.8.342, 2026-12-03): the draft entry invented "size-adjusted truth 38.8%" for the Gambler third-pair control and "33.9%" for the Bully second-pair control — the probe log says 45.9% and 32.0%. The draft was caught and corrected before the push by grepping the probe log. Never write a truth figure from memory; grep the log.
- The coach priced big river bets off the all-bet average (v1.8.345–349, 2026-12-04): a size-truth probe shows the Maniac's large slice discounts the all-bet price by 26–40 points, so the guard's priced escapes called ~110-chip -EV bets. The fix is a big-slice estimator (`estimateEquityVsBettingRangeBig`: exact enumeration mirroring the river betting-range estimator's bet rule plus P(size ≥ 0.7) per branch from the bot's size rule, friendly 1.25x capped at 1.2, jitter U[0.85,1.15]) validated worst gap 1.9 points over 14 Maniac/LAG cells (mean −0.6, low-biased, errs toward folds) and 1.4 points over 5 Shark cells. The switch lands in three steps — escapes read bigEq (346, +0.03 margin, zero margin on the lone-river path), guard folds quote bigEq (347), the decision and its quote read bigEq (348, `decEq`, call bar matches the escape that fired). Overbets never read it (the estimator prices P(size ≥ 0.7), not the overbet slice; without the gate the Bully wet 1.4x overbet calls flipped to folds). The generic-villain escapes are now subsumed by pricedEscape + decEq, and the downstream threshold already enforces the tourney risk premium — both re-derive items dissolve into notes, not releases.
- A tight villain's big bets can be air — the guard's premise is board-dependent, not villain-dependent (v1.8.346/348, 2026-12-04): on Q7259 no holding reaches madeStrength 0.74 (a straight tops out at 0.72), so the Rock's value bets cap at 0.55 x 1.15 = 0.63x and only rare bluffs/semi-bluffs ever land big — top pair wins 100% of his large bucket at 30 and 100 reps (bucket weight 0.0007–0.0009, a thin but real bucket). The mirror image holds on boards where boats exist: a set on wet QJ79K wins 6.9%/8.3% vs his 1.0x bet (bucket weight 9.6) because his big bets ARE the monsters. Both flips were verified by size-truth probes (botDecide frequency vector, exact equity vs the size-weighted ranges, 30 + 100 reps) before the pinned spots were overturned — the 342 Nit lesson (check the bucket's weight and composition) applies to every size-truth cell, thin or not.
- postflopVerdict's pot arg is potBefore, not potBefore+bet (v1.8.349, 2026-12-04): the v1.8.346 advice tests passed potBefore+bet (740/680/800), understating need2 (25% instead of 33.3% on the Shark cell) — the calls passed anyway, but the Shark fold read as a call and exposed it. The lab passes potBefore; the advice harness must match. When a new advice test's verdict disagrees with the lab on the same cell, check the pot arg first — the f10Call convention (pot 500, timeline pot 600) is the reference.
- Source-text pins break when the quoted code changes — update the pin, don't delete it (v1.8.346/348, 2026-12-04): the pricedEscape/loneRiverPriced rewrites broke two scenario pins, the decEq rename broke the lean-call pins, and three spot renames broke four more. Each pin was updated to the new source text with the reason in its message. A pin that asserts exact code is a tripwire for intentional changes too — the fix is a pin update in the same release, never a pin deletion.
- The docs floor bites ARCHITECTURE.md too (v1.8.346, 2026-12-04): the full suite failed on the ARCHITECTURE lab floor (279) after README was updated to 283 — the docs-freshness test checks the "+" floor in both files against SPOTS.length. The 330 lesson (update both floors in the same edit batch as the spots) extends to ARCHITECTURE; the 349 release updates all three in the same batch.
- A service restart kills the foreground exec, not just backgrounded suites (v1.8.348, 2026-12-04): the advice/scenarios run died mid-flight — a partial advice log existed (one FAIL line, no summary) and no scenarios log at all. Same rule as v1.8.337/343: check the log's existence and terminal line before trusting it, then re-run from scratch. The partial log's one FAIL was real (a stale advice test), the rest was never run.
- A bare guard fold (no price quoted) means the bet was never priced, not that the price was low (v1.8.350, 2026-12-05): the `genericBettor` gate excluded every `neverRaise` villain, and Rohan is not a custom bettor like Nathan — so his river bets never reached the betting-range estimator and the river-big-value guard folded top pair to his 1.0x bet with no math at all. His big bets are bluff-heavy (bluffThrough 1.0, monsters 70% through), so the fold was a ~670-chip -EV error on the dry cell (truth 100% vs a 33.3% need). The fix is trapper-aware (`neverRaise` AND bluff <= 0.10), applied in the coach verdict and in all three leak-tracker mirrors (multiway, bad-chase/weak-fold, fold-side) — the tracker must mirror the gate or the review disagrees with the advice. The trapper test already existed inline at three other sites in the same file; the pricing gate was the one place that used the bare flag.
- The overbet slice is monster-only for capped villains — measure it split, never lumped (probe, 2026-12-05): a split-bucket size-truth probe (`hidden_files/overbet-truth-probe.js`, 30 reps/holding) shows the LAG/Bully/Gambler/Donald overbet (>1.2x) buckets weigh 0.000–0.003 and top pair wins 0.0% of the wet overbet slice vs a 36.8% need, while the large (0.7–1.2x) slice clears need on every cell (LAG wet 40.8%, Bully wet 37.8%, Gambler wet 46.8%, Donald wet 54.1%). Their river lead bets cap at 1.10–1.26x (monster branch x friendly 1.25 x jitter), so the lab's 1.4x overbet spots construct bets they essentially never make — the lumped >=0.7 bucket of the earlier probes hid this, which is why the 340 lesson demands split buckets. Amogh (1.5–2.5x overbets) and Alice (1.2–2.0x) are the only villains whose overbet spots are on-model. The fix direction is to re-base the capped villains' overbet spots to the bot's real max (1.2x, the large/overbet boundary) rather than pin calls on an impossible bet.
- Thin-bucket rule, quantified (probe, 2026-12-05): the Nit's dry large bucket weighs 0.001 — a single bluff event, reading 100% for top pair — and is not pinnable; his wet bucket weighs 0.010–0.011 (monsters, 9% eq) and is. The Rock's 0.0007–0.0009 bucket was pinned in v1.8.348 only because it was confirmed at 100 reps with the same 100% reading; a 0.001 bucket at 30 reps with no confirmation is noise. Weight 0.001 unconfirmed: do not pin. Weight >= 0.010: pinnable.
- Pro validates like the Shark (probe, 2026-12-05): the big-slice estimator reads the Pro's big bets to a worst gap of 0.7 points over six cells (28.4%/27.6%/26.3% dry, 24.1% wet vs truths 27.9–29.0%/23.9–24.8%), all below the 33.3% need — top pair folds to his 1.0x river bet, quoting 28%/24%. The coach already folds him correctly (generic bettor, priced); he had zero lab spots only because he is tourney-only.
- Verified stale, 2026-12-05 (no release, record only): the facing-raise bare-multiple backlog item — 29 of 33 facing-raise spots pin `expectRaiseTo` and the 4 without are calls whose messages state no multiple; the LCG follow-up on `seededGrossEq` and the evaluator-fast-test — both already use `EQ.seededRnd` (mulberry32) since v1.8.285; gross-check coverage 198/286 is the applicable ceiling — every facing-preflop call/fold and facing-raise call spot carries it, and the 88 without are leading spots (guardrail-checked), facing-exact spots (exact-EV-checked), raise-advice spots (the check is vacuous on raise), or the five deliberately excluded classes (bypass, narrowed-range, veto, commit); the Bully second-pair fold is an accepted knife-edge (bigEq 31.3% vs the 32.2% escape line, truth 32.0%, a 2.8-point edge under the 3-point gate margin); the 772 bad-chase flag now sits at ~8% vs the 13% bar (comfortable — v1.8.329 closed the 0.1-point margin); the LAG wet-board 0.4-point margin is not load-bearing — overbet spots use `lagPricedCall` on the all-bet price, and the 1.0x case clears by 3.9 points.
- Pro and Nit coverage lands (v1.8.351, 2026-12-05): the two tourney-only villains had zero lab spots; five new grossBig spots (Pro top pair dry/wet, second pair dry, Nit top pair wet x 2 kickers, all 1.0x river bets in tourney mode) plus a verdict test for the Pro dry fold quoting 28%. Lab moves to 294 spots, gross-check coverage to 206 of 294. The Nit's dry large bucket stays unpinned per the thin-bucket rule (0.001, a single bluff event).
- A felted hero is a modal, not a stall — the guard never needed raising (v1.8.352, 2026-12-05): the v1.8.350 CI failure was the winner-highlight test's calling-station hero losing an all-in and getting felted, so the next Next-hand click opened the "You are felted!" modal and both guard loops spun 800 ticks on a game correctly waiting for the modal. Reproduced locally 1 in 18 probe runs under parallel load (`hidden_files/wh-pump-probe.js`, stuck state: Hand #1, modal "You are felted!", 5 board cards, no Next-hand button). The guard raises in v1.8.297/306/342/343 chased the same symptom without diagnosing it. The fix is test-only: a `rebuyIfFelted()` helper clicks Rebuy when the modal is up, called at the top of both guard loops, plus a deterministic Scenario C (hero all-in for 100, loses to aces, stack 0, no uncalled take-back — both totals must be 100 or the take-back refills the hero and the modal never appears). A temporary `__pumpThrow` recorder in `pump()` recorded nothing across 25 runs and is reverted, not shipped — the pump-throw hypothesis (a throwing handleEvent leaves `pumping` true forever, swallowed by the engine's `emit` try/catch) is disproved for this failure but remains a real latent hazard: the pump has no try/finally, so any future throwing handler freezes the game with no window error.
- Rigged tables are deaf unless wired (v1.8.352, 2026-12-05): `rig()` built tables without an `onEvent`, so `startHand` after a rebuy never reached the app and the new hand's info never updated (hand-info stayed "Hand #3" while the engine's handNo advanced to 2). `rig()` now wires the table's `onEvent` to the test hooks after `_showdown` (after, so the rigged handEnd is not double-emitted). A rigged table that starts a real hand must behave like a real table, or the scenario asserts on a flow the app never hears.
- The overbet re-base lands, with two honest folds (v1.8.353, 2026-12-05): the twenty 1.4x spots are re-based to 1.2x (bet 480, pot 880), renamed `overbet` to `bigbet`, moved from `grossCheck` to `grossBig`. Eighteen still call, now quoting honest bigEq (LAG 50%/50%/48% dry, 40%/40% wet; Donald 65%/63%/61% dry, 60%/59% wet — his custom price, unchanged; Bully 46%/46%/44% dry; Gambler 57%/57%/55% dry, 46%/47% wet). Two do not: Bully top pair on the wet board folds quoting 37% vs a 35% need — seeded truth 37.2%, a real 2-point edge, but the 3-point call margin bites because the Bully bet the flop too, so the lone-river discount does not apply (`villainFirstRiverAggro` requires no earlier aggression). The guard passes via `bullyPricedCall` on adjEq 56%, then the decision bar re-folds on bigEq. The spots now expect the fold, recorded as a known 2-point edge the coach folds; the margin is a deliberate risk control and the fold passes the lab's 10-point gross tolerance, so no carve-out in this release. The re-base's pre-run prediction (that `bullyPricedCall` would rescue the call) was wrong — the escape rescues the call from the guard, not from the decision bar's call margin. Predict the full path (guard, then bar), not just the guard.
- A range label must respect the bluffer/trapper split (v1.8.354, 2026-12-05): `estimateVillainRange` labeled every neverRaise villain's bet 'strong' at 0.85 — right for Nathan (bluff 0.02), wrong for Rohan, whose big bets are bluff-heavy. The fix mirrors the v1.8.350 trapper line (neverRaise AND bluff <= 0.10 keeps 'strong'); a bluff-heavy never-raiser's big bet (ratio >= 0.7) reads 'polarized', which the range note already phrases correctly for bluffers and drops the equity tier to his openTier (4) in both the verdict and the leak tracker, plus the small polarized rangeAdjust (-0.02). Smaller bets fall through to the normal size branches — only the big bets are measured bluff-heavy. The three Rohan lab spots are unaffected (river 1.0x calls priced off bigEq, not the range tier).
- The size-truth arc completes: big slice, then small slice (v1.8.355–360, 2026-12-06): the coach priced flop/turn bets off the all-bet average in both directions — folding +EV calls to 1.0x bets (weak pair vs LAG turn: model 32.5%, big truth 42.4%) and calling −EV small bets (weak pair vs LAG 0.5x turn: model 32%, small truth 15.7%). The fix is two estimators (`estimateEquityVsBettingRangeBigPostflop`, `estimateEquityVsBettingRangeSmallPostflop`) sharing the seeded first stage (same seed, so P(bet) matches exactly) with per-branch P(size | bet) from the bot's size rule, validated against split-bucket size-truth probes (turn exact, flop seeded MC; big worst gap 2.0/2.4 points, small 1.5/1.6). The wire-in is three steps per slice — the slice price, the decision price (`decEq`), the quote source — plus the priced escape reading the decision price at the 0.03 margin and the leak tracker mirroring the slice (weak-fold only; no bad-chase mirror, the all-bet price only causes false negatives there). The river has no small estimator, so small river bets keep the all-bet river price. The gate is `tell.ratio < 0.7`, never `tell.size` — a 0.5x bet is 'medium' in the tell buckets.
- A slice price must keep the draw realization discount (v1.8.356, 2026-12-06): the first big-slice wire-in quoted the raw big price for draws and broke the v1.8.324 draw bands (NFD vs LAG 50% instead of the realized 45%). `bigEq` and `smallEq` both subtract `drawRealizationDiscount(hc)` at the source (0 on the river), with a scenario pin guarding the line. Any new decision price that replaces `adjEq` inherits the discount — check the draw bands first.
- A slice message breaks the lab's gross-string match (v1.8.360, 2026-12-06): `bettingGrossEq` requires `'bets on the ' + spot.street` in the message, which the slice sources ('small/big bets V makes on the turn') do not contain — so a slice-priced spot without `grossBig`/`grossSmall` falls through to the made/tier range and false-fails (the Maniac air turn call failed on a 9.8% made-range gross; the LAG folds failed on 40-55% tier grosses). Every slice-priced spot must carry the matching gross flag, and the flag's estimator must match the coach's price (postflop boards use the postflop estimators, river spots cannot carry grossSmall). The coverage audit's regex must list the new flag too (`grossCheck|grossBig|grossSmall`), or covered spots read as uncovered.
- A lab spot must use the advice test's exact hero (v1.8.360, 2026-12-06): the first Shark wet-flop spot used 5hAd (ace-high on QJ7) instead of the advice test's 7cAd (second pair) and failed the lab while the advice test passed — same board, same bet, different hand class. Kickers and suits matter the same way: 2h6s is not 2cAc (small truth 16.6% vs 15.7%). When a lab spot mirrors an advice test, copy the hero from the test, not from a probe label.
- Regex literals and RegExp strings take opposite backslashes (v1.8.360, 2026-12-06): a scenario pin written `/...[\\s\\S].../` matches a literal backslash followed by 's', not whitespace — literals need single backslash `[\s\S]`, while `new RegExp("...")` strings need double `[\\s\\S]`. A bulk fix of one form silently breaks the other; after touching either, re-run the scenarios file and read which pin failed, don't assume the batch was uniform.
- Run logs and probe evidence go under repo `hidden_files/`, never `/tmp` (2026-12-06): a runtime restart wiped `/tmp` mid-run (the Phase 0 tip dir) and killed a backgrounded CI-wait `sleep` before it produced output. Same rule as v1.8.337/343/348: re-run from scratch, never trust partial output, and check the log's terminal line before trusting it.
- Verified stale, 2026-12-06 (no release, record only): river veto multiway dilution — `riverMonsterVeto` already dilutes (`estimateEquityVsMadePoolMixedExact` at 2 opponents, seeded shared-runout beyond), fixed since v1.8.336; seeded-sim EV failure thresholds in the lab — effectively closed, every facing call/fold spot carries grossCheck/grossBig/grossSmall and the gross check IS the seeded-sim EV failure threshold (coverage audit 2026-12-06: 313 total, facing 274, covered 225, uncovered 49 — all in documented excluded classes, raise-advice spots, or facing-preflop raise spots); the 772 bad-chase flag margin — closed by v1.8.329 (~8% vs 13% bar); debloat scan clean — no dead named functions (`initMobileTabs` is a named IIFE; count-2 functions are definition + one call site).
- The river small slice completes the size-truth arc (v1.8.361–362, 2026-12-07): the river had no small estimator, so small river bets were priced off the all-bet average. `estimateEquityVsBettingRangeSmall` (river, exact enumeration, complement weight P(small|bet) = 1 − P(big|bet)) validates worst gap 0.9 points over the 56 non-Rohan cells (mean ~0.3); Rohan gaps 16–35 points, all low-biased — his bluffThrough 1.0 lets every bluff bet through, which the shared bet rule does not model, the same gap the all-bet estimator has carried since v1.8.350; no Rohan decision changes. Wire-in: smallEq on river small bets (ratio < 0.7), decision price big, then small, then all-bet, small-slice quote source, leak-tracker weak-fold mirror, no bad-chase mirror, lone-river escape untouched. Two flips (Gambler second pair dry fold 11%, Maniac weak pair wet call 30%) and three re-decisions (weak pair vs LAG 0.25x river folds at 3% on a 2.5% truth; the Maniac 5x second-pair call at 29% is a margin-edge call — estimator 28.98% vs a 28.97% bar, truth 29.0% exactly on the bar — recorded as one, not a confident pin).
- The lab must re-decide WITH the wire-in, not after it (v1.8.362, 2026-12-07): the first 362 lab run failed 5 spots, all river small-bet spots whose gross check priced the made/tier range instead of the small slice. The `grossSmall` branch now calls the river estimator on 5-card boards (mirroring `grossBig`); six river spots convert to `grossSmall` and six new ones pin the wire-in (Gambler fold, Maniac wet call, four controls). Lab 313 → 319 spots, coverage 225 → 231. A wire-in release that does not carry its lab re-decision fails its own solver-lab gate — the v1.8.363 plan to defer it was wrong and was folded into 362.
- A lab spot must use the advice test's exact hero — wet boards have their own heroes (v1.8.362, 2026-12-07): the first two wet lab spots used dry-board heroes on the wet board (2hAs is ace-high on QJ759, not weak pair; 7cAc is third pair, not second pair) and failed while the advice tests passed. The probe's heroes are board-specific (wet weak pair is 7hAh, wet second pair is JcAd). Same rule as the v1.8.360 Shark lesson, re-learned on the river — copy the hero from the advice test, not from a probe label.
- The chip-conservation rebuy threshold sits on the tail (v1.8.362, 2026-12-07): the suite failed once on 4 hero rebuys (threshold ≤ 3); standalone re-runs measured 2 and 3. The v1.8.317 sample (15 runs, mean 0.8, max 3) under-measured the tail. The hero's policy is check/call and the bots/engine are untouched by coach changes, so a 4 is variance, not a regression — but if it flakes again, re-measure the distribution and re-set the threshold per the v1.8.112 rule instead of weakening it on one point. The docs floor bites ARCHITECTURE.md too (already recorded in v1.8.346; re-hit in 362: README + ARCHITECTURE floors 313 → 319 in the same batch as the spots).
- Verified stale, 2026-12-07 (no release, record only): the facing-raise bare-multiple backlog item — a jsdom probe (`hidden_files/363-facing-raise-probe.js`) booted the real app and swept 240 verdicts (preflop opens 20/30/60 vs 8 villains x 6 premium/mid heroes, short stacks 400/150, +caller, facing 3-bet 90, postflop facing bet/raise with nut flush, top trips, tiny-stack top pair, second pair): 168 bet-multiple phrases, 0 bare — every multiple carries a parsable amount within the preceding 60 chars, no NaN/undefined in any message. Static grep confirms every `x` in js/app.js (34 lines) is adjacent to a `fmt()` amount or is a sim-count, and no bare multiple exists in js/ui.js, js/online.js, js/engine.js, or js/bots.js either. The 2026-11-02 audit item was fixed since (e.g. v1.8.276 fixed the "raise to about 4x their bet" leak lesson) or never quite as stated. Do not ship a guess for it.
- The neverRaise gate is modeled, and the declared value is dead (v1.8.363, 2026-12-07): the bot's neverRaise gate converts a neverRaise villain's bets to check/call except bluffs (pass at `bluffThrough`) and monsters (madeStrength > 0.60, pass at hardcoded 0.7 in botDecide — Rohan's declared `monsterThrough: 1.0` is never read). The three river estimators take an optional `bluffThrough` (monsters x0.7, mid value x0, bluffs x bluffThrough, size split unchanged) and the coach, the leak tracker, and the lab's gross checks pass it for neverRaise villains. Validated worst gated gap 1.5 points over 24 cells (vs 16–35 ungated); the big slice barely moves (monster-dominated, uniform 0.7 cancels in the weighted equity), so the fix lives in the all-bet and small slices. Two verdicts flip (Rohan air dry/wet calls quoting 44%/41%, the v1.8.361 pre-existing miss is closed) and weak pair re-bases to 55%. The postflop estimators are not gated yet: their Rohan cells were never measured, so the flop/turn gate is a follow-up probe, not this release.
- The neverRaise gate is modeled on every street now (v1.8.363–364, 2026-12-07): the bot's neverRaise gate converts a neverRaise villain's bets to check/call except bluffs (pass at `bluffThrough`) and monsters (madeStrength > 0.60, pass at hardcoded 0.7 in botDecide — Rohan's declared `monsterThrough: 1.0` is never read). All six river and postflop estimators take an optional `bluffThrough` (monsters x0.7, mid value x0, bluffs and semi-bluff draws x bluffThrough, size split unchanged) and the coach, the leak tracker, and the lab's gross checks pass it for neverRaise villains. Validated worst gaps: river 1.5 points over 24 cells, flop 1.2 over 36, turn 1.8 over 39 — against ungated gaps of 6-35. Four verdict flips (Rohan air dry/wet river 44%/41%, Kc3s wet flop 43%, Kc3s wet turn 36%) plus re-based pair quotes. The 9sTs dry-turn air cell stays a knife-edge fold at 27% vs a 28% bar (truth 27.2%) — a real +EV call the coach folds by 0.8 on the margin, recorded honestly like the Shark knife-edges, not carved out. Rohan's overbet bucket is empty on every board (weight 0.000), so there is no overbet slice to model. Open: the dead `monsterThrough: 1.0` — wiring it through changes bot behavior and invalidates the gate model, so it is a design question, not a unilateral fix.
- A pin that asserts exact code must name the right source file (v1.8.363, 2026-12-07): the 363 audit pin checked `src` (app.js) for `NEVER_RAISE_MONSTER_PASS` and the estimator signature, which live in equity.js (`equitySrc` exists for exactly this). The pin failed while the code was right. Same release: three scenario pins broke on the gate edit (362 smallEq call, 362 lab quote 29% -> 55%, 362 grossSmall call) and four more in 364 (323 draw rates, 325 ramp, 356 bigEq call, 357 grossBig call) — update the pin to the new text in the same release, never delete it (v1.8.346 lesson, re-hit twice in one day).
- A probe log's "model" column is the all-bet price, not the slice price (v1.8.364, 2026-12-07): the gate-off control pin used the probe's 45.8% (all-bet model) for a small-slice pin whose real ungated reading is 42.3%. Verify which price a probe column holds before pinning from it.
- The 6,000+ assertion floor is deliberately conservative — do not "fix" it upward (v1.8.365, 2026-12-07): the per-suite finals sum is ~16,400 (12,021 of them the evaluator differential; behavioral finals ~4,400), and the v1.8.296 lesson keeps the floor at 6,000+ precisely because the differential dominates. The stale part was the freshness-test message claiming "measured 6,100-6,200" — the message now states the floor is by design. The "~16,800 assertions measured" README line is still right under the 296 counting rule (16,402 finals + 576 `ok:` lines ≈ 16,978).
- A runtime restart kills a backgrounded suite with no exit echo, again (v1.8.365, 2026-12-07): the 365 full-suite run died at log line 1002 (mid coach-advice) with no EXIT line and no live process. Same rule as v1.8.337/343/348: check the log's terminal line, then re-run from scratch — the re-run passed exit 0, 0 FAIL.
- A multiway truth stub must be 3-handed (v1.8.366, 2026-12-08): the bot's bluffP is liveOpp-dependent (0.265 heads-up vs 0.068 multiway) and its equity is vs 2 opponents, so a 2-player stub inflated the multiway river truth by up to 22.5 points (JsAd second pair QJ759 tier-0: 49.0% on the 2-player stub vs 26.5% on the 3-handed one) and the first probe run was thrown out entirely. The 3-handed re-run is the pinned one. Same class as the v1.8.111 stub-fidelity lesson: verify the stub matches the interface it stands in for, on BOTH sides.
- The multiway river estimator is a sampled estimate of the exact single estimator, not the same computation (v1.8.366, 2026-12-08): multi([]) reads 0.8986 vs the exact gated heads-up 0.9005 — the multi runs 24,000 acceptance samples (SE ~0.2 points) where the single does an exact weighted average. Pin agreement within 0.01, never exact equality. The sampling noise is immaterial against the lab's 10-point tolerance, and the estimator is seeded, so a given call is deterministic.
- Multiway eq1 is vs one opponent while the bot prices vs two — the flush-board residual (v1.8.366, 2026-12-08): after the multiway gate, the wet-river top-pair cells still read 3.6-3.8 points low (QJ759 top pair tier-0: truth 36.6%, model 32.9%) because the estimator's eq1 feeds one random opponent while the bot's bet decision runs on equity vs two opponents, which matters most for weak-made bluffs on a 3-flush board. Pinned loosely (30-36%) and recorded as the next modeling job, not fixed here.
- CI has no lint gate, so a lint regression can ship green (v1.8.366, 2026-12-08): js/app.js had two `var tellF` in the same function scope (river and postflop leak blocks, `no-redeclare`) and CI was green at v1.8.365 — test.yml never runs eslint. Phase 0's `npx eslint js/ tests/` is the only catch; never skip it, and never treat a green CI as proof of a clean lint.
- A pin asserting on code text with an escaped quote must match the file's literal characters (v1.8.367, 2026-12-08): the scenario pin searched test.js for `Rohan\'s monster bet-through...` — but indexOf compares the JS string VALUE (`Rohan's`, no backslash) against the FILE text (`Rohan\'s`, with backslash), so it never matched. Search for the apostrophe-free substring instead. Same class as the v1.8.363 "name the right source file" lesson: verify what the pin actually compares before trusting it.
- Donald's small/large size split is real and big (v1.8.366 probe, 2026-12-08): second pair Q72 wins 29% vs his small bets but 64% vs his large ones; river second pair 10% vs 52%; the lumped custom model tracks the all-bet truth within ~1.3 points but the coach prices every Donald bet off that lump, so it calls small bets it should fold and folds large bets it should call. The over bucket measured 0.000 on all six probe boards — not because Donald never overbets, but because none of those boards is "wet" by his own definition (3-flush or 3 ranks within 4) on a pre-river street, so the overbet branch never fires there; the over slice is untested, not absent. The fix is size-split custom estimators (small/large), mirroring v1.8.356-360 for generics.
- The edit tool doubles an escaped quote in new pin text — write around it (v1.8.368, 2026-12-08): writing `\'` inside a single-quoted JS string via the edit tool lands `\\'` in the file (a literal backslash, then the quote ends the string) and the file fails `node --check` with a SyntaxError. It hit twice in 368 (test.js mixture pin, scenarios section 129) after the same trap was recorded in 367. Rule: never write `\'` through the edit tool — put the apostrophe in a double-quoted string or rephrase the pin text without it. After any edit that touches a quote, run `node --check` on the file; the fix is Python char-code replacement (`chr(92)+chr(92)+chr(39)` to `chr(92)+chr(39)`), never sed, and the replacement must be scoped — a global replace also touches pre-existing lines, so count the occurrences first.
- Lab spots pinned to a lumped price rot when the price gets sliced (v1.8.368, 2026-12-08): the size split flipped three pre-existing Donald river spots (two 150-on-600 second-pair calls became folds, one 280-on-400 fold became a call) — their expectations were only true under the lumped model. The lab run catches them, but only if it is run: the first 368 lab run failed exactly those three. When a new slice or gate changes a price, re-run the lab, update every affected spot AND its scenario pins in the same release (sections 103/125/129 here), and confirm the new behavior with a truth probe on the exact cells (`hidden_files/366-donald-spot-truth.log`: small truths 4.1%/3.4% vs a 16.7% need, big truth 48.4% vs a 29% need — all three flips verified, not assumed).
- The overbet caveat retires when the slice arrives (v1.8.368, 2026-12-08): the last `expectWord: 'overstates your chances here'` spot converted when the custom big slice shipped — the caveat exists only because there was no slice price, so a guard fold had to quote the all-bet average with a warning. When adding a slice, grep for caveat spots for that villain and convert them in the same release; the count pin in section 129 now asserts zero.
- Mixture consistency via implied weights, not per-holding splits (v1.8.368, 2026-12-08): slices and lumped share one pool, so the implied small-weight `(lumped - big) / (small - big)` must lie in [0, 1] — a structural pin that needs no eq1 plumbing (measured ~0.30 on all three river cells). The per-holding split is NOT the pool weight: calling `donaldSizeSplit` with the hero's (ms, eq1) mixes the hero's own bet profile into the pool average, which only agrees by coincidence — caught before shipping, and the export added for it was reverted. If a mixture check needs a helper that is not exported, derive the weight from the estimators' outputs instead of expanding the API.
- The raise estimator is deep-only by design — the SPR shove is deliberately unmodeled (research, 2026-12-08): `villainRaiseInfo` returns `deep: sprV >= 2.5`, and the coach, the leak tracker, and the gross checks only use `raiseProb` when deep. The bot's SPR shove branch (spr < 2.5, eq > 0.70, rate 0.35 + aggression x 0.45) fires before the value/bluff raise branches the estimator mirrors, so shallow raises fall back to the made/tier price instead. Do not "fix" `raiseProb` to include the shove without removing the deep gate — the gap is a scope boundary, not a modeling bug. The Maniac's deep raise range is the open validation: his value/bluff raise formulas match `raiseProb` line for line, but the 150-sim noisy eq in the bot smears the sharp 0.74 / need+margin thresholds the estimator uses.
- A probe hero must not share a card with its board (v1.8.369, 2026-12-08): the first Maniac truth run used QhAh on QJ759, where Qh is on the board — an impossible duplicate-card hero that read 99% for top pair and would have certified a nonsense model. The corrected run with QdAh reads 11.6%, and the coach folds it quoting 12%. Same class as the v1.8.360 board-specific-hero lesson (wet weak pair is 7hAh on QJ759 = the nut flush, not weak pair): before trusting any probe cell, check the hero against the board card by card, and treat a near-100% reading on a non-nut hand as a corrupt cell, not a discovery.
- A runtime restart kills a backgrounded exec session with no final delivery (v1.8.369, 2026-12-08): the 369 full-suite run died mid-component-tests when the runtime restarted, and the session vanished with no exit echo — the suite log just stopped at update-flow. Same rule as v1.8.365: check the log's terminal line against the expected end, then re-run from scratch; never treat a partial log as evidence. The re-run passed exit 0, 0 FAIL.
- A guard that excludes a slice from its escape folds everything in that slice (v1.8.370, 2026-12-08): pricedEscape required tell.size !== 'overbet', so Donald's pre-river overbets never escaped — and Donald is tight 0.8 by openTier 2, so tightBigBet fired too. The coach folded top pair at 82% vs a 38% need, quoting the lumped 84% with the "almost always the nuts" message (the over pool is mid hands, not the nuts). The fix is a slice price that the escape consults, not a guard tweak: once the over estimator exists, pricedEscape reads it at the same 0.03 margin and the guard stands down exactly when the price clears need. When a guard folds a whole size class, check whether the escape even admits that class before touching the guard.
- Check a mirror's structural precondition before writing it (v1.8.370, 2026-12-08): the leak-tracker's weak-fold flag requires toCall < 35% of potTotal, and an overbet is always >= 54% of potTotal (toCall >= 1.2x potBefore, potTotal = potBefore + toCall), so the flag can never fire vs an overbet — the over-slice mirror written for detectLeak was dead on arrival. It was measured, reverted, and pinned by counting the identifier (exactly one occurrence in app.js, the coach wiring). Do not ship a mirror for symmetry; if the flag cannot fire, there is nothing to mirror, and the coach and tracker already agree.
- Stale pins rot when a price chain gains a head (v1.8.370, 2026-12-08): adding the over slice at the head of the decision chain (decEq, pricedEscape) broke four scenario pins that asserted the old chain text (v1.8.288/348/356/360) — the lab caught them on the first run, and all four were updated to the new text in the same release, never deleted. When a chain gains a member, grep for every pin asserting that chain's text and update them together; the count pin for the Highlights line moves in the same release too.
- A "zero tail" claim needs a max computation, not an assumption (v1.8.370, 2026-12-08): Donald's generic fall-through never exceeds 1.2x because the largest friendly frac in the model (monsters 0.65 + aggression x 0.25 = 0.953 after the 1.25x friendly transform) times the max jitter (1.15) is 1.08 — so the over pool is exactly the explicit overbet branch and genericOverProb returns 0 for every Donald class. The validator confirms it empirically (worst over gap 1.4 over 8 wet cells). If the max had exceeded 1.2, the over estimator would have needed the tail term; compute the bound first, then decide.
- The multiway all-bet price was the last draw price without the realization discount (v1.8.375, 2026-12-09): the HU betting-range path and every slice estimator subtract the 5-point draw-realization discount, but the multiway adjEq branch priced draws at raw + credit with no haircut. One line in js/app.js. Two cells re-decide, both truth-checked (200 botDecide reps/holding + 200,000-trial shared-runout MC): non-nut draw vs Donald's 0.4x turn bet folds quoting 23% (raw custom-multi 28%, truth 26.8%), nut draw vs the LAG's 1.4x turn overbet folds quoting 38% (raw multi 33%). Bare-draw multiway quotes move exactly 5 points; pair+draws do not move at all — handClass pairs trump draws, so a pair+draw classifies as a made hand (hc='weakpair') and drawRealizationDiscount returns 0. Verify the hand class before reasoning about a quote. Open: the multiway branch keeps the implied-odds credit (+8-14) while the HU path drops it, so the credit swamps the discount and discount-only flips are thin margin folds — unifying the credit treatment is a research item, not a one-line fix.
- Lab coverage audit method (2026-12-09): parse SPOTS by `{ name:` and slice each block to the next spot's start (slicing at the first `},` produces false positives — flags live after the timeline). Count ALL gross flags: grossCheck, grossBig, grossBigMulti, grossSmall, grossSmallMulti, grossOver. A first quick count missed grossSmall/grossOver and read 254 covered vs the true 307 of 396. Audit at 393 spots: 304 covered, 89 uncovered — all in documented excluded classes (34 leading, 6 facing-exact, 17 facing-preflop, 28 facing-raise with raise advice, 5 deliberately excluded). No spot was wrongly uncovered; the audit produced no lab change.
- Probe-fidelity, two more (v1.8.372-373, 2026-12-09): the LAG is friendly — a validation that passed friendly=false understated his slice by 13 points; and a probe script's hand parser used suit mapping {c:0,d:1,h:2,s:3} while tests/test.js hand() uses {s:0,h:1,d:2,c:3}, so the seeded stream differed (Rock second-pair tier-3 read 27.7% in the probe vs 32.9% in test.js). Copy the hand() mapping and the friendly flag from the test file, never re-derive them in a probe.
- Rock thin big-bet mass makes botDecide-sampled truth high-variance (v1.8.372, 2026-12-09): 0.5 of 1081 holdings ever bet big at 30 reps (14 holdings), stable at 200 reps — but a truth cell built on that mass is a handful of holdings, so re-measure at 200 reps and widen thin-mass pin bands (0.29-0.37, not a point pin).
- A new gross flag must be wired into the lab check condition, not just the branch (v1.8.372-373, 2026-12-09): grossBigMulti/grossSmallMulti both shipped with the branch first and the call-site condition missing, so the new spots were never checked until the lab run caught the omission. The call site is `spot.grossCheck || spot.grossBig || spot.grossBigMulti || spot.grossSmallMulti` (plus grossSmall/grossOver) — add the flag to both places in the same edit.
- Turn re-decisions flip old folds on the size-sliced price (v1.8.372-373, 2026-12-09): two turn spots flipped fold->call when the big slice shipped and one river spot flipped call->fold on the small slice. A lab run that fails pre-existing spots after a wire-in is the signal the old expectations were wrong, not a regression — confirm each with a truth probe on the exact cell, then rename the spot (v1.8.329 precedent) in the same release.
- The phantom callerBet in coach-advice behind cells (v1.8.373, 2026-12-09): behind cells passed the bet amount as callerBet, putting a phantom 200 from S in the pot (need 18% instead of 22%), which flipped a Rock small-behind fold to a call. Behind cells take callerBet 0; the 372 big-behind cells had the same phantom bet, harmless there because 84%/54% clear either need.
- eqSource wording breaks expectWord and the gross detector (v1.8.373, 2026-12-09): the small-slice eqSource ("against the small bets V makes on the river") lacks "bets on the river", so fourteen multiway spots had to move their gross flag from grossCheck to grossSmallMulti — the betting-range gross detector keys on the message substring. Every slice-priced spot must carry the matching gross flag (v1.8.360 lesson, re-learned).
- The eval finish-ordering artifact (v1.8.374, 2026-12-09): when hand 11 started, the tick loop called finish() before the recap/profit sampling block, so hand 10 was never sampled and the report read 9/9 recaps on 11 hands played. Sampling is now a function called in the finish branch first, and finish() flags incomplete when fewer than HANDS recaps or profits were sampled — a clean report with incomplete hands is a harness failure (v1.8.103).
- A custom big slice is not worth building when the lumped price is already within ~6 points (v1.8.373, 2026-12-09): Donald/Alice custom big-slice truth measured within 6 points of the lumped custom price on every cell (Donald top pair 30.3%/34.9% vs 34.7%/39.1%; Alice top 20.3%/24.6% vs 19.8%/21.8%), no verdict flips. Measure the slice truth before building the estimator — a slice that moves nothing is a filler version.
- The bot's eq is centered on the polluted eq1, not the clean one (v1.8.376, 2026-12-10): the raise estimator's eq1 pool must KEEP hero's cards, because the villain's raise decision is made from the villain's perspective — hero's cards are unknown to it, so they are in its opponent pool. The per-eq1-bin calibration proves it: Φ((polluted eq1 − 0.74)/0.043) matches the bot's empirical raise rates bin by bin (0.48/0.66/0.77 vs 0.50/0.66/0.85) while Φ(clean eq1) overstates every bin by ~0.25. The first attempt excluded hero's cards from the raise pools and moved the dry top-pair quote AWAY from truth (32.2% vs 27.7% measured) — it was reverted; only the normCdf ramp ships. Do not apply a hero-card exclusion to an estimator that models a VILLAIN's decision without a bin calibration proving the villain's center is the clean eq1.
- A cited "truth" with no botDecide log on the exact cell is stale until re-measured (v1.8.376, 2026-12-10): the coach-advice test cited "raise truth ~49-51%" for Qh Jc vs the Maniac's river raise, but the exact-cell measurement (potBefore 400, hero bet 200, villain stack 2000) is 27.7% — the old figure was never botDecide-verified on that cell and the old estimator quoted ~51% off the same wrong base. When a pin's cited truth has no probe log, re-measure the exact cell (same pot, bet, stacks, hero) before trusting it; the Amogh/Donald re-measurements the same day confirmed the new values instead (43.1%/44.8% vs the old 40%/42% pins, which were the step estimator's output, not truth).
- bump.sh takes OLD NEW (v1.8.376, 2026-12-10): a single-arg call writes an empty version.txt (printf '%s' '' > version.txt). Always pass both arguments; verify-push-list catches the empty identity before any push, but the tree is corrupt until the corrected call runs.
- A price-chain change breaks scenario pins that assert code text, not just numbers (v1.8.376, 2026-12-10): the raiseProb ramp broke five coach-scenarios pins (the step-code pattern, two lab-spot names, the 51% gross-check message, the 28% knife-edge message) plus the docs-freshness lab-count pins in README and ARCHITECTURE — all updated in the same release, never deleted. When a function gains a new shape, grep the scenario suite for its old code text and spot names together with the lab run.
- The eval situation key must name the aggressor, not just the street (v1.8.377, 2026-12-10): pickVillain() returns the live opponent with the biggest current bet, so the villain CAN change between two same-street decisions — a fold->raise across a villain change is a changed situation (a new player bet after hero called), while a flip against the same villain still flags. The run-A contradiction flag never reproduced in runs B/C/D (likely a harness false positive from a villain change), but the key was still wrong in principle; the fix adds the villain id to the postflop key via a __coachTestHooks.villainId() hook, with a selftest case verified to fail on the old key. Known gap left open: a raise->fold after a re-raise by the SAME villain still flags (same key); the facing/open split handles bet->fold only.
- A var used before its assignment is undefined, not an error (v1.8.378, 2026-12-10): defining huDrawNet beside anyDraw (line 2468) read credit and debit before they were assigned (lines 2667/2677) — both hoisted vars, both undefined — so huDrawNet was NaN, every draw price NaN'd, and seven lab spots folded with no equity figure. The lab caught it before any push. Rule: define a derived price immediately after the last input it reads, and if a lab run suddenly shows "no equity figure in message" on many spots, suspect a NaN in the price chain before suspecting the spots.
- rioPenalty returns 0 for a nut draw on an unpaired board (v1.8.378, 2026-12-10): the early return `if (o.nutDraw && !o.vulnerableMade) return 0` means a nut flush draw's debit is 0 even vs a tight villain — the tight +0.06 and multiway +0.04 never apply. So the multiway nut draw's huDrawNet is the full +0.10 credit, and the small-multi price rises 24.9 + 10 - 5 = 29.9%. Do not hand-compute the debit from the component list without checking the early return first.
- The forward sim is the arbiter for draw prices, not the discount (v1.8.378, 2026-12-10): draws earn +6 to +11 points of later-street value heads-up (nut vs LAG +11.2, non-nut vs LAG +6.5, nut vs Rock +5.9, non-nut vs Rock +2.7), measured by playing the river out with botDecide on both sides and comparing realized eq to exact 7-card immediate eq. The old discount-only price understated every draw by about the credit. The Rock's +4 stubborn bonus overstates him (earned 5.9 vs credited 14.0) — payoff comes from loose calls and river bluffs, not stubbornness — but the unified price is still closer than the discount-only one on every cell (mean absolute error ~11.6 -> ~3.6). A gutshot gets half the credit (4 outs, not 9); a made hand gets no debit in the heads-up path (the debit pushed a correct two-pair call into a gross failure). The multiway nut draw re-decides back to a call on the same evidence (realized ~31.6% vs a 22.2% need).
- Probe-fidelity, three more (v1.8.378, 2026-12-10): a headless probe stub must include minBetTo when canRaise is false (clampRaise uses legal.minBetTo, and a stub without it returns bet:NaN — caught by running the probe against one known-good hand first); immediate equity must be exact 7-card river enumeration over all 45 river cards (a 6-card score comparison read 10.3%/5.1% instead of the true turn equity); and a probe hero must match its board's flush suit (a diamonds hero on a hearts board is ace-high, not a nut draw — the first quote probe read 18% for the "nut draw" cell and the 40% quote only appeared with the matching board). A probe that flags its own control cell is broken, not the app.
- A "gutshot" hero with four consecutive ranks is an OESD, not a gutshot (v1.8.379, 2026-12-10): T9 on QJ72 has eight outs (K and 8 both complete it) — the first draw-type probe's "gutshot" cell earned +14.4, the OESD value, not a gutshot's. A true gutshot needs a gap in the four ranks (98 on QJ72: only the T completes it, +4.7/+1.7). Same trap for the non-nut flush draw: 98s on Qh7h2s5c has a hidden straight draw (the 6 makes a 9-high straight that is the nuts on that board), so it earned +21.5 — the pure non-nut value needs an unconnected hero (93s, +11.9/+8.3). Before trusting a probe cell's label, enumerate the straight completions rank by rank; a hand with extra outs is a combo, not the pure draw it is named for.
- The tight-villain non-nut debit double-counts reverse implied odds (v1.8.379, 2026-12-10): rioPenalty charges a non-nut draw 0.10 vs a tight villain (tight 0.06 + nonNutDraw 0.04), but the forward sim measures the NET earned value — the times the higher flush beats hero are already in the realized eq. The pure non-nut flush draw earns +8.3 vs the Rock and the OESD +7.4, so the debit understates them by 7-8 points. The debit is dropped for non-combo draws in the heads-up price and kept only for combo draws (draw-strong), which have no forward-sim evidence — the combo's realized big-slice value (~55% vs a 56% raw) shows its later-street value is near zero against a draw-heavy range, so its debit stays.
- The realization discount is size-dependent, not flat (v1.8.379, 2026-12-10): the small-bet forward sim measures draws realizing the full credit (+10), so the discount is dropped from the all-bet and small slices; but the big-slice raw is already high (the LAG's big bets are draw-heavy, so the draw flips against draws) and the realized big-slice value does not grow by the full credit — the LAG nut flush draw realizes ~55% on a 3/4-pot bet, exactly the discounted quote. So the discount stays on the big and overbet slices, and the multiway slices keep the v1.8.378 formula (credit − debit − discount) via a separate multiDrawNet until a multiway forward sim exists. A flat discount removal would have overshot the big slice by 5 and the Rock combo by 11.
- Measure a big bet against the pot before it, not the pot total (v1.8.379, 2026-12-10): potTotal() includes the villain's bet, so toCall / potTotal reads 0.5 for a pot-sized bet and the tracker's bigBetL (first version, >= 0.75 on potTotal) dropped the discount for exactly the cell that needs it — the gutshot-vs-Maniac pot-bet bad chase went un-flagged. The fix is toCall / (potTotal − toCall) >= 0.75, which reads 1.0 for a pot-sized bet. The same trap applies anywhere a size ratio is computed from a pot that already includes the bet being sized.
- The multiway forward sim needs a sampled caller, not a fixed one (v1.8.380, 2026-12-10): the Donald multiway cell has a third player (a station caller) whose holding swings the realized value — two identical-input runs read 31.3% and 37.6%, because the sampled station holding changes. Sample the caller from its botDecide call distribution (weighted by P(call), computed once over all holdings) rather than fixing one holding, and run the sim twice: the decision (call, both runs 9+ points over the 22% need) is robust even when the exact quote is not. Report the range, not a point, when the caller sampling dominates the variance.
- The multiway immediate eq is not the heads-up immediate eq (v1.8.380, 2026-12-10): the non-nut flush draw's exact equity vs Donald alone is 39.8%, but vs Donald plus a station caller it is 28.3% — the caller dilutes it by 11.5 points on shared runouts. The first multiway probe compared the realized (31.3%) to the heads-up immediate (39.8%) and read a −8.5 "credit earned", which is the dilution, not a realization loss. Always compute the immediate eq against the same field the realized eq is measured in (all live opponents, shared runouts); the credit earned is realized minus THAT immediate (here +3.0 to +9.3).
- A scenario pin that says "until X exists" rots the day X ships (v1.8.380, 2026-12-10): section 154 pinned the multiway price as "left alone until a multiway forward sim exists" — and v1.8.380 built exactly that sim, so the pin failed on its own premise. When a pin's justification is a missing piece of evidence, the release that supplies the evidence must update the pin in the same release, not leave it asserting the old state.
- A re-margined flake threshold flakes again at the new margin (v1.8.381, 2026-12-10): the chip-conservation rebuy threshold went <= 2 (v1.8.305 flake at 3) → <= 3 (v1.8.317) → <= 5 (v1.8.380 CI flake at 4), because each margin was set just above the largest observed value instead of several sigma above the mean. The distribution is mean ~1 with a tail to 4 over ~20 runs; <= 5 is above the observed tail while a systematic bust (8+ rebuys in 10 hands) still fails it. When re-margining a randomized count, set the line above the tail's plausible maximum (mean + several sigma), not just above the last flake — and record the full observed distribution in the CHANGELOG so the next flake can be judged against it. The test's hero actions are forced check/call and the bots do not read the coach, so a coach change cannot move this count; a failure here with all conservation checks passing is a flake by construction.
- The fallback price is a price too (v1.8.382, 2026-12-11): the eq2/range-tier fallback (narrowedByCall and other unpriced paths) still carried credit − debit for draws after v1.8.378-380 unified every slice price — a non-nut flush draw vs the Rock's narrowed turn bet folded quoting 24% when the unified price calls at 34%. When a price formula changes, grep every adjEq assignment, not just the slice estimators; the fallback inherits huDrawNet now, and the trap fold clause is gated to where the debit actually stays in the price.
- The eval situation key must include the street raise count (v1.8.383, 2026-12-11): v1.8.377 added the villain, but a raise→fold after a same-villain re-raise still shared a key with the earlier fold — the facing/open split handles bet→fold only. streetRaiseCount() counts bet/raise actions on the current street from the timeline; the postflop key appends |r<count>. A selftest case was verified to fail on the old key before the fix shipped.
- The combo debit is size-dependent like the discount (v1.8.384, 2026-12-11): the combo forward sim measures FD+OESD earning +11.5/+5.7 vs the Rock and +20.3 vs the LAG on a small turn bet, so the debit drops from huDrawNet — but the big-slice combo realized value (~55% vs 56% raw, v1.8.356) does not grow by the credit, so bigEq/overEq subtract the combo debit explicitly and that band does not move. Dropping the debit everywhere would have overshot the big slice by 6. The trap fold clause now fires only for vulnerable made hands.
- Validated-not-fixed needs the truth probe on the exact cell (v1.8.385, 2026-12-11): Bully/Gambler/Shark had no facing-raise lab coverage; the raise-truth probe (hero bets 200 into 400 river, holdings weighted by true botDecide raise probability) measured the estimator within 1.2 points on all 24 cells, so six gross-checked lab spots pin the cells with no estimator change. Thin villain coverage is found by counting lab spots per villain, not by intuition.
- The combo draw earns MORE multiway, not less (v1.8.386, 2026-12-11): FD+OESD vs the Rock small turn bet plus a station caller realizes 49.9%/52.8% (immediate multiway 33.5%/34.6%, earned +16.4/+18.2) — two villains pay the 15-out draw. The 10-point tight+multiway debit made the coach quote 27%; dropping it quotes 37%, still conservative with the discount kept. The debit survives only on heads-up big/overbet slices. Note the lab harness quotes 39% for the same cell (caller modeling differs from the probe's station) — probe and lab quotes need not match exactly when the third player is modeled differently; the gross check is the arbiter.
- Background sessions die with runtime restarts; log files are ground truth (2026-12-11): three backgrounded sessions were SIGTERM'd today (and repeatedly on Dec 3/9). Output redirected to a log file survives; stdout does not. One lab session died mid-run and was initially misreported as passed — the log file corrected it. Never report green on a session's silence; read the log's terminal line (SOLVER LAB PASSED / NPM_EXIT file) before claiming a gate.
- The all-bet price is a price too, multiway edition (v1.8.387, 2026-12-12): v1.8.382 fixed the heads-up fallback, but the multiway all-bet adjEq still added the full credit while the multi slices added multiDrawNet (half for a gutshot). Custom-bettor and generic-overbet multiway spots decide on adjEq, so a gutshot quoted 18-19% there vs 9-11% priced by slice. When a price formula changes, grep every adjEq assignment on every path (heads-up, multiway, fallback, tracker) — the same spot must quote the same number regardless of which estimator branch prices it.
- A coverage claim needs a line count, not a flag count (v1.8.388, 2026-12-12): grossSmall (41 spots) and grossOver (12) had branches in grossCheckSpot but were missing from the runner call-site condition, so 53 gross checks never ran while coverage was claimed at 317 of 409 — the lab log had 264 seeded-eq lines. The v1.8.372 lesson even asserted the condition included them; it never did. Audit coverage by counting seeded-eq lines in the lab log against the flag count, and pin the exact condition text in coach-scenarios.
- A priced-source label must derive from the street, not the pricing branch (v1.8.389, 2026-12-12): guardSource mapped multiBetPriced to "bets on the river" on every street, so turn overbet folds quoted river ranges and taught a river lesson. riverBetPriced already implies the river; the label is "bets on the " + table.street. Any message that names a street from a branch flag instead of table.street is suspect — grep for hardcoded street names in verdict text.
- Raise-range composition is aggression-invariant, weight is not (v1.8.390, 2026-12-12): the river raise estimator quotes 32.2% dry / 11.8% wet top pair for every generic villain, and botDecide truth confirms it for Nit/Pro/Rock/Station (29.4-32.8% dry, 10.5-11.9% wet) — aggression scales how often they raise (raise mass 16-70 holdings), not what they raise with, because the eq>0.74 gate dominates composition. Thin-mass villains (Nit/Rock/Station, ~16-24 holdings) carry the widest truth noise; a 2.7-point gap there is sampling, not model error, when the decision bar is still cleared.
- River validation does not validate the turn estimator (v1.8.391, 2026-12-12): estimateEquityVsRaiseRange and estimateEquityVsRaiseRangePostflop are different functions with different eq1 stages; v1.8.390's river truth said nothing about turn quotes. The turn probe (exact river runouts against botDecide-weighted raise holdings) validates the postflop estimator for Nit/Pro/Rock/Station within 4.1 points, worst on thin-mass wet second pair. When coverage is counted per villain, count it per estimator too — a villain covered on one street is uncovered on the other.
- Flop validation closes the generic raise matrix for the tight four (v1.8.392, 2026-12-15): the postflop raise estimator on 3-card boards tracks botDecide truth within 5.2 points for Nit/Pro/Rock/Station (exact turn+river runouts; worst cell is thin-mass Station second pair, 7.3 holdings). Second pair on the flop quotes 25-28% against a 25% need — the deliberate 3-point margin folds a roughly break-even call; that is the margin working as designed, not an estimator miss. Thin raise mass (Rock/Station ~7-12 holdings) is where truth noise lives; do not retune the estimator on a thin cell.
- Turn raise coverage completes for all nine generic villains (v1.8.393, 2026-12-15): Bully/Gambler/Shark/LAG/Maniac track within 3.0 points — high-aggression villains raise with more mass (36-69 holdings vs Rock/Station 7-12), so their truth cells are the least noisy. The lab-count pin lives in four places (README x2, ARCHITECTURE, CHANGELOG Highlights, coach-scenarios section 140); the ARCHITECTURE floor was the one missed in v1.8.392's first suite run.
- Generic facing-raise matrix complete (v1.8.394, 2026-12-15): all nine generic villains validated on flop, turn and river against botDecide truth (worst gaps 5.2 thin-mass flop, 3.0 turn, 2.7 river). The estimator needs no per-villain tuning; remaining raise-price risk is size-split (shove vs normal raise, customs) and multiway raises, not villain identity.
- Raise size is a range tell for customs (v1.8.395, 2026-12-15): Amogh's shove is monsters-only (two pair 0.0% river) while his normal raise is the generic fallback (48.4%); one blended price quoted 42.9% for both and called a 41% shove price dead. Any bot branch that returns a different action by size (shove vs raise, overbet vs bet) needs the estimator split by that size — check bot code for amount-dependent returns before trusting a blended range. Alice is the control: all her raises are the shove, so no split exists to model.
- Stubbornness does not predict draw payoff (v1.8.396, 2026-12-15): big-sample forward sim (32 river cards/holding) — Alice earns 12.7 avg, LAG 8.0, Rock 4.8, Station 4.4, Donald 1.0 against 14 granted to stubborn villains. Wide weak betting ranges leave little river value; the +4 stubborn bonus is removed, deep IP credit flat 10. Forward-sim credit cells are high-variance at 4 river cards (LAG nut read 11.2 and 3.0 in two runs) — use 32 cards before recalibrating anything on them.
- Lead shove is not a raise (v1.8.397-398, 2026-12-16): v1.8.395 split Amogh's raise by size but his and Alice's leading shove stayed lumped — two pair 0.0% river / ~4% turn against the shove vs 71-74% / 51-69% against normal bets, and the coach called a 45% price dead. The gate is ratio-based, not stack-based alone: a shove beyond the normal-bet cap (2.5x pot Amogh, 2.0x Alice) cannot be a capped normal bet, but a shorter-stack shove inside the cap can. When splitting by size, derive the cap from the bot's sizing code and gate on it.
- Over-pot is its own slice (v1.8.399-400, 2026-12-16): the big slice (0.7x pot and up) hid the over-pot pool — Donald river over-pot is ms > 0.74 only (two pair 0% vs big-slice 72.5%), generic over-pot two pair truth LAG 19.3% / Gambler 49.6% / Bully 39.7% vs big-bucket 72-75%. Sizer ceilings per hand class make size a range tell at every threshold, not just shove vs normal. Corollary: lab spots must use sizes the bot can actually make — 15 older spots bet 480 into 400 (1.2x pot, monster-tail only for those sizers) and silently pinned the wrong pool until the over-pot price exposed them; they are resized to 360. When a new price flips old spots, check whether the spot's size was ever reachable before re-deciding it.
- NeverRaise gate transforms raises too (v1.8.401, 2026-12-16): Rohan was priced as a generic raiser; his gate passes only ms > 0.60 value raises at 0.7, and the stack discount closes his bluff-raise band at normal geometries, so two pair truth is 0.0% river vs the generic model's 54.7% (bluff mass dominates at aggression 0.05). The gated betting estimators (bluffThrough) did not cover the raise side — any bot-side gate on an action needs the estimator for that action gated too, raise included. Remaining size-split risk: multiway raises/shoves, preflop size tells (Alice min-vs-big, Amogh tier-1 shove), generic flop/turn over-pot slice.
- Over-pot slice completed across streets, seats and customs (v1.8.402-403, 406, 2026-12-21): generic flop/turn over-pot (two pair truth LAG 27.8% / Gambler 45.0% vs lumped 73.5% / 74.7%), generic multiway over-pot (23.3% / 37.9% vs all-bet multi 51.9% / 53.5%) and Donald river multiway over-pot (two pair 0.0% vs lumped custom-multi 41.1%) each needed their own estimator — a slice priced heads-up on the river is not priced anywhere else until each street x seat-count x custom cell is wired in coach, leak tracker and lab gross check. One re-decide ran the other way: the nut flush draw calls the LAG multiway 1.4x turn overbet (truth 41.8% vs 37% need) because the over pool is value hands the draw has 15 outs against — stronger slice does not always mean lower hero equity; draws gain against value-heavy pools.
- Preflop shove size is a range tell too (v1.8.404, 2026-12-21): Amogh shoves deep only at tier 1 (QQ+/AKs plus tier-noise AKo/AQs, 1.12% of combos); QQ truth 36.0% / AKs 41.9% / KK 57.2% vs a ~50% need, where the threeBetTier-3 price quoted QQ 65.9% and called off 200bb. Facing-open, facing-3bet, short-stack reshove and leak loose-call all price a deep (20bb+) Amogh all-in at tier 1; the gate excludes his wider short-stack push range. Remaining preflop size tells: Alice min-vs-big (measured random/control), LAG iso-raise.
- Leak bad-chase reads the size slice (v1.8.405, 2026-12-21): bad-chase routed only overbets/shoves by size and read the lumped price for big/small lead bets, hiding second pair vs small river bets (~3% LAG / ~4% Donald vs 25% need, lumped ~25% / ~35% silent). Generic and Donald-custom lead bets now route small (<0.7 pot) / big (0.7-1.0) / over (>1.0) like the coach, lumped only as fallback. Four pins re-decided on the slice price, two in each direction — when the tracker gains a price the coach already had, expect flags to both appear and disappear, and re-decide each on the slice number, not the old verdict.
- Custom size slices completed (v1.8.407-411, 2026-12-22): one `customSizeSplit` (absolute P(small/big/over) per holding, mirroring each custom bot's sizing code) now backs heads-up and multiway small/big/over prices for Donald, Alice, Amogh and Nathan in coach, leak tracker and lab gross checks. Alice's coin-flip small/over and Amogh's all-overbet leads were lumped with their monster shoves (river two pair truth 73.6%/72.5% vs lumped 72.3%/70.7%); Donald multiway small/big/over were lumped with his bluffs (second pair truth 1.0%/15.2% river, 21.1% wet turn vs lumped ~10%/33%/33%). When a bot's sizing code branches by hand class, every slice x seat-count cell needs its own price; build the split once and route all cells through it.
- A "measured dead" mirror must check every flag path (v1.8.407, 2026-12-22): scenario pins claimed the leak multiway size mirror was dead because weak-fold never reads multiway eq — but bad-chase prices multiway calls off the same number, so the mirror was live and hiding flags. Before declaring a code path dead, enumerate every consumer of the value, not just the one you measured.
- Lab bet sizes must be producible on that board (v1.8.410, 2026-12-22): a Donald 600-into-400 turn spot on Q775 was impossible — the board is not "wet" by his bot logic (max 2 to a suit, rank window > 4), so generic sizing caps ~1.1x pot and the overbet pool is empty there. Check the bot can actually make the size on the exact board before pinning a spot; the wet Q7225 board carries the real overbet pool. Remaining size-split risk: multiway raises/shoves, raise size slices, Alice heads-up small slice (~1pt), preflop Alice min-vs-big.
- Raise pricing matrix completed (v1.8.412-416, 2026-12-23): deep/short x heads-up/multiway x generic/custom raises each price off their own pool. Heads-up raise size is NOT a tell (bluff mass too small; slices within ~1pt — do not ship raise-size slices), but seat count and SPR are: top pair vs Maniac river raise reads 32.2% heads-up deep, 11.8% multiway deep, 56.9% heads-up short-shove, 20.6% multiway short-shove. Two bot terms decide the pools: the value gate runs on equity against everyone still in (multiway eqN, not eq1), and the stack-discount margin term (`min(0.12, stackDiscount*0.25)`) shrinks the bluff pool — omitting it overquoted multiway top pair by ~4pts. Short-SPR shoves flood with eq>0.70 hands that only call deep, so a short shove-raise is far weaker than a deep raise; normal value/bluff raises clamped to the stack add the rest. One seeded core (`raiseMultiCore`, eqN sims + shared runouts) backs all raise-pool estimators; per-villain rules are probFn closures. Remaining risk: villain raises someone else's bet while hero is behind (villainRaiseInfo requires hero's bet first), Alice heads-up small slice (~1pt), preflop Alice min-vs-big.
- A raise is priced by the bet faced, not by who bet (v1.8.417, 2026-12-25): villainRaiseInfo required hero bet first, so cold raises over a third player bet and raises behind after hero called read lead-bet multiway prices (top pair cold vs Amogh river raise quoted ~44% call, truth ~6%). Faced-bet math generalizes: toCallV = faced bet minus villain prior street bet, potBefore = raise-entry pot minus villain added chips; needV/SPR/stackFrac/shoveRatio all derive from those two numbers, which also fixes re-raises and callers-between. Remaining risk: pickVillain tie-break when a caller of the bet/raise sits before the aggressor, lab grossRaise flags never wired into grossCheckSpot, preflop 4bet range, big open over limpers, barrel conditioning.
- Count opponents from the seat list, not the engine live list (v1.8.418, 2026-12-25): livePlayers drops stackless players with totalBet 0, which every harness all-in villain was (street bet set, totalBet not), so multiway dilution counted one opponent and quoted heads-up prices in multiway shove spots (~57% vs ~21%). Coach/leak now count liveOpponents; harnesses set totalBet like the engine. A harness that hand-builds table state must set every field the engine maintains (bet AND totalBet), or whole branches silently price a different game.
- Max bet is not identity (v1.8.419, 2026-12-25): pickVillain returned the first live opponent at the max street bet, so a caller seated before the bettor/raiser was priced as the villain. Ties now break by latest bet/raise in the timeline. Any "who is the villain" selection must use action history, not just chips in — callers tie aggressors by construction.
- A flag is not a check until the call site names it (v1.8.420, 2026-12-25): grossRaiseMulti/grossRaiseShoveShort(Multi) spots carried flags the gross-check condition never listed, and the shove branches referenced undefined BOTS/need — dead code that read as coverage in every changelog since v1.8.412. When adding a lab flag, grep the dispatch condition for it and make the branch fail loudly on a deliberately wrong spot before trusting it.
- A re-raise range is probability-weighted, not a tier (v1.8.421, 2026-12-25): 4-bet probabilities fall with tier but combo counts rise, so Rock's weighted 4-bet range gave QQ 51.8% where the uniform tier-1 model quoted 27%. Before pricing any action with a tier cutoff, weight holdings by the bot's action probability for that tier; uniform tiers only price actions taken at ~100% inside the cutoff.
- Preflop ranges are probability-weighted and seat-aware (v1.8.422-426, 2026-12-26): the v1.8.421 4-bet lesson generalizes to every preflop action. 3-bet probabilities fall with tier while combo counts rise, and the LAG call branch pre-empts his tier-3+ 3-bets (JJ vs LAG 3-bet 45.6% weighted vs 58.2% uniform tier). Opens widen late (openTierLate at positionScore >= 0.75; AQo vs Alice late open 50.0% vs early ~24%). Open SIZE over limpers is arithmetic (2.5bb + 1bb per limper), not strength — except the LAG iso-raise (tier <= 4 at 85%) and the big-blind raise over limpers (three-bet tier only). Alice preflop size is random (min/big/shove independent of hand), so all her opens price off the weighted open range at her seat. Under 13bb the range is pushTier first-in / callPushTier reshove, not three-bet tier (QQ vs Rock 10bb shove ~65% call; deep shove still folds). One seeded weightedPreflopEq core backs 3-bet/open/push estimators. Remaining preflop risk: squeeze/cold-call ranges, facing-open with callers still tier-priced, preflop call-range conditioning postflop, barrel conditioning.
- Harness geometry must match the engine (v1.8.424, 2026-12-26): solver-lab tableScript set button but not sbIdx/bbIdx, so a big-blind-raise spot silently priced the wrong seat and the coach looked wrong. Any harness that hand-builds table state must derive sbIdx/bbIdx from button exactly like the engine. Also: the jargon scan bans lowercase "limpers" anywhere in js/app.js, identifiers included; lab-count pins live in CHANGELOG Highlights, coach-scenarios, README (x2) and ARCHITECTURE and must move together; pre-check lab+advice before the full release gate, because a spot flip found after the 11-minute npm test costs a whole extra gate. Implied-odds credit is zero against an all-in (effStack 0) — do not pin suited-draw calls vs shoves expecting credit.
- Preflop multiway is weighted ranges all the way down (v1.8.427-431, 2026-12-29): facing an open with callers, a squeeze with the opener/caller still in, a cold-caller of the squeeze, facing a 4-bet with others in, and limp-callers each price hero against every live range weighted by the bot's action probabilities (coldCallProb / coldCallBigProb / limpProb mirrors of botPreflop branches, one weightedPreflopEqMulti core, descriptor kinds open/call/callBig/limpCall/threeBet/fourBet). Uniform tiers understated facing-open-with-callers by 1-9pts; heads-up squeeze pricing overstated by 3-14pts. The leak tracker now prices preflop calls with the same estimators and flags only 8+ points under the price. Exact tier-noise weights (0.86 same / 0.14 down for pairs and tier<=2; 0.86/0.08/0.06 otherwise) match botDecide frequencies; the older noiseW convention (0.94/0.06) does not — new multiway core uses exact noise, older heads-up estimators keep theirs for pinned spots. Remaining preflop risk: call-call (called open then calls squeeze) twice-conditioned range, short-stack reshove with a caller (needs fold-equity mixture, multiway eq alone wrongly folds AQo), preflop call-range conditioning postflop, barrel conditioning.
- Custom-bot builder enabled for everyone (v1.8.432, 2026-12-29, Kevin's call): DEFAULT_FLAGS.customBots true, builder reachable from Bots tab, experimental hint removed, default-boot regression test in flagged-modes. Builder mobile layout still needs Kevin's iPhone pass. Heads-up/push-fold stay flagged.
- Gate flakes under shared CPU (2026-12-29): flagged-modes stage-2 timeout once in the full chain, passed alone in 23s; a runtime restart killed a backgrounded npm test mid-run (exit file absent = not green). Re-run the full bare chain; never push on a partial log.
- A check is range information (v1.8.433-435, 2026-12-30): every raise estimator priced the full raise pool even when villain checked first on the street, but bots bet first with essentially all value-raise hands (generic ms > 0.74 always, ms >= 0.55 when equity clears the bet line; Amogh/Donald by their own bet-first branches; validated against botDecide check frequencies within ~1pt by holding class). Top pair vs Shark river check-raise read ~33% (fold) vs ~85% check-conditioned truth; vs Amogh ~32% vs ~100%; three-way vs Maniac ~8% vs ~42%. checkProbGeneric/checkProbCustom multiply raise probability by P(check | holding) on every raise route (heads-up, multiway, short-shove, custom, coach + fold guard + leak tracker); villainRaiseInfo reports checkedFirst only when the check preceded the faced bet with no prior street bet. Rohan is the exception: his gate lets 70% of monsters bet first, the checking 30% are still his whole raise range, so his check-raise still folds top pair and the quote must not claim his best hands would have bet. Alice/Nathan check-raises are unreachable under bot logic — keep the conservative unconditioned price, never model a zero. Two corollaries: the river guard escape must read the model that priced the spot (lead-overbet price folded a raise-priced check-shove call), and raiseMultiCore must rescale vanishing acceptance probabilities or a near-impossible conditioned range returns null and falls back to a betting-range price.
- Twice-conditioned preflop ranges and reshove EV (v1.8.436-437, 2026-12-30): a caller who calls again (open→squeeze, limp→open→squeeze, limp→squeeze, squeeze→4-bet) was dropped to heads-up pricing, overstating hero by 7-9pts; the callCall descriptor is the staged product of the existing call mirrors (same-noise product, limpCall precedent). A short reshove over open+caller priced equity vs opener at always-call break-even (24 flips in a 210-spot scan, all coach-fold → true shove); estimateReshoveEV prices the branch mixture with mirrored continue/raise rates — fold equity and dead money are the price, multiway equity alone wrongly folds. Heads-up break-even must charge only chips added, not the posted blind twice.
- Next arc: barrel conditioning (measured 2026-12-30, not shipped): coach prices every street's bet as a first lead from the full pool; bots are memoryless per street, so prior-street bet probability must multiply current bet probability (bluffs re-flip a small coin, value repeats). Shark river after flop+turn barrels read ~36% call vs ~1% conditioned truth. ~105 lab spots carry prior-street bets — re-derive expectations in its own arc, do not squeeze into one release. Also open: exact ICM (flat risk premium vs 53-77% bubble needs), multiway extra players priced as uniform tier 0 (+4-11pts), coach extraction from app.js, custom-bot builder iPhone layout.
- Barrel conditioning shipped (v1.8.438-442, 2026-12-31): every lead-bet price now conditions on prior-street lead bets from the timeline — generic/custom x heads-up/multiway x river/postflop x all-bet/big/small/over/shove. Bots are memoryless per street, so each holding's current bet probability multiplies by its prior-street lead-bet probability (leadBetProbGeneric / customBetProb on the earlier board, made strength + seeded equity, cached). Top pair AQ Q7259 vs Shark triple-barrel: ~54%/~28% lone-river quote was really ~38%/~0% all-bet/big (botDecide truth ~39%/~0%); Donald custom triple ~65%/~66% was really ~33%/~16% (truth ~32%/~15%); multiway and turn double-barrels repriced the same way. 22 existing lab spots flipped call→fold — their timelines already carried flop bets the price ignored. Still unconditioned: prior-street raises/calls/checks, prior bet SIZE (only bet-vs-not), preflop call-range conditioning postflop. Next arcs: check/call conditioning, exact ICM, multiway extra players uniform tier 0, coach extraction, builder iPhone layout.
- Eval card + docs truth pass (v1.8.443, 2027-01-01): docs/EVAL.md is now the canonical eval statement (price model, estimator grid, truth-probe calibration with measured errors, lab failure definitions/tolerances, coverage, tuning-vs-held-out disclosure, results over time, limitations, measured EV-loss/margin distribution). README numbers audited claim-by-claim; docs-freshness now FORBIDS stale figures (exclusive suite/spot counts, release floors within 25 of CHANGELOG, stale-phrase list, feature-flag defaults vs code) instead of only requiring correct strings somewhere — required-string checks let "42 suites" and "44 suites" coexist. CI gained an eval job (ESLint + solver lab per push); lab runtime is minutes (~3-4 measured at 600 spots), not the "seconds" the header claimed since 13 spots. First run respects prefers-color-scheme (saved theme wins).
- Screen visibility has one owner or it stacks (v1.8.444, 2027-01-01): UI.showScreen hid every screen except screen-online (online module manages its own, nav-away handler only fires on .nav-btn clicks), so Back-to-game from Online stacked table+online. Found by a headless tab walkthrough asserting exactly-one-visible-screen after every navigation — keep that assertion in walkthroughs; per-tab content checks alone passed while two screens were visible.
- Prior-check conditioning completed (v1.8.445-448, 2027-01-01): clean prior checks (check with no bet faced, no later call/raise/bet that street) multiply every lead-bet price by one minus the villain's own prior-street lead-bet probability — generic heads-up/multiway, then custom heads-up/multiway. Alice/Nathan prior checks must use 1 - customBetProb, not checkProbCustom's conservative check-raise return of 1. Truth agreement ~0-3 pts on probed cells. The legacy bet-only timeline helpers were removed once every route passed bet/check descriptors.
- Prior bet SIZE is a first-order tell for generic villains (v1.8.449, 2027-01-01): conditioning only on that villain bet earlier streets was badly wrong — top pair vs Shark small-small river is ~54% but ~0% after big-big (truth ~54%/~0%), because value classes size bigger than weak pairs/bluffs and friendly sizers scale up 1.25x, so a small friendly bet is almost only weak pairs/draws. Mirror each holding class's sizing fraction plus the 0.85-1.15 jitter and friendly scale-up; slice small <0.7 pot, big 0.7-1.0, over >pot. 13 lab cells flipped fold->call (LAG/Bully/Gambler small flop bet timelines; flop-small river-big truth ~52-55%). Custom prior size remains unconditioned — Alice/Amogh/Donald size by their own rules.
- Lobby chat arrives as state, not lobby (v1.8.450, 2027-01-01): the relay broadcasts chat updates as state snapshots, but the lobby rendered lastLobby.chat, so messages appeared late until a lobby refresh. Merge state chat into the lobby and render the freshest chat from either message; preserve the draft/focus across re-renders. Kevin's two-window smoke test found it; the automated live-relay self-test (hidden_files/2027-01-01-multiplayer-selftest.js) now covers joiner history/live chat, 3 full hands with per-action sync checks, pause/resume, and leave/rejoin.
- Online table reuses the single-player ring (v1.8.451, 2027-01-01): rotate relative seating so hero is slot 0 of UI.seatPos(.,8), spread 2-8 players over fixed ring slots, never render hero cards in the seat box, hide the intro header in table view, viewport-size the felt with feed/chat in a desktop side column, and keep the mobile flex chain shrinkable so action buttons stay on-page. jsdom pins positions/duplication/CSS; real pixel fit still needs Kevin's devices.
- Final daily-loop day (2027-01-01): Kevin directed stopping the daily loop after this final round of improvements; a separate close-out round follows (screenshots, GTO benchmark subset, Exploit Lab, case-study polish, final test pass), then the cron is disabled. Do not start new coach arcs beyond v1.8.452 without Kevin reopening the project.
- Close-out round (v1.8.453-455, 2027-01-02): fresh desktop/iPhone screenshots replaced the October capture in README + og:image; the equilibrium benchmark shipped (toy games, 169-class push/fold from a frozen seeded equity matrix, 8 river subgames by vector CFR+ certified by exact best-response traversal, held-out coach grading at 0.214 bb/decision mean EV loss with soundness/profitability kept separate); Exploit Lab shipped as a Lab tab (model-based best response vs balanced/station/over-folder/LAG/custom, adjustment delta in chips). Lessons: a generic villain with no archetype makes coachVerdict return advice null with a swallowed stubborn error — neutral grading must seat the Shark archetype; archetype ids are not display names (swimkev is id `lag`; getArchetype('swimkev') silently falls back to Shark and contaminated one benchmark bot row until caught); a media query nested inside another applies only where both match, so the 900px brand collapse never fired at tablet widths; docs-freshness counters must be tested against the file they count. The daily loop stops after this round; do not start new arcs without Kevin reopening the project.
