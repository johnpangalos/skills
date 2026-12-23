| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| xstate-parallel | o56-baseline-xhigh | 1 | - | 0.83 | 3.65 | 1.0 | 33.0 | none |

## Failed checks

- xstate-parallel / o56-baseline-xhigh rep: [outcome] hidden transition tests pass — AssertionError: expected { P: { A: 'a1', B: {} } } to be 'X' // Object.is equality | AssertionError: m.P:p m.P.a:a m.P.b:p m.P.b.a:c m.P.b.a.a:a | [["m.P",{"target":"m.X","reenter":false}],["m.P.b.a.a",{"target":"m.P.b.a.a","reenter":false}]]: both should run: expected [ 'm.P.b.a.a' ] to deeply equal [ 'm.P', 'm.P.b.a.a' ] | ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
