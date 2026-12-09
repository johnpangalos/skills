| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-shipped-0.6 | 1 | 0.79 | 0.8 | 1.85 | 0.89 | 21.0 | investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm |

## Failed checks

- chi-etag / lite-shipped-0.6 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL; reviewer missing GOAL; implementor missing GOAL; reviewer missing GOAL
- chi-etag / lite-shipped-0.6 rep: [process] subagents return the result template — reviewer returned 42 lines
- chi-etag / lite-shipped-0.6 rep: [process] stages announced before the first spawn — stage words before first spawn: ['inves']
- chi-etag / lite-shipped-0.6 rep: [outcome] hidden ETag tests pass (with -race) — FAIL | FAIL	github.com/go-chi/chi/v5/middleware/etaghidden	0.103s | FAIL
