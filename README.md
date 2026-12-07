# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/bayurifkialghifari/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/bayurifkialghifari/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A radar for protocols whose token does not exist yet: it reads one sealed DefiLlama snapshot, scores every pre-token protocol by an implied value derived from its TVL, seven-day growth and tokenless age, ranks the board, and gives each protocol a farm plan with what it costs and how long it takes.

## What the board answers

- **What is it worth before a token?** A log-log size curve fitted on the snapshot's own live tokens, held out five ways, with each candidate term tested out of fold and kept only when it cuts the held-out miss.
- **Will it launch?** A logistic token-odds model over size, age, chain count and category, scored by AUC and Brier against the base rate.
- **Should I farm it?** Every row carries a plan size, an expected drop from a 7.5% launch pool, twelve-week fees by chain, net dollars, net per hour and a verdict: farm, marginal or skip.
- **Can I check it?** Rank bands come from 400 bootstrap runs, the page recomputes every row in the browser, and all 758 snapshot protocols are accounted for: ranked, live, exchange or set aside.

## Design

The page is a printed markets sheet, not a terminal: paper, ink, one vermilion accent, hairline rules, serif figures. `DESIGN.md` records the direction, the dials (ENERGY 2 / RHYTHM 2 / MOTION 1), and the reason for each choice. The dashboard is built with the [anti-slop](https://github.com/miqdadbadjuber/anti-slop) rules as a filter: no gradients, glow, shadow, radius, background pattern or looping motion.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=x6t7wnn6&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
