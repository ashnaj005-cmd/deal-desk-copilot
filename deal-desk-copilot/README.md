# Deal Desk Copilot

Discovery notes in, a CFO-ready business case out, in about 60 seconds.

Deal Desk Copilot helps AEs turn messy discovery notes into a one-page business case a buyer's CFO can trust. Every number traces back to a quote from the call or an assumption the seller confirmed.

**Design rule: the AI handles words, the code handles math.**

| Who | Does | Never does |
| --- | --- | --- |
| AI (Claude API) | Pulls numbers out of notes with their source quotes, writes the CFO narrative | Calculates anything, invents a missing number |
| Seller | Confirms, edits, or fills every assumption before anything is written | — |
| Code | Runs the ROI engine and checks that every number in the narrative is in the table | Writes prose |

## Status

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Research and spec | Done |
| 1 | Repo, ROI engine with tests, 5 mock transcripts | **Done** |
| 2 | Paste notes → AI extraction → assumptions table → narrative | Next |
| 3 | PDF/Markdown export, GTM Brief input, CFO objection prep | Planned |
| 4 | Deploy, demo video, launch | Planned |

## Run it

```bash
npm install
npm test          # 37 tests: engine, assumptions guardrails, fixtures
npm run dev       # http://localhost:3000 — engine preview on the mock deals
```

## How the ROI engine works

`src/lib/roi/` is pure TypeScript with no AI calls.

- **Time saved** = users × hours saved/week × working weeks × (salary × load factor ÷ 2,080) × realization × adoption
- **Cost avoided** = tools replaced + hires avoided + contractor spend cut (no haircut: hard costs either stop or they don't)
- **Revenue gained** = extra opportunities × win rate × average contract value × adoption (excluded from the conservative case)
- **Payback (months)** = year-1 cost ÷ (annual benefit ÷ 12)
- **3-yr ROI** = (3 × annual benefit − 3-yr cost) ÷ 3-yr cost

Scenario defaults, each tied to a published source:

| Scenario | Realization | Adoption | Cost adjustment | Revenue | Source |
| --- | --- | --- | --- | --- | --- |
| Conservative (headline) | 50% | 55% | +15% | Excluded | Nucleus Research (30 min credited per hour saved); Zylo 2026 (54% of SaaS licenses used); Forrester TEI cost risk |
| Expected | 75% | 75% | — | Included | Forrester TEI productivity recapture |
| Aggressive | 90% | 90% | — | Included | Industry utilization target (Zylo) |

A **sensitivity check** moves each input ±25% and flags the case if conservative payback can pass 12 months.

### Guardrails in code

`assumptions.ts` is the only bridge from the AI to the engine. `toDealInputs()` refuses to run if any row is:

- missing a value
- not confirmed by the seller
- tagged as a quote with no quote, or as a benchmark with no citation

## Mock deals

`fixtures/transcripts/` has five fictional discovery calls. `fixtures/answer-keys.ts` has the correct extraction for each one, with the exact source quote for every value. Phase 2 will use these to score the AI.

| Deal | Drivers | Conservative payback | Conservative 3-yr ROI | Sensitivity |
| --- | --- | --- | --- | --- |
| SDR account research | Time | 4.8 months | 201% | Holds |
| Finance close automation | Time + cost avoided | 10.7 months | 28% | **Flagged** (12.9 months at −25%) |
| Support ticket AI agent | Time + hires avoided | 2.5 months | 523% | Holds |
| Recruiting sourcing | Time + agency fees | 5.0 months | 170% | Holds |
| Messy call | Time + revenue | **Blocked**: 5 inputs missing | — | — |

The messy call is there on purpose. The buyer says "this could double our pipeline" and "a few hours a week". A good tool flags those as missing rather than turning them into numbers.

## Project layout

```
src/lib/roi/        ROI engine, scenarios, sensitivity, assumptions guardrails (+ tests)
src/lib/format.ts   Currency, percent, and month formatting
src/app/page.tsx    Phase 1 engine preview
fixtures/           Mock transcripts and answer keys (+ tests)
```

## Stack

Next.js, TypeScript, Tailwind, Vitest. The Claude API comes in with Phase 2 (copy `.env.example` to `.env.local`).
