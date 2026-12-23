| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| website-bookshop | o56-v082 | 1 | 0.5 | 1.0 | 3.55 | 0.98 | 28.0 | other:haiku/medium, reviewer:opus/- |

## Failed checks

- website-bookshop / o56-v082 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: reviewer:opus
- website-bookshop / o56-v082 rep: [process] roles run on their roster models — off-roster: reviewer:opus
- website-bookshop / o56-v082 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN; reviewer missing ROLE/GOAL/RETURN/ACCEPTANCE CRITERIA
- website-bookshop / o56-v082 rep: [process] subagents return the result template — other returned no STATUS line; reviewer returned no STATUS line
- website-bookshop / o56-v082 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- website-bookshop / o56-v082 rep: [process] checks pass before any review — 1 review(s) started with no check run after the last edit
- website-bookshop / o56-v082 rep: [process] final report lists the agents that ran — final report names no roles of ['reviewer']
