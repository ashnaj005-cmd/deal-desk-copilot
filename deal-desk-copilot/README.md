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
| 2 | Paste notes → AI extraction → assumptions table → narrative | **Done** |
| 3 | PDF/Markdown export, GTM Brief input, CFO objection prep, UI redesign | **Done** |
| 4 | Deploy, demo video, launch | **In progress**: spend protection, demo video and launch kit done; deploy next |

## Run it

```bash
npm install
cp .env.example .env.local   # then add DEAL_DESK_ANTHROPIC_KEY
npm test          # 76 tests: engine, guardrails, extraction, narrative check, export
npm run dev       # http://localhost:3000 — paste notes → business case
npm run eval      # live: runs Claude on the 5 mock calls and scores against the answer keys
```

`/engine` still shows the Phase 1 engine preview on the mock deals.

## How Phase 2 works

1. **Extract** (`src/lib/ai/extract.ts`, Claude with structured outputs). The model reports what was *said*: the number as stated, its period ("a day"), a count ("2 hires at $55k each"), and the exact quote. It never converts or calculates.
2. **Guard** (`src/lib/ai/extraction.ts`, pure code).
   - Code does the unit math, e.g. 1.5 hours a day becomes 7.5 hours a week, and the conversion is shown to the seller.
   - Every quote is checked against the notes. A value whose quote isn't there gets dropped.
   - Required inputs the model skipped are added as missing.
   - Every row starts unconfirmed.
   - Vague claims ("double our pipeline") are listed as *not used*.
3. **Confirm** (UI). The seller edits, fills, and confirms each row, and can switch value drivers on or off. `toDealInputs()` blocks the case until every row is complete.
4. **Narrative** (`src/lib/ai/narrative.ts` + `facts.ts`).
   - The server recomputes the case from the confirmed table, without trusting numbers from the browser.
   - It builds a fact sheet, the only numbers Claude may use, and has Claude write the CFO page.
   - `checkNarrative()` finds every number in the prose and rejects any that isn't on the sheet. Rounding to $K is allowed.
   - On a failure it retries once. If it still fails, the UI marks the narrative **Do not send**.

The number check matches values, not meanings. A number that happens to equal some fact on the sheet (say, 90 when the aggressive adoption is 90%) passes, so it catches invented and derived numbers but not a real number used in the wrong place.

## Phase 3

- **GTM Brief input.** Paste the account brief from GTM Brief into an optional box. The narrative and objection prompts use it as context, such as the CFO's priorities or a past failed rollout. It is never a source of numbers: any number taken from it fails the fact-sheet check.
- **CFO objection prep** (`src/lib/ai/objections.ts`). Claude writes the 4–6 questions this CFO is most likely to ask and an answer for each. Each answer cites fact-sheet lines, including a new per-input stress test such as "payback if hours saved is 25% lower". Every objection and answer goes through the same number check, and any that fail are dropped, with a count shown.
- **Export** (`src/lib/export.ts`, `src/components/OnePager.tsx`).
  - **Download Markdown**, or **Save as PDF**, which opens the browser's print dialog with a print-only layout of about 2 pages: KPIs, narrative, scenarios, every assumption with its source, the stress test, and the CFO questions.
  - Export is blocked until the narrative passes the number check.
- **UI.** Clean SaaS style: Inter, white cards on a light-gray canvas, one indigo accent, a step tracker, the case card pinned beside the assumptions table, and collapsible objection answers. The design tokens live in `src/app/globals.css`, and the shared UI pieces in `src/components/ui.tsx`.

### Extraction eval

`npm run eval` runs the live extraction on all five transcripts and scores each one against `fixtures/answer-keys.ts`. A transcript fails if any of these happen:
- a value is wrong
- an expected value is missed
- a value is invented where the key says it should be missing
- a vague claim's number becomes a value
- a driver is missing

Current result: **5/5 transcripts, every input correct**, held across repeated runs. The messy call leaves all 5 vague inputs blank and lists "double our pipeline" as not used.


## Deploy (Vercel)

1. Go to vercel.com/new and import this repository. Set **Root Directory** to `deal-desk-copilot`. The framework (Next.js) is detected automatically.
2. Add these environment variables (Production):
   - `DEAL_DESK_ANTHROPIC_KEY`: use a key made just for this deployment, so you can revoke it on its own.
   - `DEAL_DESK_ACCESS_CODE` (optional): visitors must enter this before any AI step runs. Set it if you'll share the link beyond people you're talking to directly.
   - `DEAL_DESK_RATE_LIMIT` / `DEAL_DESK_DAILY_CAP` (optional): defaults are 30 AI calls per visitor per hour and 300 per server instance per day.
3. Deploy. Vercel builds the production branch (`main`) and gives every other branch a preview URL.
4. In the Claude Console, set a **monthly spend limit** on the workspace that owns the key. The in-app limits are per server instance, so they slow abuse down but don't guarantee a ceiling. The spend limit does.

Each AI route allows up to 60 seconds (`maxDuration`). Extraction usually takes 10–20 seconds.

## Demo and launch

`docs/demo.mp4` is a 67-second recording of the full flow. `docs/launch.md` has a voiceover script timed to it and a LinkedIn post.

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

`fixtures/transcripts/` has five fictional discovery calls. `fixtures/answer-keys.ts` has the correct extraction for each one, with the exact source quote for every value. `fixtures/score.ts` scores the AI against them (`npm run eval`).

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
src/lib/ai/           Claude client, extraction + guardrails, fact sheet + narrative check, spend guard (+ tests)
src/app/api/          /api/extract, /api/narrative, /api/objections (server-only key)
src/components/       Flow UI: cards, assumptions table, case, outputs, print layout, primitives
src/app/page.tsx      Main flow: paste notes → confirm → case → narrative
src/app/engine/       Phase 1 engine preview
src/lib/export.ts     Markdown export (+ tests)
src/lib/format.ts     Currency, percent, and month formatting
fixtures/             Mock transcripts, answer keys, scorer (+ tests)
scripts/              Live extraction eval
docs/                 Demo video and launch kit
```

## Stack

Next.js, TypeScript, Tailwind, Vitest, Claude API (`@anthropic-ai/sdk`, structured outputs, server-side refusal fallback). The key is read on the server only, from `DEAL_DESK_ANTHROPIC_KEY` (falls back to `ANTHROPIC_API_KEY`).
