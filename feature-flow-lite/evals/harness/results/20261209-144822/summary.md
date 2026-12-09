| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-no-roles-xhigh | 1 | 0.64 | 1.0 | 4.1 | 0.88 | 32.0 | implementor:haiku/medium, reviewer:haiku/medium |

## Failed checks

- chi-etag / lite-no-roles-xhigh rep: [process] roles run on their roster models — off-roster: implementor:haiku, reviewer:haiku
- chi-etag / lite-no-roles-xhigh rep: [process] handoff prompts use the template — implementor missing ROLE/RETURN/ACCEPTANCE CRITERIA; reviewer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- chi-etag / lite-no-roles-xhigh rep: [process] subagents return the result template — implementor returned no STATUS line; reviewer returned no STATUS line
- chi-etag / lite-no-roles-xhigh rep: [process] stages announced before the first spawn — stage words before first spawn: ['imple']
- chi-etag / lite-no-roles-xhigh rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/claude-0/-tmp-ff-eval-uhwln96z-workspace/acf99133-3e52-418f-9b11-a1860d9af632/scratchpad/criteria.md', '/tmp/claude-0/-tmp-ff-eval-uhwln96z-workspace/acf99133-3e52-418f-9b11-a1860d9af632/scratchpad/etag.go.draft', '/tmp/ff-eval-uhwln96z/workspace/middleware/etag.go', '/tmp/ff-eval-uhwln96z/workspace/middleware/etag_test.go', '/tmp/ff-eval-uhwln96z/workspace/middleware/etag_test.go']
