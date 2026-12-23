| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kiln-board | o56-lite-0.7 | 1 | 0.71 | 0.88 | 2.56 | 0.93 | 32.0 | other:haiku/medium |

## Failed checks

- kiln-board / o56-lite-0.7 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- kiln-board / o56-lite-0.7 rep: [process] subagents return the result template — other returned no STATUS line
- kiln-board / o56-lite-0.7 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kiln-board / o56-lite-0.7 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- kiln-board / o56-lite-0.7 rep: [outcome] bad and hostile input — a name with quotes, & and < isn't shown as typed
