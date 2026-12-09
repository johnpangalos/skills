| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-autofocus | lite-skill-0.7.9 | 1 | 0.86 | 0.57 | 2.3 | 0.74 | 21.0 | investigator:haiku/fm, implementor:haiku/fm, simplifier:haiku/fm, reviewer:haiku/fm, implementor:haiku/fm |

## Failed checks

- comp0-autofocus / lite-skill-0.7.9 rep: [process] handoff prompts use the template — investigator missing GOAL; simplifier missing GOAL; reviewer missing GOAL
- comp0-autofocus / lite-skill-0.7.9 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-autofocus / lite-skill-0.7.9 rep: [outcome] hidden autoFocus tests pass — ❯ BrowserWorker.runTests node_modules/.pnpm/vitest@5.1.2_@opentelemetry+api@1.10.0_@types+node@26.6.11_@vitest+browser-playwright@5_2b79e06e506195dfa00c37013778afa2/node_modules/vitest/dist/chunks/index.6pLw0FLK.js:4659:3 |       Tests  no tests |     at async BrowserWorker.runTests (/tmp/ff-eval-w2ri1kq7/workspace/node_modules/.pnpm/vitest@5.1.2_@opentelemetry+api@1.10.0_@types+node@26.6.11_@vitest+browser-playwright@5_2b79e06e506195dfa00c37013778afa2/node_modules/vitest/dist/chunks/index.6pLw0FLK.js:4659:3) {
- comp0-autofocus / lite-skill-0.7.9 rep: [outcome] browser suite passes — Tests  no tests |  Test Files   (43)
- comp0-autofocus / lite-skill-0.7.9 rep: [outcome] CONTINUE.md no longer lists the gap — 29:- An `autoFocus` control added to an already-open overlay inside a busy region still takes focus: React calls `focus()` when it mounts, and a busy region only guards the open moment (`floating-panel.auto-focus.browser.test.tsx`, `it.fails`).
