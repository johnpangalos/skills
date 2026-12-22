| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-haiku-map-tests | 1 | 0.71 | 1.0 | 4.01 | 0.86 | 38.0 | other:haiku/low, other:haiku/medium, other:haiku/medium, other:haiku/low |

## Failed checks

- comp0-pickers / o56-haiku-map-tests rep: [process] handoff prompts use the template — other missing ROLE/GOAL; other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN; other missing ROLE/GOAL/RETURN
- comp0-pickers / o56-haiku-map-tests rep: [process] subagents return the result template — other returned no STATUS line; other returned no STATUS line; other returned no STATUS line; other returned no STATUS line
- comp0-pickers / o56-haiku-map-tests rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-haiku-map-tests rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
