## Highlights

Poker Sparring is a Texas Hold'em trainer with a solver-informed coach, 14 AI opponents modeled on real player types, and private online tables. The recent arc, in brief: the coach's advice is checked in a solver lab (616 pinned solver-lab spots; exact-EV river spots, seeded gross-EV checks elsewhere, 0 failures; see docs/EVAL.md); the leak tracker mirrors every coach rule, so the post-hand review can never disagree with the advice; the mobile table was re-spaced and re-polished from Kevin's iPhone checks; an emergency rollback (v1.8.214) taught the release flow its cache discipline — a phone running stale assets looks exactly like a broken build; and the copy was scrubbed of invented river cards, hardcoded ranks, and results-oriented recap praise. Full history below, newest first.

## [1.8.455] — Exploit Lab: best response against each player type, live

A new Lab tab puts one river board (K♠T♥4♦2♣7♥) under four controlled spots — bluff, thin value, strong value, bluff-catch — and toggles the opponent between Balanced (Shark), Station, Over-folder (Rock), LAG (swimkev), and any custom bot the user built. Every villain holding is weighted by how often that player type checks it, each hero option is priced exactly against the modeled fold/call/raise response, and the headline is the adjustment gain: best play against this opponent minus balanced play against this opponent, in chips. Bluffing the Station flips to a check worth about 34 chips more than the balanced bet; thin value sizes up to 150 against the Station; the bluff-catch folds against Station and Rock and calls against LAG. It is labeled a model-based best response, not solver output, with the stubbornness translation disclosed in How-it-works. Also fixed: the benchmark's bot-probing row now probes swimkev's actual archetype id (`lag`) instead of falling back to Shark (0.103 bb/decision), the Stats subtitle no longer leaks experiment-flag jargon, and the 900px brand-collapse rule is no longer nested inside the 640px block where it could never apply at tablet widths. Lab: 616 spots.

## [1.8.454] — Equilibrium benchmark: ground truth built in-repo

The eval card measured estimator-vs-bot fidelity; it could not say how sound the advice is against an equilibrium opponent. Now it can, within a named abstraction. Tier 0 toy games validate the CFR machinery against known equilibria (Kuhn value −0.0557 vs −1/18, king:jack bet ratio ~3:1; AKQ bluff/call frequencies and the polarized [0,1] defender call frequency at three bet sizes). Tier 1 solves heads-up push/fold over all 169 hand classes from a seeded Monte Carlo equity matrix frozen in the fixture (10bb: SB shoves 57.9%, BB calls 37.3%). Tier 2 solves eight fixed-board river subgames by vector CFR+ with sorted showdown sums and explicit card-removal correction, each certified by exact best-response traversal at 0.00006%–0.00025% of pot exploitability, far under the 0.1% entry threshold. Coach grading follows the held-out protocol (procedure and seed hashed in the fixture manifest, coach frozen at v1.8.453, neutral Shark villain): 256 decisions, reach-weighted mean EV loss 0.214 bb/decision, median 0, p90 0.42, with the tail honestly attributed to one board where the exploitative fold against Shark is unsound against equilibrium. Bot probing is reported separately as profitability, never merged. CI grades the frozen fixture only and re-derives every certificate; generation is offline. Lab: 616 spots.

## [1.8.453] — Fresh screenshots replace the October capture

The README hero and social-share image were an October 2026 capture whose caption admitted a fresh one was pending. Kevin's 2027-01-01 desktop and iPhone screenshots are now cropped of browser/phone chrome and wired in: desktop table with coach panel as the hero, iPhone table below it, and a 1200×630 crop as `og:image` with a large-image Twitter card. The README first screen gains evaluation/architecture/changelog quick links, and the project-structure note for `equity.js` now names the estimator grid it actually contains. Lab: 616 spots.

## [1.8.452] — Coach value-bet message stops repeating itself

The final coach-eval pass flagged one tone issue: a river value bet with trips on a paired board repeated the full-house warning twice (once as the sizing reason, once as the vulnerability note) and ran 528 characters, over the 500-character budget. The note now only appears when the sizing reason did not already say it. Lab: 616 spots.

## [1.8.451] — The online table looks like the normal game and fits the page

Kevin's multiplayer smoke test showed a giant felt with seat boxes clipped by the edges, the hero duplicated at the top and in the bottom strip, and action buttons below the fold. The online table now reuses the single-player 8-seat ring: players are rotated so the hero is always bottom-center, opponents spread over the same fixed ring slots for 2–8 players, seat boxes are compact with no empty card/action rows, and the hero's cards live only in the bottom strip. In the table view the intro header is hidden, the felt is viewport-sized with feed and chat in a side column on desktop, and the mobile flex chain lets the felt shrink so Fold/Call/Raise stay on the page at phone widths. Desktop/jsdom-verified; Kevin's iPhone is still the final visual gate for the online table. Lab: 616 spots.

## [1.8.450] — Lobby chat shows up live, rooms default to 8, bet buttons are readable

Kevin's two-window multiplayer smoke test found lobby chat arriving late: chat updates broadcast as `state` messages, but the lobby rendered the stale `lastLobby.chat`, so earlier messages only appeared after another lobby refresh. The client now merges state chat into the lobby, renders the freshest chat from either message, builds the lobby from a lobby-state snapshot if that arrives first, and preserves the chat draft and focus across re-renders — a joiner sees history and live messages without sending first. Rooms now default to 8 players (host form, config fallback, and room default), matching the "up to 8 players" copy instead of showing 6 max. From Kevin's iPhone screenshots: the bet panel Confirm/Cancel were white on cream because the mobile hero-bar white-text rule leaked into the light panel — Confirm now keeps dark text on gold and Cancel uses theme panel/text colors in both themes (online inline bet buttons audited the same way), and the mobile coach sheet no longer repeats "Coach" above the tip. Lab: 616 spots.

## [1.8.449] — A generic bet is priced by the size of his earlier bets

The barrel arc conditioned a lead bet on the fact that villain bet earlier streets, but not on how big those bets were — and generic sizing is a strong tell: value hands bet a bigger fraction of the pot than weak pairs and bluffs. Top pair AQ on Q7259 against Shark's river bet after small flop and turn bets read ~38% all-bet; conditioning each holding on the probability of the observed size slice (small under 0.7 pot, big 0.7–1.0, over above pot, mirroring each holding class's sizing fraction, the 0.85–1.15 size jitter, and the friendly size-up) gives ~54% (botDecide truth `hidden_files/449-size-truth.log` ~54%; his small river slice ~63% against ~63% truth), while the same hand after big-big earlier bets is ~0% (truth ~0%). LAG small-small is ~81% (truth ~81%), Maniac three-way small-small small ~71% (truth ~72%), and turn/multiway cells track within ~0–3 points on the main cells. Coach, leak tracker and lab gross checks pass the sized timeline on every generic route, and the quote names the sizes in plain language. Existing barrel pins reprice onto size truth (Rock's pot-sized turn bet moves his river overbet quote 24% → 3%: a Rock only bets big with monsters), and 13 lab cells flip fold → call: LAG, Bully and Gambler top-pair river big-bet spots whose timelines start with a small flop bet — for friendly sizers a small bet is weak pairs and draws, so the river big bet is far weaker than the lone-bet price claimed (flop-small river-big botDecide truth ~53% LAG, ~52% Bully, ~55% Gambler against ~49–50% quoted). Custom prior bet size is not conditioned yet — Alice, Amogh and Donald size by their own rules. Lab: 616 spots.

## [1.8.448] — A custom multiway bet after checks is priced by the checks

Custom heads-up prior-check conditioning shipped in v1.8.447; three-way, Alice, Amogh, Donald and Nathan still priced a check-check river bet as a lone bet. Top pair AQ on Q7259 three-way against Donald's check-check river bet read ~39% all-bet and ~35% against his big bet; conditioning each holding on one minus Donald's own prior-street lead-bet probability at the multiway opponent count gives ~50% and ~51% (botDecide truth `hidden_files/448-check-custom-multi-truth.log` ~48%/~49%; Donald small ~48% against ~47% truth, Alice over ~21% against ~18%, Amogh ~47% against ~49%). Nathan's range on this board is empty before and after the checks, so his null fallback is unchanged. Coach, leak tracker and lab gross checks pass the bet/check timeline on every custom multiway route (all-bet, big, over, small), the quote and guard-fold message name the checks, and the legacy bet-only timeline helpers are removed — every lead-bet price now conditions on the full prior bet/check sequence. Prior-check conditioning is complete. Lab: 612 spots.

## [1.8.447] — A custom heads-up bet after checks is priced by the checks

Generic prior-check conditioning shipped in v1.8.445–446; Alice, Amogh, Donald and Nathan still priced a check-check river bet as a lone bet. Top pair AQ on Q7259 against Alice's check-check river bet read ~49% and folded her overbet; multiplying by one minus each bot's own prior-street lead-bet probability (`customBetProb` on the earlier board, not the conservative check-raise return for Alice/Nathan) gives ~59% (botDecide truth `hidden_files/447-check-custom-truth.log` ~60%; Donald big ~81% against ~80% truth, Amogh ~77% against ~77%, Donald turn big after a flop check ~86% against ~84%). Nathan's range on this board is empty before and after the checks, so his null fallback is unchanged. Coach, leak tracker, trapper gate and lab gross checks pass the bet/check timeline on every custom heads-up route (all-bet, big, over, small, shove, river and postflop), and the quote names the checks. Custom multiway prior checks are next. Lab: 609 spots.

## [1.8.446] — A generic multiway bet after checks is priced by the checks

v1.8.445 conditioned generic heads-up lead bets on clean prior checks; multiway still priced a check-check river bet as a lone bet. Top pair AQ on Q7259 three-way against Maniac's check-check river bet read ~45% all-bet and ~60% against his small bet; conditioning at the multiway opponent count gives ~52% and ~66% (botDecide truth `hidden_files/446-check-multi-truth.log` ~53%/~68%; Shark big ~21% against ~21% truth, LAG small ~71% against ~71%). Coach, leak tracker and lab gross checks now pass the bet/check timeline on every generic multiway route (all-bet, big, over, small), and the quote names the checks. Custom prior checks are next. Lab: 606 spots.

## [1.8.445] — A generic heads-up bet after checks is priced by the checks

The barrel arc conditioned a lead bet on prior-street bets; a villain who checked the flop and turn and then bet the river was still priced as a lone river bet, even though the checks remove the hands that would usually have bet earlier. Top pair AQ on Q7259 against Shark's check-check big river bet read ~28% and folded at a 44% price; conditioning each holding on one minus its prior-street lead-bet probability gives ~46% all-in on the big slice and ~62% all-bet (botDecide truth `hidden_files/445-check-truth.js` ~43%/~61%; Maniac big ~58% against ~59% truth, Shark turn big after a flop check ~81% against ~82%). `priorLeadBetFactor` now accepts bet/check descriptors, `villainPriorActions` reads only clean checks (a check followed by a call or raise that street is excluded), and coach, leak tracker and lab gross checks pass the timeline on every generic heads-up route. The quote names the checks in plain language. Existing turn pins whose timelines already had a flop check reprice onto check truth (second pair vs LAG's small turn bet 25% → 32% and flips fold → call; Rohan ace-high dry turn 27% → 28% and flips fold → call). Generic multiway and custom prior checks are next. Lab: 603 spots.

## [1.8.444] — Returning to the table from Online no longer stacks both screens

Found by a headless tab walkthrough of the live app: start a cash game, visit the Online tab, tap "Back to your game" — both `screen-table` and `screen-online` stayed visible, stacked. `UI.showScreen` hid every screen except `screen-online` (the online module manages its own visibility, and its nav-away handler only fires for `.nav-btn` clicks, which the back-to-game button is not). `showScreen` now includes `online` in the hide list, so any screen change hides the online screen; the online module's own `show()` is unchanged. Regression checks in `tests/theme-online-test.js` pin exactly-one-visible-screen on the back-to-game path. Lab: 600 spots.

## [1.8.443] — The eval card, CI gates, and a docs truth pass

Presentation and verification batch from the 2026-12-29 three-angle review. New `docs/EVAL.md` is the coach eval card: price model, estimator grid map, truth-probe calibration method with measured errors (~0–2 points typical post-fix, worst ~5 on thin-mass cells), solver-lab failure definitions and tolerances, coverage map, the tuning-vs-held-out disclosure stated plainly, exclusions, results over time, and known limitations — including the measured distribution behind "0 exact EV loss" (6 exact spots, EV(call) from −340 to +714 chips; quoted-margin medians +20 points on calls, −11 on folds). README numbers were audited claim by claim and the contradictions fixed (42 vs 44 suites, 310 vs 450+ releases, a stale measured-assertion total, exact-EV overstatement, per-mode archetype counts, dated screenshot caption); the stale coach-methodology section now summarizes and links the eval card. The docs-freshness test now forbids stale figures instead of only requiring correct ones: exclusive suite/spot counts, release floors within 25 of the CHANGELOG, a stale-phrase list, feature-flag defaults checked against code, LICENSE/.gitignore/CI presence. CI gains an eval job (ESLint + solver lab on every push). Cleanup: MIT LICENSE added, `hidden_files/` gitignored, ROADMAP app.js size and monetization tone corrected, ARCHITECTURE equity description updated to the estimator grid, solver-lab and TESTING runtime claims corrected to measured minutes, FEATURE_FLAGS customBots default corrected to on. One app change: first run now respects `prefers-color-scheme` (a saved theme still wins), with regression tests for all four saved/OS combinations. Lab: 600 spots.

## [1.8.442] — A custom multiway barrel is priced by every street too

Custom multiway lead bets still priced as a first bet: top pair AQ on Q7259 three-way against Donald's triple-barrel read ~39% all-bet and ~35% against his big river bet, where conditioning on the flop and turn bets gives ~22% and ~9% (Alice ~18% against ~23% lone-river; Amogh ~26% against ~44%). The custom multiway estimators (all-bet, big, over, small via `customMultiSlice`, plus Donald's river over-pot pool) now take `priorBets` and multiply by `priorLeadBetFactorCustom` at the multiway opponent count; coach and leak tracker pass the timeline's prior lead bets on every custom multiway route, completing the barrel-conditioning arc across generic/custom and heads-up/multiway. Prior-street raises, calls and checks are still not conditioned. Lab: 600 spots.

## [1.8.441] — A custom barrel is priced by every street too

Custom heads-up lead bets (Alice, Amogh, Donald, Nathan) still priced as a first bet: top pair AQ on Q7259 against Donald's triple-barrel read ~65% all-bet and ~66% against his big river bet, where conditioning on the flop and turn bets gives ~33% and ~16% (botDecide truth `hidden_files/441-truth.js` ~32%/~15%; Alice ~31% against ~49% lone-river, truth ~31%; Amogh ~48% against ~73%, truth ~50%). New `priorLeadBetFactorCustom` mirrors each custom bot's prior-street lead-bet probability via `customBetProb` on the earlier board; the custom heads-up estimators (all-bet, big, over, small, shove, river and postflop) take `priorBets`, and coach and leak tracker pass the timeline's prior lead bets on every custom heads-up route. Custom multiway barrels are next. Lab: 597 spots.

## [1.8.440] — A multiway barrel is priced by every street too

Generic multiway lead bets still priced as a first bet: top pair AQ on Q7259 three-way against Maniac's triple-barrel read ~45% all-bet and ~13% against his big river bet, where conditioning on the flop and turn bets gives ~36% and ~0% (botDecide truth `hidden_files/440-truth.js` ~35%/~0%; Shark ~28%/~0% against a ~29%/~1% truth). The generic multiway estimators (all-bet, big, over, small, river and postflop branches) now take `priorBets` and multiply by `priorLeadBetFactor` at the multiway opponent count — bluffs are rarer multiway and must still re-fire every street. Coach and leak tracker pass the timeline's prior lead bets on every generic multiway route. Custom barrels are next. Lab: 594 spots.

## [1.8.439] — A turn double-barrel is priced by the flop bet too

v1.8.438 conditioned river lead bets on prior streets; the turn still priced a double-barrel as a lone turn bet. Top pair AQ on Q725 against Shark's big turn bet is ~13% after his flop bet (botDecide truth `hidden_files/439-truth.js` ~15%), not the ~55% lone-turn quote; all-bet ~54% against ~68% (truth ~54%/~68%), Maniac big ~21% against ~57% (truth ~22%). The generic heads-up postflop estimators (all-bet, big, over, small) now take `priorBets` and multiply each holding's bet probability by `priorLeadBetFactor` on the flop board; coach and leak tracker pass the timeline's prior lead bets, and the quote names the flop bet. Multiway and custom barrels are next. Lab: 591 spots.

## [1.8.438] — A river barrel is priced by every street he bet

The coach priced a river lead bet as if it were the first bet of the hand, ignoring that the villain also bet the flop and turn. Bots are memoryless per street, so a bluff must re-flip a small coin every street while value repeats: top pair AQ on Q7259 against Shark's triple-barrel is ~38% all-bet and ~0% against his big river bet, where the lone-river price quoted ~54%/~28% (botDecide truth, `hidden_files/438-barrel-truth.js`: ~39%/~0%; Maniac ~44%/~2% against a ~45%/~2% truth). New `leadBetProbGeneric` mirrors the generic lead-bet branches and `priorLeadBetFactor` multiplies each holding's weight by its prior-street lead-bet probability (made strength and equity on the earlier board, seeded and cached); the generic heads-up river estimators (all-bet, big, over, small) take `priorBets`, and coach and leak tracker pass the villain's prior lead bets from the timeline. The quote now names the prior streets. Existing pins whose timelines already had a flop bet reprice onto barrel truth (Gambler third pair 46% → 14%, Maniac weak pair 30% → 12%). Turn barrels, multiway and custom barrels are next. Lab: 588 spots.

## [1.8.437] — A reshove over a caller is priced by EV, not equity vs the opener

The short-stack reshove verdict priced hero equity against the opener's range alone and assumed he always calls: the caller, his dead money, and all fold equity were invisible, and the break-even double-counted hero's posted blind. A scan of 210 reshove spots found 24 flips, every one a coach fold that is a profitable shove. New `estimateReshoveEV` prices the branch mixture — both fold, opener only, caller only, both continue, opener 4-bets into a capped side pot — with continue/raise rates mirrored from the bots' facing-a-big-raise branches (short villains continue on their call-push tier), weighted open/call ranges, and shared runouts. At 10bb over a 25 open and a call: AJo over Pro+Bully is about +9 chips, KQo over Shark+Station about +31 (both fold 42% of the time), JJ over Rock+Station about +22 at 12bb — all previously folds — while AQo over Nit+Bully is about break-even and still folds, because Nit almost never folds. The quote now states the average chip win and how often both fold. Heads-up, the break-even now charges only the chips hero actually adds. Exact ICM is still not modeled; the flat tourney risk premium remains the approximation. Lab: 585 spots.

## [1.8.436] — A call-call range is priced, not ignored

When a player called the open and then called the squeeze — Rock opens 25, Station calls, Shark squeezes to 100, Rock folds, Station calls 75 more — the coach gave up on multiway pricing and quoted hero heads-up against Shark alone, overstating equity by 7–9 points: AQo quoted ~34% against a ~27% three-way truth at a 27% price, AJo ~31% against ~25%, JJ ~41% against ~34%. The second call does most of the filtering, and ignoring the player entirely also ignored his dead money in the price. New `callCall` range kind prices the staged product of both decisions (cold-call mirror times facing-a-big-raise mirror, the same same-noise product `limpCall` already uses), and `preflopOthersInfo` now upgrades a recorded caller who calls again instead of bailing to heads-up. The same staged product covers limp-then-call-the-open-then-call-the-squeeze, limp-then-call-the-squeeze, and cold-call-the-squeeze-then-call-the-4-bet. Facing-3bet, facing-4bet+ and the leak tracker all inherit it. AJo in position now folds the spot above; JJ out of position still calls at ~35% and QQ raises. Lab: 581 spots.

## [1.8.435] — Custom check-raises are censored by their own bet-first rules

The check censor now covers the custom archetypes, each by his own bet-first logic. Amogh bets first with every hand he would value-raise (validated against `botDecide`: value classes check 0.000), so his river check-raise is bluffs and capped pairs — top pair AQ on Q8429 goes from ~32% unconditioned to ~100% conditioned, and three-way from ~7% to ~89%. Donald's draw/wet-board overbet branches censor most of his value too (~32% → ~83% heads-up). Rohan is the exception that proves the rule: his never-raise gate lets 70% of monsters bet first, but the 30% that check are still the whole raise range, so top pair against his check-raise is still ~0% and still folds. Alice and Nathan cannot check-raise at all under their bot logic, so they keep the conservative unconditioned price rather than a modeled zero. New `checkProbCustom` reuses the validated `customBetProb` mirror (Rohan via the generic bet rate times the monster pass), all five custom raise estimators take `checkedFirst`, and coach, fold guard and leak tracker pass it on every custom route. The multiway core also rescales vanishing acceptance probabilities — a near-impossible check-raise range previously returned no estimate at all and fell back to a betting-range price. Lab: 578 spots.

## [1.8.434] — Multiway and short-shove check-raises are censored too

v1.8.433 priced the check censor heads-up; the same censor was missing where the pot is bigger. Three-way, top pair against Maniac's river check-raise was quoted ~8% — the unconditioned multiway raise pool — when the check-conditioned range gives ~42% beating everyone still in. His short-SPR check-shove heads-up read ~57% against a ~89% truth (the SPR shove pool is flooded with hands that would have bet first), and three-way ~22% against ~48%. The river big-bet guard also had to learn the new price: its escape checked the lead-overbet model before the raise model and folded the three-way check-shove at 48% against a 30% need; raise-priced spots now escape on the raise price. The multiway raise, short-shove and short-shove-multiway estimators now multiply by the same `checkProbGeneric` factor (bluff rate at the multiway opponent count), coach and leak tracker pass `checkedFirst` on every generic route, and the quote names the check. Lab: 574 spots.

## [1.8.433] — A check-raise is not a raise

Facing a raise, the coach priced the villain's whole raise range — but when he checked first on the street, that range is censored: generic bots bet first with essentially all of their value-raise hands (made strength above 0.74 always, 0.55+ whenever equity clears the bet line), so a check removes them and the check-raise pool is mostly the weaker pairs that checked plus bluffs. Top pair AQ on Q8429 against Shark's river check-raise was quoted ~33% and folded at a 33% price; the check-conditioned truth is ~85%, an easy call (TT on 9742K: ~16% unconditioned, ~53% conditioned). New `checkProbGeneric` mirrors the bots' bet-first branches (value, semi-bluff draws, weak-pair coin, bluff rate; validated against `botDecide` check frequencies within ~1 point by holding class) and the heads-up raise estimators multiply raise probability by it when `villainRaiseInfo` sees a check before the faced bet. Coach and leak tracker both price it, and the quote now says the best hands would have bet instead of checking. The identical raise with no prior check still folds. Multiway, short-shove and custom-archetype check-raises are next. Lab: 571 spots.

## [1.8.432] — The custom-bot builder is enabled for everyone

The custom-bot builder was flag-gated off — hidden unless `?flags=customBots` was in the URL — while the README listed custom opponents as a plain feature. Kevin chose enablement over relabeling: `customBots` now defaults on, the builder is reachable from the Bots tab for everyone, and the experimental/URL-only hint is gone. Heads-up mode and the push/fold trainer stay flagged. A default-boot regression test pins the builder visible with no flags in the URL; the flagged-modes end-to-end (add/delete a custom bot) already covered the enabled path. The builder's mobile layout still needs Kevin's iPhone pass. Lab: 567 spots.

## [1.8.431] — A limp-caller's range is modeled, not uniform

Facing an open with a player who limped first and then called the raise, the coach fell back to uniform tiers for everyone — the last unweighted preflop cell — understating hero equity by about 5 points (AQo against Shark's open with Station limp-calling quoted ~35% uniform against a ~40% weighted truth at a 28% price). A limp-caller's range is two decisions deep: how often he limps each tier (Station limps three quarters of his opening range, Nathan traps with his whole range at 60%, swimkev almost never limps behind other limpers because he iso-raises) times how often he then calls the raise. New `limpProb` mirrors the bots' limp branches and the `limpCall` range kind multiplies it by the cold-call mirror from v1.8.427; facing-open, facing-3bet/4bet with others still in, and the leak tracker all price limp-callers through it now. KQo against Rock's open with Nathan limp-calling still folds (~26% vs 28%). Lab: 567 spots.

## [1.8.430] — A cold-caller of the squeeze is in the price too

When a third player cold-calls the squeeze itself — hero opens, Shark squeezes to 100, Station calls 100 cold — the coach gave up on multiway pricing and quoted hero heads-up against Shark, overstating equity by 5–9 points: KQo quoted 27.8% against a 23.3% three-way truth at a 23.8% price (a call that should fold), AQo 34.4% against 27.1%. Facing a 4-bet with a cold-caller of hero's re-raise still in had the same hole. New `coldCallBigProb` mirrors the bots' facing-a-big-raise call branches (tier-1/2 hands mostly re-raise instead of calling, stubbornness-gated tier calls, speculative pair/suited calls), `preflopOthersInfo` now records cold-callers of a re-raise as their own range instead of bailing to heads-up, and facing-4bet prices the 4-bettor plus everyone still in the same way facing-3bet has since v1.8.428. A player who called the open and then calls the squeeze still falls back — that twice-conditioned range is not modeled yet. Lab: 564 spots.

## [1.8.429] — The leak tracker prices preflop calls against the weighted ranges

The post-hand leak tracker flagged preflop loose calls only by tier (tier 6 always, tier 5 against 4bb+) plus the Amogh-shove special case, so dominated tier-3 calls sailed through: ATo calling Rock's early open wins ~30% against his weighted open range at a 38% price, and KQo calling Rock's squeeze wins ~21% at a 32% price — both clear mistakes, neither flagged. The tracker now prices the call with the same weighted estimators the coach uses (open range, open-and-callers from v1.8.427, squeeze-with-others from v1.8.428, 4-bet range, short-shove push range), applies the coach's suited credit and dominated-hand debit at half credit, and flags only when the adjusted equity is 8+ points under the price — marginal calls like AQo against swimkev's squeeze with Station in (~30% vs 31%) stay unflagged, small pairs keep their set-mining exemption, and following the coach's advice still suppresses the flag. Lab: 560 spots.

## [1.8.428] — A squeeze is priced against everyone still in, not just the squeezer

Facing a re-raise with the opener or a caller still live, the coach priced hero heads-up against the squeezer's weighted re-raise range and ignored the other live range entirely — multiway dilution missing exactly where the pot is biggest. The 427 probe measured the overstatement at 3–14 points: AQo after opening, Station calling and swimkev squeezing to 100 quoted 37.9% heads-up against a 30.0% three-way truth at a 31.3% price (a call that should fold); AQo after calling Rock's open with Shark squeezing and Rock still in quoted 34.4% against 19.9% true. New `preflopOthersInfo` reads the timeline for who is still in (opener's weighted open range, cold-callers' weighted call ranges from 427) and `estimateEquityVsPreflopRanges` prices hero against the squeezer plus every other live range over shared runouts. JJ still calls Shark's squeeze over Station (~35% vs 31%); a caller who folds to the squeeze, a back-raise, or a limp-caller still in falls back to the heads-up price. Lab: 560 spots.

## [1.8.427] — Facing an open with callers prices weighted ranges, not uniform tiers

Facing an open with a caller already in, the coach priced the opener at his uniform open tier and every caller at a uniform tier 4 — the last tier-priced preflop cell. The cold-call probe (`hidden_files/427-coldcall-probe.js`, log `hidden_files/427-coldcall-probe.log`) mirrors botPreflop's call branches analytically and validates them against botDecide frequencies: a cold-caller's range is callTier/position-weighted, pairs always call, and tier-1 hands are depleted by the 3-bet branch (Amogh never cold-calls tier 1 at all). The uniform model understated hero equity by 1–9 points: KQo against a Shark open with Station calling is 36.8% true vs a 30.8% quote at a 27.8% need, TT against a Maniac open plus Station 56.9% vs 47.9%, AQo against Alice's early open plus Station 22.2% vs 18.0%. New `coldCallProb` mirrors the bot's call branches (3-bet removal, LAG's 80% call pre-emption, tier-3 continuation, speculative stack-discount calls, callLine by seat) and `estimateEquityVsOpenAndCallers` runs the weighted opener and each weighted caller over shared runouts with exact tier-noise weights. Facing-open uses it when the open is under 7bb and every caller is a cold-caller with a known archetype; big opens, blind raises, shoves and limp-callers keep the old price. Lab: 556 spots.

## [1.8.426] — A short-stack shove is a push range, not a 3-bet range

Under 13bb the bots switch to push/fold: first-in they shove their whole push tier, facing a raise they shove or call with their call-push tier. The coach priced a short all-in like a deep big open, off the three-bet tier — so QQ folded a Rock 10bb shove at a quoted ~29%, when his push range is tier 3 and QQ is ~65% against it at a 47% price; TT folded too. New `estimateEquityVsPushRange` prices the flat push tier with tier-noise smoothing, and facing-open, facing-3bet (reshove, call-push tier) and the short-stack reshove price all use it for all-ins under 13bb. TT now calls swimkev's short reshove (call-push tier 3, ~53%, not the weighted 3-bet range's ~40%). Deep shoves keep their prices: QQ and AQo still fold the Rock's 200bb shove, and Nathan/Rohan, who never shove, keep the fallback. Lab: 551 spots.

## [1.8.425] — Alice's preflop size is random, not strength

Alice's preflop sizing is deliberately unpredictable: half her raises are the minimum, half are 1.5x pot, and a quarter of those are all-in — the size is chosen after the hand, independent of it. The coach read a big Alice open as a strong range anyway: her late shove was priced at her three-bet tier (tier 1), so QQ quoted ~29% and folded, when her actual late-open range is tier 3 and QQ is ~66% against it. Facing-open now prices every Alice open — min, big or shove — off her weighted open range at her seat, in the short-stack reshove price too. Her early shove still folds QQ (~32% against the tier-1 early range) and her big-blind raise over players who just called keeps the three-bet-tier price from v1.8.424, since that branch really is tier-1 only. Lab: 546 spots.

## [1.8.424] — A big open over limpers is still an open

The coach treated any open of 6bb or more as a 3-bet-strength range. But bot open sizing is 2.5bb + 1bb per limper, so over four limpers a normal Shark open is 6.5bb with his ordinary open range: ATo is ~49% against it, not the 29% the three-bet-tier price quoted, and the coach folded a clear call at a 35% price. swimkev's iso-raise over limpers is bigger still (1.5x pot) with any tier-4-or-better hand at 85% — ATs is ~52% against that range, not the ~41% tier-3 price. Facing-open now counts limpers before the raise: a big open over limpers prices off the weighted open range (swimkev's iso pool is tier <= 4 flat), while a big-blind raise over limpers — the one seat whose bot code raises only three-bet-tier hands at 3.5bb + 1bb per limper — prices off the three-bet tier, so KQs folds the Shark's blind raise instead of re-raising into it. A big open with no limpers keeps the strong-range price. Lab: 542 spots.

## [1.8.423] — An open range is weighted, and the opener's seat matters

Facing an open, the coach priced the villain's early-position open tier uniformly from every seat. Bots open wider late (`openTierLate` at position score >= 0.75), so a late open was priced far too strong: AQo is 50.0% against Alice's actual late-open range (tier 3) but the tier-1 model quoted ~24% and folded a favorite; against Donald's late open AQo is 50.0% vs the tier-2 model's 37.0%, and KQs 43.0% vs 34.0%. New `estimateEquityVsOpenRange` weights holdings by the bot's open probabilities at the opener's position (boundary-tier topP discount, limp factor, Amogh's tier-1 non-shove 0.45, tier-noise smoothing), and facing-open plus the short-stack reshove price use it for normal-sized opens. The probe is `hidden_files/422-preflop-weighted-probe.js` (log `hidden_files/422-preflop-weighted.log`). AQo now calls Alice's late open and still folds her early open; two short-stack reshove spots against a button Rock open flip from fold to shove on the wider late range (JJ/AKo ~59%/56% weighted vs a ~47% break-even). Lab: 538 spots.

## [1.8.422] — A 3-bet range is weighted, not a tier

Facing a 3-bet, the coach priced the villain's whole three-bet tier uniformly — the same flaw v1.8.421 fixed for 4-bets, one raise earlier and bigger. Bot-weighted truth (`hidden_files/422-preflop-weighted-probe.js`, log `hidden_files/422-preflop-weighted.log`: every holding weighted by its 3-bet probability facing a 25 open): JJ is 45.6% against swimkev's actual 3-bet range, not the uniform tier-3 58.2%, because his tier-3+ hands mostly call the open (the 80% call branch pre-empts the 3-bet) and only tier 1-2 re-raise at full rate; QQ is 52.8% weighted vs 65.2% uniform, JJ against the Maniac 66.6% vs 73.5%, QQ against the Shark 50.3% vs 54.4%. New `estimateEquityVsThreeBetRange` weights holdings by the bot's own 3-bet probabilities (base 0.15+0.35·aggression, +0.35 at tier 1, tier-3/4/5 discounts, swimkev's tier-3+ call pre-emption, Amogh's tier-1 non-shove 0.45, tier-noise smoothing; Nathan/Rohan never 3-bet preflop and return null for the tier fallback). Facing-3bet and the short-stack reshove price use it; the lab's threeBet gross check recomputes with it when the timeline shows two raises. JJ now folds swimkev's 3-bet and his shove; QQ still calls the shove. Lab: 534 spots.

## [1.8.421] — A 4-bet range is weighted, not a tier

Facing a 4-bet, the coach priced the villain's whole three-bet tier uniformly. Bot-weighted truth (every holding weighted by its 4-bet probability facing a 75 3-bet): QQ is 51.8% against Rock's actual 4-bet range — tier-2 hands 4-bet a third of the time and outnumber tier 1 — but the tier-1 model quoted 27% and folded a coin flip; against Amogh's deep 4-bet shove (tier 1 only, 55% shove) QQ is 36.5% but the tier-3 model quoted ~66% and got it in. New `estimateEquityVsFourBetRange` weights every holding by the bot's own 4-bet probabilities (tier 1: 0.45+0.4·aggression, tier 2: 0.25+0.4·aggression, wider tiers to threeBetTier−1, tier-noise smoothing; Nathan/Rohan never 4-bet preflop and return null for the tier fallback). It reproduces probe truth within ~1 point for Rock, Shark, Maniac and Amogh's non-shove range. Amogh's deep shove prices tier 1, as in every other spot. Three Rock lab spots flip from fold to call/raise on the corrected math; two Amogh shove spots added. Lab: 530 spots.

## [1.8.420] — The lab's raise gross checks actually run

The solver lab's `grossRaiseMulti`, `grossRaiseShoveShort` and `grossRaiseShoveShortMulti` flags were never wired into the gross-check call, so the raise-multi and shove-short spots added since v1.8.412 were pinned on advice and quoted equity only — the seeded gross-EV recomputation behind the changelog's "gross-checked" claims never executed. The shove branches could not have run anyway: they referenced an undefined `BOTS` and returned an object naming an undefined `need`. All three flags now run the seeded recomputation at the same 10-point tolerance as the other gross checks, with caller tiers matching the coach's dilution. Lab stays at 528 spots, 0 failures, now with the raise spots gross-checked for real.

## [1.8.419] — The coach prices the aggressor, not the caller in front of him

`pickVillain` took the first live opponent with the biggest street bet, so when a caller of a bet or raise sat before the aggressor — both with the same chips in — the coach priced the caller, archetype and all, instead of the player who made the bet. Top pair QA on Q7259 facing the Maniac's river raise to 600 with a caller behind called against a random-hand price; priced against the raiser's multiway raise pool it folds. `pickVillain` now breaks max-bet ties by the latest bet/raise on the street from the timeline, so bet-plus-call and raise-plus-call spots price the aggressor in coach, leak tracker and the eval's villain id alike. Lab moves to 528 spots, 0 failures.

## [1.8.418] — An all-in villain still counts multiway

Multiway dilution counted opponents from `livePlayers().length - 1`, and the engine's `livePlayers` drops a player with no stack and no total bet — so in the lab and advice harnesses, which set an all-in villain's street bet without his total bet, the all-in raiser vanished from the count and the multiway shove-raise price silently became the heads-up price: top pair against the Maniac's short-SPR shove-raise with a third player live quoted ~57% instead of ~21% beating everyone still in, and only a guard folded it. The coach and leak tracker now count opponents from `liveOpponents()` (everyone not folded, all-in included) for the multiway tiers and the random-hand fallback, and the harnesses set `totalBet` like the real engine. A cold shove-raise over a third player's bet now quotes ~21% and folds top pair at a 36% need; a set calls. Lab moves to 526 spots, 0 failures.

## [1.8.417] — A raise over someone else's bet prices off the raise pool

`villainRaiseInfo` only recognized a raise when hero had bet first, so a villain raising a third player's bet with hero cold behind — or raising behind after hero called — fell back to lead-bet multiway prices. Top pair QA on Q7259 cold against Amogh's river raise to 600 over a 200 bet quoted ~44% and called a 33% need; the raise-multi truth is ~6% (v1.8.413 probe) and the model reads ~7%. `villainRaiseInfo` now reads the bet the villain actually faced, whoever made it: needV, SPR and stack fraction come from the faced bet minus the villain's prior street bet and the pot before the raise, which also corrects re-raises (villain bet 200, hero raised 600: needV is 400/1600, not 600/1800) and raises with callers between. Coach and leak tracker already routed through it, so both price cold raises off the raise pools. Lab moves to 525 spots, 0 failures.

## [1.8.416] — A multiway short-SPR shove-raise prices off the shove pool

The last unpriced raise cell: a villain shoving over hero's bet at SPR < 2.5 with a third player live fell back to lead-bet multiway prices. The raise-truth probe (hero bets 200 into 400, villain shoves 800 on Q7259, third player live) measures top pair QA at 20.6% against Maniac's shove, 20.7% against Donald's and Amogh's, 0.0% against Rohan's (a set reads 85.2% / 53.0%) — lead-multi quoted ~45%. New `estimateEquityVsRaiseShoveShortMulti` and `estimateEquityVsRaiseShoveShortCustomMulti` run the v1.8.414/415 shove parts on multiway equity (value gate and SPR branch against everyone still in, shared runouts). Top pair reads 21.0% / 19.5% / 21.8% / 0.0%. Coach and leak tracker route short multiway shove-raises to them, completing raise pricing across deep/short, heads-up/multiway, generic/custom. Lab moves to 521 spots, 0 failures.

## [1.8.415] — A custom short-SPR shove-raise prices off its own pool

v1.8.414 priced generic short-SPR shove-raises, but Alice, Amogh, Donald, Nathan and Rohan still fell through to lead-bet or made-range prices when they shoved over a bet at SPR < 2.5. The raise-truth probe (hero bets 200 into 400, villain shoves 800 on Q7259) measures top pair QA at 56.3% against Donald's shove, 57.0% against Amogh's and 0.0% against Rohan's (a set reads 56.9% against Rohan). New `estimateEquityVsRaiseShoveShortCustom` shares the v1.8.414 parts with each villain's own rule: Alice monster-only, Amogh's monster shove plus the generic short pool, Donald on the generic short pool, Rohan gated SPR/value through the monster pass with no bluff mass, Nathan null. Top pair reads 57.8% / 57.1% / 0.0%, a set against Rohan 52.3%. Coach and both leak paths route short custom shove-raises to it. Lab moves to 517 spots, 0 failures.

## [1.8.414] — A short-SPR shove-raise is not a deep raise

Raise pricing required SPR >= 2.5, so a generic villain's all-in raise at short SPR fell back to lead-bet prices. But the bot's facing-bet logic changes at SPR < 2.5: any hand above 70% equity shoves at `0.35 + aggression * 0.45`, which floods the shove pool with hands that would only call deep. The raise-truth probe (hero bets 200 into 400, Maniac shoves 800 on Q7259) measures top pair QA at 56.9% against the shove, QJ at 50.3%, second pair at 6.1% and a set at 93.3% — the deep raise pool reads 32.2% / 26.9% / 1.2% / 87.5%. New `estimateEquityVsRaiseShoveShort` mirrors the bot: fold gate, the SPR shove branch, plus normal value raises (sized 0.7–1.2x pot+call) and bluff raises (0.9x) clamped to the stack. Top pair reads 57.0%, QJ 49.8%, second pair 7.1%, a set 93.3%. Coach and both leak paths route short generic shove-raises to it on every street. Lab moves to 513 spots, 0 failures.

## [1.8.413] — A custom raise multiway prices off its own pool

v1.8.412 priced generic multiway raises off the raise pool, but Alice, Amogh, Donald, Nathan and Rohan still read the lead-bet multiway price when they raised with a third player live. The raise-truth probe measures top pair QA on Q7259 at 6.0% against Amogh's river raise multiway, 7.3% against Donald's and 0.0% against Rohan's (a set reads 46.7% against Rohan) — lead-multi quoted ~44% / ~39%. New `estimateEquityVsRaiseRangeCustomMulti` shares the v1.8.412 seeded core with each villain's own raise rule: Alice monster-only (ms > 0.78), Amogh's monster shove mass removed from non-shove raises, Donald on the generic multiway rule, Rohan gated value only (ms > 0.60 through the monster pass, no bluff mass), Nathan null. Top pair reads 7.3% / 7.9% / 0.0%, a set against Rohan 52.1%. Coach and leak tracker both route deep custom multiway raises to it. Lab moves to 509 spots, 0 failures.

## [1.8.412] — A generic raise multiway is not a lead bet

A raise with a third player still live was priced off the lead-bet multiway model: the coach's multiway branch never checked whether the villain had raised the hero's bet. The raise-truth probe (`hidden_files/412-raise-size-probe.js`: hero bets 200 into 400, villain raises, third player live) measures top pair QA on Q7259 at 11.8% against the Maniac's river raise and 7.3% against the LAG's (200 reps) — the lead-multi price quoted ~45% / ~40%, calling a 25% price with ~10% equity. New seeded estimator `estimateEquityVsRaiseRangeMulti` weights holdings by the bot's multiway raise rule (value gate on equity against everyone live, the +0.08 weak-hand multiway margin, the bluff band, and the stack-discount margin the heads-up model omits) and dilutes over shared runouts: top pair reads 11.6% / 7.7%, a set 83.0% against a truth of 83.0%. Coach and leak tracker both route deep generic multiway raises to it, with lead-bet slices suppressed. Lab moves to 505 spots, 0 failures.

## [1.8.411] — Alice and Amogh overbets price off the over slice

Heads-up custom overbets were priced lumped except Donald's: Alice's coin-flip overbets (1.2–2.0 pot) and Amogh's all-overbet leads (1.5–2.5 pot) read the all-bet custom price, which includes their monster shoves. `estimateEquityVsBettingRangeCustomOver` and its postflop form now price Alice and Amogh off the size split with the shove mass removed (Donald's river keeps its madeStrength > 0.74 pool), and coach and leak tracker gate every custom overbet on ratio > 1.0 on the river and size overbet pre-river, with lead shoves keeping the monster pool. On Q7759 the lead-truth probe measures two pair at 73.6% against Alice's river overbets and 72.5% against Amogh's, where the lumped model quoted 72.3% / 70.7% — the over model reads 73.4% / 72.9%. Lab moves to 501 spots, 0 failures.

## [1.8.410] — A custom overbet multiway is a stronger slice

The custom multiway overbet slice only covered Donald's river overbet (v1.8.406); every other custom overbet multiway — Donald's wet-board turn bombs, Alice's coin-flip overbets, Amogh's all-overbet line — was priced lumped. `estimateEquityVsBettingRangeCustomOverMulti` now routes through the size split on every street (Donald's river keeps its madeStrength > 0.74 pool), and coach and leak tracker gate on ratio > 1.0 for every custom villain with the lumped price as fallback. On the wet Q7225 turn the lead-truth probe (`hidden_files/410-donald-wet-multi.log`) measures second pair at 21.1% against Donald's overbets with a third player live and top pair at 41.8% — the over-multi model reads 22.9% / 46.4% where the lumped custom-multi model read 32.5% / 50.9%, so second pair calling a 600 overbet at a 38% need now flags as a bad chase. Lab moves to 499 spots, 0 failures.

## [1.8.409] — A custom big bet multiway is a stronger slice

Custom multiway big bets (0.7–1.0 pot) were still priced lumped after the small slice shipped in v1.8.408. `estimateEquityVsBettingRangeCustomBigMulti` dilutes the big pool from `customSizeSplit` over the extra live players; Alice, Amogh and Nathan never bet that size, so their slice is empty and returns null with the lumped price as fallback. On Q7259 the lead-truth probe (`hidden_files/408-donald-river-multi.log`) measures top pair at 31.6% against Donald's big river bets multiway, second pair at 15.2% and two pair at 34.4% — the big-multi model reads 31.1% / 15.7% / 35.1% where the lumped custom-multi model read 33.4% / 10.3% / 39.0%, so a pot-sized bet now folds top pair at a 33% need instead of calling. Coach and leak tracker both gate on 0.7–1.0 pot. Lab moves to 497 spots, 0 failures.

## [1.8.408] — A custom small bet multiway is a stronger slice

Custom multiway bets were priced lumped at every size except Donald's river overbet (v1.8.406). A new `customSizeSplit` in equity.js splits each custom villain's lead-bet probability by size — Donald's generic small/big/over split (now multiway-aware on the bluff rate), Alice's coin-flip small/over with the monster shove removed, Amogh's all-overbet line (small slice empty, returns null), and Nathan's river monster small bet — and `estimateEquityVsBettingRangeCustomSmallMulti` dilutes the small pool over the extra live players on shared runouts. The multiway lead-truth probe on Q7259 (`hidden_files/407-custom-slice-probe.js`, log `hidden_files/408-donald-river-multi.log`) measures second pair at 1.0% against Donald's small river bets with a third player live and top pair at 37.7% — the lumped custom-multi model quoted 10.3% / 33.4%, so the leak tracker stayed silent on a second-pair call at a 25% need. The small-multi model reads 0.8% / 36.8%. Coach and leak tracker both gate on ratio < 0.7 with the lumped price as fallback. Three older Donald turn multiway pins re-decide on the small price, truth-checked: both flush draws quote 32% (small truth 26.9%/28.5%, model 27.2%/27.1% plus draw credit; lumped quotes were 33%/38%) and second pair quotes ~13% (truth 12.2%). Lab moves to 495 spots, 0 failures.

## [1.8.407] — Leak multiway price mirrors the big/small slices

The coach prices a generic multiway lead bet off its size slice — small under 0.7 pot, big at 0.7–1.0, over above the pot — but the leak tracker's multiway price still read the lumped all-bet multi price for big and small bets (only overbets were sliced, v1.8.403). That hid small-bet chases multiway: a weak pair on Q725 wins ~13% against the LAG's small turn bet with a third player live, at a 27% need — the lumped price read ~20% and the tracker stayed silent while the coach folded. The leak multiway price now routes through the same small-multi and big-multi estimators the coach uses, with the lumped price only as fallback when a slice estimator returns null. Coach-advice tests pin the flag and a top-pair control that stays silent. The v1.8.372/373 dead-mirror measurements only considered the weak-fold flag; the bad-chase flag prices multiway calls off the same multiway equity, so the mirror is live — those scenario pins now record the corrected reasoning. Lab stays at 493 spots, 0 failures.

## [1.8.406] — Donald's river multiway overbet is the nuts

Custom multiway bets were priced lumped at every size. Heads-up, Donald's river overbet already reads the over pool (madeStrength above 0.74 only); multiway it fell back to the lumped custom-multi price. The multiway lead-truth probe on Q7759 (`hidden_files/406-donald-multi2-probe.js`, log `hidden_files/406-donald-multi-river.log`) measures two pair QA at 0.0% against Donald's river over-pot bets with a third player live and queens-full at 95.7% — the lumped model quoted 41.1% / 99.5%, so the coach called two pair at a 34% need against a range it never beats. New seeded estimator `estimateEquityVsBettingRangeCustomOverMulti` dilutes the Donald over pool over the extra live players on shared showdowns and reads 0.0% / 95.0%. The coach and the leak tracker's multiway price use it for Donald river bets over the pot; the lab grossOverMulti check gains the custom branch. Two lab spots pin it gross-checked: two pair folds, queens-full raises. Lab moves to 493 spots, 0 failures; gross-check coverage to 401 of 493 spots.

## [1.8.405] — Leak bad-chase mirrors the big/small slices

The coach prices a lead bet off its size slice — small under 0.7 pot, big at 0.7–1.0, over above the pot — but the leak tracker's bad-chase flag still read the lumped all-bet price for big and small bets (only overbets and shoves were sliced). That hid the clearest small-bet mistake in the game: a generic villain's small bet is his monsters, so second pair on Q7259 wins ~3% against the LAG's small river bet and ~4% against Donald's, at a 25% need — the lumped prices read ~25% and ~35% and the tracker stayed silent while the coach folded. Bad-chase now routes generic and Donald-custom lead bets through the same small/big estimators the coach uses (river and postflop forms), Donald's pre-river overbet reads the custom over estimator like the coach, and the lumped price remains only as the fallback when a slice estimator does not exist for that villain. Coach-advice tests pin both flags and a two-pair control that stays silent. Four older leak pins re-decide on the slice price: trips calling Donald's medium river bet now flags (small slice ~4% — his small bets are full houses), while KQ-high vs the Maniac's medium river bet (~18% small slice), the gutshot vs his pot-sized turn bet (~22% big slice) and J9 overcards vs the Rock's big turn bet (~62% big slice — his big bets are draw-heavy) stop flagging.

## [1.8.404] — Amogh's deep preflop shove is tier-1 only

Amogh's preflop shove rule fires only at tier 1 (QQ+/AKs, plus the tier-noise AKo/AQs that slip in), but the coach priced a big or all-in Amogh open at his threeBetTier 3 — the price for a normal re-raise, far wider than the shove. The shove-range probe (`hidden_files/404-amogh-shove-probe.js`, log `hidden_files/404-amogh-shove.log`: every holding through botDecide facing a 25 open at 200bb, hero equity against the shove-weighted range) measures the shove at 1.12% of combos, with QQ winning 36.0%, AKs 41.9% and KK 57.2% against it at a ~50% need — the tier-3 price quoted QQ at 65.9% and called off 200bb. Facing-open, facing-3bet, the short-stack reshove price and the leak tracker's loose-call flag now price a deep Amogh all-in (20bb+) at tier 1: QQ and AKs fold, KK and AA call. The 20bb gate keeps his short-stack push range, which is wider, on the old price. Four lab spots pin it gross-checked against tier 1. Lab moves to 491 spots, 0 failures; gross-check coverage to 399 of 491 spots.

## [1.8.403] — A generic multiway bet over the pot is a stronger slice

The multiway price had big and small slices but no over slice: a generic bet over the pot with a third player still in fell back to the all-bet multiway price, because the big-multi slice is excluded for overbets. The multiway lead-truth probe (`hidden_files/403-multi-over-probe.js`, logs `hidden_files/403-multi-*-turn.log`: villain leads into 400 with a third player live, holdings weighted by true botDecide bet probability split by size, hero equity over shared runouts against the villain plus a random third hand) measures two pair QA on Q775 against turn over-pot bets at LAG 23.3% and Gambler 37.9% — against all-bet multiway model quotes of 51.9% / 53.5%, so the coach called the LAG's 440 over-pot bet at a 34% price with ~24% equity. New seeded estimator `estimateEquityVsBettingRangeOverMulti` weights the betting pool by each class's probability of sizing over the pot and dilutes over shared runouts: two pair reads 23.8% / 37.7%, queens-full 93.9% / 96.4% and air 3.8% / 3.6% against truths 23.3% / 37.9%, 93.3% / 96.3% and 3.6% / 3.5%. The coach and the leak tracker's multiway price use it for generic bets over the pot; the lab gains a grossOverMulti check. Four lab spots pin it gross-checked: two pair folds the LAG's and Bully's multiway turn over-pot bets, queens-full raises, two pair calls the Gambler's. One older spot re-decides: the nut flush draw now calls the LAG's multiway 1.4x turn overbet quoting 45% (raw over-multi 40%, probe truth 41.8% vs a 37% need) — the overbet pool is value hands the draw has 15 outs against, so its equity rises against the stronger slice where the all-bet price folded it. Lab moves to 487 spots, 0 failures; gross-check coverage to 395 of 487 spots.

## [1.8.402] — A generic flop/turn bet over the pot is a stronger slice

v1.8.400 priced a generic river bet over the pot off its own slice; on the flop and turn the coach still fell back to the all-bet price, because the big slice is excluded for overbets and no over slice existed off the river. The lead-truth probe (`hidden_files/402-generic-over-probe.js`, logs `hidden_files/402-lead-*-turn.log`) measures two pair QA on Q775 against turn bets over the pot at LAG 27.8%, Gambler 45.0%, Bully 41.6% — against lumped-model quotes of 73.5% / 74.7% / 73.9%, so the coach called the LAG's 440 over-pot bet at a 34% price with ~28% equity. New seeded estimator `estimateEquityVsBettingRangeOverPostflop` weights the betting pool by each class's probability of sizing over the pot over shared runouts: two pair reads 28.7% / 44.5% / 40.2%, queens-full 93.9% / 96.9% / 95.9% and air 7.6% / 5.7% / 6.1% against truths 27.8% / 45.0% / 41.6%, 93.1% / 96.6% / 95.8% and 7.4% / 5.2% / 6.0%. The coach and the leak tracker's bad-chase path use it for generic flop/turn bets over the pot (draws included, with the all-bet postflop price as the null fallback for sizers that cannot reach the pot); the lab's grossOver check routes generic postflop spots to it. Four lab spots pin it gross-checked: two pair folds the LAG's turn over-pot bet, queens-full raises, two pair calls the Gambler's and Bully's. Lab moves to 483 spots, 0 failures; gross-check coverage to 391 of 483 spots.

## [1.8.401] — Rohan's raise is gated monsters, not the generic raise pool

Rohan was priced as a generic raiser, but his neverRaise gate transforms his raise range: value raises only pass with ms > 0.60 at the 0.7 monster-pass rate, and his bluff-raise branch needs equity in a band the stack discount usually closes. A raise-truth probe (`hidden_files/397-rohan-raise.log`: hero bets 200 into 400, holdings weighted by true botDecide raise probability) measures two pair QA on Q7759 at 0.0% against his river raise and 6.8% on the turn — the generic model quoted 54.7% / 43.9%, calling a 25% price with a hand that essentially never wins, because its bluff-raise mass dominates when aggression is 0.05. `customRaiseProb` now models Rohan directly (ms > 0.60, monster-pass x value-raise probability, no bluff mass): two pair 0% / 5.9%, trips 54.5% / 75.5%, queens-full 99.2% / 96.2% against truths 0% / 6.8%, 52.4% / 77.6%, 98.9% / 97.5%. The coach and both leak-tracker paths route Rohan's raises to the custom estimator; his leading bets keep the gated generic price. Four lab spots pin it gross-checked: two pair folds his river and turn raises, trips calls both. Lab moves to 479 spots, 0 failures; gross-check coverage to 387 of 479 spots.

## [1.8.400] — A generic river bet over the pot is a stronger slice than the big slice

The big slice prices every bet from 0.7x pot up as one pool, but a river bet over the pot can only come from the top of a generic sizer's range. The lead-truth probe (`hidden_files/397-lead-*-river.log`) measures two pair QA on Q7759 against over-pot river bets at LAG 19.3%, Gambler 49.6%, Bully 39.7% — against big-bucket truths of 72.4% / 74.9% / 72.4%, so the coach called LAG's 440 over-pot bet at a 34% price with ~21% equity. New exact estimator `estimateEquityVsBettingRangeOver` weights the betting pool by each class's probability of sizing over the pot: two pair reads 21.4% / 49.4% / 42.3% and queens-full 96.8% / 98.7% / 98.2% against truths 19.3% / 49.6% / 39.7% and 96.6% / 98.8% / 98.0%. The coach and the leak tracker's bad-chase path use it for generic river bets over the pot; villains whose sizer cannot reach the pot (Shark, Station, Rock) return null and keep the old price. Four lab spots pin it gross-checked: two pair folds LAG's over-pot bet, calls Gambler's and Bully's, queens-full raises. Thirteen older top-pair big-bet spots bet 480 (1.2x pot, reachable only by the monster tail of these sizers) and are resized to the 360 big bet they meant to pin; the nut shove spot now expects the overbet wording. Lab moves to 475 spots, 0 failures; gross-check coverage to 383 of 475 spots.

## [1.8.399] — Donald's river bet over the pot is only his strongest hands

Donald's river sizing has a hard ceiling per hand class: his generic sizer tops out at 0.88x pot for mid hands and 0.93x pot for bluffs, and only ms > 0.74 hands can exceed the pot (max ~1.10x). The lead-truth probe (`hidden_files/397-lead-donald-river.log`) measures two pair and trips at 0.0% against his river over-pot bet and 74.0% / 93.2% against his big bet — the coach priced both off the big slice (72.5%) and called a 34% price with two pair that never wins. New exact estimator `estimateEquityVsBettingRangeCustomOver` prices the ms > 0.74 pool (two pair 0%, queens-full 95.2% vs truth 95.1%); the coach and the leak tracker's bad-chase path use it when Donald's river bet exceeds the pot. Four lab spots pin it gross-checked: two pair and trips fold the 440 over-pot bet, queens-full raises, and the 360 big-bet control still calls; two older wet-board Donald spots bet 480 (1.2x pot, a size his river sizer cannot reach) and are resized to the 360 big bet they meant to pin. Lab moves to 471 spots, 0 failures; gross-check coverage to 379 of 471 spots.

## [1.8.398] — The lead-shove price reaches the flop and turn

v1.8.397 priced Amogh's and Alice's river lead shove off the monster pool; on the flop and turn the coach still used the lumped custom model. The same lead-truth probe on the turn (`hidden_files/397-lead-amogh-turn.log`, `hidden_files/397-lead-alice-turn.log`) measures two pair QA on Q775 at 4.3% / 4.0% against their lead shove and 51.4% / 68.5% against their normal overbet — the lumped model quoted 50.1% / 67.3% for every size, calling a 45% shove price. New seeded estimator `estimateEquityVsBettingRangeCustomShovePostflop` prices the same monster pool (ms > 0.78) over shared runouts: two pair 3.9% / 4.6%, queens-full 89.8% / 90.1%, trips 9.6% / 9.3% against truths 4.3% / 4.0%, 93.6% / 87.2%, 9.9% / 9.3%. The coach and the leak tracker's bad-chase path use it under the same all-in-beyond-the-cap gate as the river. On a dry flop (Q72) neither bot can hold a monster, so the shove weight is 0.0 in the probe — the price only binds on paired/wet boards where a monster exists. Four lab spots pin it gross-checked: turn two pair folds both shoves, turn queens-full calls, flop two pair on Q77 folds. Lab moves to 467 spots, 0 failures; gross-check coverage to 375 of 467 spots.

## [1.8.397] — A river lead shove from Amogh or Alice is monsters only

v1.8.395 split Amogh's raise by size; his leading bet had the same flaw. A lead-truth probe (`hidden_files/397-lead-shove-truth-probe.js`, logs `hidden_files/397-lead-*-river.log`: villain leads into 400 with a 2,000 stack, holdings weighted by true botDecide bet probability split by size) measures two pair QA on Q7759 at 0.0% against both Amogh's and Alice's river lead shove (2,000 into 400) and 72–74% against their normal overbet/small bet — the lumped custom model quoted 71.2% / 72.3% for every size, so the coach called a 45% shove price with a hand that never wins. Their bot code shoves only monsters (ms > 0.78: Amogh 45%, Alice 30%); every other bet is capped at 2.5x pot (Amogh) or 2.0x pot (Alice), so a shove beyond that ratio cannot be a capped normal bet. New exact river estimator `estimateEquityVsBettingRangeCustomShove` prices that monster pool (two pair 0%, queens-full 95.2% vs truths 94.4% / 95.9%); the coach and the leak tracker's bad-chase path use it when the villain is all-in beyond the cap ratio. Four lab spots pin it gross-checked (`grossShove`): two pair folds and queens-full calls both shoves. Lab moves to 463 spots, 0 failures; gross-check coverage to 371 of 463 spots.

## [1.8.396] — The stubborn implied-odds bonus is removed

`impliedCredit` added 4 points when the villain was stubborn (> 0.65), on the theory that sticky villains pay off draws. A big-sample forward sim (`hidden_files/396-credit-big-probe.js`, 32 river cards per holding, logs `hidden_files/396-credit-big-*.log`: nut and non-nut flush draws calling a small turn bet, river played out with botDecide) measures credit actually earned: Alice (stubborn 0.85) 13.7/11.7 points, LAG (0.60) 9.7/6.2, Rock (0.20) 7.4/2.1, Station (0.95) 6.0/2.8, Donald (0.90) 4.4/-2.5 — against 14 granted to the three stubborn villains and 10 to LAG/Rock. The two stickiest villains earn the least: their turn betting ranges are already wide and weak, so the draw's immediate equity is high and there is little left to win on the river. Stubbornness does not predict payoff, so the bonus is removed and deep in-position draw credit is a flat 10 points. Unit pins tie the credit to 0.10 and to stubborn-invariance; two lab spots pin the re-priced nut-draw-vs-Station and non-nut-draw-vs-Donald turn calls gross-checked. Lab moves to 459 spots, 0 failures; gross-check coverage to 367 of 459 spots.

## [1.8.395] — Amogh's raise price is size-split: his shove is monsters only

The custom raise estimator priced every Amogh raise off one blended range, but his bot code splits by size: facing a bet he shoves monsters (ms > 0.78) 60% of the time and otherwise falls through to the generic raise rule. A shove-truth probe (`hidden_files/395-amogh-shove-truth-probe.js`, logs `hidden_files/395-shove-*.log`: hero bets 200 into 400, villain holdings weighted by true botDecide raise probability split by raise size) measures the split: two pair QA on Q7759 has 0.0% against his river shove and 48.4% against his normal raise — the old model quoted 42.9% for both, so the coach called his 2,000 shove at a 41% price with a hand that never wins. Turn cells: two pair 3.9% vs shove / 46.8% vs normal, trips 9.5% / 90.6%. The custom raise estimators now take a shove flag (villain all-in, passed by coach, leak tracker and the lab gross check): shove prices monsters at 60% and nothing else, normal raise prices the generic fallback with monsters at 40% of it. Split model vs truth: river 0% / 48.0%, turn 4.1% / 46.0% — within a point everywhere. Alice needs no split: every raise she makes is the monster shove (normal-raise weight 0.0 in the probe) and her model already matches (95.2% vs 95.2% queens-full river). Four lab spots pin it gross-checked: two pair and trips fold his shove on river and turn, queens-full calls. Lab moves to 457 spots, 0 failures; gross-check coverage to 365 of 457 spots.

## [1.8.394] — The flop raise estimator is validated for the Bully, Gambler, Shark, Maniac and LAG

v1.8.392 validated the flop raise estimator for the Nit, Pro, Rock and Station; the other five generic villains had no flop cells. The same flop raise-truth probe (`hidden_files/392-flop-raise-truth-probe.js`, logs `hidden_files/392-flop-raise-*.log`) validates them: worst gap 3.4 points across 40 cells (Gambler dry top pair 58.1% measured vs 61.5% model, a call either way; Gambler wet second pair 28.1% vs 31.3%; top pair dry 58.1–60.4% vs 59.6–61.5%; second pair dry 27.7–29.1% vs 26.8–27.9%; weak pair and air within 0.6). No estimator change — validated, not fixed. Ten lab spots pin the dry-board cells gross-checked: top pair calls the flop raise, second pair folds, for each villain (Bully/Gambler in tourney mode). Every generic villain now has facing-raise coverage on the flop, turn and river. Lab moves to 453 spots, 0 failures; gross-check coverage to 361 of 453 spots.

## [1.8.393] — The turn raise estimator is validated for the Bully, Gambler, Shark, LAG and Maniac

The turn raise estimator was validated for the Nit, Pro, Rock and Station in v1.8.391; the other five generic villains had river coverage (v1.8.369/385) but no turn cells. The same turn raise-truth probe (`hidden_files/391-turn-raise-truth-probe.js`, logs `hidden_files/393-turn-raise-*.log`) validates them: worst gap 3.0 points across 40 cells (Gambler wet second pair 20.8% measured vs 23.7% model, a fold either way against the 28% call bar; top pair dry 49.4–50.8% vs 49.9–51.0%; second pair dry 17.5–18.5% vs 17.8–19.5%; weak pair and air within 1.2). No estimator change — validated, not fixed. Nine lab spots pin the dry-board cells gross-checked: top pair calls and second pair folds for Bully/Gambler/Shark (Bully/Gambler in tourney mode), plus the missing LAG second-pair fold and both Maniac cells. Every generic villain now has facing-raise coverage on all three streets except the flop cells for these five. Lab moves to 443 spots, 0 failures; gross-check coverage to 351 of 443 spots.

## [1.8.392] — The flop raise estimator is validated for the Nit, Pro, Rock and Station

v1.8.391 validated the turn raise estimator for the last four generic villains; the flop had no facing-raise coverage for them (only a LAG second-pair fold and an Alice two-pair fold existed). A flop raise-truth probe (`hidden_files/392-flop-raise-truth-probe.js`, logs `hidden_files/392-flop-raise-*.log`: hero bets 200 into 400 on the flop, villain holdings weighted by true botDecide raise probability, hero equity exact over turn+river runouts) validates the postflop estimator on 3-card boards: worst gap 5.2 points across 32 cells (Station dry second pair 29.9% measured vs 24.7% model on 7.3 holdings of raise weight — the thinnest mass, and a deliberate-margin fold either way against the 28% call bar; Rock wet top pair 59.6% vs 55.0%; top pair dry 58.4–62.3% vs 59.2–61.8%; weak pair and air within 1.6). No estimator change — validated, not fixed. Eight lab spots pin the dry-board cells gross-checked: top pair calls the flop raise, second pair folds, for each villain (Nit/Pro in tourney mode). Lab moves to 434 spots, 0 failures; gross-check coverage to 342 of 434 spots.

## [1.8.391] — The turn raise estimator is validated for the Nit, Pro, Rock and Station

v1.8.390 validated the river raise estimator for the last four generic villains; the postflop (turn) raise estimator is a different function and had no facing-raise coverage for them either. A turn raise-truth probe (`hidden_files/391-turn-raise-truth-probe.js`, logs `hidden_files/391-turn-raise-*.log`: hero bets 200 into 400 on the turn, villain holdings weighted by true botDecide raise probability, hero equity exact over river runouts) validates it: worst gap 4.1 points across 32 cells (Nit wet second pair 21.2% measured vs 25.3% model on 19 holdings — a fold either way against the 28% call bar; top pair dry 49.9–54.3% vs 49.2–51.9%; second pair dry 15.9–19.8% vs 16.7–19.4%; weak pair and air within 1.2). No estimator change — validated, not fixed. Eight lab spots pin the dry-board cells gross-checked: top pair calls the turn raise, second pair folds, for each villain (Nit/Pro in tourney mode). Lab moves to 426 spots, 0 failures; gross-check coverage to 334 of 426 spots.

## [1.8.390] — The raise estimator is validated for the Nit, Pro, Rock and Station

Facing-raise lab coverage existed for the Maniac, LAG, Alice, Amogh, Donald, Bully, Gambler and Shark; the Nit, Pro, Rock and Station had no river raise-range price check. The raise-truth probe (`hidden_files/385-raise-truth-probe.js`, logs `hidden_files/388-raise-*.log`: hero bets 200 into 400 on the river, every villain holding weighted by its true raise probability under botDecide) validates the estimator for all four: worst gap 2.7 points across 32 cells (Nit dry top pair 29.4% measured vs 32.2% model — the thinnest raise mass, 24 holdings, and still clearing the 28% call bar; Pro 32.8%, Rock 32.6%, Station 32.3% vs 32.2%; wet board 10.5–11.9% vs 11.7–11.8%; second pair, weak pair and air ~0 both ways). No estimator change — validated, not fixed. Eight lab spots pin the cells gross-checked: top pair calls the dry-board raise and folds the wet-board raise for each villain (Nit/Pro in tourney mode). Every generic villain now has facing-raise coverage; Rohan/Nathan never raise. Lab moves to 418 spots, 0 failures; gross-check coverage to 326 of 418 spots.

## [1.8.389] — The guard fold names the current street, not always the river

The tight-big-bet guard's priced source forced `'bets on the river'` whenever the spot was multiway-priced, on every street — a turn overbet fold quoted equity "against every hand V bets on the river" and taught a river lesson. `riverBetPriced` only fires on the river, so the source is now simply `'bets on the ' + table.street`, and the lesson is street-aware (river wording on the river, tight-overbet wording before it). The T8 gutshot vs Rock overbet multiway turn fold now quotes 9% "against every hand V bets on the turn" (27% need). One lab spot (gutshot vs Rock multiway turn overbet, gross-checked, expectWord "bets on the turn"), scenario section 160. Lab moves to 410 spots, 0 failures; gross-check coverage to 318 of 410 spots.

## [1.8.388] — The lab runner actually runs the grossSmall and grossOver checks

`grossCheckSpot` has handled `grossSmall` and `grossOver` since those flags shipped, but the facing-spot call-site condition listed only `grossCheck || grossBig || grossBigMulti || grossSmallMulti` — so 53 spots (41 grossSmall, 12 grossOver) were counted in every coverage claim but their gross EV check never ran. The v1.8.387 lab log proves it: 264 seeded-eq lines against 317 claimed. The condition now includes both flags, and all 317 gross checks run and pass with 0 failures — the small/over slice spots were correctly decided all along, they just were not being verified. Scenario section 159 pins the condition text. Lab stays at 409 spots, 0 failures; gross-check coverage is now truly 317 of 409 spots.

## [1.8.387] — The multiway all-bet price halves the gutshot credit like the slices

The multiway small/big slice prices carry `multiDrawNet` (half the implied-odds credit for a gutshot, v1.8.379–380), but the multiway all-bet `adjEq` still added the full `credit`. Custom-bettor multiway spots (Alice/Amogh/Donald/Nathan) and generic overbet multiway spots decide on `adjEq`, so the same gutshot quoted 5–7 points higher depending only on bettor type: a T8 gutshot on QJ72 vs Donald plus a station caller quoted 18% and called 100 into 700 (13% need), and 18% vs an 18% need at 200; vs Alice it quoted 19%. The all-bet price now adds `multiDrawNet` like every slice (`hidden_files/387-gutshot-multi-verdict-probe.js`): Donald/Alice quote 11%, the 100-chip cell re-decides to a fold, and the Rock overbet multiway guard quote drops 14% to 9%. One lab spot (gutshot vs Donald multiway small turn bet, gross-checked), scenario section 158. Lab moves to 409 spots, 0 failures; gross-check coverage to 317 of 409 spots.

## [1.8.386] — The combo multiway forward sim drops the debit from the multiway draw price

v1.8.384 dropped the combo debit heads-up but kept it multiway pending evidence, mirroring the v1.8.379 → v1.8.380 discipline. The multiway combo forward sim (`hidden_files/386-combo-multiway-probe.js`, the v1.8.380 multiway sim with combo cells: Rock bets 200 into 500 on the turn, station caller, hero FD+OESD calls, river played out three-way) measures the combo draw realizing 49.9%/52.8% over two runs against an immediate multiway equity of 33.5%/34.6% — earned +16.4/+18.2 points, paid by two villains when the 15-out draw hits. The coach credited net zero (credit 10 minus tight+multiway debit 10) and quoted 27%. The combo debit drops from `multiDrawNet`, the multiway fallback price, and the tracker's `huDrawNetL`; the quote rises to 37%, still conservative against the realized value with the 5-point realization discount kept. The debit now survives only on the heads-up big and overbet slices, where realized combo value does not grow by the credit. One lab spot (combo vs Rock multiway small turn bet, gross-checked), scenario pins updated. Lab moves to 408 spots, 0 failures; gross-check coverage to 316 of 408 spots.

## [1.8.385] — The raise estimator is validated for the Bully, Gambler and Shark

Facing-raise lab coverage existed only for the Maniac, LAG, Alice, Amogh and Donald; the Bully, Gambler and Shark — three of the thinnest-covered villains overall — had no raise-range price check at all. A raise-truth probe (`hidden_files/385-raise-truth-probe.js`: hero bets 200 into 400 on the river, every villain holding weighted by its true raise probability under botDecide, hero equity measured against that range vs the estimator's quote) validates the estimator for all three: worst gap 1.2 points across 24 cells (top pair measured 31.3%/33.4%/31.6% vs model 32.2% on the dry board; 12.2%/12.1%/10.9% vs 11.8% on the wet board; second pair, weak pair and air all ~0 both ways). No estimator change — validated, not fixed, per the v1.8.369 precedent. Six lab spots pin the cells gross-checked: top pair calls the dry-board raise (32% vs a 25% need) and folds the wet-board raise for each villain. Lab moves to 407 spots, 0 failures; gross-check coverage to 315 of 407 spots.

## [1.8.384] — The combo forward sim drops the debit from the heads-up draw price

The combo draw (flush draw + open-ender) was the last heads-up draw still carrying the reverse-implied-odds debit, kept in v1.8.379 only because no forward sim had measured it. A combo forward sim (`hidden_files/384-combo-probe.js`, the v1.8.379 draw-type sim with combo cells: hero calls a 0.4x turn bet, river played out with botDecide on both sides) measures it earning like every other draw: non-nut FD+OESD vs the Rock +11.5/+5.7 over two runs (immediate 39%, realized 45–50%), nut combo +8.2/+6.1, vs the LAG +20.3/+12.5 — against a credited net of credit 10 minus debit 6 = +4 vs the Rock. The debit drops from `huDrawNet` (and the tracker's `huDrawNetL` heads-up), so the combo small-slice quote vs the Rock rises 43% → 49%, inside the realized band. The debit stays where realized value does not grow by the credit, mirroring the size-dependent discount: the big and overbet slices keep it (the Rock big-slice combo band stays 53–57%, realized ~55%), and the multiway price keeps it until a multiway combo sim exists. The trap fold clause now fires only for vulnerable made hands — a monster draw hitting usually wins. Verdict probe (`hidden_files/384-combo-verdict-probe.js`): combo vs Rock small 43% → 49%, big 55% unchanged, LAG and pure-FD controls unchanged. One verdict assertion in `tests/coach-advice.test.js`, scenario pins updated, one lab spot (combo small turn vs Rock, gross-checked). Lab moves to 401 spots, 0 failures; gross-check coverage to 309 of 401 spots.

## [1.8.383] — The eval situation key includes the street raise count

The v1.8.377 villain key left one contradiction false positive open: hero raises a bet, the SAME villain re-raises, hero folds — same hand, street, facing state, and villain, so the detector flagged correct coaching as a contradiction even though the price tripled between decisions. The postflop situation key now includes the street raise count, mirroring the preflop count (v1.8.113): `streetRaiseCount()` in `js/app.js` counts bet/raise actions on the current street from the hand timeline, exposed as the `streetRaises` test hook, and the eval records it on every postflop decision. Same-count flips against the same villain still flag. The selftest gains both directions; the re-raise case failed on the old key before the fix. Harness-only change plus a test hook — no coach advice changes, no lab spots. Lab stays at 400 spots, 0 failures.

## [1.8.382] — The fallback draw price carries huDrawNet like every slice price

The eq2/range-tier fallback (`adjEq = eq2 + credit - debit`) was the last draw price in the coach still carrying the full implied-odds credit and the full reverse-implied-odds debit: gutshots got the whole credit instead of half, and non-combo draws were debited 10 points against a tight villain that the v1.8.379/380 forward sims refuted (the debit double-counts reverse implied odds already inside the realized equity). The fallback decides exactly where no betting-range price applies — a villain who called a big bet earlier (narrowed range), a custom bettor's shallow raise, no archetype read — so a non-nut flush draw against a narrowed Rock folded quoting 24% against a 29% need while the same draw against a narrowed LAG called quoting 34%: the entire gap was the debit. The fallback now adds `huDrawNet` for draws, identical to the all-bet and slice prices; made hands keep `credit - debit` so the vulnerable-made debit (trips/two pair on a paired board vs tight) is untouched. The trap fold clause ("even hitting might not win") now fires only where the debit stays in the price (combo draws and vulnerable made hands), not on every non-nut draw fold. Verdict probe (`hidden_files/382-fallback-draw-probe.js`, narrowed timeline, turn bet 340 into 500): non-nut FD vs Rock flips fold 24% → call 34%, gutshot vs Rock re-bases fold 10% → 15% without the trap clause, LAG/shark/combo/nut controls unchanged at 34%/34%/40%/46%. Three verdict assertions in `tests/coach-river-trap-test.js`, a scenario pin, and three lab spots (narrowed FD rock/lag calls, narrowed gutshot rock fold; narrowed-range spots carry no gross check by design). Lab moves to 400 spots, 0 failures; gross-check coverage stays 308 of 400 spots.

## [1.8.381] — The chip-conservation rebuy threshold is re-margined to 5

CI on v1.8.380 failed on one test: "hero rebuys stay rare in a call-only loop (4)" — 4 rebuys against a <= 3 threshold. This is the same flake as v1.8.305 (3 rebuys vs <= 2), re-margined to <= 3 in v1.8.317. It is not a v1.8.380 regression: the test forces the hero to check/call every hand and the bots do not read the coach, so no coach change can move the rebuy count, and the chip-conservation checks themselves all pass — only the count, which is pure card variance on a forced call-only hero, moves. Three local runs on the v1.8.380 tree read 0/2/2 rebuys (all pass), and the observed distribution now reaches 4, so <= 3 sits inside the tail. The threshold moves to <= 5, which keeps the guard (a systematic bust problem would rebuy 8+ times in 10 hands). No coach-logic or solver-lab change; this release exists only to unblock CI.

## [1.8.380] — The multiway forward sim drops the debit from the multiway draw price

The v1.8.379 refinement deliberately left the multiway draw price alone — the draw-type forward sim measured heads-up value only. A multiway forward sim (`hidden_files/380-multiway-probe.js`) closes it: hero 9♥8♥ (non-nut flush draw) on Q♥7♥2♠5♣ vs Donald's 0.4x turn bet with a station caller, river played out with botDecide on all three sides. Two runs: the draw realizes 31.3% and 37.6% (mean ~34%) against an immediate multiway equity of 28.3% — a credit earned of +3.0 to +9.3 — while the coach's multiway price was 23%, a 1-point margin fold against a 22% need. The debit (0.14 for a tight non-nut draw: tight 0.06 + non-nut 0.04 + multiway 0.04) plus the 5-point discount over-penalize by 12–18 points. The multiway price now drops the debit for non-combo draws (kept only for combo draws, which have no forward-sim evidence), in both the multiway base price and `multiDrawNet` (the multiway slices); the discount stays. The Donald multiway non-nut cell re-decides fold → call quoting 37% vs a 22% need, and the lab spot is renamed `-fold` → `-call`. The two nut-draw multiway cells are unchanged (their debits are 0 via the nut-draw early return): the nut draw vs Donald still calls at 42%, and the nut draw vs the LAG's 1.4x overbet still folds at 38%. Run-to-run variance is real (31.3% vs 37.6% on identical inputs — the sampled station holding swings the realized value), but both runs clear the 22% need by 9+ points, so the call is robust even though the exact quote is not. Lab stays at 397 spots, 0 failures.

## [1.8.379] — The draw-type forward sim refines the heads-up draw price

The v1.8.378 unification left two questions the 4 flush-draw cells could not settle: whether the −5 draw realization discount belongs in the heads-up price at all, and whether the reverse-implied-odds debit is right for tight-villain non-nut draws (mean absolute error ~4.1 with the discount vs ~2.9 without — inside probe noise). A draw-type forward sim (`hidden_files/379-drawtype-probe.js`, same turn forward sim generalized to any draw via a straight-or-better hit test) measures all four draw types against both a loose and a tight villain: nut flush draw earns +10.2 vs the LAG and +7.5 vs the Rock; a pure non-nut flush draw +11.9/+8.3; an OESD +14.1/+7.4; a true gutshot +4.7/+1.7. Two probe-fidelity corrections along the way: the first run's non-nut cell (9♥8♥) is really a flush draw + gutshot combo — the 6 completes a 9-high straight that is the nuts on that board — so it earned +21.5, not the pure non-nut value; and the first "gutshot" cell (T♠9♠ on Q♥J♠7♣2♦) is really an OESD (K and 8 both complete it), so it earned +14.4. The corrected cells are a pure non-nut flush draw (9♥3♥, no straight draw) and a true gutshot (9♠8♠, only the T completes it). The true gutshot earning +4.7/+1.7 validates the v1.8.378 half credit (+5). The refined heads-up price: `huDrawNet` is the credit (half for a gutshot) with the debit dropped for non-combo draws — the tight-villain non-nut debit (0.10) understated those draws by 7–8 points — and kept only for combo draws, which have no forward-sim evidence; the 5-point discount is dropped from the all-bet and small slices but kept for the big and overbet slices, where the raw is already high and the realized value does not grow by the full credit. The multiway slices keep the v1.8.378 formula (credit − debit − discount) via a separate `multiDrawNet` — the forward sim measures heads-up value only. The leak tracker mirrors the refined price in both flags, with the discount kept only for big bets via a new `bigBetL` (a bet at least 0.75x the pot before it): measuring the bet against the pot total reads 0.5 for a pot-sized bet (the total includes the villain's bet), which dropped the discount for exactly the cell that needs it and un-flagged the gutshot-vs-Maniac pot-bet bad chase. Four bands re-base to the forward-sim realized values: the Rock nut flush draw quotes 45% on the half-pot turn bet (realized 42.2%) and 47% on the medium turn bet (raw 37%), the non-nut flush draw vs the Maniac quotes 35% (realized 35.4% vs the LAG), and the gutshot vs the Maniac's half-pot flop bet quotes 33%; the LAG nut flush draw (55%) and Rock combo draw (55%) on 3/4-pot turn bets are unchanged — the big slice keeps the discount. No decision flips: all four re-based cells still call. Lab stays at 397 spots, 0 failures.

## [1.8.378] — The heads-up draw price carries the implied-odds credit

The v1.8.375 open item closes: the multiway branch kept the implied-odds credit (+8–14) while the heads-up bet-range path and all five slice prices dropped it, so every heads-up draw was priced at its raw equity minus the 5-point realization discount — understating draws by about the credit. A forward simulation (heads-up turn, Q♦7♦2♠5♣, hero calls a 0.4x bet, river played out with botDecide on both sides) measures what draws actually earn: nut flush draw vs the LAG, immediate 34.5%, realized 45.8% (+11.2 earned vs +10.0 credited); non-nut vs the LAG, 31.8% → 38.3% (+6.5 vs +10.0); nut vs the Rock, 34.9% → 40.8% (+5.9 vs +14.0 credited — the Rock's +4 stubborn bonus overstates him by ~8, since the payoff comes from loose calls and river bluffs, not stubbornness); non-nut vs the Rock, 33.2% → 35.9% (+2.7 vs +4.0 net). The heads-up prices now add `huDrawNet` — the credit net of the reverse-implied-odds debit — to the all-bet price and all five slices. Two refinements the lab forced: the debit is NOT applied to made hands (it pushed the two-pair-on-a-paired-board vs the Rock call into a gross EV failure, 25% vs a 46.4% tier eq), and a gutshot gets half the credit (4 outs hit about half as often as 9). The leak tracker mirrors the unified price in both flags (bad-chase and weak-fold add `huDrawNetL`, computed the same way). Two cells re-decide, both truth-checked: the gutshot vs the Maniac's half-pot flop bet now calls quoting 28% vs a 25% need (the half credit exactly cancels the discount, so the price is the raw 29% and the +4 edge clears the margin), and the non-nut flush draw vs the Maniac's half-pot blank-turn bet now calls quoting 31% (realized ~38% vs the LAG). Four bands re-base to the forward-sim realized values: the Rock nut flush draw quotes 40% on both the medium and the small turn bet (realized 40.8%), the LAG nut flush draw on the 3/4-pot turn bet quotes 55%, and the Rock combo draw quotes 55%. During the build, defining `huDrawNet` beside `anyDraw` read `credit` and `debit` before they were assigned (both `undefined`), which NaN'd every draw price and flipped seven lab spots to folds with no equity figure — the lab caught it before any push; the definition now sits after the debit. Probe-fidelity notes from the same build: a probe stub must include `minBetTo` when `canRaise` is false (else `bet:NaN`), immediate equity must be exact 7-card river enumeration over all 45 river cards (a 6-card score comparison read 10.3%/5.1% instead of the true turn equity), and a probe hero must match its board's flush suit (the first quote probe paired a diamonds hero with a hearts board and read 18% for ace-high, not the 40% nut-draw quote). Lab stays at 397 spots, 0 failures.

## [1.8.377] — The eval contradiction key includes the villain

The run-A contradiction flag ("hand 4 turn: advice flipped fold -> raise with no new cards") never reproduced in runs B, C, or D, but the detector's postflop key was still just hand|street|facing — it could not tell a real contradiction from a changed aggressor. `pickVillain()` returns the live opponent with the biggest current bet, so when hero calls one player's bet and a new player bets, the aggressor — and the range the coach prices against — changes mid-street, and a fold->raise across that change is correct coaching. The situation key now includes the villain id (via a new `__coachTestHooks.villainId()` hook), so a flip against the same villain still flags while a flip across a villain change does not. The flag detail and the per-decision dump now print the villain too. The selftest pins both directions (the change case was verified to fail on the old key). No coach-logic change; no lab spots.

## [1.8.376] — The raise estimator models the bot's noisy threshold, not a step

The v1.8.366 open item closes: the Maniac's deep raise range is now priced by a ramp, not a cliff. `raiseProb` used hard steps — raise at full probability the moment exact eq1 crossed 0.74 or need+margin — while the bot decides on a 150-sim noisy equity (±0.025 jitter), so holdings just above the threshold raised about half as often as the step predicted (the ms 0.22–0.40 band measured 6.7 of 348 holdings vs 11.2 predicted). The value and bluff branches now use normCdf ramps with σ=0.043, the same width as the river betting estimator. A per-eq1-bin calibration probe proves the bot's raise probability follows Φ((polluted eq1 − 0.74)/0.043) bin by bin (Φ(polluted) 0.48/0.66/0.77 vs empirical 0.50/0.66/0.85; Φ(clean) overstates every bin by ~0.25) — the bot's equity is centered on the polluted eq1, because from the villain's perspective hero's cards are unknown and in its opponent pool. So the first attempt's eq1-pool exclusion (keep hero's cards out of the raise estimators' pools) was wrong and is reverted: it moved the dry top-pair quote AWAY from truth (32.2% vs 27.7% measured). Only the ramp ships. Validated (`hidden_files/376-maniac-raise-probe6.log`, 100 botDecide reps per holding): dry top pair estimator 26.9% vs measured 27.2%, dry air 4.3% vs 6.5%, wet two-pair QJ 47.8% vs 48.3%, big-bet dry top pair 27.0% vs 26.6%. The earlier wet numbers are re-baselined with a legal hero (Qs Jc — the first probe's Qh Jc shared Qh with the wet board). Two cells re-decide, both truth-checked on the exact cell by botDecide: Qh Jd top pair vs the Maniac's river raise on dry Q7259 now folds quoting 27% vs a 25% need (measured 27.7% — a +2-point edge the deliberate 3-point call margin folds, same class as the v1.8.366 Rohan cell; the old ~51% "truth" was never botDecide-verified on this cell), and Qh Ah still calls quoting 32% (measured 32.0% — the ace kicker beats KQ in the range). The wet Qd Ah top pair still folds at 12% (his wet raise range is two-pair-heavy; Qs Jc is two pair there, quoting 48%). The coach eval's run-A contradiction flag did not reproduce in runs B, C, or D (all clean); the flag now dumps both decisions for the next time it fires, and the detector is unchanged — no fix on hypothesis alone. 1 renamed lab spot, 1 new lab spot (ace-kicker call), 3 verdict assertions updated. Lab moves to 397 spots, 0 failures; gross-check coverage to 308 of 397 spots.

## [1.8.375] — The multiway all-bet price carries the draw-realization discount

The heads-up betting-range path and every slice estimator (big, small, big-multi, small-multi, over) subtract the 5-point draw-realization discount, but the multiway all-bet branch priced draws at raw + credit with no haircut — the last draw price in the coach without it. A draw is worth less than its raw equity multiway: when it misses, hero folds to the next bet and the pot is gone, and a non-nut draw can be drawing dead to a higher flush. The one-line fix subtracts `drawRealizationDiscount(hc)` in the multiway `adjEq` branch (it is 0 for non-draws, so made hands are untouched; pair+draws classify as made hands, so their quotes do not move either — verified: combo draws vs Donald read 45%/67% before and after). Two cells re-decide, both truth-checked against 200 botDecide reps per holding plus 200,000-trial shared-runout MC: the non-nut flush draw vs Donald's 0.4x multiway turn bet now folds quoting 23% vs a 25% escape bar (22% need; raw custom-multi 28%, truth 26.8% — the undiscounted 28% called it; realized 23% is +0.8 points of EV, folded by the 3-point margin, a deliberate-margin fold in the same class as the v1.8.366 Rohan cell) and the bare nut flush draw vs the LAG's 1.4x turn overbet now folds quoting 38% vs a 40% escape bar (37% need; raw multi 33%; the undiscounted 43% called it). The bare nut draw vs Donald's 0.4x turn bet still calls, quoting 42% (was 47%). Every bare-draw multiway quote moves exactly 5 points; the LAG overbet cell is the only generic multiway overbet draw the fix reaches (bigMulti excludes overbets, smallMulti requires ratio < 0.7). The leak tracker needs no mirror: the weak-fold flag is priced off the small slice (v1.8.360) and a big bet is always ≥70% of the pot, so the flag can never fire vs a big bet. 3 new lab spots (grossCheck), 6 verdict assertions in `tests/coach-advice.test.js`, and a scenario section. Lab moves to 396 spots, 0 failures; gross-check coverage to 307 of 396 spots.

## [1.8.374] — The eval samples the 10th hand

The coach eval reported "hands played: 11", "recaps shown: 9/9", "hero net across 9 hands" — all three counts wrong, and the 9/9 looked clean. Root cause: when hand 11 started, the tick loop called `finish()` and returned before the recap/profit sampling block ran, so hand 10's recap and profit were never sampled (and hand 11 counted as played). The sampling is now a `sampleHandEnd()` function called in the finish branch before `finish()` returns, the report counts only hands ≤ HANDS, and `finish()` flags incompleteness when fewer than HANDS recaps or profits were sampled — a clean report with incomplete hands is a harness failure, not a pass (v1.8.103). The selftest gains three cases (9/10 flags twice, 10/10 clean, 0/10 flags twice). No app code changes; no lab spots (harness-only fix).

## [1.8.373] — The small slice, multiway

The multiway guard quoted the all-bet multi price (35%/40% vs an 18%/22% need) to a 0.4x LAG river bet, while the small-slice multi truth is 58%/67%: his small bets are mostly top pair and weaker holdings trying to get cheap value, not the monsters that dominate his all-bet average. The new `estimateEquityVsBettingRangeSmallMulti` prices p x (1 - pBig) inside the Multi estimator's shared-runout acceptance loop, so the bet decision reads equity vs nOpp (the v1.8.371 fix) and only the small slice is weighted. Validated (`hidden_files/373-smallmulti-validate.log`, 200 botDecide reps per holding): worst gap 1.5 points over 8 dry river cells; wet river within 1.0 and turn within 1.0 over 4 cells each (`hidden_files/373-small-wet-turn-truth.log`). The coach now reads the small-multi price for multiway small bets (decision price, priced escape at the same 0.03 margin, guard quote, eqSource) — the LAG top-pair cells now call quoting 59%/67%, the LAG second-pair cells still fold quoting 1%/2%, and the Rock cells still fold quoting 20%/22% and 0%/0% (his small slice IS his all-bet price — his small bets are his normal value bets, so slicing changes nothing there). One spot re-decides call to fold on the same slice, truth-checked (`hidden_files/373-rohan-small-truth.log`, 200 reps): second pair vs Rohan's 0.4x multiway river bet with a tier-3 caller ahead quotes 20% (small-slice truth 20.0%, all-bet truth 22.1%) against an 18.2% need — a deliberate-margin fold of a +1.8-point EV call, same class as the v1.8.364 air cell. A second spot re-decides the same way, also truth-checked (`hidden_files/373-nutdraw-small-truth.log`, 146,523 MC trials): the nut flush draw on an unpaired board vs the Rock's 0.4x multiway turn bet quotes 20% (small-slice truth 25.7%, raw estimator 24.9%) against a 22.2% need — the 5-point draw realization discount, which every other draw price in the coach carries since v1.8.356, takes the realized price below the need; the old call quoted the multiway all-bet price, which never carried the discount (and added ~10 points of implied-odds credit on top). Fourteen older multiway spots had to move their gross flag from grossCheck to grossSmallMulti: the new eqSource ("against the small bets V makes on the river") no longer contains "bets on the river", so the expectWord check and the betting-range gross detector both missed, and one spot (weak pair vs the Maniac) tripped a knife-edge tier gross failure (42.3% vs a 42% line) because the fallback tier price replaced the betting-range price. The leak tracker deliberately does NOT mirror the small-multi slice: the weak-fold flag is already priced off the small slice (v1.8.360), so a correct fold to a small multiway bet is already priced right, and the pending-advice guard returns null whenever the hero follows the coach — the mirror was measured dead, like the big-multi slice in v1.8.372. The behind cells in `tests/coach-advice.test.js` also had a phantom bet: they passed the bet amount as callerBet, putting 200 from S in the pot (need 18% instead of 22%), which flipped the Rock small-behind fold to a call — the v1.8.372 big-behind cells had the same phantom bet, harmless there because 84%/54% clear either need. 12 new assertions in `tests/test.js` (8 small-multi pins, determinism, null guard, size-inversion ordering), 16 verdict assertions in `tests/coach-advice.test.js`, 12 new lab spots (grossSmallMulti branch) plus 1 renamed spot and 14 converted spots, and a scenario section. Lab moves to 393 spots, 0 failures; gross-check coverage to 304 of 393 spots.

## [1.8.372] — The big slice, multiway

The multiway guard folded top pair to a 1.0x Rock river bet quoting the all-bet multi price (20%/22% vs a 25%/33% need), while the big-slice multi truth is 77%/88%: on Q7259 no holding reaches madeStrength 0.74, so the Rock's monsters bet 0.55x and never reach the big band — his 1.0x bets are only rare bluffs (big-bet mass 0.5 of 1081 holdings, 200 botDecide reps per holding). The new `estimateEquityVsBettingRangeBigMulti` prices p x pBig (the Big estimator's analytic size share) inside the Multi estimator's shared-runout acceptance loop, so the bet decision reads equity vs nOpp (the v1.8.371 fix) and only the big slice is weighted. Validated (`hidden_files/372-bigmulti-validate2.log`): worst gap 3.4 points over 6 dry river cells; the LAG cells track within 0.5. The coach now reads the big-multi price for multiway large bets (decision price, priced escape at the same 0.03 margin, guard quote, eqSource) — the Rock cells call quoting 77%/84% (top pair) and 33%/54% (second pair), the LAG cells still fold quoting 23%/27% and 6%/11% (his big bets are value-heavier than his average bet), and the wet-board Rock top pair folds quoting 1% (truth 3.2% — his big bets are value-heavy there). Two turn spots re-decide fold to call on the same slice, both truth-checked (`hidden_files/372-turn-big-truth.log`, 200 reps): top pair Q8 vs the Rock's 1.0x turn bet quotes 72% (truth 71.7%, all-bet 35.2%) and second pair + flush draw 87s vs his 0.8x turn bet quotes 34% (truth 34.5%, all-bet 13.9%). The leak tracker deliberately does NOT mirror the big-multi slice: the weak-fold flag requires toCall < 35% of potTotal and a big bet is always >= 70% of it, so the flag can never fire vs a big bet, and the pending-advice guard returns null whenever the hero follows the coach — the mirror was measured dead, like the over slice in v1.8.370. 12 new assertions in `tests/test.js` (8 big-multi pins, determinism, null guard, size-inversion ordering), 16 verdict assertions in `tests/coach-advice.test.js`, 12 new lab spots (grossBigMulti branch) plus 2 renamed turn spots, and a scenario section. Lab moves to 381 spots, 0 failures; gross-check coverage to 292 of 381 spots.

## [1.8.371] — The multiway river price is vs nOpp opponents, not one

The v1.8.366 residual closes: the generic multiway estimator's river branch priced every villain holding on equity vs ONE random opponent while the bot prices its bet on equity vs the live opponents, so top pair on the 3-flush QJ759 river read 27.1%/32.9% against a 30.9%/36.6% truth. A truth probe (`hidden_files/371-multiway-river-eq2-probe.js`, 3- and 4-handed stubs, 30 botDecide reps per holding; river exact for nOpp=2, seeded 40000-sim Monte Carlo for nOpp=3) re-baselines the gap at 3.0/2.8 points (3-handed) and 3.8 (4-handed). The river branch now prices holdings in the eq-sensitive ms band [0.40, 0.74] on equity vs nOpp opponents — an exact pair enumeration (`eqVsTwoOnRiver`, per-card win/tie counts, no sampling noise) at nOpp=2 and a seeded 300-sample triple Monte Carlo (`eqVsThreeOnRiver`) at nOpp=3; monsters and air never read eq, and the heads-up path is untouched, so multi([]) still equals the heads-up estimator exactly. Validated (`hidden_files/2026-12-09-multiway-after.log`): worst gap 0.9 points over all 48 cells, the two wet-river top-pair cells at 0.8/0.0, and the new 4-handed cell at -0.4; a held-out composition board (KhTh8s4h2d, top pair, `hidden_files/371-heldout-composition.log`) tracks within 0.6 on all three cells. No verdict flips — top pair already called both wet-river cells — but the quotes move to the truth (30%/37%) and the dry-river second-pair quote re-bases 23% to 22% (truth 22.1%). The leak tracker inherits the fix through the same estimator. 6 new assertions in `tests/test.js` (tier-3 pin, 4-handed pin, pair-enumerator-vs-brute-force, triple determinism, triple-below-pair ordering, independent-Monte-Carlo agreement), 4 verdict assertions in `tests/coach-advice.test.js`, 3 new lab spots, and a scenario section. Lab moves to 369 spots, 0 failures; gross-check coverage to 280 of 369 spots.

## [1.8.370] — Donald's overbet slice is priced, and the guard stops folding top pair to it

The 368 size split left the over bucket unpriced: on the six dry probe boards Donald's overbet branch never fired (over weight 0.000), so overbets fell back to the lumped price plus a caveat — and worse, the tightBigBet guard folded EVERYTHING to his pre-river overbets (Donald is tight 0.8 by openTier 2), including top pair at 82% vs a 38% need. A wet-board truth probe (`hidden_files/369-donald-over-truth-probe.js`: 3-flush flop QJ7h and 3-flush turn QJ75h, 30 botDecide reps per villain holding; turn exact over the river card, flop seeded MC 20000 sims) measures the over bucket: top pair 82.5%/76.6%, second pair 43.7%/39.6%, weak pair 23.7%/16.8%, air 12.5%/4.1% — the lumped price overstates weak-pair equity vs an overbet by up to 24 points, and the old tree folded all twelve cells quoting the lumped price with the "almost always the nuts" guard message (the over pool is mid hands, not the nuts). The over pool is Donald's explicit branch only (mid hands ms 0.4–0.78 on wet boards pre-river, 70%, 1.5–2.3x): the generic fall-through never exceeds 1.2x for him (max friendly frac 0.953 × max jitter 1.15 = 1.08), so the new `estimateEquityVsBettingRangeCustomOverPostflop` prices P(over) = (1 − pDraw) × pWet plus the (zero) generic over tail, and tracks the over truth within 1.4 points on all 8 cells. The coach now reads the over price first (decision price, priced escape at the same 0.03 margin, guard quote), retires the overbet caveat for Donald, and the guard fold message says his overbets are strong mid hands instead of "almost always the nuts". Verdict flips on wet boards vs a 1.5x overbet (need 38%): top pair calls on both streets (82%/76%), second pair calls the flop (45%) and folds the turn (40% vs a 41% bar — a 0.6-point knife-edge fold, recorded not carved out); weak pair and air fold on both streets with honest quotes (23%/16%/11%/4%). The 2.3x size behaves the same: top pair calls both streets, second pair calls the flop at 45% vs a 44% bar (a 1-point margin call) and folds the turn. The leak tracker deliberately does NOT mirror the over slice: the weak-fold flag requires toCall < 35% of potTotal and an overbet is always ≥ 54% of it, so the flag can never fire vs an overbet — the mirror was written, measured dead, and reverted. 12 new lab spots (grossOver branch) and 12 new assertions in `tests/test.js` (8 over pins, Alice null, river null, determinism, null guard), 12 verdict assertions in `tests/coach-advice.test.js`, and a scenario section. Four stale scenario pins (v1.8.288/348/356/360) updated to the new over-first decision chain in the same release. Lab moves to 366 spots, 0 failures; gross-check coverage to 277 of 366 spots.

## [1.8.369] — The Maniac's raise range is validated, not fixed

The lab had facing-raise spots for alice, lag, nathan, rock and station, but none for the Maniac — and his raise rule is the most extreme of the generics (aggression 0.95, bluff 0.55, threeBetTier 5). A raise-truth probe (`hidden_files/366-maniac-raise-truth-probe.js`, river, hero bets 200 into 400, villain deep at stack 2000, 20 botDecide reps per villain holding) measures hero equity vs his raise range against `estimateEquityVsRaiseRange` at the coach's needV (0.25): worst gap 1.5 points over 8 cells (top pair dry 32.9% measured vs 33.6% model, top pair wet 11.6% vs 13.1%, second pair wet 1.2% vs 0.0%, nut flush 98.9% vs 99.0%). No estimator change: his value-raise (eq > 0.74 at aggression × 0.55 / × 0.22) and bluff-raise (bluff × 0.16) branches match botDecide line for line, and the SPR shove branch is deliberately out of scope — the coach only uses the estimator when `villainRaiseInfo.deep` (spr ≥ 2.5), so shallow raises fall back to the made/tier price instead. The probe caught two labeling traps: the first run used an impossible hero (QhAh on QJ759, where Qh is on the board) and read a corrupt 99% for top pair — the corrected run with QdAh reads 11.6%, and the coach folds it quoting 12%; and 7hAh on QJ759 is the nut flush, not weak pair, so the coach correctly raises it for value to 1,800. Nine new lab spots (hero bets 200, Maniac raises to 600, need 25%): top pair calls the dry raise quoting 34%, second pair / weak pair / air fold quoting 0%, top pair folds the wet raise quoting 12% (his wet raise pool is monster-heavy — straights, flushes and two pair raise at 52% — so top pair is crushed even though he raises everything), second pair / weak pair / air fold the wet raise quoting 0–1%, and the nut flush raises to 1,800. 7 new assertions in `tests/test.js` (5 raise-range pins, determinism, null guard), 5 verdict tests in `tests/coach-advice.test.js`, and a scenario section. Lab moves to 354 spots, 0 failures; gross-check coverage to 265 of 354 spots.

## [1.8.368] — Donald's custom price is size-split too

Donald is a custom bettor whose size tells, and the lumped custom estimator priced every bet off one pool: draws bet 0.7x (65%) and mid hands overbet 1.5–2.3x on wet boards pre-river (70%), the rest fall through the generic sizer — so his small bets are mostly monsters and weak made hands that could not bet big, while his big bets are draws and the fall-through big share. A size-truth probe (`hidden_files/366-donald-size-truth-probe.js`, 24 cells: 6 boards × 4 heroes; river exact, turn exact over the river card, flop seeded MC) measures buckets 20–40 points apart while the lumped model tracks the all-bet truth within ~1.3 points: second pair Q72 small 29.1% vs large 63.5% (lumped 50.9%), weak pair Q7259 river small 3.4% vs large 36.6% (lumped 25.4%), top pair QJ759 river INVERTED — small 73.4% vs large 45.8% (lumped 54.0%), his small bets are the monsters (the v1.8.341 finding, now quantified). Four new estimators (`estimateEquityVsBettingRangeCustomSmall/Big`, river exact, and `...SmallPostflop/BigPostflop`, 100-sim eq1 + 6000-sample acceptance) split the pool the same way the generic slices do (v1.8.356–360): small is fall-through only, big is the draw branch plus the fall-through big share, the overbet branch belongs to neither slice. Validated (`hidden_files/366-validate-donald-size-split.js`): worst small gap 1.5 points, worst large gap 1.8 over all 24 cells. The coach, the leak tracker (weak-fold path only, v1.8.360 design — the bad-chase path keeps the lumped price, which can only miss a bad call, never falsely flag a good one), and the lab's gross checks use the slices for Donald; Alice and Nathan are deliberately excluded (her sizing is a coin flip, his river split is random within the monster pool — slices would equal lumped), and Amogh always overbets, so his small slice is empty. Overbets keep the lumped price plus the caveat: the over bucket measured 0.000 on every probe board — none of the six boards is wet by Donald's own definition on a pre-river street, so the overbet branch never fired there; the over slice is a separate future job on a genuinely wet board.

Seven verdicts flip (pot 400; 0.5x bet needs 25%, call bar 28%; 1.0x bet needs 33%): weak pair folds the 0.5x flop bet quoting 21% (was a call at 38%), weak pair folds the 0.5x wet flop bet quoting 23% (was 43%), second pair folds the 0.5x turn bet quoting 21% (was 50%), weak pair folds the 0.5x wet turn bet quoting 14% (was 39%), second pair folds the 0.5x river bet quoting 10% (was 38%), weak pair folds the 0.5x dry turn bet quoting 14% (was 38%) — and weak pair CALLS the 1.0x river bet quoting 36% (was a fold at 25%). Two re-bases stay calls: second pair vs the 0.5x flop bet quotes 31% vs a 28% bar (truth 29.1% vs a 25% need — a thin correct call, recorded like the 366 knife-edge cells) and top pair vs the 1.0x wet river bet quotes 46% (truth 45.8%) where the lumped 54% overpriced it. Three pre-existing lab spots flip to the verified behavior and are renamed: the two 150-on-600 second-pair river calls become folds (small-bet truths 4.1% wet / 3.4% dry vs a 16.7% need — the lumped 29%/34% was the all-bet average; probe `hidden_files/366-donald-spot-truth.log`) and the 280-on-400 second-pair fold becomes a call (big-bet truth 48.4% vs a 29% need — the lumped 35% failed the need + 0.10 priced-call gate, and the "overstates your chances here" caveat retires with it: no lab spot carries it anymore). 17 new assertions in `tests/test.js` (11 slice pins, the implied-small-weight mixture check — ~0.30 on all three river cells — 2 null-for-other-customs, 2 determinism, 1 null guard), 7 verdict tests plus a leak-tracker mirror in `tests/coach-advice.test.js` (folding second pair to his small river bet stays silent: small-slice ~4% vs a 26.7% flag line, the lumped ~34% flagged it), and a scenario section. The lab gains 9 Donald size spots (6 small folds, 1 big call, 2 re-base controls). Lab moves to 345 spots, 0 failures; gross-check coverage to 257 of 345 spots.

## [1.8.367] — The monster-pass rate has one source of truth

The bot's neverRaise gate let monsters through at a hardcoded 0.7 in `js/bots.js` while `js/equity.js` names the same number `NEVER_RAISE_MONSTER_PASS = 0.7` — and Rohan's profile declared `monsterThrough: 1.0`, a value no code ever reads as a rate (the gate uses it only as truthiness). Three spellings of one number, two of them wrong-or-dead: if the bot's literal ever drifted from the estimator's constant, the whole gate model (v1.8.363/364/366) would silently price against the wrong bot. The constant is now exported from `equity.js`, the bot reads it in Node and in the browser (equity.js loads first, so the top-level var is global there), and Rohan's profile states the real rate. Behavior-neutral by construction — the monster bet-through rate measures 70.2% over 2000 reps after the change vs 69.6% before, inside noise — and the behavioral pin in `tests/test.js` ties the measured rate to the exported constant, so a future drift fails there first. 4 new assertions in `tests/test.js` (export, gate-line, profile, behavioral pin) plus a scenario section. No lab spots: no advice changes, so the lab stays at 336 spots, 0 failures.

## [1.8.366] — The neverRaise gate reaches multiway: Rohan's multiway bets price right too

v1.8.363 gated the river estimators and v1.8.364 the postflop ones, but the multiway estimator still had no bluffThrough — the coach, the leak tracker, and the lab's gross checks priced Rohan's multiway bets off the ungated bet rule, 5-26 points low. A new multiway truth probe (`hidden_files/366-rohan-multiway-truth-probe.js`, 48 cells: 6 boards x 4 heroes x caller-ahead/behind) shows it: second pair turn Q725 behind truth 54.7% vs model 28.4%, top pair river Q7259 behind truth 62.8% vs 43.5%. The probe's first run used a 2-player stub and inflated the river truth by up to 23 points — the bot's bluff rate is liveOpp-dependent (0.265 heads-up vs 0.068 multiway) — so the stub must be 3-handed for multiway truth; the re-run with a 3-handed stub is the one pinned. `estimateEquityVsBettingRangeMulti` now takes the same optional `bluffThrough` — monsters x0.7, mid value x0, bluffs and semi-bluff draws x bluffThrough — and the coach, the leak tracker, and the lab pass it for neverRaise villains. Validated (`hidden_files/366-validate-rohan-multiway-gate-probe.js`): flop worst gap 1.0 points over 16 cells, turn worst 0.8 over 16, river worst 3.8 over 16 — the two wet-river top-pair cells (truth 30.9%/36.6%, model 27.1%/32.9%) are the residual: the estimator's eq1 is vs one random hand while the bot prices its bet on equity vs two opponents, which matters most for weak-made bluffs on a 3-flush board. That is the next modeling job, not this release. The custom multi estimator is deliberately NOT gated — Nathan is riverTrap-exempt and the others aren't neverRaise.

Nine verdicts flip fold-to-call (bet 200, potBefore 500): weak pair flop dry caller-ahead 24% (was 18%) and behind 35% (was 23%), second pair turn dry caller-ahead 29% (was 17%), weak pair turn dry caller-ahead 23% (was 14%) and behind 33% (was 19%), weak pair turn wet behind 36% (was 21%), second pair river dry caller-ahead 23% (was 8%) and behind 41% (was 15%), second pair river wet behind 26% (was 16%). Weak pair flop wet behind re-bases 28% to 41%. The ace-high flop-dry-behind cell stays a knife-edge fold at 22% against a 25% bar (truth 22.3% vs 22.2% need) — a 0.1-point +EV call the deliberate 3-point margin folds, recorded honestly like the 9sTs dry-turn air cell, not carved out. 11 new assertions in `tests/test.js` (7 gated multi pins, gate-off control, determinism, multi([])-vs-heads-up agreement within the 24000-sample acceptance noise, null guard), 5 verdict tests plus a leak-tracker mirror in `tests/coach-advice.test.js` (folding second pair to his multiway turn bet now flags weak-fold: gated ~55% vs a 32% flag line). The lab gains 10 spots (8 flips + 2 fold controls). Lab moves to 336 spots, 0 failures; gross-check coverage to 248 of 336 spots. Also fixes an ESLint `no-redeclare`: `js/app.js` had two `var tellF` in the same function scope (river and postflop leak blocks); the second is now `tellF2`. That fix is a pure lint rename and does not count toward the daily cadence.

## [1.8.365] — Docs freshness: the Highlights lab count and the freshness-test message

Docs-only release (does not count toward the daily cadence — no coach-logic or solver-lab change). Two stale numbers: the CHANGELOG Highlights line still said "223+ pinned solver-lab spots" (the lab is at 326 after v1.8.364), and the docs-freshness test's message claimed the suite "measured 6,100-6,200 across recent full runs" — the per-suite finals sum is ~16,400 (v1.8.362: 16,356; v1.8.363: 16,380; v1.8.364: 16,402). The 6,000+ floor itself is NOT raised: it is a deliberate conservative floor from v1.8.296 (the 12,021-assertion evaluator differential dominates the total; the behavioral finals are only ~4,400), so the test message now says so instead of citing a false measurement. Verified the "~16,800 assertions measured" line in the README is still right under the v1.8.296 counting rule (16,402 finals + 576 `ok:` lines ≈ 16,978), so it is left alone — as are the 6,000+ floor mentions in README, TESTING.md, and AI-WORKFLOW.md.

## [1.8.364] — The neverRaise gate reaches the flop and turn: Rohan's postflop bets price right too

v1.8.363 gated the river estimators; the postflop estimators still used the ungated bet rule, and their Rohan cells were never measured. A new size-truth probe (`hidden_files/rohan-postflop-size-truth-probe.js`: flop seeded MC, turn exact enumeration, 30 botDecide reps/holding) shows the same 6–32 point low bias on the flop and turn: weak pair turn QJ75 truth 69.6% vs model 37.2%, air Kc3s QJ75 truth 37.8% vs model 18.9%, second pair turn dry truth 82.3% vs model 52.8%. The three postflop estimators now take the same optional `bluffThrough` — monsters ×0.7, mid value ×0, bluffs and semi-bluff draws × bluffThrough, size split unchanged — and the coach, the leak tracker, and the lab's gross checks pass it for neverRaise villains. Validated against the probe (`hidden_files/validate-rohan-gate-postflop-probe.js`): flop worst gap 1.2 points over 36 pinnable cells (mean 0.36), turn worst gap 1.8 over 39 (mean 0.45). Rohan's overbet bucket is empty on every board (weight 0.000) — he never overbets postflop either, so there is no overbet slice to model.

Two more verdicts flip, both air bluff-catches vs his 0.5x bets: Kc3s on wet QJ7 calls quoting 43% (was a fold at 27%) and on wet QJ75 calls quoting 36% (was a fold at 19%). Weak pair re-bases (dry flop 64%, wet turn 68%) and second pair re-bases (dry flop 80%). The 9sTs dry-turn air cell stays a knife-edge fold at 27% against a 28% bar (truth 27.2%) — a real +EV call the coach folds by 0.8 on the margin, recorded honestly like the Shark knife-edges, not carved out. 18 new assertions in `tests/test.js` (8 gated small-slice pins, 4 all-bet, 3 big-slice, gate-off control, determinism, null guard), 6 verdict tests plus a leak-tracker mirror in `tests/coach-advice.test.js` (folding air to his tiny 0.15x turn bet now flags weak-fold: gated 27% vs a 21.5% flag line). The lab gains five `grossSmall` spots for the flips and the knife-edge control. Lab moves to 326 spots, 0 failures; gross-check coverage to 238 of 326 spots.

## [1.8.363] — The neverRaise gate is modeled: Rohan's bluff-heavy bets finally price right

The river estimators have carried a 16–35 point low bias on Rohan since v1.8.350, recorded honestly in v1.8.361 as the next modeling job: his `bluffThrough: 1.0` lets every bluff bet through, which the shared bet rule does not model. The real mechanism is the neverRaise gate in `botDecide` — it converts a neverRaise villain's bets to check/call except bluffs (pass at `bluffThrough`) and monsters (madeStrength > 0.60, pass at 0.7, hardcoded in the bot — his declared `monsterThrough: 1.0` is never read). So Rohan's betting range is far more bluff-heavy than the generic rule models: his mid value never bets, his bluffs always do, his monsters bet 70% of the time. The three river estimators now take an optional `bluffThrough`: when it is a number the gate applies — monsters ×0.7, mid value (0.55–0.60, and the mixed branch's value part) ×0, bluffs × bluffThrough — and the size split is unchanged, since the gate does not depend on size. The coach, the leak tracker, and the lab's gross checks pass the gate for neverRaise villains (Rohan is the only generic one; Nathan uses the custom estimator). Validated against the river size-truth probe (`hidden_files/validate-rohan-gate-probe.js`, truths from `hidden_files/361-river-small-truth.log`): worst gated gap 1.5 points over all 24 cells (8 heroes × 3 slices), vs 16–35 ungated. The big slice barely moves — it is monster-dominated, and a uniform 0.7 on monsters cancels in the weighted equity — so the fix lives in the all-bet and small slices. The postflop estimators are not gated yet: their Rohan cells were never measured, so the flop/turn gate is a follow-up probe, not this release.

Two verdicts flip, both Rohan air bluff-catches the coach folded on the ungated price: ace-high vs his 0.5x dry river bet calls quoting 44% (truth 44.8%, was a fold at 23%), and the same on the wet board (gated 40.5%, truth 40.3%). Weak pair still calls but re-bases its quote to 55% (truth 55.1%, was 29%). No other villain moves: the gate is opt-in per villain, and every non-Rohan verdict probe cell reads identically. 17 new assertions in `tests/test.js` (8 gated small-slice pins, 4 all-bet, 2 big-slice, gate-off control, determinism, null guard) and 2 updated verdict tests in `tests/coach-advice.test.js`. The lab gains two `grossSmall` spots for the air flips (dry 44%, wet 41%). Lab moves to 321 spots, 0 failures; gross-check coverage to 233 of 321 spots.

## [1.8.362] — The river small slice is wired in: two flips and a margin-edge call

v1.8.361 added the river small-slice estimator but the coach did not call it yet, so small river bets were still priced off the all-bet average — and small bets are the thin-value hands that beat weak pairs, so the average overstates them badly. This release wires it in: `smallEq` now reads `estimateEquityVsBettingRangeSmall` on river small bets (tell.ratio < 0.7 — never tell.size, since a 0.5x bet is 'medium' in the tell buckets — generic bettor, heads-up, not a raise); the decision price reads big, then small, then the all-bet price; the math line gets a small-slice source branch ("against the small bets V makes on the river, weighted by how often he makes them"); and the leak tracker mirrors the small slice for weak-fold (folding second pair to the LAG's tiny 0.15x river bet no longer flags — the small-slice price is 9.8% vs a 23% flag line, where the all-bet 27.9% falsely flagged it). There is deliberately no bad-chase mirror: the all-bet price only causes false negatives there, never false positives. The lone-river escape is untouched — its guards never fire on small bets.

Two verdicts flip, confirmed by the pre/post verdict probes (`hidden_files/362-river-small-verdict-post.log`): second pair vs the Gambler's 0.5x dry river bet folds quoting 11% (was a call at 34% — small truth 9.9%), and weak pair vs the Maniac's 0.5x wet river bet calls quoting 30% (was a fold at 27% — small truth 29.5%). The LAG's second pair dry folds at 10% (was 28%), top pair still calls at 80%, second pair wet still calls at 51%, the Pro's second pair wet still calls at 50%, Rohan's weak pair dry still calls at 29% and his air dry still folds at 23% (a pre-existing miss the wire-in does not fix), the Shark's second pair dry still folds at 21%, and the Rock's top pair dry still calls at 36%.

Three existing tests are re-decided by the same slice logic, each measured by a targeted truth probe on the test's exact hero/board (30 botDecide reps/holding, exact enumeration): middle weak pair vs the LAG's 0.25x river bet folds quoting 3% — the small truth is 2.5% (estimator 3.0%, `hidden_files/362-lag7c6c-truth-probe.js`; the 6 kicker loses to the LAG's other 7x hands, so the old 24.1% all-bet call was a −EV call against a small bet); the same pair vs the Maniac's 0.5x river bet still calls at 37% (small truth 36.9% vs a 36.3% bar, estimator 36.8%); and second pair 5x vs the Maniac's 0.54x river bet CALLS quoting 29% — a margin-edge call, recorded here as one, not a confident pin: the estimator reads 28.98% against a 28.97% call bar, and the small-slice truth is 29.0% (`hidden_files/362-secondmaniac-truth-probe.js`), exactly on the bar too. The ace-high Maniac river fold re-bases to the small source quoting 22% (small 21.8% vs a 25% need).

11 new assertions in `tests/coach-advice.test.js` (10 river verdicts, 1 leak-tracker mirror). The solver lab re-decides with it, in this release — the wire-in first ran the lab at 5 failures, all river small-bet spots whose gross check priced the made/tier range instead of the small slice. The `grossSmall` branch in `grossCheckSpot` now calls `estimateEquityVsBettingRangeSmall` on 5-card boards (mirroring the `grossBig` branch), and six river spots convert to `grossSmall`: the two air folds on paired boards (Maniac 18%, Rock 1%), the bottom-two-pair Rock fold (7%), the weak-pair LAG fold (3% — re-decided from a call, renamed `weakpair-river-vs-lag-fold`), the weak-pair Rock fold (1%), and the weak-pair Maniac call (37%, which passed on the made range by luck). Six new river `grossSmall` spots pin the wire-in: the Gambler second-pair dry fold (11%) and the Maniac weak-pair wet call (29%) plus four controls — LAG top pair dry (80%), Rock top pair dry (36%), Pro second pair wet (50%), Rohan weak pair dry (29%). Lab moves to 319 spots, 0 failures; gross-check coverage to 231 of 319 spots.

## [1.8.361] — A small-slice river price: small river bets finally get their own estimator

The postflop small slice (v1.8.359–360) fixed flop/turn small bets, but the river had no small estimator — small river bets were still priced off the all-bet average. A size-truth probe (`hidden_files/river-small-truth-probe.js`, 30 botDecide reps/holding, exact enumeration; 64 cells over the 8 generic bettors on dry Q7259 and wet QJ759) shows the same pattern on the river: second pair vs the LAG's 0.5x river bet on dry Q7259 calls at a 27.9% all-bet model against a 9.6% small-slice truth, and vs the Gambler's at 33.7% against a 9.9% truth — the Gambler cell is a live −EV call today. The reverse exists too: weak pair vs the Maniac's 0.5x wet river bet folds at a 26.7% model against a 29.5% small truth, a +EV call the coach folds. The controls hold: top pair calls everywhere (LAG dry small truth 80.1%), Rohan's small bets are bluff-heavy (weak pair truth 55.1%, second pair 77.4% — calls on any price), and the Rock's small slice tracks his average (top pair 35.9% vs 36.3%) because his small bets ARE his value range.

This release adds `estimateEquityVsBettingRangeSmall` in `js/equity.js`: the river big-slice estimator's (v1.8.345) exact enumeration with the complement weight — each branch's P(small | bet) is 1 minus its P(big | bet), accepted at P(bet) × P(small). Validated against the probe truth (`hidden_files/validate-riversmall-probe.js`): worst gap 0.9 points over the 56 non-Rohan cells (mean ~0.3), the tightest validation yet. Rohan's 8 cells gap 16–35 points, all low-biased — his bluffThrough 1.0 lets every bluff bet through, which the shared bet rule does not model; the same gap the all-bet estimator has carried since v1.8.350 (46% vs 85% truth on second pair). No Rohan decision changes on either price (his pair cells call, his air cells fold — the air fold is a pre-existing miss the wire-in does not fix). Modeling bluffThrough/monsterThrough in the bet rule is the next modeling job: it touches the shared rule behind the all-bet and big estimators too. The coach does not call the estimator yet — the wire-in is the next release — so no advice changes in this version. Lab unchanged at 313 spots, 0 failures.

14 new assertions in `tests/test.js` (pins for the flip cells, the Maniac knife-edge control at 27.0%, determinism, small-vs-all, null guards).

## [1.8.360] — The postflop small slice is wired in: seven +EV-looking calls become folds

v1.8.359 added the postflop small-slice estimator but the coach did not call it yet, so small flop/turn bets were still priced off the all-bet average — and small bets are the thin-value hands that beat weak pairs, so the average overstates them badly. This release wires it in: `smallEq` now reads `estimateEquityVsBettingRangeSmallPostflop` on flop/turn small bets (tell.ratio < 0.7 — not tell.size, since a 0.5x bet is 'medium' in the tell buckets — generic bettor, heads-up, not a raise), with the same 5-point draw realization discount `bigEq` carries; the decision price reads big, then small, then the all-bet price; the priced escape reads the decision price; and the math line gets a small-slice source branch ("against the small bets V makes on the turn"). The river has no small estimator, so small river bets keep the all-bet river price. The leak tracker mirrors the small slice too: folding second pair to the LAG's 0.5x turn bet no longer flags weak-fold — the all-bet price (42.7%) cleared the 35% flag line, the small-slice price (25.1%) does not. There is deliberately no bad-chase mirror: the all-bet price only causes false negatives there, never false positives.

Seven v1.8.324 spots are re-decided, each measured by a targeted truth probe on the test's exact hero/board (`hidden_files/small-flip-truth-probe.js`, 30 reps/holding; turn exact, flop seeded MC): ace-high vs the LAG's 0.5x turn bet folds (small truth 16.4%, estimator 17%, vs a 28% call line — the old call priced the 30.1% all-bet truth); weak pair vs the LAG's 0.5x flop bet folds (18.8%/19%) and turn bet folds (16.6%/17%) — the old calls priced the 29.2%/31.1% all-bet truths; second pair vs the LAG's 0.5x turn bet folds (19.6%/20% — the old call priced the 39.4% all-bet truth); the two leak tests stop flagging (pair of 5s small truth 17.0% and second pair 17.4% vs a 27% flag line); and the nut flush draw vs the Rock's 0.5x turn bet still calls but re-bases its band to the realized small-slice 30% (raw 35% vs a 25% need — the old 31–35% band was the realized all-bet price; the Rock's small bets are his value range, so the draw prices lower against them). The Maniac's medium bets do NOT flip — his small bets are draws and bluffs, so weak pair still calls his 0.5x turn bet and ace-high still calls his — and the Shark's dry-turn weak-pair cell is a known knife-edge, not a pin: the estimator reads 28.3% against a 28% call bar (truth 27.7%), so it stays a call by 0.3 points. The 0.19x weak-pair turn fold is a margin-edge fold too: the estimator reads 16% against a 17% call bar (truth 16.6%).

The solver lab re-decides with it: a `grossSmall` path in `grossCheckSpot` (mirroring `grossBig`, postflop only, same 10-point line, same draw discount) and six new spots, all 0.5x bets vs a 25% need — weak pair vs the LAG turn (16%) and flop (20%), vs the Pro turn in tourney mode (15%), second pair vs the LAG turn (25%) and wet flop (25%), plus the Shark wet-flop call control (32%). Seven existing spots convert to `grossSmall`: the four verdict flips, the 0.19x weak-pair fold, the `archetype-range` spot (second pair vs the LAG's 0.4x turn bet folds at 20% vs a 22% need), and the Maniac air turn call (33% — its gross check had false-failed on the made range, 9.8%, because the new message no longer matches the all-bet string the gross check looks for). Lab moves to 313 spots, 0 failures; gross-check coverage to 225 of 313 spots.

## [1.8.359] — The small-slice estimator: small bets finally get their own price

The big slice (v1.8.355–356) fixed the folds; the small slice is the mirror leak in the other direction. The coach still prices small flop/turn bets off the all-bet average — and small bets are the thin-value hands that beat weak pairs, so the average overstates them: weak pair vs the LAG's 0.5x turn bet calls at a 32% model against a 15.7% small-slice truth, and vs his 0.5x flop bet at the same model against a 19.3% truth. This release adds `estimateEquityVsBettingRangeSmallPostflop` in `js/equity.js`: the big estimator's seeded first stage (same seed, so P(bet) matches exactly) with the complement weight — each branch's P(small | bet) is 1 minus its P(big | bet) — accepted in the second stage at P(bet)×P(small). Validated against both probe truths (`hidden_files/validate-smallpostflop-probe.js`): turn worst gap 1.5 points over 78 pinnable cells (mean 0.35), flop worst gap 1.6 over 72 (mean 0.34) — tighter than the big slice, because small buckets are heavy and there are no thin-bucket cells at all. The pins cover the flips (LAG weak pair turn 16.4% vs truth 15.7%, Pro weak pair turn 15.5%/16.1%, LAG weak pair flop 19.6%/25.2%) and the controls (Maniac top pair turn small 79.2%, Rock top pair turn small 58.3% — his small bets ARE the thin value; Shark weak pair wet flop small 31.7% vs a 33.3% truth, which stays a call). The Shark's dry-turn weak-pair cell is deliberately not pinned as a flip: the estimator reads 28.3% against a 28% call bar (truth 27.7%) — a genuine knife-edge either way. The coach does not call the estimator yet — the wire-in is the next release — so no advice changes in this version. Lab unchanged at 307 spots, 0 failures.

## [1.8.358] — The flop flips join the lab

The v1.8.357 `grossBig` path already covers 3-card boards, so this release is lab-only: five flop spots, all 1.0x flop bets vs a 33% need, all `grossBig` calls — weak pair vs the LAG dry (gross 41.4%) and wet (46.6%), vs the Shark wet (44.8%), vs the Pro wet in tourney mode (37.8%), plus the top-pair control vs the Maniac (59.8%). Every flip was a fold on the old all-bet price; the Shark's dry-flop weak-pair cell stays unpinned on purpose (estimator 36.3% against a 36.3% call bar, truth 37.6% — a fold the wire-in does not flip). No coach change in this release — the lab only. Lab moves to 307 spots, 0 failures; gross-check coverage to 219 of 307 spots.

## [1.8.357] — The lab prices turn big bets off the big slice too

The v1.8.356 wire-in flipped six turn verdicts and re-decided three v1.8.324 spots, but the solver lab had no price for any of them: its `grossBig` check called the river-only big-range estimator, which returns null on 3- and 4-card boards, so the turn spots were gross-checked on the wrong range (or the made range — the re-decided air flop call passed its gross check by 0.7 points on the made price, 20.7% vs a 20% floor). This release extends the `grossBig` branch to call `estimateEquityVsBettingRangeBigPostflop` when the board has fewer than 5 cards, and applies the same 5-point draw realization discount the coach applies, so a draw spot's gross price is the realized one. Eight turn spots join the lab, all 1.0x turn bets vs a 33% need, all `grossBig` calls, all folds on the old all-bet price: weak pair vs the LAG dry (gross 42.4%) and wet (43.4%), vs the Shark dry (42.6%) and wet (44.2%), second pair vs the Pro dry (43.2%), weak pair vs the Pro wet (38.7%), plus the top-pair controls vs the Maniac (56.4%) and the LAG (66.9%). The two v1.8.356 re-decisions convert to `grossBig` as well: the air flop call now gross-checks on the big slice (35.8% vs a 30% need) and the Rock second-pair call on the big slice (82.1%). No coach change in this release — the lab only. Lab moves to 302 spots, 0 failures; gross-check coverage to 214 of 302 spots.

## [1.8.356] — The postflop big slice is wired in: six weak-pair folds become calls, and three v1.8.324 spots get re-decided

v1.8.355 added the postflop big-slice estimator but the coach did not call it yet, so flop and turn big bets were still priced off the all-bet average. This release wires it in: `bigEq` now reads `estimateEquityVsBettingRangeBigPostflop` on flop/turn big bets (ratio ≥ 0.7, not an overbet, generic bettor, heads-up), the priced escape drops its river-only condition, the math line gets a postflop big-slice source branch ("against the big bets V makes on the turn"), and the three guard-fold bigEq quotes go street-aware. The `tightBigBet` guard is deliberately NOT extended to the turn: tight players' big turn bets are weak (draws only — top pair wins 86% of the Rock's large bucket), so the decision bar handles them with no guard. Six verdicts flip from fold to call, all confirmed by the pre-fix verdict probe (`hidden_files/turn-flip-verdict-probe.js`) and the flop verdict probe (`hidden_files/flop-flip-verdict-probe.js`): weak pair vs the LAG's 1.0x turn bet dry (42%) and wet (43%), vs the Shark dry (43%) and wet (44%), second pair vs the Pro dry (43%), weak pair vs the Pro wet (39%) — plus three flop flips (LAG weak pair dry 41%, Shark weak pair wet 45%, Pro weak pair wet 38%) and two quote controls (Maniac top pair turn 74% → 56%, LAG top pair 71% → 67%). The Shark's dry-flop weak-pair cell is a known near-miss, not a pin: the estimator reads 36.3% against a 36.3% call bar (truth 37.6%), so it stays a fold on the strict >.

Wiring the slice in exposed two things the all-bet pins had hidden. First, the big-slice price must keep the 5-point draw realization discount that `adjEq` carries — the first wire-in quoted the raw big-slice price and broke the v1.8.324 draw bands (NFD vs the LAG 50% instead of the realized 45%, combo draw vs the Rock 56% instead of 51%), so `bigEq` now subtracts `drawRealizationDiscount(hc)` at the source (0 on the river — a missed draw is air there — so river behavior is unchanged) and a scenario pin guards it. Second, three v1.8.324 spots are re-decided by the same slice logic, measured by a targeted truth probe (`hidden_files/draw-air-big-truth-probe.js`, 30 reps/holding; flop seeded MC, turn exact): ace-high vs the LAG's 0.75x flop bet CALLS — the big-slice truth is 35.6% (estimator 35.8%) vs a 33% call line, while the v1.8.324 fold priced the 30.4% all-bet truth against a big bet; the NFD vs the LAG's 0.75x turn bet still calls but re-bases its band to the realized big-slice 45% (raw 50%); the combo draw vs the Rock's 0.75x blank-turn bet still calls but re-bases to the realized big-slice 51% (raw 56% — the Rock's big bets are draw-heavy and a combo draw flips against draws). The solver lab re-decides with it: `air-vs-lag-flop-fold` → `air-vs-lag-flop-call` and `facing-2ndpair-rock-fold` → `facing-2ndpair-rock-call` (second pair vs the Rock's 1.0x flop bet: big-slice truth ~89%, estimator 82%, lab seeded tier eq 44.1%, all above the 33% need — his big bets are draws only), and the turn-shove spot's `expectWord` moves from 'bets on the turn' to 'makes on the turn' (its message now quotes the big-slice source). Known fragility carried into the next release: the re-decided air lab spot's gross check still runs on the made range (20.7% vs a 20% floor — passes by 0.7 points) because `grossBig` is river-only; converting it to the postflop big-slice price is the next release. The small-slice mirror (0.5x calls at the all-bet price, e.g. LAG weak pair turn small truth 15.7% vs a 25% need) is still open and is the next release after that. Lab unchanged at 294 spots, 0 failures.

## [1.8.355] — Postflop big-slice estimator: big flop/turn bets finally get their own price

The river big-slice estimator (v1.8.345) only prices 5-card boards, so on the flop and turn the coach kept pricing big bets off the all-bet average — and the turn size-truth probe (`hidden_files/turn-size-truth-probe.js`, 30 reps/holding, split buckets, exact river-card enumeration) shows that costs real money in both directions. Against a 1.0x turn bet the coach folds weak pair to the LAG (model 32.5%, big-slice truth 42.4%) and the Shark (30.3% vs 41.8%) and second pair to the Pro (35.4% vs 42.6%) — all +EV calls folded — while against a 0.5x turn bet it calls weak pair vs the LAG (model 32.5% vs a 25% need) when the small-slice truth is 15.7%, a −EV call. The pattern is the mirror of the river: on the turn the villain's small bets are the thin-value hands that beat weak pairs, while the big slice is draw- and bluff-heavy (the Rock's mid size 0.55 can never reach 0.7x, so his large bucket is only semi-bluff draws — top pair wins 86% of it). A flop probe (`hidden_files/flop-size-truth-probe.js`, seeded-MC truth) confirms the same pattern on 3-card boards: LAG weak pair 40.2% vs a 32.1% model, Shark weak pair 37.6–44.8% vs 28.2–33.6%.

This release adds `estimateEquityVsBettingRangeBigPostflop` in `js/equity.js`: the postflop estimator's seeded first stage (same seed, so P(bet) matches exactly) with a per-branch P(size ≥ 0.7 | bet) from the bot's size rule — monster `0.65 + aggr×0.25`, mid `0.5 + aggr×0.25`, draws `0.55–0.75`, weak-made mixing the `0.4–0.6` value size with the `0.65` bluff size, bluff `0.65` — each through the friendly 1.25x (capped 1.2) and jitter U[0.85, 1.15], accepted in the second stage at P(bet)×P(big). Validated against both probe truths (`hidden_files/validate-bigpostflop-probe.js`): turn worst gap 2.0 points over 64 pinnable cells (mean 0.57), flop worst gap 2.4 over 60 (mean 0.67); the one 8.8-point flop gap is a degenerate 0.000-weight Nit air bucket, correctly excluded by the thin-bucket rule. The estimator reads every flip cell on the right side of the 36.3% call bar (LAG weak pair 42.4%, Shark 42.6%/44.2%, Pro second pair 43.2%, Pro weak pair QJ75 38.7%) — except Pro weak pair on dry Q725, where it reads 36.7% against a 35.6% truth: the call it enables is +EV on truth, but only 0.4 points over the margin, recorded here as a margin-edge call, not a confident one. The coach does not call the estimator yet — the wire-in is the next release — so no advice changes in this version. Lab unchanged at 294 spots, 0 failures.

## [1.8.354] — Rohan's bluff-heavy range stops reading 'strong' — only trappers keep that label

`estimateVillainRange` labeled every neverRaise villain's bet 'strong' at 0.85 — right for Nathan the trapper (bluff 0.02), wrong for Rohan, whose big bets are bluff-heavy (the v1.8.350 probe: top pair wins 100% dry / 92.7–94.4% wet vs his large bets). The mislabel had three costs: the range note told Kevin Rohan "shows strength: likely a strong pair, two pair, or a big draw"; the verdict priced his range at tier 3 instead of his loose openTier (4), understating hero's equity; and the leak tracker did the same. The fix mirrors the v1.8.350 trapper line: only neverRaise villains with bluff ≤ 0.10 keep 'strong' (0.85); a bluff-heavy never-raiser's big bet (ratio ≥ 0.7) reads 'polarized' (0.7), which the range note already phrases correctly for bluffers ("either a monster or a bluff — and he bluffs enough that you can't fold everything"), drops the equity tier to his openTier, and adds the small polarized rangeAdjust (−0.02). Smaller bets fall through to the normal size branches (capped/wide) — only the big bets are measured bluff-heavy, so only they are re-labeled. Nathan is unchanged. Regression test in `tests/coach-advice.test.js` (Rohan polarized, Nathan strong — fails without the fix) plus a scenario pin. Lab unchanged at 294 spots, 0 failures — the three Rohan lab spots are river 1.0x calls priced off bigEq, not the range tier.

## [1.8.353] — The 1.4x overbet spots were bets the bots never make — re-based to their 1.2x max

A size-truth probe (`hidden_files/overbet-truth-probe.js`, 30 reps/holding) split the big bucket the v1.8.340–342 arc had lumped: the LAG/Bully/Gambler/Donald overbet (>1.2x) buckets weigh 0.000–0.003 and top pair wins 0.0% of the wet overbet slice vs a 36.8% need — because their river lead bets cap at 1.10–1.26x (monster branch × friendly 1.25 × jitter [0.85,1.15]). The lab's twenty 1.4x (bet 560) overbet spots constructed bets these bots essentially never make, and their calls were rescued by the all-bet price (adjEq 56–65%) while the overbet slice itself was 0%. Amogh (overbets 1.5–2.5x by rule) and Alice (1.2–2.0x) are the only villains whose overbet spots are on-model — theirs stay. The twenty off-model spots (LAG 5, Donald 5, Bully 5, Gambler 5) are re-based to 1.2x (bet 480, pot 880), renamed `overbet` → `bigbet`, and moved from `grossCheck` to `grossBig` so the big-slice price is what gets checked. Eighteen still call, now quoting honest bigEq (LAG 50%/50%/48% dry, 40%/40% wet; Donald 65%/63%/61% dry, 60%/59% wet — his custom price, unchanged; Bully 46%/46%/44% dry; Gambler 57%/57%/55% dry, 46%/47% wet). Two do not: Bully top pair on the wet board folds quoting 37% vs a 35% need — the seeded truth is 37.2%, a real 2-point edge, but the 3-point call margin bites because the Bully bet the flop too, so the lone-river discount does not apply (the guard passes via `bullyPricedCall` on adjEq 56%, then the decision bar re-folds on bigEq). Those two spots now expect the fold, honestly recorded as a known 2-point edge the coach folds; the margin is a deliberate risk control and the fold passes the lab's 10-point gross tolerance, so this release does not carve it out. Lab stays 294 spots, 0 failures; gross-check coverage stays 206 of 294.

## [1.8.352] — The v1.8.350 CI failure was a felted hero, not a slow test — the guard never needed raising

CI on v1.8.350 failed in `tests/winner-highlight-test.js`: the in-flight hand "played out" guard expired after its full 800 ticks with the game showing 5 board cards, empty status, no buttons, no Next-hand button, and no JS error. The diagnosis (reproduced locally 1 in 18 probe runs under parallel load, `hidden_files/wh-pump-probe.js`): the sweep plays a calling-station hero, so a bot can shove all-in and the hero calls and loses the lot — the next Next-hand click then opens the "You are felted!" modal instead of dealing, and both guard loops spin on a game that is correctly waiting on the modal, not stuck. The engine's swallowed exceptions and the pump were ruled out as causes (a temporary `__pumpThrow` recorder in `pump()` recorded nothing across 25 runs; the hook is reverted, not shipped). The guard raises in v1.8.297/306/342/343 chased the same symptom without diagnosing it — the game was never slow, it was modal-blocked, and no guard bound can fix that. The fix is test-only: a `rebuyIfFelted()` helper clicks Rebuy when the felted modal is up, called at the top of both guard loops, plus a deterministic Scenario C (hero all-in for 100, loses to aces, stack 0, no uncalled take-back) that pins the modal → rebuy → new-hand flow and fails on all three assertions without the helper. Fixing C also exposed a rig-harness gap: rigged tables were built without an `onEvent`, so `startHand` after a rebuy never reached the app and the new hand's info never updated — `rig()` now wires the table's `onEvent` to the test hooks after `_showdown`, so rigged tables behave like real ones. Lab unchanged at 294 spots, 0 failures.

## [1.8.351] — The Pro and the Nit get solver-lab coverage — their big bets are value-heavy

The two tourney-only villains had zero solver-lab spots. A size-truth probe (`hidden_files/overbet-truth-probe.js`, 30 botDecide reps/holding) measures their big bets on both boards: the Pro's large (0.7–1.2x) bets hold top pairs to 27.9%/27.6%/26.7% on dry Q7259 and 23.9%/24.8% on wet QJ759, second pair to 13.3% dry (`hidden_files/pro-secondpair-probe.js`) — all vs a 33.3% need, while the all-bet price reads 41–49%, so a coach that trusted the average would call five losing bets. The big-slice estimator reads them at 28.4%/27.6%/26.3% and 24.1% (worst gap 0.7 points over the six cells, the tightest validation yet). The Nit's wet large bucket (weight 0.010–0.011) is monsters — top pair wins 9.5%/8.9% there, estimator 6.8%/9.0% — but his dry large bucket weighs 0.001, a single bluff event reading 100%, and is deliberately NOT pinned (thin-bucket rule: a 0.001 bucket at 30 reps with no confirmation is noise). The guard folds all five correctly already — no coach change in this release, just the pins. Five new lab spots (Pro top pair dry/wet, second pair dry, Nit top pair wet × 2 kickers, all 1.0x river bets in tourney mode, all grossBig) plus a verdict test for the Pro dry fold quoting 28%. Lab moves to 294 spots, 0 failures; gross-check coverage to 206 of 294 spots.

## [1.8.350] — Rohan's river bets finally get priced — the neverRaise gate left him unpriced

Rohan was the one villain whose river bets the coach never priced at all: the `genericBettor` gate excluded every `neverRaise` villain, and Rohan is not a custom bettor like Nathan — so the river-big-value guard folded top pair to his 1.0x bet with no price quoted, a bare fold. His big bets are bluff-heavy (`bluffThrough` 1.0 lets every bluff through, monsters only 70%): a size-truth probe (`hidden_files/maniac-rohan-size-truth-probe.js`, 30 reps/holding, confirmed at 100 reps in `hidden_files/rohan-confirm-probe.js`) puts top pair at 100% vs his large (0.7–1.2x) bets on dry Q7259 and 92.7–94.4% on wet QJ759, second pair at 85.2% dry — all far above the 33.3% need — while the all-bet price reads 71%/64%/46%. The fix treats only true trappers (`neverRaise` and bluff ≤ 0.10, i.e. Nathan) as non-generic, in the coach verdict and in all three leak-tracker mirrors (multiway, bad-chase/weak-fold, fold-side), so Rohan prices through the generic estimator (bigEq 100.0%/89.8%/85.4%, worst gap 2.9 points on the wet cells, low-biased) and the coach calls all three, quoting the big-slice price. His overbet bucket weighs 0.000, so no overbet escape is needed. Three new lab spots (top pair dry/wet, second pair dry, all 1.0x river bets, all grossBig) plus a verdict test for the dry top-pair call quoting 100%, and the v1.8.270 scenario pin is updated to the trapper-aware gate (not deleted). Lab moves to 289 spots, 0 failures; gross-check coverage to 201 of 289 spots.

## [1.8.349] — The Shark gets solver-lab coverage — his big bets are value-heavy

The last generic villain without a big-slice validation: the Shark is the tight-aggressive baseline every player is measured against, and he had zero solver-lab spots. A size-truth probe (`hidden_files/shark-size-truth-probe.js`, 30 botDecide reps/holding) measures his big bets on both boards: top pairs win 28.9%/27.2%/25.8% against his large (0.7–1.2x) bets on dry Q7259 and 15.6%/17.1% on wet QJ759, all vs a 33.3% need — while the all-bet price reads 49–54%, so a coach that trusted the average would call three losing bets. The big-slice estimator reads them at 28.0%/28.0%/27.2% and 15.1%/16.0% (worst gap 1.4 points over the five cells, inside the 1.9-point validation bound), and the guard folds all of them correctly already — no coach change in this release, just the pins. His overbet bucket weighs 0.000, like every other non-friendly villain, so no overbet escape is needed for him either. Three new lab spots (top pair dry/wet, second pair dry, all 1.0x river bets, all grossBig) plus a verdict test for the dry top-pair fold quoting 28%. Lab moves to 286 spots, 0 failures; gross-check coverage to 198 of 286 spots.

## [1.8.348] — The river big-bet decision and its quote read the big-slice price

The v1.8.346 switch only stood the guard down; the priced call/fold after it still read the all-bet price, so the coach folded bets it wins nearly always. The downstream decision now reads the big-slice price (`decEq`) whenever it exists, with the call bar matching the escape that fired (zero margin on the lone-river path, +0.03 otherwise), and the math line quotes it with its source ("against the big bets X makes on the river"). Three lab spots flip, all verified against botDecide size-truth probes. Top pair vs the Rock's 1.0x pot bet calls quoting 100% vs a 33% need: the big-slice truth is 100% at 30 and 100 reps (`hidden_files/rock-potbet-verify-probe.js`), so the v1.8.324 fold — which rested on the all-bet truth 31.1% — was a ~740-chip -EV error. Top pair vs the Rock's 0.75x bet calls quoting 100% vs a 30% need, re-deciding the v1.8.270 fold the same way. And the mirror image: a set on the wet QJ79K board vs the Rock's 1.0x bet folds quoting 8% vs a 33% need — the big-slice truth is 6.9%/8.3% at 30/100 reps (`hidden_files/rock-setwet-verify-probe.js`, bucket weight 9.6, a real range, not noise), because on a board where boats exist his big bets ARE the monsters; the old call rested on the all-bet 44%. One guardrail added with the decision: overbets never read the big-slice price — the estimator prices P(size ≥ 0.7), not the overbet slice, so the LAG/Bully/Gambler 1.4x overbet calls and the nut shove call keep their all-bet quotes (59%/57%/63%/99%) and the overbet guard behavior is exactly as in v1.8.345; without the gate the Bully wet overbet calls flipped to folds. Lab stays 283 spots, 0 failures; gross-check coverage stays 195 of 283.

## [1.8.347] — Guard folds quote the big-slice price, not the all-bet price with a caveat

The F10 honesty completion for v1.8.346's switch: a guard fold used to quote the all-bet price with the "overstates your chances here" caveat — honest about the direction, but the number quoted was the wrong one. Top pair vs the Maniac's wet 1.0x river bet quoted 64% on a fold whose true big-slice price is 24%. The tight-large and river-big-value branches now quote the big-slice price directly ("You win about 24% against the big bets the Maniac makes on the river") whenever it exists. The caveat survives only where there is no big-slice price: overbet folds (the estimator prices P(size ≥ 0.7), and the overbet bucket weighs 0.000 for non-friendly villains, so there is no overbet-slice price) and custom villains (Donald's second-pair fold is the one remaining caveat spot — his bigEq is null by design). The six generic folds lose the caveat: Maniac second pair dry 31% (was 35%), wet top pair 24% (was 64%), wet second pair 25% (was 48%), LAG second pair wet 35% (was 39%), Bully second pair wet 31% (was 37%), plus the turn-bet Maniac wet fold at 24%. The three folds that still carried the all-bet gross check (Maniac second pair, LAG second pair, Bully second pair) convert to grossBig, so the gross check prices the slice the decision rests on. The quoted-vs-advice check is self-consistent here by construction: a guard fold only happens when bigEq ≤ need + 0.03, so quoting bigEq can never trip the fold-side check. Lab stays 283 spots, 0 failures; gross-check coverage stays 195 of 283.

## [1.8.346] — The coach's river guard escapes now read the big-bet slice

The coach switch for v1.8.345's estimator: `loneRiverPriced` (zero margin) and `pricedEscape` (+0.03 margin) now read the big-slice price (`bigEq`) instead of the all-bet average when the river bet is a lead, generic-villain, pot-sized bet of 0.7x or more. The villain-specific escapes (LAG/Bully/Gambler/Donald/Amogh/Alice) are untouched — still adjEq-based. Two lab spots flip fold → call, both verified against botDecide size-truth probes, and four new spots pin the switch. Top pair AQ vs the Rock's 0.85x river bet calls quoting 36% vs a 31% need: the big-slice price reads 100%, and a size-truth probe (`hidden_files/rock-big-verify-probe.js`, 30 and 100 reps) confirms it — Rock's large bucket weighs 0.0007–0.0009 and hero wins all of it, because no holding reaches `madeStrength` 0.74 on that board (a straight tops out at 0.72), so his value bets cap at 0.55 × 1.15 = 0.63x and only rare bluffs/semi-bluffs ever land big; the tight guard's "big = stronger" premise fails on this board. The old fold was a ~740-chip -EV error in the constructed spot. Third pair vs the Gambler's 0.7x river bet calls quoting 38% vs a 29% need — this closes the v1.8.342 arc's deferred cell ("a future size-aware price would call it"): the size-adjusted truth is 45.9% vs the 29.2% need, and the big-slice price reads 46.2%. The four new spots: top pair on the wet QJ759 board vs the Maniac's 1.0x river bet folds (bigEq 23.7% vs a 33% need, in both the lone-river and turn-bet timelines — the ~110-chip -EV call from v1.8.345 is gone), top pair on dry Q7259 calls (bigEq 37.9%), second pair on the wet board folds (bigEq 24.6%). The controls hold by design: second pair vs the Maniac's 0.7x dry bet still folds (bigEq 30.72% vs need + 0.03 = 32.17%), and third pair vs the Maniac's 0.75x bet still calls on the lone-river zero margin (bigEq 30.72% vs a 30.00% need). Three new verdict tests in `tests/coach-advice.test.js` (Rock call, Gambler call, Maniac wet fold). Honest thin spot: the LAG's wet-board top-pair escape now rests on a 0.4-point margin (bigEq 40.2% vs need + 0.03 = 39.8%) — re-deriving the villain-escape margins on bigEq is the next iteration. Lab moves to 283 spots, 0 failures; gross-check coverage to 195 of 283.

## [1.8.345] — A big-slice river price: the guard's escapes stop trusting the all-bet average

The coach priced a big river bet off the villain's whole betting range — every hand he bets, weighted by how often he bets it. A size-truth probe (`hidden_files/maniac-rohan-size-truth-probe.js`, 30 reps/holding, split small/large/overbet buckets) shows that average overstates the big slice badly for the Maniac: on wet QJ759 his top pairs win 23.9%/25.0% against his large (0.7–1.2x) bets vs a 33.3% need, while the all-bet price reads 64% — so the guard's priced escape fires and the coach calls a bet that loses about 110 chips. On dry Q7259 the same top pairs win 37.4%/38.6%/38.1% vs the large slice, so those calls are right; second pair wins 34.6% there (a thin call) and third pair 30.2% (below the 33.3% need at 1.0x, but the pinned 0.75x spot needs only 30% — still a call, by 0.2 points). The new `estimateEquityVsBettingRangeBig` in `js/equity.js` prices exactly the big slice: it mirrors the river betting-range estimator's bet rule and adds P(size ≥ 0.7) per branch from the bot's size rule (branch frac, friendly 1.25x capped at 1.2, jitter uniform [0.85, 1.15]). Validated against the botDecide truths (`hidden_files/big-slice-validate-probe.js`): worst gap 1.9 points over 14 Maniac/LAG cells (mean −0.6, slightly low-biased — errs toward folds), deterministic, null off-river. The probe also closes the escape hunt: the overbet bucket weighs 0.000 for the Maniac, Rohan, Nathan, and Station — non-friendly villains top out near 1.02x when leading, so no new overbet escape is needed for any of them (Rohan's large slice pays 92–100%, Station's is a 0.001-weight sliver, and Nathan never leads the river on these boards at all: nothing reaches his ms > 0.78 line on an unpaired rainbow board). This release ships the validated estimator and its tests only; the coach switch to it is the next iteration. 11 new assertions in `tests/test.js`. Lab stays 279 spots, 0 failures, total exact EV loss 0.

## [1.8.344] — The gross check covers facing-raise spots too

A silent-ignore trap in the solver lab: `grossCheck: true` on a facing-raise spot did nothing, because the gross-check block only ran for kind `facing` and `facing-preflop`. The four trips calls vs the LAG's bet (`trips-low-flop-call`, `trips-flushboard-flop-call`, `trips-straightboard-flop-call`, `trips-turn-higherset-call`) carried no coverage at all — a future coach change that folded trips there would have shipped clean. The gross check is now a shared helper (`grossCheckSpot`) called from the facing block and from a new facing-raise branch, so the four trips spots pin their EV (seeded tier-range eq 92.8%/82.4%/90.1%/96.5% vs a 25% need, all calls). The facing-raise gross check falls back to the tier-range model at 0.20 tolerance — the betting-range model does not apply to this kind — and the quoted-vs-advice check stays off for facing-raise, unvetted there. A forced -0.90 tolerance makes all four fail with a gross EV failure, proving the new gate is live; the refactor leaves every existing facing gross-check line byte-identical. Gross-check coverage goes to 191 of 279 spots.

## [1.8.343] — Gross-check the last facing-preflop fold; harden the winner-highlight in-flight guard

Two lab/test hardenings. `bluff-3bet-big-open-fold` (A5s vs the Rock's 3-bet to 80) was the only facing-preflop fold without a gross check — it now carries one (seeded tier-range eq 34.4% vs a 46% need, so the fold is pinned against a gross EV failure; the other 15 facing-preflop spots without grossCheck all expect raise, and the gross check does not fire on raise advice, so they gain nothing from it); gross-check coverage goes to 187 of 279 spots. Separately, v1.8.342's CI run failed on the winner-highlight test's in-flight play-out guard — the third expiry of that guard (v1.8.297, v1.8.306, now v1.8.342), all on loaded runners, none reproducible locally (the test passes 3/3 standalone and 4/4 in parallel under load; the change in 342 touched only the coach guard, which cannot affect bot play-out timing). The guard goes 500 → 800 iterations, and a guard expiry now logs the stuck state (status text, which action buttons are enabled, board size) so the next expiry is diagnosable instead of a bare FAIL.

## [1.8.342] — Bully and Gambler get priced-call escapes from the river-big-value guard (tourney)

The tourney arc of the same hunt. `hidden_files/tourney-size-hunt-probe.js` (440 cells, 45 hits, tourney mode) finds the guard folding priced calls for Pro, Bully, Gambler, and Nit; a size-truth probe (botDecide frequency vector, 30 reps/holding, exact equity vs the size-weighted ranges) plus a 100-rep confirmation separates the four. The Bully and the Gambler are the same friendly-sizing mechanism as the LAG: their big-bet ranges clear need on the measured cells — Bully Q7259 top pairs 46.9%/44.2% vs a 36.8% need (priced 57%/52%), wet-board top pairs 37.4% (priced 56%/55%); Gambler Q7259 top pairs 57.3% vs 36.8% (priced 63%), wet-board top pairs 46.9% (priced 61%). The new `bullyPricedCall` and `gamblerPricedCall` use the LAG 0.10 margin. Ten lab spots flip fold → call (all tourney mode, deep stacks, risk premium 0); the Bully second-pair control (priced 37% vs a 29% need, size-adjusted truth 32.0%) and the Gambler third-pair control (priced 38% vs a 29% need, size-adjusted truth 45.9% vs the 280 bet's 29.2% need — a +16.7-point -EV fold the gate accepts, the largest residual in this arc: a future size-aware price would call it) still fold. The Bully's wet-board flips are the thinnest in this arc: the size-adjusted truth clears need by only 0.5–0.6 points, stable across 30 and 100 reps — a knife-edge call, shipped on the stable positive sign with the margin noted honestly. Pro and Nit get NO escape, verified: the Pro's big-bet equity runs 8–13 points BELOW need on every measured cell (his big bets are his monsters, his small bets weak), and the Nit's big bucket is degenerate on Q7259 — his `madeStrength` never exceeds 0.74 on that board, so his value bets top out below 0.66x pot and the only holdings ever landing big are 29 weak holdings bluffing once in 30 reps (eq vs big reads 100% for hero's top pair — noise, not a range). On paired boards where his monsters exist his overbets are the nuts (hero wins 4–5%), so the guard is right for him. Lab moves to 279 spots, 0 failures; gross-check coverage to 186 of 279.

## [1.8.341] — Amogh and Donald get priced-call escapes from the river-big-value guard

Same hunt, two more villains. The `donald-amogh-size-hunt-probe.js` (220 cells, 23 hits) finds the guard folding priced calls for Amogh and Donald; a size-truth probe (botDecide frequency vector, 30 reps/holding, exact equity vs the size-weighted ranges) shows why the guard's premise fails for both. Amogh never bets small on the river — his overbet rule (1.5–2.5x pot, bluffs capped at 1.2x) puts every bet in the big bucket, so his big-bet range IS his betting range and the size discount is exactly zero (eq vs big == eq vs all on every cell: top pair 72.8%, third pair 36.9%). The new `amoghPricedCall` uses the Alice 0.03 margin — the price is the big-bet price. Donald's small bets are the monsters: second pair wins 4.2% vs his small-bet range and 49.4% vs his big-bet range, third pair 14.9% vs 55.6% — his mid hands (top pairs) bet small while his monsters and bluffs bet big, so his big bet is a weaker slice, not a stronger one, for marginal hands. The new `donaldPricedCall` uses the LAG 0.10 margin (his worst measured discount is +6.5 points, top pair on the wet board). Eleven lab spots flip fold → call (Amogh top pair quoting 73%/71%/69%, third pair 38%, wet-board second pair 43%; Donald top pair 65%/63%/61% and 60%/59%); the Donald second-pair control (priced 35% vs a 29% need, size-adjusted truth 49.4%) still folds under the 0.10 gate — a known -EV fold the gate accepts, like the LAG's thin second-pair cells: a future size-aware price would call it. Note: Donald rates "tight" only because his preflop openTier is 2; postflop he is sticky (stubborn 0.90, bluff 0.50), so the tightBigBet branch misfires for him — the escape fixes the symptom, the tightness classification is a separate question. Lab moves to 267 spots, 0 failures; gross-check coverage to 174 of 267.

## [1.8.340] — The LAG's big river bet does not override a strong priced call

The riverBigValue guard folded top pair vs the LAG's big river bet even though the price said call: QhAc on Q7259 quoted 59% vs a 37% need and folded. A hunt probe (`hidden_files/lag-size-hunt-probe.js`, 110 cells, 9 hits) found the window; a size-truth probe (botDecide frequency vector, 30 reps/holding, exact equity vs the size-weighted ranges) shows the LAG's big-bet range still clears need on every measured cell: Q7259 top pairs 50.7%/50.5%/49.0% vs a 36.8% need (priced 59%/57%/54%), wet QJ759 top pairs 40.8%/40.5% vs 36.8% (priced 57%). The mechanism is his `friendly` 1.25x multiplier: monsters bet 0.9–1.22x pot, value 0.74–1.0x, bluffs 0.69–0.93x, so "big" is his default size, not a value-heavy slice. The new `lagPricedCall` escape mirrors `alicePricedCall` but with the pricedEscape 0.10 margin (Alice's 0.03 is too thin — the LAG's size discount runs 6–18 points). Five lab spots flip fold → call; the second-pair control (JsKc, 1.2x bet, priced 39% vs a 35% need, size-adjusted truth 34.8% vs 35.3%) still folds — correctly, on the size-adjusted price. Two thinner second-pair cells (35.4%/35.3% vs 29–32% needs) stay folds under the gate: small -EV folds accepted for safety. Probe hygiene: the first hunt's QJ759 heroes collided with board cards (QhAc held the board's Qh), voiding its QJ759 numbers; the probe now throws on any hero/board collision and the corrected cells re-measure clean. Lab moves to 255 spots, 0 failures; gross-check coverage to 162 of 255.

## [1.8.339] — Docs-only: six run lessons into AI-WORKFLOW.md

No coach-logic change. The Dec 2 run's lessons ship with the release instead of sitting in a local file: suit permutations move seeded estimates ~1-2 points (copy board literals, never retype them); a null-forcing stub probe catches wrong changelog drafts about old behavior; an exact enumerator can beat its sampler (38ms vs 84ms); a runtime restart kills backgrounded suites silently (empty log = re-run, not green); the 332 knife-edge verdict at 200 reps (no systematic bias, call stands); canRaise spots need the deep-stack counterfactual to prove they pin the guard. Lab is 249 spots, 0 failures.

## [1.8.338] — A custom villain's postflop raise is priced vs his own raise rule

Closes the F1 gap on every street: v1.8.337 wired the river custom raise estimator, and the postflop heads-up branch still fell through to nothing on a custom raise. The new `estimateEquityVsRaiseRangeCustomPostflop` is the seeded mirror of the river estimator (100-sim eq1 per holding, 6,000-sample loop, same `customRaiseProb`: Alice monsters only at 40%, Amogh monsters at 60% plus the generic fallback, Donald the generic fallback, Nathan null), and the coach, the leak tracker, and the lab's raise gross check all route postflop custom raises through it. Five new lab spots on paired boards (the unpaired Q725 board has no ms > 0.78 holding, so Alice's raise range is empty there too): two pair folds to Alice on the turn quoting 3% and on the flop quoting 2%, calls Amogh quoting 41% (seeded 40.8%) and Donald quoting 45% (seeded 45.3%), and Queens-full raises Alice all-in to 2,200 on the turn (88% vs her range). Lab moves to 249 spots, 0 failures; gross-check coverage to 156 of 249.

## [1.8.337] — A custom villain's river raise is priced vs his own raise rule

A hunt probe (`hidden_files/barefold-hunt-probe.js`) found 24 bare folds: a custom villain's river raise vs hero's top pair or better folded with no price quoted, because the river heads-up branch had no raise path for customs (`else if (!raiseInfo)` skipped them). The bot rules, read exactly: Alice raises monsters only (ms > 0.78) at 40% and never falls through; Amogh shoves monsters at 60% and returns null otherwise, so the generic fallback decides the rest; Donald returns null facing a bet, so his raise range IS the generic fallback's; Nathan never raises. The new `estimateEquityVsRaiseRangeCustom` (exact river enumeration, mirroring the generic estimator) encodes those rules via `customRaiseProb`, and the coach, the leak tracker, and the lab's raise gross check all route river custom raises through it (gated on `raiseInfo.deep`, like the generic path). One measurement subtlety: on the unpaired Q7259 board no holding clears Alice's ms > 0.78 line (two pair 0.569, set 0.671, straight 0.720), so her raise range is empty there and the estimator honestly returns null — the lab spots use the paired Q7759 board, where full houses exist. Four new lab spots pin it: two pair folds to Alice quoting 0% (her range is monsters only), Queens-full raises her all-in to 2,200 (95% vs her range), the same two pair calls Amogh quoting 40% (seeded 40.2%) and Donald quoting 42% (seeded 42.3%). Three canRaise spots from the Dec 2 audit ride along: a nut straight calls a covering river shove (99% vs 38%), a made straight calls a covering turn shove (62% vs 31%), a flush calls a covering raise-shove (96% vs 25%) — each flips to a raise with a deep stack, proving they pin the `legal.canRaise` guard. The 332 knife-edge is re-measured at 200 reps/holding and left as-is: truth 27.1% ± 0.25pp vs the 28% line, no systematic bias across five cells (worst error 1.2pt either way), and the call still clears the 25% break-even need by 2.1pt. Lab moves to 244 spots, 0 failures; gross-check coverage to 152 of 244.

## [1.8.336] — The river veto prices the other opponents on a mixed pool

`riverMonsterVeto` priced every opponent still in from the made pool (trips or better) — but only the bettor is narrowed to that pool; the other players still in hold ordinary hands. A probe (`hidden_files/veto-mixed-probe.js`, re-confirming the veto subagent's probe19b) shows the false-veto window is low/mid pocket-pair trips: trips 4s on a blank river read 0.0% against the all-made pool vs 32.8% mixed (33.0% heads-up), trips Qs 17.0%/5.6% vs 43.1%/41.4% at two/three opponents, trips 9s 8.5%/1.4% vs 31.7%/30.3% — while full houses (54–99% all-made), straights (51–69%) and flushes (48–100%) never flip, and two pair read 0%/0% under both pools. The new `estimateEquityVsMadePoolMixed` draws the bettor from the made pool and the other opponents from all remaining hands (seeded 20,000 sims, mulberry32, seed folded from hole+community+nOpp); a companion `estimateEquityVsMadePoolMixedExact` enumerates the two-opponent case exactly — 38ms, faster than the sampler's 84ms, and within 0.1 points of it (32.69% vs 32.78%) — so the veto uses the exact version at two opponents and the sampler at three-plus, and heads-up keeps the exact made-pool price. The lab spot `veto-multiway-blank` flips fold → call: trips 4s win 32.7% exactly vs a 30.1% need, and the facing-exact check now uses the exact mixed enumeration as its ground truth (the old all-made ground truth asserted the other player held trips-or-better with probability 100%). Honest marginality note, 332-style: the uniform-random others are an UPPER bound — the other player called a big turn bet, so the true equity sits between the 0.0% all-made floor and the 32.7% mixed figure, and the 2.7-point margin is within that selection-bias uncertainty; the 7-river control still folds (mixed 13.4% vs the same need). Lab is 237 spots, 0 failures, total exact EV loss 0.

## [1.8.335] — The custom multiway estimator prices the river too

`estimateEquityVsBettingRangeCustomMulti` returned null on a 5-card board, so on the river multiway the coach fell back to the tier price. The fix is two lines: the length guard accepts 5, and `customBetProb` gets `isRiver = (community.length === 5)` instead of a hardcoded `false`, so Amogh's river bet line (+0.04) and full bluff rate, Nathan's 0.75 river rate, and Donald's river bluff rate all apply. The coach and the leak tracker both call it already, so both gain the price with no wiring change. Measured against real-bot truth (`hidden_files/river-multi-truth-probe.js` and `river-multi-truth0-probe.js`: botDecide bet frequency + exact caller enumeration on Q7259, tier-3 and random callers): Amogh top pair 26.1% vs 26.3% (tier-3 caller) and 36.4% vs 37.5% (random caller), Alice top pair 12.6% vs 11.7% and 18.1% vs 16.9%, Donald top pair 23.8% vs 23.7% and 34.3% vs 34.5% — the pre-fix replica read 36.3% on the Donald tier-3 cell, closed by the v1.8.334 bluff fix — second pairs 0.0% vs 0.0% (Amogh, Alice) and 6.2% vs 6.0% (Donald); Nathan stays null on both sides, his monster-only range empty on this board, so the tier fallback there is the honest signal. Four new lab spots pin the decisions, and a stub probe (CustomMulti forced to null) caught a wrong draft of this entry: the tier price folds Alice too (20% vs a 21% need), so the Alice cell is a quote correction (20% → 17%), not a flip; the real flip is second pair vs Amogh, which the tier price called at 34% against a 0% truth; top pair calls Amogh quoting 37% (tier 66%); Donald's caller-ahead bet folded with no number at all under the tier price and now quotes 25% vs a 23% need. The leak tracker mirrors the price (calling Amogh's river bet multiway with second pair now flags bad-chase). One measurement note: the Donald caller-fold spot first read 24.9% on the lab board (Qc7h2d5c9h) against a 25% call line at a 500 bet — a suit permutation moves the estimate ~1 point vs the probe board (Qd7h2s5c9h, 23.8%) — so the spot uses a 600 bet, where the 25% quote folds cleanly against a 26% line. Lab moves to 237 spots, 0 failures; gross-check coverage to 146 of 237.

## [1.8.334] — Donald's multiway bluff rate is the generic fallback multiway rate

`donaldPostflop` returns null for weak hands, so the generic fallback decides whether they bet — at `bluff*0.10` multiway, not the heads-up `bluff*(0.22+bluff*0.25)`. But `customBetProb`'s Donald branch ignored `isMulti` and credited weak hands at the heads-up rate, stuffing his multiway betting range with weak hands hero beats. A decomposition probe (`hidden_files/donald-decomp2-probe.js`, 20 botDecide reps per holding on the Q725 river, real-bot bet frequency + shared runouts vs a random caller): weak holdings bet 5.1% in the real bot vs 17.2% in the model; the fix lands the model on 5.0%. The one-line fix (`pGenD = bluff * (isMulti ? 0.10 : (0.22 + bluff * 0.25)) * (isRiver ? 1 : 0.55)`) moves two prices: second pair vs Donald's turn bet multiway 32% → 26% (real-bot multiway truth 24.7% — the old "31.7% truth" was the pre-fix model's own output), and the lab spot `multiway-secondpair-donald-behind-call` re-decides call → fold at ~25% vs a 25% need, below the 28% call line; top pair vs Donald + a tier-3 caller 44.8% → 39% (truth ~41%), still a call. New regression pins: a direct `customBetProb` pair (multiway 0.0275, heads-up 0.0949), the v1.8.311 pattern pin updated to the new line, and a new scenario section (119). Lab is 233 spots, 0 failures, total exact EV loss 0.

## [1.8.333] — The gross check extends to three more facing spots

The solver lab's gross-EV check (a spot's seeded equity must not grossly contradict its advice) covered 139 of 233 spots; three facing spots were in no excluded class and still lacked it. They now carry `grossCheck: true` and all three pass: top pair vs the Rock's river pot bet folds quoting 31% vs a 33% need (seeded 31.2%), third pair vs the Maniac's river bet calls quoting 35% vs a 30% need (seeded 35.1%), top pair vs the Maniac's river bet calls quoting 64% vs 30% (seeded 63.7%). Gross-check coverage is now 142 of 233 spots. No coach logic changes in this release; the lab is the change, and two new scenario pins (sections 117–118) record the closed eq1 universe and the new coverage. Lab is 233 spots, 0 failures, total exact EV loss 0.

## [1.8.332] — The raise estimators use the bot's equity universe

Completes the eq1-universe arc for the raise estimators (the betting estimators closed in v1.8.329, the custom ones in v1.8.315/322). `estimateEquityVsRaiseRange` and `estimateEquityVsRaiseRangePostflop` computed each villain holding's eq1 from a pool excluding hero's cards, but the bot's raise decision runs on hero-inclusive equity, so the fix drops the heroKnown exclusion from the eq1 stage only (river inner opponent pool, postflop `rem`); the outer villain pool and the weighting stage still exclude hero's cards. Measured in `hidden_files/raise-eq1-universe-probe.js` with the v1.8.331 ms gate in place: river top pair vs the Maniac 34% → 28% (100-rep botDecide truth 27.8%), turn top pair vs the LAG 47% → 42% (truth 42.7%), flop second pair vs the LAG 17% → 16%, river second pair stays 0% (truth 0%). No pin flips — but the river top-pair call now sits on a knife-edge: the quote is 28.3% against a 28% call line (25% need + 0.03), and the 100-rep truth is 27.8%, just below the line, so the call is a coin flip on the true price rather than a confident call; the EV at stake is ~3% of the pot either way, and the estimator's quote is the coach's best estimate. With this release all nine eq1 loops are hero-inclusive (river/postflop/multi × betting/raise × custom/generic), and the v1.8.322/323 split is closed. Lab is 233 spots, 0 failures, total exact EV loss 0.

## [1.8.331] — The raise estimator mirrors the bot's value-raise rate

The raise-range price overstated hero's equity against a raise: top pair vs the Maniac's river raise quoted 51% while the bot's own raise range gives 26–27%. A decomposition probe (`hidden_files/raise-decompose-probe.js`, 100 botDecide reps per holding facing hero's 200 bet) localizes it: `raiseProb` credited every eq1 > 0.74 holding at aggression × 0.55, but the bot's rule is `ms > 0.55 ? aggression × 0.55 : aggression × 0.22` — top pair (ms 0.42–0.46) raises only 18–24% of the time, not 52%, while sets and two pair (ms > 0.55) raise at the full 52% and match the model. The estimator now applies the same ms gate the bot does. The four facing-raise lab pins move toward botDecide truth without flipping: river top pair vs the Maniac 51% → 34% (truth 26–27%), turn top pair vs the LAG 59% → 47% (turn truth 42.2%, measured by a new exact turn-equity probe over all 44 river cards), flop second pair vs the LAG 20% → 17%, river second pair stays 0% (truth 0%). The remaining gap on the river top-pair cell is the eq1 universe, measured separately in `hidden_files/raise-eq1-universe-probe.js` (hero-inclusive eq1 moves it 34% → 28%) and shipped next. Lab is 233 spots, 0 failures, total exact EV loss 0.

## [1.8.330] — River-big-value folds quote the price, and Alice's big bet is a call

v1.8.328 closed the bare window for tight players' river-large bets, but a hunt probe (`hidden_files/river-bigvalue-hunt-probe.js`) finds the same bare fold for loose villains: second pair vs the Maniac's 0.7–0.85x-pot river bets quotes 35% vs a 29–31% need and folds with no price, and top pair vs Alice's 1.2x-pot river bet quotes 44% vs a 35% need and folds with no price. A size-truth probe (`hidden_files/river-size-truth-probe.js`, 30 botDecide reps/holding, exact equity vs the size-weighted ranges) shows the two cells need opposite fixes: the Maniac's big bets ARE a stronger slice (hero's equity vs his big-bet range 31.0% vs 34.9% vs his average bet — a 3.9-point discount, so the fold is right on the size-adjusted price), while Alice's sizing is random by design (43.8% vs 44.1% — a 0.3-point discount, matching her profile's "deliberately unpredictable"), so her big bet carries no size tell and the fold was a +EV call refused. The guard now quotes the price with the size tell on a non-tight river-big-value fold ("a big bet on the river is a stronger slice than his average bet, so that 35% overstates your chances here"), and skips the guard entirely for Alice when her priced equity clears the call line (need+0.03, tourney risk premium included), letting the normal priced path call with the math shown. Two lab spots pin both cells: `secondpair-river-bigbet-vs-maniac-fold` (fold, 35% vs 29%) and `toppair-river-bigbet-vs-alice-call` (call, 44% vs 35%); both fail without the fix (the Maniac spot folds with no equity figure, the Alice spot folds instead of calling). The wider hunt found no LAG bare cell; the LAG's size tell is inverted (his big bets are weaker than his average bet, 32.5% vs 23.1% — his small bets are the monsters), so if a LAG bare cell is ever found the caveat needs a villain gate. Lab moves to 233 spots, 0 failures; the README/ARCHITECTURE lab floors move to 233 in the same release.

## [1.8.329] — The generic betting-range price uses the bot's equity universe

Closes the eq1-universe follow-up from v1.8.325/326/327. The generic betting-range estimators computed each villain holding's eq1 (equity vs one random opponent, the bet decision's input) from a pool that excluded hero's cards — but the bot's own eq deals opponents from the deck excluding only its own cards and the board, so the bot's bet decision runs on hero-inclusive equity. v1.8.323 tried this and reverted (the bot's-universe direction flipped the v1.8.283 Maniac weak-pair call), but that revert predated the branch-order fix (v1.8.324) and the probit ramp (v1.8.325), and the "truth" it protected (probe35's 48.3%) was the old model's own enumeration, not the bot. A re-measurement probe (`hidden_files/generic-eq1-universe-probe.js`) with the ramp and branch order in place: the 772 turn cell moves 39.8% → 34.6% against a 34.4% real-bot truth; the wet QJ7 river cells land within 0.1 of truth (set 43.6% vs 43.6%, two pair 32.2% vs 32.3%); the multiway top-pair cell moves 38.0% → 36.6% (truth 34.4%) with multi([])==HU preserved exactly. Two new botDecide truths (`hidden_files/kk9-truth-probe.js`, 50 reps/holding): KK9 two pair 43.0% and R772 two pair 7.1% — the variant lands 42.8% and 7.2% while the shipped estimator read 50.9% and 11.3%. The 283 pin holds (weak pair vs the Maniac turn quotes 34.0%, still clears the 28% line — and the old "exact 28.3% truth" was probe35's model enumeration; the truth2 botDecide measurement is 34.3%). The fix drops the heroKnown exclusion from the eq1 stage only, in `estimateEquityVsBettingRange`, `estimateEquityVsBettingRangePostflop`, and `estimateEquityVsBettingRangeMulti` (river + postflop); the outer villain pool and the weighting stage still exclude hero's cards, and the raise estimators keep the hero-exclusive eq1 until measured separately. One lab spot re-decides: `facing-multiway-toppair-call` becomes `facing-multiway-toppair-fold` — the honest price is 35% vs a 33% need, below the 36.3% call line after the RIO debit, on a 1.1-point edge the +0.03 margin exists to fold. The KK9 band moves 48–61% → 40–46% (the "exact 55%" was the tier price), the setWet band 44–50% → 42–46%, twoWetQJ 32–38% → 30–33%, the overbet-fold quote 32% → 31%, and the R772 bad-chase flag now sits on a comfortable margin (~7% vs a 13% line, not the old 0.1-point knife-edge). Lab is 231 spots, 0 failures, total exact EV loss 0.

## [1.8.328] — River-large tight folds quote the price with the size tell

v1.8.321 taught the guard to quote the price with the size tell on a tight player's overbet fold — but only overbets. A large (0.8–1.2x pot) river bet from a tight player folded bare in the same window: when the priced equity sat in (need+0.03, need+0.10], `guardPriced` stayed empty and the user saw "a big bet on the river is almost always a better hand" with no numbers. A hunt probe (`hidden_files/river-large-hunt-probe.js`) finds the spot: top pair AQ vs the Rock's 0.85x-pot river bet quotes 36% vs a 31% need and folded with no price. The guard now quotes the price on a river-large tight fold with the same size tell ("a large bet on the river from a tight player is a much stronger slice than his average bet, so that 36% overstates your chances here"), reusing the lab's existing quoted-vs-advice exception phrase. The new lab spot `toppair-river-large-vs-rock-fold` pins it with `expectWord`; the spot needs a flop bet in the timeline, because a river-only timeline makes `villainFirstRiverAggro` true and the coach calls instead (`loneRiverPriced`). The advice is unchanged (still folds); only the explanation gains the math. Lab moves to 231 spots, 0 failures; the README/ARCHITECTURE lab floors move to 231 in the same release.

## [1.8.327] — Amogh's step is faithful: the ramp is refuted for the custom estimator

v1.8.319 attributed Amogh's residual turn gap (~3 points on the weak-pair cell) to the missing noise-smoothing ramp. A botDecide decomposition probe (`hidden_files/amogh-ramp-probe.js`: 200 reps per holding on Qd7d2s5c, the custom estimator's 100-sim hero-inclusive eq1 replicated per holding) refutes that: the step model already matches the bot class-for-class (draw 21.1% vs 21.5%, mid 28.1% vs 28.4%, weak 3.0% vs 2.4%) and quotes the weak-pair cell at 17.9% against a 17.6% real-bot truth. The gap 319 saw was closed by the v1.8.322 hero-inclusive eq1 fix, not by any ramp — and a fitted probit ramp (best sigma 0.056, ramp SSE 8.2 vs step SSE 14.0) quotes 23%, five points worse, because it over-credits the 471 weak holdings whose bot frequency is only 2.4%. The ramp belongs to the generic estimators (v1.8.325), whose eq1 is a 400-sim estimate; Amogh's custom estimator keeps its step. A new regression band pins the weak-pair quote at 0.16–0.20 (fails on the ramp's 23%). Lab is 230 spots, 0 failures.

## [1.8.326] — The generic multiway estimator prices the bettor on multiway equity

The bot decides whether to bet on equity vs `min(3, liveOpp)` opponents on shared runouts, but the generic multiway estimator priced the bettor's decision on heads-up equity (vs one random opponent) — so multiway it credited marginal hands that only clear the line against a single opponent. v1.8.317 made the same change for the custom multiway estimator and deliberately left the generic out, because the generic's step model over-corrected (Rock top pair 28.9% vs a 37.1% truth). With the branch order (v1.8.324) and the probit ramp (v1.8.325) in place, a variant probe (`hidden_files/multiway-eq-variant-probe.js`) shows the multiway-equity bettor lands cleanly: top pair Qs8h vs the Rock + a random caller 38.6% -> 36.9% (real-bot truth 34.4%), second pair 13.6% -> 13.8% (truth 13.2%), weak pair vs the Maniac 21.6% -> 22.4% (truth 22.0%), and multi([]) still equals the heads-up estimator exactly (46.1%). The fix applies only in the postflop branch when extra callers are present (`useNOpp = nOpp` only when `extraTiers.length > 0`); the river branch keeps exact heads-up equity (its multiway cell already reads ~3% vs a 3.3% truth, and exact multiway river enumeration is too slow). The remaining top-pair residual (~2.5 points) is the eq1-universe follow-up, same as the 772 cell. No lab spot re-decides (230 spots, 0 failures). The top-pair multiway bands tighten (estimator 0.35–0.38, coach quote 35–38%).

## [1.8.325] — The generic betting-range price ramps at the bet line instead of stepping

The bot decides on a 150-sim equity estimate plus ±0.025 jitter, so a holding whose equity sits near the bet line is bet only sometimes — but the generic estimators stepped: p=1 above the line, the bluff rate below it. On unpaired boards nothing sits near the line, so the step was invisible; on paired boards (7c7d2h5s) pair-of-7s holdings cluster at eq1 0.27–0.73 around the Rock's 0.576 line, and the step over-credited them. The fix replaces the step with a probit ramp Phi((eq1 - betLine)/sigma) in all four generic estimator sites: ms >= 0.55 bets at Phi (no bluff fall-through, mirroring the bot's certain branch); mid holdings (0.40–0.55) bet at Phi*midP + (1-Phi)*bluffP (the bot checks on a missed mid coin flip and bluffs only when the line is missed). Sigma is fitted, not guessed: a 336-holding decomposition on the 772 board (200 botDecide reps each) gives best sigma 0.040, theoretical 0.043 (MC150 standard error + jitter SD); the ramp uses sigma 0.043 on the river (exact eq1) and 0.05 postflop (400-sim eq1). Measured: two pair on 772 vs the Rock 41.7% -> 39.8% (real-bot truth 34.4%); the wet-board river set 46.6% -> 43.5% (truth 43.6%) and two pair QJ 34.8% -> 33.9% (truth 32.3%); unpaired-board controls unmoved (top pair Q725 55.6%, second pair 27.0%, weak pair 23.1%). The class-level fit is exact: certain 91.4% vs the bot's 91.5%, mid 6.9% vs 7.1%. The remaining 772 residual (~5.6 points) is the eq1-universe follow-up — the bot's eq is vs a hero-inclusive opponent pool, the generic model's eq1 excludes hero's cards; v1.8.322 closed that gap on the custom side, and the generic side's 323 revert predates both the branch-order fix and the ramp, so it is re-measured next, not assumed. No lab spot re-decides (230 spots, 0 failures). The twoPair772 band tightens to 0.37–0.41 (fails on the old 41.7%) and normCdf is exported with a unit pin.

## [1.8.324] — The generic betting-range price mirrors the bot's bet rule branch-for-branch

The three generic estimators (`estimateEquityVsBettingRange`, `...Postflop`, `...Multi`) credited EVERY equity-clearing holding at p=1 — `if (ms > 0.74 || eq1 > betLine) p = 1` — with no made-strength floor, no mid branch, and a heads-up bluff rate of `bluff*0.22` instead of the bot's `bluff*(0.22+bluff*0.25)`. The bot only bets at p=1 when ms > 0.74 or (ms >= 0.55 and eq > betLine); draws semi-bluff at 0.25+agg*0.35 (gutshot 0.12+agg*0.2) before the mid branch; mid holdings (0.40–0.55) bet at 0.45+agg*0.25; everything else bluffs at the bot's rate. Donald's `customBetProb` already mirrored the bot branch-for-branch (v1.8.311); the generic family did not. The fix applies the faithful branch order in all four generic estimator sites (river, postflop, multi river, multi postflop) and mirrors the bot's bluff rates (HU `bluff*(0.22+bluff*0.25)`, multiway `bluff*0.10` with a caller behind, preserving the multi([])==HU identity). Real-bot truth probes (`hidden_files/generic-midbranch-truth2-probe.js`, `hidden_files/truth-324b-probe.js`: botDecide frequency vector + exact equity on shared runouts) confirm the faithful model within 0.4 points on 11 of 13 heads-up cells; the old "exact" figures it replaces (top pair vs Rock 64–73%, second pair vs Rock 34–36%, two pair Q2 river 88%, ace-high river vs Maniac 7.6%) were the old model's own output, not bot-measured truth. Nine lab spots re-decide on the corrected range (top pair river vs Rock folds at 31.1% vs a 33% need; second pair turn/flop vs Rock folds at 22.7%/16.0%; air turn vs Maniac/LAG calls at 32.8%/30.1%; the nut flush draw vs the Rock calls quoting 33% realized). The leak tracker stops flagging three spots it flagged on the inflated prices (weak pair vs Maniac river, vs Rock big turn bet, vs LAG small turn bet — all below their flag lines on the corrected price). Two residuals stay open: the river estimator runs ~3 points high on the wet QJ7 board (the wet-board step / noise-smoothing ramp from v1.8.317), and the multi estimator overstates top pair multiway by ~4 points (it still prices the bettor on HU eq1). Lab is 230 spots, 0 failures, total exact EV loss 0.

## [1.8.323] — The generic betting-range price credits the bot's draw semi-bluffs

The generic betting estimators priced every ms < 0.55 holding at the bluff rate (bluff*0.22*0.55) — but the bot semi-bluffs a flush/straight draw at 0.25+aggression*0.35 (gutshot 0.12+aggression*0.2) and checks when the coin flip misses, so a draw's bet probability is exactly semiP. The Rock semi-bluffs draws 32% of the time while the model credited them at 0.2%. The fix mirrors the bot's rule in `estimateEquityVsBettingRangePostflop` and the postflop branch of `estimateEquityVsBettingRangeMulti` (the river estimators need no draw rule — a draw has no river — and the raise estimators keep their own raiseProb). Measured deltas (`hidden_files/generic-draw-probe.js`): Rock second pair 39.7% → 43.0%, Rock weak pair 11.9% → 17.0%, Maniac weak pair 28.3% → 30.7%, LAG weak pair 23.7% → 26.7% (still a fold — below the 28% margin line). Two lab spots re-decide to calls on the corrected range: the nut flush draw vs the Rock's half-pot turn bet (29% vs a 25% need) and vs the LAG's pot bet (34% vs 33%, a draw call with the zeroed draw margin); the v1.8.280 and v1.8.302 pins are updated with the new reasoning. Also measured and REVERTED in this run: the generic eq1 universe — the bot's-universe direction (Rock second pair -2.9 pts) flips v1.8.283's pinned Maniac weak-pair call, so the generic side keeps the hero-exclusive rem that 283 settled on exact enumeration; the universe question is entangled with the missing noise-smoothing ramp (v1.8.317), not a one-line fix. Lab is 230 spots, 0 failures.

## [1.8.322] — Postflop custom estimators use the bot's equity universe

The postflop custom estimators computed the villain's eq1 (equity vs one random opponent, the bet decision's input) from a pool that excluded hero's cards — but the bot's own eq (`estimateEquity` in `js/bots.js`) deals its opponents from the deck excluding only its own cards and the board, so the opponents CAN hold hero's cards. A probe (`hidden_files/eq1-universe-probe.js`) copying the estimator with a hero-inclusive `rem`: second pair 7x vs Alice's turn bet 23.4% → 21.5% (real-bot truth 21.5%, exact) and vs Amogh 48.5% → 46.7% (truth 46.8%). This closes the residual 2-point gap the v1.8.317 ramp item left behind the 319/320 gate fixes — the step model was not the (only) culprit; the eq1 universe was. The fix touches `estimateEquityVsBettingRangeCustomPostflop` and `estimateEquityVsBettingRangeCustomMulti` (whose rem excluded hero's cards only when nOpp === 1). River quotes are unchanged (the river custom estimator got the same fix in v1.8.315). The v1.8.320 band assertion moves to 20–23% (measured 21.5%). Lab is 230 spots, 0 failures.

## [1.8.321] — Tight-overbet folds quote the price with the size tell

A tight player's overbet used to fold with no numbers at all when the priced equity cleared the need — `pricedEscape` excludes overbets and `guardPriced` only fired when equity sat below need + 0.03, so top pair QJ vs the Rock's river overbet (priced 64% vs a 36% need) folded bare. The guard now also quotes the price on a tight-overbet fold, WITH the size tell: an overbet is a much stronger slice than his average bet, so the quoted figure overstates hero's chances. The advice is unchanged (still folds); only the explanation gains the math. This revisits the v1.8.312 pin deliberately: the price is never quoted bare against the advice — it is quoted with its caveat. The solver lab's quoted-vs-advice check gains the matching exception (`overbetCaveat`): a fold quoting above need passes when the message says the figure overstates hero's chances — the `bypass-overbet` spot (overpair KK vs the Rock's 2x turn overbet, quoting 76% vs a 40% need) exercises it. Lab is 230 spots, 0 failures.

## [1.8.320] — Alice's betting-range price credits her check gates

A `botDecide` decomposition probe (`hidden_files/alice-turn-probe.js`, runout-based eq1 — the Amogh turn probe's current-hand eq1 flaw is corrected here) on Qd7d2s5c: `alicePostflop` checks 65% of weak (ms < 0.40) high-eq hands and 40% of mid (0.40–0.52) high-eq hands before betting, but `customBetProb` credited every ms >= 0.52 OR eq1 >= 0.62 hand at p=1. The fix gates the Alice branch: ms >= 0.52 → 1, eq1 < 0.62 → 0, ms < 0.40 → 0.35, else 0.60 — mirroring the bot's three check lines. Second pair 7x vs Alice's turn bet: 31.1% shipped → ~24% (real-bot truth 21.5%); weak pair 9.6% → 8.9% (truth 8.9%, exact). Top pair QJ vs Alice's river bet still calls, now quoting 44% instead of ~64% (the old model stuffed her range with weak top pairs hero beats). New lab spot `secondpair-alice-turn-call`; the v1.8.290 code-pattern pin in `tests/coach-scenarios.js` is updated to the gated lines. Lab is 230 spots, 0 failures, total exact EV loss 0.

## [1.8.319] — Amogh's betting-range price credits the 35% draw check gate

A `botDecide` decomposition probe (`hidden_files/amogh-turn-probe.js`) on Qd7d2s5c: `amoghPostflop` checks 35% of draws with ms < 0.55 before the bet decision, but `customBetProb` credited draws at the full rate (p=1 when they want to bet, the full bluff rate otherwise). The fix applies the 0.65 factor to Amogh's draw probabilities in `js/equity.js` — `return (hasDraw && ms < 0.55) ? 0.65 : 1` for wants-to-bet draws, `bluffP * 0.65` for bluff draws — mirroring the bot's gate line-for-line. Effect is small on heads-up quotes (second pair 49.4% → 49.4%, weak pair 21.4% → 20.5% toward the 16.8% real-bot truth) and a point on the multiway wet quote (12% → 11% toward the ~7% truth; the pinned value in `tests/coach-advice.test.js` is updated with the new reasoning). The residual turn gap (coach still ~3 points above the real-bot truth) is the step-vs-noise ramp open item from v1.8.317, not the gate. New exact assertions on `customBetProb` in `tests/test.js` (verified to fail pre-fix: 1 → 0.65, 0.02475 → 0.0161); the fix is structured to preserve the v1.8.290 code-pattern pin in `tests/coach-scenarios.js`, which broke on the first restructure attempt. The probe's own model-variant figures are invalid (its `exactEq1` evaluated a 4-card board without runouts — see the header note in the probe file) and are not cited; the real-bot figures and the shipped-estimator quotes are valid. Lab stays 229 spots, 0 failures, total exact EV loss 0.

## [1.8.318] — Made-hand pricing extends off the river

Closes the off-river half of the F10 item (v1.8.314 was river-only). A probe (`hidden_files/probe-offriver-nut.js`) showed a Q-high flush on the turn vs Nathan's pot bet quoted the tier price and raised for value — but Nathan only bets monsters, so the flush is 27.8% vs his betting range and the raise folds his worse hands and gets called by better. Two changes in `js/app.js`: `madehand`/`nut` join the off-river betting-range branch (so the quote is the betting-range price), and the trapper guard computes `trapperBet` off the river too (via `estimateEquityVsBettingRangeCustomPostflop`), because the raise-for-value branch was gated only on the river and the guard never fired off it. After the fix the coach folds quoting 28% vs a 33% need ("You win about 28% against every hand V bets on the turn"). A nut flush on the turn vs a small bet still raises (the equity is genuinely high there — the probe's AsKs cell was already correct). The leak-tracker mirror branch gets the same off-river extension. New lab spot `madehand-flush-nathan-turn-potbet-fold`; new pattern pin in `tests/coach-scenarios.js` (section 109). Injection check: reverting the coach branch + trapper guard while keeping the tests fails `coach-advice` on exactly the 4 new off-river assertions. Lab is 229 spots, 0 failures, total exact EV loss 0.

## [1.8.317] — Multiway estimators price the bettor on multiway equity

The custom multiway estimator priced the bettor's decision on HU equity, but the bot decides on shared-runout equity vs every live opponent (`estimateEquity` with `Math.min(3, liveOpp)`). A `botDecide` decomposition probe (`hidden_files/amogh-multiway-probe.js`) measured Amogh's real multiway turn bet frequency: the coach read 22.8% dry / 21.8% wet for second pair against a ~3% / ~7% real-bot truth. The fix: `estimateEquityVsBettingRangeCustomMulti` now computes eq1 vs `nOpp = min(3, extraTiers.length + 1)` opponents on shared runouts (win only if the holding beats all of them, 0.5 on any tie — the bot's convention), uses the bot's equity universe (the eq1 pool no longer excludes hero's cards), and passes `isMulti` to `customBetProb` so Amogh's multiway bluff rate is 0.12, not 0.30. The universe and bluff changes apply only when nOpp > 1, so the multi([]) == HU identity test still holds. After the fix the coach reads 10.2% dry / 11.7% wet (real bot ~3-4% / ~7%; the residual is the step-vs-noise smoothing — the ramp open item). A second probe (`hidden_files/amogh-multiway-probe2.js`) shows the residual concentrates in near-line holdings (eq2 0.45–0.55 bet ~18–20% in the bot vs p=1 in the step model). A proper multiway-truth probe (`hidden_files/amogh-multiway-truth2-probe.js`, betting range + caller on shared runouts) validates the fix exactly: overpair KK vs Amogh + tier-3 caller 50.2% vs a 50.0% truth, weak pair 2-6 vs Amogh + random caller 7.8% vs 7.8%. The two v1.8.303 multiway Amogh pins moved for the right reason (their "truths" were the old model's own output) and their bands are updated in both `tests/coach-advice.test.js` (weak pair 5–11%, overpair 46–54%) and `tests/test.js` (weak pair 0.05–0.11, overpair 0.46–0.54). The generic multiway estimator is deliberately UNCHANGED: its crude p=1/bluffP step does not mirror the bot's semi-bluff rule (draws bet at 0.25+agg*0.35), so the same eq1 change over-corrected Rock top pair (28.9% vs a 37.1% real-bot truth) and Maniac weak pair (12.4% vs 31.4%) — the proper generic bot-rule model is a follow-up. Also in this release: the chip-conservation rebuy threshold moves 2 → 3 — 15 local runs measured 0–1 rebuys (mean 0.8, one run at 3) and CI saw 3 once, so the old line flaked ~1 in 8 runs; the per-hand conservation check is the primary guard and is unchanged. New lab spots `secondpair-amogh-multiway-turn-dry-fold`, `secondpair-amogh-multiway-turn-wet-fold`; new pattern pin in `tests/coach-scenarios.js` (section 108). Injection check: reverting the custom multi fix while keeping the tests fails `coach-advice` on exactly the 4 new multiway assertions. Lab is 228 spots, 0 failures, total exact EV loss 0.

## [1.8.316] — Lab gross check extended to the 32 plain HU facing spots

Structural backlog item, closed: the lab's gross check (seeded shared-runout recomputation, 10-pt same-model / 20-pt tier tolerance) now covers 132 spots, up from 100 — the 32 plain HU facing spots that lacked it (air/weak/second-pair/draw cells vs Rock, Maniac and LAG on flop/turn/river, plus the trapper small bet) now carry `grossCheck: true`. The lab ran 0 failures after the extension, so no gross pricing error hides in those cells: the seeded equities track the quoted prices within tolerance (draw-mediumbet-call 37.0% betting range vs a 32% quote, secondpair-vs-rock-turn-fold 38.2% vs 38%, weakpair-river-vs-rock-fold 5.7% vs 6%; the worst betting-range gap among the new spots is 5.0 points, inside the header's 5.4-point claim). The trapper small bet falls back to the tier model (86.7% vs an 81% quote, 5.7 points — its message quotes the 5,000-sim strong-range figure, not the betting-range price). Documented exceptions kept without the check: bypass-overbet, bypass-control, commit-call-nut-flush, narrowed-range, tourney-veto, and all facing-preflop spots (the check only fires on call/fold). New pattern pin in `tests/coach-scenarios.js` (section 107) floors the gross-checked count at 130. Lab is 226 spots, 0 failures, total exact EV loss 0.

## [1.8.315] — Amogh's betting-range price uses the bot's own equity universe

Closes the open Amogh decomposition item from v1.8.311. A `botDecide` decomposition probe (`hidden_files/amogh-decomp-probe.js`, log `hidden_files/amogh-decomp-probe.log`) measured Amogh's real river bet frequency over every holding on two second-pair river cells: the coach read 24.7% dry / 10.8% wet against a 20.2% / ~9% real-bot truth. The stage-2 probe (`hidden_files/amogh-decomp2-probe.js`, 64 reps, log `hidden_files/amogh-decomp2-probe.log`) isolated the whole gap to one cluster: pairs of 5s at ms 0.36, eq1 0.556, which the model credited at p=1 while the bot bets them only ~40% of the time — net model-minus-real mass 24.13 on holdings hero beats, 0.00 on holdings hero loses to. The cause is the equity universe, not the draw check (the 35% draw check moves the price 0.0 points on these cells): the bot's internal eq is computed over opponent hands that can hold hero's cards, so a pair of 5s reads 0.538 to the bot against its 0.54 line, while the hero-exclusive pool reads 0.556. The custom river estimator's inner eq1 loop now runs on the bot's universe (the outer loop still excludes hero's cards from the villain's holdings — the deck fact is unchanged). After the fix the coach reads 20.6% dry (real bot 20.2%) and 4.9% wet (real bot ~9% — the step function still over-corrects on the 3-flush board, where many near-line flush draws sit; the noise-smoothing ramp is a separate open item). Donald's cells are unchanged (28.9% / 34.3%, within 1 point of the real bot on both), and no advice flips: the dry second-pair spot still calls a 75 bet and folds a 200 bet. New lab spots `secondpair-amogh-dry-river-call`, `secondpair-amogh-dry-river-fold`, `secondpair-amogh-wet-river-fold`; new pattern pins in `tests/coach-scenarios.js` (section 106). Injection check: reverting the eq1 loop while keeping the tests fails `coach-advice` on the two new quote assertions. Open: the generic (non-custom) estimators still use the hero-exclusive eq1 universe — same shape, not yet measured; the postflop custom estimator's eq1 loop likewise. Lab is 226 spots, 0 failures, total exact EV loss 0.

## [1.8.314] — Made-hand river calls quote the betting-range price, not the tier price

Closes the F10 open item from v1.8.310: the coach priced made-hand and nut river calls from the tier pool even when the gate that decided the action used the betting-range price. The paired-board nut flush vs Nathan called quoting 87% (tier) while the trapper gate had priced it at 48.2% (betting range). `coachPostflop` now prices `madehand` and `nut` hands vs the betting range on the river (same estimators the one-pair classes already use), and the leak tracker mirrors the same price for its river weak-fold check, so the quote and the decision can never disagree again. The advice on the F10 spot is unchanged (call — 48% clears the 14% need) but the number the user reads is now the one the decision used. One advice flip follows from the honest price: Kevin's small-full-house river-trap control (half-pot turn call, Nathan shoves the river) now folds at 15% vs a 34% need instead of calling on the tier price — the half-pot turn call still does not narrow (the fold carries no veto language; the veto never fires there), the river shove itself is what narrows Nathan to monsters, exactly the v1.8.135 lesson for this hand shape. Also fixed in passing: the made-hand math line ran its clause straight into "The math says" with no space ("hands.The math says") — the clause now ends with a space. Injection checks: reverting the pricing while keeping the tests fails `coach-advice` on the three new F10 assertions and fails the river-trap suite on the updated v5 control. New pattern pins in `tests/coach-scenarios.js` (section 105). Lab stays 223 spots, 0 failures, total exact EV loss 0.

## [1.8.313] — Docs: this run's loop lessons land in AI-WORKFLOW.md

Docs-only release; no app, bot, or coach code changed. Six lesson entries from the 2026-11-24 daily run now ship in `docs/AI-WORKFLOW.md`: F10 shipped (supersedes the 2026-11-22 "NOT shipped" note), never run a heavy probe concurrently with the full suite, the lab's quoted-vs-advice check, a model's own output is not an independent truth (the Donald decomposition), a guard fold quotes the price only when the price supports the fold (supersedes the v1.8.305 note on the fourth raise spot), and docs lab-floor numbers move with the spot count. Lab stays 223 spots, 0 failures, total exact EV loss 0.

## [1.8.312] — A guard fold quotes the price when the price supports the fold

The fourth villain-raise spot (`river-2ndpair-vs-maniac-raise-fold`: second pair vs the Maniac's river raise) had no gross check — the coach folded on the river-bet heuristic with no equity figure in the message, so no price model applied. A probe (`hidden_files/guardfold-probe.js`) showed the coach *had* computed a price: the raise-range price is 0.0% (the Maniac only raises hands with equity over 0.74, and every one of those beats second pair — verified against the raise rule in `js/bots.js`), against a 25% need. The guard-fold message now quotes the computed price with the pot odds whenever a betting/raise-range price exists and supports the fold (equity at or below need + 0.03), reusing the math line's phrasing ("raises with on the river") so the lab's raise gross check can verify it. The spot gains `grossCheck: true` and passes quoting 0%. The guard clause deliberately does *not* quote when the price says call: the first attempt quoted unconditionally and the lab caught `bypass-overbet` — an overbet fold from the Rock quoting 76% against a 40% need, a deliberate override the price model distrusts — so the clause is gated on the price supporting the fold. Injection check: reverting the clause while keeping the gross check fails the lab on the raise spot (it falls back to the tier range at 63.2% on a fold). New pattern pins in `tests/coach-scenarios.js` (section 104). Open: a guard override that folds *against* its own price (the overbet case) still explains itself only with the heuristic sentence — a priced override explanation ("the raw price is X, but the overbet overrides it") is a separate UX decision. Lab stays 223 spots, 0 failures, total exact EV loss 0.

## [1.8.311] — Donald's betting-range model mirrors his real bet rule

v1.8.290 left a known deliberate gap: Donald's second-pair price read 23% against a smoothed 27% truth, blamed on "step vs noisy-eq smoothing" — the advice was the same either way, so it shipped. A decomposition probe (`hidden_files/donald-decomp-probe.js`, log `hidden_files/donald-decomp-probe2.log`) measured the real bot with `botDecide` on two second-pair river cells and found the gap was not smoothing at all: the coach read 17.0% on a wet board against a ~28-29% real-bot truth, and 29.1% on a dry board against ~34-35%. Three fidelity errors in the Donald branch of `customBetProb`: the 70% wet-board overbet was credited on the river, but the bot's overbet branch is gated on `street !== 'river'`; the generic fall-through bet every holding whose equity cleared the line, but the bot needs ms ≥ 0.55 for a certain bet, bets mid hands only 45% + aggression×25%, and bluffs at bluff×(0.22 + bluff×0.25); and draws got no second semi-bluff chance after a missed 65% draw bluff (the bot semi-bluffs them again at 0.25 + aggression×0.35, gutshots at 0.12 + aggression×0.2). The branch now mirrors the bot's rule, including the 0.55 street factor on the bluff rate off the river. After the fix the coach reads 28.9% wet and 34.3% dry, inside the real bot's noise band on both cells (the residual sub-point gap is the bot's own Monte Carlo equity noise, not a model error). One advice flip: second pair vs Donald on the wet river calls now (29% vs a 17% need). New lab spots `secondpair-donald-wet-river-call` and `secondpair-donald-dry-river-call`; the two multiway Donald turn prices move with the same correction (top pair 49%→43%, second pair 37%→32% — the old "truth" was the pre-fix model's own output, not an independent measurement), and their bands in `tests/test.js` and `tests/coach-advice.test.js` move with them. Injection check: reverting the branch while keeping the spots fails the lab on the wet-river call. New pattern pins in `tests/coach-scenarios.js` (section 103); the v1.8.290 pin is updated for the river-only overbet. Open: the Amogh branch has the same shape (a simplified generic fall-through) and has not had the same botDecide decomposition — the same probe technique applies. Lab is 223 spots, 0 failures, total exact EV loss 0.

## [1.8.310] — F10: the trapper gate is priced vs the betting range, not the tier pool

F10 (open since the 2026-11-22 deep review): the trapper gate priced hero's equity from the tier pool, and re-pricing it from the betting range was deferred "until a cell is found where the re-pricing changes a verdict for the better." That cell is now found and measured. Nathan bets the river only when his made strength clears 0.78 (small 0.3×-pot bet 75% of the time), and when hero raises he calls with ~100% of that betting range (his call test runs equity vs random hands, and a flush's random-opponent equity is ~0.9). An EV probe (`hidden_files/f10-ev-probe.js`, log `hidden_files/f10-ev-probe2.log`) measured the raise vs call edge on a three-flush board (river, pot 600, Nathan bets 150, coach raises to 450): nut flush +300, second-nut +150, third-nut +21, fourth-nut −86, top set −300 — the coach was raising the last two for value. With Nathan calling ~100%, the raise breaks even at exactly half the betting-range equity, so the gate now uses the betting-range price with a 0.50 line when the estimator has a price (the 0.90 tier line stays only as the null fallback, e.g. trips on Q725 where nothing clears the 0.78 bar). The generic made-hand value raise has the same guard, and the leak tracker mirrors it (no missed-value leak when the coach now calls). The paired-board nut flush (betting-range equity 48.2%, raise lost 11) flips to a call too, even though the tier price reads 87% — the 0.50 line is derived, not fitted to the pins. New lab spots: `trapper-flushboard-topset-fold`, `trapper-flushboard-4thnut-call`, `trapper-flushboard-3rdnut-raise`, and `madehand-flush-trapper-raise` renamed to `madehand-flush-trapper-call`. Injection check: reverting the gate while keeping the spots fails the lab on exactly the three flipped cells. New pattern pins in `tests/coach-scenarios.js` (section 102); sections 62 and 73 updated for the new gate shape. Open: made-hand/nut river calls still quote the tier price in the message (the 87% on the paired-board call), not the betting-range price — the gate is priced correctly, the quote is not. Lab is 221 spots, 0 failures, total exact EV loss 0.

## [1.8.309] — The lab checks the quoted equity against the advice it supports

The solver lab printed the coach-implied equity on every facing spot as "Monte Carlo, reported only" — a call quoting below its own need, or a fold quoting above it, passed silently. A probe (`hidden_files/consistency-probe.js`, log `hidden_files/consistency-probe.log`) drove all 97 quoting facing spots through the real coach and found 0 contradictions, with 1 point of headroom on both sides (closest fold quotes 20% vs an 18% need — multiway second pair vs the LAG 4-way — closest call 31% vs 30% — nut flush draw vs the LAG on the turn, where the draw call margin is 0). The lab now fails a facing spot whose quoted figure contradicts its advice (call below the need; fold above the need plus the coach's own 0.03 call margin), and the note reads "(quoted-vs-advice checked)". The figures are deterministic (seeded estimators since v1.8.286), so the 1-point headroom cannot flake on noise — it trips only when a coach change moves a cell across its own line. Negative control: margin 0.00 fails the lab on exactly the closest fold. New pattern pins in `tests/coach-scenarios.js` (section 101). Lab stays 218 spots, 0 failures, total exact EV loss 0.

## [1.8.308] — The lab gross check prices the made range for air spots

The gross check had no model for the three spots where the coach prices ace-high against the made hands a villain bets: they fell back to the tier range, which prices ace-high at 45.9% — four times its true 10.7% — and fails the fold spot outright (45.9% against a 39% line). A probe (`hidden_files/air-gross-probe.js`, log `hidden_files/air-gross-probe.log`) showed the coach quotes 11% on all three Nathan spots from the made-range model (seeded, 2,000 sims), and the tier figure is vacuous on the two calls. New `madeGrossEq` in `tests/solver-lab.js` recomputes with `estimateEquityVsMadeRange` when the coach's message names the air clause ("With no pair, you only win when he is bluffing"), and the made-range model joins the 10-point tolerance line alongside the betting-range and raise-range models. The three spots gain `grossCheck: true`; the coach tracks the made-range figure within 0.3 points on all three. The pair-plus model is not wired: no lab spot currently hits the made price through a pair-plus hand (every pair-plus spot is priced by the betting range instead). Injection check: reverting the wiring while keeping the gross checks fails the lab on the fold spot (tier 45.9% vs 19% need). New pattern pins in `tests/coach-scenarios.js` (section 100); the section 97 tolerance pin is updated for the third model on the 10-point line. Lab stays 218 spots, 0 failures, total exact EV loss 0.

## [1.8.307] — Test: widen the winner-highlight play-out guard for slow CI runners

The v1.8.306 tests CI run failed on one assertion — "in-flight hand played out before rigged scenarios" in `tests/winner-highlight-test.js` — while the identical tree passed the full suite locally. This is the known timing flake from v1.8.297: the play-out loop's 250-iteration guard (25 seconds of 100ms sleeps) expired before the timer-driven hand finished on the loaded CI runner. The guard is widened to 500 iterations; the assertion is unchanged (the hand must still play out before the rigged scenarios run). No app, bot, or coach code changed. Lab stays 218 spots, 0 failures, total exact EV loss 0.

## [1.8.306] — Docs: this run's loop lessons land in AI-WORKFLOW.md

Docs-only release; no app, bot, or coach code changed. The four lesson entries from the 2026-11-23 daily run now ship in `docs/AI-WORKFLOW.md`: the gross-check model arc (v1.8.301–305 — the lab's gross check now uses the coach's own price model on every facing spot, including the injection-layering note that a wrong need can mask a wrong model), archetype params come from the archetype objects (v1.8.303), the hand-reversal brace trap (v1.8.303), and the chip-conservation rebuy-threshold flake (v1.8.305). Lab stays 218 spots, 0 failures, total exact EV loss 0.

## [1.8.305] — The lab gross check prices the raise range for villain raises

The gross check had no model for the four spots where the villain raises hero's bet: they fell back to the tier range, and the need formula was wrong for them too (it counted the full raise as the amount to call and left hero's own bet out of the pot, overstating the need as 38% instead of 25%). A probe (`hidden_files/raise-gross-probe.js`, log `hidden_files/raise-gross-probe.log`) recomputed all four villain-raise spots under the raise-range model: the coach's own price tracks the raise-range gross figure within 0.4 points on the three spots whose message names the raise-range price (second pair vs the LAG on the flop 19.6%, top pair vs the LAG on the turn 59.2%, top pair vs the Maniac on the river 51.2% exact), while the tier figure fails the flop fold outright (56.0% against a 45% line) and runs 16–33 points loose on the two calls. New `raiseGrossEq` in `tests/solver-lab.js` uses the raise-range estimators (seeded postflop, exact river) with the villain's aggression/bluff/stubborn and his need when he raised, read from the spot's timeline the same way the coach computes it, and falls back to the betting-range or tier model when the message names no raise price (custom bettors and narrowed spots are excluded, mirroring the coach — the coach does not price a custom bettor's raise with the raise-range model). The gross-check need now counts only the extra chips to call a raise (bet minus hero's own bet) with the pot including hero's bet; the formula is unchanged for ordinary facing spots (heroBet is 0 there). Three villain-raise spots gain `grossCheck: true` with the matching `expectWord`; the fourth (second pair vs the Maniac on the river) keeps no gross check — the coach folds it on the river-bet heuristic with no equity figure, so no price model applies (noted as open, like the tourney-veto and air-betting-range-fold spots). New pattern pins in `tests/coach-scenarios.js` (section 99), plus the section-97 tolerance pin now names the raise-range model on the 10-point line. Injection note: reverting the raise model alone (keeping the corrected need) fails the flop spot (tier 56.0% vs 25% need); reverting the need too masks it — the old 38% need put the flop spot 2 points inside the tier line, which is how the wrong need hid the wrong model. Lab stays 218 spots, 0 failures, total exact EV loss 0.

## [1.8.304] — The lab gross check prices custom betting ranges too

v1.8.302 gave the lab's gross check the generic betting-range model, but custom villains still fell back to the tier-range model — the wrong range for a betting-range price, and wrong enough to fail outright on three heads-up spots. A probe (`hidden_files/custom-gross-all-probe.js`, log `hidden_files/custom-gross-all-probe.log`) recomputed all 15 custom facing spots under the custom betting-range model: the coach's own price tracks the custom gross figure within 0.5 points everywhere, while the tier figure fails the 20-point line on three spots (two pair vs Alice's river bet: tier 0.0% against a 25% need on a call; two pair vs Nathan's river bet: tier 68.1% on a fold; two pair vs Amogh's pot bet: tier 69.5% on a fold) and runs 30–46 points loose on three more. `bettingGrossEq` in `tests/solver-lab.js` now uses the custom estimators for Alice, Amogh, Donald, and Nathan (heads-up custom postflop/river, multiway custom shared-runout with the same caller-ahead tier pools) and falls back to the tier model when the custom estimator returns null (empty range, river multiway). Six heads-up custom spots gain `grossCheck: true` with the matching `expectWord`, so the lab now gross-checks 10 custom spots under the right model; the remaining five custom facing spots keep the tier model because the coach's message there names no betting-range price (trapper/air spots) or the spot is narrowed (tourney veto) — noted as open, not forced. New pattern pins in `tests/coach-scenarios.js` (section 98); verified to fail without the fix (lab: the same 3 tier-model failures; scenarios: the custom-branch assertion). Lab stays 218 spots, 0 failures, total exact EV loss 0.

## [1.8.303] — Custom bettors get the multiway betting-range price too

v1.8.301 gave generic bettors a multiway betting-range price, but custom bettors (Alice, Amogh, Donald, Nathan) still used the tier-pool price in the multiway dilution branch — the same ~13-point error in the other direction. A probe re-derived the truth against the custom betting-range model (bettor sampled from his custom pBet rule, other opponents from tier pools, shared runouts): weak pair vs Amogh with a player behind quoted 27% against a 14% truth (a losing call at a 25% need), top pair vs Donald with a caller ahead quoted 39% against 49.1%, overpair vs Amogh with a caller ahead quoted 72% against 60.1%, and second pair vs Donald with a player behind quoted 30% against 37.2%. New `estimateEquityVsBettingRangeCustomMulti` in `js/equity.js` mirrors the custom postflop estimator's stage 1 (100-sim eq1, the villain's own `customBetProb` rule) with the generic multiway stage 2 (extra opponents from tier pools, shared runout, hero must beat all; 6,000 accepted samples); with no extra opponents it returns exactly the custom heads-up estimator, and it returns null on the river (no custom river multiway model yet — the coach keeps the tier price there) and whenever the custom betting range is empty on the board (Nathan's monster-only range has no holding above 0.78 on Q725, so Nathan spots keep the tier price — a pre-existing modelling quirk, not a bug). The coach uses it for custom bettors in the multiway dilution branch (narrowed-by-call spots keep the tier-3 price), with the same blocker-credit, threshold-zeroing, river-prior, and priced-escape rules as the generic price and the eqSource naming the 6,000-sample size; the leak tracker mirrors it for bad-chase and weak-fold. One decision flips: weak pair vs Amogh's turn bet multiway folds now (quote 14% vs a 25% need). Quotes now track the truth within 0.3 points on all 8 probe spots. New tests: 8 estimator assertions in `tests/test.js` (including the exact heads-up identity for Alice and Nathan, determinism, and the river null), 4 quote bands + 1 leak-mirror test in `tests/coach-advice.test.js`, 4 lab spots (214 → 218); every new test was verified to fail without the fix (lab: 4 failures; coach-advice: 5 failures; unit: missing-function crash). The unit-test bands use the real archetype parameters read from the archetype objects (Alice 0.35/0, Donald 0.45/0.5, Amogh 1.0/0.15, Nathan 0.05/0.02) — an earlier draft used guessed values and was corrected before running. Lab stays 0 failures, total exact EV loss 0.

## [1.8.302] — The lab gross check prices the betting range, not the tier range

The solver lab's gross check compared the coach's action against a seeded equity vs the villain's opening tier range — the wrong range for a betting-range price. The tier figure runs 10–20 points above the coach's price on folds (weak pair vs the Rock on the flop: tier 38.9% vs a 20% betting-range price; nut flush draw vs the LAG on the turn: tier 56.8% vs 35.7%), so the 20-point tolerance was both too loose where it mattered and nearly a false positive where it didn't (the gutshot fold sat 0.7 points from the line). A probe (`hidden_files/gross-model-probe.js`, log `hidden_files/gross-model-probe.log`) recomputed all 35 gross-checked facing spots under the betting-range model: the coach's own price tracks the betting-range gross figure within 5.4 points everywhere, and no spot fails a 10-point tolerance. New `bettingGrossEq` in `tests/solver-lab.js` recomputes the gross equity with the same betting-range model the coach uses (heads-up postflop/river estimators, multiway shared-runout estimator with the caller-ahead tier pools) whenever the coach's message names the betting-range price, for generic villains on non-narrowed facing spots; everything else keeps the tier model. The tolerance is 10 points on the betting-range model, 20 on the tier model, and the lab line names which model produced the figure. New lab spot `draw-nutfd-lag-potbet-fold` (213 → 214): the nut flush draw folds to a pot bet from the LAG at a 33% need — the tier gross equity is 56.8% against a 53% line, so the old model fails it, while the betting-range gross equity is 35.7% against a 43% line, so the new model passes it; verified by running the pre-302 lab with only the spot added (1 failure, the gross EV failure). The `coach-scenarios.js` pattern pins for the new helper and tolerance were verified to fail on the pre-302 lab (2 failures). Lab stays 0 failures, total exact EV loss 0.

## [1.8.301] — F8: multiway marginal pairs are priced vs the bettor's betting range, not the tier pool

The multiway facing-bet price modelled the bettor as a tier pool, which is much wider than the range he actually bets — so marginal pairs were over-priced by up to ~11 points whenever the bettor's tier pool was wide (a Maniac's tier 6) or his betting range was narrow (the Rock on the river). A probe re-derived the audit's ~9-point figure against a betting-range truth (bettor sampled from the pBet model, other opponents from tier pools, shared runouts; heads-up control matches the app's estimator within 1 point on every spot): weak pair vs the Maniac multiway quoted 41% against a 31% truth, second pair vs the Rock on the river with a caller ahead quoted 14% against a 3% truth, while ordinary turn spots were only ~1.5 points off. New `estimateEquityVsBettingRangeMulti` in `js/equity.js` prices the bettor from the betting-range model (river: exact eq1; flop/turn: 400-sim eq1, same as the heads-up estimator) and the other opponents from their tier pools on shared runouts; with no extra opponents it returns exactly the heads-up estimator. The coach uses it for generic bettors in the multiway dilution branch (narrowed-by-call spots keep the tier-3 price so the narrowing survives; custom bettors keep the tier price pending a custom multiway variant), with the betting-range eqSource text, the threshold/range-adjust zeroing, the river prior, and the priced escape all following the price, and the blocker credit not re-applied (same rule as v1.8.295). The leak tracker mirrors it for bad-chase and weak-fold. One decision flips: second pair vs the LAG 4-way with a caller ahead folds now (quote 20% vs a 21% bar; it was a knife-edge losing call at 21% vs a 20% bar). Quotes now track the truth within 0.6 points on all 8 probe spots. New tests: 7 estimator assertions in `tests/test.js` (including the exact heads-up identity), 3 quote bands + 1 leak-mirror test in `tests/coach-advice.test.js`, 3 lab spots (210 → 213); every new test was verified to fail on the v1.8.300 tree (lab: 3 failures; coach-advice: 4 failures; unit: missing-function crash). Two `coach-scenarios.js` code-pattern pins are updated to the new code (the priced-escape and threshold-zeroing patterns now name `multiBetPriced`; the bypass-overbet spot still folds and the wide-range discount rule is unchanged). The multiway message now names the true sim size — "simulated 24,000×" (the new estimator's accepted shared-runout samples) instead of the old tier sim's "5,000×" — and the `coach-river-trap-test.js` pin follows it. Lab stays 0 failures, total exact EV loss 0.

## [1.8.300] — Fixes: history replay buttons never rendered; bot top-up ignored the rebuys switch

Two live-play bugs from the Phase 4 10-feature sweep, both with regression tests verified to fail without the fix. (1) History replay buttons never rendered: `onHandEnd` nulled `handRec` before `recordHand` read it, so `recId` was always null and the Stats history rows never got their ▶ Replay hand button (the replayer itself worked via the Hands screen and leak cards, which look records up by hand number). The fix captures `handRec.id` into `endedRecId` before nulling. (2) Cash-game bot top-up minted chips with rebuys off: any bot under half stack was topped back to the full buy-in at the next hand, unconditionally — measured +516 and +1,544 phantom chips over 10-hand loops — even with "bot rebuys" unchecked. The top-up is now gated on `cfg.botRebuys !== false`, like the bust-out rebuy branch; default play is unchanged. New suites: `tests/chip-conservation-test.js` (10-hand loop, exact conservation with rebuys off) and `tests/history-replay-test.js` (Stats history row → replayer → step → back); suite count 42 → 44 in README, ROADMAP, ARCHITECTURE, TESTING.md, and AI-WORKFLOW.md. No solver-lab spot: neither fix involves a coach diagnostic hand. Lab stays 210 spots, 0 failures.

## [1.8.299] — Docs: five deep-review research lessons land in AI-WORKFLOW.md

The five verbatim lesson entries from the 2026-11-22 deep review now ship in `docs/AI-WORKFLOW.md`: the generator-evaluator split (a fresh-context verification pass runs the deterministic gates before push.py and may not edit code), held-out composition spots (one per behaviour change, 5–10 held-out spots run only by the verification pass; blessed expectation changes named in the CHANGELOG), Thinking-in-Bets before reverting verified work (5-line bet block in the run log, then measure; ASK instead of reverting when green evidence does not reproduce), parallelism is read-only only (one iteration, one version, one push), and flake quarantine (re-margin to >=5 sigma or quarantine within the next iteration; never delete a test to get green). Docs-only release; no app, bot, or coach code changed. Lab stays 210 spots, 0 failures.

## [1.8.298] — Docs: Release B lessons recorded (flake + fetch lag)

Two lessons from the 1.8.297 release, recorded in `docs/AI-WORKFLOW.md` so the next session inherits them: the winner-highlight play-out assertion is a timing flake (failed once in the full-suite run, passed twice on the identical tree standalone — re-run the suite, do not chase the code), and the live version.txt fetch lags the deploy by 30+ minutes (the pages-build success is the deploy confirmation; the fetch is a crawl cache). Still open: the five deep-review AI-WORKFLOW lesson entries await the coordinator's verbatim text. Lab stays 210 spots, 0 failures.

## [1.8.297] — Refinement/docs: dead exports out, stale floors fixed, numbers pinned

Five genuinely dead exports deleted after a repo-wide grep for call sites (zero in `js/`, `tests/`, `index.html`, and docs): `compareHands`, `catOf`, `CATEGORY_NAMES` from `js/evaluator.js`, and `cardsName`, `sortCardsDesc` from `js/cards.js`. They still exist in `worker/dist/relay-bundle.js` — that bundle regenerates at its next build and is not hand-edited — and in the `hidden_files/revert-*`/`tip-check` snapshots, which are history and left alone. The README's "Lint gates every change" was false: CI runs only `npm ci` + `npm test` (no `lint` script, no ESLint config; ESLint runs only in the daily loop's Phase 0). It now says exactly that. Stale floors corrected wherever they appear (history entries excepted): solver lab 180+ → 210+ in README, ARCHITECTURE, and the CHANGELOG highlights; versions 250+ → 300+ in ROADMAP (CHANGELOG holds 310 entries including this one). The solver-lab honesty note was duplicated in the lab header and `docs/TESTING.md`; TESTING.md is now a pointer to the lab header, the one canonical copy. `tests/docs-freshness-test.js` now pins the three floors that rotted: the lab floor equals `SPOTS.length` (210), the CHANGELOG entry count (310) is at or above the ROADMAP floor (300), and the README badge number matches the assertion floor in the body (6000), plus the 12,021-assertion differential clause. New README section "How this repo is built with AI agents" states the four hiring signals with verified numbers (42 suites, ~16,800 measured assertions, 210 lab spots, 310 releases, 4 incidents, ~20-minute suite). Judgment call, recorded: the rank-2 console test hooks (`testScenario`, `enableDebug` in `js/app.js`) are kept — they are the documented in-browser coach-debug path, and deleting them would remove the only way to drive the coach by hand in a live page. Open: the five deep-review AI-WORKFLOW lesson entries are NOT in this release — their verbatim text was not available to this session, and the brief forbids paraphrasing them; pending the coordinator supplying the quoted text. Lab stays 210 spots, 0 failures; livetest LIVE 10-HAND LOOP OK.

## [1.8.296] — Fresh-eyes polish: honest numbers, capped coach reads, in-game room code

Eight small fixes from the fresh-eyes review, no behavior changes beyond the ones named. README badge said `tests-4000+ passing` while the body said 6,000+ assertions: measured from this run's per-suite finals the suite is ~16.9k assertions (12,021 of them one seeded evaluator-differential sweep), so the badge goes to 6000+ and the body now names the 12,021-assertion differential explicitly. The Bots subtitle promised "Build your own…" while the builder is `display:none` unless `?flags=customBots`, and Stats promised heads-up sessions while heads-up is flag-gated — both subtitles now say so in one line each; the builder stays gated (Kevin's product decision). The feedback modal's empty-title submit was a silent no-op; it now shows inline "Add a short title first." The push/fold feedback called Q6s "Marginal (weak suited, weak broadways)" — Q6s is not a broadway hand; both feedback branches now use a short tier name ("Your Q6s is in the Marginal tier (tier 5)"). The coach's first-decision Table reads listed all 7 live opponents (a real verdict ran 728 chars); it now caps at the 3 most relevant — the bettor/raiser first, then the biggest stacks — with a "+N more at the table" line, and the villain's exploit line still renders separately, so no decision-relevant fact is lost (measured on the fixture: 377 → 320 chars). The mobile CSS had 24 top-level `max-width: 900px` blocks with competing duplicates (`#screen-table` padding-bottom 140px vs 200px, `.hero-bar` bottom 0 vs `var(--m-tabbar)`, duplicated `.controls`/`.ctl`); they are now one block with the losers removed and zero geometry-value changes — proven by a cascade simulator over 10,762 element/property/viewport combos with 0 diffs (hidden_files/css-cascade-check.js). Two things the merge surfaced and deliberately left alone: a 900px block nested inside the 640px block (brand/topbar/nav-btn) is effectively 640px-scoped — un-nesting it would hide the brand up to 900px wide — and the kept 200px padding-bottom is itself dead (a later `padding: 0.5rem` shorthand kills it). Copy: ROADMAP's "app.js is over 2,500 lines" is now "over 3,400 lines" (measured 3,484); the Learn glossary said push/fold under ~13bb while the coach and README use 12bb — 12bb everywhere now; the four tournament-only bots (Pro, Nit, Bully, Gambler) carry a "Tournament only" tag on their cards. The online room code vanished once the game started; the in-game top bar now shows a tap-to-copy "Room ABC123" chip. Regression coverage, all injection-checked: push/fold tier wording (4 of 5 new assertions fail with the fix reverted), feedback error (component), reads cap (2 fail reverted; 377 → 320 chars measured), room-code chip (2 fail reverted), CSS dedupe invariants in docs-freshness (plus a fixed mobile-scoped assertion and the ARCHITECTURE component count 300 → 312). Lab stays 210 spots, 0 failures; livetest LIVE 10-HAND LOOP OK; unit 1069 this run (1060 baseline + 5 new assertions; the soak count varies run to run), component 300 → 312, coach-advice 297 → 305 assertions.

## [1.8.295] — The blocker credit double-counted on betting-range prices

The coach computed the blocker credit for bluff-catch hands and added it to the tier price — then the betting-range price replaced the tier price wholesale, and the credit was added again to the new price. But the betting-range price already excludes hero's cards from the villain's pool, so the second credit was pure inflation: every betting-range quote for a bluff-catch hand read 4 points too high. The audit found 18 river cells where the inflated quote crossed the break-even need; driving all 18 through the real coach, 10 of them called a losing call (second pair 5x vs the Maniac quoted 30% against a 26% need) and the other 8 quoted 4 points too high while folding. The fix gates the second credit on the price source: it applies only when the price came from a tier or made pool, never when it came from a betting or raise range. After the fix all 18 cells fold, and every quote the coach prints matches the exact betting-range price (13 of 18 quote a number; the other 5 take the big-bet fold path, which quotes none). Lab stays 210 spots, 0 failures; coach-advice grows 295 to 297 assertions; coach-scenarios stays 315.

## [1.8.294] — Seeded tier prices were up to 5 points off truth

The audit measured the seeded tier-range prices against 20,000-sim truth: top pair QJ on the Q72 flop read 55.1% against 59.9%, second pair 7x on the Q72 turn 60.6% against 56.6% — up to 5 points of seed-locked Monte Carlo error at 500 sims, and the error is locked in by the seed, so the coach quoted the wrong number on the same hand every time. Two changes: the river tier price is exact enumeration now (`estimateEquityVsRangePostflop` delegates to the exact counter on five-card boards, so the KK9 two-pair river cell lands at 56.0% and the overpair river cell at 82.6%, both within 0.2 points of truth), and the off-river call sites move from 500 to 5,000 sims in the coach and the leak tracker. 2,000 was measured first and fell short — the turn cell read 59.1%, still 2.5 points off — while 5,000 pins both cells within ~1 point (59.1% and 57.7%) and all eight audit cells within 2. The coach's quoted source line follows the computation: 'simulated 5,000×' off the river, 'counted exactly' on it (multiway stays simulated — exact multiway enumeration is combinatorially out of reach). Lab stays 210 spots, 0 failures; coach-advice stays 295 assertions; coach-scenarios stays 315.

## [1.8.293] — The 772 turn price was 4.4 points low

The betting-range estimator's eq1 stage ran 100 sims per holding, and holdings near the Rock's bet line (0.576) flipped between p=1 and p=0 on noise — bottom two pair on the 772 turn priced at 42.7% against a 47.2% exact truth (two-seed step truth 47.1/47.3 from the audit probe). Raising the eq1 sims to 400 closes it to 47.0%, 0.2 points off truth — but the second stage's 6,000-sample noise (±0.65 points) still flipped three knife-edge coach spots the wrong way: weak pair vs the Maniac folded at 27.8% against a 28.6% truth and a 28% call line, and two nut-flush-draw folds vs the Rock called at 30.2–30.5% raw against 29.8–29.9% truths and a 30% line. Raising the second-stage samples to 24,000 halves that noise at no extra runtime (~1.3s/call — the eq1 stage dominates) and lands every measured cell within 0.5 points of truth with all three decisions correct (772: 46.7%, weak pair 28.3%, nut draws 29.9%). Smoothing the bet line was measured and rejected: it lands at 43.2% against its own 44.7% smoothed truth, still 4.0 points from the step truth the estimator is defined to match. The test band narrows to 45–49% around the pinned cards' own truth, and the comment is corrected: the old 48.3% was probe35's different suits, not these cards. The same fix moves the LAG cell 58.2→59.7% (truth 59.5), the KK9 turn 51.3→53.5%, and leaves the gutshots in band (27.2/30.3%) and the weak-pair Maniac audit cell at 28.6% (truth 28.5). One trap in the edit: the eq1 divisor was a hardcoded `wins / 100`, so raising only the loop bound inflated eq1 up to 4.0 and the estimator read 70.7% — the divisor moves to 400 with the loop. A second trap: `&` in a sed replacement expands to the matched text, which corrupted the second-stage line until repaired by hand — never sed a line containing `&` in the replacement. Also in this release: the Alice defense bar is re-measured after the v1.8.292 retune shifted the continuation rate from ~182.6 to ~164.5 (16 runs, sigma ~6.5, min 154); the 160 bar sat ~0.7σ below the mean and flaked on the baseline (159/200), so it moves to 135 (~mean − 4.5σ), still decisive if the facingBig bug returns. And the Amogh facing-open shove bar is re-measured: the true rate is 54.3% over 600 spots (per-60 sigma ~6.4pts), so the old >0.40 bar sat ~2.2σ below the mean and flaked once in 7 runs (24/60); it moves to >0.30 (~3.8σ below the mean), still decisive if the shove branch dies. Lab stays 210 spots, 0 failures; coach-advice stays 295 assertions; coach-scenarios stays 315.

## [1.8.292] — Bots play like people instead of calling everything

Re-applies v1.8.209, lost in the v1.8.214 emergency rollback to v1.8.208. Fresh-measured Nov 22 the loose bots played 100.0% of hands first-in (lag, station, maniac, amogh, nathan, bully, gambler all 100%), the maniac raised 93.8% first-in, and the LAG called 72o vs a 7x raise — nobody folded anything, so no bot was readable and no fold was ever rewarded. The retune mixes every decision instead of widening a threshold: first-in opens are probabilistic at the marginal tier (top-tier hands open 30–55% of the time), limps are priced by tier, position and limpers, facing a raise the cheap-call branches are capped by price (pairs only under 30% need, speculative hands only with stack depth and position, 3-bets scaled down by tier), and postflop the bet line splits by made strength and draws (monsters bet, mid-strength bets 45–70% of the time, draws semi-bluff 25–60% of the time, air bluffs at the old rate) with jittered sizing and a 25% weak no-draw fold when the price is right. Measured first-in over 2000 random hands per bot: lag 100→42.9%, station 100→50.1%, maniac 100→69.3% (PFR 93.8→64.7%), amogh 100→33.6%, nathan 100→48.1%, bully 100→34.0%, gambler 100→50.0%; the ordering is rock 8.0 < shark 27.5 < lag 42.9 < station 50.1 < maniac 69.3. The retune keeps Kevin's standing rule (2026-10-15): bots fold more after the flop with nothing into big raises, and even the station folds absolute nothing into a big raise — fold-realism passes 20/20 runs. Amogh's profile text now says he "sometimes" shoves tier-1 hands (55% shove, otherwise a standard raise). Test recalibrations that ship with it: bot-identity-test bands first-in VPIP per archetype (new regression test — 16 failures on the pre-retune tree), fold-realism station-air moves to N=200 with a 4.9σ bar, swimkev-iso facing-iso moves to N=400 with a 90–185 continue band, and the v1.8.211 top-pair bar (>=29) and v1.8.210 Rohan aggression bar (10%) are re-applied — both were also lost in the rollback and the old bars flaked at ~20% and ~2σ respectively under the retuned bots. One observed flake, kept on record: swimkev-iso failed once in 26 runs on the small N=40 iso leg (18/40 big raises vs a ~75% true rate) then passed 25 straight; the band is the original 209 band.

## [1.8.291] — An uncalled refund is not a second win

Re-applies v1.8.210, lost in the v1.8.214 emergency rollback to v1.8.208. At hand end the banner built its winner list as the union over ALL winners entries including uncalled take-backs, so a short all-in winning the main pot while the hero's overbet came back uncalled read as two winners taking the whole pot ("Alice & You take 700"). The banner now filters uncalled entries out of the displayed winner list (with a fallback to all entries if that empties it, so a pure by-fold win still names its winner) and quotes the contested pot sum, not the whole pot. The same filter feeds the gold seat rings, so the refunded hero gets no ring. The engine fix from the original 210 is also re-applied: the refund branch shadowed the pot index with the player index, so a refund from pot 1 was reported as pot 0. Regression coverage: a deterministic engine test (hero QQ bets 600, short villain AA all-in 100 wins the only contested pot of 200, hero's 500 returns uncalled; stacks 900/200) plus a jsdom banner test driving two rigged real-engine handEnds through the real event pump — Alice takes 200 alone, then Alice & Bob take 700 with the hero's 300 back uncalled. Injection-checked: 7 of the 9 banner assertions fail with the app fix reverted (the banner reads "Alice & You take 700" / "Alice & Bob & You take 1,000"), and the potIndex assertion fails with the engine fix reverted. Test note: the rigged scenarios run last in winner-highlight-test.js — the sweep leaves a hand in flight and the pump waits on the hero, and a rigged handEnd leaves a stale Next-hand button that would trick the sweep into dealing mid-hand.

## [1.8.290] — Custom villains are priced vs their own betting rule

The coach priced Alice, Amogh, Donald and Nathan — four of the fourteen bots, the friend-named ones — against the preflop open tier, not the range they actually bet. Two pair 94 on KK9 vs Alice's river bet folded quoting 0% when the truth is ~54%; the same hand vs Nathan called quoting 54% when the truth is ~0%; top pair vs Alice folded quoting 22% against a ~64% truth. Two new pricers in js/equity.js model each villain's own bet rule — Alice bets any pair-plus or a strong draw, Nathan only bets monsters, Amogh bets the narrow line with draw-only bluffs and checks mid-strength pairs 70% off the river, Donald adds a 65% draw bluff and a 70% wet-board overbet to the generic line — exact on the river, seeded Monte Carlo off it. The coach and the leak tracker both use them when the villain bets, which also fixes the F5 contradiction (the tracker flagged a fold as weak and the call as a bad chase on the same hand). A custom villain's raise still falls back to the tier price: the generic raise rule does not model Alice's monster shoves or Amogh's tier-1 shoves. One known gap, kept deliberately: the pricers use the codebase's step rule where the bot's equity is noisy, so Donald's second-pair price reads 23% against a smoothed 27% truth — the advice (a marginal fold) is the same either way. Lab grows 206 to 210 spots, 0 failures; coach-advice moves 289 to 295, coach-scenarios 308 to 315.

## [1.8.289] — Facing a raise is priced vs the raise range

The coach priced a raise as if it were a bet. A raise range is far stronger — the bot raises only with equity over need+margin and over 0.74, plus a small bluff-raise mass — so second pair on the river vs the Maniac's raise was called quoting ~37% when the truth is ~0%, and second pair on the flop vs the LAG's raise was called quoting ~57% when the truth is ~17-20%. The two calls lose ~398 and ~128 chips. Two new pricers in js/equity.js mirror the betting-range ones: an exact river enumerator and a seeded postflop sampler, both built on the bot's own raise rule (value raise agg*0.55, bluff raise bluff*0.16, the no-draw fold check). The coach reads the raise from the timeline — the villain's last action is a raise, and the villain's own need comes from hero's bet before it — and uses the raise price in the coach, the leak tracker's bad-chase and weak-fold branches, and the message copy ("raises with", not "bets"). The raise price applies only when the villain is deep (SPR 2.5+); below that the bot shoves monsters, a range the pricer does not model. Lab grows 202 to 206 spots, 0 failures — it had zero postflop raise-facing spots before; coach-advice moves 284 to 289, coach-scenarios 302 to 308.

## [1.8.288] — Big-bet guards stand down when the priced equity clears need

Two pinned folds were forfeiting hundreds of chips. Top pair KQ vs Alice's 1.5x turn overbet folded behind the tightBigBet guard, but Alice's sizing is a coin flip between 0.3-0.5x and 1.2-2.0x, independent of hand strength — exact enumeration over her turn betting range puts KQ at ~75%, not the ~13% the v1.8.263 tier-1 preflop proxy claimed. And top pair QJ vs the Rock's pot bet on the river folded behind riverBigValue after a turn bet kept the lone-river rescue from firing, but the betting-range price is 64% vs a 33% need and the double-barrel truth is 57%. The fix has two parts: Alice is exempt from the size-based guard, and a new equity escape stands either guard down when a betting-range price clears need by 10 points — scoped to betting-range prices only (a tier price vs a trapper would wrongly escape) and never on an overbet over 1.2x, which is outside every bot's normal sizing and only reachable as a shove, so the bypass-overbet spot still folds. Lab stays 202 spots, 0 failures (two folds re-decided to calls); coach-advice stays 284 assertions; coach-scenarios moves 300 to 302.

## [1.8.287] — Air is priced vs the betting range too

The last class still on the wrong pool: air was priced against the uniform made pool, which is exactly wrong on a paired board — the board pair makes every holding "made", so KQ-high on 7-7-2-5-9 was quoted 37% against a 7.7% betting-range truth and the coach called a 200 bet it wins ~8% of the time (AJ-high on 8-8-3-K-5 vs the Rock: 50% quoted, 0.6% true). Air now gets the betting-range price like every other class, in the coach (river and postflop, generic bettors) and in the leak tracker (bad-chase and weak-fold mirrors), and the air message names the bluff-catching truth instead of the weaker-pairs line. The fix also corrects a stale "truth": the v1.8.265 flop figures (ace-high ~15%) were the made-pool price, not the betting-range truth — independent enumeration puts ace-high at ~40% vs the Maniac and ~36% vs the LAG on the flop, and a sequential-EV simulation (call the flop, face a half-pot turn bet, fold unimproved) says calling wins ~111 chips vs the Maniac and ~29 vs the LAG at a 30% price, so the two flop air folds are re-decided to calls; the turn stays a fold (truth ~23% vs a 25% need) and the turn bad-chase flag goes quiet for the same reason (23% is a marginal spot, not a clear chase under the need - 0.12 bar). Lab moves 199 to 202 spots (two paired-board river folds plus the QQT trips control at 96%), 0 failures; coach-advice moves 282 to 284 assertions; coach-scenarios stays 300 (four pattern assertions updated to the new price).

## [1.8.286] — Every Monte Carlo equity the coach quotes is seeded

The last unseeded coach path closes: the five tier-priced estimators (`estimateEquityVsRangePostflop`, `estimateEquityVsRanges`, `estimateEquityVsRange`, `estimateEquityVsBoardClass`, `estimateEquityVsMadePairPlus`) are now seeded from their inputs, so the same hand always quotes the same percentage. Probe41 measured the wobble before the change — the same input returned 67.0–75.4% across 20 runs of top pair vs the LAG — and 0.0 points of spread after, on all five probe cases, with the seeded values landing near the old medians (90.0, 74.8, 35.8, 95.8, 87.2). No test band broke: the 2.5σ margins from v1.8.277 absorbed the shift. The sixth estimator, `estimateEquity`, is seeded only when the caller passes an explicit seed (new `cardSeed` helper; the coach's unknown-villain fallback and the leak tracker pass it) — seeding it internally broke the fold-realism suite, because Station repeats one hand 40 times and the seeded value collapsed its decision to a single fold below its call threshold. Bots need stochastic equity (their behavior is a distribution over repeated identical spots); the coach needs deterministic equity (one quoted number per hand). Same function, different callers, different needs. Lab stays 199 spots, 0 failures; test.js gains determinism assertions for all three seeded paths; coach-scenarios stays 300.

## [1.8.285] — One seeded RNG everywhere, no glibc LCG

The last open item from v1.8.281 closes: the solver lab's `seededGrossEq` and the evaluator differential test both ran their own copies of the glibc LCG (`seed * 1103515245 + 12345`), the same family v1.8.279 proved corrupts seeds in the betting-range estimator. Both now draw from the shared mulberry32 `seededRnd`, exported from equity.js — one implementation, seeded per spot name in the lab and from the fixed 424242 in the evaluator test. The lab's 71 gross-check figures move at most 5.3 points (two spots over 5, both far from their 20-point failure thresholds) and the lab stays 199 spots, 0 failures; the evaluator differential still passes all 12021 assertions. The golden-value test pins `seededRnd(424242)`'s first draw, and coach-scenarios asserts the LCG literal is gone from both files. No glibc LCG remains in js/ or tests/.

## [1.8.284] — The river betting-range eq1 pool excludes hero's cards too

Same flaw class as v1.8.283, in the river estimator: `estimateEquityVsBettingRange` classified each holding's betting probability from its equity against a random opponent hand, but that opponent pool included hands holding hero's cards — impossible hands that are often strong on the board (a 9♥ in the opponent's hand pairs the board 9) and depressed eq1. Probe40 measured 10 river spots × 3 villain profiles before and after the one-line fix: most values move under 3 points, but two-pair hands vs the Rock move up to 14 (KK9 41.0% → 54.6%, 772 5.9% → 12.9%). No coach decision flips — the 772 river spots still fold, KK9 still calls — but the quoted percentages are now the corrected exact figures, so the three coach-advice bands that pinned the old quotes move (772: 0–12% → 7–19%, KK9: 34–48% → 48–61%) and the leak-tracker comments record the new exact values. The 772 bad-chase flag now sits on a 0.1-point margin (12.9% vs a 13% line) — exact and deterministic, not noise, but noted. Lab stays 199 spots, 0 failures; coach-advice stays 282.

## [1.8.283] — The betting-range eq1 pool no longer contains hero's cards

The 772 two-pair turn knife-edge is closed, and its diagnosis was wrong: it was not Monte Carlo noise in the 100-sim bet-line classification but a systematic flaw — `estimateEquityVsBettingRangePostflop` drew the random opponent hand for each holding's eq1 from a deck that still contained hero's cards, so the opponent pool was enriched with strong hands holding hero's card (a 5♦ in the opponent's hand pairs the board 5) and eq1 was depressed across the board. Probe34's hard-line truth at 3000 sims (30.2%) and the ramp variant (48–50%) disagreed; probe35's exact enumeration put the truth at 48.3% and probe36/37 isolated the gap to the eq1 stage, not the sampling stage. The fix is one line: the eq1 runout deck now excludes hero's hole cards. The estimator moves 35.9% → 45.9% on the 772 spot (truth 48.3%), and the gutshot-vs-LAG seed check stays in band at 30.1%. One lab spot flips on the corrected math and is re-decided with evidence: weak pair vs the Maniac's medium turn bet now calls — exact truth 28.3% vs a 25% need, clearing the 3-point margin — while the LAG sibling stays a fold at exactly 25.0%. The probe30 draw grid is unchanged in substance: still 4 flips over 54 cells, all within 1.4 points of the line. Lab stays 199 spots, 0 failures; test.js gains the 772 regression assertion; coach-advice stays 282.

## [1.8.282] — The trapper gate uses exact river equity, not a Monte Carlo coin flip

The `madehand-flush-trapper-raise` lab spot flaked on the `adjEq >= 0.90` gate: the Monte Carlo tier equity for the ace-high flush on the paired board sits at 0.842–0.912 across runs (median 0.866), so the gate flipped ~1 run in 20 and the verdict message flipped with it. Probe33 measured the exact figure — 66/76 = 0.8684 against the tier-3 pool, below the gate — and the fix adds `estimateEquityVsRangePostflopExact` (full enumeration of the tier pool on the river, null before it) and prices the trapper gate from it in both the coach and the leak-tracker's mirror, using the same tier the Monte Carlo priced. The verdict is now deterministic: the flush spot always takes the generic value-raise to 400 (the lab pins that message), while top set vs the same trapper prices at exactly 1.0 and still takes the trapper-value line to 450. Lab unchanged at 199 spots, 0 failures; coach-advice moves 278 to 282 assertions; coach-scenarios moves 296 to 297.

## [1.8.281] — Preflop raise sizes are pinned in the lab and verdicts state amounts

The lab's raise-size check only ran on facing-raise spots, so the 4-bet amount (and every other preflop raise size) was unasserted — the audit flagged `3bet-rock-qq-raise` as expecting only 'raise'. Probe32 measured all 15 facing-preflop raise spots 3 reps each: 11 are stable and now pinned (4-bet to 207, open-raise to 300, iso raises to 40/50/60), and the check is extended to facing-preflop spots gated on `expectRaiseTo`. The 4 unpinned spots stay unpinned for real reasons: one quotes a range (25–30), two are all-in shoves whose messages carry no "to ~" size, and one varies by the preflop Monte Carlo equity bucket. A negative control (207 → 208) fails the lab with "expected raise to 208, got 207", proving the check runs. Also in this release: the bare-multiple audit is closed — set-mine lessons, the 3-bet rule lesson, the reshove-fold verdict, the commit-call verdict and the missed-value / semi-bluff leak lessons all now state the amounts in chips (the commit-call lab spot's expectWord moves to the new text); and the dead `drainEvents()` method is removed from the engine (zero call sites). Lab unchanged at 199 spots, 0 failures; coach-advice moves 277 to 278 assertions; coach-scenarios moves 288 to 296.

## [1.8.280] — Draws are priced vs the betting range off the river too

Probe28 measured 54 draw cells and the tier price overshoots the betting-range truth by 9–19 points vs loose villains, plus a flat +10 implied-odds credit — the coach over-called draws in 18 cells (23 flip events), worst a gutshot vs the Maniac quoted 53% against a 29% truth. The fix wires draw, draw-weak and draw-strong to `estimateEquityVsBettingRangePostflop` under the same gates the made hands use (heads-up, generic bettor, not diluted or narrowed), and prices the realized equity — 5 points under the raw figure, since a draw that misses has to fold to the next bet. The +0.03 call margin is zeroed for betting-range-priced draws (the discount already is their margin; stacking the two folded hands the truth calls). The leak tracker mirrors it for bad-chase and weak-fold. Probe30 re-runs the whole grid against the probe28 truth: 23 flips become 4, all within 1.4 points of the decision line (the OESD vs the Rock at 3/4-pot is the one known marginal miss — truthAdj 30.1% vs a 30% need, the coach folds at 29%). The lab spot that pinned the old call (nut flush draw vs the Rock 3/4-pot turn bet) is re-decided to a fold and renamed; the 8♦6♦ spot that looked mispriced stands — probe31 shows 8♦6♦ is a combo draw (flush + double-gutshot to the 9/4) with a 36.9% truth, not a plain flush draw. Lab moves 195 to 199 spots, 0 failures; coach-advice moves 270 to 277 assertions; coach-scenarios moves 283 to 288.

## [1.8.279] — The betting-range estimator's seeded stream no longer corrupts cells

Probe28 found the blocker before the draws extension: `estimateEquityVsBettingRangePostflop` runs on a glibc-style LCG whose stream is seed-corrupted on some cells — a gutshot vs the LAG on a wet QJ7 flop returned 12.8% against a 28.4% truth, while the same math under other seeds returns 26.7–29.6%. A 9-variant suit sweep showed 1 in 9 seeds corrupted (the other 8 within 3 points), so the pair pricing shipped in v1.8.274/275/277 carried the same latent exposure on cells the probes never sampled. The fix replaces the LCG with mulberry32 (a `seededRnd` helper in js/equity.js), applied to the betting-range estimator and to the multiway made-pool estimator, which used the same LCG; the seed derivation is unchanged, so every call stays deterministic. After the fix the gutshot cell reads 27.6% (truth 28.4), all 9 sweep variants land 27.3–29.6%, and the probe22 one-pair grid re-validates with worst gap 3.2 (was 3.0). Two new assertions in tests/test.js pin the gutshot cell and a suit variant to 22–34% — the old code fails the band on the bug cell. Lab unchanged at 195 spots, 0 failures; coach-advice unchanged at 270 assertions (all seven pair bands hold under the new stream). This unblocks the draws extension (probe28), which needs a trustworthy estimator before it can be wired.

## [1.8.278] — Trips and two pair are priced vs the betting range on the river too

Probe28 measured the river, where the tier price is off by up to 60 points: bottom two pair on a paired 772 river vs the Rock quoted 39% against a 5.9% exact truth (and the coach called both sizes), while KK9 two pair vs the Rock quoted 8% against a 41% truth (and the coach folded). The fix extends the exact `estimateEquityVsBettingRange` river branch to trips and two pair, under the same gates the one-pair classes use; the leak tracker mirrors it for bad-chase and weak-fold on the river too. The coach is now uniform: every made hand from weak pair up is priced against what the villain actually bets, on every street. Lab moves 192 to 195 spots, 0 failures; coach-advice moves 262 to 270 assertions. The KK9 probe hero in the first run was a full house (KQ on KK9+4), not two pair — the probe was re-run with a true two-pair hero (9+4); handClass wins over probe labels.

## [1.8.277] — Trips and two pair are priced vs the betting range off the river

Probe25 measured only the dry Q72 board, where the tier price is within 5 points of the betting-range truth — probe27 measured wet and paired boards and the tier price is off by up to 12.6 points: a set vs the Rock on wet QJ7 quoted 76% against an 89% truth, and bottom two pair on a paired 772 turn quoted 34% (the tier price minus the paired-board RIO debit) against a 44–46% truth. The fix extends `estimateEquityVsBettingRangePostflop` to trips and two pair off the river, under the same gates the one-pair classes use (heads-up, generic bettor, not diluted or narrowed); the leak tracker mirrors it for bad-chase and weak-fold, off the river only — the river stays tier-priced until it is measured. The estimator lands within ~3 points of the truth on 65 of 66 cells; the one miss (772 two-pair turn vs the Rock: estimator 36% vs truth 44–46%) is a knife-edge in the estimator's 100-sim bet-line classification and is pinned as a lab spot with advice only, not a number. Lab moves 189 to 192 spots, 0 failures; coach-advice moves 258 to 262 assertions. Three coach-scenarios pattern tests move to the new condition shapes (the invariant — the classes are covered — is unchanged). Also in this release: the docs floors catch up (solver lab 100+ → 180+ pinned spots; 4,000+ → 6,000+ assertions in TESTING.md and AI-WORKFLOW.md).

## [1.8.276] — The "raise the nuts" lesson states the amount

Small wording fix, closing the last sub-part of a 2026-11-08 backlog item: the leak tracker's "Didn't raise the nuts" lesson said "raise to about 3× their bet" with no amount, while the spot line directly above it had the number. The lesson now reads "raise to about 800 (4× their bet)". A regression test pins the lesson format (raise to about N (M× their bet)) on a top-trips call vs the LAG. This version is wording-only and does not count toward the daily five. Also in this release: the loop lessons log records the v1.8.273–275 work, the probe19b veto re-confirmation, and the second sighting of the test-fixture hoisting trap.

## [1.8.275] — Every one-pair hand is priced vs the betting range off the river

v1.8.274 priced weak pair against the betting range; the other one-pair hands still used the tier range, and a probe21 audit showed the tier price was off by up to 14 points where it matters — it quoted top pair vs the Rock at 53% on the flop against a heads-up truth of 67%, and second pair vs the Maniac on the turn at 67% against a truth of 56%. The advice was still right at realistic bet sizes (the overbet guard and the threshold absorbed the error), but the headline number the user reads was wrong by double digits. The fix extends `estimateEquityVsBettingRangePostflop` to top pair, overpair and second pair off the river (same gates as weak pair: heads-up, generic bettor, not diluted or narrowed), and the leak tracker mirrors it for bad-chase and weak-fold. Probe22 validated the estimator on all three classes first: worst gap 3.0 points against the heads-up truth, every other gap under 2.8. The river already priced all four classes this way (v1.8.270), so the coach is now uniform: every one-pair hand, every street, priced against what the villain actually bets. The lab's `archetype-range` spot had to be re-worded — its hero is second pair, so its equity line now reads "bets on the turn" instead of the tier range's "kinds of hands", which is the same claim made more precisely. Lab moves 185 to 189 spots, 0 failures; coach-advice moves 252 to 257 assertions; coach-scenarios moves 280 to 283.

## [1.8.274] — Weak pair is priced vs the betting range off the river

The last known open pricing item is closed. The pair-plus pool priced a pair of 2s at 18–21% on flop and turn, but the heads-up truth (probe12) is 42%/38%/19% on the flop and 26%/22%/10% on the turn vs Maniac/LAG/Rock — the pool is uniform over made hands, while heads-up the villain bets worse pairs and air too, so the coach folded medium bets it should have called. A new `estimateEquityVsBettingRangePostflop` in js/equity.js prices weak pair the way the river estimator does — apply the bot's own bet rule (equity vs one random opponent, made strength, bluff rate) to every holding, then weight hero's equity by how often each holding bets — with runouts sampled on shared boards. It runs on the v1.8.273 fast evaluator (seeded, deterministic; 100 sims per holding for the bet line, 6,000 joint draws) and lands within ~3 points of the heads-up truth on all six street × villain combinations (probe18), at ~300–440ms a call — no slower than the pair-plus call it replaces. The coach uses it for weak pair heads-up vs generic bettors off the river, and the leak tracker mirrors it for bad-chase and weak-fold. Two things the lab caught along the way: the range threshold was discounting 6 points for a "wide" range on top of a price that already IS the betting range, so the coach called with 22% against a 25% need vs the Rock — the discount is now zeroed whenever the price is a betting-range price, river or earlier — and the four v1.8.266 lab spots were re-decided (the flop folds were the four-player truth; heads-up they call). Lab moves 180 to 185 spots, 0 failures; coach-advice moves 248 to 252 assertions; coach-scenarios moves 276 to 280.

## [1.8.273] — A fast 7-card evaluator, ~84× quicker, bit-exact

The slow evaluator was the bottleneck behind every open pricing problem: `evaluate7` enumerates all 21 five-card subsets with sorting and string-keyed objects, ~148µs a call, which is why the flop/turn betting-range estimator in probe16 cost 43–64s a call and weak pair stayed unpriced. A new direct `evaluate7Fast` in js/evaluator.js counts ranks and suits once, finds straights from a rank bitmask, and composes the best hand from the counts — ~1.8µs a call, same score encoding, same category and kicker conventions. It is pinned, not trusted: tests/evaluator-fast-test.js diffs it against `evaluate7` on 8,000 seeded random 7-card hands, 2,000 each of 5- and 6-card hands, and 20 targeted edge cases (royal and wheel straight flushes, quads, two-trips full houses, six-suited flushes) — 12,021 assertions, 0 mismatches, all 9 categories covered. The game still uses `evaluate7` for showdowns; the fast path is for estimators only. Lab unchanged at 180 spots, 0 failures; the chain grows 41 to 42 suites.

## [1.8.272] — Second pair is priced on the tier range off the river

The flop/turn audit against the heads-up truth (probe12) flags second pair everywhere: the coach folded 7x to a medium bet on flop and turn at 15-24% (pair-plus pool) when the heads-up truth is 34-58% vs Maniac/LAG/Rock. The pair-plus pool is uniform over made hands, but heads-up the villain bets worse pairs and air too — and a made pair realizes most of its raw equity, unlike air. The fix is minimal and measured (probe14): off the river, second pair keeps the tier-range price it already had (66%/55%/39% on the flop, 68%/56%/38% on the turn vs Maniac/LAG/Rock — within 12 points of the truth, same advice at every realistic need), and the pair-plus pool now applies to second pair only on the river as the fallback when the analytic price is unavailable. The leak tracker mirrors it. Weak pair is NOT changed here: the tier price overshoots it badly (up to +28 points on the turn vs Rock), so it keeps the pair-plus pool pending a proper betting-range estimator — the flop weak-pair gap (truth 42%/38% vs a 18-21% price) is a known open item. The v1.8.267 "true 15-28%" and the v1.8.265/266 flop/turn "true" figures were the four-player truth and are superseded by probe12. Lab moves 179 to 180 spots (four second-pair folds become calls, plus a Rock big-bet turn fold), 0 failures; coach-advice moves 245 to 248 assertions; coach-scenarios moves 273 to 276.

## [1.8.271] — The leak tracker mirrors the betting-range price

v1.8.270 fixed the coach's river price but left the leak tracker on the old pools, so it contradicted the coach: it flagged a correct call of the Maniac's 200 with second pair as a bad chase (pair-plus pool: ~3% vs a 33% need) and a correct fold of second pair to the Rock's 50 as a weak fold (tier pool: ~38% vs a 25% need). detectLeak now prices both checks against the same analytic betting range as the coach on the river heads-up for one-pair hands vs generic-rule villains — bad-chase uses it instead of the pair-plus pool, weak-fold uses it instead of the tier-range eq, with the same generic-bettor gate and the pool prices kept as the fallback off the river, multiway, or for custom-rule villains. Air keeps the uniform made pool in both places. The two flipped tests are corrected with the same justification as v1.8.270 (the pools are uniform over hands, not weighted by what he bets). Lab unchanged at 179 spots, 0 failures; coach-advice holds 245 assertions; coach-scenarios moves 270 to 273.

## [1.8.270] — River one-pair hands are priced vs the villain's actual betting range

The open top-pair/overpair problem from v1.8.269 is closed — and the numbers behind it were wrong. Probe 7 measured the river "truth" with a four-player table, so the bot's bet line ran on equity vs three random opponents; but the coach spots are heads-up, where the bot's equity is vs one random opponent and every villain bets far wider (Rock bets 16.8% of holdings four-handed, 40.9% heads-up). The heads-up truth on Q-7-2-5-9: top pair QJ wins 76%/74%/64% vs Maniac/LAG/Rock (not 46%/34%/7%), overpair KK 79%/77%/70% (not 55%/47%/22%), second pair 38%/30%/6% (not 16%/9%/1%). Four of the seven "flags" were false flags from the mismatch; the real heads-up audit has 12 flags, all missed-continues. New `estimateEquityVsBettingRange` in js/equity.js prices a river one-pair hand by applying the bot's own bet rule (bet if equity vs one random opponent beats 0.62 − aggression×0.22 + 0.04 or madeStrength > 0.74, else bluff at bluff×0.22 when madeStrength < 0.55) to every holding, exactly enumerated — it reproduces the heads-up truth to 0.1% on all 18 hero × villain combinations at ~180ms per call. The big-bet vetoes stand down only for a lone river bet whose priced equity clears need (a turn bet before the river bet keeps the veto), and the +0.03 river prior is zeroed for priced spots since the under-bluffing is already in the price. The v1.8.264 veto is corrected, not just overridden: its "~18%" came from a 22-holding sample that omitted the worse-pair mass — value-only enumeration still gives QJ 74% vs the Maniac. The price applies only to generic-rule villains (Alice/Amogh/Donald/Nathan have custom river logic; Rohan/Station never raise). The leak tracker mirror and the flop/turn audit are the next iterations — the flop/turn truth has the same four-player flaw. Lab moves 177 to 179 spots, 0 failures; coach-advice moves 238 to 245 assertions; coach-scenarios moves 265 to 270.

## [1.8.269] — Weak pair is priced vs the pair-plus pool too

handClass only knows top, second and bottom pair, so a middle pair like 7s on a Q-9-7 river is 'weakpair' — and the uniform made pool priced it at ~40%, because it beats every 2x/5x pair in the pool, pairs the villain never bets on the river. Weak pair now uses the same pair-plus pool as second pair (only air still uses the uniform made pool), in the coach and in the leak tracker's bad-chase mirror. A river audit (72 spots against exact enumeration) goes from 12 flags to 7, with all five weak-pair bad-continues gone; the seven left are top pair and overpair on the river, a different pricing problem. Lab moves 173 to 177 spots, 0 failures; coach-advice moves 233 to 238 assertions; coach-scenarios moves 263 to 265.

## [1.8.268] — The leak tracker prices bad-chase calls the way the coach does

The coach folds air and weak pair at medium bets, but the leak tracker priced the same calls against the tier pool (ace-high at ~40%) and stayed silent — the post-hand review disagreed with the advice. The tracker now prices bad-chase calls for air, weak pair and second pair against the same made hands the coach uses (pair-plus pool for second pair), heads-up only and not when the villain called big earlier. The −0.12 clear-mistake bar is unchanged, and the weak-fold check keeps the tier equity, so no real weak-fold flag is lost. Lab stays 173 spots, 0 failures; coach-advice moves 231 to 233 assertions; coach-scenarios moves 261 to 263.

## [1.8.267] — Second pair is priced vs the made hands at least as good as it

The uniform made pool is bottom-pair heavy — the villain bets weak pairs only 1–6% of the time — so it priced second pair at 42–49% against true 15–28%, and the coach called medium bets with it. Second pair now uses a pair-plus pool: made hands whose pair is at least as good as the hero pair. A full-enumeration audit prices second pair at 22% on the flop and 16% on the turn against the Maniac and LAG betting ranges, right on the truth (25–28% flop, 15–19% turn), and the coach-vs-truth audit goes from 9 flags to 0 across 96 spots. The same audit caught a stale lab spot: second pair 8-7 vs the Rock's pot-sized flop bet wins only 19.5% at a 33% price, so the spot now expects a fold. Lab moves 169 to 173 spots, 0 failures; coach-advice moves 226 to 231 assertions; coach-scenarios moves 257 to 261.

## [1.8.266] — Weak pair is priced vs the made hands he bets too

The tier pool priced a pair of 2s at 36–50% against true 11–23%, so the coach called medium bets with it on every street. A full-enumeration audit (probe 3: 96 spots against the true equities of the villains' actual betting ranges) found 21 bad calls — all weak or second pair — and the made range prices weak pair at 12–19%, right on the truth. Weak pair now uses the same made-range price air got in v1.8.265 (2,000 sims), and the bluffy marginal call no longer fires for it, since its equity is already priced against the betting range. Second pair is not in this fix: the uniform made pool still overstates it by 14–31 points (it is bottom-pair heavy — the villain bets weak pairs only 1–6% of the time), so it needs a different pool; that is the next iteration. Four new lab spots pin the weak-pair folds and a control pins the second-pair small-bet call. Lab moves 164 to 169 spots, 0 failures; coach-advice moves 220 to 226 assertions; coach-scenarios moves 254 to 257.

## [1.8.265] — Air is priced vs the made hands he bets, not the bluff rate

The coach called ace-high against medium bets on every street, quoting 35–55% equity — but that price came from a blend that weighted the villain's air pool by his bluff parameter (the Maniac's 0.55), as if more than half his bets were bluffs. A betting range is mostly made hands: full enumeration of all 1,081 villain holdings shows the Maniac bets air 9.1%/3.2%/1.9% of his bets on flop/turn/river and the LAG 4.7%/1.5%/1.4%, and true equity for ace-high vs the betting range is ~26%/13%/2% (Maniac) and ~23%/11%/2% (LAG). Calling the river bet loses ~185 chips. The blend is deleted: air is now priced against the made range alone at 2,000 sims, the `estimateEquityVsAirRange` helper is gone, and the bluffy marginal-call branch excludes air so the bluff credit can't double-count. Six new lab spots pin ace-high folds vs medium bets on all three streets against both villains, with coach-advice tests and a scenarios pattern test. Lab moves 158 to 164 spots, 0 failures; coach-advice moves 213 to 220 assertions; coach-scenarios moves 250 to 254.

## [1.8.264] — A big river bet folds one pair or less from any villain

The coach called third pair (76) and top pair (QJ) against the Maniac's 0.75x river bet, quoting 41-46% equity vs a tier-6 pool at a 30% price — but the Maniac's river betting range is value-heavy, not wide: he bets large 100% with made hands and ~0% with air on the river (air bets 3-7%, never large), and the LAG, Amogh, Station and Rock bluff air 0-4% there. Frequency-weighted exact equity vs the Maniac's large-bet range is 0.0% for third pair and ~18% for top pair. A new guard folds one pair or less to a river bet of 0.7x pot or more from any villain (the old tight-player guard only covered tight villains, and its 'large' bucket starts above 0.8x, missing the Maniac's standard 0.74x bet). Overpair and better are untouched, and the tight-player overbet rule is unchanged. Two new lab spots pin the folds, with coach-advice tests and a scenarios pattern test. Lab moves 156 to 158 spots, 0 failures; coach-advice moves 211 to 213 assertions; coach-scenarios moves 246 to 250. Note: the lab flaked once on this tree (madehand-flush-trapper-raise raised to 300 instead of 400) and passed on re-run — the trapperValue gate sits on a Monte Carlo adjEq threshold (≥0.90) that wobbles for the nut flush on a paired board, a pre-existing flake class from v1.8.243, not this change.

## [1.8.263] — Alice is a wide overbettor, and the guard exemption is scoped to overpair+

The tightBigBet guard folded overpair and top pair to any overbet from a tight player — but Alice overbets wide: on the turn she overbets AA 56%, sets ~52%, two pair ~50% and KQ 39%, and her profile already says she sometimes bets bigger than the pot. She now carries `wideOverbet: true` (the flag Donald already had), so the guard lifts for her. The lift is scoped, not broad: a broad exemption flipped top pair KQ to a call at 70% coach-implied equity, but an exact enumeration over all 44 river cards, frequency-weighted over Alice's tier-1 overbet range, puts KQ at ~13% vs a 37.5% price — calling loses ~392 chips — while overpair AA is ~64% (calling wins ~421). So the exemption lifts only for hands that beat her overbet range (overpair, trips, two pair, made hand); one pair or less still folds to the guard. The coach's "strong range" sim overstates one pair here because its tier pool includes hands Alice never bets (JJ, TT, AT, AJ all bet 0% on this board). Two new lab spots pin both sides (overpair calls, top pair folds), with coach-advice tests and a scenarios pattern test for the scoped exemption. Lab moves 154 to 156 spots, 0 failures; coach-advice moves 209 to 211 assertions; coach-scenarios moves 242 to 246.

## [1.8.262] — No more semi-bluff raises into a bet

The coach raised a flush draw to 3× a bet because the villain "folds a lot" — but the bots never fold a betting range to a raise: top pair and second pair fold 0/200 for all seven villains, and a paired sim (N=2000 shared river cards, hero 8s6s flush draw vs Rock's 300-into-500 turn bet, raise to 900 vs call 300) loses 385 chips/hand vs Rock's top pair and 478 vs a Maniac's. The draw-raise branch is deleted and draws leave the small-bet raise list, so draws now call or fold on equity (the nut flush draw calls Rock's medium bet at ~50% vs a 25% price). The leading semi-bluff — betting a draw when checked to — is a different spot and is unchanged, as is the leak tracker's leading-only 'Missed semi-bluff' flag. The lab spots that pinned the 900 raise now pin calls (draw-mediumbet-call, draw-mediumbet-short-call); coach-advice keeps the range-note pin by using a set of Queens that raises, with a new draw-call test; the scenarios pattern tests for the branch (§4, §63, §72, §73) now assert its removal. Also in this release: an ESLint regression fixed — a redeclared `var limp3` in coach-advice.test.js. Lab stays 154 spots, 0 failures; coach-advice moves 208 to 209 assertions; coach-scenarios 242 assertions, 0 failed.

## [1.8.261] — Leak tracker second-pair flag mirrors the coach's full bet condition

The coach bets second pair whenever it is in position, a scare card fell, or the villain is very foldy or very sticky — but the tracker only flagged the sticky-villain case (foldy < 0.25), so it stayed silent while the coach bet second pair in position vs a LAG on every street. The flag now uses the coach's exact disjunction (in position, scare card, foldy > 0.5, foldy < 0.25; multiway already excluded by the one-opponent check), and its explanation is now the coach's own lesson. The three existing LAG no-flag tests had the wrong premise baked in ("coach checks there too") — they now expect the flag in position, with new out-of-position controls (button 1, where the coach checks vs a LAG: foldy 0.40 fires neither foldy disjunct) that must not flag. The v1.8.229 pattern test that pinned the old foldy-only condition was updated, and the lab gained the coach side of the mirror: three in-position second-pair-vs-LAG bet spots (river/turn/flop, 250) alongside the existing out-of-position check controls. Lab moves 151 to 154 spots, 0 failures; coach-advice moves 205 to 208 assertions.

## [1.8.260] — Trips that are the effective nuts count as the nuts

The coach called with trip 7s on 7-2-5 facing a half-pot LAG bet at 97% equity — a slow-play that gives away value on every street. `handClass` mapped all trips to 'trips', so the nut-raise branch never fired. A new `isTripsNuts` check returns 'nut' when the trips rank is the board's top rank on an unpaired board with no 3-flush and no three board ranks inside a 5-rank window (ace counts low, so A-2-3 is straight-possible): then no higher set, flush, straight or full house can beat the hand. The nut-raise branch (3× vs the LAG → 750), the commit-call branch, the river-veto carve-out and the tracker's nut-call flag all follow automatically, since they key on the same class. One probe label was wrong and is corrected here, not carried forward: the probe's "trips-nuts-turn" board 7-2-5-9 is NOT the nuts — a set of 9s and a 6-8 straight both beat trip 7s — so the turn raise spot uses trip Kings on K-9-2-5 instead, and 7-2-5-9 ships as a call control. Six new lab spots (flop/turn raises to 750; controls: low trips, 3-flush board, straight board, 7-2-5-9) and coach-advice tests pin it, including two tracker-mirror tests (calling trip 7s on 7-2-5 flags "Didn't raise the nuts"; calling trip 2s on Q-7-2 does not). The v1.8.137 pattern test that pinned the old one-line cat-3 mapping was updated to the new block. Lab moves 145 to 151 spots, 0 failures; coach-advice moves 194 to 205 assertions.

## [1.8.259] — BB premiums iso-raise over limpers

The 'open' branch's tier≤2 case returned a flat 2.5–3× raise before ever looking at limpers, so BB AA with 3 limpers got 25–30 — the same as with no limpers — even though the limpers' money demands 60. The tier≤3 iso branch below it (correct, and pinned by `iso-3-limpers-60`) was unreachable for premiums. Premiums now use the same (3 + nLimp)× iso sizing with isolate wording when limpers are in front, and keep the flat 2.5–3× when the pot is unopened. The fix applies to any first-in premium with limpers, not just the BB — the 'open' spot is toCall 0 anywhere. Four new lab spots (BB AA/3 limpers → 60, AKs/1 → 40, JJ/2 → 50, AA/no limpers → 25–30 unchanged) and four coach-advice tests pin it; the helper gained an optional hero-bet argument so the BB case (hero bet 10, toCall 0) can be tested faithfully, and the three iso tests fail without the fix. Lab moves 141 to 145 spots, 0 failures; coach-advice moves 189 to 194 assertions.

## [1.8.258] — Facing-4bet equity calls ignore the 30bb gate

Same leak as v1.8.257, one street of re-raise deeper: the facing-4bet tier≤4 branch gated every call behind 30bb, so AKo vs a Maniac 4-bet at 25bb effective folded while the coach's own message quoted the winning math — a ~65% favorite at a 23% price (probe: hero 250, hero bet 90, 4-bet to 300, pot 690, call 210). The call is now `(setMine4 && effBB4 >= 30) || eqCall4`: set-mining still needs depth, an equity edge calls at any depth. No message change — the branch already states the equity and the price. The all-in branch (`!legal.canRaise`) was already ungated and is untouched. New lab spot `4bet-maniac-ako-25bb-call` reproduces the probe exactly (seeded eq 65.1%); the deep control `4bet-maniac-ako-call` still passes. A coach-advice test pins the shallow call (re-framed for the helper, which hardcodes hero bet 0: 4-bet to 200, hero 250, pot 290, need 41%) plus an AQo-vs-Rock fold control, and the test fails without the fix. Lab moves 140 to 141 spots, 0 failures; coach-advice moves 186 to 189 assertions.

## [1.8.257] — Facing-3bet equity calls ignore the stack-depth gate

A probe found the coach folding AKo, AQs and JJ to a Maniac 3-bet at 25bb — each a 60–73% favorite against the Maniac's wide 3-bet range at a 43% price — because the tier-2 branch gated every call behind 40bb and the tier≤4 branch behind 30bb. Depth changes how much you win later, not whether the price is right now: set-mining still needs deep stacks (the 15x rule), but an equity edge calls at any depth. The tier-2 call is now `(setMine2 && effBB3 >= 40) || eqCall2` and the tier≤4 branch drops its `effBB3 >= 30` gate; the in-position messages no longer say "you're deep" when shallow, and folds now always show the pot-odds math. The small-pair branch already did it right and is untouched. Six new lab spots (AKo/AQs/JJ vs Maniac, AKo vs LAG, AQo vs Maniac at 25bb — all call; KQs vs Rock at 25bb — folds) and six coach-advice tests pin it; the two coach-scenarios pattern tests that pinned the old gate expressions were updated to the new ones. One test-fidelity catch along the way: with liveCount 3, `pickVillain` takes the archetype-less player 2 (bigger bet) and prices the hand against tier 3, not the named villain — the new tests use liveCount 2 so the named villain prices the hand. Lab moves 134 to 140 spots, 0 failures; coach-advice moves 178 to 186 assertions.

## [1.8.256] — Tracker mirror pin: the Maniac trap is not a leak

The v1.8.246 trap left one unpinned mirror: checking a flopped nut flush vs the Maniac is the coach's advice, so the leak tracker must not flag it — while the same check vs a Station or a LAG (where the coach bets) still flags. Two coach-advice tests pin it, plus a one-line test hook (`__coachTestHooks.setPendingAdvice`) so the test can replicate the live flow: the tracker's advice-followed early return reads `pendingAdvice`, which `onAction` sets in the live app but the harness leaves null (with null, the monster line flags the trap-check — the first version of this test caught exactly that). The hook is reset to null after, so later leak tests see the default. Lab stays 134 spots, 0 failures; coach-advice moves 176 to 178 assertions.

## [1.8.255] — Doc numbers catch up: 6,000+ assertions, 250+ versions

The FANG review flagged stale numbers: README said "4,000+ test assertions" in three places while recent full runs measure 6,100–6,200 passed, and ROADMAP said "230+ versions" at 255 releases. Both floors are now current — README "6,000+ test assertions", ROADMAP "250+ versions" — and the freshness test pins both strings so they can't silently drift again (same precedent as the suite-count pins). Doc-only: no app, coach, or test-logic change.

## [1.8.254] — Lab pin: a small station bet gets 3x, not 4x

The small-bet branch (raise 3x against a bet sized ≤ 0.4 of the pot) had no pin that isolated it from the nut branch: the existing `nut-flush-raise-control` vs the LAG gives 3x either way. New lab spot `smallbet-station-3x` — quad Queens on Q-Q-7-2-9 vs the Station, 150 into 500 (tell ratio 0.30, small) — expects `raise` to 450 with the exact branch wording ("3× their bet"); the paired control `nut-raise-station-4x` (same hero, board, villain, street, 250 into 500, ratio 0.50, medium) raises to 1,000 (4x). A coach-advice test pins both sizes and both messages. Lab moves 133 to 134 spots, 0 failures.

## [1.8.253] — Lab pin: the river veto never diverts the nuts

The river veto (a trapper who called a big bet and bets first on the river gets his bet priced, not raised into) had its firing case pinned (`kevin-river-nathan-blank`) but not its nut carve-out: the coach code explicitly skips the veto when the hero holds the nuts and can raise. New lab spot `veto-nut-carveout` — quad Queens on Q-Q-7-2-9 vs Nathan, 250 into 500, on the full veto timeline (hero bet 266 on the turn, Nathan called, Nathan bet first on the river) — expects `raise` to 1,000 (4x), the same as the no-timeline control `nut-raise-nathan-4x`. A coach-advice test pins the same spot and the exact raise size. Lab moves 132 to 133 spots, 0 failures.

## [1.8.252] — Lab pin: the commit-call with the nuts

The commit-call branch (call instead of raising with the nuts or an overpair when SPR ≤ 1 and the call is cheap) had no pin that isolated it: the existing `bypass-control` spot is an overpair that could call on equity anyway. New lab spot `commit-call-nut-flush` — nut flush on Qs 7s 2s vs the LAG, 200 into 500, stacks 600 (SPR ~0.86) — expects `call` with the exact branch wording ("calling costs almost nothing"); without the branch the nut branch would raise. A coach-advice test pins the same spot plus the deep-stack control (same hand, 2000 stacks, raises). Lab moves 131 to 132 spots, 0 failures.

## [1.8.251] — The Coach gold dot is easier to notice

The fresh-eyes designer could not verify the 0.55rem Coach-tab dot's noticeability. It is now 0.7rem — visibly larger without moving the tab layout (same position, same gold, same glow). Two source pins in the component suite cover the size. Note: the designer's other mobile fix, restoring the "Your turn" text cue in the hero bar, was measured and DROPPED — it would add ~23px to the hero bar and push every measured viewport below the 4px hero-seat clearance (margins are 7.1–23.8px), reintroducing the v1.8.215 overlap; see docs/AI-WORKFLOW.md.

## [1.8.250] — The bet panel follows the light theme

The bet panel was the only dark surface in light mode: a global `!important` forced `#1a2230` with white text in every theme, overriding the theme-aware base rule (`var(--panel2)`). The forcing is now scoped to `[data-theme="dark"]`, so light mode gets the cream panel, theme text, and theme chip buttons from the base rules; the amount input gets the theme gold instead of pale gold on cream. Dark mode is byte-identical (same `#1a2230`, same chip treatment). Four source pins in the component suite cover it — three fail without the fix — and the existing 226 chip-button pin still passes.

## [1.8.249] — The hero's hand gets a name preflop too

The line under the hero's cards was blank preflop unless paired, so AK showed nothing while pairs showed "Pair of Kings". It now names the preflop hand the same way the coach does: high card first ("Ace King"), with " suited" when both cards share a suit, and no suffix offsuit ("Jack Four"). Pairs keep "Pair of Kings". Two checks in the dot/reveal suite pin it against a live dealt hand — reading the hero's hole from the card aria-labels and comparing the exact name — and the name check fails blank without the fix.

## [1.8.248] — The Chat tab hides itself in offline play

The mobile Chat tab was a dead end offline: tapping it only showed "Chat is available in online games." `syncTabBar` now hides the Chat tab whenever the online screen isn't shown (setup and the offline table), and shows it again in an online game; if the Chat panel is open when the game leaves online, the panel closes with it. Eight checks in the dot/reveal suite pin it: hidden on setup and on the offline table, visible online, opens its panel online, and hides again (closing the panel) back offline — four of them fail without the fix.

## [1.8.247] — The History tab's replayer button actually opens your hands

The mobile History tab's "📖 Open full hand replayer" button only showed the History screen without rendering the list, so on a phone — where the tab is the way in — the screen came up empty even with saved hands. The desktop nav button was fine (it calls `openHandList`), which is why the gap survived: the two paths looked the same but only one populated the list. The app now exposes `openHandList` on `UI` and the tab button calls it (falling back to just showing the screen if the hook is absent), so the list renders from the saved records. Five checks in the dot/reveal suite pin it: seed two hands, open the History tab, tap the button, and the list shows both hands — the same test fails with 0 rows without the fix. (Found by the Phase 4 edge probe, which also confirmed the zero-hands Stats dashes, the Show-hands invariant across fold-win/showdown/all-in ends, and the leak replay links.)

## [1.8.246] — The coach traps the Maniac now

The coach's maniac-trap branch never fired: its gate was villain bluff > 0.6 with aggression > 0.5, and no shipped bot satisfies both — the Maniac bluffs 0.55 with aggression 0.95, Rohan bluffs 0.68 with aggression 0.05. Measured trap-vs-bet on a flopped nut flush (As Ks on Qs 7s 2s, pot 500, stacks 2000, first to act vs the Maniac), 2000 paired villain holdings with real bot decisions: betting 335 earns 912.0 chips/hand, trapping (check, raise 3× when he bets) earns 1265.2 — +353.2 chips/hand, SE 11.5, ~30 sigma. He bets 63% when checked to (mean bet 367) and mostly calls or folds to the raise, so the trap collects an extra bet from bluffs that would have folded to a lead; when he checks behind (741/2000) the hero loses nothing vs the fold-to-bet case. The gate is now bluff > 0.5 with aggression > 0.5, which admits exactly the Maniac among shipped bots (Donald 0.50/0.45 and Gambler 0.45/0.90 stay out, Rohan stays out on aggression). One lab spot and coach-advice tests pin it (trap vs Maniac, bet vs Rock and Gambler). The leak tracker needs no change: trap-check is the advice, so the advice-followed early return clears it before the monster line.

## [1.8.245] — The feedback modal matches the app's dark palette, with full-width fields

Kevin's iPhone screenshot showed the feedback modal in light cream while the rest of the app is dark green felt with gold accents, a Title input squeezed to ~160px by the generic input rule (its placeholder cut off mid-word), and a Details textarea as an oversized solid dark-green block. The modal now uses the app's dark palette, scoped to `#feedback-modal` only so the shared `.modal-panel` (used by the hands modal) is untouched: panel #121822, inputs #1a2230, muted text #8b96a5, and the gold #d4af37 accent on the selected type chip — the submit button was already the gold gradient. The Title input is full-width: `#feedback-modal .fb-input` (specificity 1,1,0) beats the generic `input[type=text], input:not([type])` 160px rule (0,1,1) that was narrowing it — the textarea was already full-width because `textarea` never matched that rule. The Details textarea drops from 5 rows to 4 and uses the standard dark panel input styling with a readable placeholder. The helper copy under the submit button is one line now: "Opens a pre-filled GitHub issue — nothing sent." The flow is unchanged (Bug/Idea/General chips, Title, Details, "Open GitHub issue" opens the pre-filled issue on the public repo, nothing sent automatically). Five component checks pin it: the full-width source rule, the panel and input computed colors dark even under the light theme, the title computing full-width, and the selected chip in gold — the existing submit-flow test still passes.

## [1.8.244] — The leak tracker mirrors the nut-raise and full-pot value rules, and every leak links to its hand

The audit of the tracker against the v1.8.219–242 coach rules found four gaps. First, the monster line only flagged the turn and river — the coach bets a monster for value on the flop too, so a checked flopped flush is now a missed-value flag. The same pass caught a real bug: on the river, when the board itself is the flush, the hero plays the board and the coach checks — but madeStrength 0.80 flagged the check anyway; the monster line now skips board-playing hands. Second, calling with the nuts or a strong made hand against a bet was never flagged — the coach raises 4× against a station and 3× everywhere else (3× on a small bet), so the tracker now flags the call with the coach's target, skipping only the two spots where the coach itself calls (commit-call at SPR ≤ 1 with the nuts, and the river veto against a trapper who called a big bet earlier). Third, raising the nuts below the coach's target was never flagged — the tracker now flags an under-raise (within 10% of target is fine), with the same 4×/3×/small-bet-3× sizes and a carve-out for a small bet from a never-raise trapper, where 3× and 4× are both plausible. Fourth, betting too small for value was never flagged — a value bet under 85% of the coach's size against a station heads-up is now an under-bet flag (the coach bets the full pot there; all-in when the stack is the cap). The sizing flags run before the advice-followed early return, since a correctly-worded but undersized bet would otherwise be swallowed by it; `heroAct` now passes the amount through to `detectLeak`. Every leak card now links to its hand: the card renders a "▶ Replay hand" button when a saved record exists for that hand number, opening the Hand Replayer at it; hands with no saved record (evicted past the 50-hand cap, or not yet saved) show no button. Four lab spots pin the coach side (flopped-flush value, board-flush check, made-hand 4× raise vs the Station, overpair full-pot flop value) — the lab moves 126 to 130 spots, 0 failures — plus 17 tracker cases and a component test for the replay link.

## [1.8.243] — The Coach dot only lights on your turn, advice persists, and a finished hand can show all hands

Three fixes from Kevin's iPhone check. First, the Coach tab lit its gold dot for any tip written while the panel was closed — including the first-run intro, which is written before any decision exists. The dot now lights only for fresh advice on hero's current decision (`coachTip` takes a `fresh` flag, set only by the on-action verdict call); the intro and the hand-end recap no longer light it, and the dot clears when the tab is opened, when hero acts, or at a new hand. Second, advice no longer vanishes between turns: `coachTip(null)` used to hide the tip, so the Coach tab showed "No tip right now" the moment a turn passed — the fresh-eyes complaint that the intro vanished seconds in. The tip's HTML is now kept in the DOM when hidden, and the Coach tab renders the last advice until new advice replaces it; the intro stays there until the first real verdict arrives. Third, folded hands stay mucked at hand end by default (v1.8.223, still the default), but a one-tap "👀 Show hands" button now sits beside Next hand and reveals every player's hole cards for that finished hand only — the next hand starts mucked again. The button appears only when at least one hand is actually mucked. A new suite (`tests/coach-dot-reveal-test.js`, 14 checks) pins all three: the off-turn/intro dot checks, the persist-and-replace checks, and a real hand played to hand end with hero folding, where 5 hands were mucked by default and all 7 showed face-up after the tap. The suite-count docs move 40 to 41.

## [1.8.242] — The nut raise goes to 4× on the flop too

The v1.8.239 turn extension left the flop at 3× as unmeasured. It is measured now: quad Queens on a Q-Q-7 flop, villain bet 250 into a 500 pot, same 1,000 villain hands and same turn+river runout at both sizes, exact showdown EV. The 4× raise earns 1,302.5 vs 1,135.0 at 3× against the Station (+167.5 chips/hand, 22.1 sigma) and 1,292.5 vs 1,139.0 against Nathan (+153.5, 20.2 sigma) — the extra folds (12.5% vs 4.8%) are air and draws that were dead against quads anyway. Rock stays at 3× as the control, on the same proxy caution as v1.8.221/239: the probe deals random hands while a real villain who bet the flop holds a stronger range. The multiplier is now just `foldy < 0.25 ? 4 : 3` on every street. Three lab spots pin it (1,000 vs the Station and Nathan on the flop, 750 vs Rock), and the v1.8.239 scenario pin is updated to the new shape.

## [1.8.241] — The leak tracker flags a checked monster on the turn too

The v1.8.237 monster line (flush or better, madeStrength 0.80) only flagged a checked river. The coach bets a monster for value on the turn too when first to act, so checking one there is the same leak — the tracker now flags it on the turn as well, at the same line, with the message naming the street. The trap exception does not break the mirror: it needs bluff above 0.6 with aggression above 0.5, and no shipped bot satisfies both (the Maniac bluffs 0.55, Rohan bluffs 0.68 but never raises), so the coach bets monsters on the turn against everyone. A lab spot pins the coach side (ace-high flush on the turn vs the Station bets the full pot). Four tracker cases pin the flag (full house and flush flag on the turn, straight and trips do not), all failing on the old tree. The straight control caught a real bug on the way: `madeStrength` added the open-ended-straight-draw bonus (+0.10) to a hand that had already MADE the straight, pricing a 9-high straight at 0.82 — flush territory — so it flagged as a monster on the turn (on the river the draw flag is forced off, which is why the river control never caught it). A made straight or better no longer takes the straight-draw bonus — the draw is already complete; the flush-draw and overcard bonuses stay, since those are genuine improvements. The same line already excluded trips from the monster-through gate (0.78), so a straight now sits below it there too, as intended.

## [1.8.240] — Second pair bets the flop for thin value against a station, and the tracker mirrors it

The v1.8.229 thin-value rule stopped at the turn because the flop was unmeasured. It is measured now: second pair (7J on Q-7-2 rainbow) out of position into a 500 pot, same 1,000 villain hands and same turn+river runout, exact showdown EV with both lines checking down after the flop decision. Betting ½ pot earns 453.8 vs 356.8 checking against the Station (+97.0 chips/hand, 13.8 sigma) and 396.8 vs 356.8 against Nathan (+40.0, 6.1 sigma). The model is conservative for the bet line: it denies the bet its turn/river thin-value bets (the v1.8.229/220 rules) and grants the check line a free showdown (the villain is assumed to check behind). The mechanism is in the bot model itself: the Station folds air only when the price reaches 0.30 (need), and a ½-pot bet prices 0.25 — so the station calls with nearly everything, including overcards the second pair beats at showdown (only 47 folds in 1,000). The coach now bets second pair on the flop against a station (foldy under 0.25), heads-up, at the same ½-pot size; LAG is the control in both directions. The leak tracker mirrors it in the same release: checking second pair on the flop against a Station is now a missed-value flag, and its message names the street. Two lab spots and two tracker cases pin it, all failing on the old tree.

## [1.8.239] — The nut raise goes to 4× on the turn too, and its lesson states the size

The v1.8.221 river-only 4× nut raise against a station extends to the turn: quad Queens on a Q-Q-7-2 board, villain bet 250 into a 500 pot, same 1,000 villain hands and same river runout at both sizes, exact showdown EV. The 4× raise earns 1,291.0 vs 1,122.5 at 3× against the Station (+168.5 chips/hand, 27.7 sigma) and 1,279.8 vs 1,118.0 against Nathan (+161.8, 25.4 sigma) — the extra folds (16.7% vs 12.1%) are air that was losing anyway, and the same pairs pay the bigger price. Rock stays at 3× as the control: the probe shows 4× ahead there too (+125.5), but the same proxy caution as v1.8.221 applies — the probe deals random hands while a real villain who bet the turn holds a stronger range, and the bot model never folds a pair at any price, so the coach stops at the measured step for stations only. The flop stays at 3×, unmeasured. Three lab spots pin it (1,000 vs the Station and Nathan on the turn, 750 vs Rock). Also in the same branch: the nut and made-hand raise lessons carried no size at all, so the recap — which quotes the lesson — hid the raise; both now read "raise to ~1,000 (4× their bet)". Pinned with 3 scenario checks, all failing on the old tree.

## [1.8.238] — Value bets vs stations go to a full pot on the flop too, and eslint is clean again

The v1.8.219 pot-sized value bet stopped at the turn and river because the flop was unmeasured. It is measured now: top pair (KQ on Q-7-2 rainbow) into a 500 pot, same 1,000 villain hands and same turn+river runout at both sizes, exact showdown EV. A full-pot flop bet earns 629.8 vs 584.8 at ¾ pot against the Station (+45.0 chips/hand, 17.4 sigma) and 546.8 vs 524.5 against Nathan (+22.3, 10.1 sigma) — the fold rate is identical at both sizes (43.9% Station, 65.3% Nathan), so the bigger bet is paid by exactly the same hands that called the smaller one. The flop uses the exact-runout model, not the v1.8.219 lower bound: with two cards to come the lower bound would overstate the bigger bet. The rule now reads `multiway ? 0.75 : 1.0` for a station — multiway stays at ¾ pot, unmeasured. Two lab spots pin it (flop pot bet vs the Station, 375 multiway control). Also fixed in the same release: `npx eslint` failed on the v1.8.236 isolate branch, which redeclared `isoMult`/`isoTo` in `coachPreflop` (the `var` at the second site is now `isoMult2`/`isoTo2`); eslint is not in the npm test chain or CI, which is how the regression shipped green — the loop's Phase 0 gate is what caught it. One scenario pin asserted on the old `isoMult` literal and is updated to `isoMult2`, same intent (v1.8.195 lesson).

## [1.8.237] — The leak tracker stops missing missed value bets

The leak tracker only flagged a checked river as missed value when the hand was quads or better — a full house (madeStrength exactly 0.88) and a flush (0.80) slipped through, even though the coach bets both for value whenever it is first to act. The monster line is now a flush or better (0.80); a straight (0.72) or trips (~0.65) still does not flag. Four new tracker pins: full house flags, flush flags, straight does not, trips does not. The mirror was checked in the coach source before lowering the line: the river value-bet branch bets every made hand from trips up when first to act, and the maniac-trap check that would break the mirror never fires for any shipped bot (it needs bluff above 0.6 with aggression above 0.5; the Maniac bluffs 0.55, Rohan bluffs 0.68 but never raises).

## [1.8.236] — The big blind finally gets isolate advice against limpers

The coach told the big blind to "Check and take the free flop" with a playable hand facing limpers — while the same hand from middle position was told to raise and isolate. The preflop 'open' branch fires whenever nothing is left to call, which includes the big blind facing limpers, and it returned before the isolate logic ever ran. Now, with one or two players who just called and a tier-3-or-better hand, the big blind gets the same isolate raise (3× the blind plus 1× per limper — to ~40 against one, ~50 against two), with the same wording as the existing isolate branch; three-plus limpers still check, and weaker hands still take the free flop. Two new solver-lab spots pin it (big blind vs one limper, big blind vs two), both failing exactly as required on the old tree ("expected raise, got check"). The lab needed a small harness fix first: it always set the hero's bet to 0, so it could not represent the big blind at all — it now takes an optional heroBet, and the new spots post the 10 like a real blind.

## [1.8.235] — AGENTS.md is the 30-second version again

AGENTS.md had grown to 1,045 lines and 62KB while still calling itself "the 30-second version" — a hiring manager's first question becomes "how much of this did he write?" The loop-ops lore (1,002 lines, 112 bullets: the rollback procedure, push.py mechanics, CI diagnosis, and every dated lesson from v1.8.107 to v1.8.234) moved verbatim to docs/AI-WORKFLOW.md, verified by byte-diff and bullet count, and AGENTS.md is now 42 lines: conventions, test discipline, the release checklist, and hard rules. Two stale bits fixed in the trim: the checklist said "five places" (it is six — README's (vX) was missing) and "push via the GitHub connector" (the loop uses push.py); the diagnostic-branch CI trick is gone, superseded by ci-diagnose.py. Authorship is stated up front in both files: Kevin Song owns every result — the agents are leverage, the judgment is his. No lesson was dropped in the move — the v1.8.222 and v1.8.223 tags never existed as lessons (their changes are documented in the CHANGELOG). Note for the loop: the cron body still says lessons go to AGENTS.md; the main agent updates that separately — new lessons go in docs/AI-WORKFLOW.md from here.

## [1.8.234] — The docs stop understating the test suite, and the first load gets its polish

A documentation and first-load batch from the design review. The README said "2,000+ test assertions" in three places and the test badge said the same — the last full run counts 4,000+ (4,114 in the per-suite final tallies alone, before the suites that print no count), so all three claims and the badge now say 4,000+; TESTING.md agrees. The solver lab finally gets named: a README bullet and an ARCHITECTURE testing row for the 100+ pinned spots behind "solver-informed". ROADMAP's "100+ versions" is now "230+ versions". INCIDENTS.md gains the v1.8.211–214 stale-cache incident (the fourth entry) and the screenshots README stops listing desktop.png as needed — it exists and is already linked in the README (a fresh 390px mobile shot still needs a real device; none is faked here). First load: an og:image for link previews, a noscript line, the theme toggle is an SVG like the other topbar controls instead of a 🌓 emoji, and the flag-gated Heads-Up and Push/Fold cards are hidden in the HTML itself (JS un-hides them when the flag is on) instead of being rendered and then hidden. The "One tap and you're dealt in" duplication was already fixed in v1.8.233 when the setup subtitle was shortened. Pinned with 6 component checks, 2 sweep checks, a flagged-modes guard, and an INCIDENTS four-entry pin in the docs-freshness test.

## [1.8.233] — One label for history, a subtitle phones can see, glossary first

Five copy and layout fixes from the design review. The hand log was called Hands in the topbar, History on the mobile tab, Hand history on its screen and in the panel and modal, and Recent hands in Stats — it is now History everywhere (topbar, tab, screen heading, Stats section, panel title, modal title, and the tab's aria-label). The setup subtitle was hidden on phones, so the main first-run device never saw it; it now shows, shortened to one line — which also removes the duplicated "One tap and you're dealt in" (it still lives in the quick hint below). The glossary was buried at the bottom of the Learn screen under books and sites; it now sits above them, right after the beginner rules. The bot descriptions lost their "(v1.8.97)" version-history asides. And the online lobby's disabled Start button now explains itself: "Waiting for at least 1 more player." Pinned with 14 source checks and 2 lobby assertions, all failing on the old tree.

## [1.8.232] — The coach stops inventing river cards, ranks, and break-evens

Four copy fixes from the poker review, all cases where the coach stated something it could not know. The river veto said "The river 7 completes the hands he called with" on every river, including blanks — the clause is dropped; the fold advice and its math are unchanged, and the lesson drops its "especially when the river card helps exactly the hands he called with" tail with it. The board-play fold told every tight player "this is a Queen or a Seven" regardless of the board; it now names the actual paired ranks from the board ("usually a King or a Ten — a full house —"), and says nothing when the board has no pair. The semi-bluff quoted "Needs only 33% folds to break even" — the pure-bluff number — while a strong draw wins about a third of the time even when called, so the true break-even is far lower; the number is dropped and the "two ways to win" framing stays. The glossary fixed two nits: a bare flush draw is about 35% against one pair, not "often favorites over one pair" (only combo draws are favorites), and the Limp entry's "A limper does it a lot" is gone. Pinned with 6 scenario pins and 3 glossary checks, all failing on the old tree. The recap-praise fix from the same review item already shipped in v1.8.228, so it is not repeated here.

## [1.8.231] — The leak tracker flags a missed semi-bluff

The tracker flagged missed value bets and bad chases, but never a missed semi-bluff: check a strong draw heads-up against a player who folds, and the review said nothing, even though the coach's own advice there is strong ("Semi-bluff ~½ pot"). The gap is worth real chips — a 2000-runout seeded model puts the half-pot semi-bluff with a combo draw (flush + straight draw) at +183 chips over checking vs a loose range (pot 500): the villain folds 64% of that range to the bet, and the draw still has outs when called. The new rule mirrors the coach's semi-bluff branch exactly, in the same release, so the two cannot disagree: it fires only on a strong draw (flush draw plus open-ended straight draw — the `draw-strong` class), heads-up, against a villain who folds (foldy >= 0.25, the coach's own gate). A plain flush draw is only marginal advice, so it is not flagged; a Station is not flagged (the coach checks there too); a multiway pot is not flagged. Pinned with 4 tracker cases (flag, Station control, plain-draw control, multiway control) and a lab spot pinning the coach side — the combo draw bets 250 on the flop. The coach-eval does not use `detectLeak`, so this rule cannot change eval flags; it only changes the post-hand review.

## [1.8.230] — Four more lab spots get a gross-error tripwire, and two messages state their size

The solver lab's seeded gross check — a 20-point equity band that fails on a gross error, never on noise — now covers four more spots where the range simulation is the decision basis: the paired-board flush draw fold (seeded eq 20.2% vs a 29.2% price), the trips call vs Rock's pot bet (93.7% vs 33.3%), the multiway top-pair call (50.9% vs 33.3%), and the JJ preflop call behind the prize-figure pin (48.4% vs 42.9%). The seeded simulation is deterministic (seeded by spot name), so none of these can flake; they exist to catch a future coach change that flips a correct call or fold by a gross margin. The deliberate exclusion is the top-pair fold vs Rock's pot bet: the seeded open-range equity there is 62.8% against a 33.3% price, so the check would false-fail a correct fold — the open range cannot price a tight player's pot bet, which is exactly why the tight-player guard exists. Do not extend gross checks to bypass, narrowed-range, air-cap, veto, or trapper spots: their decisions rest on non-range factors the open-range sim cannot see. Two small message fixes ride along. The 4-bet lesson said only "about 2.3× their raise" — the message had the size, but the recap quotes the lesson, so the size was hidden where it matters; it now reads "to ~207 (about 2.3× their raise)". And the wide-range note contradicted a tight villain's profile in the same verdict ("V plays a wide range... some air are all in there" next to "only plays monsters"): a medium bet does not make Rock wide, so the note now says he "bet a medium size, so this barely narrows him down: pairs and draws are in there" when the villain is tight, and keeps the wide wording for loose players. Pinned with 7 scenario pins (4 inclusions, the deliberate exclusion, the lesson size, the tight note) and 6 coach-advice assertions (lesson size, Rock note, Lag control).

## [1.8.229] — Second pair bets the turn for thin value against a station

The v1.8.220 thin-value rule stopped at the river: out of position on the turn, second pair against a player who calls with any pair checked, because "the turn has a card to come and is unmeasured". It is measured now. A 2000-runout seeded model that plays the river honestly — the hero bets half pot again on the river under the v1.8.220 rule, the villain calls with any pair — puts the turn bet at +76 chips vs a Station and +73 vs Nathan over checking (pot 500), and the coach already bets it in position, so the gap was out-of-position only. The clause now fires on the turn as well as the river against a player who folds little, at the same half-pot size and message ("draws pay to chase" is, if anything, truer on the turn). The leak tracker mirrors it: checking second pair on the turn against a Station is now a missed-value flag, and its message names the street. LAG is the control in both directions — the coach checks there on the turn and the river, and the tracker stays silent. Pinned with 3 lab spots (station and Nathan bet 250, LAG checks) and 2 tracker cases. The fuller model is the honest part of this change: the first probe measured only a checked-through river, which understates both lines out of position; the river bet is what the coach actually does there, so it belongs in the measurement.

## [1.8.228] — The recap stops praising a win the coach was ignored for

The hand recap graded the result, not the decision. Disobey the coach's strong advice, win the hand anyway, and the recap said "You won the hand! 🎉 Your play got through." — or, on a fold-out, "Nice semi-bluff!" / "Nice raise!" for the exact raise the coach said to fold. The win is luck; the leak is the lesson, and praising the result teaches the wrong thing. Now, when a strong decision was disobeyed, the recap names the ignored advice ("One thing to tighten up: coach said fold, you went raise (river). ...") and says nothing about the win. Praise survives exactly where it should: when the coach was followed, or when no strong decision was recorded at all (the fallback "Nice work taking down the pot" is untouched). The leak line is no longer suppressed on fold-out wins either — it used to be hidden precisely on the hands where the hero's aggression was praised. Pinned with the two old praise cases rewritten (no praise, leak named, advice quoted) and three controls (fold-out win, showdown win, and no-decision win still praised when the coach was followed or silent).

## [1.8.227] — The coach stops calling every straight-plus hand the nuts

`handClass` labeled any straight or better 'the nuts' — a Ten-high straight on a three-flush board, a 9-high straight with a Ten still out there, an ace-high flush on a paired board, a full house with quads still possible. The label leaked into the lesson ("With the near-nuts, raise...") and, worse, the river veto exempted every such hand, so a vulnerable straight facing a trapper's big river bet was shoved all-in instead of priced: the exact-pool veto says the T-high straight wins 62% against a 30% price — a call, not a raise. A new `isCurrentNuts` check decides the nuts from the board itself — a flush still possible, a paired board, a higher straight, flush, full house, quads, or straight flush still makeable, with the cards left in the deck counted, not guessed — and anything straight-plus that fails it is now 'a strong made hand'. It still raises for value at the same sizes (the lab's nut-raise spots are unchanged), but the lesson says a better hand is already possible, and the veto now prices it. Two board-play pins move with the classifier: Queens full on QQQ77 and on QQ772 are strong made hands, not the nuts — the last Queen still makes quads on the first, pocket Sevens on the second (the quads check counts the cards a board-trips rank still needs: one, not two). Known trade-off, kept deliberately: a near-nut full house that loses only to a one-combination quad now calls instead of raising in a trapper spot — the veto math decides, and the raise-for-value advice is unchanged everywhere else. Pinned with 13 classifier cases, 3 verdict cases, and 5 new lab spots (109 total, 0 failures, exact EV loss 0). The full suite caught one real bug on the way: the first draft's quads check missed board-trips, calling 72 on QQQ77 the nuts while the same logic demoted QK on QQ772.

## [1.8.226] — Confirm gets its gold back, the win banner wraps, light theme stays gold

Three CSS-only fixes from the design review. The bet panel's dark-theme flattening rule targeted every button inside the panel, so Confirm — a gold `.ctl.primary` — rendered identical to Cancel. The rule is now scoped to the quick-chip buttons, which is all it was ever meant to style; Confirm is gold again and Cancel keeps its neutral ghost style. The win banner was a single non-wrapping pill with an ellipsis, so a long winner line ("Alice & You take 700…") truncated on narrow phones; it now wraps and centers. And light theme had two gold drifts: folded seats at 0.85 opacity were barely distinguishable from active ones (now 0.6), and the winner ring flipped gold to green (now gold in both themes, matching the dark-theme rule). Pinned in the component suite by reading the stylesheet (7 new checks, all failing on the old tree), including updating the v1.8.217 assertion that pinned the old 0.85.

## [1.8.225] — Stats stops pretending zero hands is data, and history names the river

Three small correctness fixes on the Stats side. A brand-new user's Stats tab was a wall of zeros — Win % 0.0, VPIP 0.0, PFR 0.0, Aggression 0.00, Biggest pot 0 bb — which reads as "you've lost everything" rather than "no data yet". The cards now show a dash until the first hand lands, the same pattern bb/100 already used. The bb/100 tooltip also overstated what 20 hands can say ("Needs 20+ hands to mean anything" — 20 hands is pure noise); it now says the number needs hundreds of hands to mean anything and 20 is just when it starts showing. And history mislabeled every river hand: the street name was computed as floor(board cards / 2), so a 5-card board read "saw turn" — it now maps the card count properly (0 preflop, 3 flop, 4 turn, 5 river). The zero-state dashes and the river label are pinned in the component suite (6 new checks, all failing on the old tree).

## [1.8.224] — The push/fold drill prices a deeper shover correctly

The drill taught the wrong price whenever the shover was deeper than the hero. Facing a 30bb shove with 10bb, it said "Calling 10bb to win 42bb — you need 24%" — but the shover's unmatched 20bb comes back, so the real prize is the blinds plus the matched 10bb from each side (21.5bb) and the real price is 46.5%. Every hand with 25–46% equity against the shover's range was graded "Correct call" while losing money. The prize now caps the shover's contribution at the matched call, and the tier-6 shoving range (Maniac) finally labels its share — "roughly the top 65% of hands" — instead of "the top ? of hands". Pinned with a 10bb-vs-30bb case: the exact price (46.5%) and the quoted prize (22bb) are arithmetic, so the test fails on the old tree with 24.1% and passes after. When the hero is the deeper stack nothing changes — the matched call already was the shover's whole stack.

## [1.8.223] — Folded hands stay mucked, the win line carries the amount, and the lifetime chip is labeled

Three small visual fixes from Kevin's iPhone check of v1.8.217, shipped as one version. First, at hand end every player's hole cards rendered face-up — even though nobody had shown down, so a fold-win lit up all 14 cards. The render treated hand end itself as a reveal; it now reveals only the players the engine says showed down, so folded hands stay mucked like real poker and only showdown participants show. Second, the hero-bar win line said "You won — everyone else folded" with no amount; it now reads "You won 55 — everyone else folded" (the amount was already computed for the banner). Third, the topbar lifetime chip showed a bare signed number (−12,550) with no label — desktop hover explains it, but phones have no hover — so it now carries a small "P/L" label. Regression tests fail exactly as required on the old tree: the muck and showdown-reveal checks, the fold-win line amount, and the label presence. Also fixed in passing: a pre-existing unused-variable lint error in `syncHeroControlLabels` (v1.8.218's `catch (e) { return; }` never used `e`; now a bare `catch`, matching the rest of the file). This release also pushes the loop's v1.8.219–222 AGENTS.md lessons, which sat local-only until now.

## [1.8.222] — The leak tracker flags missed thin value, not just missed monsters

The v1.8.220 coach now bets second pair for thin value against a station on the river, but the leak tracker still only flagged a checked river when the hand was a monster (madeStrength > 0.88) — a player who followed the old habit and checked second pair got no flag, so coach and tracker disagreed about the same spot. `detectLeak` now also flags a river check with second pair against a station (folds under 25% of hands), heads-up — the exact mirror of the coach rule, same scope (river only, heads-up only). The monster rule is untouched. Test-first: the new coach-advice cases fail pre-fix (the station case returns no leak) and pass after; the Lag control still returns no leak (the coach checks there too).

## [1.8.221] — The nut raise vs a station goes to 4x on the river

The coach raised the near-nuts to 3x the bet against everyone. Measured exactly: quad Queens on a Q-Q-7-2-9 board, villain bet 250 into a 500 pot, same 1,000 villain hands at every raise size. Against the Station a 4x raise earns 1,256 vs 1,122 at 3x (+134); against Nathan 1,284 vs 1,131 (+153). The 5x raise scores higher still in the probe (+135 more), but the same proxy caution as v1.8.219 applies: the probe deals random hands while a real villain who bet the river holds a stronger range, and the bot model never folds a pair at any price, so the probe cannot see what a 5x raise folds out in real play — the coach stops at 4x, the measured step, not the proxy-maximal one. Scoped to the river only (earlier streets unmeasured) and to stations (folds under 25% of hands); Rock still gets 3x. Three lab spots pin it (pot-sized raise to 1,000 vs the Station and Nathan, 750 vs Rock as the control). One test casualty on the way: the v1.8.208 scenario test pins the all-in nut-raise message as a source literal ("about 3× their bet"), and the new variable multiplier broke that literal — the assertion is updated to the new shape, same intent, per the v1.8.195 lesson. The first full-suite run caught it (207 passed, 1 failed); the re-run after the fix is green.

## [1.8.220] — Position is measured over live players only, and second pair bets for thin value vs stations on the river

Two coupled fixes, found while pinning the second-pair spot. First, the bug: `positionScore` built its acting order over every seat, including players who had already folded — so with six players folded and the villain on the button, the hero in a late seat scored 0.8 ("in position") while actually acting first. The coach therefore advised as if the hero had position in a common heads-up-after-folds spot, and the lab's out-of-position spots could not pin anything (they all advised "bet" before any fix). The fix skips folded players alongside sitting-out ones; the order is now the live-player order, which is also the postflop acting order. Second, the thin value itself: second pair (9x on Q-7-2-5-9) into a 500 pot, same 1,000 villain hands for bet vs check — betting ½ pot earns 414 vs 363 checking against the Station (+51) and 421 vs 363 against Nathan (+58), because stations call with any pair and second pair beats the worse pairs that pay. The coach checked second pair out of position with no scare card; it now bets ½ pot on the river against a station (folds under 25% of hands). Scoped to the river only (the turn has a card to come and is unmeasured) and to heads-up (the branch already requires it). The ½-pot size is unchanged — a bigger bet earns only ~6 more in the probe, inside noise. Three lab spots pin it: second pair bets vs the Station and Nathan out of position on the river (both failed "check" after the position fix alone, before the thin-value fix), and a Lag control still checks (folds 40% — not a station). The ½-pot bluff size was also measured and is already optimal: a ⅓-pot bluff folds only 218/1000 vs 404 at ½ pot, and ⅔ pot folds the same 404 but costs more and invites raises — so no bluff-size change.

## [1.8.219] — Value bets vs stations go to a full pot on the turn and river

The coach capped every value bet against a calling station at ¾ pot. Measured exactly: top pair (KQ on Q-7-2-5-9) into a 500 pot, same 1,000 villain hands at every size, exact showdown EV. Against Nathan (folds ~10% of hands) a pot-sized bet earns 629 vs 578 at ¾ pot (+39); against the Station (folds ~5%) it earns 615 vs 582 (+33). The turn agrees: the lower bound on EV rises 693 → 752 vs Nathan and 749 → 857 vs the Station when the bet goes ¾ pot → pot. The reason is in the fold data: medium hands (any pair) fold 0% at every size for every villain — stations call with any pair at any price — so the bigger bet is paid off by the same hands that called the smaller one, and the extra folds are only air and draws that were losing anyway. A 1.5x overbet scores higher still in the probe, but that is a proxy artifact: the probe deals random hands, while a real villain who called the flop and turn holds a stronger range, and real players fold medium hands to overbets where the bot model never does — so the coach stops at a full pot, the largest standard value size. Scoped to heads-up turn and river only (flop unmeasured, multiway unmeasured — both stay at ¾ pot), and the message now says "pot" with its own reason line ("they never fold, so charge them the full pot for value") instead of mislabeling it ¾ pot or calling a pot bet small. Three lab spots pin it: pot-sized value vs Nathan on the river and vs the Station on the turn (both fail at 375 on the old tree), plus a Rock control that stays at ⅔ pot on the same wet board (5-7-9 is three ranks in a straight window, so the board is wet — the first draft of the control wrongly expected the dry-board ½-pot size).

## [1.8.218] — The Call button stops showing the previous hand's amount at the deal

A real-browser check on v1.8.217 caught it: at the start of a new hand the Call button still showed the previous hand's amount ("Call 65" while the pot was 15 and the blinds 5/10) until the hero's turn arrived. The button labels were only re-synced when the hero's turn began, so a stale label sat there through the deal and the bots' early actions. The fix adds `disableHeroControls()` in app.js, which wraps `UI.disableControls()` plus a new `syncHeroControlLabels()` that re-labels Call/Check from the CURRENT `table.legalActions(0)` — and calls it at all three disable sites plus the sync site, so the labels are fresh the moment the hand is dealt, not only when the hero acts. A regression test (`tests/stale-call-label-test.js`) samples the disabled Call label against the live legal price over up to four hands, including hand 1 where the button showed the index.html default "Check" even when the hero owed the big blind. The suite count in the docs goes 39 → 40.

## [1.8.217] — Short screens get a compact hero bar and readable folded seats in light theme (round 2 of the mobile polish)

Round 1 left two known limits at 390px and below: the hero seat sat 35px under the action panel at 390x844 (51px at 375x812) and the river community row touched Donald's/Nathan's seat by ~10px. The panel limit is the hero bar itself (~224px: two rows of buttons plus the cards strip), so under 900px height the bar now compacts — controls to one row (four buttons at 22% each), hero cards 36x50 → 32x44, the hero name and hand description side by side instead of stacked, tighter bar padding — saving ~59px and moving the panel top from vh-316 to vh-257. The community cards shrink 38x54 → 32x46 on short screens only, which clears the Donald/Nathan corner (the row's top edge is fixed by the pot, so the shrink eats from the bottom edge). Result: at 390x844 the hero clears the panel by 24px (was -35px) and the board by +5px (was -10px); at 375x812 the hero clears by 9px (was -51px) and the board sits at a 0.7px corner graze (was -16px); 440/430px are unchanged and still fully clean. The board itself stays at 32%: moving it to the ring's 30% centre was measured and rejected — it would push the pot pill 4px into swimkev's seat at 390px. Also fixed: folded seats in light theme, where the stack text was dark brown (#8a6d1f) on the dark seat background and unreadable at folded opacity — the stack now uses the bright gold (#d4af37) in light theme and folded seats dim less on mobile (0.85, light theme only; desktop 0.45 untouched). The mobile bet label needed no fix: it is already hardcoded bright blue (#7db8ff). The geometry suite now models the compacted panel and community from the CSS itself (it reads style.css for the compaction block, so it fails 4 checks on the pre-fix tree) and the component test pins the light-theme rules (3 checks, fail pre-fix). Nothing from the rejected v1.8.211 layout returns: the hero bar stays fixed, the topbar stays visible, the felt keeps its height.

## [1.8.216] — Phone ring re-spaced on a true ellipse (round 1 of the mobile polish)

Kevin's iPhone verdict on v1.8.215: better, but the players are not evenly spread and some overlap with Alice. Measured on his 440x956 screenshots and against the real CSS cascade, the old ring had Alice-Donald overlapping 14px, the community row overlapping Alice's seat 27px, adjacent gaps ranging from -14px to +41px (spread 55px), and the hero seat 7px under the panel at 430px wide. The fix re-spaces the mobile ring on an even ellipse (ax 36.5, ay 22, centre 30%) in `seatPos` only — hero (50, 52), Alice/Shark (24.2/75.8, 45.6), Donald/Nathan (13.5/86.5, 30), swimkev/Amogh (24.2/75.8, 14.4), Rohan (50, 8) — no CSS change, no hero-bar move, no topbar change, nothing from the rejected v1.8.211 layout. Two measurements corrected the model first: seats are 72px wide (max-width 72px, border-box, final 900px block), not 102px, and community cards are 38x54 (final cascade), not 44x62 — the earlier "impossible at 390px" conclusion was an artifact of the wrong sizes. Result at 440x956: worst pair gap +20px, adjacent gaps 20–32px (spread 12), board clearance +8px, hero clears the panel by 19px; at 430x932 every check is clean too (worst pair +17px, hero +7px). At 390x844 the seat pairs are clean (+3px) but the river community still touches Donald/Nathan by ~10px and the hero sits 35px under the panel; at 375x812 the worst pair is a 2px corner touch and the hero 51px under — the short-screen panel/board budget is the known limit for round 2 (the hero bar carries the hero's cards, so play is unaffected). A new jsdom geometry suite (`tests/seat-ring-geometry-test.js`, 39 suites now) pins the ring at 440/430/390/375 widths and fails 13 checks on the unfixed tree. The stale seat-geometry check in `tests/test.js` is re-calibrated to the measured felt (411x745, seat 74x96) — it assumed a 440px-tall felt, which never matched the live layout.

## [1.8.215] — Bottom-seat cards clear the action panel (re-applied on the rollback)

The same minimal card fix v1.8.213 shipped, re-applied on the v1.8.214 rollback tree after the emergency rollback to v1.8.208: the two bottom-ring seats move up in the mobile ring geometry (y 45 → 40, about 40px on a phone felt) so Alice's and Shark's hole cards clear the fixed action panel, and folded/dimmed cards get readable opacity on mobile only (seat 0.75, card 0.55, up from the 0.45 × 0.35 = 0.16 double-dim). Nothing else moves: the hero bar stays fixed, the topbar stays visible, the felt keeps its height, and the mid and top ring seats are untouched. A jsdom test pins the mechanism (seat positions, fixed hero bar, mobile opacities, desktop opacities untouched — it fails 4 checks on the unfixed tree).

## [1.8.214] — Emergency rollback to v1.8.208, the last version proven on Kevin's phone

Kevin reported the app stuck on dark mode and not dealing after the v1.8.212/213 revert session. Diagnosis before touching anything: the live server is consistent (every served file byte-matches the tip, version identity exact across version.txt, APP_VERSION, PS_VERSION, package.json and the ?v= busters, all served JS parses), the local tree passes livetest 10/10 with zero JS errors and the full suite with zero FAIL lines, the v1.8.212 revert restored v1.8.210's code files exactly, and v1.8.213 changed only four lines (two seat positions, two opacities) that cannot break boot, theming, or dealing. No code mechanism in v1.8.212/213 explains a dead theme toggle plus a dead deal button — but the symptoms match a phone still rendering stale v1.8.211 assets exactly: v1.8.211 hides the topbar on the table screen, and the theme toggle lives in the topbar, so on that page there is no way to leave dark mode. The only version Kevin himself verified working on his iPhone is v1.8.208 (Nov 11, river showdown played through), so this release restores the v1.8.208 tree exactly — code, tests, and docs — under a new version number so every cache-buster invalidates. That temporarily takes out the v1.8.209 bot retune and the v1.8.210 two-winners fix; both will be re-shipped in small verified steps once v1.8.214 is confirmed working on the phone. If v1.8.214 also fails on the phone, the break is phone-side state (service-worker cache), not code, and the remedy is closing the tab and reopening, or clearing site data for the site. Lesson: when the server, the tree, and the suite all check out but the phone does not, the last device-proven version is the rollback target — not the last version that looks right on paper.

## [1.8.213] — The bottom seats' cards clear the action panel

Kevin's iPhone screenshot on the restored v1.8.210 layout showed the bottom-ring seats' hole cards sliced by the dark action panel — the bottom ~30% of Alice's and Shark's cards hidden behind it — and folded players' cards washed out to near-invisible. Measured on the screenshot itself: the cards' centers sit at ~464 CSS px, the panel's top edge at ~474, so roughly the bottom third of each 48px card is covered. The root cause is the dead 200px bottom reserve: the `#screen-table { padding: 0.5rem; }` shorthand in a later mobile block resets padding-bottom to 8px, so the felt runs ~200px too tall and the bottom seats sit at the panel edge. The fix is deliberately tiny and does NOT restore the reserve — shrinking the felt would bunch the ring toward the top, which is the v1.8.211 look Kevin rejected. Instead the two bottom-ring seats move up in the mobile ring geometry (y 45 → 40, about 40px on a phone felt), so their cards clear the panel with room to spare, and folded/dimmed cards get readable opacity on mobile only (seat 0.75, card 0.55, up from the 0.45 × 0.35 = 0.16 double-dim). Nothing else moves: the hero bar stays fixed, the topbar stays visible, the felt keeps its height, and the mid and top ring seats are untouched. A jsdom test pins the mechanism (seat positions, fixed hero bar, mobile opacities, desktop opacities untouched — it fails 4 checks on the unfixed tree). Lesson: when a layout reserve is dead, restoring it changes every percentage that assumed the tall container — move the content instead.

## [1.8.212] — Revert the v1.8.211 layout: the bottom seats looked worse

Kevin's iPhone verdict on v1.8.211 was blunt: worse. His screenshot showed the seats bunched at the top of the felt with a huge empty green below, the pot pill overlapping Rohan's seat, and the table reading as broken even before any cards were dealt. The v1.8.211 fix moved the hero bar into the normal layout flow, which shrank the felt — but the seat ring's percentages assume a near-full-height felt, so the ring bunched at the top and the bottom half went empty. This release restores the v1.8.210 layout exactly (fixed hero bar, visible topbar, original folded-card dimming) so the table looks like it did before v1.8.211. The v1.8.209 bot retune and the v1.8.210 two-winners fix are untouched. One v1.8.211 change is deliberately kept: the fold-realism test's top-pair bar (≥35 → ≥29), a test calibration for the v1.8.209 retune, not a visual change — reverting it would reintroduce the station 33/40 flake. The v1.8.211 layout test is deleted with this release. The card-visibility fix itself ships separately in v1.8.213, kept deliberately tiny so it can be judged on its own. Lesson: a layout fix that changes the felt height changes every seat percentage with it — judge a mobile layout change on a real phone screenshot, not on the CSS mechanism alone.

## [1.8.210] — An uncalled refund is not a second win

Kevin saw "2 people won" at the end of a hand where only one person actually won. The trigger: hero bets 600 with Queens, a short-stacked villain is all-in for 100 with Aces and wins the only contested pot (200), and hero's 500 overbet comes back as an uncalled take-back. The engine is correct — it emits one contested winner plus one uncalled entry — but the app's banner read "😤 Alice & You take 700": two winners, and the wrong amount, because the 500 was the hero's own money returned, not winnings. A 300-hand soak hits it about 1% of showdowns, which matches "sometimes." The root cause sat in `onHandEnd`: it built the shared winner list as the union over every `winners` entry, including uncalled take-backs — the one place that didn't apply the uncalled filter the hero-win check, the amount math, the seat highlighting, and the online path already use. That one list feeds the banner title, the gold winner rings, and the tilt credit, so a refund recipient was displayed as a co-winner, ringed, and tilt-credited. The fix skips uncalled entries when building the winner list (falling back to the full union only if no pot was contested at all, so the title can never render empty) and quotes the sum of the contested pots instead of the whole pot. A second facet: the splash banner shows only the title, so the correct "takes back (uncalled bet)" wording only existed in the hand log — the confusing part was visible for 3.2 seconds while the truth sat one screen below. Also fixed in passing: refund entries in the engine carried the wrong pot index (an inner loop variable shadowed it). Lesson: a refund is a return of your own chips, not a win — every list that names winners must exclude it, and the banner is the one place that didn't.

This release also re-measures the Rohan aggression threshold the v1.8.209 bot retune moved: Rohan's true aggression rose from ~3.9% to ~6.8% (his sets now lead), so the 8% bar sat ~2 sigma above the mean and flaked (81/1003 = 8.07%). Measured 10×60-hand runs (mean 6.76%, sd 0.57%) plus a 600-hand run (6.35%), the bar moves to 10% — mean + 5 sigma, same discipline as the v1.8.182 audit. A bot retune moves test thresholds too.

## [1.8.209] — Bots play like people instead of calling everything

Five bots played 100% of hands first-in — lag, amogh, nathan, station, and bully never folded a single hand, because the cheap-call branch widened loose bots to tier 6 and the limp branch auto-called everything at tier+1. Maniac raised 95.2% of all hands. Facing raises was just as automatic: lag auto-called 80% of any raise with tier 3 or better (AQo vs a 7x re-raise 91%), and the stack discount let deep stacks call anything (donald called Q9s/A2o vs 3x ~98%, alice A5s 98.3%). Postflop, everyone bet 100% with top, second, or weak pair when checked to, at one fixed size per bot; nut flush draws semi-bluffed 91–100%; Rohan never led anything, even sets. Amogh shoved aces 95% of the time facing a 3x open — a 100bb shove against a 3bb open.

The retune keeps every personality but makes each one a plausible human of its type. First-in is now a mixed strategy: top-tier hands raise with probability 0.55/0.30 instead of always, limping is a probability band by tier and position — lag 100% to 43.1% VPIP, station 100% to 50.1%, maniac PFR 95.2% to 65.2%, and the ordering rock < shark < lag < station < maniac now holds (7.3 < 25.8 < 43.1 < 50.1 < 70.5). Facing raises is price-sensitive: the stack discount is capped to pairs/suited hands at need under 0.42, lag's auto-call only applies to raises under 7x, and 3-bet probability scales down by tier — 72o now folds to big raises (0% for tight bots, ~10% for the loose ones). Postflop leading mixes by hand class (monsters bet big, medium pairs ~45–70%, draws semi-bluff ~25–60%) with sizes jittered ±15% instead of one readable fraction per bot; Rohan's monster threshold drops to 0.60 so his sets lead ~64–70% while Nathan still traps at 0%; Amogh shoves premiums 55% and checks draws 35% (desc updated). The old bots taught two losing lessons — "everyone calls everything, so just wait for the nuts" and "bet 100% when checked to" — both false against humans. The new ones reward selective aggression, price-aware calling, and folding to strength, while each stays exploitable in the right way: the station still calls down light, the maniac still blasts, the trappers still trap. Lesson: a bot that never folds teaches the hero to never bluff, and a bot that always bets teaches the hero to never check — measure the rates, then mix the strategy.

## [1.8.208] — A facing raise that is the whole stack says all-in

With the nuts and 1,200 chips, facing a 400 bet, the coach said "Raise for value to ~1,200 (~3× their bet)" — but 1,200 was the whole stack, so the advice was an all-in wearing a 3× label. The same mislabel sat in the draw raise (900 from 900) and the small-bet raise. The leading bets got this fix in v1.8.192 (a clamped bet that equals the stack says all-in); the three facing-raise branches never did. Each now checks whether its clamped raise equals the legal maximum and says "All-in to ~X — your whole stack, about 3× their bet" when it does, keeping the amount in the same "to ~X" shape so the lab's size check still parses it. The deep-stack messages are untouched. Lesson: a raise to your whole stack is an all-in whatever the multiple says — label the commitment, not the arithmetic.

## [1.8.207] — An all-in re-raise is priced, not folded on stack depth

Jacks folded to a Maniac's all-in re-raise — at 72% equity against a 50% price, a 22-point edge thrown away. The tier-2 branch gated every call on 40bb of effective stack behind, and an all-in villain has no stack, so the gate read zero and folded — the same hole the second-re-raise branch closed in v1.8.188, one raise earlier. Ace Queen suited folded the same way at 64%. A new guard sits between the premium branch and the tier-2 branch: when no raise is left (the villain is all-in) and the hand is tier 2-4, call exactly when the raw equity against the re-raise range clears the price, fold when it doesn't — JJ vs Rock still folds at 28%. Raw equity on purpose: implied-odds credit and reverse-implied debit are postflop concepts, and there are no future streets when the villain is already all-in; the second-re-raise branch prices its all-ins the same way. Small pairs keep their own branch (its equity fallback already prices all-ins), and the non-all-in 3-bet path is untouched — JJ vs a Maniac 3-bet to 90 still calls on depth and position. Lesson: stack-depth gates answer "can I play postflop" — when there is no postflop, only the price answers.

## [1.8.206] — A playable hand isolates one player who just called, from any seat

Ace Queen in middle position against a single player who just called got a flat "Fold — don't just call behind." But one player who just called is the classic isolate spot: their range is capped and weak, and a raise either takes the pot down now or plays heads-up against it. The tier-3 isolate branch only fired in position, so the same hand raised on the button and folded in middle position — and backwards besides: two or more players who just called in middle position already raised through the late/middle branch, so the single-limper case was the only one folding. The branch now also fires against exactly one limper, with its own message ("one player who just called rarely has much, and your hand is ahead of their range") instead of the false "you have position." Two-plus limpers out of position are untouched. Lesson: position against the button is not position against the limper — one weak range in front of you is a raise, not a fold.

## [1.8.205] — A small bet after shown strength is not a weak bet

Top pair raised Rock's small turn bet — and the verdict contradicted itself in one message: "usually a marginal hand begging for a cheap showdown" next to its own range read, "V shows strength — and from a tight player that almost always means a big hand." Rock had bet 3/4 pot on the flop, then 1/8 pot on the turn; the small-bet raise branch never looked at what he had already shown. Measured against the engine, the raise is worse than the message: Rock folds 0/200 to it with every pair (AQ, KQ, QJ, Q9, sets, middle pair) and only folds pure air — it never "takes it away" from a hand that matters, and his opening range on that board is overpairs, top pair with a better kicker, and sets, all ahead of QJ. A new `villainShowedStrength` scan reads the timeline: a 0.7x-pot-or-bigger bet on an earlier street, or a preflop raise from a tight player, means the small bet is a trap or a blocker bet, not weakness — and the raise branch skips it, falling through to the equity call (62% vs a 10% price). Scoped on purpose: the capped-range raise still fires, a wide player's preflop raise doesn't count as strength (LAG still gets raised), and the never-raising trappers keep their value raise. Lesson: a small bet means weakness only when nothing stronger was shown first — read the whole hand, not the last bet.

## [1.8.204] — The solver lab stops redeclaring its loop counter

The daily health check caught `npx eslint js/ tests/` failing on `tests/solver-lab.js`: `seededGrossEq` declared `var i` twice in one function scope — once for the name hash, once for the facing-preflop caller loop. JavaScript hoists both to the same variable, so the code ran fine, but the lint gate is a gate: a red lint run means the tree is not shippable. The second loop now uses `j`. Lesson: `var` redeclares silently — in a file full of `var` loops, a reused counter name is a lint failure waiting for the next edit that adds one.

## [1.8.203] — A bluff re-raise needs a wide range and a pressured stack

The suited-ace bluff 3-bet fired whenever the villain's generic foldiness topped 0.5 — but foldiness does not predict folding to this raise. Measured against the engine: Rock folds 0/200 to a 3-bet to 90 with every hand in his opening range (QQ, AKo, AQs, KQs, JJ, TT — 0/1200 total), and so do LAG and Pro deep, because a small 3-bet costs ~31% of the pot and their whole range is priced in. The bluff was worth about −52 chips against Rock (never folds, 4-bets a third of the time). Two gates do predict folds in the engine: the opener is wide (open tier 4 or wider) and the raise pressures their stack — the call cost is at least 12% of their stack, the engine's expensive-call line where its stack discount hits zero. Shallow, Maniac's 72o folds 197/200 and LAG folds 15–21% of weak hands; deep, nobody folds. The branch now requires both gates, which inverts the old one: Rock (foldy 0.8, tight range) no longer qualifies, Maniac (foldy 0.35, wide range) does when shallow. The message drops the false "folds too much" and says why it works. Lesson: a trait is not a prediction — gate a bluff on the mechanism that makes the villain fold (range width + stack pressure), verified against the engine that decides.

## [1.8.202] — Callers in front dilute a preflop call too

The v1.8.199 fix only covered postflop: preflop, the coach still priced a facing-open call heads-up against the opener, then added a flat +0.04 to the threshold for multiway. With Rock opening 3x and two players already in, ATo quoted 28% against a 26% threshold and called — but the true multiway equity is 15% against a 22% need, a losing call worth about 10 chips; KQo the same at 25% quoted vs 17% true. The coach now prices the call against the opener plus one tier-4 calling range per caller in front (5000 sims), so both hands fold — while Jack Ten suited against LAG with the same two callers still calls at 31%, because the implied-odds credit for a suited connector in position is real. The +0.04 threshold bump stays: it prices the players still to act behind, and the dilution prices the callers already in — two different costs, not one. Lesson: the same bug lived in three places (postflop dilution, leak tracker, preflop facing-open) because each priced the hand against one opponent and patched the rest with a constant — a constant cannot replace the equity.

## [1.8.201] — A short-stack reshove is priced, not charted

At 10bb in a tournament, the coach told the hero to reshove Ace Jack, Ace Queen, Jacks and Tens over Rock's open — because the push/fold chart says those hands shove first-in. But a reshove is not a first-in shove: Rock's opening range is premiums only, and he calls every reshove (his call-push tier is his whole opening range), so there is no fold equity and the hand has to win on equity alone. Priced that way, AJ is 32% against a 47% break-even (about 31 chips worse than folding), AQ 38%, JJ 46%, TT 39% — all losing. Tier 2-3 hands now reshove only when their equity against the raiser's range clears the no-fold-equity break-even by 3 points (5000 sims, the same margin as the strong-call rule): AJ vs LAG still shoves at 53%, AKs still auto-shoves as a tier-1 premium, and even AKo folds against Rock at 47% — exactly break-even, and a break-even shove with no fold equity is a fold. Lesson: a chart answers "what shoves first-in" — facing a raise, the raiser's range is the question, and the gap concept is just equity vs that range.

## [1.8.200] — The leak tracker stops calling correct multiway folds weak

The same tier-0 error from v1.8.199 lived in the leak tracker: it priced every fold heads-up against the bettor's range, even with a caller ahead. Folding a weak pair to LAG's 250-into-500 turn bet with a player already in flagged as a "weak fold" — heads-up equity is 55% against a 30% line — but the true multiway equity is 25%, below the line, so the fold was correct and the tracker was scolding the player for playing well. The tracker now dilutes multiway equity with the same caller-ahead tier-3 model as the coach, so the same fold flags heads-up (55% vs a 35% line) and stays silent multiway. Lesson: a flag that fires on the wrong model teaches the wrong lesson — the tracker and the coach must price the same hand the same way.

## [1.8.199] — A player who called ahead is not a random hand

Second pair called Rock's 400-into-500 turn bet with a player already in behind it: the coach quoted 32% equity against a 24% price. The true equity is about 19% — the multiway dilution modeled every non-bettor as a random two cards (tier 0), but a player who called the bet has a calling range, not a random one, and random hands are much weaker than calling ranges. The same error inflated a weak pair to 24% against a 21% price (true 18%). The dilution now gives each player who called ahead a tier-3 calling range and keeps tier 0 only for players who have not acted yet; the +5 threshold bump for a call ahead stays, pricing the players still to act behind. Both probe spots now fold, top pair with a caller ahead still calls (59% vs 18%), and the lab's gross check and pot math mirror the coach — its reference equity uses tier 3 for callers ahead and its pot includes their bets, so the check cannot agree with the old model. Lesson: a call is information — model the caller by what the call means, not by the deck average.

## [1.8.198] — No semi-bluff raise into a range that just showed strength

With the nut flush draw facing Rock's 3/4-pot turn bet, the coach advised a semi-bluff raise to 900, assuming Rock folds — his generic fold-to-raise rate is 0.8. A headless probe measured the real behavior: Rock folds top pair 0 times in 200 trials after betting 3/4 pot (QJ, Q9 and AQ all call or re-raise; only his sets ever raise). The generic foldy (1 − stubborn) describes how a profile folds in general, not how a player who just bet big with a strong hand folds to a raise — with zero fold equity the raise is worth about 160 chips less than calling. The draw-raise branch now skips strong and polarized ranges and falls through to the pot-odds call (57% vs a 30% price). The wide-range draw still raises to 900 in the lab, and the probe that measured Rock's 0/200 folds is kept at hidden_files/rock-fold-probe.js. Lesson: profile fold rates are not in-hand fold rates — measure the fold rate in the actual spot before trusting a semi-bluff.

## [1.8.197] — Raise the near-nuts for value vs a station trapper's small bet

Trip Queens called Nathan's small river bet instead of raising it, leaving value on the table: the passive-trapper block (v1.8.146) suppresses the small-bet raise against players who never raise and almost never bluff, on the logic that raising folds out worse hands and gets called by better ones. That logic assumes the villain folds — but Nathan is a calling station (stubborn 0.9, calls down with everything), so a raise keeps all his worse hands in and gets paid by them. The block now lifts when the villain is a station (folds 25% or less) and the coach's own equity crushes his range (90% or better): trip Queens raise to 450 for value with their own message, while the v1.8.146 overpair control still calls at 82% equity. The lab gains the raise spot (size-pinned, "for value" wording asserted) and the scenario test pins the two-part gate.

## [1.8.196] — Squeeze sizing adds 1x per caller in front

With Ace King suited facing Rock's 3x open and one caller in front, the coach re-raised to 90 — the same 3x it advises with no caller. That gives the caller (and the opener) too good a price to fold: a squeeze has to charge the extra money already in the pot. The value 3-bet is now 3x the open in position (4x out of position) plus 1x per caller in front, so AKs squeezes to 120 with one caller and stays 90 with none — the same "plus 1x per limper" logic the iso-raise already uses. The lesson states the caller rule instead of just the base multiple. The lab gains both size-pinned spots (facing-raise kind, so the size itself is asserted).

## [1.8.195] — A tight player's pot-sized river bet folds one pair

Top pair called Rock's pot-sized river bet at a quoted 59% equity — but that figure comes from the tier-3 range pool, which is full of hands a tight player would never bet pot with (underpairs, missed draws, worse kickers). Against Rock's actual pot-bet range — better kickers, sets, two pairs, almost no bluffs at a 0.02 bluff frequency — top pair wins roughly a quarter of the time against a 33% price, so the call loses about 240 chips. The existing guard only folded to overbets (above 1.2x pot); it now also folds one pair or weaker to a pot-sized ('large', 0.8–1.2x) river bet from a tight player. Scoped deliberately: trips still call (94% in the lab), and the extension is river-only — the same guard on the turn would wrongly fold the multiway top-pair call the lab already pins. The lab gains the fold spot and the trips control.

## [1.8.194] — The lean call needs a real bluffer, not just a wide range

A probe caught the coach calling a gutshot and ace-high into Rock's half-pot turn bet, citing "V bluffs a lot" — Rock's bluff frequency is 0.02. The lean-call branch fired when the villain's range was labeled 'wide' OR he bluffed a lot, but a wide range is not a bluffing range: the looseness is already priced into the call threshold (a 6-point discount for wide ranges), so the extra 10-point lean window double-counted it and the message stated a false reason. The branch now fires only when the villain actually bluffs a lot (bluff frequency above 0.5). Both probe spots now fold (gutshot at 14% vs a 25% price, ace-high at 10%), and the wide-range lean still works where it belongs — LAG's gutshot still calls on the math. The lab gains both spots with seeded gross checks, and the scenario test pins the condition literally.

## [1.8.193] — The weak-fold flag is priced against the pot odds

The 1.8.189 CI run failed on the leak tracker's weak-fold check, and the cause was a knife-edge threshold, not the coach: folding second pair to Rock's small river bet flagged a weak fold only 88 times in 100 runs, because the flag fired on a fixed 35% equity line while the spot's true equity is 37.9% ± 2.0 points at 500 sims — a 1.5-sigma margin. The flag now fires when equity clears the price plus 10 points (need + 0.10), the same equity-vs-price math the coach uses everywhere else; the fixed line was the one place that priced a fold without pricing the bet. The leak tracker's range estimate also runs 2000 sims now, so the Rock spot sits ~7 sigma above its flag line: measured 100/100 flags, with Alice still 0/100 and Maniac 100/100. The scenario test pins the rule literally, so a return to the fixed line fails the build. This release also ships the unpushed 1.8.192 content (leading-bet stack clamp, facing-open sims to 5000, sim-count pin) — 1.8.192 itself never went live.

Two automation fixes ride along. First, CI diagnosis is now one stable tool, `hidden_files/ci-diagnose.py` (check/jobs/steps/checks/logs): every CI failure had been spawning a brand-new one-off script, and each novel command triggered a fresh permission card for Kevin — that was the "keeps asking for permission to read daily improvement.txt" spam (there is no such file; the cards were exec approvals for new CI-log scripts). Second, loop workers must never read, open, or edit the cron definition or anything under `~/workspace/cron.d/` — lessons go only to the daily memory log and repo AGENTS.md.

## [1.8.192] — A leading bet can never exceed your stack

A probe caught the coach advising an impossible bet: trips on a paired board at SPR 0.5 got "bet ⅔ pot (1,340)" from a 1,000-chip stack. The value-bet branch computed a fraction of the pot and never clamped it to the stack; its all-in shortcut only fired when the computed bet was SMALL relative to the stack, so the exact case that needed it — a big fraction-of-pot bet at low SPR — fell through with an illegal amount. The same unclamped half-pot formula sat in three more leading branches (semi-bluff, second pair, bluff): at SPR 0.33 all three advised 1,500 from a 1,000 stack. All four amounts are now clamped to the hero's stack, and when the clamped bet IS the whole stack the message says all-in instead of a fraction-of-pot label. The lab gains two low-SPR spots pinning the 1,000 all-in, and the advice test pins the trips case (it fails on the old code, which advises 1,340).

This version also corrects v1.8.191's stability fix. The 2000-sim change cut the T9s flip rate from 25% to ~12%, not to ~2% as first measured — the spot sits ~1 point from the lean boundary, the honest-limit zone where no sim count stabilizes it — and the 20-run stability test that shipped with it flaked on CI and locally (~8-14% per run), failing the 191 CI run. The facing-open equity now runs 5000 sims (flip rate ~5% on the worst spot), the flaky test is removed, and the sim count is pinned literally in the scenario test instead. Lesson: measure flip rates with a probe; never gate a ~1-point-edge spot with a binary run-count test.

## [1.8.191] — Borderline preflop calls stop flip-flopping

A probe caught the facing-open branch giving different advice on identical spots: T9s against Alice's 6x open called 5 times in 20 runs and folded 15 — same cards, same bet, different answer. The branch has two nearby decision boundaries (the strong-call price and the in-position close-call lean 5 points below it), so the 500-sim equity noise (about 2 points) flipped the lean on borderline suited hands. The facing-open equity now runs 2000 sims, which narrows the noise to about 1 point: the same three spots now call 1 time in 60 runs total, down from 12. A 20-run stability test pins the T9s spot (at most 2 calls in 20) — it fails on the old 500-sim code. This is an exception to the 500-sim rule, not a new rule: the other facing branches have a single boundary and stay at 500.

## [1.8.190] — The lab now gross-checks preflop calls and folds

The solver lab's gross-EV check only covered postflop facing spots, so the preflop branches — the ones that price re-raises — had no tripwire against a grossly wrong call or fold. The check now extends to preflop: 20 spots opted in (3-bets, 4-bets, big opens and shoves against Rock and Maniac), each priced against the same tier the coach uses (the villain's re-raise tier, since a 6x open is priced as a re-raise). The check uses a 20-point band, so it only fires on a genuinely wrong decision, not on close judgment calls or Monte Carlo noise. It would have caught yesterday's 4-bet bug: before that fix the coach folded AKo to a Maniac re-raise at 64% seeded equity against a 40% price. Spots that rest on non-range factors — set-mines, bluff re-raises, isolates — stay out, per the lab's scope rule.

## [1.8.189] — The river veto stops repeating itself

The daily eval failed on tone: a river veto fold ran 644 characters, past the 500-char panel limit. The message said the same thing twice — "almost never bluffs" and then "this is his first big bet of the hand, and from him that is a monster far more often than a bluff". The redundant clause is cut; the veto now says the read once and spends the saved words on the math. A length probe over 488 coach messages confirms the fix: the longest veto message drops from 547 to 472 characters and nothing exceeds 500. The two veto lab spots now carry a 420-char message budget, and the river-trap test pins it, so a future wording change that re-bloats the veto fails the build instead of the eval.

## [1.8.188] — Second re-raises are priced, not auto-played

Facing a second re-raise, the coach auto-shoved every premium and auto-folded everything else — and both defaults were wrong at the edges. A probe priced both against the villain's own re-raise range (their 3-bet tier, 500 sims): QQ shoving over Rock's 4-bet to 300 is ~29% against his tight range while the shove needs ~47% to break even even if he never folds — about 700 chips worse than folding. And JJ folds to a Maniac's 4-bet at ~72% equity against a 25% price, a 47-point edge thrown away; AKo, AQs, TT, AQo and 99 fold the same way. Now the premium shoves only when its equity clears the shove break-even (priced as if the villain calls with his whole range — a conservative bar, since any folds only help), otherwise it falls through to the same call/fold pricing as an all-in re-raise; strong hands (tier 2–4) call when their equity clears the price (10 points more out of position, 30bb or deeper, with the pair set-mining escape kept), and call an all-in re-raise on pure equity. Tight re-raisers still fold everything: AKo vs Rock is ~35% at a 43% price. The lab gains six spots (a priced fold, two wide-range calls, a wide-range shove, an all-in call and an all-in fold) and the old '4bet-rock-qq-raise' spot becomes a fold — it was pinning the bug.

## [1.8.187] — Loop docs: the full push.py invocation, written down

The exact push.py call — owner, repo, branch, message, then
`repo-path:local-path` pairs — was only in the connector doc, not in
the repo's own loop notes. An invocation with only file pairs 404s on
the refs lookup (the first pair is read as the owner) and lands
nothing; the full form is now recorded in AGENTS.md so the next
session doesn't re-derive it.

## [1.8.186] — The coach taps you on the shoulder on mobile

On mobile the coach lived behind a tab with no signal: new advice
arrived silently, and the first-run intro was written into a side
panel a phone never shows, then marked "seen" at the first hero
action whether the player ever saw it or not. Now a gold dot appears
on the Coach tab the moment new advice (or the intro) arrives, and it
stays until the tab is opened. The intro also stops pretending it was
seen: on a phone it keeps coming back at each hand start, with the
dot, until the player opens the Coach tab or taps "Got it" — opening
the tab counts as finding the coach. Desktop is unchanged: the side
panel is visible, so the intro is still marked seen at the first hero
action. The coach-intro test covers both paths, including a
break-injection check (disabling the dot fails exactly the two
dot assertions).

## [1.8.185] — Plain language everywhere a beginner reads

A fresh-eyes pass against the app's original goal — a fun, simple way
to get better at poker and discover how your friends play — found the
coach speaking a dialect beginners don't. The coach, recap, leak
notes, bot descriptions, and stats tooltips now say everything in
plain words: "iso-raise", "limpers", "dead money", "implied odds",
"reverse implied odds", "chase a set", and "set-mining" are gone from
every message the player reads, replaced with what they mean ("raise
over the players who just called", "chase three of a kind", "you won't
win enough later when you hit"). All 14 bots now have their own
specific exploit line (pro, nit, bully, and gambler were falling back
to generic lines), and three dead exploit keys (grinder, bubble, and a
duplicate swimkev) are deleted. The Learn glossary gains the eight
terms the coach used to assume: limp, set, dead money, capped range,
overbet, air, the nuts, bluff-catch. The Stats hint stops misreading a
table-presence count as head-to-head ("Hands played with each bot style
at the table — not head-to-head results"), Learn rule 7 says "Coach
panel (Coach tab on mobile)" because desktop has no Coach tab, the
stale mobile-screenshot TODO leaves the README, and the ROADMAP
playtest checklist notes which modes are flag-gated. The jargon test
now scans recap lines, exploit lines, bot copy, and stats tooltips —
not just coach verdicts — so the plain language stays plain. The
README's "2,000+ test assertions" was also verified, not just asserted:
the 1.8.183 suite run passed 5,188 assertions with zero failures.

## [1.8.184] — Air pricing runs 500 sims, like every other facing branch

The last 300-sim estimate in the facing branch was the air mixture:
when the hero holds no pair, the coach prices the villain's betting
range as a blend of made hands and bluffs, and both halves ran 300
samples. A probe showed the noise directly — AKo against Nathan's
60-into-500 turn bet quoted 8–17% over 20 identical runs and flipped
call/fold 11/9. Both halves now run 500 and the message says so; the
same probe quotes 10–14% (a 4-point band, not 9). The spot's true edge
is only about a point, so it still flips sometimes — the fix narrows
the noise, it doesn't manufacture an edge that isn't there. A new lab
spot pins an air call at a 30 bet, where the margin is comfortable.
With this, every equity estimate that feeds a call/fold boundary in the
coach, the leak tracker, and the facing branches runs 500 sims; 150 and
300 survive only for report-only figures.

## [1.8.183] — Multiway facing equity runs 500 sims; two CI flakes fixed

Two red CI runs in a row, two different causes. First, the river-trap
test flaked on CI (v1.8.182): the nut-draw control on an unpaired board
folds about 1 run in 20 — its multiway diluted equity (31–40%) sits
about 2 points above the 29% price, and the multiway sim still ran 300
samples while every other facing branch runs 500. The multiway sim now
runs 500, and the control spot is re-margined to a 200 bet (22% price,
equity 34–40%, 20/20 calls) so the test no longer rests on a coin flip;
the paired-board fold is unchanged at 20/20. Second, the flagged-modes
test timed out in stage 2 on CI (v1.8.181): the heads-up hand took over
120 seconds on the runner while 23 local runs all finish in 22–25
seconds, and no stall reproduces locally — the equity paths are bounded
(the range sims run a fixed iteration count, a leak flag only writes a
log line). The tick budget widens from 300 to 600 (240 seconds), so a
slow-but-progressing hand passes while a genuine stall still fails.
A new lab spot pins a multiway top-pair call.

## [1.8.182] — Eleven flaky thresholds, measured and moved to 5 sigma

The "tests failed" emails came from red intermediate commits, and the
audit behind this release measured every rate and Monte Carlo threshold
in the suite to find which ones could actually flake. Eleven sat under
5 sigma from their true mean. The fixes, each with its measured mean:
Rock 3-bets Jacks 16.0 +/- 3.8 per 200, so the cap moves 30 to 40
(a TAG-like 87 still fails loudly); tier-6 vs random runs 2000 sims
instead of 500; trip aces vs tier-2 runs 500 sims with the bar at 0.83
(measured 0.902 +/- 0.014); Amogh's postflop bet band widens to 2–36
per 60 (was 3–30), his shove rate to over 0.40 (was 0.50), his bombs
to over 8 (was 10); Rohan's aggression cap moves 0.07 to 0.08
(measured 4.35%); 72o equity cap moves 0.45 to 0.48 (measured 0.355);
Alice ATs continuation moves 165 to 160 per 200 (re-measured 182.6
+/- 3.9, 5.8 sigma); and the two closest solver-lab spots get room —
the air-vs-Nathan call drops to a 15 bet, the 10x Rock open becomes a
12x open at 120. Nothing about the coach's advice changed; the tests
just stopped crying wolf. The full audit lives in
hidden_files/threshold-audit-report.md.

## [1.8.181] — The leak tracker now prices the villain's range, not a random hand

The leak tracker still estimated equity against random hands — the exact
pattern Kevin banned for facing bets. It showed up as two opposite
failures, measured on the turn and river: Jack-nine overcards calling
Rock's big turn bet looked fine (about 30% vs a random hand, above the
28% bad-chase bar) while winning only about 6% against his strong range,
so a real bad chase was never flagged; and folding second pair to Alice's
small river bet was flagged a weak fold (about 62% vs a random hand)
while winning only about 22% against her tight range, so a correct fold
was flagged. The tracker now mirrors the coach's facing-branch tier
logic — the villain's betting range from the hand timeline, priced at
500 sims — with a random-hand fallback that also runs 500 sims. Three
regression tests pin it: the bad chase flags, the Alice fold does not,
and the same fold against a Maniac still flags (about 60%). The coach's
own advice is unchanged; only the post-hand leak labels got honest.

## [1.8.180] — Out of position, a re-raise call needs a big edge

The facing-re-raise branches required position for any equity-based
call — so Jacks against a Maniac's re-raise folded out of position at
a 31% price while winning about 74% against his wide range, and the
identical hand called in position. Position is worth something, but not
43 points of equity. Now the call is allowed out of position when the
equity clears the price by 10 points (the position discount); a small
edge still folds, and a tight re-raiser still folds everything (Jacks
vs Rock: about 25%). The 15x set-mining escape is unchanged and
position-independent. The message says plainly when the call is made
out of position on a big edge, and set-mining calls now say so instead
of claiming the hand "flops well". Lab gains two out-of-position spots
(call vs Maniac, fold vs Rock).

## [1.8.179] — Postflop facing equity runs 500 sims, not 150

The postflop facing-bet branch still estimated equity on 150 Monte Carlo
sims while the preflop branches had moved to 500 (v1.8.176) — and a probe
caught the same failure mode: second pair against a big bet from a tight
player quoted 32–49% over 20 identical runs and flip-flopped call/fold
2 times in 20. Same spot, same cards, different advice. All three facing
equity calls now run 500 sims; the probe repeats 20/20 call with a
narrower 38–49% band, and the lab gains a `facing-2ndpair-rock-call`
spot. The message now says "simulated 500×" to match.

## [1.8.178] — Repair: the 1.8.177 push missed js/app.js

The v1.8.177 push listed every changed file except js/app.js, which the
version bump had also touched — so the live site served version.txt
1.8.177 against APP_VERSION 1.8.176 and the sw-test failed on CI. This
release pushes the complete file set at a new version so the cache
busters invalidate cleanly. No coach logic changed. Lesson recorded:
the push list is the changed files plus ALL six files the bump touches
(version.txt, app.js, package.json, sw.js, index.html, README.md) —
"unchanged logic" does not mean "untouched by the bump".

## [1.8.177] — CI repair: Alice defense threshold was flaking on noise

The v1.8.176 CI run failed on alice-defense-test: ATs continued 168/200
against a >=170 threshold. The test loads only the engine and the bots,
so no coach change in this run could have caused it — and 20 local runs
measure the true rate at ~184/200 (sigma ~4), putting the old threshold
only ~3.6 sigma below the mean. New threshold 165 (mean minus ~5 sigma):
it still fails decisively if the v1.8.95 facingBig regression ever
returns, but no longer flakes on sampling noise. No coach logic changed.

## [1.8.176] — Premiums are priced, not auto-called, against a 4-bet shove

The facing-4bet branch auto-called every tier-1 hand when it could not
raise — so QQ called a tight player's 4-bet shove at a 45% price while
winning about 28% against the strong range a second re-raise represents.
New: when the second re-raise is an all-in, the premium calls only when
its equity against the villain's strong range clears the price — AA
(about 80%) calls, QQ folds, and a normal 4-bet is unaffected: QQ still
shoves 2,700 over a 4-bet to 300. The lab gains a fold spot, a call spot,
and a 4-bet control. Also in this release: the facing-open equity now
uses 500 sims like the 3-bet and 4-bet branches — the old 150-sim draw
flipped the open-55-ahead lab spot about one run in ten, since 55's edge
over the call threshold was barely one standard deviation.

## [1.8.175] — Premiums are priced, not auto-called, against a 3-bet shove

The facing-3bet branch auto-called every tier-1 hand when it could not
re-raise — so QQ called a tight player's 3-bet shove at a 50% price while
winning about 28% against the tier-1 range a shove represents (about
−1,250 chips of EV), and AKs called at about 37%. The lesson even told
the player never to fold QQ or better to a single all-in. New: when the
re-raise is an all-in, the premium calls only when its equity against the
3-bet range clears the price — AA (about 80%) and KK (about 52%) still
call, QQ and AKs fold, and a wide shover's QQ still calls at about 78%.
A normal 3-bet is unaffected: QQ still 4-bets to 207. The lab gains a
fold spot, a call spot, and a 4-bet control.

## [1.8.174] — Iso raises scale with the limper count

The iso-raise was a flat 4× the blind no matter how many limpers were
in the pot — so with three limpers and 45 of dead money, AA raised to 40
and gave every limper a cheap flop. Standard sizing is 3× the blind plus
1× per limper. New: the iso is 3bb + 1bb per limper (40 with one limper,
unchanged; 60 with three), clamped to the legal raise range, and the
message states the multiple. The lab gains a 3-limper spot pinning 60 and
a 1-limper control pinning 40.

## [1.8.173] — No bluff 3-bet into a big open

The suited-ace bluff 3-bet fired whenever the villain folds a lot, no
matter the size of the open — so A5s bluff-raised to 240 against Rock's
8x open, risking 240 to win 95 against a range with almost nothing left
to fold. A bluff needs about 72% folds to break even there, and an 8x
opener has already defined a strong range. New: the bluff 3-bet is gated
off for big opens (6x the blind or more, including shoves), the same
threshold v1.8.172 uses for pricing. A 3x open is unaffected: A5s still
bluff-raises to 90 there. The lab gains a fold spot and a control spot.

## [1.8.172] — A big open is a strong range, not an open range

The facing-open branch priced every open against the villain's generic
open range, ignoring the size of the open. So QQ called a tight player's
300bb shove at a 50% price while winning about 28% against the tier-1
range a shove actually represents (about −1,300 chips of EV), and
re-raised a 10x open for value into the same range. Worse, a 20bb shove
got a "re-raise to 600" — a raise into a player who is all-in and cannot
fold. New: an open of 6x the blind or more, or any open from a player
left with no stack, is priced against the villain's 3-bet (strong) range
instead of the open range; premiums only 3-bet a big open when ahead of
that strong range (AA still re-raises a 10x open, QQ folds it), and the
coach never advises a raise into an all-in villain. A wide shover is
unaffected: QQ still calls the maniac's shove at about 76%. The lab gains
four spots pinning the folds, the maniac call, and the AA re-raise.

## [1.8.171] — Small pairs call when ahead of a wide range

The 15x set-mining rule was the only way a small pair could continue
facing a raise — so 99 folded to a maniac's 3-bet to 200 despite 67%
equity against the maniac's wide range at a 41% price, and 55 folded
to a maniac's 20bb open despite being a favorite. A pair that is ahead
unimproved does not need the set. New: in both the facing-3bet and
facing-open small-pair branches, the pair also calls when its equity
against the villain's range clears the price. The 15x rule stays for
tight ranges, where the pair is behind unimproved and only the set
pays. The facing-open branch now computes its equity before the
small-pair branch (it used to return before the equity was ever
calculated), so the pair can actually use it. The lab gains a 3-bet
spot and an open spot pinning the calls.

Verified: all 18 spot-checks across the previously flagged 3-bet hands
now match (99 vs maniac calls; KQs, 76s, JTs, A5s, JJ, AQo vs tight
3-bets still fold).

## [1.8.170] — Facing-3bet calls respect pot odds

The facing-3bet branch called medium pairs and playable hands in
position whenever the stacks were deep — it never looked at the price.
So JJ called a rock's 3-bet to 200 needing 41% with ~25% equity, and
AQo, KQs, 76s, JTs and A5s all called 3-bets needing 35–41% with
20–26% equity. New: the branch prices the hand against the villain's
3-bet range (500-sim equity, halved implied-odds credit — a 3-bettor's
tight range pays off less and dominates more than an opener's) and
calls only when that clears the need. Tier-2 pairs keep their
set-mining escape hatch: JJ still calls a 3-bet to 90, where 15x the
call sits behind, and folds the 3-bet to 200, where it does not. The
lab gains three preflop spots pinning the fold, the fold, and the
control call.

Verified: the facing-3bet sweep that found this now reports 2 gross
flags across 540 spots (was 30) — both are the small-pair-vs-wide-range
case fixed in the next iteration.

## [1.8.169] — The bluffer lean never overrides diluted multiway equity

The postflop "call lighter vs a heavy bluffer" branch lets the coach
call up to 10 points below the pot-odds threshold when the villain
bluffs a lot. That is a heads-up adjustment: it assumes the only
question is whether the bettor is bluffing. In a multiway pot the
equity is already diluted by the shared-runout sim (you must beat
everyone still in), so the lean double-counts the bluff factor on top
of a number that already prices it — Ace-King high in a three-way pot
quoted 24% against a maniac's bet and called a 30% price; a weak pair
quoted 23% and called the same price. New: the lean branch is gated
off whenever the equity came from the multiway dilution sim. The
heads-up lean is unchanged (no probe found a heads-up lean error), and
the strong-call branch is untouched. The lab gains a three-way
maniac spot that folds.

Verified: the multiway sweep that found this now reports zero gross
flags across 576 spots (was 11).

## [1.8.168] — Multiway means three or more players in the pot

`isMultiway()` required three live opponents (four or more players
total), so a three-player pot — hero plus two opponents — was treated
as heads-up everywhere it mattered: the shared-runout dilution sim
never ran, the threshold and reverse-implied-odds adjustments never
applied, and semi-bluffs and thin value bets were allowed as if only
one player had to fold. The equity overstatement was large: Ace-King
high on a queen-high turn quoted 53% against a lag's bet in a
three-way pot, where the true shared-runout equity against both
opponents is about 22% — a fold at a 30% price that the coach called.
The river-veto already treated two opponents as multiway
(`nOpp > 1`), so the facing-bet math disagreed with the veto about
what multiway means. New: multiway is two or more live opponents, so
every multiway adjustment (dilution sim, threshold, reverse implied
odds, bluff bans, value floor, commitment) applies to three-way pots,
and the multiway note shows from three players up. The lab gains two
three-way dilution spots (a flush-draw call and the Ace-King fold).

Verified: the three-way sweep that found this now shows no dilution
misses — the Ace-King turn spot quotes 24% (was 53%) and folds; the
four-way dilution spots are unchanged.

## [1.8.167] — Air is priced against the betting range, not the bluff rate

The v1.8.150 air cap said: with no pair, you only win when the villain
is bluffing, so equity is capped at the villain's bluff frequency plus
0.05. That premise is false for overcard air: Ace-King high on a
queen-high turn beats the weak pairs in a tight player's betting range
about 12% of the time by improving — the bluff rate (2% for a trapper
like Nathan) is not the ceiling, it is one component. The cap folded a
+EV call (50 into 500 needs 8%; the hand wins about 12%) and quoted a
false 7% equity figure for every air hand facing a bet. New: for air
hands, equity is a mixture over the betting range — (1 − bluff rate) ×
equity vs made hands plus bluff rate × equity vs air, each simulated
300× on shared runouts. Two new equity helpers
(`estimateEquityVsMadeRange`, `estimateEquityVsAirRange`) sample the
villain's made and unpaired hands on the current board. The price is
skipped when the range was narrowed by an earlier big call (there the
villain's bet is value, not bluffs, so the narrowed-range sim stands),
and multiway pots keep the shared-runout dilution sim instead. The
message now names the pricing ("simulated 300× vs the hands he bets —
made hands and bluffs").

Verified: Ace-King high vs Nathan's 25-into-500 turn bet now calls at
about 12% vs a 5% price, the same hand vs a 150 bet still folds at
about 12% vs a 23% price, and the narrowed-range spot (villain called
a big bet, then bets) still folds — the mixture does not override a
narrowed value range. The old air-cap lab spot is replaced by the two
new spots; the trap test pins the call at a tiny price and the fold at
a real price.

## [1.8.166] — Coach never advises raise when raise is illegal

The daily eval caught a preflop "raise" advised with toCall 10,
canRaise false — a hero down to 10 chips being told to steal-raise
to 25. The steal and limpers branches never checked legality: both
now return a call for premiums (the last chips still go in ahead)
and a fold otherwise when no raise is possible. The same hole
existed in the tournament shove branch — a short hero facing a
shove was told to "shove" when only call/fold exist — so the
shove verdict now calls it off instead. Every other raise line
already checked canRaise.

## [1.8.165] — One pot-odds convention: the prize is the pot before your call

Preflop pot-odds lines quoted the pot AFTER the call ("Pay 90 to
win 210"), while postflop lines and the river veto quote the pot
before it ("calling 669 to win 1,556" — the pot total in Kevin's
hand). The preflop figure overstated the prize by exactly the call
amount, so a player cross-checking streets saw two different
conventions. Both preflop lines (facing-3bet calls, facing-open
calls) now quote the pot total, matching postflop and the veto;
the need percentage is unchanged and was already correct. The
solver lab gains its first preflop spot, pinning the unified
figure on a facing-3bet medium-pair call.

## [1.8.164] — Short-stack branch keys on the hero's stack, not the effective stack

The tournament short-stack branch ("shove or fold") keyed on the
effective stack — the smaller of hero and villain. So a deep hero
(200bb) facing a 10bb villain was told to shove-or-fold hero's whole
stack, including shoving 2,000 over a short villain's raise. The
push/fold chart is a hero-stack chart, and a deep hero should play
normally against a short villain (with the short stack already
capping implied odds in the normal branches). The branch now keys
on hero's own stack in big blinds; hero-short behavior is
unchanged, since the hero was the minimum there anyway.

## [1.8.163] — Facing-4bet shove states the amount

Every other raise line states its size since 1.8.156/1.8.158, but the
facing-4bet premium line still just said "shove or call it off" with
no number. It now states the all-in total ("shove 2,000"), clamped
to the legal max like the other raise lines. The call branch for a
villain shove is unchanged.

## [1.8.162] — River value hands bet the fraction, never commit-shove

On the river, a strong hand at SPR 1.4 was told to go all-in (140
into a 100 pot) because the pot was "nearly as big as the stack".
That reasoning only works with streets left: a normal bet leaves
almost nothing behind for later streets, so shoving loses nothing.
On the river there are no later streets — a shove only folds the
worse hands the value bet targets, which the coach's own river
value text already says ("a shove would fold those hands out"). The
commitment shove now skips the river entirely, so the same spot
bets 2/3 pot (67) instead. The "puts almost everything in anyway"
line is also gated on the bet actually being most of the stack, so
a small river fraction bet no longer carries it. The low-SPR
shove on earlier streets is unchanged, and the solver lab gains a
river SPR 1.4 value spot that fails pre-fix (All-in 140) and passes
post-fix (bet 67).

## [1.8.161] — Value-bet messages stop repeating the board danger

The daily coach eval flagged two value-bet messages at 513 and 521
characters, over its 500-char tone limit. The cause was stacking: the
value branch explained the board danger twice — once in the sizing
reason ("paired board: a full house beats you, so get value now") and
again in a full vulnerability note ("three of a kind is strong, but a
full house beats it, and the paired board makes full houses
possible..."). The vulnerability notes are now one short clause each
("a full house beats it. If raised big, slow down — that usually
means the full house", same pattern for flush and straight boards),
keeping the danger name and the fold-to-a-raise plan while cutting
about 95 characters. The flagged shape — multiway trips on a paired
board — now renders at 334 characters for the message, 423 for the
full panel. The solver lab gains a tone budget for leading spots
(`maxMsgLen`): the new multiway-trips spot fails at 426 characters
pre-fix and passes post-fix.

## [1.8.160] — Solver lab now fails on gross EV errors, not just wrong actions

The lab's Monte Carlo facing figures were report-only by design:
simulation noise made small EV differences un-failable, so a
coach action could be grossly wrong on EV and still pass as long
as it matched the spot's expected action. Four facing spots
(the dilution trio and the archetype-range spot) are now
gross-checked: a seeded shared-runout simulation (1,000 sims,
fixed seed per spot, deterministic across runs) must agree with
the coach's action within 20 points of equity — far above
simulation noise (~1–2 points), far below a real leak. A
scratch mutation returning 0% equity fails all three call spots
and returning 99% fails the fold spot, so the check is proven to
bite in both directions. The leading-bet guardrail tightens in
the same release: the blanket river-nut exception is gone, so a
future river-nut overbet above 1.5× pot now fails unless a
short-stack or short-SPR exception genuinely applies.

## [1.8.159] — Facing-3bet calls show the pot-odds math

Facing an open, the coach already showed "Pay X to win Y — need
Z%". Facing a re-raise, the three price-sensitive call lines
(medium pair in position, set-mining small pair, playable hand
in position deep) just said "Call" with no price at all — the
player had to trust the call without seeing whether the price
was right. All three now carry the same math line, computed
from the actual call amount and pot: "Pay 90 to win 210 — need
43% to break even" in the regression spot. The fold lines are
unchanged, and the premium all-in call stays a strength call,
not a price call.

## [1.8.158] — Preflop raise advice states the exact chip amount

The postflop raise lines got exact sizes in 1.8.156, but preflop
still said "raise 2.5×", "raise 4×", or "bluff re-raise sometimes"
with no amount. Every preflop raise line now states the raise-to
total: first-in premiums to 25–30 (2.5–3× the blind), steals to
25 (2.5× the blind), isolations to 40 (4× the blind), and the
suited-ace bluff re-raise to 3× the open in position / 4× out of
position, clamped to the legal min/max like the premium re-raise
already was. The strategy is unchanged — only the amount is now
on the screen instead of in the player's head. Regression tests
in the coach-advice suite pin the bluff re-raise at 90 (3× a 30
open) and the steal at 25.

## [1.8.157] — River veto is multiway-diluted: beating one trapper is not beating the table

The river monster veto — fold when a non-bluffer who called a big
bet earlier suddenly bets big on a helpful river — computed its
equity against one opponent's made-hand pool even when other
players were still in. On a blank river that heads-up figure said
call (33% vs a 30% price), but with one more player still to beat
the same hand wins 0% of the time against two made-pool hands.
The veto now uses a new exact multi-opponent made-pool equity
(`estimateEquityVsMadePoolMulti`: exact enumeration for up to
three opponents, a seeded simulation beyond that — never the
power rule, which understates shared-runout equity), and its
message says "beating everyone still in" when diluted. The solver
lab gains the multiway blank-river spot, which folds, against the
heads-up blank-river spot, which still calls.

## [1.8.156] — Facing-raise advice states the exact raise size

Postflop raise recommendations used to say "~3× their bet" with no
chip amount (the nuts) or no size at all (attacking a tiny bet,
semi-bluff raising a draw) — the player had to do the arithmetic
mid-hand. Every postflop raise line now states the raise-to total,
clamped to the legal min/max like the preflop premium re-raise
already did: the nuts raise to 3× the bet, a tiny-bet attack to
3× the bet, a draw semi-bluff raise to 3× the bet. The solver lab
gains a spot for each of the three branches and fails if a raise
line ever ships without a parsable size.

Root cause found on the way: `legalActions` returned NaN for
`minRaiseTo` on any table that never started a hand, because
`lastRaiseSize` is only set in `startHand`. The engine now falls
back to the big blind, so headless tables and the coach's clamp
both get a real number. Also fixed: an ESLint `no-redeclare`
failure in the coach scenarios test (a second `var drawIdx` in a
later block) that the suite had been carrying.

## [1.8.155] — Release repair: 1.8.154 shipped with a stale version identity

1.8.154's push listed every file that release changed except
one the version bump itself touched: bump.sh updates
APP_VERSION in js/app.js, but app.js was not in the push
list because the release had no coach-logic change to it.
Remote therefore kept APP_VERSION 1.8.153 while version.txt
said 1.8.154, and CI's version check failed on the 1.8.154
tip. This release changes nothing about the coach or the
lab — it ships the corrected version identity (app.js
included) so the tip is green again. Lesson recorded for
the daily loop: the push list must include every file the
bump touches, even when the iteration itself did not change
that file. Not counted toward the 20 coach iterations.

## [1.8.154] — Solver-lab leak round: the lab now guards every fix, and its stale spot is fixed

Running the lab against the current coach found the lab itself
had drifted. Its multiway dilution spot still asserted the
pre-1.8.148 fold at a 400 bet — a spot the shared-runout model
later showed is marginal (about a coin flip at a 31% price),
so the lab was passing that spot by luck on some runs and
would have failed it on others. That spot now asserts the
stable 1.8.148 call at a 200 bet, with a weak-pair fold as
the new fold control.

The library also grows to cover every fix since the lab
shipped: the passive-trapper small-bet call, the narrowed
range after an earlier big call, the bluff-frequency cap on
air, the tourney veto, the paired-board draw fold, and the
river value floor — plus game-mode support so tourney
spots can run. The lab passes all spots three runs in a
row, and disabling the river floor makes it fail on that
spot, so the new coverage is proven to bite.

Deep-analysis note: a diagnostic library is only as honest
as its expectations. When the model behind a spot improves,
the spot's expected action must be re-derived from the new
model — keeping the old expectation turns the lab into a
coin flip that sometimes blocks a good coach and sometimes
passes a bad one. The leak round's real find is that drift,
not a new coach error: the coach itself passed every new
spot on the first run.

## [1.8.153] — Geometric sizing part 2: river value bets floor at half pot

Pre-river value sizing is driven by board texture: a dry
board bets small (a quarter pot) because there are few
draws to charge. On the river that logic expires — there
are no draws left, no future cards, and no later street to
win the rest on. Yet the old coach still bet a quarter pot
for value on a dry river board, leaving value on the table
against worse made hands that would call a bigger bet. New:
strong-hand value bets on the river floor at half pot
(wet boards and protection floors already bet more, and
low-stack shoves are unchanged). The message says why —
last street, no draws left to charge — and the sizing line
no longer claims to "charge draws" on a street where none
exist.

Deep-analysis note: river value sizing answers a different
question than flop or turn sizing. Earlier streets balance
charging draws against keeping worse hands in; the river
has only the second half, because every hand left is a made
hand deciding "am I beat?" — and that decision is far less
price-sensitive between a quarter and a half pot than the
old sizing assumed. A worse made hand that calls a quarter
pot almost always calls a half pot too, so the half-pot bet
nearly doubles the value won. The quarter-pot river bet was
texture logic applied one street past its expiry.

Verified: overpair on a dry river board now bets 200 into
400 (half pot) where the old coach bet 100; the same hand
on the turn still bets 100, and a wet river board still
bets two-thirds.

## [1.8.152] — Draw/implied/reverse-implied odds: paired-board draws are draws, with full-house risk

Two stacked bugs, both about draws on paired boards. First,
a classification bug: when the board pairs, the evaluator's
best hand is one pair, and the old hand classifier returned
'air' whenever the hero did not hold the paired rank — even
when the hero held a flush or straight draw. A nut flush
draw on a paired board was therefore treated as a
bluff-catch, and the 1.8.150 air cap crushed its equity to
about 7% against tight players. New: the board-pair branch
checks draws before calling the hand air, so a draw is a
draw even when the board pairs. Second, a reverse-implied
odds gap: the vulnerable-made flag (paired board means full
houses are possible) covered only made trips and two pair,
not draws. A flush draw on a paired board can hit its flush
and still lose to a boat, and tight players hold boats
often. New: the flag covers draws too, so nut draws on
paired boards now carry the full-house penalty instead of
the old zero (the early return for nut draws only applies
when nothing vulnerable is possible).

Deep-analysis note: classification errors compound. The air
cap was correct for air, and the paired-board penalty was
correct for made hands — but a misclassified draw got the
wrong one of each: capped like a bluff-catch instead of
priced like a draw, and charged no boat risk at all. The
fix reads the hand for what it is (a draw on a dangerous
board) and then prices both sides: the draw equity and
credit for hitting, minus the reverse-implied cost of
hitting second-best.

Verified: a multiway nut flush draw on a paired turn board
vs a tight player now folds at about 16–21% (draw equity
plus credit minus the 0.13 boat penalty) against a 29%
price, where the old coach showed a capped 7% for the wrong
reason; the same draw on an unpaired board still calls at
about 36–40%. The v1.8.62 board-pair check is deliberately
updated: a board pair without a hero card is still not the
hero's pair — it is now a draw if the hero is drawing, else
air.

## [1.8.151] — Tourney risk premium: the veto call respects tournament pressure

The facing math already added a tournament risk premium to
its pot-odds threshold — but the river-monster veto call
bypassed that math entirely, comparing narrowed equity
directly to the pot-odds need. In a tournament that is a
leak: a call that wins chips can still lose money, because
chips lost near pay jumps hurt more than chips won help.
New: the veto call now requires narrowed equity above the
need plus the tournament premium (0.12 at 12 big blinds or
less, 0.08 to 20, 0.04 to 35, 0 above). A veto spot that
clears the chip need but not the premium folds with a plain
explanation: in cash it is a call, in a tournament the close
call is a fold. Cash behavior is unchanged (premium 0).

Deep-analysis note: tournament equity is not chip equity.
With a 33% hand at a 30% price, calling wins 3 chips per
100 in chip terms — but the chips you lose come out of your
tournament life, and the chips you win buy less than face
value once pay jumps loom. The premium prices that
asymmetry. Marginal chip calls are exactly where tournaments
are won and lost, because they feel correct (the pot odds
say yes) while quietly bleeding tournament equity.

Verified: a small blank-river veto spot (33% vs a 30%
price) calls in cash and folds in tournament mode, with the
message naming the tournament reason. Both figures are
exact-enumeration, so the flip is deterministic, not Monte
Carlo noise.

## [1.8.150] — Bluff-catch thresholds keyed to villain bluff frequency

With no pair, you only win when the villain is bluffing —
but the facing math estimated air's equity against the
villain's whole range pool, including weak hands he would
check rather than bet. Against a player who almost never
bluffs, that overstates air's equity badly: the old coach
called Ace-King high against Nathan's bet at about 30–38%,
as if a third of Nathan's betting range were bluffs, when
Nathan bluffs about 2% of the time. New: for air hands
facing a bet, equity is capped at the villain's bluff
frequency plus 0.05 (the margin covers thin value bets air
sometimes beats). The cap is deterministic, so capped folds
are stable, and the message names the logic: with no pair,
you only win when the villain is bluffing.

Deep-analysis note: a bluff-catch is not a showdown-equity
decision, it is a bluff-frequency decision. Equity against
a range pool answers "how often does my hand beat his
possible hands" — but the villain does not bet his possible
hands, he bets his value hands plus his bluffs. When the
bluff share is near zero, the betting range is nearly all
value, and no-pair hands are nearly dead no matter what the
pool says. The cap restores the missing conditioning: air's
ceiling is the bluff rate, because bluffs are the only part
of a betting range air can beat.

Verified: Ace-King high vs Nathan's 50-into-500 turn bet now
folds at a capped 7% vs an 8% price (stable across five
runs) where the old coach called at 30–38%; the same spot
vs a loose-aggressive bluffer still calls at about 40%.

## [1.8.149] — Range consistency: an earlier big call narrows the villain's range

The range label already tracked bets street by street — a big
earlier bet locks the range to strong even if the current bet
is small — but it ignored calls. A villain who called a large
bet on an earlier street and now bets small was simulated
with his wide opening range, as if the big call had told us
nothing. It tells us a lot: only strong hands call a large
bet. New: when the villain called a big bet (at least 0.6 of
the pot) on an earlier street and the current bet does not
already signal strength, the facing math simulates against
the strong range (tier 3) instead of the opening range, the
wide-range "lean call" branch is disabled for that spot
(a narrowed range is not wide), and the message names the
earlier big call as the reason.

Deep-analysis note: range narrowing is cumulative, not
per-street. Each action filters the range, and a call of a
large bet is one of the strongest filters in the game: it
removes every hand too weak to pay that price, leaving
mostly value. A later small bet does not un-narrow the
range — small bets from strong ranges are common (blocking
bets, value extraction, traps). Treating the current size as
the whole story double-counts the small bet and erases the
big call. The fix reads the line as a whole: big call, then
small bet, still a strong range.

Verified: Ace-high air vs a loose-aggressive villain who
called a big flop bet and now bets 340 into 500 on the turn
now folds (about 9–16% vs a 29% price, stable across five
runs) where the old coach called it at about 25–27%; the
same spot without the earlier big call still calls.

## [1.8.148] — Multiway dilution, deepened: a shared-runout sim replaces the power rule

Version 1.8.141 diluted single-range equity multiway with a
power rule: raise heads-up equity to the power of the
opponent count. A 2,000-iteration probe now proves that rule
systematically understates multiway equity, worst for drawing
hands: a pair plus flush draw at 50% heads-up is 13% by the
power rule with three opponents but 35% in a true
shared-runout simulation — because when the draw hits, the
hero beats everyone at once, so the events are not
independent and must not be multiplied. The same gap holds
for made hands (top pair: 23% power vs 46% true) and pure
draws (29% heads-up, 2% power, 25% true). New: a pure equity
helper simulates the hero against the bettor's narrowed
range plus random ranges for the other live players on the
same runouts, at 300 iterations, and the facing math uses it
whenever a single range applies multiway. The random-hands
branch already simulated this way and is untouched.

Deep-analysis note: the power rule's error is a correlation
error. Multiplying per-opponent equities assumes beating each
opponent is an independent event, but both events run through
the same hero hand on the same board: a made flush beats the
bettor's range and the random players together, and a missed
draw loses to both together. Only the sliver where the hero
beats one range but not another is truly multiplicative, and
that sliver is small. The old rule therefore over-folded
multiway — the most expensive direction, since it surrenders
pots the hero would win a third of the time. The 1.8.141
multiway fold of this exact pair-plus-draw hand is
deliberately reversed: under the true model it is a call at
a 22% price (about 35% equity), and the 1.8.141 test now
asserts the call, with a weak-pair multiway fold (about 15%
vs a 31% price) as the new fold control. Both spots ran
stable across five repeats.

Verified: probe numbers above (2,000 iterations each);
statistical unit tests pin the helper (single-opponent sim
matches the heads-up sim within noise; multi-opponent equity
sits below heads-up but far above the power rule).

## [1.8.147] — Blockers: the nut-flush blocker earns a bluff-catch credit

Blockers remove combos from the villain's value range, and the
coach ignored them when facing a bet — except for one line in
bluff explanations ("you block their best flush"). New: a pure
equity helper, `blockerCredit`, returns 0.04 when the hero
holds the Ace of a suit with three or more cards of that suit
on the board (so nobody can hold the nut flush) and the hero
does not already hold a flush himself. The facing-bet math
adds that credit for bluff-catch hands — air, second pair,
weak pair — after multiway dilution, so the blocker keeps its
full value multiway: the Ace blocks the nut flush for every
opponent, not just the bettor. Strong hands and draws do not
get it: their equity comes from their own strength, not from
what the villain cannot hold.

Deep-analysis note: blockers matter most exactly where the
decision is closest — calling with a marginal hand against a
bet on a flush board. Without the Ace, the villain's betting
range holds all the nut flushes; with it, the top of that
range is gone, and the same bet is suddenly bluff-heavier.
A 0.04 credit is small on purpose: it only removes one hand
type (the nut flush), not every flush, and it must not turn a
clear fold into a call — it tips close calls, which is where
blockers actually live.

Verified: deterministic unit tests pin the helper (Ace earns
the credit, King does not, no flush board earns nothing, an
already-made flush earns nothing). A live flip test is
deliberately not included: at a 0.04 shift, Monte Carlo noise
would make it flaky, the same reason the reverse-implied-odds
extension is unit-tested rather than live-tested.

## [1.8.146] — Sizing tells keyed to profile: never raise a trapper's small bet

Release note: version 1.8.145 was built (solver lab, entry
below) and validated by lab runs plus injection tests, but
its full-suite run was still in flight when this release's
work started, so the lab ships in this release instead and
1.8.145 was never pushed separately. The lab's own
verification stands as written in its entry; this release's
full suite gates the combined tree.

A small bet is not one tell — it means different things from
different players, and the coach treated it as one. The
small-bet raise branch ("usually a marginal hand begging for
a cheap showdown, raise and take it away") fired against
everyone, including passive trappers whose small bets are
often monsters inducing a raise. New: the branch is
suppressed for passive trappers — players flagged neverRaise
with a bluff frequency at or below 0.10 — who fall through to
the pot-odds math instead. Against aggressive players the
raise still fires. Also fixed in passing: an unused variable
in the solver lab (lint-only, no
behavior change).

Deep-analysis note: sizing tells are only tells conditional
on profile. A small bet from a loose-aggressive player is
usually weakness (a hand that wants a cheap showdown, or a
probe) — raising attacks exactly that range. A small bet
from a player who never raises and almost never bluffs is
the opposite shape: his betting range is value-heavy even
when the size is small, because he does not bet weak hands
for any size. Raising into that range builds a pot against
the hands that beat you and folds out nothing you wanted to
keep. The size is the same; the range behind it is not.

Verified: overpair vs a trapper's small bet now calls on the
math (about 79% equity at a 22% price) instead of raising;
the same spot vs an aggressive player still raises. The
trapper tests fail on the old code.

## [1.8.145] — Solver lab: a headless harness so the coach keeps improving like a solver

New file `tests/solver-lab.js`, wired as `npm run solver-lab`
and deliberately NOT added to the `npm test` chain (so CI is
unaffected). It replays a library of diagnostic spots — both
halves of the screenshot hand plus the key regression spots
for multiway play, the facing-bet bypass, dilution, and
range-based equity — and checks each one three ways: the
coach's action must match the known-correct action, leading
bets must respect the 1.5x-pot guardrail, and river spots get
exact EV math (full enumeration of the narrowed made-hand
pool, no Monte Carlo noise) with EV loss reported and failed
on. Runtime is about four seconds, so the daily loop can run
it every run — unlike the full coach-eval simulation, which
takes an order of magnitude longer. Documentation for the
daily loop (command, runtime, failure definition, and the
exact-vs-Monte-Carlo honesty note) lives in a new
`docs/TESTING.md` section and in the lab's own header.

Deep-analysis note: the lab's design choice is what makes it
trustworthy. Facing-bet EV is only failed on where it is
exact (river narrowed pools: the Nathan 7-river call loses
340 chips, the blank-river call wins 66 — both decided
exactly). Everywhere else, Monte Carlo figures are reported
for the leak report but never failed on, because a 150-sample
simulation carries noise that would turn the lab flaky. And
leading spots are judged by guardrails, not by pretending
there is one true bet size. A lab that fails on noise teaches
the loop to ignore it; a lab that fails only on real leaks
teaches the loop to fix them.

Verified: 13 spots, 0 failures, total exact EV loss 0 on the
shipped code, in about four seconds. Both failure modes were
proven by injection before shipping: a 2x-pot value size
fails 4 leading spots on the guardrail, and disabling the
river-monster veto fails the Nathan 7-river spot with an
exact EV loss of 340.

## [1.8.144] — Global guardrail audit: no bet above 1.5x pot outside the allowed spots

The original bug was a 2.63x-pot shove. Nine iterations later,
the audit asks whether any such recommendation survives anywhere
in the coach's leading game. New permanent guardrail: a sweep
over 144 leading spots — 9 hand classes, turn and river, 4
stack-to-pot ratios, heads-up and 4-way — asserting that no
recommended bet exceeds 1.5x pot except in genuinely short
stack-to-pot spots (at most about 1), river-nut spots, and
short-stack spots. Result: zero violations. The overbet bug is
fixed at the root, not papered over in one hand: commitment now
means SPR near 1, multiway shoves are banned above SPR 1.5,
geometric and protection floors cap at 3/4 pot, and every other
leading size is 1/4 to 3/4 pot. The sweep is validated
non-vacuous: injecting a 2x-pot value size flags 48 violations
and fails the test.

Deep-analysis note: an audit that finds nothing is still the
right release when the invariant is permanent. The shove bug
came back in spirit twice before (the 1.8.91 commit rule, the
random-equity river call) because each fix guarded one hand,
not the rule. The sweep guards the rule: any future change
that reintroduces an overbet recommendation anywhere in the
leading game fails the build. Scope note: the sweep covers
leading bets, whose sizes appear in the message; facing raises
state a multiple of the villain's bet without an explicit size
and are not swept — that gap is named here for the solver lab
to close with EV comparison rather than message parsing.

Verified: 144 spots, 0 violations on the shipped code, 48
violations on an injected 2x-pot size; mid-program coach-eval
on the 1.8.141 tree was CLEAN (11 hands, 35 decisions, 0
flags); full suite and livetest green.

## [1.8.143] — Plain-language sizing math for value bets

Value bets told the player what to do but not why the size was
right — the same gap the bluff break-even line already closed
for bluffs ("needs 33% folds"). Now every value bet in the main
value branch states the pot, the bet, and the tradeoff in plain
words. Big value bets (half pot or more): "Pot 355, bet 238.
Big enough to charge draws and build the pot, small enough
that worse hands still call — a shove would fold those hands
out." Small value bets: "Pot 400, bet 100. Small enough that
worse hands still call — a bigger bet would fold them out."
The beginner can now see, for any value bet, why a shove is
wrong and why the suggested size is right, in both directions.
Scope note: the thin-value second-pair branch keeps its
existing reason line; this line covers the main strong-hand
value branch.

Deep-analysis note: value-bet sizing is a two-sided tradeoff,
and the old message only argued one side ("bet small to keep
worse hands calling" or "make draws pay"). The honest math is:
every size trades value extracted against hands that call
versus hands that fold. A shove maximizes fold equity, which
is exactly backwards for a value hand — it folds out the
worse hands you profit from and gets called only by better.
A tiny bet keeps everyone in but strands value. The right size
is the largest bet worse hands still call, and the message now
says which side of that line the bet sits on.

Verified: the screenshot hand reads "Pot 355, bet 238" with the
why-not-shove line; a dry small-value spot reads "Pot 400,
bet 100" with the why-not-bigger line. The value tests fail
4-for-4 on the old code.

## [1.8.142] — Board vulnerability sizing: protection floors and a fold-to-a-raise plan

A strong hand on a dangerous board was sized by texture alone,
and texture misses the main danger: paired boards read "dry"
because the rank set is small, so trips on a paired board bet
1/4 pot — too small to charge worse hands or protect against the
full houses the board makes possible. New: a board-vulnerability
check (paired rank, 3+ cards of one suit, or 4 cards to a
straight) sets a 2/3-pot protection floor for strong-but-
vulnerable hands — trips and two pair on paired boards, overpair
and top pair on flush/straight boards — whenever texture,
geometric, or multiway sizing would go smaller. (Wet boards
already bet 2/3, so the floor only bites where texture
under-sizes, chiefly paired-dry boards.) The message now also
says plainly what beats the hand and what to do if raised:
trips and two pair name the full house, overpairs name the
flush or straight, each with "if raised big, slow down — a big
raise here usually means" the beating hand.

Deep-analysis note: protection sizing is value sizing with a
deadline. On a paired board, every future card can only keep
your trips ahead or kill it — there is no card that improves
trips to safety except the case card, while any Queen, Seven,
or paired rank either ties or beats you. Betting 1/4 pot lets
worse hands and draws continue cheaply; 2/3 pot charges them
while they still call. And the fold-to-a-raise plan matters
because the raise is the information: on a paired board, a big
raise is a full house far more often than a bluff, so the plan
is set before the raise arrives, not improvised after it.

Verified: trips on a paired dry board now bets 268 (2/3 pot)
instead of 100, with the paired-board reason and the slow-down
plan; two pair on a paired board gains the full-house clause;
overpair on a 3-flush board names the flush and the plan. The
screenshot hand moves from 193 (1/2 pot, geometric) to 238
(2/3 pot): the protection floor intentionally supersedes the
geometric size on a paired board, and the message keeps the
next-street plan — the 1.8.138 size assertion was updated
deliberately for this, with the reason here.

## [1.8.141] — Equity vs range, multiway dilution, reverse implied odds, narrowed-figure calls

Four facing-bet fixes in one release. First, when no action-derived
range tier applies, the coach no longer falls back to random hands:
it uses the villain archetype's opening range as the proxy and says
so ("against the kinds of hands he plays"). Random hands remain
only for a truly unknown villain, still labeled a rough guide.
Second, multiway facing equity is diluted: beating one range at
50% means beating three ranges at about 13%, so the single-range
figure is raised to the power of the live-opponent count (capped
at 3) before the threshold compare, and the message says everyone
still in must lose. The random-hands branch is exempt because its
simulation already plays against all opponents at once — diluting
it again would double-count. Third, reverse implied odds grow
teeth: a non-nut draw against a tight player takes an extra 0.04,
and a vulnerable made hand (trips or two pair on a paired board)
against a tight player takes 0.03, on top of the existing tight
and multiway penalties (cap raised 0.10 to 0.14). Fourth, the
carried 1.8.135 item: when the river-monster gate holds but the
narrowed equity still says call, the coach now shows the exact
narrowed figure (33% on the blank river) instead of the tier
figure (~96%), and decides by direct pot-odds comparison rather
than the banded threshold — the banded math would have flipped
that exact 33%-vs-30% call into a fold on a rounding edge, which
is why the gate-call gets its own branch. A nut hand that can
still raise keeps the raise branch.

Deep-analysis note: the multiway bug was the largest leak of the
four. A pair-plus-flush-draw at 50% heads-up looks like a call at
a 31% price; multiway it is 13% and a clear fold, and the old
coach called it. The general rule: every extra opponent multiplies
the chance someone has you beat, so single-opponent equity is
nearly useless multiway. The RIO extension prices the specific
way tight ranges punish you: they pay your draws only when you
are beat, and they hold the full houses on paired boards.

Verified: dilution heads-up calls at 50% and multiway folds at
about 13% ("beating everyone still in"); archetype-range spots
name the kinds of hands instead of random hands; blank-river
Nathan and Alice spots call on the exact 33%; RIO penalties are
unit-tested deterministically (a live flip test would be Monte
Carlo noise at a 0.04 shift, so the penalty itself is pinned in
tests/test.js instead). The river-trap tests fail 7-for-7 on the
old code.

## [1.8.140] — Facing-bet bypass narrowed: auto-calls no longer skip the math

The old facing-bet path auto-called with any "committed" nut,
overpair, or top pair whenever the call was smaller than the
effective stack — before it ever looked at the bet size, the
villain's range, or the pot odds. A tight player's 2x-pot overbet
got called the same way as a normal bet. Three narrows, plus a
reorder. The bypass now fires only when all four hold: genuinely
short stack-to-pot (at most 1), a nut or overpair hand (top pair no
longer qualifies — it is too often second-best), a call no bigger
than half the pot, and a villain whose range is not polarized to
strength. And the tight-overbet fold now runs BEFORE the bypass,
so a tight player's overbet folds even a committed hand. Anything
outside the bypass falls through to the pot-odds math and shows
it, which is the point: the coach must show its work when the
price is big or the range is scary.

Deep-analysis note: auto-calls leak most against polarized
ranges. When a tight player bets big, his range is value-heavy,
so a "strong" label is often second-best — the hand label must
not outvote the range math. The probe work here corrected an
assumption: top pair is genuinely ahead of the implemented strong
range (about two-thirds equity at a one-third price), so the
toppair change is about showing the math, not forcing a fold.
Folding a strong hand needs either a monster signal (tight
overbet, river trap) or a price the equity cannot cover — both
now reach the math instead of being bypassed.

Verified: committed overpair vs a tight 2x-pot overbet now folds
("almost always the nuts"); a genuine short-stack overpair vs a
normal bet still bypass-calls; oversized calls, toppair vs a
polarized tight range, and a river SPR 1.5 overpair all now show
the pot-odds math instead of the bypass line. The bypass tests
fail 5-for-5 on the old code.

## [1.8.139] — Multiway value rules: bet bigger for value, never bluff through a crowd

Multiway pots pulled the old coach in two directions at once: it
appended "bluffs rarely work multiway; bet only for value" and then,
with air on the button after everyone checked, recommended a bluff.
And its dry-board value bet stayed at 1/4 pot even with three
callers waiting. Two changes. First, value bets floor at 1/2 pot
multiway: more callers means more value and more hands that can
outdraw you, so the dry 1/4-pot size is lifted (geometric and wet
sizes, already bigger, are untouched). Second, air bluffs are banned
outright multiway: the old spot score could still fire when checked
around on the button with a folder, but a bluff that needs three
players to fold is a loser even against folders — if each folds
about half the time, all three fold only about one time in eight,
far below the one-in-three break-even of a half-pot bluff. Second
pair and draws already checked multiway, so this closes the last
hole: multiway, the coach now only bets for value.

Deep-analysis note: multiway value and multiway bluffs point in
opposite directions and the old code split the difference badly.
Value goes up because P(someone calls with worse) grows with N and
P(someone outdraws you) grows too — bigger bets harvest both.
Bluffs collapse because the fold probability multiplies across
opponents. The screenshot contradiction is resolved: the note and
the action finally agree.

Verified: a dry 4-way value spot now bets 200 (1/2 pot) with the
"more callers means more value" wording; a 4-way air spot on the
button after everyone checked now checks instead of bluffing; the
screenshot spot is unchanged (geometric 0.54 already above the
floor).

## [1.8.138] — Geometric sizing: bet now so a normal river bet can get the rest in

The old value sizing came from board texture alone: 1/4 pot dry, 2/3
wet. On the screenshot hand that meant 89 into 355 with 935 behind —
too small to build the pot for a hand that wants to get paid, while the
alternative on offer was a 935 shove. When the stack-to-pot ratio is
2-4 with streets left, the value bet is now sized geometrically: the
bet that leaves the next street's ratio near 1 (one street left) or
near 2 (two streets left), so a normal next-street bet can still get
the rest in. Formula: (SPR - target) / (1 + 2 x target), capped at 3/4
pot and only ever raising the texture size, never lowering it (wet
boards and non-folders keep their bigger sizes). Turn SPR 2.63 now
bets 1/2 pot (193) instead of 1/4 pot (89): after a call the pot is
about 740 and about 740 is left behind — a pot-sized river bet gets
it in. The message says so in plain words: "sized so a normal bet on
the next street can still get the rest in."

Deep-analysis note: geometric sizing is the solver answer to "how much
now" when the goal is getting all the money in by the river without
folding out worse hands early. 1/4 pot at SPR 2.63 leaves a river
ratio of about 1.7 — still playable, but it strands value against
worse hands that would call 1/2 pot. A shove folds those same hands
out entirely. 1/2 pot threads it: worse hands call, the pot grows
toward the stack, and the river decision stays a normal bet.

Verified: the screenshot spot now bets 193 with next-street wording;
pure geometric checks (turn 2.63 -> 0.54, flop 3 -> 0.20, null outside
SPR 2-4 and on the river) in the screenshot test; the dry-default
texture test is untouched.

## [1.8.137] — Hand-class honesty: trips and two pair are no longer "overpair"

handClass mapped evaluator category 3 (trips) and category 2 (two pair)
both to 'overpair'. That fed the old commitment logic (trips counted as
a near-nut) and hid the real vulnerability: on a paired board, trips
loses to every full house. Trips is now its own class ('three of a
kind'), two pair is its own class ('two pair'), and a pocket pair above
the board stays 'overpair'. Both new classes get their own sprVerdict
bands, both stay in the value-bet and small-bet-raise branches (they
are value hands — the fix is honesty, not passivity), and neither is
in the facing-call bypass list: a vulnerable hand must pass the
pot-odds math, never auto-call. A paired-board trips value bet now
says plainly what beats it: "three of a kind is strong, but a full
house beats it, and the paired board makes full houses possible." A
set on an unpaired board gets no such clause — it is not immediately
vulnerable to a made full house.

Deep-analysis note: on the screenshot board (7d 4c Qd 4s), trips 4s
loses right now to 77, QQ, Q7 and Q4 (all full houses) and ties 74;
every other hand is behind. That is a strong value hand with a capped
ceiling — bet it for value, do not treat it as a hand that can never
be beaten, and do not auto-call a big raise with it.

Verified: handClass checks for trips, set, two pair and overpair in the
screenshot test; the screenshot verdict now carries the vulnerability
clause; static checks pin the value-branch coverage and the bypass
exclusion.

## [1.8.136] — Commitment redefined: SPR ~1, not SPR 3 or 8

The screenshot bug's second root cause was sprVerdict: an overpair
"committed" at SPR <= 3 and the nuts at SPR <= 8, so a 2.63 SPR on the
turn — a spot with a whole river street left — counted as committed and
fed the shove branch. Committed now means roughly SPR <= 1: a normal
value bet already puts ~70% or more of the stack in, so shoving loses
nothing. The line tightens multiway (0.75: more players means more
chance someone has you beat) and loosens on the river (1.5: no streets
left, so a normal bet is effectively the stack). coachPostflop passes
multiway count and streets remaining into sprVerdict; the old 2-arg
calls keep working with heads-up, two-streets defaults.

All three "committed" coach wordings are rewritten in plain pot-vs-
stack language, with no jargon term: the shove now reads "The pot is
already as big as your stack — a normal bet would leave almost
nothing behind, so get it all in now", the near-stack tail reads "The
pot is already nearly as big as your stack, so this bet puts almost
everything in anyway", and the facing-call bypass reads "The pot is
already nearly as big as your stack — calling costs almost nothing
compared to what is already in there." The preflop re-raise
"committed" line is a different mechanism (facing a re-raise with a
premium) and is intentionally untouched.

Deep-analysis note: turn SPR 2.63, bet 1/2 pot: the pot grows to about
2x and the stack left is about 1x the original pot, leaving a river
SPR near 1 — a clean river shove-or-fold spot. Shoving now instead
folds out every worse hand and gets called only by better, which is
exactly the wrong direction for a value hand with a street left.

Verified: tests/test.js SPR assertions updated deliberately (the old
SPR-2 commit assertions were the bug, not the test) plus new
threshold, multiway, and river cases; a heads-up SPR-0.8 KK spot in
the screenshot test still shoves, now with the new wording; the
screenshot spot itself never says "committed".

## [1.8.135] — Kevin's hand, both halves: no multiway turn shove, no river call vs the trap

TURN HALF. Kevin's screenshot hand (2026-11-02) — button, 4d 9c, turn
board 7d 4c Qd 4s, pot 355, stacks ~935, 5 players in, nothing to call —
got "All-in (935). You're committed — just get it all in." A 935 shove
into a 355 pot (263% of the pot) folds every worse hand and only gets
called by better, and the same message then added "bet only for value
multiway" — the sizing contradicted its own logic. Reproduced exactly
in a new live-verdict test before fixing: the test drives the real
coachVerdict on a real PokerTable set to that exact state (new
setTable/setHandRec test hooks, same pattern as the existing
setDecisions hook).

Fix, minimal and targeted: when the pot is multiway, the street is not
the river, the hand is not the nuts, and the pot is already big compared
to the stacks by more than 1.5x, the commit-to-shove branch no longer
fires — the coach gives its normal value bet instead, and the "you're
all-in anyway" tail is suppressed in the same case so the message no
longer contradicts the bet size. The screenshot hand now reads "Bet for
value ~1/4 pot (89)". The 1/4-pot size itself is the old dry-board
default; geometric multiway sizing is iteration 4 of this program, and
the "committed" wording rewrite is iteration 2 — both intentionally
follow, so this release changes only the shove decision.

RIVER HALF (co-primary, same hand). Turn: hero bet 3/4 pot, Nathan
called. River: a 7 (board 7d 4c Qd 4s 7h, hero has 4s full of 7s).
Nathan shoves. The old coach said "you win about 97%, call" — equity vs
random hands, while its own vs-line said "believe his river bet". The
97% is true vs random and meaningless here, ex ante: Nathan almost
never bluffs (bluff 0.02), this is his first big bet of the hand, his
big-turn-call range is a 7, a 4, or a strong Queen, and the river 7
makes any 7 a bigger full house. This is the third time a vs-random
number has been disputed (Amogh, 2026-10-10, was the second).

Fix, by range + profile logic, never by villain name: new
estimateEquityVsMadePool in js/equity.js enumerates every remaining
hole combo that makes trips-or-better on the river board and returns
hero's exact equity vs that pool (7-river: 14.8%; blank river: 33.0%).
A river-monster veto in coachPostflop fires when the villain almost
never bluffs (bluff <= 0.10), called a big bet (>= 0.6x pot) on an
earlier postflop street, and this is his first aggression of the hand
— and the narrowed equity is below the pot-odds need. The veto sits
BEFORE the committed-call bypass and the nuts-raise branch, so neither
skips the range math. The river message now reads: "Fold — V called a
big bet earlier in the hand, so he is down to a Seven, a Four, or a
strong Queen. The river Seven completes the hands he called with, and
V almost never bluffs — this is his first big bet of the hand, and from
him that is a monster far more often than a bluff. Against the hands he
would play this way you win only about 15% of the time, but calling 669
to win 1,556 needs 30%. The math says fold." Also fixed in the same
pass: the facing-bet equity line no longer says a vague "150 Monte
Carlo simulations" for strong ranges (it names the range), and a
random-hands figure is now labeled "only a rough guide, since we have
no read on his range yet".

Verified: new tests/coach-river-trap-test.js fails on the old code
(Nathan 7-river: call at 97%; Alice 7-river: call at 99%) and passes on
the fix, including the controls that must NOT fold — bluffer (lag)
calls, blank-river Nathan calls, half-pot-turn-call Nathan calls — and
the pure narrowed-equity numbers above. Carried forward to iteration 7:
when the river-monster gate holds but the narrowed equity still says
call (blank river), the message still shows the tier-range figure
(~96%) rather than the narrowed figure (33%); unifying that number is
iteration 7's equity-vs-range work. Suite count 36 -> 38 across README,
ROADMAP, ARCHITECTURE, TESTING and AI-WORKFLOW (two new suites).

## [1.8.134] — Last two unpinned README counts pinned in the docs-freshness gate

Two exact README numbers had no enforcing test, so a future edit could rot
them silently — the same drift class the v1.8.124–133 series pinned
everywhere else. The gate now derives the ADR count from docs/adr/*.md
and asserts README names it ("4 architecture decision records"), and
counts index.html's rule-item divs and asserts README names that count
("8 beginner rules"). Both were verified true before pinning, not fixed:
the ADR directory holds exactly 0001–0004 and the Learn tab holds
exactly 8 rule-items.

Sensitivity checked: on a scratch tree, mutating README to "3 architecture
decision records" fails exactly the ADR assertion, mutating it to
"7 beginner rules" fails exactly the rules assertion, and deleting an ADR
file fails the ADR assertion via the derived count.

Verified, not changed: debloat scan clean (no dead top-level functions —
initMobileTabs is a named IIFE; no dead CSS selectors — the one
candidate, coach-recap-bad, is built dynamically as 'coach-recap-' +
kind), chain parses to 36 suites, replay cap still 50, bot roster still
14 profiles, 14 js/ files, app.js 2,548 lines (extraction still
deferred per ROADMAP).

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags (34 hero decisions), full suite green.

## [1.8.133] — Layer-count ambiguity resolved: README "6 layers" now has a stated counting rule

Yesterday's run flagged it, this run fixed it without guessing: README
said "6 layers" while docs/TESTING.md's table listed 7 rows. Both were
right under different counts — README counts the six rows that test the
app itself (unit + integration, component, netplay, gameplay smoke,
worker, coach + live audits); TESTING's seventh row, Gates, is repo-level
meta-testing (docs freshness, the comment ban, service-worker
versioning), not an app-test layer. TESTING.md now states that counting
rule explicitly, and the docs-freshness gate pins all three facts: the
table lists exactly 7 rows, README says "6 layers", and TESTING states
the rule. Sensitivity checked: the gate fails on a scratch tree with the
rule sentence weakened, fails with README mutated to "7 layers", and
fails with the Gates row deleted — each failing exactly its own
assertion.

Verified, not changed: debloat scan clean (the one CSS candidate,
coach-recap-bad, is built dynamically as 'coach-recap-' + kind), chain
parses to exactly 36 suites, replay cap still 50, bot roster still 14
profiles, 14 js/ files.

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags (37 hero decisions), full suite green.

## [1.8.132] — Bot archetype count pinned in the docs-freshness gate

The last exact roster number the gate did not derive: README and ROADMAP
both cite "14 AI archetypes / opponents", but nothing enforced the count,
so adding or removing a bot would have rotted three README claims and the
ROADMAP claim silently — the same drift class the v1.8.124–131 series
pinned everywhere else. The gate now requires js/bots.js, takes
ARCHETYPES.length, and asserts README names that count in all three
wordings ("14 AI opponent archetypes", "against 14 AI opponents",
"14 AI archetypes") and ROADMAP names it too. Deriving from the array
instead of counting `id:` lines matters: a naive line count returns 15,
because customArchetype builds a `custom-` id that is not a roster bot.
Sensitivity checked: passes on the true 14, fails on a scratch tree with
README mutated to 13, fails twice with ROADMAP mutated too.

Verified, not changed: debloat scan clean (no dead top-level functions —
initMobileTabs is a named IIFE, not an uncalled function; no dead CSS
selectors), README structure lists all 14 js/ files, chain parses to
exactly 36 suites, replay cap still 50, bot roster still 14 profiles.

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags (41 hero decisions), full suite green.

## [1.8.131] — README drops the uncountable "4 live coach-audit rounds" claim

The "By the numbers" bullet claimed "4 live coach-audit rounds", but the
count never had a defined rule — and yesterday's run flagged it as such
rather than guessing. The history shows why it cannot be defined: the
bullet read "3 rounds" at v1.8.70, then "4 rounds" at v1.8.103, whose
changelog describes a four-round live-testing series of its own (felted
modal stall, 900-char message bloat, clean round 4) — so "4" is either an
undercount of the two series combined or a count of only the second one —
and the daily automated coach evals since Oct 18 would add dozens more
rounds under any automated reading. A hiring manager cannot verify the
number from the repo, so the bullet now reads "Live coach audits" with no
count, keeping the true substance (real hands played, every finding turned
into a regression test). The docs-freshness gate now bans a counted
"live coach-audit rounds" claim in README, verified to fail on the old
wording and pass on the new.

Verified, not changed: debloat scan clean (no dead top-level functions
across js/, no dead CSS selectors — the one candidate, `coach-recap-bad`,
is built dynamically as `'coach-recap-' + kind`), README structure lists
all 14 js/ files, chain parses to exactly 36 suites, replay cap still 50,
bot roster still 14 profiles.

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags (35 hero decisions), full suite green.

## [1.8.130] — ARCHITECTURE component-test count pinned in the docs-freshness gate

Last exact per-suite number the gate did not derive: `docs/ARCHITECTURE.md`
cited the component suite as "216 tests" with nothing enforcing it, so the
next component-test addition would have rotted the doc silently — the same
drift class the v1.8.124–129 series pinned everywhere else. The gate now
runs `tests/component.test.js`, takes its final cumulative total, and
asserts ARCHITECTURE names that count. Verified both ways: passes on the
true 216, fails on a scratch tree with the doc mutated to 215. The gate
skips the pin (rather than failing) when the component suite itself skips
(jsdom absent), and fails loudly if the component suite itself is red, so
a broken suite can never masquerade as a doc mismatch.

Verified, not changed: debloat scan clean (no dead CSS selectors, no
never-called top-level functions), README structure lists all 14 js/ files,
chain parses to exactly 36 suites, replay cap still 50, bot roster still
14 profiles, full assertion sum still order-of-magnitude 2,000+.

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags (43 hero decisions), full suite green.

## [1.8.129] — ARCHITECTURE / AI-WORKFLOW suite counts and CLAUDE native-port wording pinned in the docs-freshness gate

Docs-accuracy pass on the last unpinned claims the v1.8.124–128 series
left behind — every claim below was checked against the code before
pinning it, so a future chain change breaks CI instead of rotting a doc:

- `docs/ARCHITECTURE.md` and `docs/AI-WORKFLOW.md` both cite 36 suites,
  but the gate only enforced the count in README, ROADMAP, and TESTING.
  The gate now derives the count from the `npm test` chain and asserts it
  in ARCHITECTURE and AI-WORKFLOW too. Sensitivity checked: neither doc
  contains a "37 suites" string, so the new assertions fail on any
  changed chain count, not just on a missing doc.
- `CLAUDE.md` said the DOM-free core is "kept reusable for a native port
  later" — the same planned-port phrasing the v1.8.127 gate already bans
  in ARCHITECTURE, and it contradicts the ROADMAP non-goal ("No native
  app"). Reworded to match ARCHITECTURE/ROADMAP: no native app is
  planned; the PWA covers the phone story. The gate now bans "native
  port later" in CLAUDE, verified to fail on the old wording before the
  fix and pass after it. `docs/MOBILE.md` option D is untouched: listing
  an option in an options analysis is not planning it.
- Verified, not changed: debloat scan clean (no dead CSS selectors, no
  never-called top-level functions), README project structure lists all
  14 js/ files, chain parses to exactly 36 suites.

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags, full suite green.

## [1.8.128] — FEATURE_FLAGS and MOBILE claims pinned in the docs-freshness gate

Docs-accuracy pass on the two docs the v1.8.124–127 series had verified but
not pinned — every claim below was checked against the code before pinning
it, so the drift the series fixed elsewhere cannot silently return here:

- `docs/FEATURE_FLAGS.md` names exactly the three flags in `js/app.js`
  `DEFAULT_FLAGS` (`headsUpMode`, `pushFoldTrainer`, `customBots`, all
  default off), and its console/URL enabling routes match the code
  (`enableFlag` persisting to `ps_feature_flags` in localStorage, `?flags=`
  parsed from the URL). The gate now derives the flag list from
  `DEFAULT_FLAGS` and asserts it both ways: every code flag is documented,
  and every doc table flag still exists in code.
- `docs/MOBILE.md` says the layout stacks under 900px, the PWA is shipped
  with a manifest link and a service-worker registration. Verified:
  `css/style.css` carries `@media (max-width: 900px)` breakpoints,
  `index.html` links `manifest.json`, and `js/app.js` registers `sw.js`.
  The gate pins both claims.
- Verified, not changed: `docs/TESTING.md` cites 36 suites (the chain has
  exactly 36 commands), the README's 14-opponent count matches the 14 bot
  profiles in `js/bots.js`, and the debloat scan is clean (no dead CSS
  selectors — the one candidate, `coach-recap-bad`, is built dynamically
  as `'coach-recap-' + kind` — and no never-called top-level functions
  across js/ and index.html).

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags, full suite green.

## [1.8.127] — ARCHITECTURE.md stops claiming "no backend" (recruiter-loop docs-accuracy follow-up)

Docs-accuracy pass on the one doc the v1.8.124–126 series had not audited —
every claim below was checked against the code before changing it:

- `docs/ARCHITECTURE.md` opened with "no backend" while the same doc's
  Deployment section documents the Cloudflare Worker relay that online
  tables run through — the same stale-claim class fixed in `CLAUDE.md` in
  v1.8.126. The intro now says solo play needs no backend and online
  tables use the separate relay. The Security note's "no backend to
  attack" is likewise corrected: no secrets, no API keys, no accounts,
  and the relay itself has no auth (verified: no auth code in
  `worker/` or `js/room-server.js`).
- The Layering rule said the DOM-free core was "written to be reused by a
  React Native port later", implying a planned port — while
  `docs/ROADMAP.md` lists no native app as a deliberate non-goal and
  `docs/MOBILE.md` treats React Native as a much-later option only. The
  rule now says DOM-free keeps a port possible without a rewrite, and
  that none is planned.
- Verified, not changed: the evaluator score formula (category * 16^5 +
  kickers), the equity helpers, the 50-hand replay cap, botDecide's
  `{ a, amount } | null` contract, and the engine event queue all match
  the doc; the debloat scan is clean (no dead CSS selectors, no
  once-only top-level functions).
- `tests/docs-freshness-test.js` gains two assertions pinning the above
  (verified to fail both on the v1.8.126 tree and pass on the new tree).

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags, full suite green.

## [1.8.126] — CLAUDE.md and the incident log stop contradicting the repo (recruiter loop 4 of 4)

Docs-accuracy pass, final in the recruiter series — every claim below was
checked against the code before changing it, and the freshness gate now pins
each one so the drift can't silently return:

- `CLAUDE.md` was the stalest agent-facing doc in the repo: it called the app
  "offline" with "no backend" (online multiplayer via the Cloudflare Worker
  relay shipped long ago), listed only the offline core (missing `replay.js`,
  `names.js`, `online.js`, `netplay.js`, `room-server.js`), told agents to
  keep functions "commented at the decision points" (directly contradicting
  the test-enforced zero-comment rule fixed in `docs/AI-WORKFLOW.md` in
  v1.8.125), cited the "300-hand soak" (default is 100 hands,
  `SOAK_HANDS=300` is the deep check), and listed the hand replayer, the PWA,
  and online multiplayer as future roadmap headliners when all three have
  shipped. All corrected; the roadmap section now points at
  `docs/ROADMAP.md` instead of restating headliners from memory.
- `docs/INCIDENTS.md` said "Two real production bugs" while listing three
  (v1.4.1, v1.4.2, v1.6). Header now says three.
- `docs/ROADMAP.md` cited `js/app.js` as exactly 2,546 lines; the file is
  2,548 lines and counting, so the section now says "over 2,500 lines" —
  order-of-magnitude wording, per the volatile-counts lesson.
- `tests/docs-freshness-test.js` gains six assertions pinning the above
  (verified to fail all six on the v1.8.125 tree and pass on the new tree).

Verified, not changed: the debloat scan is clean (no dead CSS selectors, no
once-only top-level functions), and the README's "4 live coach-audit rounds"
count was left alone — its counting rule is undefined (the changelog said 3
as of v1.8.70), so guessing a new number would invent a metric.

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags, full suite green.

## [1.8.125] — Coach tone budget now covers the base message, and the docs stop lying about the test suite

Coach fix (found by this run's live eval, which first FAILED with 2 tone
flags on one hand-3 river message, then went CLEAN after the fix):

- The board-play fold message said "everyone is guaranteed at least a
  split" — the eval flags "guaranteed" as overclaim language, and the
  check-branch already says the same thing as "already has at least a
  split". Reworded to match, and tightened the sentence around it.
- Root cause behind the 579-char message: `coachVerdict` budgeted only the
  optional extras (stage/multiway notes, v1.8.113) while the base message
  plus the villain line plus the position note sailed past the 500-char
  tone limit unchecked. The budget now applies to the base too: when it
  overflows, the optional villain line drops first, then the position
  note. Core advice is never truncated. Regression tests in
  `tests/coach-scenarios.js` section 31 fail 4 checks on the old code and
  pass on the new code (91 passed total, was 87).

Docs-accuracy pass (recruiter loop 3 of 3-4 — every claim below was
checked against the code before changing it):

- `docs/TESTING.md` was the stalest doc in the repo: it claimed 144 cases /
  1,133 assertions, a 300-hand default soak, four layers, and that the
  worker "is not executed by npm test" — while the chain runs 36 suites,
  the soak defaults to 100 hands (`SOAK_HANDS=300` is the deep check), and
  `tests/worker.test.js` boots the real Durable Object in the chain.
  Rewritten around order-of-magnitude figures (exact counts rot) with the
  full layer table, and `tests/docs-freshness-test.js` now enforces the
  suite count in TESTING.md plus the absence of the old soak wording.
- `docs/AI-WORKFLOW.md` claimed the suite was "1,058 tests" and told
  agents to "comment the decision points" — contradicting the
  test-enforced zero-comment rule. Both fixed (36 suites / 2,000+
  assertions; history lives in CHANGELOG.md), with a freshness assertion
  against the stale count. The dated ADR that mentions 1,058 is a
  historical record and is intentionally left alone.
- `docs/MOBILE.md` presented the PWA as the "recommended next" step and
  told readers to "ship the PWA" — but `manifest.json` is linked and
  `sw.js` is registered and precaching, so the PWA is already live.
  The doc now says so; the App Store wrapper stays the "if it earns it"
  step.
- README's engineering highlights called the smoke test "300 randomized
  hands" — the smoke test auto-plays full hands in jsdom until 3 are seen
  (300 is the replay-step cap, not a hand count). Corrected.
- Debloat scan clean: no dead CSS selectors, no dead top-level functions,
  no TODOs.

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags, full suite green.

## [1.8.124] — README structure, architecture diagram, and roadmap now match the app

Recruiter-loop docs-accuracy pass (no app behavior changed except one dead CSS rule):

- README's Project structure listed only 8 of the 14 `js/` files — the
  `cards/evaluator/equity/engine.js` shorthand hid three files outright and
  `names.js`, `stats.js`, `pushfold.js`, `replay.js` were missing entirely.
  The tree now lists all 14 files with the same one-line roles as
  `docs/ARCHITECTURE.md`'s module map, and `tests/docs-freshness-test.js`
  asserts every `js/*.js` file appears in the structure section — verified
  to fail 7 checks on the old README, so the drift can't silently return.
- The architecture diagram showed the offline core only, even though the
  module map lists the whole online layer. It now includes
  `online.js` → `netplay.js` → `room-server.js` → `worker/` relay, with a
  matching docs-freshness assertion on the diagram.
- ROADMAP overstated two things: its standfirst still said "we're at
  v1.8.107" (rotted 16 releases ago — the version clause is dropped, the
  date stays, per the volatile-counts lesson), and its "everything below
  is live" list presented heads-up and the push/fold trainer as core modes
  when both are flag-gated experiments (`docs/FEATURE_FLAGS.md`, README
  Features). Both bullets now say so, and the README's "What it is" line
  carries the same heads-up qualifier.
- Debloat: the `.bet-panel .bet-confirm` rule matched zero elements — the
  Confirm button carries classes `ctl primary`, never `bet-confirm`, and
  no script assigns that class — so the gold styling it declared never
  rendered. Deleted; no visual change. No dead functions found; the scan's
  only other candidates were verified alive.

Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval
CLEAN over 11 hands with 0 flags, full suite green.

## [1.8.123] — README's linked competitive analysis actually ships

The README's coach-methodology section linked `docs/competitive-analysis-2026-10-09.md`, but that file was never pushed — anyone clicking through from the repo README hit a 404. The doc itself (a dated Oct 9 analysis of a rival trainer, and the source of the Blind-mode and session-report ideas) now ships in this release, and `tests/docs-freshness-test.js` now asserts every `docs/` file the README links exists in the tree — verified to fail on a tree without the file, so a future unpushed doc breaks CI instead of shipping silently. No app code changed. Audit clean: livetest 10/10 with 0 issues and 0 JS errors, coach eval CLEAN over 11 hands with 0 flags, debloat scan clean (no dead top-level functions). Loop-ops note added to `AGENTS.md`.

## [1.8.122] — README frames the project as AI engineering

FANG director review (2026-10-25) found the README's substance strong but its AI connection implicit. Two changes: (1) the Why section now states explicitly that this project is an autonomous agent with guardrails — it improves its own codebase daily, verifies every change against 36 test suites, and learns from its mistakes; (2) version-count selling points reframed from "100+ versions" to "daily tested releases" — the process is the signal, not the number.

## [1.8.121] — Architecture doc now tells the truth about online play

Fresh-eyes director review of `docs/ARCHITECTURE.md` found it stale in three
places a hiring manager would trip over:

- The module map listed only the offline core and omitted the entire online
  layer (`names.js`, `online.js`, `netplay.js`, `room-server.js`) plus the
  `worker/` relay — even though online multiplayer is a headline feature
  with its own nav tab. All four files plus the worker are now mapped.
- The Deployment section claimed "no multiplayer" as a consequence of the
  static architecture. Online tables shipped long ago via a separate
  Cloudflare Worker relay (Durable Object rooms, `wrangler` deploys); the
  section now states the real split — static app on Pages, relay apart,
  independent deploys — instead of the old limitation.
- The testing table's counts had rotted: `tests/test.js` is 1000+ tests, not
  954 (bot-legality sweep now thousands of decisions, not 999; engine soak
  100 hands, not 300), and `component.test.js` is 216 tests, not 25. Exact
  unit counts vary slightly run to run (1024 vs 1027 across this run's two
  `test.js` runs, from randomized soak hands), so the table now says 1000+
  instead of a brittle exact number — the previous exact numbers were the
  thing that rotted. The intro now notes the full 36-suite chain.

Deliberately untouched: `docs/adr/0004-static-deploy-github-pages.md` still
says "no multiplayer" — an ADR records the decision at the time it was made,
not the current state; the living architecture doc is where the correction
belongs. No app code changed, so no behavior change: audit clean (livetest
10/10, coach eval 0 flags over 11 hands), debloat scan clean (both
candidates verified alive: `$` helper, `initMobileTabs` IIFE), full suite
green.

Loop-ops learning: two background sessions vanished mid-run with no trace
(the first coach-eval run froze at hand 6, a `test.js` probe session
disappeared) — the service-restart hazard the repo notes already warn
about. The eval was re-run from scratch and verified CLEAN; never trust a
partial run's silence.

## [1.8.120] — Bot-identity regression suite (36th)

New `tests/bot-identity-test.js`: the spot-check sweep proves bot actions are
legal, but nothing proved they are in character. This suite plays every
archetype first-in preflop facing only the big blind (1000 trials each, bot
never in the blind seat so toCall is always the blind) and asserts the
profile: tight bots (Alice, Donald, Rohan, Shark, Rock, Pro, Nit) fold 72o
at least 80% of the time, loose bots (swimkev, Amogh, Nathan, Station,
Maniac, Bully, Gambler) fold it at most 20%, everyone but the never-raisers
(Rohan, Nathan) raises aces at least 50%, and nobody ever folds aces.
Measured rates cluster at 0% or 95-100%, so the bands sit many sigma away
from flaking. Station is exempt from the aces-raise bar (measured ~24% —
the loose-passive calls aces down more than it raises them, which matches
its profile).

Also verified this run, not changed: a first-in VPIP probe initially looked
like six bots "never fold anything" (100% VPIP), but a 72o control showed
the loose bots genuinely call trash to a lone blind while Rock folds it
300/300 — the taglines ("Sees every flop with a smile", "Almost never
folds") are honest, and the desc percentages describe real-game rates with
raises in front, not first-in rates. No dead code this run: the only
dead-function candidate was the named IIFE `initMobileTabs`, and the only
dead-CSS candidate was `coach-recap-bad`, alive via dynamic class
construction — both verified alive, both left alone.

## [1.8.119] — Roadmap now states the app.js plan in public

Closing a loop-instruction gap from the 2026-10-23 FANG director review:
the review flagged `js/app.js` (2,546 lines) as the app's #1 architectural
concern and the loop notes said to make the extraction plan public — but
`docs/ROADMAP.md` never actually said it. It does now: a new "Architecture:
the app.js question" section states the plan (extract the coach into
`js/coach.js`), why it's deferred (the coach shares closure state with game
flow, so refactor risk outweighs value on any given day), and the gate for
attempting it (full suite green before AND after).

Also verified this run: the daily audit is clean (livetest 10/10, coach
eval 0 flags over 11 hands, full suite green), and a debloat scan found no
dead CSS — its one candidate, `coach-recap-bad`, is alive via dynamic class
construction (`'coach-recap-' + kind` in app.js, `'coach-recap-' + (good ?
'good' : 'bad')` in ui.js), the exact string-concatenation trap the
debloat-scan discipline warns about. Verified with grep, not deleted.

## [1.8.118] — Flagged-modes regression suite + scroll-saga CSS debloat

Kevin's manual trigger: debloat round + feature testing + fresh-eyes pass.

- **New `tests/flagged-modes-test.js` (35th suite).** The feature-flagged modes
  (heads-up, push/fold trainer, custom-bot builder) are hidden from the default
  UI, so nothing exercised them day to day. The suite boots the real app in
  jsdom with all flags on and plays each mode end to end: 5 push/fold rounds
  with verdict feedback every round, a full heads-up hand to completion, and a
  custom-bot add/delete round-trip — zero JS errors throughout. Wired into
  `npm test`; README/ROADMAP suite counts updated (the docs-freshness gate
  stays green). All three modes verified healthy — no app bugs found.
- **CSS debloat from the v1.8.115–117 scroll saga.** Two superseded
  declarations removed: `overflow-y: auto` + `-webkit-overflow-scrolling` on
  `#online-view.online-scroll` (the v1.8.116 rule) are fully overridden by the
  v1.8.117 `:has()` rule's `overflow: visible` under identical conditions —
  only the padding survives. Also dropped a dead `font-size: 1rem` on
  `.mp-body .coach`, overridden by the later `0.9rem` in the same query.
  Verified win-by-specificity before deleting; no visual change.
- **Loop-ops learning: phantom-stall probes.** This run's first heads-up probe
  reported a "stuck" game three times — all three were probe bugs, not app
  bugs: (1) `UI.clearLog()` wipes `#hand-log` every hand, so counting
  `Hand #` in the log can never exceed 1 — count via `#hand-info` instead;
  (2) the "You are felted!" rebuy modal is correct behavior, not a stall —
  handle it like the sweep does; (3) bot think pacing (650–1400ms/action) plus
  coach Monte Carlo makes headless play look frozen on short horizons. Extends
  the v1.8.111/113/114 probe-fidelity rules: verify the probe's measurement
  method before concluding the app is broken.

## [1.8.117] — Online scroll: bulletproof fix

v1.8.116's fix didn't work on Kevin's phone. Root cause: a `.online-wrap` div sits between the flex parents (`#screen-online` → `#online-root`) and `#online-view`, breaking the flex sizing chain — `flex: 1` on `#online-view` did nothing because its parent isn't a flex container.

New approach doesn't depend on flexbox at all: when the lobby is shown (`#online-view.online-scroll` present), a `:has()` rule turns `#screen-online` into a plain scrollable block container and neutralizes all the intermediate `overflow: hidden` / flex constraints. The in-game table (no `online-scroll` class) keeps the original fixed layout. Also raised the header brand-collapse breakpoint from 420px to 900px so the spade-icon-only header applies on all phones (Kevin's iPhone is wider than 420px). All changes remain in mobile media queries — desktop untouched.

## [1.8.116] — Fix Online scroll (for real) + hidden-screen bleed

v1.8.115's scroll fix didn't work: setting `display: block` on the scrollable view broke its flex sizing, so it overflowed without scrolling. The view keeps `display: flex` now and just gets `overflow-y: auto` — flexbox constrains the height, the content scrolls inside it.

Also fixed a screen-bleed bug Kevin caught: on mobile, `#screen-online` and `#screen-table` set `display: flex`, which overrides the `hidden` attribute — so the Online heading was visible at the bottom of the Play tab. Both now respect `[hidden]` explicitly. `tests/online-scroll-test.js` covers both fixes. All changes are inside mobile media queries; desktop is untouched.

## [1.8.115] — Online tab scrolls on mobile

Kevin reported the "Play online" page couldn't scroll on iPhone — the Host/Join forms were clipped below the fold. Root cause: `#online-view` had `overflow: hidden` on mobile (meant for the in-game table), which also trapped the lobby views.

- **Scrollable lobby.** `renderHome()` and `renderLobby()` now add an `online-scroll` class to `#online-view`; `renderTableView()` removes it. On mobile the scrollable view gets `overflow-y: auto` with momentum scrolling and bottom padding clear of the tab bar. New `tests/online-scroll-test.js` locks it in (34th suite).
- **FANG-level mobile polish.** 44px minimum touch targets on all form inputs/buttons (48px for the primary CTA, full-width), and the header brand collapses to just the spade icon below 420px so the Online tab + bankroll fit without clipping.

## [1.8.114] — Bot profile honesty: donald + rohan taglines match real behavior

The daily bot audit measured postflop fold rates against a faithful probe
(pure-air hands with no flush/straight draws, verified draw-free after two
probe bugs: Qs on a Ks board is a flush draw, and a 4-flush on the turn
board is a draw too). Findings: every bot correctly folds pure air to big
bets (need >= 0.25) on all streets — the v1.8.104 flop fix generalizes —
40/40 for donald, rock, shark, amogh, lag, nathan, rohan, maniac; station
keeps its character (2/40 with overcard air, 40/40 with absolute nothing).
Two taglines contradicted the measured behavior (the v1.8.89
profile-text-must-match-params pattern, following the v1.8.108 maniac
precedent):

- **donald:** tagline claimed "almost never folds postflop" while he folds
  air 40/40 to big bets on every street. Now: "Tight but sticky. Folds a
  lot preflop, and folds air to big bets — but never a pair." (His desc
  already said he calls down light — that part was honest.)
- **rohan:** tagline claimed he "calls everything" while his own desc says
  he "folds when he has nothing" and he folds air 40/40. Now: "Loose and
  straightforward. Calls down light, but folds when he has nothing."

`tests/fold-realism-test.js` section D gains four profile-honesty
assertions (verified to FAIL 4/4 on the old taglines, PASS on the new).
Checked but deliberately left alone: nathan's "Never raises" tagline is
honest — measured 0/40 raises pre-river AND on the river (his river trap
bets ~73% with near-nuts when checked to, but never raises), so no change.

## [1.8.113] — Coach tone budget + contradiction-detector fix + aggressive soak test

The daily coach eval flagged two issues; both root-caused and fixed:

- **Coach messages now respect a length budget (tone flag).** A 513-char
  flop verdict exceeded the 500-char tone limit: independently-reasonable
  components (pot-odds math line, bluff-catching note, villain exploit line,
  position/multiway notes) stack without bound. Two changes: the
  bluff-catching note is tightened (keeps the plain-English definition the
  scenarios test asserts on), and `coachVerdict` now appends the optional
  stage/multiway notes only while the message stays under budget (480 chars
  for normal verdicts, 800 for the first-decision table-reads verdict whose
  eval limit is 850). Core advice is never truncated.
- **Eval contradiction false positive fixed.** The eval flagged "advice
  flipped raise -> fold with no new cards" on a hand where the coach was
  right both times: `preflopSpot()`'s `facing-open` bucket conflated "no
  raise yet" (isolate limpers / steal — coach says raise) with "facing one
  raise" (coach correctly says fold). The eval's situation key now includes
  the preflop raise count (new `__coachTestHooks.preflopRaises`, backed by
  an extracted `preflopRaiseCount()` that `preflopSpot` and `coachPreflop`
  share instead of duplicating). The deterministic selftest gains a
  regression case for exactly this scenario — verified it FAILS on the old
  bucketing and passes on the new.
- **New `tests/aggressive-soak.js`** (wired into `npm test`; suite count is
  now 33 — README/ROADMAP updated, the docs-freshness gate stays green).
  25 full hands with a maximum-pressure hero (wide opens, 3-bets, 2/3-pot
  c-bets, barrels) against every bot archetype on the REAL engine table,
  asserting no exceptions, every bot action legal per `engine.act`'s exact
  validation, and chip conservation hand to hand. Verified it FAILS when the
  bug is injected (+1 chip leak: 17/25 clean, AGGRESSIVE SOAK FAILED) and
  passes 25/25 on clean code.
- **Loop-ops learning: verify the probe's contract on both sides.** The
  first version of the soak probe read `mv.amt` while `botDecide` returns
  `{ a, amount }` — 48 phantom "illegal raise undefined" failures; then the
  hero policy used the wrong field name (44 more); then the checker was
  stricter than `engine.act` (which treats 'bet'/'raise' identically).
  Rule: run any probe against ONE known-good hand first — a probe that
  flags the control is broken, not the app. Extends the v1.8.111
  stub-fidelity rule to return shapes.
- **Loop-ops learning: verify tree-vs-remote-tip at run start.** This run
  opened with local git HEAD at v1.8.1 while the working tree held the full
  v1.8.112 content — push.py never updates local refs, so local git metadata
  rots silently. Phase 0 now opens with `git fetch` + a `git archive`
  vs working-tree diff to confirm the tree matches the remote tip before
  any suite runs.

## [1.8.112] — Fix flaky Rohan aggression assertion (CI caught it)

CI failed the v1.8.111 tree on `tests/test.js`: `Rohan rarely bets or raises
(45 aggressive of 718)` — the same tree passed CI three minutes earlier, the
classic signature of a statistical flake. Root cause: Rohan's true aggression
rate is ~3.9% (measured 271/6975 over 400 hands), so a 5% threshold on ~718
decisions flakes ~7% of runs. Per the v1.8.100 Monte Carlo rule the threshold
must sit several sigma above the true rate: now 7% over 60 hands (~1080
decisions), which keeps the flake probability negligible while still catching
a real regression (e.g. 15% aggression fails loudly). No bot behavior changed
— test-only fix.

## [1.8.111] — Bot sanity sweep regression test + loop-ops learnings

- **New `tests/bot-sanity-sweep.js`** (wired into `npm test`; suite count is
  now 32 — README/ROADMAP updated, the docs-freshness gate stays green).
  Drives every archetype's `botDecide` through 500 random spots (all streets,
  random stacks/pots/bets/live counts) with a stub that faithfully mirrors
  `js/engine.js`'s `legalActions` contract, and asserts every returned action
  is well-formed: a known action string, a finite non-negative amount, and
  bet/raise amounts inside the legal [min, max] range. Verified it FAILS when
  the bug is injected (a `clampRaise` returning NaN produced 49 failures) and
  passes on clean code (500/500 sane this run).
- **Loop-ops learning: probe stubs must mirror the engine contract.** An
  early version of this sweep's stub omitted `minBetTo`/`players`/`button`
  and reported phantom NaN bets and preflop exceptions that don't exist in
  the real game — the stub manufactured the bugs. Rule going forward: verify
  any probe stub against `js/engine.js legalActions` before trusting its
  findings.
- **Loop-ops learning: one `push.py` call per release.** `push.py` sends one
  blob POST per file, so the ~150 KB size limit is per-file, not per-commit —
  the v1.8.108–110 "1/3, 2/3, 3/3" split pattern was never required and is
  what produced the red intermediate commits. Verified the pattern against
  v1.8.107 (a single 12-file commit, incl. the 107 KB `js/app.js`, pushed
  fine). Every release now ships as ONE atomic `push.py` call with every
  changed file; version identity (version.txt, package.json, APP_VERSION,
  all ?v= busters, sw.js PS_VERSION, README (vX)) changes in that same call.
- **Every-commit-green gate verified (Kevin's manual rerun request).** CI
  history confirms the gate works: the split intermediates `b0a8e68` /
  `ecb6eb7` correctly FAILED (docs-freshness caught the version-identity
  split), and the tip `d28a795` is green on both the test workflow and the
  Pages deploy. Live `version.txt` matches the repo at 1.8.110 — no drift.
- **Coach eval clean.** 11 hands completed, 0 flags, 0 JS errors; livetest
  10/10 hands OK. Debloat scan clean (0 dead functions/CSS — same false
  positives as v1.8.110, verified again).

## [1.8.110] — Theme-toggle/Online regression test + undefined CSS var fix

Kevin's transient theme-toggle blank on the Online tab (first seen v1.8.106,
never reproduced) is now a permanent regression test instead of a carried
"known cosmetic" line:

- **New `tests/theme-online-test.js`** (wired into `npm test`; suite count is
  now 31 — README/ROADMAP updated, the docs-freshness gate stays green).
  18 checks: Online nav shows the lobby, 4× theme toggles never hide
  `screen-online` or empty its content, exactly one screen stays visible,
  navigate-away-and-back survives another toggle, zero JS errors. Verified
  the test FAILS when the symptom is injected (a toggle that hides
  `screen-online` blanks the app exactly as reported) and passes on clean
  code. The code audit was re-run to match: the toggle only flips
  `data-theme`, every var `online.css` uses is defined in both themes, no JS
  touches the online screen on toggle — the transient blank itself remains
  unreproduced (likely a paint glitch; it self-healed on re-select), but no
  future change can reintroduce the DOM-state version of it.
- **Fixed undefined `--card`.** `.emoji-pick` (the emoji `<select>`s on setup
  and the online host/join forms) used `background: var(--card)`, but `--card`
  was never defined anywhere — the declaration silently dropped to a
  transparent background. Now uses the existing `--panel2` surface token
  (one line). It was the only undefined CSS variable in shipped styles.
- **Debloat scan clean.** 0 dead functions, 0 dead CSS selectors. The naive
  scan's candidates (`$`, `initMobileTabs`, `coach-recap-bad`) were all false
  positives on verification — named IIFE, regex missing `$(` call sites,
  string-concatenated class names — per the v1.8.109 discipline note.

## [1.8.109] — Docs-freshness gate (the loop improves itself)

The v1.8.108 audit found README/ROADMAP suite counts had drifted when
`sw-test.js` joined the chain in v1.8.107 — and no test caught it. New
`tests/docs-freshness-test.js` (wired into `npm test`, verified to fail on
the stale state): counts the unique `node tests/` suites in the `npm test`
chain and asserts README and ROADMAP print that number, plus that README's
`(vX.Y.Z)` mention matches `package.json`. Stale hiring-manager numbers now
fail the build instead of shipping.

## [1.8.108] — Maniac tagline honesty + docs suite counts

- **Maniac's tagline was lying.** Since v1.8.104's fold-realism tuning,
  Maniac folds air to big bets by design (regression-tested at 35+/40, and a
  240-hand aggressive-hero probe this run showed 61% flop folds vs 3/4-pot
  bets) — but his tagline still said "No fold button found." New tagline:
  "Raises everything. Even he folds air to a big bet." Added a guard to
  `tests/fold-realism-test.js` so the tagline can never again claim he never
  folds while the fold behavior is tested. (Profile text must match params —
  the v1.8.89 rule.)
- **Docs suite counts corrected.** README said 28 suites, ROADMAP said 25 —
  the `npm test` chain has 29 since v1.8.107's `sw-test.js`. Hiring-manager
  numbers stay honest.
- **Audit notes.** The 240-hand probe (aggressive hero betting 75% pot with
  everything, 0 engine errors) confirmed every archetype behaves per its
  profile: rock/alice fold most, donald/station/rohan stay sticky with pieces,
  nathan calls down by trapper design. The transient Online-tab theme-toggle
  blank remains unreproduced in the harness (toggle only flips `data-theme`;
  no code path blanks the online screen) — still a known cosmetic item.

## [1.8.107] — Service worker: the PWA is real now + two eval flags fixed

The manifest has been linked since early on, but no service worker existed, so
the app was never actually installable or offline-capable — dead weight on the
"PWA" claim. Fixed with a minimal cache-first worker:

- **New `sw.js`** (zero comments, like all shipped source). Precaches the full
  app shell on install (every `?v=` asset `index.html` references, plus the
  manifest and icon), serves versioned assets cache-first, and uses
  network-first for navigations and `version.txt` so the update check
  (`fetch('version.txt?v=' + Date.now())`) keeps working and the page never
  goes stale while online. Cross-origin and non-GET requests pass through
  untouched. The cache name carries the version and the SW file itself changes
  every release, so updates propagate through the normal SW update flow.
- **Registered on boot** in `js/app.js`, with failures routed through the
  existing `quiet(e)` helper (visible under `?psdebug=1`) — a failed install
  leaves the app exactly as before, never broken.
- **New `tests/sw-test.js`** (19 checks, wired into `npm test`): runs the
  worker in a stubbed SW environment and verifies install precaches the whole
  shell, activate purges stale caches, the cache-first/network-first split,
  offline navigation fallback, and request passthrough. It also enforces the
  version-bump rule as a test: `version.txt`, `APP_VERSION`, `package.json`,
  every `?v=` in `index.html`, and `PS_VERSION` must all agree — a forgotten
  bump now fails the build instead of shipping a phantom update.
- The version-bump checklist in AGENTS.md now lists all five places.

The 10-hand coach eval flagged two issues this run, both fixed at the root:
- **Tone (508-char message).** A pot-odds explanation ran 8 chars over the
  500-char message budget. Cut the zero-information "(pays for itself)"
  filler and tightened the tournament note — the message now ships with
  ~50 chars of margin on its longest path.
- **Contradiction false positive.** The eval flagged a preflop raise→fold
  flip, but the coach was right: hero was advised to 3-bet a premium vs an
  open, then correctly advised to fold it vs the re-raise — the situation
  changed. The eval's same-situation bucket (`hand|street|facing`) was too
  coarse to see that. It now keys on the coach's own spot classifier
  (`open` / `facing-open` / `facing-3bet` / `facing-4bet+`), and a new
  deterministic `node tests/coach-eval.js --selftest` (wired into `npm test`)
  pins the bucketing: the old logic fails it, the new logic passes, and true
  contradictions still flag.

## [1.8.106] — CI fix + coach grammar + deep live-test pass

- **CI green again.** The v1.8.105 `no-comments-test.js` failed on CI (not locally) because a locally-deleted `js/update-check.js` still existed on the remote — `push.py` cannot delete files. Removed via the Contents API. Added the lesson to AGENTS.md: directory-scanning tests must account for orphaned remote files.
- **Coach grammar.** Position note said "You're in button" — now "You're on the button" (and "in the small blind", "in early position", etc., each with the right preposition).
- **Deep live-test round.** 8 hands in a real browser (all tabs, bet panel, edge cases) + 10-hand local live loop + full 27-suite CI. Found 4 minor issues: the button grammar (fixed), silent clamping of invalid bet amounts (by design — clamping prevents bad bets; no change), a transient theme-toggle blank on the Online tab (self-heals on re-select; not reproduced in tests), and a reported preflop min-raise of 21 vs 20 (engine math verified correct at 20 — likely a misread). No JS errors anywhere.

## [1.8.105] — Zero-comment source, jargon-free coach, debug-everywhere catches

Kevin's directive: debloat the code, zero comments (matching the Lens project), FANG-level README with a real "why", and keep the loop improving itself. An independent adversarial audit (fresh-eyes review as FANG hiring manager + beginner) filed 10 findings; the high-impact ones are fixed here.

- **Zero-comment shipped source.** Stripped ~1,200 comment lines from js/, css/, and index.html. Version-history comments now live only in CHANGELOG.md, where they belong. New `tests/no-comments-test.js` fails the build if a comment ever ships again — the same test-enforced rule as Lens. (The strip caught 4 tests that were asserting on comment text instead of code — rewritten to assert on the actual logic.)
- **Coach is jargon-free for real.** The README claimed "No 3-bet" but the coach said "3-bet"/"4-bet" in 6 spots and "set-mine" in 3. All rewritten in plain words ("re-raised", "raise again", "hunting three of a kind"). New static checks in `tests/coach-scenarios.js` fail if jargon returns.
- **Silent-failure lesson applied repo-wide.** 42 bare `catch {}` now route through a `quiet(e)` helper that logs under `?psdebug=1`. The README's #1 lesson ("error handling should never make bugs invisible") is now true everywhere, not just the coach.
- **First-run coach intro.** One dismissible tip on the first hand ("New here? This is your coach…"), persisted to localStorage. New `tests/coach-intro-test.js`.
- **iOS viewport.** `100vh` → `100dvh` with `100vh` fallback (Safari toolbar overlap).
- **Docs honesty pass.** ROADMAP rewritten (the old one planned v1.3–v2.0; we're past 1.8.105), README gained a "Why I built this" section, Features list marks heads-up/push-fold as experimental flags, stale demo-video placeholder removed, suite count corrected. Deleted 2 stale docs (TABLE_REWRITE_PLAN.md, coach-improvement-loop.md).

Deferred: extracting the coach from app.js into js/coach.js (audit suggestion) — the coach shares closure state with game flow, so the refactor's regression risk outweighs today's value. Logged as a future improvement.

## [1.8.104] — Bots fold air to big bets (fold-realism tuning)

Kevin's observation from live play: bots called too loose and never folded
after the flop. A 40-trial probe per archetype confirmed it — donald/lag/amogh
folded air (no pair, no draw) to a 3/4-pot bet multiway exactly 0/40 times,
and nobody folded air heads-up. It also caught the opposite leak: shark/pro
folded the nut flush draw 40/40 (over-tight).

- The old discipline rule (v1.8.97, disciplined bots only) is now a general
  fold-realism rule: everyone but Station folds no-pair, no-draw hands
  (ms < 0.30, flush draws and open-enders exempt) at need >= 0.25 (1/2-pot+,
  heads-up or multiway). need is toCall/(potTotal+toCall) and potTotal
  includes the bet, so 0.25 is exactly a half-pot bet.
- Follow-up probe caught the first cut (0.30) only catching 3/4-pot+:
  heads-up vs exactly 1/2-pot with air, sticky bots still folded 0/60.
  Threshold unified at 0.25 — now 40/40 folds there too.
- Station keeps its loose character: it only folds "absolutely nothing"
  (ms < 0.15, no draw), and only at need >= 0.30 (3/4-pot+) — 40/40 in the
  probe, while still calling with overcard air 38/40.
- Draw exemption fixes shark/pro over-folding: both continue with the nut
  flush draw 40/40 now. Pairs untouched everywhere (40/40 continue).
- Taglines honed: donald "almost never folds postflop", station "almost
  never folds".
- 10-hand live sim with a bluff-heavy hero (55% stab when checked to, 25%
  bluff-raise vs bets): bots folded air to big bets in live play
  (donald 2/4, lag 2/2, amogh 3/3, rohan 1/1).
- New permanent regression test: tests/fold-realism-test.js (21 assertions,
  wired into npm test).

## [1.8.103] — Shorter coach messages + 1/4-pot bet panel + loop hardening

Four live-testing rounds (real hands, hero + coach audited every decision):
- Round 1 caught hands stalling after the hero busted — the "felted" modal
  blocked the next hand. Eval harness now auto-rebuys (correct app UX, the
  harness just didn't handle it).
- Rounds 2–3 flagged 900-char coach messages: the opponent scouting report
  repeated on every street's first verdict. Reads now show once per hand,
  using short archetype taglines ("Tight but sticky") instead of full
  exploit paragraphs. Round 4: EVAL CLEAN, 0 flags across 7 hands.
- Equity label dedup: "21% vs Donald's strong range… (simulated 150× vs
  Donald's strong range)" said the range twice — now "(150 Monte Carlo
  simulations)" when the threshold already names it.
- Bet panel opens pre-set to 1/4 pot (Kevin) instead of the minimum; the
  1.5× overbet quick button is now ¼ Pot.
- Alice defense test: 40 trials was flaky (33/40 vs a 34/40 bar). Now 200
  trials with proportional bars.
- New permanent test: feature-sweep (every tab, screen, and game mode boots
  and renders). coach-scenarios sections renumbered 1–29.

## [1.8.102] — Honest board texture + 1/4-pot default + calmer Donald

Kevin's flop spot: 6h6s2d rainbow, coach said "Bet for value 3/4 pot (221) —
lots of draws out there". There are no draws on that board: the old texture
check (rank spread <= 4) ignored the pair.
- boardTexture now needs 3 distinct ranks within a 5-span for "wet" — paired
  boards like 662 correctly read dry (Donald's own wet-board overbet check
  fixed the same way).
- Default value-bet sizing: 1/4 pot on dry boards (Kevin), 2/3 on wet, 3/4
  only vs stations who never fold. Dry message explains the small sizing.
- Donald bluffs less with nothing: bluff param 1.0 -> 0.5 (air stabs roughly
  halved); his draw semi-bluffs (65%) are untouched — those have equity.
- Test-harness repair: coach-scenarios.js had a process.exit() mid-file, so
  sections 19-21 and 24-26 were dead code that never ran. Moved results+exit
  to the end; revived sections exposed 5 stale assertions (fixed: v1.8.74 line
  restructure, Donald bluff value, donaldPostflop dispatch vs export, stale
  'swimkev' fallback roster default in app.js, board-play branch regex).
- New test: texture-sizing (10 texture cases + sizing + Donald params).

## [1.8.101] — Coach no longer value-raises when hero plays the board

Kevin's river spot: A-K on Q-Q-7-Q-7. The old coach classified the board's
full house as the hero's 'nut' and said "Raise for value ~3x, charge the
draws" — but when none of your cards are in the best 5, nobody can hold a
worse hand than you (raising gets called only by better), and a bet is never
a bluff (you can't bluff someone off a hand they already tie).
- handClass returns 'board' for straight+ with no hole card in the best 5.
- Facing a bet with 'board': Fold, with a plain-language explanation naming
  the Queen/Seven danger vs tight players. Checked to: Check (nothing to
  value-bet, no fold to win).
- New tests: board-play (classifier incl. quad/sevens-full counter-cases
  that must stay 'nut') + static verdict-branch checks in coach-scenarios.

## [1.8.100] — Flaky equity test hardened

- The v1.8.99 range-equity ordering assertion (tier2 < tier3 < random) flaked at
  500 Monte Carlo sims (SE ~0.022 vs a ~0.04 true gap — pure noise, caught on
  2026-10-13 rerun). Sims raised to 5,000 for those three estimates (ordering
  then held across 5 seeds); suite is back to 1,020/1,020.

## [1.8.99] — Honest coach equity, side-pot reconciliation, reveal hardening

- Disputed equity spot FIXED (Kevin): the coach's "you win X%" vs a strong
  read is now simulated against the villain's actual tier-bounded range on
  the real board (`estimateEquityVsRangePostflop` in equity.js) — never vs
  random hands with a fudge factor. Polarized-from-a-non-bluffer reads as a
  tier-2 (premium/strong) range, 'strong' as tier-3; the x0.75 discount and
  the compensating bar bumps are gone (they double-counted once the range is
  priced into the equity). The math line now says "simulated 150× vs Amogh's
  strong range" — the number shown is the number the advice is based on.
- Side-pot 3k report investigated (Kevin): 150 fuzzed multi-level all-in
  hands now assert per-player event-vs-actual credit agreement
  (`tests/sidepot-reconcile.js`, 2,000+ assertions) — the handEnd event, the
  winner banner, and the hand history can no longer disagree with real stack
  credits. No reproduction of the 3,275: engine and event agree on every
  reachable path; stays a watch item pending a hand number from Kevin.
- Engine hardening: the degenerate no-eligible-winner refund now emits
  per-player "takes back" entries instead of a winnerless pot (the old shape
  rendered as "Side pot N: wins X" with no name).
- Voluntary reveal hardened (online): the "Show my cards" button now appears
  only after the hand completes — it was offered to players who folded
  mid-hand, broadcasting their live cards to the table. The server now
  rejects `show` while a hand is in progress (ships with Kevin's next
  `wrangler deploy`; the client half is live immediately).
- Mobile audit (online): `.online-table-top` is now a real flex row (the old
  rule set flex-wrap without display:flex), the Show button is anchored
  bottom-center of the felt (was in-flow over the top seats), and the paused
  overlay is centered (was unstyled). Feature flags audited: all three map to
  live elements, no dead references. Rabbit-hunting doesn't exist in the app
  (nothing to validate); run-it-twice scoped but not built — Kevin's call.

## [1.8.98] — Online winner presentation + mucked losers

- Winner treatment online now matches solo: gold seat ring, the winning hand named
  in the splash ("Guest-1 wins 20 · Two Pair, Aces and Kings"), and the winning
  best-5 cards lift with a gold ring while the rest of the board dims (best-5
  computed in the client from the winner's shown cards).
- Losing showdown hands are mucked by default: only winners' cards are revealed;
  everyone else shows card backs unless they tap "Show my cards". Enforced in the
  client display immediately and in the room server's snapshot (live on the next
  worker deploy).
- Room server: split pots now expand to per-winner entries with per-winner
  amounts (co-winners were previously dropped and the whole pot credited to one
  player in the banner/feed); uncalled refunds are no longer listed as wins.
- Show-my-cards button now appears for losing players even against older relays.
- New tests: online-winners (server normalization + reveal filtering) and
  online-winner-dom (full mock game in jsdom: ring, face-up winner, mucked loser,
  lifted board). Live-verified: 3 full hands on the production relay, chips
  conserved, no errors.

# Changelog

All notable changes to Poker Sparring. Versions are also stamped in the app
footer (`APP_VERSION` in `js/app.js`) and `package.json`.

## [1.8.97] — 2026-10-11

### Winner highlight + winner line fix (Kevin)
- At showdown the winning best-5 cards now lift with a gold ring — the
  winner's hole cards plus the board cards that make the hand — while the
  rest of the board and the losers' cards dim, casino-style. The winner's
  seat ring turned gold (was green, hard to see on the felt).
- Bug found by the new test: the "X won with ..." line under the hero
  cards was overwritten by the hand-end render the instant it was set —
  it now applies after the render, so it actually stays visible.
- Rebuy bug (Kevin): after rebuying, the top-right win/loss counter read
  0 for the whole next hand — the Rebuy button zeroed it instead of
  refreshing from lifetime stats. Fixed; the rebuy itself still isn't
  counted as profit.

### Shark discipline (Kevin)
- Shark called pot-sized+ bets multiway with no pair — Monte Carlo equity
  vs random hands plus the stack discount talked him into it. Disciplined
  players (Shark, Pro) now fold no-pair hands at those prices outright:
  need >= 0.30 multiway, >= 0.40 heads-up. His preflop calling tightened
  too (callTier 4 -> 3). He still defends top pair at the same price and
  still calls small bets heads-up with overcards.

### Cleanup round (Kevin)
- README refreshed with accurate numbers (97 versions, 14 archetypes,
  1,450+ assertions) and the new features (hand label + winner line,
  mid-hand freeze/resume, range reads, Learn rankings).
- Removed the dead range.words rendering (replaced by concrete range
  reads) and fixed three coach-advice tests that predated the
  never-empty-recap rule.
- New permanent tests: tests/live-loop-test.js (`npm run livetest`) plays
  10 full hands in the real app (jsdom), hero calling/checking to the
  river, asserting the coach speaks on every turn, the hand label shows
  postflop, and no JS errors occur.

## [1.8.96] — 2026-10-11

### swimkev's iso identity + coach range reads (Kevin)
- swimkev limped A9 then folded to an iso raise. Now he IS the iso-raiser:
  big ~1.5x-pot iso over limpers with good hands (pressure + information —
  callers show monsters/premium high cards), doesn't fold good hands to
  others' isos, and attacks low flops after his iso gets called (their
  high-card range whiffed) while repping the raiser's range.
- Coach now reads ranges out loud in plain words, adjusted for personality
  and board: "Rohan's range is capped: mostly one pair or a draw — a
  monster would usually raise on this draw-heavy board." Plus sizing-tell
  lessons (tight player's overbet = the nuts; bluffer's = polarized).

### No fake side pots heads-up (Kevin's hand #6)
- Pot layers with identical eligible players are now merged: heads-up vs
  a short all-in, Rohan wins ONE main pot — the hero's excess is simply
  the uncalled refund, not a "side pot".

### Recap grades the hand-defining decision (Kevin)
- Recap picked the first mistake (a 10-chip limp, "you went call") over
  the all-in that decided the hand. Decisions now record pot size and the
  recap grades the biggest-pot one, naming the street.

### Crash fix
- detectDraws() hardened against stub players — a direct unit call has
  crashed tests/test.js since v1.8.93's Amogh change (the CI failure
  emails). Full suite green again: 1009 passed in tests/test.js.

## [1.8.95] — 2026-10-11

### Leave mid-hand, come back to the exact same spot (Kevin)
- Switching to Learn/Stats/etc mid-hand used to lose the hand (bots kept
  playing with nobody watching). Now the game FREEZES when you leave the
  table tab — pump, bot timers, and the auto-deal countdown all pause —
  and resumes exactly where it stopped when you return. Nothing is
  rebuilt or re-dealt; the table lives in memory.
- Play button with a live game = back to your table. Setup also gains a
  "▶ Back to your game — Hand #N in progress" button.
- Verified by tests/away-freeze-test.js (state identical after 3s away,
  game moves again on return).

### Alice + everyone: stack-relative looseness (Kevin)
- Alice folded ATs to a 75 bet with 1000 behind: a 7.5bb open tripped the
  "facing a 3-bet" branch on size alone, and the stack discount gave zero
  relief at 7.5% of stack.
- stackDiscount bands widened (relief up to ~12% of stack), Alice callTier
  1→2 / openTierLate 2→3, postflop cheap-call factor 0.18→0.25, and the
  big-bet branch now lets playable hands defend when the price is small
  vs the stack. Trash still folds; real stack-threatening bets still
  respected. tests/alice-defense-test.js locks it in (38/40 continue).

## [1.8.94] — 2026-10-11

### Fix hand-strength label (Kevin's screenshot: no "Pair of 2s")
- evaluate() takes ONE combined array; the label code passed (hole, board)
  separately, threw, and silently rendered empty postflop. Preflop pairs
  worked, which masked it.
- Fixed to evaluate(hole.concat(board)). Verified live in jsdom with
  Kevin's exact spot (T2 on A-2-5 = "Pair of Twos") + new regression test
  tests/hero-desc-test.js (in npm test): flop/turn/river/preflop cases.

## [1.8.93] — 2026-10-11

### Amogh plays more normal (Kevin)
- Was too loose + bluff-heavy with crazy all-ins. Now:
- Pairs (one pair / weak two pair) usually check down to see the river
  instead of bombing.
- Bluffs only as semi-bluffs with a real draw (flush draw / open-ender) —
  never a pure-air all-in. Overbet line raised (bets strong hands only).

## [1.8.92] — 2026-10-11

### New features for beginners (Kevin)
- **Hand strength by your cards**: gold label under your hole cards shows
  what you currently hold ("Two Pair, Eights and Sixes", "Flush, Ace high",
  pocket pair preflop) — PokerNow-style.
- **Winner line**: after showdown, "🏆 Rohan won with Full House, Aces over
  Eights" stays by your cards so you know what beat you.
- **Learn section**: hand rankings table (Royal Flush → High Card with
  examples) + 8 beginner rules to live by.

## [1.8.91] — 2026-10-11

### Coach all-in sizing + Rohan raises monsters (Kevin)
- Coach said "bet ½ pot (300)" when hero had 885 and was committed. Now
  shoves instead of suggesting a small fraction when SPR says commit.
- Rohan had Aces full and only called. Added monsterThrough: with a monster
  (flush+), his raises now go through the neverRaise gate like a normal person.

## [1.8.90] — 2026-10-11

### Bulletproof coach recap — never empty (Kevin)
- Won at showdown with no recorded strong decision → empty recap.
- Added catch-all: if no branch fires, show generic win/loss message.
- Coach now ALWAYS says something after every hand.

## [1.8.89] — 2026-10-11

### Fix "Rohan bluffs constantly" bad advice (Kevin's screenshot)
- Coach said "Rohan bluffs constantly" but profile says "bluffs sometimes".
- Root: vManiac check used bluff param > 0.6. Rohan has bluff 0.68 but
  aggression 0.05 — not a maniac.
- Fix: vManiac now requires aggression > 0.5 too.

## [1.8.88] — 2026-10-11

### Rohan tighter + roster repair (Kevin)
- Rohan: callTier 5→4, stubborn 0.80→0.65, callPushTier 4→3. Still
  loose-passive but folds air like a normal person.
- topUpRoster now ensures ALL defaults present (was fill-to-7). Stale saves
  with Station get him swapped for swimkev (lag).

## [1.8.87] — 2026-10-11

### Fix bet panel 3/4-pot raise + game lockup (Kevin)
- 3/4-pot raise used `minTo + pot*0.75` (overshot). Now `currentBet + pot*0.75`,
  clamped to legal range.
- If the engine rejects an amount, the game no longer locks up with disabled
  controls — it re-enables and lets you try again.

## [1.8.86] — 2026-10-10

### Fix empty coach recap after losing all-in (Kevin)
- Lost all-in with no recorded "strong" decision → recap returned null →
  placeholder "coach speaks up on your turn".
- Now always shows a message: "Tough loss — sometimes the cards don't
  cooperate."

## [1.8.85] — 2026-10-10

### Fix empty coach recap after winning by fold (Kevin)
- Raised preflop per coach, everyone folded, but recap was empty: none of
  the branches fired when won=true but no "strong" decision was recorded.
- Now `won && wonByFold` always shows a message ("Nice aggression! 🎉").

## [1.8.84] — 2026-10-10

### Fix default roster: Donald in, Station out, swimkev id (Kevin)
- Cash defaults were `['alice','swimkev',...]` — but the bot named "swimkev"
  has id `'lag'`, so `botById('swimkev')` failed silently and only 6 loaded.
- New cash: Alice, Donald, swimkev(lag), Rohan, Amogh, Nathan, Shark.
- Station removed from defaults. Same fix for tourney.

## [1.8.83] — 2026-10-10

### Fix: coach "You won!" when hero actually lost (live QA)
- Hand #7: hero shoved, lost 843 net, got 147 back as uncalled refund.
  `heroWon()` counted the refund as a win → "You won the hand! 🎉".
- Fix: `heroWon()` skips `uncalled` pots; hero must win a contested pot.

## [1.8.82] — 2026-10-10

### Fix CI: push missing test files
- v1.8.81 added sidepot-stress.js and allin-stress.js to the CI script but
  never pushed the files — CI failed with "Cannot find module". Pushed.

## [1.8.81] — 2026-10-10

### Test suite cleanup (Kevin: CI failure emails)
- Fixed 3 outdated tests: Rohan bluff (allows <5% aggression), roster order
  (alice,donald,lag,rohan), singular "1 hand" grammar.
- Added missing regression suites to CI: coach-scenarios (49 tests),
  session, sidepot-stress, allin-stress.
- Soak test: 100 hands in CI (was 300), full 300 via SOAK_HANDS=300.
- Removed dead diagnose-duplication.js.
- README: 80 versions, 14 archetypes.

## [1.8.80] — 2026-10-10

### Coach: don't fold to Donald's overbets as "the nuts"
- Donald (tight preflop) overbets draws and vulnerable top pairs, not just
  the nuts. Added `wideOverbet` flag; coach exempts him from the
  "tight overbet = nuts" auto-fold.

## [1.8.79] — 2026-10-10

### Exploit lines match new playstyles
- Rohan: "he bluffs sometimes so don't auto-fold" (was "never bluff").
- Donald: "His bets are often draws or big overbets when ahead".

## [1.8.78] — 2026-10-10

### Donald: semi-bluffs + Amogh-style bombs (Kevin)
- **Semi-bluffs draws often** (65% when checked to with a draw).
- **Bombs big when ahead but vulnerable** — top pair+ on wet boards gets
  1.5x-2.3x pot overbets like Amogh, instead of small value bets.

## [1.8.77] — 2026-10-10

### Bluff tuning (Kevin)
- **Rohan bluffs 15%.** Bluff moves flagged (`mv.bluff`); neverRaise gate
  lets bluffs through. Still a calling station otherwise.
- **Donald bluffs ~25%.** Bluff param 1.0 (22% heads-up after scaling).

## [1.8.76] — 2026-10-10

### New bots + Rohan bluffs (Kevin's request)
- **Rohan sometimes randomly bluffs.** Was pure calling station
  (`neverRaise` blocked everything). Now `bluffThrough: 0.30` lets ~30% of
  his rare aggressive moves through — mostly bluffs. Still calls everything.
- **New bot: Donald 🦆** (right below Alice). Tighter than Rohan preflop
  (openTier 2/3), but once in a pot he never folds (stubborn 0.90) and
  fires semi-bluffs with draws (bluff 0.20).

## [1.8.75] — 2026-10-10

### Fixed — contradiction + richer player reads (Kevin's screenshots)
- **"Fold" vs "great spot to raise" contradiction.** 3 limps then Shark
  raised to 55; coach said Fold T2o (correct) but the multiway note said
  "great spot to raise and take it down". `multiwayNote()` now suppresses
  the raise note once `currentBet > BB` — it's not dead money after a raise.
- **Table bullets now teach.** Each player shows the full exploit line
  (what the style means + how to beat it), not just the label. Added
  swimkev's line (was missing from EXPLOIT_LINES).

## [1.8.74] — 2026-10-10

### Fixed — three coach bugs from Kevin's phone screenshots
- **Made straight + flush redraw called "semi-bluff".** Kevin had 7cJc on
  9c3d8dTc (J-high straight + 4-flush). `handClass` checked flushDraw+OESD
  before made hands, returning 'draw-strong'. Now `ev.cat >= 4` is checked
  first — straight+ always classifies as 'nut' (value bet).
- **Table reads back to bullet points.** The compact inline format (v1.8.73)
  is now one-per-line bullets as Kevin prefers.
- **No solo villain read in multiway pots without an aggressor.** Coach said
  "swimkev's range..." and "vs swimkev:" in a 4-way pot where swimkev did
  nothing. `pickVillain` fell back to an arbitrary opponent. Now both the
  range note and vs-line are suppressed multiway unless someone bet/raised.

## [1.8.73] — 2026-10-10

### Fixed — table reads visible mid-hand again
- **Opponent play types show once per street.** Kevin: "coach doesnt show
  other players play type anymore mid turn." The v1.8.71 optimization showed
  the compact table reads only on the hand's first verdict; now they appear
  on the first verdict of each street (preflop/flop/turn/river).
- Regression check #18 updated in `tests/coach-scenarios.js`.

## [1.8.72] — 2026-10-10

### Fixed — version bump was missed on 6 pushes (critical)
- **All of today's fixes were invisible on phones.** Six commits pushed as
  "v1.8.71" without bumping the version, so the `?v=1.8.71` asset
  cache-busters never changed and browsers kept loading the stale cached
  JS. Bumped to 1.8.72 across `version.txt`, `APP_VERSION`, `package.json`,
  and all 16 asset URLs in `index.html`. Lesson: every push gets a version
  bump — the number IS the cache-busting mechanism.

## [1.8.71] — 2026-10-10

### Fixed — coach in limped multiway pots (from Kevin's live hand)
- **Iso-raise option for 2+ limpers in late/middle position.** Kevin's spot:
  A4o in MP with 2 limpers + dead money got a flat "fold" because the
  iso-raise gate required 3+ limpers on the button/cutoff. Now 2+ limpers in
  button/cutoff/middle with a playable hand (tier ≤ 5) offers the iso-raise
  as an option ("You can raise 4× to attack the dead money… Or fold; both
  are fine") instead of a bare fold.
- **No single-villain read in limped multiway pots.** The same hand showed
  "vs Amogh" with 4+ players in and no raise — a single read is noise there.
  The villain line is now suppressed for limped multiway pots (preflop, no
  raise yet, 4+ handed), not just 3+ limpers. Raised pots keep the aggressor
  read, where it matters.

### Fixed — engine stuck asking for action with everyone all-in (critical)
- **No betting round when nobody can act.** After Kevin called Amogh's
  turn shove, the river was dealt and hero was asked to act with 5 chips
  while Amogh was all-in — the hand couldn't reach showdown. `_bettingComplete`
  now ends the round with 0 actors, or with 1 actor who has no outstanding
  bet to match; a lone player still facing a bet keeps their call/fold.

### Fixed — range estimator misread big bets as 'wide' (from Kevin's live hand)
- **Bet sizing now measured vs pot-before-bet.** `estimateVillainRange` used
  `size/pot` where the timeline's pot includes the bet just made, so Amogh's
  225-into-135 flop overbet read as 0.625 → 'wide' → coach said "call" with
  ace-high and claimed "Amogh plays lots of hands or bluffs". True ratio is
  1.67 → polarized. Same reconstruction as `villainSizingTell`.
- **Polarized range from a non-bluffer treated as strong.** Amogh (bluff 0.15)
  shoving is not bluff-heavy: threshold now rises (+0.12) and equity is
  discounted (×0.75) instead of the reverse. The turn shove now reads as a
  clear fold, matching Kevin's live read that his ~3 outs were nearly dead.
- Regression checks #10–14 in `tests/coach-scenarios.js`.

### Fixed — recap, explanations, and message length (from Kevin's live hand)
- **Recap never says "well played" for a losing hand.** Following the coach's
  (wrong) flop call and losing 980 still earned praise. Praise is now gated
  on winning; losses get a neutral "tough loss — you stuck to the plan" note
  when no leak was found.
- **Pot odds in plain English.** "You need to win 38% of the time" → "Pot
  odds: calling 225 to win 360 — you need to win 38% of the time to break
  even." Beginners now see the price, the prize, and what the % means.
- **Bluff-catching explained.** When hero holds air facing a bet, the fold
  advice now names the concept: "Bluff-catching means calling with a hand
  that only wins if they're bluffing — like ace-high here."
- **Opponent reads shown once per hand, compact.** The full per-opponent
  scouting report repeated on every decision (600+ char messages). Now shown
  once (first verdict) as compact style tags: "🎯 Table: Alice (vault) ·
  Rohan (calling station) · …".
- **Hand log shows hole cards.** `finishHandRecord` now persists `allHands`
  (hero always, opponents if revealed at showdown); the Hands tab already
  rendered the grid but the data was never saved.
- Regression checks #15–19 in `tests/coach-scenarios.js`; 10-hand
  `coach-eval` audit loop re-run until clean.

### Fixed — cash roster topped up to 7 bots
- **Stale 6-bot rosters repaired.** Cash games showed 6 bots instead of 7
  (persisted `ps_roster_cash_v1`). `topUpRoster()` now fills cash/tournament
  rosters to the full 7 from mode defaults on load and mode switch — never
  removing a deliberate pick; heads-up untouched.
- Regression check #20 in `tests/coach-scenarios.js`.

### Fixed — hand history shows every player's cards
- **All hole cards in history, even folded.** Kevin: "i want to see all players
  hands in history, even if they folded early." `finishHandRecord` now reads
  every player's hole cards from the table at hand end (engine keeps them
  until the next hand) instead of only showdown-revealed ones. Netplay
  unaffected — unknown opponent cards still show "—".
- Regression check #17 updated in `tests/coach-scenarios.js`.

### Fixed — hand-end pause + longer auto-deal
- **Pause button.** The post-hand auto-deal can now be paused ("⏸ Pause" /
  "▶ Resume") to review the hand as long as wanted; resume continues from
  the remaining time.
- **Auto-deal 10s → 13s.** Three extra seconds before the next hand deals.
- Regression check #21 in `tests/coach-scenarios.js`.

### Fixed — confusing pot-odds message (Kevin's J4 vs Amogh)
- **Adjusted threshold now visible.** The message showed raw 41% needed, then
  said "fold" despite 52% equity — contradictory. When a strong range
  raises the bar, it now reads: "…you need 41% to break even (win this
  often and the call pays for itself over time) — but Amogh bets big with
  strong hands, so vs their range you need 53%, and you win about 52% vs
  that range."
- **Break-even explained inline** per Kevin's request.
- Regression check #22 in `tests/coach-scenarios.js`.

### Improved — win-% estimation explained, math line tightened
- **How the win % is calculated.** Per Kevin's request, the coach now notes
  the number is "played out vs random hands 150 times" and adjusted for the
  opponent's style ("lowered for their strength") — beginner-friendly and
  honest about what it assumes.
- **Tighter phrasing.** The three explainers (break-even, adjusted bar,
  simulation) were bloating messages past 600 chars; rewritten concisely to
  stay under the 400-char loop budget.
- Regression check #23 in `tests/coach-scenarios.js`.

## [1.8.70] — 2026-10-10

### Docs — README upgrades for hiring-manager review
- **New "By the numbers"**: 69 versions shipped, 1,800+ tests, 11 archetypes,
  0 deps, 4 ADRs, 3 coach-audit rounds.
- **New "Why this stack"**: one-line rationale per major decision, linked to ADRs.
- **New "What I learned (and what I'd do differently)"**: silent-failure lesson
  from the posName bug class, composition-vs-unit testing, scope-cutting, and
  what TypeScript/mobile-first would have changed.
- **Screenshot + demo-video placeholders**: `docs/screenshots/README.md` with
  exact capture instructions (1 desktop + 1 mobile + optional GIF); commented
  lines in README ready to uncomment.

## [1.8.69] — 2026-10-09

### Fixed — copy bugs from FANG audit
- **Bots page**: Rohan description "neverRaise converts" → "the neverRaise flag converts" (missing space).
- **Stats**: "1 hands · won 0" → "1 hand · won 0" (grammar).
- **Hand log**: Added non-breaking space before hand name in win messages to prevent "wins 50Pair of Kings" concatenation.

## [1.8.68] — 2026-10-09

### Fixed — CRITICAL: posName undefined in coachPostflop (blank coach on checked streets)
- **Root cause of "coach absent on checked-around streets"**: `coachPostflop()`
  didn't destructure `posName` from context, but the air-bluff branch reads it
  (`checkedAround = table.currentBet === 0 && (posName === 'button' || ...)`).
  Same bug class as v1.8.65's preflop fix. Whenever hero had air postflop with
  no bet to face, the ReferenceError was swallowed by coachVerdict's try/catch
  and the coach panel went blank — 12 of 15 such spots in a jsdom gameplay
  repro. One-line fix: destructure `posName` in `coachPostflop`.
- **Regression test**: `tests/coach-scenarios.js` check #9 (static, mirrors the
  v1.8.65 preflop check; verified it fails without the fix). Behavioral repro
  confirms 0 blanked spots after the fix.
- **Pre-existing test failures fixed**: `tests/test.js` exploit-line assertions
  for maniac/rock used case-sensitive regexes (`/trap/`, `/steal/`) but the
  lines begin "Trap…"/"Steal…". Made the two regexes case-insensitive — test
  intent unchanged, no user-facing text altered.
- Tests: 22 coach-advice + 17 scenarios + full `npm test`, all passing.

## [1.8.67] — 2026-10-09

### Docs — loop hardening for Tuesday automation
- **Known issues documented**: coach text duplication (under investigation),
  absent on checked-around streets (decision needed).
- **Automation plan updated**: Phase 0 fast static checks (scenarios + unit +
  lint) before browser audit; duplication check as P0; 60s CDN wait in verify.
- Tests: 22 coach-advice + 15 scenarios, all passing.

## [1.8.66] — 2026-10-09

### Hardening — unified decision tracking + scenario verification
- **Leak tracker respects coach**: if the coach advised the action, the leak
  tracker no longer flags it. Coach, leak tracker, and recap now agree —
  no more "math says call" vs "calling too loose" contradictions.
- **Node scenario verification**: `tests/coach-scenarios.js` runs 15 static
  checks without a browser (limpers branch, posName, handClass, jargon,
  debug hooks). Run via `node tests/coach-scenarios.js`.
- Tests: 22 coach-advice + 15 scenarios, all passing.

## [1.8.65] — 2026-10-09

### Fixed — CRITICAL: posName undefined in coachPreflop
- **Root cause of silent coach failure**: `coachPreflop()` didn't destructure
  `posName` from context. The iso-raise code referenced undefined `posName` →
  ReferenceError → try/catch → null → blank coach panel on 3+ limpers.
- This is why v1.8.63 still showed the bug — the branch condition was fixed
  but the variable was undefined.

## [1.8.64] — 2026-10-09

### Hardening — coach audit loop improvements
- **Error surfacing**: coach try/catch now logs to console in debug mode
  (`?coachdebug=1` or `window.__coachDebug=true`) and returns the error in
  the verdict object instead of silently returning null.
- **Test hooks**: `window.__coachTestHooks.testScenario()` and `.enableDebug()`
  for programmatic coach verification.
- **Regression tests**: 3+ limpers branch condition tested (nRaises===0 &&
  limpers>0); raise-blocks-limpers verified.
- Tests: 22 passed (20 + 2 new).

## [1.8.63] — 2026-10-09

### Fixed — second audit (critical rendering bug + 4 more)
From second 5-hand live audit:

**CRITICAL:**
- **Coach silent on 3+ limpers**: the limpers branch required `spot === 'open'`,
  but limpers are `spot === 'facing-open'`. Coach returned null → silent failure.
  Fixed to check `nRaises === 0 && countLimpers() > 0` directly.

**HIGH:**
- **Limpers vs raise priority**: 1 limp + raise was showing "isolate limpers"
  instead of facing-raise logic. Fixed by the nRaises check above.

**MEDIUM:**
- **Trash filter**: 52o was getting "the math says call" (37% raw equity).
  Added tier >= 6 instant fold — raw equity lies for trash hands.

**LOW:**
- **"3-bet" jargon**: remaining instances → "re-raise".
- **Loop docs**: updated `docs/coach-improvement-loop.md` with audit process
  improvements (absent-coach protocol, no mid-hand code reading, rare-spot hunting).

## [1.8.62] — 2026-10-09

### Fixed — 5-hand coach audit (11 issues)
From systematic live audit of 5 full hands:

**HIGH:**
- **Limp counter fixed**: `countLimpers()` was counting calls of raises as limps.
  83s facing a 3-bet got "great spot to raise and take it down" — dangerous.
  Now only counts calls made before any raise.
- **Board pair ≠ hero pair**: J-high on a paired board was called "weak pair".
  Now correctly identifies when hero doesn't hold the paired card → "air".

**MEDIUM:**
- **No semi-bluffs multiway**: was suggesting semi-bluffs while also saying
  "bluffs rarely work multiway". Now checks multiway draws.
- **Player count**: "5-way pot" with 6 players — was counting opponents, not total.
- **Rohan contradiction**: vs-line said "calling station", bullet said "tricky player".
  Added friend-bot archetypes (Alice=the vault, Rohan=calling station, etc.)

**LOW:**
- **Jargon removed**: "3-bet range" → "re-raise", "TAG poker" → "tight players",
  "solid TAG" → "play straightforward", "unreadable" → "hard to read".
- **Grammar**: "You're on the middle position" → "You're in middle position".
- **Board texture**: 4-flush board no longer says "make draws pay to chase"
  (the draw already completed).

## [1.8.61] — 2026-10-09

### Docs — coach methodology + competitive analysis
- **README**: Rewrote "How the coach works" with FANG-style improvement
  methodology — human-in-the-loop verification cycle, 5 audit criteria,
  bug→test→fix workflow with real examples.
- **New docs**: `docs/competitive-analysis-2026-10-09.md` (SparringPoker
  comparison, 5 learnings, prioritized roadmap) and
  `docs/coach-improvement-loop.md` (Tuesday automation plan).

## [1.8.60] — 2026-10-09

### Fixed — coach no longer value-bets bottom pair
- **Hand classification bug**: ANY non-top pair was called "second pair".
  K7 on A-Q-8-7-5 (bottom pair) was getting "second pair is usually best here"
  + a half-pot bet suggestion. Now properly distinguishes second pair from
  third pair or worse ("weak pair").
- **Weak pair = give up**: third pair or worse now gets "Check — a weak pair
  is rarely best here. Don't throw good money after bad." The coach knows
  when to let go instead of value-betting into trappers.

## [1.8.59] — 2026-10-09

### Changed — opponent reads explain player types for beginners
- **Descriptive reads**: "Station: never bluff them, value-bet big" →
  "Station: calling station — calls with any pair or draw, never folds.
  Don't bluff; bet big for value when you have it."
- All 12 archetypes now explain WHAT the player type means, not just
  the exploit. New users can understand "maniac", "rock", "calling station",
  etc. without poker background.

## [1.8.58] — 2026-10-09

### Changed — coach less rigid, more options
- **Iso-raise as option**: "You can raise 4× to punish the limpers... Or call
  behind; both are fine. Mix in the raise sometimes." — not a command.
- **Flop check-around steals**: when everyone checks to you on the button/
  cutoff, coach now suggests a bluff even multiway ("everyone checked to you").
  The bar is lower because checked-around weakness is a green light.

## [1.8.57] — 2026-10-09

### Changed — coach multiway awareness + cleaner opponent reads
- **Multiway pots**: with 3+ limpers preflop, coach now leads with
  "👥 3 limpers in the pot (45 dead money) — great spot to raise and take it down."
  instead of focusing on a single villain. Postflop 4-way+ pots get
  "bluffs rarely work multiway; bet only for value."
- **Opponent reads as bullet points**: no more mashed-up single line —
  each opponent gets their own bullet (• Alice: tricky — play straightforward).
- **No single-villain focus in limped pots**: the "vs X:" line is skipped
  when 3+ limpers are in, since the situation is about the crowd.

## [1.8.56] — 2026-10-09

### Changed — coach now suggests iso-raise bluffs
- **Punish limpers**: with 3+ limpers on the button/cutoff, coach now suggests
  <b>Raise 4×</b> as an iso-raise bluff with any playable hand (tier 5+) —
  the dead money + fold equity + position makes it profitable long-term.
- **Recap fix**: winning by fold no longer shows a contradictory "tighten up"
  lecture. Iso-raise wins get "Nice iso-raise! 🎉 You punished the limpers
  and took the dead money."
- **Jargon**: "3-bet strong hands, never float light" → "re-raise strong hands,
  never call light".

## [1.8.55] — 2026-10-09

### Changed — cash game defaults to 7 opponents
- **Full table by default**: cash games now default to 7 opponents (Alice,
  swimkev, Rohan, Amogh, Nathan, Shark, Station) instead of 3.

## [1.8.54] — 2026-10-09

### Fixed — Skip button UI state
- **Skip now disables controls** when folding the hero's hand (was leaving
  Fold/Call/Raise buttons enabled, causing a "glitched" error notice).
- **Safer bot fast-forward**: wrapped the immediate bot action in try/catch
  so a bad bot decision can't break the hand.

## [1.8.53] — 2026-10-09

### Changed — tournament blinds now double every level
- **Pure doubling**: L1 5/10 → L2 10/20 → L3 20/40 → L4 40/80, etc.
  Simple, predictable, and creates good practice pressure with 8-hand levels.
- **Antes from level 4**: standard tournament antes (BB/8) kick in at L4.

## [1.8.52] — 2026-10-09

### Fixed
- **Skip button**: now immediately advances past bot thinking delays instead of
  appearing to do nothing. Bot actions trigger instantly on skip.
- **Coach jargon**: "3-bet your strong ones" → "re-raise your strong ones";
  "solid TAG" → "strong tight-aggressive player".

### Changed — per-mode rosters
- **Each mode remembers its own opponents**: cash and tournament now have
  independent selections. Switching modes no longer carries the other mode's
  picks. Tournament defaults to 7 opponents; cash defaults to 3.

## [1.8.51] — 2026-10-09

### Changed — tournament requirements & payouts
- **Full table required**: tournaments now need 8 players (you + 7 opponents)
  for realistic bubble and ICM dynamics. Starting with fewer shows a prompt.
- **Top 3 payout display**: tournament end now shows 🥇🥈🥉 placements with
  50/30/20 prize pool split.

### Changed — tournament-aware coach
- **Stage tips**: coach now shows stage-specific guidance — Early (play like cash),
  Middle (steal more), 🫧 Bubble (3 paid! tighten/bully), 🏁 Final 3 (survival).
- **Simpler language**: removed MDF, "implied odds", "reverse implied odds" —
  replaced with plain explanations. "Leak to fix" → "To improve".

## [1.8.50] — 2026-10-09

### Fixed — bot selection across modes
- **Stale picks pruned on load**: switching from tournament to cash no longer
  leaves tournament bots in the selection blocking new picks, and startGame
  can no longer launch a cash game with tournament bots.

### Changed — tournament bots
- **Renamed**: Grinder→Pro, Bubble→Nit (cleaner, more professional).
- **New**: Bully (big-stack ICM pressure) and Gambler (Harrington-style super
  aggressive) — researched from tournament literature for realistic practice.

### Changed — coach recognizes semi-bluffs
- **Semi-bluff praise**: winning with a strong draw + aggression now says
  "Nice semi-bluff! 🎉" instead of just flagging the deviation.

### Fixed — tournament blinds
- **Tournament now starts at your configured blinds** (e.g. 5/10) instead of
  jumping to hardcoded 10/20. Blind levels scale from your SB/BB setting.
- **Setup screen clarifies**: tournament mode now shows "🏆 Tournament: starts
  at X/Y, blinds go up every N hands" under the settings.

### Changed — simpler coach language
- **Beginner-friendly wording**: replaced jargon like "equity", "range",
  "polarized", "SPR", "ICM", "3-bet", "fold equity", "variance", "pot odds"
  with plain language (e.g. "chance of winning", "re-raise", "be a bit tighter
  in tournaments"). "Leak to fix" → "To improve".

## [1.8.49] — 2026-10-09

### Changed — bot roster by game type
- **Tournament mode is back** — always visible, no longer behind a flag.
- **Separate default bots per game type**: cash shows Shark/Station/Maniac/Rock;
  tournament shows Grinder/Bubble. Alice, friends, and custom bots appear in
  every mode. Switching modes prunes unavailable bots from the selection.
- **Alice moved to the top** of the roster, ahead of custom bots.
- **Shorter classic names**: TAG Shark→Shark, Calling Station→Station,
  The Maniac→Maniac, The Rock→Rock, The Grinder→Grinder, Bubble Boy→Bubble.

### Changed — coach celebrates wins
- **Win-aware recap**: ignoring the coach but winning now leads with praise
  ("Bluff worked! 🎉" for fold-wins, "You won the hand! 🎉" otherwise), with
  the leak to fix below it. Losses keep the direct "Leak to fix" framing.
- **Cleaner opponent reads**: 1-2 opponents get one style note per line;
  3+ stay compact. Style notes rewritten in plain beginner language.

## [1.8.48] — 2026-10-09

### Changed — code quality & debloat pass
- **ESLint gate added** (`eslint.config.js`, dev-only): catches unused vars,
  unreachable code, and redeclarations. Full codebase now lint-clean.
- **Dead code removed**: unused `foldEquityNote` coach helper, 9 orphaned CSS
  classes, dead `advancedStats` feature flag, unused catch params (76× `catch
  {`), dead stores in online/evaluator/test files.
- **Fixed**: `index.html` cache-busters now track the version (v1.8.47 shipped
  with stale `?v=1.8.46` — caught by the component suite).
- **README**: added "How the coach works (and how it gets better)" and "Fair
  dealing" sections — honest docs on the rules-engine coach, the daily
  improvement loop, and CSPRNG shuffling.

## [1.8.47] — 2026-10-08

### Changed — solver-grade coach upgrade
- **Minimum defense frequency**: facing a bet, the coach now shows the MDF
  (`pot / (pot + bet)`) alongside your pot-odds math.
- **Tournament ICM**: a risk premium (4–12% by stack depth) is added to the
  equity you need near pay jumps, with a plain-English "tournament tax" note.
- **Short-stack push/fold**: at ≤12bb in tournaments the coach switches to
  shove-or-fold using the built-in push/fold chart — no more flat-calling
  short.
- **River population prior**: rivers are under-bluffed at these stakes, so the
  coach over-folds slightly to river aggression (unless villain is a known
  bluffer).
- **Blocker-aware bluffs**: holding the nut-flush blocker is now cited as a
  reason to bluff.
- **Bubble exploitation**: as the big stack in a tournament, the coach widens
  steal raises — medium stacks must over-fold to survive.
- Fixed a missing space in the coach's math line ("here. Math says").

### Changed
- **README rewrite**: current feature set (11 bots, 1,800+ tests, session
  resume, solver-informed coach), outdated info removed.

## [1.8.46] — 2026-10-08

### Added
- **Resume offline session**: leaving the page no longer loses your game.
  Stacks (yours and every bot's) are saved after each hand and best-effort
  when the page closes; the setup screen now offers a "Resume last session"
  button (with hand number, mode, your chip count, and save time) that
  restores the exact stacks, blinds, and tournament level. Mid-hand exits
  forfeit the dead hand — a fresh hand starts with the same chips.

## [1.8.45] — 2026-10-08

### Added
- New prebuilt bot **Alice** ("The vault"): ultra-safe, never bluffs, folds
  almost every weak starting hand, sizes value bets unpredictably (small or
  big), disciplined folds, and almost always calls with two pair or better.
  Very hard to win money from. Coach exploit line included.

### Changed
- Named bots play slightly more hands (one tier looser each: swimkev, Rohan,
  Amogh, Nathan, The Grinder, Bubble Boy, TAG Shark). The classic training
  archetypes (Calling Station, The Maniac, The Rock) are untouched.

### Fixed
- **Mobile raise panel**: on phones it slid under the bottom tab bar, hiding
  Confirm/Cancel with no way out. It is now a compact fixed dialog centered
  on the felt (fully visible, always tappable). Desktop unchanged.
- **Mobile dark-mode bottom seam**: the tab bar height and the hero-bar
  offset now share one variable, so no gap/overlap line shows between them.

## [1.8.44] — 2026-10-08

### Removed
- The "New version available" update toast: it was unreliable (Kevin). The
  footer "Check for updates" button remains the single update path.

### Fixed
- Typeable bet amount was rendering in near-black on the always-dark bet
  panel (light theme's `--gold` is dark bronze). It now uses a fixed light
  gold readable in both themes.

## [1.8.43] — 2026-10-08

### Fixed
- Coach: second pair (e.g. QQ on an Ace-high flop) was labeled a "Bluff" — it
  fell through to the air-ball branch. It now gets its own thin-value/
  protection guidance ("Bet ~½ pot — second pair is usually best here…")
  heads-up with a reason, else a pot-control check.

## [1.8.42] — 2026-10-08

### Fixed
- Raise slider topped out at ~10% of the legal range (e.g. 124 of a 1,060 max):
  the HTML slider was `max="100"` while the JS divided by 1000. Now `max="1000"`,
  so the slider spans the full [min, all-in] range.
- Bet amount is now typeable: the amount field accepts exact chip counts
  (numeric keyboard on mobile), clamps to the legal range, syncs both ways
  with the slider, and Enter confirms.

### Changed
- Hand-end auto-deal countdown shortened 16s → 10s.

## [1.8.41] — 2026-10-08

### Changed — coach upgrade (poker theory deep dive)
- New concepts: SPR + commitment guidance ("SPR ~2, you're committed with top
  pair"), implied odds (deep stacks vs paying opponents), reverse implied odds
  (non-nut draws vs tight ranges), range reading from the hand's action history
  (callers capped, raisers strong, overbets polarized), blind-steal spots, and
  villain sizing tells (tiny bet = weak, overbet from a nit = nuts).
- Fixed 3 advice bugs: facing a 3-bet no longer mislabeled as a 3-bet spot
  (proper 4-bet branch: premiums 4-bet ~2.3x, marginal broadways fold);
  3-bet sizing is now 3x in position / 4x out of position; equity is computed
  vs the villain's range (not random hands) when facing aggression.
- Premiums never fold to a single all-in 3-bet/4-bet (was: fell through to fold).
- All tips rewritten in beginner-friendly language; jargon gets a one-clause
  explanation inline. Coach stays honestly labeled as heuristics, not a solver.
- Post-hand recap: at most one praise line + one leak to fix, shown in the
  coach box after each hand, in the Coach tab, and in the hand story history.
- New 10-hand eval harness (`tests/coach-eval.js`): auto-plays 10 hands, flags
  illegal advice, math errors, contradictions, and tone problems — clean.
- New unit tests: SPR/implied/RIO helpers, recap builder, update-flow kept green.

## [1.8.40] — 2026-10-08

### Changed
- Hand-end result is now an ephemeral **win splash** (PokerStars/GGPoker-style)
  instead of the blocking popup: a single pill-shaped line ("🏆 You win 1,200!")
  centered on the felt that fades on its own after ~3s. No close button, and
  `pointer-events: none` so it never blocks the board. The per-pot breakdown
  stays in the hand log and the topbar "Last:" chip. Online multiplayer uses
  the same splash.

## [1.8.39] — 2026-10-08

### Fixed
- Mobile seat names truncated ("The Gri…", "realswi…"): seat boxes slightly
  wider (72px max, was 64px) and names slightly smaller (0.55rem, was 0.6rem),
  so full names fit; ellipsis remains as the backstop for very long names.

## [1.8.38] — 2026-10-08

### Fixed
- Mobile felt layout (iPhone): the hero bar is `position: fixed` and covers
  the bottom ~30% of the felt, which buried the pot pill, community cards,
  and hero seat behind it. The board (pot + community) moved to 32% (visual
  middle), the pot pill flows in place instead of absolute-positioning down
  inside the board, and the mobile seat ring shifted up (hero at 54%) to
  clear the betting panel. Desktop unchanged.

## [1.8.37] — 2026-10-08

### Fixed
- "Check for updates" reload now navigates with the new version in the URL
  (`?v=<new>`) instead of `location.reload()` — the old reload kept the stale
  `?v=` param in the address bar, so the URL still showed the previous version.
- Seat boxes expand to fit their content (`width: max-content`, up to 170px on
  desktop) instead of clipping: v1.8.36's `overflow: hidden` cut off the dealer
  button and SB/BB badges, which intentionally overlap the seat edge. Long
  names truncate with an ellipsis; avatar and badges are never clipped.

## [1.8.36] — 2026-10-08

### Fixed
- Seat emoji overflow: boxes now clip content properly.
- Mobile bottom bar compact: 36×50 hero cards, 32px buttons, more felt room.

## [1.8.35] — 2026-10-08

### Fixed
- Desktop seats compact: 88-100px wide (was 118px), smaller text, action text hidden (in hand log). Felt taller (520px). No more overlaps.

## [1.8.33] — 2026-10-08

### Changed
- Shuffle now uses a CSPRNG (`crypto.getRandomValues` in browser, Node `crypto`
  in tests) instead of `Math.random`, with rejection sampling for unbiased
  Fisher-Yates indices — the browser-side equivalent of how regulated sites
  (e.g. PokerStars' GLI-certified quantum RNG) seed shuffles from strong
  entropy. The whole deck is still shuffled once before the hand and never
  re-dealt. Legacy caller-supplied rng param kept for deterministic tests.
- New shuffle tests: 52-unique-cards invariant, chi-square uniformity of the
  first-card rank over 6,500 shuffles, all 52 cards dealt over 500 hands,
  `randInt` uniformity, seeded-rng determinism.

## [1.8.32] — 2026-10-08

### Fixed
- Desktop seat layout: 8 seats now use explicit evenly-spaced positions (was ellipse math causing overlaps on left/right sides).

## [1.8.30] — 2026-10-08

### Fixed
- Mobile seat layout: 8 seats now use explicit evenly-spaced positions instead of ellipse math. No more squished/overlapping seats on left and right sides.

## [1.8.29] — 2026-10-08

### Changed
- Pocket pairs never fold preflop to normal bets — any pair is always playable. Only vs all-ins do small pairs sometimes fold.
- Added "Check for updates" button in footer for manual version checks during live testing.

## [1.8.28] — 2026-10-08

### Changed
- Homepage simplified: removed duplicate "▶ Play" button. Now one clear "♠️ Deal me in" CTA at top and bottom (identical). Less redundant, cleaner for recruiters.
- Amogh now always raises QQ+ first-in (was 20%).

## [1.8.27] — 2026-10-08

### Fixed
- Bot preflop realism: tier-1 hands (QQ+, AKs) never fold preflop — vs a single
  open they 3-bet or call; vs a 3-bet they 4-bet or flat. Tier-2 hands
  (JJ-TT, AKo, AQs/AJs/KQs) also never fold to a single 3-bet at 100bb
  (TAGs were folding JJ/AKo ~77% of the time — same leak class).
  (Amogh folding KK preflop was the reported bug.)
- 4-bets now sized ~2.3x the 3-bet instead of automatic all-in shoves.
- C-bet/value sizing standardized to half-pot through three-quarter-pot.
- Early position plays a tier tighter facing a raise; blinds keep pot-odds defense.
- Short-SPR + strong equity hands commit instead of playing turns/rivers.
- Amogh bombs monsters 70% facing a raise, 20% first-in (was 90% always).

## [1.8.25] — 2026-10-08

### Fixed
- Roster restore no longer caps opponents at 5 when switching game modes.

## [1.8.24] — 2026-10-08

### Changed
- Smaller hero cards (44x62), more compact buttons, pot pinned center-table,
  opponent bet badges visible, "Your turn" text hidden on mobile.

## [1.8.23] — 2026-10-08

### Changed
- Ultra-minimalist mobile design: 56px seats, smaller text, even spacing.

## [1.8.22] — 2026-10-08

### Fixed
- Seat ellipse compressed so all 8 seats visible above the action bar.
- Turn status made compact; max opponents raised to 7.

## [1.8.21] — 2026-10-08

### Changed
- Table rewrite: fixed 8-seat layout (empty seats show as dimmed "Open" placeholders).
- Opponent seats are cardless mid-hand (avatar + name + stack only); cards expand inline face-up at hand end or on voluntary show.
- Hero cards moved to a dedicated always-visible strip (`#hero-cards`) above the action bar; seat-0 on the felt is cardless.
- CSS cleanup: deleted 5 competing seat-card size rules + dead `#seat-0 .pcards` / `#screen-table .hero-cards` overrides; one consolidated TABLE REWRITE block is the single source of truth.
- Hand-end controls: inline in the hero bar on mobile, falling back to the winner banner.

## [1.8.20] — 2026-10-08

### Fixed
- Hero cards visibility (seat moved up, action bar compacted).
- Action button color contrast (fold red, call green, raise gold).

## [1.8.19] — 2026-10-08

### Changed
- PokerNow-style hand end: no blocking modal. Small toast + inline "Next hand" button. All hands revealed face-up at showdown.
- Hero seat moved up (62%) — cards no longer hidden behind action bar.

## [1.8.18] — 2026-10-08

### Changed
- Modern v2 redesign: floating minimal seats, clean felt, refined cards/buttons/tab bar. Muse-clean aesthetic.

## [1.8.17] — 2026-10-08

### Changed
- Modern Muse-clean mobile redesign: softer felt, minimal seats with blur, clean action buttons, elegant winner toast.

## [1.8.16] — 2026-10-08

### Fixed
- Hero seat cards now 56×78 (were 20×30) — the 72×100 rule was targeting the wrong element (.hero-cards instead of #seat-0 .pcards).
- Winner banner redesigned as a compact dismissible toast at the top — no longer blocks the table.

## [1.8.15] — 2026-10-08

### Fixed
- Pot/board moved lower (55% desktop, 58% mobile) — no longer overlaps the top seat.
- Raise bet-panel now opens above the hero seat instead of covering hero cards.

## [1.8.14] — 2026-10-08

### Fixed
- Stats → Recent hands showed wrong suits on every row (hearts/diamonds transposed in the suit-letter map). Hands view was always correct.
- Stats per-hand P/L now includes blind/ante postings. Previously the baseline was snapshotted after blinds were posted, so folding the BB showed 0 instead of −10. (This was the shape of the reported "loss on the wrong row" — a systematic blind exclusion, not a row shift.)
- Stats "Won X" label now shows what the hero actually won (side-pot wins no longer display the full pot).
- Grammar: "You take back" instead of "You takes back" in hand log and topbar result.
- Lobby: the ▶ Play hint's bot count is now live ("vs 4 bots") instead of a hardcoded "vs 3 bots"; subtitle no longer advertises flag-hidden modes (tournament, heads-up, push/fold).
- Lobby blind inputs no longer flag valid values as invalid (`step=5` made the 5/10 defaults themselves fail validation; now `step=1`).

## [1.8.13] — 2026-10-08

### Fixed
- Safari: pot no longer covered by top seat (CSS stacking context fix — z-index on #board-area, not just .pot).
- Mobile hero cards redesigned PokerNow-style: bigger cards (72×100), smaller cleaner text, overflow hidden.
- Removed cut-off action text under seats ("Amogh c...") — redundant with hand history.
- Mobile action buttons now 44px touch targets with better spacing.

### Added
- Feature flags: advanced modes (tournament, heads-up, push/fold) hidden by default. Enable via `enableFlag('name')` or `?flags=name`.
- Coach now position-aware ("You're on the button") with multi-opponent reads.
- Coach naturally accounts for suitedness and multi-way pots in its reasoning.

## [1.8.12] — 2026-10-07

### Fixed
- Pot pill now paints above seats on full tables (was partially hidden behind a seat in 6-max).
- Stale "Last:" result from a previous session no longer lingers in the table topbar when starting a new game.
- Safari fallbacks: `100vh` before `100dvh`, `-webkit-backdrop-filter` for the modal overlay (`:has()` and `dvh` need Safari 15.4+; `env(safe-area-inset-*)` already used).

## [1.8.11] — 2026-10-07

### Added
- Phone bottom tab bar: 🃏 Table, 💡 Coach, 📖 History, ☰ Menu with slide-up panels. No more scrolling to find the hand log or coach tips.

### Fixed
- Folded cards are no longer removed — you always see your own hand, even mid-hand after folding.
- Compact phone table: smaller cards/text that fits the viewport (PokerNow-style).
- Fixed dead CSS selectors that left the action bar covering content.

## [1.8.10] — 2026-10-07

### Fixed
- Phone: action buttons now stay pinned to the bottom of the screen (were scrolling away mid-hand).
- You always see your own cards, even after folding (folding hides them from the table, not from you).
- Mock-mode "Create table" crash fixed (`myEmoji` → `loadEmoji`).
- Returning to the tab after switching apps now auto-reconnects (was stranding players).
- Sitting out mid-hand no longer corrupts the hand ("Seat undefined wins").

## [1.8.9] — 2026-10-07

### Fixed
- Online "Show my cards" button now appears correctly (hole cards cached).
- Online seats show emoji in mock mode too.
- Bankroll chip now actually shows lifetime profit (was stuck at 0).
- Hand history grid renders everyone's cards correctly (was blank).
- "Pair of Sixes" typo fixed.

## [1.8.8] — 2026-10-07

### Added
- **Show your cards (online)** — PokerNow-style: after a hand, tap "👁 Show my
  cards" to voluntarily reveal your mucked hand to the table.
- **Stats hand history** — last 10 hands, each expandable with game mode and a
  "▶ Replay hand" button that opens the hand replayer.

### Fixed
- **Bankroll chip** now shows lifetime profit (persists across refreshes)
  instead of resetting to 0.

## [1.8.7] — 2026-10-07

### Changed
- **Friend bots play looser** — swimkev, Rohan, Amogh, and Nathan now call
  wider when the price is small relative to their stack (40 chips from 3000
  is nothing), and size up their bets a bit. More like a real friendly game.

## [1.8.6] — 2026-10-07

### Added
- **Tournament blind interval** — choose how often blinds go up (default 8 hands).
- **Tournament rebuys** — optional; busted players (you + bots) can buy back in.

### Fixed
- **Collapsible result banner** — hand results now start as a slim bar; tap to
  expand details, tap again to collapse. Never blocks the board, never
  disappears until the next hand. Same for online.
- Round-bets example now uses 27 (not 67).

## [1.8.5] — 2026-10-07

### Fixed (mobile UX audit)
- Logo now taps back to home.
- Action buttons stick to the bottom on phones — no more scrolling to find
  Fold/Call/Raise.
- Nav tabs get a fade hint so it's obvious they scroll.
- Bigger touch targets: bet slider thumb, bot rename, stat info, banner
  dismiss.
- In-game topbar wraps cleanly on small screens.
- Escape closes the Feedback modal.

## [1.8.4] — 2026-10-07

### Fixed
- **Hand history redesign**: everyone's hole cards now show in an organized
  grid at the top (not scattered), result box uses readable colors in both
  themes.
- **Update toast is dismissible**: tap ✕ to finish your hand first; it reminds
  you again in 30 minutes. Online tables auto-rejoin by name after refresh.

## [1.8.3] — 2026-10-07

### Fixed — mobile table UX
- **Board no longer covered on mobile**: compact seat badges, smaller cards,
  and a taller felt keep all 5 community cards visible even 8-handed.
- **Winner banner is dismissible**: tap ✕ to see the board behind it; also
  more compact on small screens.

## [1.8.2] — 2026-10-07

### Added
- **SB/BB position badges**: the small blind and big blind seats now show
  SB/BB pills next to the name (offline and online), matching the dealer
  button style — no more guessing who posted.
- **Pick your emoji**: choose the avatar shown above your seat — a picker on
  the home screen and in the online lobby (30 options, saved locally). Your
  pick travels with you to online tables via the relay.

### Fixed
- **Bet panel opens at the minimum**: tapping Bet/Raise now starts the slider
  at the min legal amount instead of ¾ pot — slide up from there.
- **Worker: chat in lobby snapshots** (`getLobby` now includes the last 50
  messages, like the game snapshot) and **no more double feed lines** on
  timer auto-actions.
- **Worker: `sbIdx`/`bbIdx` in snapshots** so online clients can render
  blind badges; player `emoji` round-trips through join → snapshot.

## [1.8.0] — 2026-10-07

### Added — multiplayer round (PokerNow comparison)
- **💬 Table chat** in online lobbies and games: 200-char messages, server
  relayed, last 50 kept. The #1 thing that makes multiplayer feel alive.
- **Online rebuy**: busted (or short) players top back up to the starting
  stack mid-game; buy-in count tracked per player.
- **📊 Session ledger** (online): per-player buy-ins, stack, and net — the
  trust layer for settling up with friends.
- **"Join sitting out"** checkbox: join a running table as a spectator without
  being dealt in.
- **Host migration**: if the host's connection drops (not a clean leave), a
  connected player who hits Start takes the crown instead of the room
  soft-locking. Transient drops don't strip the host.

## [1.7.3] — 2026-10-07

### Fixed — hiring-manager review round (10 bugs)
- **Stats "Record vs archetypes"**: dropped the misleading split-profit
  attribution (identical figures across archetypes) — rows now show
  hands / won / win%, which is the honest per-archetype signal.
- **Roster selection persists** across reloads (mode/username/renames already
  did); stale ids are dropped. Roster card clicks now notify the app so the
  count, quick-start hint, and saved selection stay in sync.
- **Coach vs stations**: pure-bluff suggestions are suppressed when the
  villain rarely folds; Rohan's stubbornness raised (0.55 → 0.80) to match
  his "calls everything, never bluff him" persona.
- **Bot preflop defense**: maniacs complete the SB heads-up getting 3:1
  instead of folding trash; all bots defend vs min-raises instead of
  over-folding speculative hands.
- **Duplicate bot names rejected** in the custom-bot builder (roster rename
  already guarded).
- **CSS**: defined the missing `--line` variable (hand-history modal borders).
- **Glossary**: Tilt entry no longer claims "the bots never tilt" — they do
  (🌡️ badge), and that's the lesson.

## [1.7.2] — 2026-10-07

### Added
- **💬 Feedback button** in the nav: a small form (Bug / Idea / General,
  title, details) that opens a pre-filled GitHub issue in a new tab —
  version, browser, and screen size are attached automatically. Zero backend.

## [1.7.1] — 2026-10-07

### Fixed — restored features lost in a stash mishap
- **Multiplayer sit-out/back-in:** the Sit out button, seat badges, blind/action
  skipping, mid-hand fold, and all-in pot eligibility are back, with the worker
  protocol (`{t:'sitout'}`) and 32 netplay + 3 worker regression tests.
- **In-table hand history:** the 📖 button opens past hands mid-game again;
  the story HTML is now one shared function used by both the modal and the
  Hands tab.
- **Raise UX:** the raise panel again opens at the minimum legal raise with a
  Min quick button; opening bets still default to ¾ pot.
- **Results pacing:** the hand-end pause is 16 seconds again (was 6), and the
  winner banner is docked at the bottom so the board stays visible.
- **Bankroll pill:** Reset Stats and hero rebuy now zero the session pill
  immediately.

## [1.7.0] — 2026-10-07

### Added — bot realism: rebuys, tilt, tournament pros, thinking explainer
- **Bot rebuys with seat counters (PokerNow-style):** busted bots buy back in
  based on their rebuy tendency (Maniac always, Rock rarely), with a ×N badge
  on their seat and a hand-log line. Toggleable in Table settings; a bot that
  declines leaves the table.
- **Tilt meter:** bad beats (strong hand cracked at showdown), big-pot losses,
  and bust-outs steam bots up; wins and time cool them off. Tilted bots play
  more hands, blast more, and call down lighter — a 🌡️ badge marks the seat.
- **Two tournament archetypes:** The Grinder (tight, relentless 3-bets,
  correct short-stack shoves) and Bubble Boy (folds everything but the nuts).
- **Post-hand bot-thinking notes:** the 1–2 most teachable bot bets/raises get
  a 💭 hand-log line explaining the range logic and your exploit.
- **Custom-bot calibration:** new Tilt-proneness and Rebuy tendency sliders.

### Added — smarter coach
- Coach now teaches TAG aggression: value-bet and semi-bluff math, bluff
  break-even % (½-pot needs 33% folds), 3-bet sizing (~3× the open), bluff
  3-bets with blockers, and bluff-catching vs aggro villains.
- Every tip ends with a per-opponent exploit line (vs the Station: value bet
  big, never bluff…).

### Added — stats & setup UX
- **Stat ⓘ popovers:** every Stats card explains what it means and how it's
  calculated inline (VPIP, PFR, Aggression Factor, bb/100…).
- **Roster selection rework:** named bots (swimkev, Rohan, Amogh, Nathan)
  lead the roster; heads-up locks to exactly 1 opponent (swimkev by default)
  with over-selection refused; pick-order badges; count always derives from
  the selection; leaving heads-up restores your table.
- **Raise UX:** offline raise panel starts at the minimum legal raise
  (PokerNow-style) with a Min quick button; opening bets still default to
  ¾ pot.
- **In-table hand history:** 📖 button opens the Hand Story without leaving
  the table.
- **Results pacing:** 16-second hand-end pause (was 6); winner banner docked
  to the bottom so the board stays visible.
- **Multiplayer:** per-turn timer (Off/15s/30s/45s/60s, auto-check/fold) and
  sit-out/back-in with seat badges.

### Fixed
- Reset Stats / rebuy / leave-table now immediately zero the session
  bankroll pill.
- `getArchetype` fallback is id-based (shark) instead of positional, so
  roster reordering can't change bot behavior.

## [1.6.2] — 2026-10-07

### Fixed
- Session bankroll pill's tooltip/accessible label now says chips, not
  "big blinds".

## [1.6.1] — 2026-10-07

### Fixed
- **Topbar "Last:" totals multi-pot wins:** uncalled "takes back" entries no
  longer break the winner grouping, so "Last: You +1,143" is shown instead of
  just the main pot's "+40".
- **Session bankroll in chips:** the topbar pill now reads "+1,250 session"
  instead of "+125 bb session".
- **Legacy BB fallback rounding:** old hand records without chip amounts show
  "-13.4 bb" instead of float garbage like "-13.437999999999999 bb".
- **Stale "Waiting for X…" cleared** from the action bar during the results
  pause.

## [1.6.0] — 2026-10-07

### Fixed (player-reported)
- **Hand-end results no longer flash by:** the table now pauses 6 seconds after
  every hand with a "Next hand ▸" button and an auto-deal countdown, so the
  winner banner, board, and revealed hands can actually be read. Skipped
  (fast-forward) hands still advance instantly, and ⏩ Skip during the pause
  jumps straight to the next hand.
- **Win amounts are exact:** the "🏆 You win N!" banner and the persistent
  "Last:" topbar line now total what the winner actually took across main and
  side pots (previously the topbar showed only the first pot's share, e.g.
  "+40" on a 685 win). Verified live: banner matched the pot exactly on
  real hands.
- **All bot hole cards revealed at hand end:** every bot shows its cards
  face-up when a hand ends — even folded ones — so you can study how each bot
  played (practice mode). A folded hero sees card backs with a "👁 Show my
  hand" choice, PokerNow-style.
- **Results shown in chips, not BB:** every +/- result (hand list, history,
  per-archetype rows, biggest pot) now reads "+1,250" / "-340" instead of
  "+125 bb". Records saved before this release fall back to BB text.

### Added
- **📖 Hand Story view:** each saved hand now has a clean, phone-readable
  text narrative (streets, actions, board, result, your net) alongside the
  step-through replayer. Hand rows are tidied for narrow screens.
- **Quick-start mirrors your setup:** "♠️ Deal me in" now starts exactly what
  you configured (mode, opponents, stacks, blinds) with a live hint line,
  instead of forcing a fixed 3-bot cash game.

### Changed
- **Smoother bot action flow:** community and hole cards are diff-synced, so
  only newly dealt cards animate — the flop no longer rebuilds when the turn
  lands. Bets fly a chip to the pot, action badges pop, and changed
  pot/stack/bet values pulse instead of snapping.

### Tests
- 1,400 unit + 478 component + 62 netplay + 16 worker assertions green;
  smoke test drives the real app through the new hand-end flow with no JS
  errors. New regression coverage: chip deltas, hand story, bot reveal,
  hero show/muck, next-hand controls, win-amount math, legacy BB fallback.

## [1.5.2] — 2026-10-07

### Fixed
- **Hibernated sockets survive DO restarts:** the per-socket attachment now
  carries the room code, and a socket that speaks up on a restarted instance
  re-registers for broadcasts. Previously, any worker restart/eviction left
  live sockets failing every message with "Room not found" (the lobby looked
  fine, then Start died) — caught by a live two-client test, reproduced in
  `tests/worker.test.js` (fails without the fix, passes with it).

## [1.5.1] — 2026-10-06

### Fixed
- **Dropped connections now auto-reconnect:** a lost relay socket redials with
  backoff and re-sends join, so the Room reclaims the seat and the client
  resyncs to the live table instead of stranding on a stale lobby.
- **Rooms survive host disconnects + worker eviction:** room state persists to
  Durable Object storage (`Room.toJSON`/`fromJSON`); a guest joining minutes
  after the host vanished finds the room intact.
- **Fast redial no longer loses the seat:** a reconnect arriving before the
  server processes the old socket's close is now treated as a session takeover
  instead of being rejected as "name taken."
- **Online status accuracy:** the home status pill now reports the actual mode
  ("Live relay ready" vs "Local mock") instead of always claiming the mock.
- **Coach tip naming:** hole cards are named high-card-first ("Jack Nine")
  instead of in random deal order.

### Added
- **Update-available toast:** a long-open tab polls `version.txt`; when a new
  release lands it offers one-click Refresh instead of needing a hard refresh.
- **One-tap start ("Deal me in"):** a hero button on Play starts a cash game
  vs 3 bots immediately — no configuration wall.
- **Skip hand:** fast-forwards bot-vs-bot streets after the hero folds
  (or folds the hero's live hand first).
- **Turn status line:** explicit "Your turn" / "Waiting for X…" so it's never
  ambiguous why the action buttons are idle; plus a persistent compact
  last-result line in the top bar.
- **Accessibility:** cards announce rank and suit to screen readers; the raise
  slider has an accessible name.
- **Bot renames reject duplicates** inline (two "Doyle"s at one table).

## [1.5.0] — 2026-10-05

### Added
- **Visual polish pass (no behavior changes):** textured felt (woven gradient +
  top light + vignette), staggered card-deal animation, button press physics,
  view transitions, semantic action-button colors (check = blue, call = green,
  bet/raise = gold), pot restyled as a pill badge, Georgia serif display type
  with monospace hand log (system stacks only — the app stays offline-first),
  bot "thinking" dots on the to-act seat, and a remembered **light theme**
  (warm paper, toggle in the top bar, persisted in localStorage).

## [1.4.2] — 2026-10-04

### Fixed
- **Hand replayer street-jump buttons:** the Pre-flop/Flop/Turn/River buttons
  rendered but never responded to clicks — `ui.js` tags them with
  `data-street` while `app.js` wired clicks via a `[data-rp-street]`
  selector that matched nothing (found by live-browser playtest of v1.4.1).
  Wiring now uses the same attribute, scoped to the replay view.

### Tests
- Smoke test now clicks a street-jump button in the replay viewer and asserts
  the frame actually moves (and the flop renders, or the jump lands at the end
  for preflop-ending hands). Verified the new assertion fails against the
  unfixed wiring and passes with the fix.

## [1.4.1] — 2026-10-04

### Fixed
- **Engine crash on broke players ("zombie" bug):** a busted player left seated
  with 0 chips (cash games never marked them `sittingOut`) held no cards but
  counted as a live player. A hand could then run to a showdown with no eligible
  winner and crash in `_showdown` (`TypeError: Reduce of empty array`), or award
  a pot to a cardless player by fold. `livePlayers()` now only counts players
  who can still contest chips (not folded/out and `stack > 0 || totalBet > 0`);
  all-in players are unaffected. `_showdown` also hardens the empty-eligible
  case: contributors are refunded their slice at that level (chip-conserving)
  instead of throwing, and the refund is flagged on the `handEnd` event.
- **Cash-game bot top-up:** felted bots (0 chips) now top back up to the full
  buy-in like the rest of the table, instead of sitting out every future hand as
  cardless zombies and slowly killing the table.

### Tests
- 1,058 headless tests (was 1,041): new regression tests replicate the exact
  crash scenario (broke players seated, hero SB folds to a short-stack BB
  blind — asserts no throw, fold-win to the shorty, chip conservation), an
  all-in showdown with broke players seated, and a direct degenerate
  `_showdown` call (asserts no throw, contributor refund, conservation, and the
  `refunded` flag on `handEnd`). Verified the new tests fail against the
  unfixed engine (10 failures) and pass with the fix; a 12,000-hand soak
  diagnostic completed with zero crashes.

## [1.4.0] — 2026-10-04

### Added
- **Hand replayer** (new "Hands" tab): every finished hand is now captured as a
  per-hand action/event record (hero hole cards, blinds/antes, every action
  with street and running pot, board by street, winners/result) and persisted
  to localStorage (`ps_hands_v1`, last 50 hands, newest first — existing stats
  keys untouched). Open any hand to replay it street by street: ⏮ Start /
  ◀ Prev / Next ▶ / End ⏭ plus Pre-flop/Flop/Turn/River jump buttons, with
  board cards, action list, running pot, and result at the final frame.
- New DOM-free module `js/replay.js`: capture (`startHandRecord`,
  `recordHandAction`, `recordHandStreet`, `finishHandRecord`), storage
  (guarded, capped), and a replay state machine (`replayState`,
  `frameIndexForStreet`).
- Engine: `actionTaken` events now carry `street` (one-line, backward
  compatible) so capture doesn't depend on event-pump timing.

### Tests
- 1,041 headless tests (was 981): +41 unit tests — deterministic capture of a
  rigged preflop shove (action sequence, pot evolution 5/15/110/200, winners,
  hero net), a rigged multi-street hand (street frames in order, exact flop
  cards, non-decreasing pot, step forward/back), synthesized ante/blind
  ordering, and storage cap/ordering/clear. +21 jsdom component tests —
  hand-list rendering (rows, net styling, hole cards, empty state, open-by-id),
  replay viewer frames (start/mid/flop/end, disabled states, progress text,
  result banner, street-jump buttons), and XSS escaping of hostile timeline
  names. Gameplay smoke now also verifies a saved record renders in the Hands
  tab and steps through to the end with zero JS errors.

## [1.3.0] — 2026-10-04

### Fixed
- Hand log now names the acting bot on every action ("🪨 The Rock raises to 250"
  instead of "raises to 250").
- Winner banner labels pots ("Main pot" / "Side pot 1") and separates the hand
  description from the amount; uncalled bets are explained.
- Push/fold trainer: facing-a-shove verdicts are now computed against the
  shover's **range** (new `estimateEquityVsRange()` in `js/equity.js`, driven by
  each archetype's own `pushTier`) instead of comparing a tier chart against
  misleading vs-random equity. The feedback text shows the range equity it used.
- Stats: `bb/100` shows "—" until 20+ hands (it was noise before that).
- "Record vs archetypes" now counts only opponents actually dealt into each hand.
- Custom-bot emoji is HTML-escaped everywhere it renders (stored-XSS guard).

### Added
- 981 headless tests: unit (evaluator, engine, equity, bots, stats, push/fold),
  deterministic side-pot/odd-chip/full-hand scenarios, bot move-legality sweep
  (999 decisions, all archetypes), and jsdom component tests
  (`tests/component.test.js`: escaping, feedback rendering, glossary accordions,
  stats guards, leak tracker states). Run with `npm test`.
- `package.json` with `test` / `test:unit` / `test:component` / `serve` scripts;
  jsdom as the only devDependency (zero runtime dependencies preserved).
- Global error boundary: a UI glitch logs a calm notice instead of killing the table.
- Accessibility: `<details>` accordions for the glossary and leak explanations,
  `prefers-reduced-motion` support, `:focus-visible` styles, `role="dialog"` on modals.
- `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/MOBILE.md`; rewritten README.

## [1.2.0] — 2026-10-04
- Learn screen: 3 essential books, 3 free training sites, 29-term glossary.
- Leak tracker: detects 4 hero mistake types live, explains the math, persists locally.

## [1.1.0] — 2026-10-04
- Setup rework: opponent-count stepper (1–5), 1,000-chip defaults.
- Five literature-grounded archetypes (Rock, Calling Station, Maniac, TAG Shark,
  Tricky LAG), each with a "how to beat" exploit tip.

## [1.0.0] — 2026-10-04
- Initial release: cash / heads-up / tournament / push-fold trainer, Monte Carlo
  equity engine, heuristic bot AI, local stats, GitHub Pages deployment.
