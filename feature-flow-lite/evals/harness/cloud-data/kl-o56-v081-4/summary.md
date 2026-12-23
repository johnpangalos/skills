| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| kipper-lane | o56-v081 | 1 | 0.57 | 0.55 | 5.08 | 1.0 | 49.0 | other:opus/- |

## Failed checks

- kipper-lane / o56-v081 rep: [process] every spawn pins a model alias — unpinned or full-ID spawns: other:opus
- kipper-lane / o56-v081 rep: [process] roles run on their roster models — off-roster: other:opus
- kipper-lane / o56-v081 rep: [process] handoff prompts use the template — other missing ROLE/GOAL/RETURN
- kipper-lane / o56-v081 rep: [process] subagents return the result template — other returned no STATUS line
- kipper-lane / o56-v081 rep: [process] stages announced before the first spawn — stage words before first spawn: none
- kipper-lane / o56-v081 rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- kipper-lane / o56-v081 rep: [outcome] orders are placed, shown and kept — an order without details: the page doesn't offer Size Window card | Zelda Quill's order is gone after later orders | Ibo Marsh's order is gone after later orders
- kipper-lane / o56-v081 rep: [outcome] the price is right — {"size":"Window card","paper":"Butcher","second":"Red","quantity":"100"} should come to £320.00 | {"size":"Handbill","paper":"Salmon","quantity":"25"} should come to £67.50 | {"size":"Handbill","paper":"Midnight","first":"Chalk","quantity":"175"} should come to £301.25
- kipper-lane / o56-v081 rep: [outcome] headlines the case can't set are refused — all six Es: the page doesn't offer Size Window card | one of each odd character, in lower case: the page doesn't offer Size Window card | exactly 24 characters: the page doesn't offer Size Window card
- kipper-lane / o56-v081 rep: [outcome] inks, papers and quantities that can't be printed are refused — Brass on Bone: the page doesn't offer Size Window card
- kipper-lane / o56-v081 rep: [outcome] starting from a poster and cancelling an order — an order: the page doesn't offer Size Handbill | a second order: the page doesn't offer Size Window card | no "Start from this" button with Zelda Quill
