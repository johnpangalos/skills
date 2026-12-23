| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-v082 | 1 | 0.64 | 1.0 | 5.12 | 1.0 | 51.0 | summarizer:haiku/low |

## Failed checks

- comp0-pickers / o56-v082 rep: [process] handoff prompts use the template — summarizer missing ROLE/GOAL/RETURN
- comp0-pickers / o56-v082 rep: [process] subagents return the result template — summarizer returned no STATUS line
- comp0-pickers / o56-v082 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- comp0-pickers / o56-v082 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-v082 rep: [process] final report lists the agents that ran — final report names no roles of ['summarizer']
