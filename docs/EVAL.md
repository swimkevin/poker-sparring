# Evaluation: how the coach is priced, calibrated, and kept honest

This document is the eval card for Poker Sparring's coach. It states what is
being measured, against what ground truth, with what tolerances, and where the
measurement stops being meaningful. Numbers below are as of v1.8.443 unless a
version is named; the docs-freshness test (`tests/docs-freshness-test.js`)
fails the build if the headline figures here drift from the code.

## Framing: what "truth" means here

The bots are heuristics, not a solver, and the coach is a rules engine, not a
neural net. That constraint is what makes exact evaluation possible at all:
every bot decision is a readable function (`botDecide` in `js/bots.js`), so a
bot's policy is a measurable ground truth. The coach's job is to price hero's
decision against the range the bot would actually have after taking the
actions it took. Calibration therefore measures **estimator-vs-bot fidelity**
— does the coach's analytic price match what the bot actually does, measured
by brute-force `botDecide` frequencies? It says nothing about equilibrium play or
real human opponents; the equilibrium benchmark below covers the first of
those, within its stated abstraction, and neither claims the second.

## The coach price model

Entry point: `coachVerdict()` in `js/app.js`, dispatching to preflop,
postflop, and short-stack tourney paths. Everywhere a call/fold price is
quoted, the break-even is the same:

```
need = toCall / (pot + toCall)        (pot includes the bet being faced)
```

So `need` 0.25 is exactly a half-pot bet and 0.30 is a three-quarter-pot bet.
The decision is **adjusted equity against the range villain's action
represents, compared to `need` plus margins** — never equity against a
random hand in a facing-bet spot, wherever an action-conditioned estimator
exists.

- **Preflop facing action** is priced against probability-weighted ranges
  (open, 3-bet, 4-bet, push, open-plus-callers, squeeze-with-others-in,
  limp-callers, call-call), then adjusted: implied-odds credit for
  suited/draw hands (capped), a domination debit for weak offsuit hands
  against tight villains, a multiway add-on, and a flat tournament risk
  premium. Premiums re-raise instead of calling; small pairs set-mine when
  15× the call is behind. Short-stack reshoves over an open and a caller are
  priced by full EV branch mixture (both fold / one continues / both
  continue / 4-bet side pot), the one place the coach prices EV directly
  rather than equity-vs-price.
- **Postflop facing a bet**, the estimator is chosen by what villain did:
  raise vs lead bet, size slice (small / big / over / lead-shove),
  check-raise censoring when villain checked first that street, barrel
  conditioning on prior-street lead bets and clean checks (generic
  heads-up/multiway and custom heads-up), and multiway variants that price
  the other live players too. Adjustments (implied credit, reverse-implied
  penalty, draw-realization discount, blocker credit) apply on top, and the
  cruder range heuristics switch off when the price already comes from an
  action-conditioned range, to avoid double-counting.
- **Guards can override the price**: big river bets from tight players fold
  one-pair-or-less unless the priced equity escapes by a measured margin; a
  non-bluffy villain who called big earlier and then first-aggresses the
  river is priced against the exact made-hand pool. Guards read the same
  model that priced the spot — a guard consulting a different price was a
  real bug (v1.8.434).
- **Hero's own bets and raises are rule-based**, not EV-priced: value sizing
  by hand class, texture, foldiness, and SPR, with geometric sizing so later
  streets can still extract value. This asymmetry is a stated limitation,
  not an oversight.

## Estimator grid map (`js/equity.js`)

Every estimator shares one idea: enumerate or sample villain holdings, weight
each by P(villain takes this action | holding) mirroring the bot code, and
return weighted hero equity. River heads-up estimators are exact enumerations
over all villain combos; flop/turn and multiway use seeded Monte Carlo over
shared runouts, so a quote is deterministic for a given spot. "Generic"
estimators are parameterized by archetype aggression/bluff (9 archetypes);
"custom" estimators mirror the per-bot logic of Alice, Amogh, Donald, and
Nathan, with Rohan routed through custom raise estimators and gated-generic
lead estimators.

| Family | Coverage |
|---|---|
| Preflop weighted ranges | open, 3-bet, 4-bet, push, open+callers, squeeze/4-bet with others in, cold-call, limp-call and call-call staged products, reshove EV mixture |
| Postflop lead bets | generic + custom × heads-up + multiway × river (exact) + flop/turn (seeded) × all-bet / small / big / over / lead-shove slices |
| Raises | generic + custom × heads-up + multiway × deep + short-SPR shove, each with check-raise censoring when villain checked first |
| Barrel conditioning | every lead-bet estimator multiplies by prior-street lead-bet probability per holding (generic + custom); generic estimators also multiply by the observed prior bet-size slice probability |
| Check conditioning | generic + custom × heads-up + multiway lead-bet estimators multiply by one minus that probability for each clean prior check |
| Fallbacks | tier-range equity (exact on river), made-hand pools (exact), random-hand equity as last resort; an empty pool returns null and is never read as zero |

## Truth-probe calibration

Analytic mirrors drift from the code they mirror, so each new estimator is
validated against a truth probe: for every possible villain holding, call the
real `botDecide` many times (typically 20–200 reps, scaled to the mass in the
bucket) to measure P(action | holding), weight holdings by those frequencies,
and compute hero's exact equity against that frequency-weighted range. The
estimator's quote is then compared cell by cell. Probe discipline is part of
the method: thin buckets are noise and are not pinned; a multiway stub must
actually be multiway; the probe hero must be the hand class claimed; a cited
truth with no probe log on the exact cell (same pot, bet, stacks) is treated
as stale until re-measured.

Measured agreement after each fix (quote vs `botDecide` truth):

| Version | What was calibrated | Agreement |
|---|---|---|
| v1.8.427 | cold-call weighted range | worst per-hand error 0–5.8 pts across archetypes; the uniform-tier quote it replaced was off by 1–9 pts of hero equity |
| v1.8.433 | generic check-raise censor | within ~1 pt by holding class (value classes check 0.000 measured and modeled) |
| v1.8.435 | custom check-raise censor | sub-point to ~0.6 pt; Rohan is the documented exception — his gate keeps his check-raise monster-heavy and it is priced that way |
| v1.8.438 | generic river triple-barrel | ≤1 pt (Shark top pair ~38%/~0% quoted vs ~39%/~0% truth; unconditioned was ~54%/~28%) |
| v1.8.439 | generic turn double-barrel | 0–2 pts |
| v1.8.440 | generic multiway barrel | ≤1 pt |
| v1.8.441 | custom heads-up barrel | 0–2 pts (Donald ~33%/~16% vs ~32%/~15% truth) |
| v1.8.445 | generic heads-up prior checks | ~0–2 pts (Shark check-check river ~62%/~46% vs ~61%/~43% truth; Maniac big ~58% vs ~59%) |
| v1.8.446 | generic multiway prior checks | ~0–2 pts (Maniac three-way check-check ~52%/~66% vs ~53%/~68% truth; Shark big ~21% vs ~21%) |
| v1.8.447 | custom heads-up prior checks | ~0–3 pts river (Alice ~59% vs ~60% truth; Donald big ~81% vs ~80%; Amogh ~77% vs ~77%) |
| v1.8.448 | custom multiway prior checks | ~0–3 pts (Donald three-way check-check ~50%/~51% big vs ~48%/~49% truth; Alice over ~21% vs ~18%; Amogh ~47% vs ~49%) |
| v1.8.449 | generic prior bet size | ~0–3 pts on main cells (Shark small-small ~54%/~63% small vs ~54%/~63% truth, big-big ~0% vs ~0%; LAG small-small ~81% vs ~81%; Maniac three-way small-small small ~71% vs ~72%) |

Earlier anchors: raise estimator worst gaps 5.2 / 3.0 / 2.7 pts on
flop/turn/river across all 9 generic villains (thin-mass cells carry sampling
noise in the truth itself); multiway river worst gap 0.9 pts over 48 cells;
generic over-pot slice within ~0.2–2.6 pts. Honest summary: **typical
post-fix agreement ~0–2 pts on the probed cells, worst ~5 pts on thin-mass
cells** — and the probed cells are the ones that motivated each fix.

## The solver lab: failure definitions and tolerances

`tests/solver-lab.js` replays 616 pinned diagnostic spots through the real
coach in jsdom. It runs in CI as its own job and in the daily loop before and
after each version's edits. Reproduce with one command:

```bash
npm run solver-lab
```

Coverage at 616 spots: facing a bet 438, facing preflop action 105, facing a
raise 34, leading 33, exact-EV river 6; river 263 / turn 169 / preflop 107 /
flop 77 by street; heads-up 441, 3-way 157, 4-way or more 18; expected
advice call 290 / fold 233 / raise 60 / bet 27 / check 6. 519 of 616 spots
carry a gross-EV check flag; 58 are tournament-mode spots.

A spot fails when any of these holds:

1. **Wrong action** — the coach's advice differs from the known-correct
   action, or a pinned bet/raise size, required message wording, or message
   length budget is violated.
2. **Guardrail breach** — a leading bet above 1.5× pot outside short-SPR /
   short-stack spots. Leading spots get invariants, not fake-precision EV:
   there is no single correct bet size, only clearly-too-big ones.
3. **Quoted-vs-advice contradiction** — the message quotes equity below the
   price on a call, or above price + 3 pts on a fold.
4. **Gross EV disagreement** — for flagged facing spots, equity is recomputed
   with the same price model the coach used (seeded, shared runouts) and the
   advice must agree within tolerance: **10 pts** for action-range models
   (measured coach-vs-gross tracking is within 5.4 pts generic, 0.5 custom,
   0.4 raise, so the line leaves headroom without failing on noise), **20
   pts** for the tier-range fallback, which is the wrong range for a betting
   price and runs 10–20 pts high. Size-sliced prices carry matching gross
   flags, because checking a big-bet fold against the all-bet average would
   false-fail correct advice.
5. **Exact EV loss** — the 6 river spots with a made-hand pool get exact
   equity by full enumeration; any loss above zero fails, with the loss
   reported in chips.

### Eval card (measured 2026-12-31, v1.8.442 tree)

- **Exact-EV spots:** 6, total exact EV loss **0 chips** (per-spot loss
  median 0, mean 0, p90 0, max 0). EV(call) across those spots ranged from
  −340 to +714 chips, so the zero is not a set of trivial spots: it includes
  a 14.8%-vs-30.1% fold and a 33.0%-vs-30.1% call on the same board texture.
- **Quoted margin distribution** (coach-quoted equity minus price, 450
  facing spots that quote a figure): calls (230) median +20 pts, mean +24.8,
  p10 +6, min +1; folds (220) median −11 pts, mean −13.0, p90 0, max +20
  (the positive tail is qualified overbet-caveat wording, exempted by
  design). The coach is not squeaking by its own prices on most spots.
- **Pass rate:** 616/616. Read this as a regression-suite pass rate, not a
  generalization accuracy — see the tuning disclosure below.

### Tuning vs held-out, stated plainly

The lab is a **regression/tuning set by construction**: it holds the two
diagnostic hands that started the program plus a regression spot for nearly
every coach fix since, spots are added with the fixes they pin, and
expectations are occasionally re-decided when a price model changes (22 spots
flipped call→fold in the barrel-conditioning arc, each re-verified against
truth probes). The worker writing a fix can see the lab. There is a
documented held-out policy — a composition spot on a different board/hand
written from the contract, expectations changed only as named "blessed
changes" — and executed instances (a held-out composition board tracking
within 0.6 pts in v1.8.371), but there is no standing held-out set whose
score is reported here, so none is claimed. Gross checks share the coach's
model family: they catch wiring, routing, and regression errors better than
model-form errors. Model-form errors are what truth probes are for.

### Exclusions

Leading spots are guardrail-checked, not EV-checked. Non-exact facing spots
do not fail on small Monte Carlo EV differences — simulation noise would make
the lab flaky and teach the loop to ignore it. Advice with no equity quote
(set-mines, bluff re-raises, isolates) sits outside the gross check. Spots
whose bucket mass is too thin to measure reliably are deliberately not
pinned.

## Results over time

Lab size by version (0 failures at each reported milestone; the count grows
because spots are added with fixes, so this is coverage of known failure
modes, not an accuracy trend):

| Version | Spots | | Version | Spots |
|---|---|---|---|---|
| v1.8.145 | 13 | | v1.8.394 | 453 |
| v1.8.244 | 130 | | v1.8.411 | 501 |
| v1.8.288 | 202 | | v1.8.426 | 551 |
| v1.8.340 | 255 | | v1.8.437 | 585 |
| v1.8.369 | 354 | | v1.8.442 | 600 |
| v1.8.445 | 603 |
| v1.8.446 | 606 |
| v1.8.447 | 609 |
| v1.8.448 | 612 |
| v1.8.449 | 616 |

Gross-check coverage grew with it: 280/369 at v1.8.371, 387/479 at v1.8.401,
519/616 now.

## Equilibrium benchmark (v1.8.454): ground truth built, not scraped

Calibration above measures estimator-vs-bot fidelity. This benchmark asks the
separate question: how sound is the advice against an equilibrium opponent?
Ground truth is built in-repo (`tests/benchmark-lib.js`), generated offline
(`tests/benchmark-generate.js`), and frozen into
`tests/benchmark-fixtures.json`; CI grades the frozen fixture only
(`tests/benchmark-test.js`, in the `npm test` chain) and re-derives every
certificate from the frozen strategies, so CI never runs CFR and never flakes.
Language is exact throughout: these are equilibria of named abstracted
subgames, never unqualified "GTO."

### Tier 0 — toy games validate the solver

| Game | Known equilibrium | Solver output |
|---|---|---|
| Kuhn poker | value −1/18 ≈ −0.0556; king bets 3× as often as jack bluffs | value −0.0557; king 75.4%, jack 25.6% |
| AKQ half-street, bet 33/75/150 into 100 | queen bluffs bet/(pot+bet); king calls pot/(pot+bet) | bluff 24.2% / 43.0% / 61.0%; call 74.5% / 58.0% / 40.3% |
| Polarized [0,1], bet 33/75/150 into 100 | defender calls 1/(1+bet/pot) | 75.6% / 57.2% / 39.4% |

### Tier 1 — heads-up push/fold, solved over the 169 hand classes

The 169×169 all-in equity matrix is seeded Monte Carlo (4,000 combo-pair/board
samples per class pair, blockers respected, existing evaluator), frozen in
the fixture; the shove/call game at each stack is then solved exactly by
CFR+ over classes weighted by combo counts. Ranges below are combo-weighted
percentages; thresholds sit inside the bands of HoldemResources' public Nash
push/fold chart (cited as sanity only, not as ground truth).

| Stack | SB shove range | BB call range | SB value (bb/hand) |
|---|---|---|---|
| 5bb | 71.3% | 61.9% | +0.051 |
| 10bb | 57.9% | 37.3% | −0.055 |
| 15bb | 46.1% | 27.1% | −0.139 |
| 20bb | 39.8% | 20.8% | −0.198 |

### Tier 2 — river subgames solved by vector CFR+

8 fixed-board river subgames (dry, wet, paired, monotone, straight-heavy,
ace-high, low-connected, broadway; pot 100 chips, one bet size 33–100, stack
100–500). Both ranges are every combo in preflop tiers 1–4 (213–241 combos),
built by that stated rule, not hand-tuned. The tree is check/bet, then
fold/call — no raises. Vector-form CFR+ with alternating updates, sorted
showdown cumulative sums, and explicit card-removal correction; convergence
is certified by exact best-response traversal, exploitability being half the
sum of both players' best-response gains. Every subgame certifies far below
the 0.1%-of-pot entry threshold: measured exploitability is
0.00006%–0.00025% of pot.

### Coach grading: soundness, reported separately from profitability

Held-out protocol: the spot-generation procedure and seed (20270102) are
recorded and SHA-256-hashed in the fixture manifest before grading; the coach
version is frozen for the reported run (v1.8.453, neutral mode — villain is
the Shark archetype, the app's winning baseline); any coach change motivated
by these spots retires this set and a fresh seed generates a new one. Per
subgame, 16 in-position combos facing the bet and 16 out-of-position root
combos were sampled without replacement: 256 decisions. EV loss is per
combo-decision against the equilibrium strategy of that abstracted subgame.

- **Reach-weighted mean EV loss: 0.214 bb/decision** (bootstrap over
  subgames, not combos: 95% CI 0.074–0.445), median 0, p90 0.42 bb,
  max 12.36 bb, 24.6% of decisions above 0.05 bb.
- The tail is one board: on 6♠5♦4♣K♥2♦ the coach folds AA, AK, and KQ to a
  75-into-100 bet, pricing Shark's value-heavy betting range; against the
  equilibrium betting range those are profitable calls. That is the
  soundness/profitability split in one spot — an exploitative fold against
  this bot, an unsound one against equilibrium — and it is reported, not
  tuned away, because tuning to it would retire the held-out set.

Bot probing (profitability side, never merged with the number above): each
archetype's `botDecide` was probed 24 times on 12 sampled combos per subgame
facing the bet (96 spots each); mean EV loss of the probed action
distribution against the best response to the equilibrium betting range is
Shark 0.106, Station 0.109, Rock 0.095, swimkev (LAG) 0.103 bb/decision.

### What this benchmark does not show

- **Abstraction mismatch.** One bet size, no raises, ranges fixed by preflop
  tier. Equilibrium of this subgame is not equilibrium of the real hand;
  earlier streets, other sizes, and range construction from actual action
  are all abstracted away.
- **Range assumptions.** Tier 1–4 ranges are a stated rule, not a claim about
  what any player holds; different ranges move every number.
- **Heads-up only.** The equilibrium guarantee is two-player zero-sum. The
  benchmark stays heads-up and says so; multiway advice is not certified by
  it. Rake is not modeled.
- **Monte Carlo equity matrix.** Tier 1 equilibria are exact given the frozen
  matrix; the matrix itself carries ~0.8 pt sampling error per cell.
- **Small held-out sample.** 256 decisions over 8 subgames; the bootstrap CI
  is wide because subgames, not combos, are the independent unit.

## Known limitations

1. **Prior-street raises and calls are not conditioned yet.**
   Prior clean checks are conditioned on every lead-bet route; prior bet
   size is conditioned for generic villains, not yet for the custom four. Same-street check-raises are
   censored; a prior check followed by a call or raise that street is not
   treated as a clean check.
2. **Preflop call ranges are not conditioned postflop.** A villain who
   cold-called preflop enters postflop pricing from his bet model, not from
   his weighted calling range.
3. **No exact ICM.** A flat risk premium (+4/+8/+12 pts by effective stack)
   stands in for payout-structure math; bubble call needs can run far above
   what the premium adds.
4. **Multiway extra players are uniform tiers** beyond the priced
   bettor/raiser (callers-ahead tier 3, everyone else any-two-cards), worth
   roughly +4–11 pts of equity overstatement in affected cells; the price
   caps at 3 opponents.
5. **Bet-size conditioning is slice-based, not continuous**, and hero's own
   bets/raises are rule-based rather than EV-priced (no fold-equity model
   beyond break-even arithmetic and foldiness heuristics).
6. **Fallback prices remain** for unknown villains, empty estimator pools,
   and some preflop cells, and are materially less accurate than
   action-conditioned prices by the project's own measurements.
7. **Calibration is against these bots, on probed cells.** There is no broad
   random-spot accuracy study and no validation against human play; solver
   validation is the equilibrium benchmark above, inside its abstraction.
   Thin-mass cells carry several points of truth-sampling noise.
8. **The lab is visible and tuned-to** (above), and no amount of jsdom
   proves iPhone Safari visuals — the final visual gate is a human holding a
   phone.
