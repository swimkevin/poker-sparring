# Poker Sparring

**Texas Hold'em training app — spar against AI opponents modeled on real player types, or host private online tables with friends.**

▶️ **Live demo:** https://swimkevin.github.io/poker-sparring/ · **Evaluation:** [`docs/EVAL.md`](docs/EVAL.md) · **Architecture:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · **Changelog:** [`CHANGELOG.md`](CHANGELOG.md)

![vanilla JS](https://img.shields.io/badge/vanilla-JS-yellow) ![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen) ![tests](https://img.shields.io/badge/tests-6000%2B%20passing-brightgreen) [![CI](https://github.com/swimkevin/poker-sparring/actions/workflows/test.yml/badge.svg)](https://github.com/swimkevin/poker-sparring/actions/workflows/test.yml)

## Screenshots

![Desktop table mid-hand with the coach panel explaining a fold](docs/screenshots/desktop.png)

*Desktop, captured 2027-01-01: eight seats, hero cards and actions in the bottom strip, coach reasoning and hand log alongside.*

<img src="docs/screenshots/mobile.jpg" alt="iPhone table view with all eight seats, hero cards, and action buttons" width="330">

*iPhone, captured 2027-01-01: the full table, hero strip, and actions fit one screen with the tab bar below.*

## Why I built this

I play low-stakes poker with my friends — Rohan, Amogh, and Nathan. The bots at this table are named after them, and they play like them: Rohan calls everything and never 3-bets, Amogh bombs the pot the second he likes his hand, Nathan traps you and then leaves right after winning a few big ones. I was advised to give them "professional" archetype names; I declined. This is a personal project first, and the table feeling like our actual game is the whole point.

I built it because I wanted realistic practice. Textbook poker AI plays like a textbook — my friends don't. Every bot here is tuned from watching real hands: when the coach tells you how to exploit a player type, it's the same adjustment that works at the home game. And when my friends try it and something feels wrong, that's a bug report — several bot behaviors in this repo came straight from them.

I held it to a production standard: daily tested releases, every bug gets a regression test that fails without its fix, and the whole thing is vanilla JS with zero dependencies — because a poker trainer should work on a plane, and because the engineering should be readable enough to learn from.

The deeper reason I built it this way: this project was an autonomous agent with guardrails. It improved its own codebase daily, verified every change against 46 test suites, and learned from its mistakes — the loop's instructions grew smarter with each run. The loop ran through v1.8.455 and was then stopped deliberately at close-out; knowing when to stop iterating is part of the system too. That's the AI engineering I want to do professionally: not just writing code, but building systems that write better code over time, within constraints you can verify.

## How this repo is built with AI agents

This repo is built by autonomous AI agents working inside guardrails I set — the agents write the code, the gates decide whether it ships.

- **Autonomy with bounds.** A daily loop picked the next improvement, implemented it, and shipped it as a versioned release — up to 5 versions a day (450+ releases). Anything needing my account, money, or a product decision waited for me.
- **Evaluation before shipping.** Every release re-runs the full suite (46 suites, 6,000+ assertions — a deliberately conservative floor, since one seeded evaluator differential sweep alone is 12,021) plus the solver lab (616+ pinned spots, 0 failures) and a 10-hand live eval. The evaluation methodology, tolerances, and honest limits are in [`docs/EVAL.md`](docs/EVAL.md). Every bug gets a regression test verified to fail without its fix.
- **Cost and time.** A release costs one full suite run (~20 minutes) plus the lab and live eval — no human review in the loop for routine fixes, but the gates above are the review.
- **Honest failure log.** What breaks is written down: 4 production incidents in `docs/INCIDENTS.md`, each with a regression test or a release-flow guard, and the lessons in `docs/AI-WORKFLOW.md` — including the emergency rollback (v1.8.214) that taught the release flow its cache discipline.

## By the numbers

- **Daily tested releases** (v1.8.455) — iterative, tested releases, not one big bang
- **6,000+ test assertions** across 46 suites: unit, component, smoke, netplay, worker, service worker, and live coach audits — including a 12,021-assertion seeded differential sweep that checks the fast evaluator bit-for-bit against the reference evaluator
- **Solver lab** — 616+ pinned spots where the coach's advice is checked against exact expected value on river made-hand spots and seeded gross-EV checks elsewhere, 0 failures, 0 exact EV loss (see [`docs/EVAL.md`](docs/EVAL.md) and `tests/solver-lab.js`)
- **Equilibrium benchmark** — ground truth built in-repo, not scraped: toy games with known equilibria, heads-up push/fold solved over all 169 hand classes, and 8 river subgames solved by vector CFR+ and certified by exact best-response traversal (exploitability under 0.001% of pot). On 256 held-out decisions the coach's reach-weighted mean EV loss against equilibrium is 0.214 bb/decision, median 0 (see [`docs/EVAL.md`](docs/EVAL.md))
- **14 AI opponent archetypes** (10 seated in cash games, 10 in tournaments), each with distinct, exploitable tendencies
- **0 runtime dependencies** — vanilla HTML/CSS/JS, no framework, no bundler, no build step
- **4 architecture decision records** (`docs/adr/`) explaining every major tradeoff
- **Live coach audits** — real hands played, every finding turned into a regression test

## What it is

An offline-first poker practice app. Play cash games and tournaments against 14 AI opponents across the two modes, 10 seated in each (heads-up is a flag-gated experiment — see Features) — each modeled on a real player archetype (the rock, the calling station, the maniac, Alice the ultra-tight vault) with distinct, exploitable tendencies. A coach explains the math behind every decision in plain English, pricing each spot against the range the opponent's action represents (methodology and limits: [`docs/EVAL.md`](docs/EVAL.md)). Or host a private online table and play real hands with friends from a link. No accounts, no signup, no real money.

## Why this stack

- **Vanilla JS, zero dependencies** — no build step: the app runs by opening `index.html`. The poker core (`cards → evaluator → equity → engine → bots`) is DOM-free, so the exact same code runs in Node tests and the browser. (See `docs/adr/0001-vanilla-js-zero-dependencies.md`.)
- **Local-first storage** — stats live in `localStorage`. A poker trainer doesn't need your email, and it works on a plane. (See `docs/adr/0002-local-first-storage.md`.)
- **Heuristic bots, not ML** — every bot decision is a readable rule you can debug, test, and explain. A neural net would be a black box you can't fix when it plays badly. (See `docs/adr/0003-heuristic-bots-not-ml.md`.)
- **GitHub Pages** — free hosting, instant deploys from `main`, versioned releases. (See `docs/adr/0004-static-deploy-github-pages.md`.)

## What I learned (and what I'd do differently)

**Silent failures are the worst bugs.** Twice (v1.8.65, v1.8.68) the coach panel went blank because an undeclared variable threw a `ReferenceError` that the coach's `try/catch` swallowed. The logic was correct; the error handling hid the evidence. Fix: a `?coachdebug=1` mode that surfaces coach errors to the console instead of swallowing them, plus static checks that fail without each fix. Lesson: error handling should never make bugs invisible. Applied repo-wide in v1.8.105: every `catch` routes through a `quiet(e)` helper that logs under `?psdebug=1` — bare `catch {}` survives only where the failure is genuinely ignorable.

**Test the composition, not just the units.** Unit tests passed while the coach rendered nothing — the bug was in how pieces were wired together, not in any single function. The `tests/coach-scenarios.js` suite now checks end-to-end wiring (branch conditions, destructured context, HTML structure), not just isolated logic.

**Cut scope earlier.** Heads-Up and Push/Fold Trainer shipped as hidden, half-finished modes (`display:none` in the DOM). They should have been cut or finished — shipped-but-hidden reads as unfinished, not ambitious.

**Test the harness, not just the app.** In v1.8.103 the 10-hand live eval kept stalling on hand 5 — not an app bug, but the harness never clicking "Rebuy" on the felted modal. A test loop that can't finish is a test loop that can't protect you: the harness now handles modals, takes a hand count, and the stall autopsy it grew is documented for the next one.

**What I'd do differently next time:** add JSDoc types or TypeScript from day one (the entire `posName` bug class was a typo-level error a type checker catches instantly), and build mobile-first instead of retrofitting it.

## Engineering highlights

**Zero-dependency vanilla JS.** No framework, no bundler, no build step. The poker core (`cards → evaluator → equity → engine → bots`) is DOM-free by design — the same code runs in Node tests and the browser.

**6,000+ test assertions, 6 layers.** Unit, component, smoke (full hands auto-played in jsdom), netplay, worker, and live coach-audit tests. The suite verifies the invariants that matter: chip conservation, legality of every engine action, hole-card privacy per seat. Every bug gets a regression test verified to fail without its fix.

**Real-time multiplayer on Cloudflare Workers.** One Durable Object per room, authoritative game state, per-seat snapshots so hole cards never leak. Auto-reconnect with backoff, host migration if the host drops.

**Coaching engine.** The coach encodes solver-derived principles — minimum defense frequency, pot-odds math, SPR commitment tiers, range/nut advantage, ICM risk premiums, push/fold charts — plus exploitative adjustments per opponent type, grounded in standard training literature (Sklansky, Harrington, Janda, Clarke).

## How the coach works (and how it gets better)

**It's a rules engine, not a neural net — and that's deliberate.** Every piece of advice traces to a named principle (pot odds, MDF, SPR, ICM) you can verify in a poker book. No black box, no hallucinated ranges.

### Coach improvement methodology

The full methodology — price model, estimator grid, calibration method,
failure definitions, tolerances, and known limitations — is the eval card in
[`docs/EVAL.md`](docs/EVAL.md). The short version:

**1. Price against the action, not the deck.** Every call/fold quote is
equity against the range villain's action represents, compared to the price
(`need = toCall / (pot + toCall)`). The estimators mirror the bots' own
decision branches, conditioned on size slice, check-raises, prior-street
barrels, and every other player still in — a triple-barrel and a lone river
bet are different ranges and are priced differently.

**2. Calibrate against ground truth.** Because each bot is a readable
function, estimator quotes are validated against truth probes that call the
real bot logic thousands of times and measure the range it actually takes the
action with. Typical post-fix agreement is ~0–2 equity points on probed
cells; the measurements are tabled in `docs/EVAL.md`.

**3. Pin every failure.** The solver lab (`npm run solver-lab`, also a CI
job) replays 616+ diagnostic spots through the real coach and fails on wrong
actions, guardrail breaches, quoted-vs-advice contradictions, gross-EV
disagreement beyond tolerance, and any exact EV loss on river made-hand
spots. It is a regression/tuning set by construction and is reported as one
— not as a generalization score.

**4. Audit live hands.** A 10-hand live eval plays real hands with a mixed
hero policy and flags contradictions, illegal advice, math errors, and
over-long messages. Coach messages stay jargon-free for beginners; the Learn
tab glossary teaches the terms.

CI runs the full suite on every push, plus ESLint and the solver lab as a
separate job. The coach doesn't rewrite itself — improvements are deliberate,
tested, and shipped as versions, like any good training program. When the
coach is wrong, that's a bug report, not a shrug.

## Fair dealing

Shuffled like the pros. Each hand starts with a full 52-card Fisher-Yates shuffle driven by a **cryptographic RNG** (Web Crypto in the browser, Node crypto in tests) — the same class of randomness regulated sites use — with rejection sampling so every shuffle index is unbiased. The whole deck is shuffled once per hand and dealt in order, exactly like a live dealer (PokerStars documents the same approach: once shuffled, the order is set). `Math.random` is not used for dealing whenever a crypto RNG exists (a fallback remains for environments with neither Web Crypto nor Node crypto) — it's predictable and fails the fairness bar. The shuffle is covered by statistical tests in the suite.

## Features

**Play**
- Cash games and tournaments vs 14 AI archetypes across the two modes — including Alice, the ultra-safe vault who never bluffs, and Donald, the sticky semi-bluffer
- Heads-up mode and push/fold trainer are experimental — enable via `?flags=headsUpMode,pushFoldTrainer`
- Custom opponents: tune looseness, aggression, bluff frequency; name them after your friends
- Exploit Lab: pick a river spot, toggle the opponent (balanced, station, over-folder, LAG, or your custom bot), and see the best play and what adjusting is worth in chips — model-based best response, labeled as such
- Session resume: leave mid-session, pick up with the exact same stacks
- Leave mid-hand, come back to the exact same spot — switching tabs freezes the game (bots, timers, auto-deal countdown) and resumes it untouched
- Live hand-strength label under your cards ("Two Pair, Eights and Sixes") and a winner line after showdown ("Rohan won with Full House, Aces over Eights")
- Hand replayer with street-by-street review, training stats (VPIP/PFR/bb/100), leak tracker

**Coach**
- Every spot explained in plain English: pot odds vs your equity, implied and reverse-implied odds, SPR commitment, minimum defense frequency
- Tournament-aware: ICM risk premiums near pay jumps, shove-or-fold guidance under 12bb, bubble exploitation for big stacks
- Exploit adjustments by opponent archetype; post-hand recaps that grade the hand-defining decision
- Range reads in plain words, adjusted for the player and the board: "his range is capped — mostly one pair or a draw; a monster would have raised on this draw-heavy board"

**Online with friends**
- Host a table, share a 6-character code, up to 8 players
- Table chat, session ledger, rebuys, sit-out
- Resilient: auto-reconnect, host migration, spectator mode

**Learn tab.** Hand-rankings table (what beats what, with examples), 8 beginner rules, glossary, and curated books/sites.

**Mobile-first.** Minimalist table layout, always-visible hero cards, thumb-zone controls. No scrolling on game screens.

**Updates.** New releases are checked only when you tap the footer's "Check for updates" — no automatic popups.

## Project structure

```
poker-sparring/
├── index.html / css / js      # the app — no build, no bundler
│   └── js/
│       ├── cards.js           # card primitives
│       ├── evaluator.js       # 7-card evaluator
│       ├── equity.js          # estimator grid: action-narrowed ranges, exact river pricing
│       ├── engine.js          # game rules: betting, side pots, showdown
│       ├── bots.js            # archetypes + heuristic decision engine
│       ├── pushfold.js        # push/fold drill scenarios + feedback
│       ├── exploit.js         # Exploit Lab: best response vs each player type
│       ├── stats.js           # localStorage training stats
│       ├── replay.js          # hand-history capture + replay
│       ├── names.js           # username / custom-bot name prefs
│       ├── ui.js              # DOM rendering only
│       ├── app.js             # conductor: game flow, coach, tournaments
│       ├── online.js          # online lobby + table UI
│       ├── netplay.js         # WebSocket client w/ auto-reconnect
│       └── room-server.js     # authoritative room (worker + mock)
├── worker/                    # Cloudflare relay (Durable Object rooms)
├── tests/                     # unit, component, smoke, netplay, worker
├── docs/                      # ADRs, architecture, testing, roadmap
└── CHANGELOG.md
```

## Run it

```bash
npm test          # full suite
npm run serve     # → http://localhost:8000
```

Or just open `index.html` — no build step.

## Honest limitations

- **Bots are heuristics, not solvers.** Tiered ranges, Monte Carlo equity, pot-odds math — solid fundamentals, not GTO. Labeled as such throughout.
- **Online is beta** — built for friends, not real money (there is none).

## Roadmap

See [`docs/ROADMAP.md`](docs/ROADMAP.md) for the plan, [`CHANGELOG.md`](CHANGELOG.md) for what's shipped.

---

*Built by Kevin Song — practicing poker and practicing shipping, one version at a time.*
