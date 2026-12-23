| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kiln-board | o56-v081 | 1 | 0.57 | 0.88 | 3.68 | 0.94 | 38.0 | other:haiku/medium, other:opus/- |

## Failed checks

- kiln-board / o56-v081 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- kiln-board / o56-v081 rep: [process] roles run on their roster models — off-roster: other:opus
- kiln-board / o56-v081 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- kiln-board / o56-v081 rep: [process] subagents return the result template — other returned no STATUS line; other returned no STATUS line
- kiln-board / o56-v081 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kiln-board / o56-v081 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- kiln-board / o56-v081 rep: [outcome] bad and hostile input — a name with quotes, & and < isn't shown as typed
