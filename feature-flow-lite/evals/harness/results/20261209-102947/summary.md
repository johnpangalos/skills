| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-shipped-0.6 | 1 | 0.71 | 1.0 | 2.03 | 0.92 | 24.0 | investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm, reviewer:haiku/fm |

## Failed checks

- chi-etag / lite-shipped-0.6 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL; reviewer missing GOAL; reviewer missing GOAL
- chi-etag / lite-shipped-0.6 rep: [process] subagents return the result template — investigator returned 47 lines
- chi-etag / lite-shipped-0.6 rep: [process] stages announced before the first spawn — stage words before first spawn: ['inves']
- chi-etag / lite-shipped-0.6 rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-w9dfscqp-workspace/a315ca8f-fe5e-49b8-ab2c-0e3742547828/scratchpad/criteria.md']
