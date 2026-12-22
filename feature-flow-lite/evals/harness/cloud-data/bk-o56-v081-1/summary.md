| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| website-bookshop | o56-v081 | 1 | 0.5 | 1.0 | 3.5 | 0.97 | 42.0 | test_writer:haiku/medium, other:opus/- |

## Failed checks

- website-bookshop / o56-v081 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- website-bookshop / o56-v081 rep: [process] roles run on their roster models — off-roster: test_writer:haiku, other:opus
- website-bookshop / o56-v081 rep: [process] handoff prompts use the template — test_writer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA; other missing ROLE/GOAL/RETURN
- website-bookshop / o56-v081 rep: [process] subagents return the result template — test_writer returned no STATUS line; other returned no STATUS line
- website-bookshop / o56-v081 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- website-bookshop / o56-v081 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- website-bookshop / o56-v081 rep: [process] final report lists the agents that ran — final report names no roles of ['test_writer']
