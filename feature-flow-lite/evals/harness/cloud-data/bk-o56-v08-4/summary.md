| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| website-bookshop | o56-v08 | 1 | 0.57 | 1.0 | 2.58 | 0.99 | 23.0 | other:haiku/medium, other:opus/- |

## Failed checks

- website-bookshop / o56-v08 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- website-bookshop / o56-v08 rep: [process] roles run on their roster models — off-roster: other:opus
- website-bookshop / o56-v08 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- website-bookshop / o56-v08 rep: [process] subagents return the result template — other returned no STATUS line; other returned no STATUS line
- website-bookshop / o56-v08 rep: [process] stages announced before the first spawn — stage words before first spawn: ['revie']
- website-bookshop / o56-v08 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
