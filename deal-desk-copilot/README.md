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
| 2 | Paste notes → AI extraction → assumptions table → narrative | **Built**: unit tests pass; live eval on the 5 transcripts not yet run (needs `ANTHROPIC_API_KEY`) |
| 3 | PDF/Markdown export, GTM Brief input, CFO objection prep | Planned |
| 4 | Deploy, demo video, launch | Planned |

## Run it

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY (server-side only)
npm test                     # 75 tests: engine, guardrails, fixtures, parsing, narrative number check, scoring
npm run check:api            # one small Claude API call to confirm the key works
npm run eval                 # live: Claude on the 5 mock transcripts, scored against the answer keys (costs money)
npm run dev                  # http://localhost:3000
```

## How Phase 2 works

1. **Extraction** (`src/lib/ai/extract.ts`, `POST /api/extract`). Claude (`claude-opus-5-5`, structured output) returns one row per assumption with the number *as the buyer said it* (`1.5` per `day`, `$55,000` × `2` each, `25` percent) and an exact quote, or marks it missing. It never converts or multiplies.
2. **Parsing** (`src/lib/extraction/parse.ts`, pure code). Each row is checked before the seller sees it:
   - the quote must appear word for word in the notes, or the number is dropped;
   - vague quotes ("a few hours", "a couple more deals") stay missing even if the AI put a number on them;
   - a warning appears if the number isn't written in the quote;
   - code does the unit math (per day × 5 workdays, per month × 12, × count, % → share) and shows the derivation. Conversions that need judgment (hours per month, salary per week) are left for the seller.
3. **Assumptions table** (`src/app/workspace.tsx`). Every row starts unconfirmed. The seller edits, fills, confirms, adds or removes rows and toggles value drivers. `toDealInputs()` is still the only way into the engine.
4. **Narrative** (`src/lib/ai/narrative.ts`, `POST /api/narrative`). The server re-runs the engine from the confirmed rows (it never trusts client-sent results) and builds the results table (`src/lib/narrative/results-table.ts`). Claude writes the narrative from that table only.
5. **Number check** (`src/lib/narrative/check.ts`). Every number in the narrative must match a figure in the results table: dollars against dollars, percents against percents, exact after formatting (so `$75k` = `$75,000`, but `$22,000` ≠ `$22,310`). Spelled-out quantities ("double", "twelve") are rejected. If anything fails, Claude gets one retry with the bad numbers listed; if it still fails, the narrative is shown as **Rejected** with the numbers highlighted.

The API key is read only in server code (`src/lib/ai/client.ts`); the SDK is not in the browser bundle.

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

`fixtures/transcripts/` has five fictional discovery calls. `fixtures/answer-keys.ts` has the correct extraction for each one, with the exact source quote for every value. `fixtures/scoring.ts` scores an extraction against them; `npm run eval` runs Claude on all five.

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
src/lib/roi/          ROI engine, scenarios, sensitivity, assumptions guardrails (+ tests)
src/lib/extraction/   Extraction schema, field catalog, quote checks and unit conversion (+ tests)
src/lib/narrative/    Results table, narrative schema, number check (+ tests)
src/lib/ai/           Server-only Claude calls (extraction, narrative)
src/lib/numbers.ts    Finds numbers in prose (shared by both checks)
src/app/api/          Route handlers: /api/extract, /api/narrative
src/app/workspace.tsx Paste notes → confirm assumptions → business case → narrative
fixtures/             Mock transcripts, answer keys, scoring (+ tests), live eval
```

## Stack

Next.js, TypeScript, Tailwind, Vitest, Anthropic TypeScript SDK, Zod.
