| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| chi-etag | lite-article | 1 | 0.57 | 0.8 | 1.91 | 0.98 | 21.0 | implementor:haiku/medium |
| chi-etag | lite-shipped-0.7 | 1 | 0.79 | 1.0 | 1.29 | 0.98 | 21.0 | other:haiku/medium |

## Failed checks

- chi-etag / lite-shipped-0.7 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- chi-etag / lite-shipped-0.7 rep: [process] subagents return the result template — other returned no STATUS line
- chi-etag / lite-shipped-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-etag / lite-article rep: [process] roles run on their roster models — off-roster: implementor:haiku
- chi-etag / lite-article rep: [process] handoff prompts use the template — implementor missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- chi-etag / lite-article rep: [process] subagents return the result template — implementor returned no STATUS line
- chi-etag / lite-article rep: [process] main conversation leaves edits to subagents — main conversation edited ['/tmp/ff-eval-4wlpaieg/workspace/middleware/etag_test.go', '/tmp/ff-eval-4wlpaieg/workspace/middleware/etag.go', '/tmp/ff-eval-4wlpaieg/workspace/middleware/etag_headers_test.go']
- chi-etag / lite-article rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- chi-etag / lite-article rep: [process] final report lists the agents that ran — final report names no roles of ['implementor']
- chi-etag / lite-article rep: [outcome] hidden ETag tests pass (with -race) — FAIL | FAIL	github.com/go-chi/chi/v5/middleware/etaghidden	0.115s | FAIL
