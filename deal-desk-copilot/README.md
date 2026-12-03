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
| 2 | Paste notes → AI extraction → assumptions table → results → CFO narrative | **Done** |
| 3 | PDF/Markdown export, GTM Brief input, CFO objection prep | Planned |
| 4 | Deploy, demo video, launch | Planned |

## Run it

```bash
npm install
cp .env.example .env.local   # add your ANTHROPIC_API_KEY
npm test          # 106 tests: engine, guardrails, extraction scoring, narrative checks (API mocked, no key needed)
npm run dev       # http://localhost:3000 — the full flow; /preview shows the engine on the mock deals
npm run eval:live # optional: scores the real model on the 5 mock calls (uses your API key)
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

## How extraction works

`src/lib/extract/` turns notes into assumption rows. The model proposes the rows, and code decides which ones to keep.

1. `/api/extract` asks Claude for structured output: for each input, a value, a unit, the exact quote, and an optional formula.
2. `verify.ts` checks every row in code. A row drops to **missing** when:
   - its quote isn't in the notes word for word
   - the quote doesn't state the number
   - its formula doesn't equal the value
   - its formula uses a number the quote doesn't state (the only constants allowed are 5 workdays/week, 12, 52, and 100)

   Vague words like "a few", "a couple", and "double" never count as numbers.
3. The seller confirms or edits each row. The offer comes from the seller's form, and a warning shows if the notes state different terms. **Build business case** stays disabled until `findProblems()` returns nothing.
4. The results view runs `buildBusinessCase()` and `sensitivity()`.

`fixtures/extraction.test.ts` scores extraction against the answer keys with the API mocked. It checks four things: the values match, every quote is verbatim, the messy call's five missing inputs are flagged, and no "must not use" claim becomes a number. The canned outputs include traps the verifier has to catch. These tests cover the pipeline, not the model. `npm run eval:live` measures the model itself.

## How the narrative works

`src/lib/narrative/` writes the CFO narrative without letting the AI write a number.

1. `/api/narrative` reruns the engine on the server from the confirmed rows. It refuses the request if `findProblems()` reports anything and never takes numbers from the browser.
2. Claude gets a list of placeholders (`{{conservative.payback}} = 10.7 months`, `{{input.time.users}} = 6` with the buyer's quote, and so on) and writes the prose using only those.
3. `checkNarrative()` rejects a draft that:
   - writes a digit anywhere ("$56K", "3x", "Q4")
   - uses a number word ("twelve", "half", "double")
   - uses an unknown placeholder

   A rejected draft gets one retry, with the reasons attached. If the retry also fails, the narrative is blocked rather than shown.
4. Code fills in every placeholder. In the UI each number is highlighted and shows its source on hover, and "Copy as Markdown" gives the finished text. Changing any assumption clears the narrative.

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
src/lib/roi/            ROI engine, scenarios, sensitivity, assumptions guardrails (+ tests)
src/lib/extract/        Claude extraction, code verification, offer cross-check, scoring (+ tests)
src/lib/narrative/      CFO narrative: placeholders, numbers check, rendering (+ tests)
src/lib/format.ts       Currency, percent, and month formatting
src/app/page.tsx        Notes → confirm assumptions → business case
src/app/api/            Extraction and narrative API routes (+ tests)
src/app/preview/        Phase 1 engine preview
fixtures/               Mock transcripts, answer keys, canned model outputs (+ tests)
```

## Stack

Next.js, TypeScript, Tailwind, Vitest. Claude API (`claude-opus-5-5`, structured outputs) via `@anthropic-ai/sdk`, with Zod schemas.
