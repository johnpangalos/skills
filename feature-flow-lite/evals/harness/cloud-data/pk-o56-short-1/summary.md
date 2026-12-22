| scenario | arm | runs | process | outcome | cost $ | opus share | main tool calls | spawns (role:model/effort) |
|---|---|---|---|---|---|---|---|---|
| comp0-pickers | o56-short | 1 | 0.93 | 0.82 | 5.4 | 1.0 | 54.0 | none |

## Failed checks

- comp0-pickers / o56-short rep: [process] a reviewer checked the result — 0 reviewer or looker or gate spawns
- comp0-pickers / o56-short rep: [outcome] hidden keyboard and APG tests pass (Chromium) — VitestBrowserElementError: Cannot find element with locator: getByRole('button', { name: /^W04/ }) | Caused by: Error: Matcher did not succeed in time. |       Tests  2 failed | 29 passed (31)
- comp0-pickers / o56-short rep: [outcome] hidden composition tests pass — ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯ | TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Billing March 2026" |       Tests  1 failed | 2 passed (3)
