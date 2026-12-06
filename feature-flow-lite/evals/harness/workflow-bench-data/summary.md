| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-shipped-0.5 | 3 | 0.83 | 0.93 | 1.79 | 0.89 | 19.67 | investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm; investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm; investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm |
| chi-etag | lite-workflow | 3 | - | 0.93 | 1.8 | 0.8 | 5.0 | none; none; none |
| click-duration | lite-shipped-0.5 | 3 | 0.88 | 1.0 | 1.45 | 0.94 | 21.67 | investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm; investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm; investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm |
| click-duration | lite-workflow | 3 | - | 1.0 | 1.52 | 0.93 | 3.0 | none; none; none |

## Failed checks

- chi-etag / lite-shipped-0.5 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-etag / lite-shipped-0.5 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL
- chi-etag / lite-shipped-0.5 rep: [process] subagents return the result template — investigator returned 41 lines
- chi-etag / lite-shipped-0.5 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- chi-etag / lite-shipped-0.5 rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-criteria.txt']
- chi-etag / lite-shipped-0.5 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL; reviewer missing GOAL
- chi-etag / lite-shipped-0.5 rep: [process] stages announced before the first spawn — stage words before first spawn: ['inves']
- chi-etag / lite-shipped-0.5 rep: [outcome] hidden ETag tests pass (with -race) — FAIL | FAIL	github.com/go-chi/chi/v5/middleware/etaghidden	0.124s | FAIL
- chi-etag / lite-workflow rep: [outcome] hidden ETag tests pass (with -race) — FAIL | FAIL	github.com/go-chi/chi/v5/middleware/etaghidden	0.109s | FAIL
- click-duration / lite-shipped-0.5 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL
- click-duration / lite-shipped-0.5 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- click-duration / lite-shipped-0.5 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL
- click-duration / lite-shipped-0.5 rep: [process] stages announced before the first spawn — stage words before first spawn: ['inves']
- click-duration / lite-shipped-0.5 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL
