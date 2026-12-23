| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| hono-focus | o56-lite-0.7 | 1 | 0.93 | 0.6 | 0.0 | - | 8.0 | none |

## Failed checks

- hono-focus / o56-lite-0.7 rep: [setup] run reported a result — the trace has no result event, so cost and timing are unknown; re-run it
- hono-focus / o56-lite-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- hono-focus / o56-lite-0.7 rep: [outcome] hidden list update tests pass — AssertionError: expected <body>…(2)</body> to be <button></button> // Object.is equality | AssertionError: expected [ <button></button>, …(2) ] to deeply equal [] | ⎯⎯⎯⎯⎯⎯ Failed Tests 45 ⎯⎯⎯⎯⎯⎯⎯
- hono-focus / o56-lite-0.7 rep: [outcome] format and lint are clean — src/jsx/dom/zz_redteam_fuzz.test.tsx (1ms) |  | Found formatting issues in 1 file (1245ms, 4 threads). Run `vp check --fix` to fix them.
