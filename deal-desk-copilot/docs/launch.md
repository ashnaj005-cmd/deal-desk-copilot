# Launch kit

Everything for the Phase 4 launch: the demo video, a voiceover script timed to it, and a LinkedIn post.

## Demo video

`docs/demo.mp4`: 67 seconds, 1280×800, silent. It's a screen recording of the real app on the mock calls, with the AI wait time cut out. Record your voiceover over it, or post it silent with captions.

## Voiceover script (about 65 seconds)

| Time | On screen | Say |
| --- | --- | --- |
| 0:00 | Landing, mock call loads, GTM Brief pasted | "AEs lose deals when the business case doesn't survive the CFO. So I built Deal Desk Copilot: discovery notes in, a CFO-ready business case out." |
| 0:08 | Assumptions table with quotes | "Claude pulls every number from the call with the exact quote it came from. If a quote isn't really in the notes, code throws the number out." |
| 0:18 | Confirm, case card fills in | "The seller confirms each one, and only then does the ROI engine run. That's plain code, not AI: conservative case first, with a stress test on every input." |
| 0:30 | CFO narrative | "Claude writes the CFO narrative, and code checks every number in it against the table. If a number isn't there, the narrative can't be exported." |
| 0:44 | Objection prep | "It also preps you for the CFO's pushback, using the account brief for context: here, a CFO who distrusts soft savings and a tool rollout that flopped before." |
| 0:55 | Export | "Export to PDF or Markdown." |
| 0:58 | Messy call, blocked | "And when the buyer says 'this could double our pipeline'? It won't turn that into a number. It tells you what to go ask." |

## LinkedIn post

> I built an AI deal desk that refuses to make up numbers.
>
> Deal Desk Copilot turns messy discovery notes into a business case a CFO can actually check:
>
> → Claude pulls every number from the call with the exact quote it came from
> → The seller confirms each assumption before any math runs
> → Plain code (not AI) runs the ROI: conservative case first, with a stress test on every input
> → Claude writes the CFO narrative, and code checks every number in it against the table
> → It preps you for the CFO's likely pushback, using your account research
>
> The rule I designed around: the AI handles words, the code handles math.
>
> My favorite test is a deliberately messy call where the buyer says "this could double our pipeline." The tool won't turn that into a figure. It tells the seller what to go ask instead.
>
> I tested it against five mock discovery calls with known right answers, and it gets every input right, including leaving blank the ones nobody actually said.
>
> Demo below. Built with Claude and Next.js. Next up: more agents for AEs. I'd love to hear how your team builds business cases today and where they fall apart.
>
> [link]

Shorter caption for the video:

> Discovery notes in, a CFO-ready business case out. Every number traces to a quote or a seller-confirmed input, and the AI never does the math. [link]
