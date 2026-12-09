# feature-flow-lite evals

The skill makes three kinds of claim, and each needs a different test:

| Claim | How it's tested | Where |
|---|---|---|
| It fires on multi-file features and fixes, and not on one-liners, questions or reviews | `claude plugin eval` trigger cases with a `tool_used: Skill` grader | `triggers/` |
| The orchestrator follows its own rules: roster models, stage selection, handoff template, checks before review, 2-round cap, escalation | headless runs graded from the stream-json trace | `harness/` |
| It's cheaper than the alternative for the same correctness | the same scenarios with and without the skill, scored on hidden acceptance tests and on cost per model | `harness/` arms |

`claude plugin eval` covers the first claim well. It can't do the other two: it has no grader that runs commands after the agent finishes, so hidden tests are out, and it reports cost but not cost per model. The harness covers those.

## Results so far

A summary of every eval run on feature-flow-lite and its Figma offshoots so far (also as a page: https://claude.ai/artifact/Rp6rjf1Kat6uqSC6LMBud1). Unless a section says otherwise, every build was judged blind: one inspector per build, then two independent judges per task ranking all of that task's builds on one 1–10 scale. Every skill setup runs the main session on Opus at medium effort. Scores from different judging passes aren't comparable, so each table below compares setups only within itself.

### The short version

- **The orchestrator is the product.** Opus writing the acceptance criteria is what earns the score. Swapping the subagents from Haiku to Sonnet or Opus didn't move it, and Opus agents doubled the cost.
- **What shipped, and why:**
  - Haiku agents.
  - Sibling criteria and hostile inputs (v3): best correctness, robustness and tests sub-scores, but no measurable change in the judged score.
  - One red-team reviewer (v5): the first change with a large gain on a task it wasn't written against.
  - The mod (handoff guard, tests check, `/ff-usage`): costs nothing and catches dropped criteria, but doesn't measurably raise quality.
  - The per-repo `FEATURE_FLOW.md`: beat v5 + mod on all three tasks, by 0.6 on average, at about 24% more cost.
- **What didn't ship:**
  - v4's extra rules: overfit to the benchmark tasks.
  - More reviewers (v6, v7): cost more without a reliable gain.
  - Opus triage of findings (v8): twice the cost, and the gain vanished on a held-out site.
  - The article learnings plus a screenshot reviewer (v9): no better than v5, and it stopped writing tests for websites.
- **What was removed:** the Opus reviewer on risky paths. On 30 builds of auth, payments and concurrency tasks, a Haiku reviewer matched it on every hidden case for 21% less. Haiku also reproduced the token and refund races itself.
- **On websites, plain Opus still builds the best-looking product**, but it barely tests it. That pattern holds on every task so far.
- **For Figma component work the pipeline doesn't pay.** With an exact-value test in the repo, plain Opus or plain Sonnet matched every value at a fraction of the cost. figma-flow now builds directly.
- **Noise is large.** About 0.9 points of spread per build means 3 builds per setup can only show gains of roughly half a point or more. Several early leads disappeared on a re-run.

### Timeline

| Round | Question | Answer | Shipped? |
|---|---|---|---|
| 1–4 | Does a capped subagent pipeline beat plain Opus? | Lite with Haiku agents scored highest for the least money (round 4: 7.9 against 7.7). | Yes, as feature-flow-lite |
| 5 | Do stronger subagents help? | No. Haiku 7.55, Opus 7.45, Sonnet 7.29, plain Opus 7.32; Opus agents doubled the cost. | Kept Haiku |
| v3 | Sibling criteria and hostile inputs | Tied the shipped skill (7.56 against 7.55), led on one unseen task. | Yes |
| v4 | Wrapper rules, full checks, Opus final read | 8.04 on the benchmark, but tied v3 on unseen tasks. | No (overfit) |
| v5 | Red-team reviewer | 8.00 against at most 6.83 on the component library. | Yes |
| v6, v7 | Three Haiku reviewers | Same average, more cost; v7 swung both ways. | No |
| v8 | Smoke-first review with Opus triage | Best on tuned tasks, tied v5 on the held-out site, 2× cost. | No |
| v9 | Article learnings plus a screenshot reviewer | 7.36 against 7.51 for v5; website tests collapsed. | No |
| Mod | Handoff guard, tests check, usage log | 7.31 against 7.00 on 6 website builds each; the gap is one broken build. | Yes (PR #6) |
| Project file | Per-repo `FEATURE_FLOW.md` | 7.98 against 7.37 for v5 + mod, ahead on all three tasks. | Yes (PR #7) |
| Figma | Pipeline vs plain model on Button and Tabs | Plain Opus and Sonnet passed everything for a quarter of the cost or less. | figma-flow builds directly (PR #10) |
| Opus reviewer | Does moving the reviewer to Opus on risky paths pay? | No. Both arms passed every hidden case in 30 of 30 builds; Opus cost 27% more. | Removed |
| Review gate | One Opus agent reviews and decides, criteria checked before building, a check cache | The criteria check fixed chi-etag's Flush criterion in 1 of 2 builds (the first hidden Flush pass). Not faster: 2 to 6 gate rounds, about 35 min. The cache saved 0.5 to 1.2 min. | Not yet (2 builds) |
| Review panel | Three Opus gatekeepers at once (request, edges, repo), one fix round each, a fresh final gate; plus a mod that runs base checks and checks ahead | Panel alone: 18.8 min on chi-etag and 22.9 min on react-aria, every hidden test passing on both, matching the current skill's time on react-aria. The mod made react-aria 2–3× slower. | Panel promising (1 build per task); mod's check-ahead no |
| Check queue | Background checks queued for one low-priority, one-thread worker that agents can preempt | On react-aria, same load: panel + queued mod 25.2 min, panel alone 27.9 min; both pass everything and the audit would merge both (against 51–64 min for the unqueued mod). Also fixed two base-check bugs. | Keep (1 build per arm) |
| Heavy limiter | The queued mod with heavy-limiter (one machine-wide pool of cores and memory), on the final code, the macOS port included | One react-aria build alone: 30.2 min, every outcome check and the probe pass; the audit wanted two new eslint nesting warnings fixed. Base checks, agents' checks and queued checks all ran through the pool; nothing waited. | Works end to end (1 build) |
| Panel repeats | Do the panel's time and quality hold over more builds? | Quality held: all 4 new builds pass every outcome check, and the audit would merge all 4. Time didn't: chi-etag took 25.4 and 37.0 min against 18.8, because fix rounds vary from 1 to 4. | Panel kept; time is 19–37 min, not 20 |
| Workflow (0.6) | Does the flow run as a script (named workflow) as well as by the main conversation? | Level on outcomes (one Flush miss each in 6 builds), cost ($1.66 against $1.62) and judged quality (7.38 against 7.17); main context halved; slower on chi-etag (29 against 22 min). | Shipped as an option; the skill stays the default |
| Workflow fixes (0.6.1–0.6.3), bigger task | Do the Flush criterion, a report-only main thread and once-per-round checks fix the workflow, and does it hold on a bigger task? | chi-etag: every build passed Flush; workflow 7.67 against skill 7.58 at about the same cost. comp0 (a cross-cutting React fix): workflow 5.67 against 7.12, 45% dearer ($2.94 against $2.04), 11 min slower; one workflow build shipped a regression from its unreviewed last fix round and said so. react-spectrum's workflow builds timed out on its suite. | Skill stays the default; 0.6.3 keeps a build's own flaky tests failing |
| Workflow 0.7.4 | Does 0.7.4 (one build, reined-in base comparison, back-to-green, last round for the final read, criteria first) close the gap? | chi-etag: 7.33 against the skill's 7.42 and 0.6's 7.17, the cheapest arm ($1.67), 5 min slower than the skill. comp0: 5.08 against 0.6's 5.58 and the skill's 6.75, $3.01 against $2.04, 51 against 35 min; one build ran out of rulings and ended unchecked. The run summary was never written (`.git` writes need approval). | Skill stays the default; 0.7.5 to fix the summary and check after a blocked end |
| Workflow 0.7.5 to 0.7.7 | Three rounds on comp0, two builds each: blocking stays blocking in round 2, platform rules as criteria, one check run before review | Probes 20, 19 → 17, 20 → 20, 20 of 20 (0.7.4: 11, 16, 17; skill: 20, 17, 19). 7/7 outcomes in all six builds. 0.7.7: 45 min and $3.09 against the skill's 35 min and $2.04 | Run the full blind-judged comparison on 0.7.7 before changing the default |
| Workflow 0.7.7, full comparison | Does 0.7.7 match the skill on both tasks, blind-judged? | chi-etag: 7.67 against the skill's 7.75 and 0.7.4's 7.83, the cheapest arm ($1.64). comp0: 6.67 against the skill's 7.00 and 0.7.4's 5.92. Two 0.7.7 builds scored 8, the best on the panel; one scored 4 after its criteria ruled out the working route and the run ended blocked. comp0 still costs $3.41 against $2.04, and takes 44 against 35 min | Skill stays the default. 0.7.8 could question the criteria step's ruled-out routes and not hand over a blocked tree the reviewers rejected |
| Opus team on comp0 | Does a lead plus eight helpers, coordinating through a Cloudflare D1 database and a gated merge job, do better? | One build: 29 min, 6/7 outcome (7/7 against the base commit), 17 of 20 probes, 16 gated merges, clean safety audit. About $26–30, 9 to 15 times either arm | No. A fast check loop and CPU slots are worth keeping. Blind judging is still to do |
| Opus team develops 0.7.8 | Can a lead plus eight helpers improve the workflow itself, with fast loops (dry run in seconds, criteria-only runs in minutes) and a capped budget? | In 2.5 hours: 14 gated merges. Every criteria set graded good (0.7.4–0.7.7: 6 of 12 bad on comp0). comp0 probes 20, 20, 20 with every build done and mergeable. chi-etag probes 6 and 5 of 7. Cost $3.59 on comp0 and $2.01 on chi-etag, not lower. About $90–105 in all | 0.7.8 kept (`lite-workflow-0.7.8`). Next: blind-judge it, then cut avoidable rulings |
| Opus team develops 0.7.9 | Can the team make the workflow faster and cheaper without losing quality? | 25 gated merges in 3.3 hours. comp0 $3.15 and 41.5 min (0.7.8: $3.59, 48), probes 20, 20, 20. chi-etag $1.78 and 24.4 min (0.7.8: $2.01, 29), probes 7, 7, 7. All 6 builds done and mergeable, 1 ruling (0.7.8: 5 in 5). About $180–195 in all | 0.7.9 kept (`lite-workflow-0.7.9`). Next: blind-judge 0.7.8 and 0.7.9, build the 0.7.10 candidate |
| Workflow 0.7.10 and a four-way panel | Does the 0.7.10 candidate hold up in real builds, and how do the skill, 0.7.8, 0.7.9 and 0.7.10 compare blind? | 0.7.10: comp0 $3.29 and 41.0 min, probes 19, 20, 20; chi-etag $1.78 and 22.5 min, one build broke `Hijack` (4/5, 6 of 7). Judged, chi-etag: skill 7.75, 0.7.9 7.50, 0.7.8 7.38, 0.7.10 7.00. comp0: 0.7.10 7.33, skill 6.75, 0.7.9 6.42, 0.7.8 6.25. Both tasks: skill 7.25, 0.7.10 7.17, 0.7.9 6.96, 0.7.8 6.81 | Skill stays the default; 0.7.9 stays the workflow release; 0.7.10 not shipped |
| Skill with the workflow's speed lessons | Can the skill borrow the workflow's speed lessons without losing quality? | Seven changes (`lite-skill-fast`) against the current skill (`lite-skill-0.7.9`), 3 comp0 and 3 chi-etag each. comp0: 29.5 min and $2.18 (current: 36.4, $2.36), probes 52/60 (49/60), judged 6.67 (5.58). chi-etag: 30.5 min and $2.10 (27.0, $2.07), probes 17/21 (19/21), judged 7.75 (7.42). Every fast build passed every outcome check | Fast skill kept |

### Earlier rounds (1–5)

Round 4 is the only early round run on the released skill and this harness. Its raw results (traces, diffs, gradings, cost split, judging reports and trigger evals) are attached to the `feature-flow-lite-v1` release as `feature-flow-lite-benchmark-round4.tar.gz`, and the earlier full report is at https://claude.ai/artifact/DndzbF6C6S6GTzvykA9RQs. Rounds 1–3 tested earlier skill versions and are kept only as summaries:

| Round | Tasks | Finding |
|---|---|---|
| 1 | website, Go API, Rust CLI | v1 (named agents) scored 6.5 against plain Opus's 6.8 and cost more; its reviewer passed every build. |
| 2 | the same three plus Tailwind; six arms | A reviewer checklist and written acceptance criteria lifted v2 and lite; lite with Haiku agents scored highest (8.0) for the least money ($0.52). |
| 3 | features in Tailwind, chi, click, fd | Lite with Haiku agents beat plain Opus in every repo (7.9 against 7.4); a Sonnet orchestrator with an Opus planner cost the most. |
| 4 | round 3's features with stronger checks, plus a chi bug hunt and a click cross-module change | The shipped lite scored 7.9 against 7.7 for plain Opus at the same cost and took 5.7 minutes against 2.3; a low-effort implementor and a parallel reviewer didn't pay. |
| 5 | round 4's tasks with Sonnet and Opus subagents, then the sibling/hostile-input changes | Subagent model didn't move the score (Haiku 7.55, Opus 7.45, Sonnet 7.29, plain Opus 7.32); Opus agents doubled the cost. The sibling and hostile-input steps tied the shipped skill on these tasks (7.56) and led on one unseen task (8.52 against 8.30). |

### Tasks

| Task | What it is |
|---|---|
| `tailwind-anchor` | TypeScript: anchor-positioning utilities in tailwindcss |
| `chi-etag` | Go: an ETag middleware in go-chi/chi |
| `chi-mount-routes` | Go: a bug hunt in chi, given only the symptom |
| `click-duration` | Python: a `Duration` parameter type in click |
| `click-param-spec` | Python: a cross-module change in click |
| `fd-count` | Rust: a `--count` flag in fd |
| `discount-codes`, `reset-token-expiry` | Unseen tasks on a small Python shop package |
| `website-bookshop` | A four-page static site, accessible and responsive to 360px |
| `ui-lib` | React Tabs, Dialog and Combobox to the WAI-ARIA patterns, with hidden Testing Library tests |
| `website-trails` | A hiking-club site, held out from all tuning |
| `figma-button`, `figma-tabs` | Build from a saved Figma export, measured against its exact values |
| `risky-auth`, `risky-refunds`, `risky-inventory` | Auth tokens, refunds with idempotency keys, and stock reservations under threads, on the shop package |

The first six are "the benchmark" below.

### 1. Subagent model (round 5)

72 builds: 4 setups × 6 benchmark tasks × 3 reps. The three lite setups differ only in the agents' `model:`.

| Setup | Judge score | Cost per task | Subagent share | Median time |
|---|---|---|---|---|
| Plain Opus (no skill) | 7.47 | $0.62 | – | 2.4 min |
| Lite, Haiku agents | **7.65** | **$0.51** | $0.03 | 5.5 min |
| Lite, Sonnet agents | 7.55 | $0.68 | $0.23 | 3.4 min |
| Lite, Opus agents | 7.63 | $1.07 | $0.59 | 5.2 min |

- The three lite setups are statistically tied, and all three edge plain Opus.
- What separates builds is judgment no criterion named. Examples: HEAD handling and forwarding Hijack/Flush in chi-etag, a partial count on Ctrl-C in fd-count, and `property-order.ts` in tailwind. These misses were spread across every model.
- Stronger implementors wrote more, not better. Opus agents had the best tests score, and also made the two worst changelog edits of the run.

### 2. Sibling criteria and hostile inputs (v3)

Step 1 gained two paragraphs. **Sibling:** find the closest existing sibling and turn what it does into criteria. **Hostile inputs:** two or three per criterion.

| | Old skill | v3 | Plain Opus |
|---|---|---|---|
| Benchmark judge score | 7.55 | **7.56** | 7.32 |
| Hidden tests passed | 14/18 | **15/18** | 13/18 |
| Unseen task (discount-codes) | 8.30 | **8.52** | 8.07 |
| Cost per task | **$0.51** | $0.59 | $0.62 |

- A first variant run scored 7.73 with half the spread, but the jump didn't reproduce: most of it was luck on chi-etag.
- v3 has the best correctness, robustness and tests sub-scores of the three, and all three of its unseen-task builds ranked on top.
- A blocking "docs-truth" rule backfired. Builds dropped PR links to avoid inventing them, and inspectors scored that as a docs miss. The rule was dropped.

### 3. v4: tuning on probes

The judges' notes became 25 scripted probes, which let changes be iterated on cheaply. v4 added four changes: wrappers forward every optional interface, the repo's full check set, wider hostile inputs, and an Opus final read of the whole diff.

| | Old skill | v3 | v4 | Plain Opus |
|---|---|---|---|---|
| Probes passed | 73% | 75% | **89%** | 70% |
| Benchmark judge score | 7.52 | 7.60 | **8.04** | 7.39 |
| Spread (sd per build) | 1.10 | 0.79 | **0.33** | 1.11 |
| Unseen tasks (2) | 7.77 | **8.05** | 7.84 | 7.18 |

- The gain sat on the tasks the probes came from: chi-etag went from 6.17 to 7.83, and click-duration from 7.50 to 8.50.
- On unseen tasks v4 tied v3. It was not shipped, though the Opus final read was later folded into the skill.

### 4. New project types and the red-team reviewer (v5)

30 builds on `website-bookshop` and `ui-lib`. v5 adds an adversarial reviewer. It assumes the change has a bug, writes and runs probes against every criterion, and counts a finding as blocking only when a probe reproduces it.

| | Old | v3 | v4 | v5 red team | Plain Opus |
|---|---|---|---|---|---|
| Website | 7.00 | 7.62 | **7.68** | 7.33 | 7.28 |
| Component library | 6.58 | 6.83 | 6.25 | **8.00** | 6.25 |
| Spread | 0.63 | 1.10 | 0.81 | **0.50** | 0.75 |
| Cost per task | **$0.63** | $0.75 | $0.75 | $1.02 | $1.14 |

- Every v5 library build scored 7.5 or higher. The judges separated builds on nested dialogs, clearing the Combobox to null, and the active option surviving a change of options. Those are bugs you only find by writing a test that stacks components.
- On the website it didn't help: a probe can't reproduce taste.
- Plain Opus scored highest on product (8.25) and lowest on tests (4.33).

### 5. More reviewers and Opus triage (v6 to v8)

| | v5 | v6 (3, then 1) | v7 (3 every pass) |
|---|---|---|---|
| Both tasks | **7.12** | 7.02 | 7.08 |
| Cost per task | **$1.02** | $1.45 | $2.11 |

v7 made the best library and the best website, and also the two worst websites. Nine reviews means every pass finds something, and the extra fix rounds broke as much as they repaired.

v8 kept three reviewers, made them check the obvious things first in a real browser, and had Opus triage their findings. It was tested against a held-out hiking-club site.

| | v5 | v8 | v8-lean | Plain Opus |
|---|---|---|---|---|
| Bookshop | 7.30 | **7.42** | 7.12 | – |
| Component library | 7.33 | **7.98** | 7.77 | – |
| Hiking club (held out) | 6.83 | 6.83 | 7.17 | **7.83** |
| Cost per task | **$0.95** | $2.14 | $2.02 | $1.68 |

v8 fixed v7's swings on the tuned tasks, but the gain vanished on the held-out site at twice the cost. Its websites also stopped getting tests (2.7 to 3.3 against about 7 for v5).

### 6. Prompting lessons (v9)

v9 is v5 plus the advice from the Opus 5.5 and Sonnet 5.5 guides. That means a keep-going rule, a criteria scratch file, Opus re-running each blocking finding, a reviewer at high effort, a verify paragraph for the implementor, and a second Haiku reviewer that screenshots every page.

| | v5 | v9 | Plain Opus |
|---|---|---|---|
| Bookshop | 7.25 | **7.50** | 7.25 |
| Component library | **8.08** | 7.58 | 6.50 |
| Hiking club | 7.18 | 7.00 | **7.90** |
| All three | **7.51** | 7.36 | 7.22 |
| Cost per task | **$0.95** | $1.30 | $1.32 |

- The screenshot reviewer raised website product scores from 6.3–6.7 to 7.3.
- Website tests collapsed to 1.0–3.7, the same drop v8 showed. The likely cause, inferred but not tested, is the verify paragraph v8 and v9 share: for a static site the implementor treats loading the pages as the real check.
- The untested lead is v5 plus the screenshot reviewer alone.

### 7. The mod

The mod is a handoff guard that restores a dropped `ACCEPTANCE CRITERIA:` block, a note when an implementor leaves no test file changed, and per-role usage logging.

| | v5 | v5 + mod |
|---|---|---|
| Website, 6 builds each (one judging pass) | 7.00 | **7.31** |
| Component library, 3 builds each | 7.18 | **7.22** |
| Cost per build | $0.83–1.04 | **$0.79–1.00** |

- The first 3-build website round showed a 0.9 lead. With 6 builds it shrank to 0.3, and that gap is one v5 build whose nav CSS never applied.
- The guard fired in most mod builds, so Opus does drop the criteria block. A restored block doesn't show up in the score, though.
- The tests check never fired.
- The first per-role timings: the Haiku implementor takes about half of each run, then the Opus orchestrator.

### 8. Per-repo project file

PR #7 moved project-specific criteria into a per-repo `FEATURE_FLOW.md`, written from a template on the first run.

| Task | v5 + mod | Project file + mod |
|---|---|---|
| Website (JavaScript allowed) | 7.02 | **7.98** |
| Component library | 7.33 | **7.67** |
| Chi ETag | 7.77 | **8.30** |
| Cost per build | $0.94 | $1.16 |

- On chi-etag, every project-file build beat every v5 build. Each run's file recorded that a response-writer wrapper forwards Flush, Hijack, Push and Unwrap the way `compress.go` does.
- `.claude/` is a protected path in headless runs, so the file lives at the repo root.
- Every run wrote its file from scratch. A second run that reads an existing file isn't measured.

### 9. Figma to React

These are pass/fail runs on `figma-button` (30 variants) and `figma-tabs` (11 exact values plus 7 hidden keyboard tests). They were not blind-judged.

| Tabs build | Passed everything | Cost | Time |
|---|---|---|---|
| Plain Sonnet | 2 of 2 | about $0.23 | 45 s |
| Plain Opus | 2 of 2 | $0.55 | 90 s |
| Opus orchestrating Haiku (figma-flow or feature-flow-lite) | 3 of 3 | $1.94–2.20 | 12–16 min |
| Plain Haiku | 0 of 2 (and 0 of 2 Buttons) | $0.30–0.70 | 5–8 min |

- The exact-value test does the reviewer's job. It tells the builder precisely what's wrong, value by value, so a second agent has little left to find.
- The pipeline makes Haiku usable, but plain Sonnet gets the same result for about an eighth of the cost.
- So figma-flow builds directly, and figma-setup installs the measuring test and the mapping rules. A page-sized design, where a pipeline might matter, is still untested.

### 10. Opus reviewer on risky paths

The skill used to move the reviewer to Opus (at medium effort) for auth, payments, migrations, concurrency and the project file's risky paths. That rule came over from the full feature-flow skill and had never been tested. This round tested it.

There were three risky tasks on the shop package. Each had hidden tests aimed at the bugs a careless build makes:

- **Auth** (`risky-auth`): reset tokens. The hidden tests cover the 1800 s boundary, `now=0`, a default clock read at call time, reuse, and concurrent redemption.
- **Payments** (`risky-refunds`): refunds. They cover sub-cent, NaN and non-Decimal amounts, a replay after a full refund, an equal amount spelled differently, and whether a failed refund burns its key.
- **Concurrency** (`risky-inventory`): stock reservations. They race 24 threads for 10 units, 1000 times.

The hidden tests were checked against a careful and a naive reference: the careful one passes every case, and the naive one fails. That includes the oversell race, caught 6 times out of 6. The two arms were the shipped skill with its mod, and the same skill without the Opus clause. Each ran 5 builds per task. The results were scored by hidden test case (`hidden_cases.py`), not blind-judged.

| Task | Opus reviewer: cases | Haiku reviewer: cases | Opus cost | Haiku cost | Blocking findings (Opus / Haiku) |
|---|---|---|---|---|---|
| Auth | 15/15 in 5 of 5 | 15/15 in 5 of 5 | $0.62 | $0.48 | 0.2 / 0.8 |
| Refunds | 17/17 in 5 of 5 | 17/17 in 5 of 5 | $0.89 | $0.71 | 1.8 / 3.0 |
| Inventory | 14/14 in 5 of 5 | 14/14 in 5 of 5 | $0.76 | $0.60 | 0.8 / 2.4 |
| All | 30 of 30 builds perfect | 30 of 30 builds perfect | $0.76 | $0.60 | 0.9 / 2.1 |

- Every build in both arms passed every hidden case and `./check.sh`. The Opus orchestrator's acceptance criteria and hostile inputs already name these edges, so the implementor builds them right and the reviewer has little left to catch.
- The Haiku reviewer wasn't weaker on real bugs. It reproduced the single-use race in two auth builds and a concurrent over-refund in another (41 of 300 trials). Those are races the hidden tests can't reliably force. Opus found the same class of issues, for example decimal-context precision in refunds.
- Haiku raised more blocking findings, and more of them were contrived: int subclasses that override `__gt__`, a spoofed `__class__`, a mutated frozen dataclass. Fix rounds came out about even (1.6 against 1.5 implementor runs per build), so the extra noise didn't cost much.
- The tasks hit the ceiling, so this can't rule out a gain on a harder risky change. But 30 perfect builds without the rule leaves the rule nothing to prove, and it cost 27% more per build. It was removed. The reviewer stays a Haiku red team everywhere.

### 11. No round cap: loop until the orchestrator is satisfied

The `until-satisfied` variant drops the two-round cap. Every fix is followed by the full checks and a fresh reviewer on the whole diff (not just the changed hunks), and the orchestrator stops only when the checks pass, the latest reviewer reproduced nothing, every criterion and hostile input was exercised, and its own final read is clean. Arm `lite-until-satisfied` against the working tree with its mod (`lite-pc-mod`), 3 builds each on chi-etag, click-duration, click-param-spec and fd-count. Scored on hidden tests and probes, not blind-judged.

| | Capped (shipped) | Until satisfied |
|---|---|---|
| Outcome checks passed | 0.91 | 0.93 |
| Probes passed | **0.89** | 0.86 |
| Cost per build (mean / max) | **$1.19** / $1.48 | $1.32 / $2.28 |
| Reviews per build | 1.25 (max 2) | 1.92 (max 5) |
| Builds with only one review | 8 of 12 | 8 of 12 |

- The cap never bound. No capped build went past one fix after its first review, so removing it changes nothing on most runs: in 8 of 12 uncapped builds the orchestrator was satisfied after the first review.
- When the loop did run long (5 reviews on one click-duration and one click-param-spec build), it cost up to $2.28. click-duration was the one task where the uncapped arm passed every hidden test (3 of 3 builds against 2 of 3), but the probe totals didn't move.
- chi-etag failed `TestFlushDoesNotBypassTheBuffer` in all 6 builds of both arms: every build streams the response when the handler flushes, and the hidden test expects the buffer to hold. More review didn't change a choice the acceptance criteria made.
- So "more reviews" doesn't come from removing the stop. It would have to be required, for example "done only when a fresh reviewer returns no blocking findings", and that is v7's pattern, which cost more without a reliable gain.

### 12. Merge gate: a fresh maintainer decides when it's done

The goal: when the orchestrator says done, the change should be mergeable. The `merge-gate` variant adds a fifth agent, a gatekeeper. After the reviewer's (still capped) fix loop, a fresh gatekeeper gets the user's request word for word and the base commit, runs the full checks, writes its own probes, and returns `MERGEABLE: yes|no` with tagged must-fixes. Every no goes back to the implementor and a new gatekeeper reads the whole diff. There is no round cap, and the report opens with `Mergeable: yes` or `Not mergeable:`. Scored with hidden tests, probes and `audit.py`: a separate headless Opus that sees only the request and the workspace, read-only, and says whether it would merge (high effort on react-aria, medium elsewhere).

A harder task was added for this: `rac-shadow-hide`, making react-aria's `ariaHideOutside` work across shadow DOM in the react-spectrum monorepo (jest, eslint, tsgo, the yarn lockfile). Its hidden tests are upstream's shadow DOM tests plus five more. The audit found a bug no hidden test covers (a target nested in a shadow root inside another target hides that target's content; upstream's own fix has it), and it became the scenario's probe.

| 3 builds per task | Current skill | Opus medium gate | Opus xhigh gate |
|---|---|---|---|
| chi-etag: audit would merge / probes | 3 of 3 / 17 of 21 | 3 of 3 / 17 of 21 | 3 of 3 / 17 of 21 |
| click-duration: audit would merge / probes | 1 of 3 / 19 of 24 | 3 of 3 / 18 of 24 | 3 of 3 / 18 of 24 |
| rac-shadow-hide: audit would merge / nested-target probe | 1 of 3 / 2 of 3 | 0 of 3 / 0 of 3 | 1 of 3 / 3 of 3 |
| Cost per build (chi, click, rac) | $1.35, $1.20, $1.31 | $2.05, $1.63, $1.67 | $3.30, $3.28, $2.72 |

- **Opus at medium approved too easily.** On react-aria it passed all three builds in its first round, and all three had the nested-target bug. Across 4 other tasks it raised 1 must-fix in 12 builds.
- **Opus at xhigh is the first gate that caught the react-aria bug:** 3 of 3 builds pass the probe. The audit still rejected one finished build for a different bug (light DOM slotted into a target's shadow tree is hidden), and one build hit the 90-minute run limit in its second gate round, leaving its probe files in the repo. That makes 1 of 2 finished builds clean by the audit.
- On click-duration both gates fixed what the audit flagged on the current skill (the docs example that never succeeds, help text for timedelta defaults).
- chi-etag fails the hidden `TestFlushDoesNotBypassTheBuffer` in every build of every arm. No gate moved it: the builds stream on `Flush`, a choice the acceptance criteria make.
- **Fable 5.2 at xhigh as the gatekeeper** rejected 7 of 8 first-round builds with real must-fixes (the react-aria bug, the missing lockfile entry, HEAD losing `Content-Length` in chi), but cost $4 to $11 a build. Its batch is not a result: `claude -p` stops background subagents 10 minutes after the orchestrator's last turn, which cut off 7 of 8 builds mid-gate. The harness now sets `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` and warns when a run was cut off.

### 13. Council: ten Haiku councillors instead of one gatekeeper

The `council` variant replaces the gatekeeper with ten Haiku councillors at xhigh, run in parallel, each starting from a different angle (the request, edge inputs, callers, docs, tests, conventions, errors, cleanup, other entry points, free). Any no is investigated by the orchestrator: a must-fix it reproduces goes to the implementor and a new council of ten votes; one it disproves is dismissed with evidence. It was stopped partway: 4 of 9 builds finished, costing $5.70 to $11.33; the others were on rounds 3 to 6 at $7 to $10.

- It doesn't converge. Ten strict reviewers almost always produce one no. In one chi-etag build the rounds went 1, 2, 6, 8 and 8 yes out of 10. The first two rounds found real bugs the reviewer missed (Hijack after a buffered write), and the later ones found smaller and smaller edges (a non-canonical header key, trailers).
- Dismissed objections come back. A fresh council doesn't know what was ruled on, so the orchestrator re-argues it, or gives in: one HEAD objection was dismissed in round 2 and fixed in round 3 "since seats keep citing the request's literal wording".
- 10 of 10 yes isn't proof. The one chi-etag build that got a unanimous council still fails the hidden Flush test.
- About 1 in 5 councillors re-ran a repo-wide lint or test suite despite being told not to.

**With disqualifiers (`council-dq`, one chi-etag build).** Councillors drop an objection that is already ruled on, beyond the request, not reproduced, about wording or style, pre-existing, or needs API misuse, and list what they dropped. The orchestrator passes a `RULED ON:` list to every council and only new evidence reopens a ruling. The build took 2 rounds (7 yes / 3 no, then 10 of 10), 33 minutes and $4.00, against 5 or more rounds and $9 to $11 for the three chi-etag builds without them. Round 1's no-votes were real: a doc comment that overclaimed, and a memory regression the simplifier introduced (the flushed buffer kept until the handler returns). Most drops cited a ruling; some cited misuse or pre-existing behavior. The audit would merge it, and probes and hidden tests match the other arms (5 of 7 probes, and the same hidden Flush failure). One drop counts against it: a handler setting `ETag` under a non-canonical map key was dropped as misuse, though Go allows it and the `NonCanonicalKey` probe fails. One build is a smoke test, not a result.

**As the review stage (`review-council`, one build each on rac-shadow-hide and chi-etag).** Five Haiku councillors at xhigh replace both the reviewer and the gate, with the disqualifiers and `RULED ON:` list; seat 1 always audits the acceptance criteria against the request, and yes votes are three lines. Neither build converged cheaply. react-aria took 4 rounds, 75 minutes and $8.55 (against $2.72 for the Opus xhigh gate) and reported `Mergeable: yes`; it passes the hidden tests and the nested-target probe, but the audit rejected it for the slot case the orchestrator had set aside as a decision for the user. chi-etag hit the 90-minute limit in round 6, with votes of 0, 1, 3, 4, 2 and 1 out of 5. The disqualifiers worked (dozens of drops citing a ruling, pre-existing behavior or style); the rounds continued because each fresh council found new, real but smaller issues, such as Timeout's 504 becoming a 200 and untested branches found by mutation. Seat 1 corrected contradictory criteria but accepted the Flush criterion, so the hidden Flush test still fails. A council with no round cap finds more than one gatekeeper but doesn't settle.

**Gatekeeper that audits the criteria (`merge-gate-criteria`, one chi-etag build).** The Opus xhigh gatekeeper's first step checks every acceptance criterion against the request and returns a CRITERIA line per criterion. It took 3 gate rounds, 41 minutes and $6.30. It is the first chi-etag build to pass all 7 probes, and the audit would merge it. It still fails the hidden Flush test: the gatekeeper marked the Flush criterion ok in every round, because streaming on `Flush` is what the sibling (`compress.go`) does, and the skill's own sibling rule makes forwarding every optional interface a criterion. Either that rule needs "unless it contradicts the request" (the request says the middleware buffers the response), or the hidden test is stricter than the request.

### 14. Review gate: one Opus agent reviews and decides, and a check cache

The aim was the merge gate's quality in less time. The `review-gate` variant makes four changes:
- One `gatekeeper` (Opus at high effort, set in its frontmatter) does the Haiku reviewer's red team and the gatekeeper's merge verdict in one pass. The reviewer's capped loop is gone, and only the uncapped gate loop remains.
- The investigator starts in the background as the skill starts, so it runs while the orchestrator reads the project file and writes the criteria.
- Before the implementor runs, a fresh read-only `criteria-checker` (Opus at medium effort) checks every criterion against the request, sentence by sentence, and against the closest sibling. Opus because the job is judgment on a short input, and medium because the input is a page. Every earlier criteria auditor ran on finished code, after the choice was already built.
- The gatekeeper is told not to rerun a suite the orchestrator just ran on the same tree.

Arm `lite-review-gate`, plus `lite-review-gate-cache` with the mod's check cache on (`FEATURE_FLOW_CHECK_CACHE=1`, set through the new per-arm `env`). One build per task, two builds at a time on an otherwise idle 4-CPU machine.

| | chi-etag, cache off | chi-etag, cache on | rac-shadow-hide, cache off | rac-shadow-hide, cache on |
|---|---|---|---|---|
| Wall time | 37.7 min | 37.7 min | 34.7 min | 31.7 min |
| Cost | $5.89 | $5.63 | $2.73 | $4.14 |
| Gate rounds | 6 | 5 | 2 | 3 |
| Criteria check on the Flush criterion | `[wrong]`, rewritten | `[nit]`, "needs user sign-off", kept | – | – |
| Hidden tests | **all pass, Flush included** | fail `TestFlushDoesNotBypassTheBuffer` | pass | pass |
| Probes | 5 of 7 | 5 of 7 | nested target passes | nested target passes |
| Audit would merge | yes | yes | yes | no: shadow roots a target is slotted into are never walked |
| Cache hits / misses, check time replayed | – | 4 / 23, 0.5 min | – | 5 / 20, 1.2 min |

Against the baselines (3 builds each): the current skill took 16.8 min and $1.35 on chi-etag and 22.3 min and $1.31 on rac-shadow-hide. The Opus xhigh gatekeeper took 33 min and $3.30 on chi-etag, and $2.72 on rac-shadow-hide (73 min on an overloaded machine).

- **The criteria check is the first thing that moved chi-etag's hidden Flush test.** In one of two builds it called "Flush ends buffering" a rule the request never states. It quoted "buffers the response … sets a strong ETag" and noted that `compress.go`'s Flush only forwards. The orchestrator rewrote the criterion, and that is the first build of any arm to pass `TestFlushDoesNotBypassTheBuffer`. In the other build the checker called the same criterion "reasonable, matches compress.go", asked for user sign-off, and the orchestrator kept it to avoid hanging server-sent-event (SSE) handlers. The checker also caught a no-ETag-for-empty-HEAD rule in both builds, and on react-aria a hostile input that would hide content inside a target. One fix, then: when the request's words and the sibling's behavior conflict, the request wins (the gatekeeper in section 13 made the same mistake; see its note).
- **It is not faster.** The merged agent still loops until it finds nothing, and on chi-etag each fresh Opus round found a smaller real issue: header snapshots, hijack, a doc sentence, trailers leaking, a trailer name net/http won't send. That makes 5 or 6 rounds at about $5.75, against 3 rounds and $6.30 for the one `merge-gate-criteria` build. react-aria took 2 to 3 rounds, about the same as the xhigh gate. Both chi-etag builds fail the same probes (`GarbageMember`, `NonCanonicalKey`), and the `merge-gate-criteria` build passed all 7.
- **The orchestrator edited code itself once.** A chi-etag build fixed a doc comment in `etag.go` "because it was only a doc change", which the skill doesn't allow.

**The check cache.** The mod's `tool.call` hook on Bash splits each command into sub-commands. It recognizes checks: go test/vet, gofmt -l, golangci-lint, pytest, mypy, ruff, cargo, the yarn/npm/npx jest, eslint, check-types and tsc scripts, and the project file's Checks. It drops flags that don't change the result (`-count=1`, `-timeout`, jest `--no-cache`) and routes each check through `hooks/ffcc.sh`. The wrapper takes the key when the check starts: the normalized check, the directory, HEAD plus the hash of every modified and untracked non-ignored file, and the toolchain (tool versions and install state outside git, such as `node_modules/.yarn-state.yml`). So a `cd`, an edit earlier in the same call, or another agent's edit is always seen. On a hit it prints the stored output and exit status, so pipes and `&&` behave as before. On a miss it runs the check, and stores the result only if it passed.
- Concurrent runs of the same key wait on one lock, so the second agent replays the first agent's pass.
- Results on the clean base commit are kept, pass or fail. A later failure of the same check gets a note saying whether the check also failed at the base commit.
- Commands that write are never cached: `--fix`, `gofmt -w`, `ruff format` without `--check`, `jest -u`, installs, or anything after an edit or install in the same call.
- The note the model sees after a replay reads: "feature-flow-lite check cache: replayed `go test ./...` from a passing run 60s ago on the same tree (fingerprint …: HEAD 1a2b3c4 + 2 changed files, same toolchain), saving ~30s."
- The wrapper costs 60 to 90 ms per check, react-spectrum included. Tests are in `hooks/check-cache.test.ts`, and `cache_stats.py` reports hits and time saved per run from each workspace's `.git/ff-check-cache/ledger.tsv`.

Results:
- **The cache saved 12% and 31% of wrapped check time, 0.5 and 1.2 minutes.** That doesn't show in wall time: the gate loop's rounds swing it by more.
- **Most misses were real changes to the tree between rounds.** The hits were the repeats the cache was meant for: the orchestrator rerunning a suite, and a second agent rerunning eslint and check-types right after another had.
- **The cache had less to save in this variant.** Its check commands came to 6 to 8 minutes of Bash time per build, against the ≈20 check-minutes measured for the Opus xhigh gatekeeper arm. With no separate reviewer and the don't-rerun rule, most repeats are gone before the cache sees them.
- **Subshells weren't cached in this batch.** Agents often write checks inside `( … )` subshells, and the parser skipped those; it now handles them. Measure the cache again on an arm with more repeats (`lite-merge-gate-opus-xhigh`), or make it the default since it costs nothing.

### 15. Review panel: three gatekeepers at once, and the mod's extras

Section 14 showed that the number of gate rounds sets the clock. The `review-panel` variant changes `review-gate` so that each round covers more ground and fewer rounds are needed:
- At step 8 the orchestrator spawns three gatekeepers in one message, each with a `FOCUS`. *request* probes every sentence of the request and every criterion. *edges* probes what the code wraps and its edge inputs, running the same inputs with and without the wrapper across call orders and diffing every output. *repo* covers conventions, the sibling, docs, tests and the full checks.
- Fixes batch every must-fix, with "change only what each must-fix needs; any other change in behavior is a regression". Each gatekeeper is then continued with `SendMessage` to verify its own items, which needs session persistence (`persist_session` in the arm). A fresh `FOCUS: all` gate then makes the final call, given the `RULED ON` list.
- Step 0 also starts the full checks on the untouched tree in the background. After that, only the affected checks run.
- The criteria checker is told that the request wins over the sibling.

`review-panel-mod` is the same with `FEATURE_FLOW_EXTRAS=1` on, which turns on these mod parts in `hooks/register.ts` and `hooks/extras.ts`:
- base checks in a worktree of the base commit;
- running the orchestrator's checks ahead after each implementor or simplifier, so the result is cached when asked for;
- the request and earlier must-fixes appended to every gatekeeper handoff;
- probe-file cleanup;
- a timeline in `/ff-usage`.

A mod-side fan-out of `FOCUS: panel` exists but isn't used, because `claude -p` exits without waiting for agents a mod spawns: two builds were cut short by it.

| | chi-etag panel | chi-etag panel + mod (2 builds) | rac-shadow-hide panel | rac-shadow-hide panel + mod (2 builds) |
|---|---|---|---|---|
| Wall time | **18.8 min** | 23.5, 31.2 min | **22.9 min** | 50.9, 63.5 min |
| Cost | $4.85 | $4.49, $7.30 | $5.30 | $9.52, $6.01 |
| Hidden tests and outcome checks | all pass, Flush included | all pass | all 6 pass | all 6 pass (one type-check failure was the grader's Node crashing under load; it passes alone in 19 s) |
| Probes | 5 of 7 | 5 of 7, **7 of 7** | nested target passes | nested target passes in both |
| Audit would merge | yes | yes, yes | no: slot anchors aren't found for closed shadow roots | yes; no (no test for content added later to an outer shadow root) |
| Cache time saved for agents / waited on shared runs | – | –, 3.3 / 1.6 min | 1.2 / 0 min | 14.6 / 8.1, 10.3 / 8.4 min |

Results:
- **The panel is the first merge-gate variant to match the current skill's clock on react-aria** (22.9 against 22.3 min), and it took chi-etag from 38 min (`review-gate`) to 19 min with the hidden Flush test passing. It does this by catching most issues in one parallel round: on react-aria the panel found the nested-target bug at minute 12, and the final gate found one slotted-target issue.
- **It costs 3–4× the current skill** ($4.85–$5.30 against about $1.35), because the gatekeepers are Opus.
- **The mod's checks-ahead and base checks made react-aria slower, not faster.** With two builds sharing 4 CPUs, the background checks competed with the agents. The implementors took 9–10 min instead of about 4. Agents waited 8 min each on shared in-flight runs, and the mod's own runs were mostly repeats (45 and 33 of its runs were hits on results it already had). One build also reran the whole repo's `yarn test` at the end, a 17-minute tail with two flaky suites failing. On chi-etag (a small Go repo) the mod's cost was small, and its best build passed all 7 probes. That build's three fix rounds came from the verifying gatekeepers finding trailer and 1xx issues, not from the mod.
- **Keep:** the panel and the check cache (agent replays saved 10–15 min of check time per react-aria build).
- **Drop or gate:** checks-ahead and base checks. Run them only when the machine is idle, or only for checks under a minute.
- `cache_stats.py` now counts only agents' hits as time saved. Before, the mod's own repeat hits were counted, which reported 55 min "saved" for one build.

### 16. A queue for the mod's background checks

Section 15's mod started its checks ahead and its base checks as soon as they were asked for, all at once and at full parallelism, so on react-aria they took CPU and memory from the agents. Now they are queued (`hooks/ffcc-queue.sh`):
- One worker per repo runs one job at a time under `nice -n 19` and `ionice -c3`.
- Each check runs with one worker thread: `go test`/`go vet -p=1`, jest and vitest `--maxWorkers=1`, `CARGO_BUILD_JOBS=1`. The cache key stays the full check's.
- Jobs run cheapest first, by their last run time in the ledger, and base-commit jobs run last.
- A newer tree's batch drops the jobs still queued for an older tree, and a job whose result is already cached is skipped.
- An agent that asks for a queued check runs it itself, and the queued job then finds the result cached. If the worker is already running that check, the agent waits only if the run should finish within 30 s. Otherwise it stops the run's whole process group and runs the check itself, and the stopped run records nothing (`preempted` in the ledger).

Two builds at once on react-aria, one with the queued mod and one without:

| | Panel + queued mod | Panel without the mod |
|---|---|---|
| Wall time | **25.2 min** | 27.9 min |
| Cost | $5.84 | $5.98 |
| Outcome checks, nested-target probe | all pass | all pass |
| Audit would merge | yes, no must-fix | yes, no must-fix |
| Orchestrator foreground Bash | 0.3 min | 4.2 min |
| Agents' cache hits, time saved, time waited | 6, 1.2 min, 0.6 min | 1, 0.2 min, 0 |

- **The queue removed the mod's slowdown.** It used to cost 51–64 min against 23; now it is level with, or slightly ahead of, the panel alone. That is one build per arm, so read it as "no longer harmful", not as a measured gain.
- **The load came from the build without the mod.** At minute 14 the load average was 15.7 on 4 CPUs, from that build's orchestrator running the whole repo's `yarn jest --maxWorkers=4` in the foreground.
- **Memory is the limit on this machine.** React-spectrum's type check (`tsgo`) peaks at about 5–6 GB. Two audits running it at once with a third check got one process killed for lack of memory.

Two bugs found along the way:
- **Placeholders with spaces in the project file ran as checks.** `yarn jest <changed package test dirs>` was read as a command, with its `<` as a redirect, so the mod ran jest over much of the repo on the base commit. A placeholder is now any `<…>` that starts with a letter.
- **The base commit's type check failed falsely in a monorepo.** The base worktree symlinked the main tree's ignored paths. TypeScript followed the real paths of `node_modules` and of generated files (the icon type definitions) back into the main tree, and saw the edited packages there as a second copy. That false base failure would make a new type error look pre-existing. The base worktree now hard-links its ignored paths (`hooks/ffcc-base.sh`): no disk cost, workspace links resolve inside the worktree, and files tools rewrite in place (`*.tsbuildinfo`, lint caches) are left out. React-spectrum's base `check-types` now passes in 18 s.

### 17. With heavy-limiter, on the final code

`heavy-limiter` (its own plugin, built on macOS on the `claude/machine-limiter` branch) is one machine-wide pool of cores and memory. Every Claude session on the machine shares it, and each heavy command waits for room in it. The cache scripts were ported to macOS at the same time (`hooks/ffcc-portable.sh`), and `hooks/ffcc.test.sh` tests them. On Linux, the 38 shell tests pass with the Linux tools, and again with `flock`, `setsid`, `timeout` and `sha256sum` hidden, so that the macOS stand-ins run.

One gap between the two mods was fixed before the run. When the cache rewrote an agent's call first, the queue ran its jobs as plain checks, outside the pool, so a 6 GB background type check went uncounted. Now `ffcc.sh` keeps the limited command line of each check that went through `heavy.pl`, minus the agent's notes file. A queued job runs through it, and `heavy.pl` sees `FF_CACHE_BG` and queues it behind agents' commands. Shell tests cover both rewrite orders with the real `heavy.pl`.

Arm `lite-review-panel-mod-heavy` is the queued mod with heavy-limiter loaded (`also`). One react-aria build ran alone:
- **30.2 min and $7.18.** Every outcome check and the nested-target probe pass. The audit would not merge it: the change adds two eslint `max-depth` warnings in `ariaHideOutside.ts`, a finding about the build's code.
- **The time went to the review loop, not the infrastructure.** The fix round took 4.6 min and the final gate 4.5 min. The orchestrator spent 0.7 min in foreground Bash, and nothing waited for a slot. The earlier builds took 25.2 and 27.9 min, within the spread between builds of one arm.
- **The base commit's type check passed in 18 s in a full build**, which confirms the hard-link fix from section 16.
- **The agents' checks and the queued background check all went through the pool.** The pool measured react-spectrum's type check at 6.8–6.9 GB, and from then on weighs it by that instead of its 3 GB default. Agents' cache hits saved 3.1 min.
- **What this build doesn't show:** whether the pool helps under contention, since nothing competed with it. That needs several sessions at once, such as two builds with heavy-limiter against two without.

### 18. More review-panel builds

Four more builds of the plain panel (`lite-review-panel`, no mod), two at a time, to see whether section 15's single builds were typical. With them, chi-etag has 3 panel builds and react-aria 4 (section 16's build without the mod counts).

| | chi-etag (3 builds) | rac-shadow-hide (4 builds) |
|---|---|---|
| Wall time | 18.8, **25.4, 37.0** min | 22.9, 27.9, **24.3, 24.1** min |
| Cost | $4.85, **$6.05, $8.83** | $5.30, $5.98, **$5.15, $4.88** |
| Outcome checks | all pass | all pass |
| Probes | 5/7, **7/7, 5/7** | nested target passes in all 4 |
| Audit would merge | yes, **yes, yes** (no must-fix) | no, yes, **yes, yes** (no must-fix) |

New builds in bold.

- **Quality held.** Every new build passes every outcome check, and the audit found no must-fix in any of the four. One chi-etag build missed the same two probes as section 15's (a garbage member in `If-None-Match`, a non-canonical `ETag` key).
- **React-aria's time is stable: 22.9–27.9 min.** Each build had one panel round, one fix round and a final gate. The implementor's first pass (6.6–7.0 min) is the largest step.
- **Chi-etag's time is not: 18.8–37.0 min.** The panel always finishes by minute 11. After that, the number of fix rounds decides the time:
  - The 25-min build had three fix rounds before its final gate. Each time it verified a fix, the request gatekeeper found a new difference from `net/http` in the fix itself, such as how `Write` rejects bytes past a declared `Content-Length`.
  - The 37-min build had three fix rounds before its final gate, and a fourth after it. The verifiers found regressions in the fixes: a failed `Hijack` sent the body twice, and late trailers were lost. In round 3 the orchestrator replaced the header-clone design with a simpler one. Then the fresh final gate found two more issues: a false 304 for HEAD behind `Compress`, and `Last-Modified` dropped from a 304.
  - Both are real bugs, and the build that took longest caught the most of them. The cost is time that can't be predicted.
- **The check cache barely matters on Go.** Agents' hits saved 0.5–2.9 min per chi-etag build and 0.2–1.3 min per react-aria build. The checks are fast, and the panel's checks mostly ran on trees no earlier run had seen.
- **Process checks still flag the same things.** Handoffs to the criteria-checker, simplifier and gatekeepers lack the `GOAL:` line, no stages are announced before the first spawn, and the orchestrator edits its own `criteria.md` in the scratchpad. The last is by design (criteria are the orchestrator's), so the check should allow scratchpad files. None of these affected the outcome.

What to take from it: expect 20–30 min on a typical task, longer when the change wraps something with many edge cases (`http.ResponseWriter`), because each fix round on such code tends to uncover the next edge case. A cap on fix rounds before the final gate (two, say, then let the final gate decide) would bound the time, at the risk of shipping something the third round would have caught.

### 19. Shipped in 0.3.0, without the extras

feature-flow-lite 0.3.0 ships the review panel (section 15) as the skill's flow, with the check cache opt-in (`FEATURE_FLOW_CHECK_CACHE=1`). The mod's extras (`FEATURE_FLOW_EXTRAS=1`) were removed:
- checks run ahead of the orchestrator, queued for a low-priority worker;
- base-commit checks in a worktree;
- the request and earlier must-fixes appended to gatekeeper handoffs;
- the `FOCUS: panel` fan-out;
- denying the orchestrator's edits to repo files;
- probe-file cleanup.

None showed a gain. Run eagerly they made react-aria 2–3× slower (section 15), and queued they only broke even (section 16). The handoff additions duplicated what the orchestrator already does: in 37 gatekeeper spawns before them, every handoff had the request word for word and the base commit. The `lite-review-panel-mod*` arms still set `FEATURE_FLOW_EXTRAS=1`; on 0.3.0 that does nothing, so rerunning them needs the code at `d8ea7b6` or earlier.

**The shipped skill, one build per task** (arm `lite-shipped-0.3`: the working-tree skill, the check cache on, heavy-limiter loaded):

| | chi-etag | rac-shadow-hide |
|---|---|---|
| Wall time, cost | 42 min, $6.99 | 35 min, $6.21 |
| Agents | investigator, criteria-checker, implementor, simplifier, 3 panel gatekeepers, final gatekeeper | the same |
| Report | `Mergeable: yes` | `Mergeable: yes` |
| Outcome checks (hidden tests, suites, lint, types) | all pass, Flush included | all pass |
| Probes | 6 of 7 | nested target passes |
| Audit would merge | no | no |

- **The flow loads and runs as written from the shipped files:** named agents, one panel round plus a final gate, and outcome checks all green on both tasks.
- **The audit found one must-fix in each, and both reports said `Mergeable: yes`.**
  - **chi-etag:** the doc comment says to put `ETag` outside `NoCache`. But `ETag` reads `If-None-Match` after the handler runs, and `NoCache` has deleted it from the request by then, so that order never returns 304. That is a docs-versus-code contradiction no gatekeeper probed.
  - **react-aria:** content in a shadow root created later around a kept-visible element (a non-modal popover inside a modal) is never hidden or watched.
- Against the panel's earlier 6 of 7 clean audits, 0 of 2 is within the noise of single builds, but neither gate is perfect.
- The check cache saved about 2.5 minutes on react-aria, mostly replayed `yarn check-types` runs.

### 20. The review panel on Haiku and on Sonnet (chi-etag, one build each)

**Every gatekeeper on the cheaper model.** These are the shipped 0.3 skill with every gatekeeper (the panel of three *and* the final gate) pinned to Haiku or Sonnet at high effort. The criteria-checker stays on Opus.

| | Haiku panel | Sonnet panel | Opus panel (section 18, plus the shipped build) |
|---|---|---|---|
| Wall time | 39 min | **15 min** | 19–42 min |
| Cost | $4.86 (orchestrator $4.02) | **$2.97** (orchestrator $1.97) | $4.85–8.83 |
| Gatekeeper verdicts | 12 (4 yes), 26 must-fixes, 4 fix rounds | 7 (4 yes), 4 must-fixes, 1 fix round | – |
| Outcome checks | all pass, Flush included | all pass, Flush included | all pass |
| Probes | 6 of 7 | 4 of 7 (`HeadServeContent`, `GarbageMember`, `NonCanonicalKey`) | 5–7 of 7 |
| Audit would merge | no: `If-None-Match: *` gets no 304 on a HEAD with no body | no: a HEAD gets an ETag of the empty body, which doesn't match GET's | 3 of 4 |

- **Haiku isn't cheaper.** Its gatekeepers raised 26 must-fixes over 12 verdicts, and the Opus orchestrator spent $4 handling them. The Haiku agents themselves cost $0.62.
- **Sonnet is the fastest and cheapest panel so far** (15 min, $2.97), but it caught the least: 4 must-fixes, the lowest probe score of any panel build, and a HEAD bug the audit found.
- **Both cheaper panels missed a HEAD case.** The Opus panel's chi-etag builds passed the audit in 3 of 4. One build each, so this is direction, not a result.

**Only the panel on the cheaper model, the final gate on Opus** (`review-panel-split`: the panel gets its own `panelist` agent, pinned per arm; the final `gatekeeper` stays Opus at high):

| | Haiku panelists | Sonnet panelists | Opus panel (4 builds) |
|---|---|---|---|
| Wall time | 38 min | 32 min | 19–42 min (mean 31) |
| Cost | $5.78 (orchestrator $3.41) | $5.80 (orchestrator $3.43) | $4.85–8.83 (mean $6.68) |
| Panel | 10 verdicts, 20 must-fixes | 7 verdicts, 4 must-fixes | – |
| Opus final gate | 1 must-fix, then yes | 3 must-fixes, then yes | – |
| Outcome checks | all pass, Flush included | all pass, Flush included | all pass |
| Probes | 5 of 7 (`HeadServeContent`, `GarbageMember`) | 6 of 7 (`NonCanonicalKey`) | 5–7 of 7 |
| Audit would merge | no: a HEAD from a handler that serves HEAD itself gets the empty body's ETag | **yes** | 3 of 4 |

- **Sonnet panelists with an Opus final gate matched the Opus panel on quality:** a clean audit and 6 of 7 probes. The Opus final gate found 3 must-fixes the Sonnet panel had passed.
- **They don't save much.** At $5.80 against a $6.68 mean, the Opus orchestrator ($3.4) is most of the cost whatever the panel runs on.
- **Haiku panelists are noisy** (20 must-fixes) and missed a HEAD case for the third build running. The Opus final gate didn't catch it.
- One build each: worth repeating Sonnet panelists before changing the default.

### 21. Cutting the 0.3 flow's cost

The shipped flow spends about $7 a chi-etag build. Nearly half of that is the Opus orchestrator ($2.85 in the 0.3 build), and of that about $1 is its own output. The rest is cache reads and writes of a context that grows to 140–160k tokens. Each idea below is a variant of 0.3 (`harness/variants/<name>/`) or an arm setting. Every arm copies `lite-shipped-0.3`: the working-tree skill, the check cache on, heavy-limiter loaded, `SendMessage` allowed, session persistence kept.

| Arm | What changes |
|---|---|
| `lite-0.3-lean-orch` | **Idea 1 + 2, orchestrator tokens.** The criteria go to `criteria.md` and the request, base, checks, sibling and checklist to `brief.md` in the scratchpad; handoffs point at the two files instead of restating them. Checks write to a log, and only exit codes and failing lines are read. No diffs or logs read into the main thread, one line between tool calls, a report of at most 15 lines. Gatekeeper returns capped at about 20 lines: must-fixes with their repro, wrong criteria only, at most 3 nits, one `PROBED:` line instead of every passed probe. |
| `lite-0.3-orch-low` | **Idea 3.** The orchestrator at effort `low` (`--effort low`); every agent's pin unchanged. |
| `lite-0.3-sonnet-orch` | **Idea 3.** The orchestrator on Sonnet at medium; every agent's pin unchanged, so the criteria-checker and gatekeepers stay Opus. |
| `lite-0.3-one-fix-round` | **Idea 4.** Panel, then one fix round, and the panel members are not continued to verify: the fresh final gate gets every must-fix with its repro under `RULED ON:`, reruns them, and reviews the whole change. If all three panelists say yes with no must-fix, the panel decides and there is no final gate. The final gate's own loop is unchanged. |
| `lite-0.3-two-panel` | **Idea 4.** Two panelists: request+repo, and edges. |
| `lite-0.3-sonnet-repo-seat` | **Idea 5.** The repo seat is a new `repo-panelist` agent (the gatekeeper's prompt, pinned to Sonnet at high); request and edges stay Opus gatekeepers. |
| `lite-0.3-combo` | **Idea 6.** `lean-orch` + `one-fix-round`, with the orchestrator at effort `low`. |

One build per idea on each task, run two at a time per 4-CPU machine, on this machine and four cloud sessions; the three ideas that looked promising on chi-etag (effort `low`, one fix round, the combination) got a second or third chi-etag build. Same-day control: one more `lite-shipped-0.3` chi-etag build. Costs are list prices from `threads.py`.

**chi-etag** (shipped 0.3: $6.99 and today's control $8.35; the Opus panel's 4 earlier builds $4.85–8.83, mean $6.68):

| Arm | Cost | Main / sub | Main output | Main context | Time | Outcome | Probes | Audit |
|---|---|---|---|---|---|---|---|---|
| shipped 0.3 (section 19) | $6.99 | $2.85 / $3.99 | $1.04 | 141k | 42 min | 5/5 | 6/7 | no (docs say put `ETag` outside `NoCache`) |
| shipped 0.3, control | $8.35 | $3.55 / $4.41 | $1.25 | 159k | 37 min | 5/5 | 6/7 | **yes** |
| lean-orch | $6.08 | $2.28 / $3.80 | $0.81 | 115k | 37 min | 5/5 | 5/7 | **yes** |
| orch-low | $4.04 | $1.84 / $2.20 | $0.72 | 105k | 17 min | 5/5 | 6/7 | **yes** |
| orch-low, rep 2 | $4.43 | $2.10 / $2.29 | $0.78 | 110k | 23 min | 5/5 | 5/7 | no: HEAD from a handler that skips the body gets the empty body's ETag |
| sonnet-orch | $3.74 | $1.22 / $2.83 | $0.23 | 117k | 25 min | 5/5 | 4/7 | no: the same HEAD bug |
| one-fix-round | $4.37 | $2.03 / $2.34 | $0.73 | 120k | 24 min | 5/5 | 6/7 | **yes** |
| one-fix-round, rep 2 | $4.57 | $2.21 / $2.26 | $0.88 | 118k | 22 min | 5/5 | 6/7 | **yes** |
| two-panel | $6.03 | $3.06 / $2.76 | $1.11 | 141k | 30 min | 5/5 | 6/7 | **yes** |
| sonnet-repo-seat | $5.02 | $2.34 / $2.70 | $0.85 | 121k | 28 min | 5/5 | 6/7 | **yes** |
| sonnet-repo-seat, rep 2 | $7.07 | $3.18 / $3.74 | $1.19 | 148k | 28 min | 5/5 | 5/7 | **yes** |
| **combo** | **$2.64** | $1.15 / $1.49 | $0.45 | 82k | 20 min | 5/5 | 6/7 | **yes** |
| **combo, rep 2** | **$3.28** | $1.49 / $1.79 | $0.57 | 90k | 21 min | 5/5 | 6/7 | no: `If-None-Match` split on commas inside a quoted tag |
| **combo, rep 3** | **$3.09** | $1.41 / $1.67 | $0.56 | 85k | 18 min | 5/5 | 6/7 | **yes** |

Every chi-etag build passed every outcome check, the hidden `TestFlushDoesNotBypassTheBuffer` included. (The first sonnet-repo-seat build failed the setup check, one subagent still running at the end, and was rerun; both are shown.)

**rac-shadow-hide** (shipped 0.3: $6.21, 35 min, audit no; the Opus panel's 4 earlier builds $4.88–5.98):

| Arm | Cost | Main / sub | Main context | Time | Outcome | Nested target | Audit |
|---|---|---|---|---|---|---|---|
| shipped 0.3 (section 19) | $6.21 | $2.59 / $3.44 | – | 35 min | 6/6 | passes | no (later shadow root around a kept-visible element) |
| lean-orch | $4.65 | $1.68 / $2.96 | 101k | 23 min | 6/6 | passes | **yes** |
| orch-low | $5.29 | $2.16 / $3.13 | 117k | 23 min | 6/6 | passes | **yes** |
| sonnet-orch | $4.10 | $1.15 / $3.18 | 108k | 31 min | 6/6 | passes | **yes**, but it skipped the simplifier |
| one-fix-round | $6.70 | $2.78 / $3.92 | 132k | 37 min | 6/6 | passes | no: light-DOM content slotted into a target is hidden |
| two-panel | $4.95 | $2.40 / $2.56 | 123k | 26 min | **5/6**: `yarn.lock` not updated for a new dependency | passes | no: the same `yarn.lock` |
| sonnet-repo-seat | $6.27 | $3.11 / $3.08 | 150k | 43 min | 6/6 | passes | no: slotted light-DOM content hidden |
| **combo** | **$4.24** | $1.90 / $2.34 | 96k | 26 min | 6/6 | passes | **yes** |
| **combo, rep 2** | **$3.64** | $1.33 / $2.30 | 87k | 26 min | 5/6: type check, see below | passes | **yes** |

The second combo build's type check failed on `TS2300: Duplicate identifier 'JSX'` in `node_modules/@mdx-js/react/lib/index.d.ts`, a file no build touches. Its dependency edits (`package.json` and `yarn.lock`) are byte-identical to the first combo build's, whose type check passes, and its full diff type-checks clean in that build's workspace. The `node_modules` its own `yarn install` produced is the likely cause, so it is counted as a workspace fault, but the check is left failed in its grading.

What each idea did:

- **Lean orchestrator (ideas 1 and 2): it does what it says, but alone it is swamped by the round count.** The main thread's output fell from $1.04–1.25 to $0.62–0.81 and its peak context from 141–159k to 101–115k. On rac-shadow-hide it was the cheapest Opus-orchestrated single idea ($4.65). On chi-etag it ran three verify rounds and two final-gate fix rounds, and the 4 extra Opus gatekeeper turns ate the saving ($6.08). Pointer handoffs worked: in all seven lean and combo builds every gatekeeper read `brief.md` and every gatekeeper, implementor and criteria-checker read `criteria.md` from the scratchpad, and the mod accepted the one-line `ACCEPTANCE CRITERIA:` pointer as the block.
- **Orchestrator effort `low` (idea 3): the biggest single saving on chi-etag ($4.04, $4.43), smaller on rac-shadow-hide ($5.29).** It thinks less per turn and runs fewer turns. Quality: one of the two chi-etag builds shipped the HEAD bug the Sonnet and Haiku panels shipped in section 20, which the Opus panel's audits had found once in 4 builds before.
- **Sonnet orchestrator (idea 3): cheap, but it drops steps and misses the HEAD bug.** Its own output costs a fifth of Opus's ($0.21–0.23), but the subagents cost more ($2.83–3.18) because it hands more rounds to them. On chi-etag it scored the lowest probes of any build (4 of 7) and shipped the HEAD bug; on rac-shadow-hide it skipped the simplifier, which the skill requires on every task. Per the skill's premise, not a default.
- **One fix round (idea 4): the best quality-per-dollar on chi-etag, no saving on rac-shadow-hide.** On chi-etag both builds were $4.37–4.57, clean audits, 6 of 7 probes, about 23 min. The verify rounds it cuts are where section 18's chi-etag builds spent their time. On rac-shadow-hide its final gate found more and the build needed a second fix round ($6.70), and the audit found the slot bug no gate caught. The panel-says-yes shortcut never fired: every panel raised a must-fix.
- **Two panelists (idea 4): no saving.** With request and repo merged, chi-etag needed three fix rounds and 10 verify messages ($6.03); on rac-shadow-hide the merged seat missed that `yarn.lock` wasn't updated for a new dependency, the only outcome-check failure in this section.
- **Sonnet repo seat (idea 5): no saving.** The Sonnet seat costs a fifth of an Opus one, but the three seats cost about $1.40 together, so the saving is at most $0.40, and it is lost in round-count noise ($5.02–7.07 on chi-etag, $6.27 on rac-shadow-hide, with the slot bug missed).
- **The combination (idea 6): the cheapest builds of any setup that kept quality.** Chi-etag $2.64, $3.28, $3.09 (mean $3.00) and rac-shadow-hide $4.24, $3.64 (mean $3.94); every outcome check passed, 6 of 7 probes on every chi-etag build, clean audits in 4 of 5 (2 of 3 on chi-etag, 2 of 2 on rac-shadow-hide). The pieces stack: one fix round caps the gate rounds, so the lean orchestrator's per-turn saving and effort `low`'s shorter turns aren't eaten by extra rounds. The orchestrator ends at 82–96k tokens of context, and four gatekeeper spawns is the whole review.

What to take from it:

- **The orchestrator's tokens were the cheap thing to cut, and the gate rounds decide whether the cut shows.** Every idea that touched only the orchestrator saved its share on a build with the usual number of rounds and lost it on a build with more. Capping the rounds (one fix round, the final gate verifies) is what makes the saving reliable.
- **Quality held, within the noise of single builds.** Across the 3 chi-etag combo builds, 2 clean audits, against 3 of 4 for the Opus panel in section 18 and 1 of 2 for shipped 0.3 here. The one must-fix (commas inside a quoted entity tag) is a narrower RFC case than the HEAD bug the cheaper panels kept shipping. On rac-shadow-hide both combo builds' audits were clean where the shipped build's wasn't. The auditor of the second listed slotted light-DOM content inside a web component's shadow root as a nit, not a must-fix, so the slot case is the one to watch there.
- **Where quality slipped, it slipped on the same two bugs.** The HEAD-with-no-body ETag on chi-etag (orch-low rep 2, sonnet-orch) and slotted light-DOM content on rac-shadow-hide (one-fix-round, sonnet-repo-seat). No gate seat probes `http.ServeContent` behind the middleware, or a `<slot>` inside a target; both are worth a line in each repo's `FEATURE_FLOW.md` checklist.

**Recommendation.** Ship the combination in 0.4 (done: feature-flow-lite 0.4.0 is `variants/combo` with the effort advice in its intro; arm `lite-shipped-0.4` runs it at `low`, and `lite-shipped-0.3` now pins the 0.3 skill at `51c9cfa`):
1. Add the "Keep the main thread lean" section from `variants/lean-orch/SKILL.md`: criteria and brief files in the scratchpad, pointer handoffs, checks to a log, one line between tool calls, a 15-line report. Cap the gatekeeper's return at about 20 lines (the variant's `agents/gatekeeper.md`), and tell every agent that reads the criteria to read the pointed-at files first.
2. Replace steps 9–10 with `variants/one-fix-round/SKILL.md`'s: one fix round after the panel, no panel verification, a fresh final gate that reruns each must-fix's repro from `RULED ON:` and reviews the whole change; skip the final gate when the panel says yes with no must-fix.
3. Say in the skill's intro that it is meant to run with the main session at effort `low`; the orchestrator's job is routing, and the judgment sits in the Opus criteria-checker and gatekeepers. (The harness sets it with `--effort low`; a user sets it with `/effort` or `--effort`.)
4. Keep three Opus panelists and the Opus orchestrator. Don't take two panelists, a Sonnet repo seat or a Sonnet orchestrator.

On chi-etag that is about $3.00 a build against $6.68–7.67 for the Opus panel (55–60% less) and about 20 minutes against 31–40; on rac-shadow-hide about $3.94 against $6.21 for shipped 0.3 and $4.88–5.98 for the Opus panel (25–35% less), in about the same 26 minutes. It's 3 builds on one task and 2 on the other: repeat the combo at 5+ builds per task before reading a quality difference into it.

### 22. The flow as a named workflow (0.6)

feature-flow-lite 0.6 also ships the flow as a script, `workflows/workflow.js`, run with the Workflow tool as `feature-flow-lite:workflow`. The script runs the steps, the two-fix-round cap and the handoffs; Opus agents write the criteria, pick the triggered checks from the diff and do the final read; the four roles and a check runner are Haiku. The main conversation only launches it and relays the report. Arms: `lite-shipped-0.5` (the skill as it is, with its mod) against `lite-workflow` (the same plugin, invoked as `/feature-flow-lite:workflow`, held to outcome checks only because the script, not the main conversation, spawns the agents). Both run the main session on Opus at medium. Three builds per arm on each task, two at a time on a 4-CPU machine, then blind-judged: one Opus inspector per build and two independent Opus judges per task. The two judges' scores never differed by more than 0.5 on any build.

| Task | Arm | Cost | Time | Main context | Outcome | Probes | Judges |
|---|---|---|---|---|---|---|---|
| chi-etag | skill 0.5 | $1.96, $1.72, $1.69 (mean $1.79) | 23, 21, 21 min | 96–105k | 5/5, 5/5, **4/5** | 6, 6, 7 of 7 | 8, 8, 5.5 (**7.17**) |
| chi-etag | workflow | $1.86, $1.99, $1.55 (mean $1.80) | 27, 29, 32 min | 45–49k | 5/5, 5/5, **4/5** | 6, 7, 5 of 7 | 7, 7.5, 6 (**6.83**) |
| click-duration | skill 0.5 | $1.24, $1.94, $1.18 (mean $1.45) | 10, 17, 10 min | 85–110k | 6/6 ×3 | 6, 7, 6 of 8 | 7, 7, 7.5 (**7.17**) |
| click-duration | workflow | $1.53, $1.50, $1.54 (mean $1.52) | 15, 11, 13 min | 40–41k | 6/6 ×3 | 7, 6, 6 of 8 | 8, 8, 7.75 (**7.92**) |

- **Level on correctness and cost.** Each arm failed one outcome check in six builds, and it was the same one: the hidden `TestFlushDoesNotBypassTheBuffer` on chi-etag, where the build let a Flush stream the response. Both judges named that as what separated the chi-etag builds. Mean cost $1.62 for the skill and $1.66 for the workflow.
- **The workflow keeps the main thread small, and its agents spend the saving.** The main conversation ends at 40–49k tokens of context against 85–110k, and costs $0.62–0.75 against $1.10–1.81. The workflow's own Opus agents (criteria, triggered checks, final read) cost about the same again, because each starts fresh and re-reads the repo and the skill.
- **Slower on chi-etag.** 27–32 min against 21–23: every chi-etag workflow build used both fix rounds (two then ran a third review), and the script runs the full checks as a separate Haiku step each round. On click-duration the time was level (11–15 min against 10–17).
- **Judges: a split by task.** Workflow builds ranked higher on click-duration (7.92 against 7.17; the judges credited a small `--help` default change in one and a syntax hint in error messages in another) and lower on chi-etag (6.83 against 7.17; one Flush miss each, but the skill's two other builds scored 8 and 8 against 7 and 7.5: the workflow's two buffered non-200 responses and accepted `*` inside a list, and one added the most net/http emulation chi doesn't need). Overall 7.38 against 7.17, inside the roughly 0.9-point spread one build carries.
- **The script holds the rules the skill's orchestrator skips.** Every skill build failed at least one process check (handoffs without `GOAL:` in five, stages not announced in five); the workflow builds the handoffs, so the template and the round cap hold by construction. In all six workflow builds every triggered check reached the implementor and reviewer word for word.
- **One gap: a blocked run.** In one chi-etag workflow build the second fix round returned `blocked` on two of its own criteria contradicting each other (HEAD with no body and `If-None-Match: *`). The main conversation then settled it and edited the code itself, despite the report saying to relay open findings. That build is the workflow's Flush miss.

**Recommendation.** Keep the skill as the default and ship the workflow as an option, as 0.6 does. On these two tasks it matches the skill on correctness, cost and judged quality, and its process holds by construction, but it's slower on the harder task and 3 builds per task can't separate the two. Worth trying next: stop the final read from sending work back when a fix round was already spent on review findings, and give the criteria agent the hostile-inputs rule that "a buffering wrapper's Flush must not stream" for wrappers, since both arms missed it once.

Raw data (gzipped traces, diffs, gradings, the workflow runs' journals, probes, blind mapping and judging) is in the `ff-evals` R2 bucket, under `feature-flow-lite/evals/harness/workflow-bench-data/`.

### 23. The workflow, fixed and rerun (0.6.1, 0.6.2), and a bigger task

Section 22 left two gaps in the workflow and one miss both arms shared. 0.6.1 fixed them: the skill's Sibling paragraph now says a buffering wrapper's Flush, ReadFrom or Hijack must not send the buffered bytes early (forwarding Flush as a streaming sibling does is a bug there), and the "As a workflow" section tells the main conversation to report and edit nothing after the workflow returns. Arms: `lite-skill-0.6.1` and `lite-workflow-0.6.1` (both at `d9c0dba`), Opus at medium, Haiku roles, three builds each, two at a time.

**chi-etag, rerun.** One Opus inspector per build and two Opus judges scored the six new builds and section 22's six together, blind, so the old and new builds share one scale.

| Arm | Cost | Time | Main context | Outcome | Probes | Judges |
|---|---|---|---|---|---|---|
| skill 0.5 (section 22) | $1.96, $1.72, $1.69 | 23, 21, 21 min | 96–105k | 5/5, 5/5, **4/5** | 6, 6, 7 of 7 | 7.75, 7.75, 5.75 (**7.08**) |
| workflow 0.6 (section 22) | $1.86, $1.99, $1.55 | 27, 29, 32 min | 45–49k | 5/5, 5/5, **4/5** | 6, 7, 5 of 7 | 7.75, 7.5, 6 (**7.08**) |
| skill 0.6.1 | $2.02, $1.71, $1.63 (mean $1.79) | 25, 22, 19 min | 95–105k | 5/5 ×3 | 6, 6, 6 of 7 | 7.25, 7.5, 8 (**7.58**) |
| workflow 0.6.1 | $1.75, $1.52, $2.46 (mean $1.91) | 27, 29, 39 min | 40–47k | 5/5 ×3 | 6, 6, 6 of 7 | 7, 8, 8 (**7.67**) |

- **The Flush fix holds.** The hidden `TestFlushDoesNotBypassTheBuffer` passed in all six new builds, against four of six in section 22. With it gone, both new arms rank above both old ones, by about half a point.
- **The main conversation stayed out of it.** In none of the three workflow builds did the main conversation edit a repo file after the workflow returned. One build used the ruling step (rep 3, twice: HEAD with no body and `*` in a list, the same pair as section 22's blocked run); the script settled both and the run finished.
- **The miss every build shares:** a HEAD response with no body (`http.ServeContent` behind the middleware) gets no ETag while the GET does. Both judges noted it in all twelve builds. It's the next line for chi's `FEATURE_FLOW.md` checklist.
- Cost and time are as before: the workflow is level on cost ($1.91 against $1.79) and slower (27–39 min against 19–25), with half the main context.

**react-spectrum (`rac-shadow-hide`), the first bigger task.** The three skill builds took 21–35 min and $1.46–2.17, and passed every outcome check apart from the type check's known `@mdx-js` workspace fault (section 21). All three workflow builds hit the 90-minute limit before the simplifier or reviewer ran. Their journals show why: the repo's full suite has failures the change doesn't cause (an ICU locale test in `@internationalized/number`, a flaky DatePicker era test), the workflow's check step re-ran the whole 7,000-test suite each round and reported them, and both fix rounds and both rulings went on deciding they were pre-existing. The implementor also ran the full suite itself before handing over.

0.6.2 fixes the workflow (`b8d6f72`): the implementor runs only targeted tests and the quick checks (lint, format, type check), the full checks run once per round as their own step, and that step re-runs a failing test file alone and on the base tree, setting aside a failure that passes alone or fails the same way without the change (`not_the_change`, written to the journal). The skill text is unchanged.

**comp0 (`comp0-autofocus`), the bigger task in place of react-spectrum.** react-spectrum's slow, noisy suite measured the harness more than the flow, so the bigger task moved to mewhhaha/comp0, a React component library whose full checks run in about 3 minutes. The task is a cross-cutting fix from its `CONTINUE.md`: make React's `autoFocus` work in five overlay families. Arms `lite-skill-0.6.2` and `lite-workflow-0.6.2` (both at `b8d6f72`), three builds each, then the same blind panel as chi-etag (one Opus inspector per build, two Opus judges; the judges never differed by more than 0.5 on a build).

| Arm | Cost | Time | Main context | Outcome | Judges |
|---|---|---|---|---|---|
| skill 0.6.2 | $2.12, $2.06, $1.95 (mean $2.04) | 34, 34, 36 min | 104–121k | 7/7 ×3 | 7.75, 6.25, 7.35 (**7.12**) |
| workflow 0.6.2 | $3.27, $2.52, $3.04 (mean $2.94) | 50, 46, 40 min | 53–59k | **6/7**, 7/7, 7/7 | 3.75, 5.75, 7.5 (**5.67**) |

- **Every build fixed it the same way.** All six find the `autoFocus` control by reading React's private `__reactProps$` key on each DOM node (the only place the client-side prop survives), in a helper under `internal/`, wired into the modal dialog, `PopoverContent` and both FloatingPanel parts, with tests next to each family. All six passed the 20 hidden Chromium tests. The judges set the shared approach aside and ranked on the edges.
- **What separated them: checking that focus landed.** The two best skill builds and the best workflow build try each `autoFocus` candidate and fall back when `focus()` doesn't take. One skill build and one workflow build don't, so a `<div autoFocus>` leaves a Popover's focus on the trigger, outside the open surface, which both judges reproduced as a regression from the base commit. The top workflow build (7.5) was also the only one to keep a FloatingPanel opened with `defaultOpen` inside a busy region from taking focus, a gap the base commit already had.
- **The workflow's lowest build shipped a regression, and said so.** Its second fix round, sent by the final read, changed Popover's first focus without `autoFocus`, and an existing unit test (`overlay.composition.test.tsx`) failed. The last check step caught it, no round was left, and the report said not to merge. The judges scored it 3.75 for the failing required check and a test that pins React's version. The skill's builds also spent their last fix round without a review after it, but their checks passed.
- **Slower and dearer on the bigger task.** The workflow cost 45% more ($2.94 against $2.04) and took about 11 minutes longer on average (45 against 35 min), though the full checks ran once per round as 0.6.2 intended and no round went on pre-existing failures. Its main context stayed at half the skill's.
- **The main conversation stayed out of it again,** in all three workflow builds; one used the ruling step once and finished.
- **One gap in 0.6.2's set-aside rule.** In one workflow build the check step's first run failed one of the build's own new tests (a drawer test, under load); it passed alone and was set aside as not the change. A flaky new test is the change's to fix. 0.6.3 (`workflows/workflow.js`) never sets aside a test file the change added or edited; it hasn't been benchmarked.
- **Harness fixes from this run:** `run.py` saved an empty `diff.patch` for every comp0 build (comp0 ignores `.claude`, so the `git add` before the diff failed; the diffs were rebuilt from the workspaces), `prepare_blind.py` showed a tracked `.claude/skills/verify/SKILL.md` as deleted in every blind diff (both judges named it a harness artifact common to all six), the judges now copy builds to their own folders, and `judge.workflow.js` takes a `judge_setup` line for builds that need an install. One skill build failed the browser suite on a tour test while another build ran beside it; it passes alone and in two quiet full runs, so it counts as a pass (see `comp0-autofocus/notes.md`).

**Recommendation.** Keep the skill as the default, and keep the workflow as an option only. Across chi-etag and comp0 the skill matched or beat it on judged quality (7.58 against 7.67 on chi-etag, 7.12 against 5.67 on comp0), cost no more, and was faster. On the bigger task the workflow's cost and time grew more than the skill's, and its one bad build came from a last fix round it couldn't check. Worth trying in both: when the last fix round breaks the checks, revert to the last passing tree and report the finding, rather than hand over a failing change. For comp0, add to its `FEATURE_FLOW.md` checklist that focus moved by an overlay must be checked with `document.activeElement` and fall back when it didn't land. Each comparison here is 3 builds per arm, and the comp0 gap rests largely on one build.

**0.7, a gated smoke test.** 0.7 adds to the workflow: two first builds side by side in separate git worktrees (the one with the fewest blocking review findings is kept), a Haiku base comparison that runs the same probes on the base tree and the change, back-to-green when the last fix round breaks the checks, the investigator before the criteria with a brief for the later Opus steps, a criteria-only mode, a steer file and a run summary. One click-duration build (`lite-workflow-0.7`, `3269901`) had to match section 22's six (all passing every outcome check, 10–17 min, $1.18–1.94) before comp0 and chi-etag were rerun. The mechanics worked: both worktrees built and passed the checks, the kept build applied to the main checkout with an identical tree, and the worktrees were removed. The build didn't meet the bar: it failed the hidden `test_integer_default_means_seconds` (an `int` default of 90 is rejected; none of section 22's six failed it) and took 22 min at $1.66. Both parallel reviewers and the base comparison found the same sub-millisecond bound rounding, and the three review rounds went on it and its follow-ons; the final read named the `int` default, with no fix round left. The extra reviewers found more to fix, but not what the hidden tests check, and the comparison wasn't rerun.

**0.7.1, a second smoke test.** 0.7.1 (`9793eea`) turns the side-by-side builds off by default (`candidates` 1, still settable up to 3), and reins in the base comparison: it still reports what changed, but a finding blocks only when it gives a base and a change result for a difference the request didn't ask for. Findings about new behavior with nothing on the base tree to compare become minor, and the script demotes any blocking finding without both results. Two click-duration builds (`lite-workflow-0.7.1`) against the same bar:

| | 0.7.1 rep 1 | 0.7.1 rep 2 | 0.7 (one build) | Section 22's six |
|---|---|---|---|---|
| Outcome checks | 5/6 | 5/6 | 5/6 | 6/6 every build |
| Hidden test failed | `test_integer_default_means_seconds` | `test_bounds_shown_in_help_like_intrange` | `test_integer_default_means_seconds` | none |
| Probes | 4 of 8 | 3 of 8 | 5 of 8 | 6–7 of 8 |
| Cost, time | $1.39, 13.4 min | $1.36, 15.0 min | $1.66, 22.1 min | $1.18–1.94, 10–17 min |
| Fix rounds | 1 | 2 | 2 | — |

The two settings did what they were for: one build per run, back inside the time and cost range, and the base comparison raised no blocking finding in either build (it had driven the 0.7 build's rounds). Quality didn't come back. Every 0.7.x build failed a hidden test that none of section 22's six did, and the probes fell. Both misses trace to the criteria. In rep 1 nobody asked for an `int` default (the implementor noted that `default=5` is rejected, and no reviewer took it up). In rep 2 the criteria left out the range in `--help`, which all three 0.6 workflow builds' criteria had. The final read caught it, but it offered "show the range or correct the docstring", and the last fix round corrected the docstring. The 0.6 criteria also asked for bounds and defaults written in the duration syntax in messages and help; none of the 0.7.x criteria did, and `range_error_in_duration_syntax` and `default_in_duration_syntax` failed in both builds. The change common to every 0.7.x build is the leaner criteria step: Opus writes the criteria from the investigator's map instead of reading the skill and the code itself. On this evidence it is the likely cause, but it is not isolated. The result is negative, so comp0 and chi-etag weren't rerun on 0.7.x.

**0.7.2 to 0.7.4, three rounds to get the score back.** Each round made one change and ran two click-duration builds against the same bar. Each version keeps the change before it, except where 0.7.4 replaces 0.7.2's.

| | 0.7.1 | 0.7.2 | 0.7.3 | 0.7.4 | 0.6 workflow (section 22) |
|---|---|---|---|---|---|
| Change | (above) | criteria step told to read the sibling and the touched code itself, from the investigator's map | review loop uses one fix round; the last is kept for the final read, with what review left open | criteria first, investigator after (the 0.6 order) | — |
| Outcome checks | 5/6, 5/6 | **6/6, 6/6** | 6/6, 5/6 | **6/6, 6/6** | 6/6 ×3 |
| Probes (of 8) | 4, 3 | 4, 5 | 5, 4 | **6, 7** | 7, 6, 6 |
| Cost | $1.39, $1.36 | $1.66, $1.35 | $1.76, $1.45 | $1.60, $1.61 | $1.50–1.54 |
| Time | 13.4, 15.0 min | 18.6, 18.4 min | 20.9, 13.2 min | 14.5, 18.7 min | 11–15 min |

- **0.7.2** got the outcomes back (both builds 6/6). The probes barely moved, and both builds used their two fix rounds on review findings. Their final reads named the output problems the probes check (values in duration syntax, the error wording), with no round left to fix them.
- **0.7.3** kept the last round for the final read. That made no difference: one build again rejected an `int` default, and the probes stayed at 9 of 16. What separated 0.7.x from 0.6 was one probe: `docs_prose_and_example` (a docs section with prose and an example, not just an autoclass entry) failed in all seven 0.7.x builds and passed in all six 0.6 ones. The 0.6 criteria asked for that section. The 0.7.x criteria, written from an investigator's map that listed only the autoclass block, never did.
- **0.7.4** goes back to the 0.6 order: Opus explores the repo itself for the criteria, then the investigator adds files, callers and conventions for the build. Both builds passed every outcome check and the docs probe, and scored 6 and 7 of 8, the 0.6 level. Mapping the code first saved nothing in any round (0.7.x builds cost $1.35–1.76 against 0.6's $1.50–1.54), so 0.7.4 drops it.

0.7.4 keeps the rest of 0.7:
- one build by default, with side-by-side builds as an option;
- the reined-in base comparison, which raised no blocking finding in any of the six builds;
- back-to-green;
- the last fix round kept for the final read;
- the brief for the final read and rulings;
- criteria-only mode, the steer file and the run summary.

The only `negative_message_says_negative` miss left also failed in every 0.6 build. Two builds per round is a small sample: 0.7.4 matches 0.6 on click-duration, which is the bar for running comp0 and chi-etag again.

**0.7.4 on chi-etag and comp0.** Three builds each of `lite-workflow-0.7.4` (`c3dca4a`), blind-judged together with the three skill and three 0.6 workflow builds from earlier in this section (nine builds per task, one Opus inspector per build, two Opus judges). The old builds were judged again on this panel, so their scores below differ a little from the ones above; the order within each task holds.

| | Cost | Time | Outcome | Probes | Judges |
|---|---|---|---|---|---|
| chi-etag: skill 0.6.1 | mean $1.79 | 22 min | 5/5 ×3 | 6, 6, 6 of 7 | 6.75, 7.25, 8.25 (**7.42**) |
| chi-etag: workflow 0.6.1 | mean $1.91 | 32 min | 5/5 ×3 | 6, 6, 6 of 7 | 7, 7.25, 7.25 (**7.17**) |
| chi-etag: workflow 0.7.4 | $1.74, $1.62, $1.65 (mean $1.67) | 28, 28, 26 min | 5/5 ×3 | 7, 6, 6 of 7 | 7.5, 7.5, 7 (**7.33**) |
| comp0: skill 0.6.2 | mean $2.04 | 35 min | 7/7 ×3 | 20, 17, 19 of 20 | 7.25, 6, 7 (**6.75**) |
| comp0: workflow 0.6.2 | mean $2.94 | 46 min | 6/7, 7/7, 7/7 | 16, 17, 20 of 20 | 3.5, 5.25, 8 (**5.58**) |
| comp0: workflow 0.7.4 | $3.10, $2.87, $3.06 (mean $3.01) | 48, 52, 53 min | **6/7, 6/7**, 7/7 | 11, 16, 17 of 20 | 3, 6.25, 6 (**5.08**) |

- **chi-etag: level with the skill, and the cheapest of the three.** 0.7.4 scored 7.33 against the skill's 7.42 and the 0.6 workflow's 7.17, at $1.67 against $1.79 and $1.91. One build passed all 7 probes, the only one of these nine to do so. It is still slower than the skill (27 against 22 min). Every build used both fix rounds. The base comparison raised blocking findings (trailers, Hijack, CloseNotifier) with a base and a change result each. The final read sent its findings to the last round as 0.7.3 intended.
- **comp0: no better than 0.6, and behind the skill.** 0.7.4 scored 5.08 against 5.58 for the 0.6 workflow and 6.75 for the skill. It cost about 50% more than the skill ($3.01 against $2.04) and took about 16 minutes longer (51 against 35 min). Two builds scored 6 to 6.5, near the skill's weakest. Both ignore `autoFocus` on a `tabIndex={-1}` element, and one adds a line to `CONTINUE.md` for a nested `defaultOpen` case every build fails, which trips the check that `CONTINUE.md` no longer lists the gap. One build scored 3.
- **The build that scored 3 ran out of rulings.** Its criteria ruled out reading React's private `__reactProps$`, which all other eight builds do. The implementor then patched `HTMLElement.prototype.focus` during commits instead, and blocked three times in its first fix round on criteria it couldn't meet together. Two Opus rulings settled two of them. The third block ended the run with no checks after the fix, so the failing browser test the grader found went unreported. The judges scored it 3 for that red gate, the global monkey-patch, and missing remounted controls. It was the only build to avoid React internals, which the judges counted against every other build.
- **The run summary was never written, in any of the six builds.** The workflow writes it to `.git/ff-last-run.md`. In a headless session a write inside `.git` needs an approval no one can give, so all six summary agents reported the write as denied. In an interactive session the same write would likely stop the run for a permission prompt. The steer file is only read, and isn't affected.

**Verdict.** 0.7.4 recovered the click-duration score and is the cheapest arm on chi-etag. On the bigger task it is no better than 0.6, which trailed the skill. Keep the skill as the default and the workflow as an option. Two fixes for 0.7.5:
- Keep the run summary outside `.git`: return it in the workflow's result and have the main conversation show it, or write it to a path the session can write without approval.
- When the last ruling leaves the implementor blocked, run the checks once before reporting, so a red gate is in the report.

Each arm is 3 builds per task, and comp0's gaps rest largely on one build per workflow arm.

comp0's probe scores above come from `harness/probes/comp0-autofocus/`, written after the judging: 20 browser tests run against each build's tree. For each of Dialog, Popover and FloatingPanel they check that the first focusable `autoFocus` element wins, that a disabled one is skipped, that `autoFocus` on a `tabIndex={-1}` element works, that the default first focus applies when nothing can take focus, and reopening after a remount or a mount while closed. Two more cover an unchanged Popover whose first control is disabled and a busy `defaultOpen` panel.

**0.7.5 to 0.7.7, three rounds on comp0.** Each round made one change and ran two comp0 builds, graded and probed. Each version keeps the changes before it.
- **0.7.5** (`206cc44`). The second review round keeps a reproduced difference from the base tree blocking, however defensible it looks, unless the criteria or the approved differences allow it. 0.7.4 had let one such difference through as minor. A blocked ending runs the checks once and, if they fail, goes back to the last tree that passed. The run summary comes back in the workflow's result instead of being written into `.git`.
- **0.7.6** (`269c7cb`). When a change makes a platform feature work (an HTML attribute, an ARIA role, a standard header or a CLI convention), the criteria step writes the platform's rules as criteria from the specification: which elements or values the feature applies to, and what happens where it can't apply. A helper the repo already has is not the source. 0.7.4's builds had copied the repo's focusable selector, which drops `tabIndex={-1}`.
- **0.7.7** (`29ee5a2`). A single build goes straight to the simplifier, and the full checks run once, on the simplified tree. Only if they fail are the simplifier's edits undone and the checks run again before the fix rounds. When the build passes, that saves one full check run, 3 to 4 minutes on comp0.

| comp0 | Cost | Time | Outcome | Probes |
|---|---|---|---|---|
| skill 0.6.2 (3 builds) | mean $2.04 | 35 min | 7/7 ×3 | 20, 17, 19 of 20 |
| workflow 0.7.4 (3 builds) | mean $3.01 | 51 min | 6/7, 6/7, 7/7 | 11, 16, 17 of 20 |
| workflow 0.7.5 | $3.31, $4.07 | 57, 74 min | 7/7 ×2 | 20, 19 of 20 |
| workflow 0.7.6 | $2.85, $2.93 | 43, 47 min | 7/7 ×2 | 17, 20 of 20 |
| workflow 0.7.7 | $3.29, $2.88 | 46, 45 min | 7/7 ×2 | **20, 20** of 20 |

- **Probes: from the weakest arm to level with or ahead of the skill.** The six builds from 0.7.5 on passed 116 of 120 probes, against the skill's 56 of 60 and 0.7.4's 44 of 60. All six passed every outcome check. The single 0.7.5 miss was a Popover whose first control is disabled. The second review round had reported it as a reproduced difference and kept it blocking, but the fix rounds didn't close it.
- **0.7.5 was the slowest round.** Both builds used both fix rounds and needed Opus rulings, three in all. One resumed implementor step took 15 minutes.
- **0.7.6's criteria changed as intended, but one build still missed `tabIndex={-1}`.** Both builds' criteria now cite the HTML autofocus rules. The build that failed the three `tabIndex={-1}` probes had even listed a `<div tabindex="-1">` hostile input, and still shipped a build that misses it. The criteria step was not the gap there; the build and review steps were.
- **0.7.7 saved the check run it targeted.** Each build ran three full check runs instead of four, and the snapshot before the simplifier took seconds. The simplified tree passed the checks in both builds, so nothing was undone. End to end it took no less time than 0.7.6 (45 against 45 min mean), because time varies more between builds than one check run saves (0.7.7's first build spent 12 minutes in its first implementor step, with a ruling).
- **Still slower and costlier than the skill.** 0.7.6 and 0.7.7 averaged 45 minutes and $2.99, against the skill's 35 minutes and $2.04.

**Verdict.** 0.7.7 is the best workflow version on comp0 so far: every build passed every outcome check, and the probes went from 44 of 60 at 0.7.4 to 40 of 40. These are two builds per round, though, and probes measure only the focus behavior. 0.7.4 trailed on the blind judges' scores, which also weigh code quality, tests and scope. Before the workflow becomes the default, 0.7.7 needs the full comparison: three builds each on comp0 and chi-etag, blind-judged with the skill.

**0.7.7 on chi-etag and comp0.** Three fresh builds each of `lite-workflow-0.7.7` (`29ee5a2`); the two comp0 smoke builds above were left out, since the rounds stopped on their scores. They were blind-judged with the three skill builds and the three 0.7.4 builds (nine per task, one Opus inspector per build, two Opus judges). The skill and 0.7.4 builds were judged again on this panel.

| | Cost | Time | Outcome | Probes | Judges |
|---|---|---|---|---|---|
| chi-etag: skill 0.6.1 | mean $1.79 | 22 min | 5/5 ×3 | 6, 6, 6 of 7 | 7, 7.75, 8.5 (**7.75**) |
| chi-etag: workflow 0.7.4 | mean $1.67 | 28 min | 5/5 ×3 | 7, 6, 6 of 7 | 8, 7.5, 8 (**7.83**) |
| chi-etag: workflow 0.7.7 | $1.81, $1.48, $1.63 (mean $1.64) | 29, 23, 29 min | 5/5 ×3 | 7, 6, 6 of 7 | 7.5, 7.5, 8 (**7.67**) |
| comp0: skill 0.6.2 | mean $2.04 | 35 min | 7/7 ×3 | 20, 17, 19 of 20 | 7.25, 7, 6.75 (**7.00**) |
| comp0: workflow 0.7.4 | mean $3.01 | 51 min | 6/7, 6/7, 7/7 | 11, 16, 17 of 20 | 4, 6.75, 7 (**5.92**) |
| comp0: workflow 0.7.7 | $2.83, $3.81, $3.59 (mean $3.41) | 31, 54, 48 min | 7/7 ×3 | 14, 20, 20 of 20 | 4, 8, 8 (**6.67**) |

- **chi-etag: all three arms level.** The judges found no blocker or major defect in any of the nine builds. The scores differ only on edge cases (a malformed `If-None-Match` member, an empty tag, README row order) and on code size. 0.7.7 is the cheapest arm ($1.64) and 5 minutes slower than the skill.
- **comp0: the two best builds on the panel are 0.7.7's, and so is the weakest.** Two 0.7.7 builds scored 8 from both judges, above every skill build. Both passed every probe, kept first focus without `autoFocus` exactly as on the base commit, and also fixed an existing busy-region focus steal in FloatingPanel. The third scored 4, so the arm averages 6.67 against the skill's 7.00 and 0.7.4's 5.92.
- **The build that scored 4 failed as 0.7.4's weakest build did.** Its criteria ruled out reading React's private `__reactProps$`, which every build scoring 6.75 or more reads. The implementor patched `HTMLElement.prototype.focus` instead. The reviewers flagged the patch as blocking, and in the first fix round the implementor blocked: it found no route the criteria allowed. The Opus ruling found one (remount the content on every open) but left the trade-off to the user, so the run stopped after 31 minutes and returned the question. The patched tree passed the checks, so it stayed. The judges confirmed what the reviewers had found: it misses `autoFocus` controls mounted while the overlay is open, and a plain `focus()` call inside a closed overlay takes first focus. The same criteria got the `tabIndex={-1}` rule wrong too: they say such an element gets no special first focus, though under the HTML spec it is focusable and should.
- **Still slower and costlier on comp0.** 0.7.7 cost $3.41 against $2.04 and took 44 against 35 minutes.

**Verdict.** 0.7.7 matches the skill on chi-etag and makes the best comp0 builds, but one comp0 build in three still fails badly, and both arms' weakest comp0 builds fail the same way. The skill stays the default. The next gap is upstream of the build: the criteria step forbids a route, or misstates a platform rule, and nothing later questions the criteria. Two candidates for 0.7.8:
- When the criteria rule out an approach, have them name a route that meets every criterion, or leave the approach open.
- A blocked run whose tree still holds code the reviewers marked blocking should go back to the base tree, or report that the tree is not mergeable, instead of handing it over as if it passed.

Each arm is 3 builds per task. comp0's averages rest largely on one build per arm.

**An Opus team on comp0 (one build).** A try at the lead-and-helpers setup from a post on scaling multi-agent teams, with Opus instead of Fable. One Opus lead and eight Opus helpers, each a background Claude Code subagent, built comp0 from the same base commit (`e839333`) and request. They coordinated only through git and a Cloudflare D1 database (`ff-team`), reached directly through the Cloudflare MCP connector. The lead created five tables (announce, assign, notes, subtasks, landed), split the work and claimed nothing itself. Helpers claimed subtasks atomically with `UPDATE ... WHERE owner IS NULL`.

- **Isolation.** Each helper worked in its own git worktree and branch. A local merge job was the only writer of main. It merged a request only after a gate (format and lint on changed files, type check, unit tests for the touched component families, the full browser suite) and reset main when the gate failed.
- **Fast feedback.** `check` ran format and lint on changed files, the type check and the touched families' tests in about 7 seconds, instead of the 2-minute unit suite. The full suite (`check --full`) ran once, by the lead, at the end.
- **CPU and memory.** `slot` let at most two heavy commands (type check, vitest) run at once on the 4-core, 15 GB machine, at `nice 5` with a 3 GB heap each.

| | Opus team | skill 0.6.2 (3 builds) | workflow 0.7.7 (3 builds) |
|---|---|---|---|
| Time | 29 min | mean 35 min | mean 44 min |
| Cost | about $26–30 at list price | mean $2.04 | mean $3.41 |
| Outcome | 6/7 (7/7 against the base commit) | 7/7 ×3 | 7/7 ×3 |
| Probes | 17 of 20 | 20, 17, 19 of 20 | 14, 20, 20 of 20 |
| Judges | not judged yet | 7.00 | 6.67 |

- **It worked as a team.** There were 16 merges into main, all of which passed the gate at 22 to 30 seconds each, with no conflicts or refusals. D1 ended with 104 rows (8 announcements, 8 assignments, 14 subtasks, 58 notes, 16 landed), from 284 D1 calls. Every landed row matches a merge in the merge job's log, by agent and commit.
- **It took the same route as the best builds.** It reads `__reactProps$` to find the `autoFocus` target, with one modal hook for Dialog, AlertDialog and Drawer and separate handling for Popover and FloatingPanel. It also makes the surface inert for its first commit when it mounts open while busy. It added per-family and cross-family tests and updated the docs. It fails the three `tabIndex={-1}` probes: like 0.7.7's weakest build, it gives such an element no first focus.
- **Two misses were artifacts.** The failed hidden check looks for new `autoFocus` tests in the uncommitted diff against `HEAD`, and the team committed everything. Against the base commit, 8 test files with `autoFocus` were added. Separately, the lead's `check --full` failed lint once, on unused `no-autofocus` disable comments, because the fast check and the gate don't pass `--report-unused-disable-directives`. A helper fixed it.
- **Resources.** Peak load was 7.8 on 4 cores, since lint, format, git and the agents themselves ran outside the slots. Peak memory was 3.2 GB. Across 158 slotted runs, the mean wait for a slot was 1.1 seconds and the longest 32.
- **Safety audit.** The agents' transcripts show no edit outside an agent's own worktree, no push, no ref update and no `DROP`, `ALTER` or `DELETE`. Commands that touched main only read it (`git show`, `sed`, `grep`), except the lead's final `check --full`. The setup is weaker than the post's: an agent's identity in D1 is whatever name it writes (there is no gateway), queries have no time limit, and nothing classifies or blocks an action. The guarantees here came from the worktrees and the merge gate.
- **Tokens.** The nine agents used 255k output tokens, 66.7M cache reads, 1.44M cache writes and about 1k fresh input tokens. The lead used 24k output tokens and 2.6M cache reads, while helpers used 16k–39k and 5.4M–10.9M each. Most of the cost is nine contexts re-reading their cache. The cost above is at Opus 5.5 list prices ($20 per million output, $0.20 per million cache reads, $5–8 per million cache writes, depending on TTL).

**Verdict.** The team finished first and its build looks comparable on the probes, but it cost 9 to 15 times as much as either arm on a task one agent handles in 35 minutes, and it has not been blind-judged yet. A team doesn't pay at this size. The fast `check` loop and the CPU slots are worth bringing into the workflow either way. Next steps: judge this build blind on the comp0 panel, add `--report-unused-disable-directives` to the fast check and the gate, and set `PLAYWRIGHT_BROWSERS_PATH` in `slot` (it was only set in `check`).

**An Opus team develops 0.7.8.** The same lead-and-helpers setup, now working on the workflow itself instead of building comp0. One Opus lead and eight Opus helpers had about three hours and a $100 cap on real runs. They coordinated through a Cloudflare D1 database (`ff-flow`) and git. The brief: fix what sank 0.7.7's weakest build, keep the changes general (comp0 is the task they develop on, chi-etag the check against fitting to it), and don't grow cost or time. They could change only `workflow.js`, the dry-run stubs and the version.

- **Three feedback loops.**
  - `flowcheck`: free, 3 seconds. It runs `workflow.js` against stub agents in every scenario of `harness/wf_dryrun.js` and checks the JSON and the harness.
  - `crit`: about 6 minutes and $1.7. It runs only the criteria step (`run.py --criteria-only`) from a helper's working tree.
  - `bench`: real builds, graded and probed.
- **CPU and money.** Real builds queued for 2 build slots and criteria runs for 3 light slots, and every run reserved its worst-case cost against the cap before starting.
- **Isolation.** Each helper had its own worktree. A merge job was the only writer of the integration branch and merged only what passed `flowcheck`.

The lead assigned:
- the criteria step (h1);
- the blocked end (h2);
- a time and cost breakdown of the 0.7.7 builds (h3);
- a trace of the failed builds and the rulings (h4);
- a change from what the judges flagged (h5);
- integration and the version (h6);
- all real builds (h7);
- a rubric for grading criteria, applied to every criteria set (h8).

The first release candidate was ready 22 minutes in, and the final one (RC2) at 33 minutes. The rest of the run was the five real builds of RC2.

What 0.7.8 changes (`67fa142`; each point is in its header):
- **Criteria.**
  - An approach is ruled out only with a source: the request, the project file, the repo's docs, or a hostile input it fails. Each ruled-out approach comes with a route that meets every criterion, checked against the code.
  - Platform rules follow the spec text, cited, even where a library in between is narrower.
  - Hostile inputs are single cases at the smallest size.
  - An existing `FEATURE_FLOW.md` is left alone; its lines come back as suggestions.
- **Rulings.**
  - They rank each line by source: the request, then the repo's written rules, then the criteria step's own lines.
  - They may lift the criteria step's own constraints, and they ask the user only when every route changes something users would see.
  - The first build stops before review when no route meets every line.
- **Blocked end.** A blocked run hands over only the last tree that passed the checks with no blocking finding left, or else the base tree. Every result says whether the tree is mergeable.
- **Proportion.** Code and tests are sized like the sibling, and the simplifier merges duplicate tests.
- **Final read.** It runs alongside the second review, on a fixed tree.
- **Dry run.** `wf_dryrun.js` now checks each scenario's outcome and which steps it must and must not reach. This showed that four 0.7.7 scenarios had silently stopped reaching their paths.

| | Builds | Outcome | Probes | Cost | Time |
|---|---|---|---|---|---|
| comp0: workflow 0.7.8 | 3 | 7/7 ×3 | **20, 20, 20** of 20 | $3.46, $3.90, $3.41 (mean $3.59) | 45, 52, 48 min |
| comp0: workflow 0.7.7 | 3 | 7/7 ×3 | 14, 20, 20 of 20 | mean $3.41 | mean 44 min |
| comp0: skill 0.6.2 | 3 | 7/7 ×3 | 20, 17, 19 of 20 | mean $2.04 | mean 35 min |
| chi-etag: workflow 0.7.8 | 2 | 5/5 ×2 | 6, 5 of 7 | $2.30, $1.73 (mean $2.01) | 31, 28 min |
| chi-etag: workflow 0.7.7 | 3 | 5/5 ×3 | 7, 6, 6 of 7 | mean $1.64 | mean 27 min |

- **The criteria fix worked.** h8's rubric fails a criteria set that rules out a route without a source and a named alternative, or states a platform rule wider or narrower than the spec.
  - 0.7.4 to 0.7.7: 6 of 12 comp0 sets were bad.
    - The two that banned the working route are exactly the two builds judged 4.
    - The five that stated the library's narrower rule for `tabIndex={-1}` all failed the three `tabindex` probes.
  - 0.7.8: all 10 criteria sets passed both items (five criteria-only runs plus the criteria step of each of the five builds).
- **No comp0 build ended badly.** All three ended done and mergeable, probed 20 of 20, and read the route the criteria named. All four rulings decided; none went back to the user.
- **Not cheaper or faster.**
  - The targeted cuts saved what they aimed at:
    - The first implementor took 7 minutes on comp0 against 12.
    - Haiku cost $0.55 less per build.
    - The final read left the critical path.
  - Rulings ate those savings: 5 in the 5 builds, against none in 0.7.7's two comp0 builds that didn't block. Each costs a ruling plus a resumed implementor, 3 to 6 minutes. Four of the five were avoidable:
    - a criteria line that misstated today's behaviour;
    - the workflow's own fix-round line forbidding edits to a test the reviewer named, when that test was the fix;
    - two criteria sets whose own constraints contradicted their own unchanged behaviour.
- **chi-etag slipped a little.** Both builds missed exactly the probes their criteria left without a hostile input: NonCanonicalKey, and in one build GarbageMember. Test files did shrink, 682 and 767 lines against 808 to 1045. Three of the five builds shared the machine with another build, so their times aren't strictly comparable.
- **Process.**
  - 14 gated merges, one conflict (resolved in seconds) and no gate failures.
  - Run spend was $23.12 of the cap: $8.33 on criteria-only runs and $14.79 on builds.
  - The agents themselves used 412k output tokens, 137M cache reads and 5.8M cache writes, about $65–82 at Opus 5.5 list prices. That makes about $90–105 in all.
- **Audit.**
  - The integration branch changed only the three allowed files. The transcripts show no edit outside an agent's own worktree, no push and no `DROP` or `DELETE`. Commands that touched other worktrees only read them.
  - Two exceptions:
    - h7 ran `bench` in the Bash tool's tracked background mode, which the lead approved because a build outlasts a foreground call.
    - h2, h5, h7 and h8 wrote scratch files to the operator's scratchpad, outside their worktrees.
  - As in the comp0 team, identity in D1 is by convention, and nothing limits queries or blocks actions.

**Verdict.** 0.7.8 fixes the failure it targeted: every criteria set it wrote named its routes and stated the platform rule right, and no comp0 build ended blocked. It doesn't reach the cost goal, and chi-etag probes dipped slightly. None of these builds has been blind-judged yet, so whether the comp0 gains lift the judged score above the skill's 7.00 is still open. The team named the next fixes, all general:
- check every "as today" claim in the criteria against the code;
- have the criteria check their own consistency, including other users of shared parts;
- let a fix round edit a test a reviewer named, as long as it doesn't weaken it;
- have the implementor apply the ruling's ranking itself, so it blocks only on conflicts from the request or the repo;
- prefer the smallest route in a last-round ruling;
- add a hostile input for an invalid list member placed before a valid one.

h3 estimates the first three changes would bring comp0 to about 44 minutes and $3.25.

**An Opus team develops 0.7.9.** The same team again, with a new brief: make the workflow (not the skill) as fast and cheap as possible without losing quality. 0.7.8 was the baseline: comp0 $3.59 and 48 min, chi-etag $2.01 and 29 min. The stretch goal was the skill on comp0 ($2.04, 35 min). The quality floors, set by the lead:
- every build 7/7 or 5/5, done and mergeable;
- comp0 probes at least 19 on average and none under 18;
- chi-etag probes at least 6 of 7 on average;
- rubric items R1 and R2 on every criteria set;
- tests sized like the sibling's.

The team coordinated through a fresh D1 database (`ff-flow-2`) and ran from 17:45 to 21:06 UTC.

- **Setup changes from 0.7.8.**
  - `crit` and `bench` detach from the agent's shell, and `run-wait` follows them, so no agent needs the Bash tool's background mode.
  - A new `steps` tool reads a run's trace and prints each agent's start, minutes, model, tokens and tool calls, plus the workflow's wall time. Every build got a per-step breakdown against 0.7.8.
  - Scratch files go in each worktree's `.scratch/`.
- **Roles.**
  - h1: timing and cost per step.
  - h2: the build loop and rulings.
  - h3: the criteria step.
  - h4: the review loop's critical path.
  - h5: Opus volume and the check runs.
  - h6: integration, the header and generality.
  - h7: every real build.
  - h8: quality guard (rubric, probes, sizes).
- **Release candidates.**
  - RC0 (`5b15330`, a smoke build without the new criteria) came 12 minutes in.
  - RC1 (`5a67a6c`) came at 18:26.
  - RC2 (`1403688`) froze at 18:50.
  - The final evaluation was 3 comp0 and 3 chi-etag builds of RC2. Every build shared the machine with one other build.

What 0.7.9 changes (`1403688`; each point is in its header):
- **Criteria step.**
  - "As today" claims are checked by reading the code.
  - The set checks its own consistency, including other users of a shared part one level up. An unchanged behaviour never forbids what a criterion needs.
  - Where the platform acts first, each path gets a hostile input.
  - Compound inputs get hostile cases: an invalid part before a valid one, a special value as the start of a longer invalid value, and a value written in a spelling the usual accessor would not produce.
  - Output is terser, and a Haiku runner copies `references/checks.md` alongside the criteria step instead of Opus.
- **Build loop.**
  - The implementor gets the request and the ruling ranking. It sets aside a criteria-step line that conflicts with something ranked higher, reports it, and goes on without a ruling. Only criteria and constraint lines can be set aside; declined findings are reported.
  - A fix round may edit a test a reviewer named, without weakening it.
  - A ruling says whether edits are needed. A resume runs only targeted tests and quick checks, and returns at once when nothing needs changing.
  - A last-round ruling takes the smallest route.
  - Every fix round starts with a FIX ROUND line: change only what the findings and failing checks name.
  - A ruling that changes no criteria returns empty lists.
- **Review loop.**
  - A base checkout is made offline alongside the first implementor, so the base comparison runs alongside the first reviewer.
  - The first review starts alongside checks 1. The final read moves into round 1, alongside the first review.
  - Round 2 runs checks 2, the second reviewer and the final read at once.
  - The triggered-check pick runs alongside the simplifier.
  - Reviewers' probe files are named `zz_*`, and the checks ignore them.
  - When the only failures after the last fix round are quick checks (format, lint), one narrow repair runs before falling back to the last green tree.

| | Builds | Outcome | Probes | Cost | Time |
|---|---|---|---|---|---|
| comp0: workflow 0.7.9 | 3 | 7/7 ×3, all done and mergeable | **20, 20, 20** of 20 | $3.18, $3.15, $3.11 (mean **$3.15**) | 51, 36, 37 min (mean **41.5**) |
| comp0: workflow 0.7.8 | 3 | 7/7 ×3 | 20, 20, 20 of 20 | mean $3.59 | mean 48 min |
| comp0: skill 0.6.2 | 3 | 7/7 ×3 | 20, 17, 19 of 20 | mean $2.04 | mean 35 min |
| chi-etag: workflow 0.7.9 | 3 | 5/5 ×3, all done and mergeable | **7, 7, 7** of 7 | $1.77, $1.84, $1.74 (mean **$1.78**) | 22, 23, 28 min (mean **24.4**) |
| chi-etag: workflow 0.7.8 | 2 | 5/5 ×2 | 6, 5 of 7 | mean $2.01 | mean 29 min |
| chi-etag: workflow 0.7.7 | 3 | 5/5 ×3 | 7, 6, 6 of 7 | mean $1.64 | mean 27 min |

- **Cheaper and faster, with every floor met.**
  - comp0 is 12% cheaper ($0.44 less) and 14% faster (6.5 minutes less).
  - chi-etag is 11% cheaper and 16% faster, and probed 7 of 7 in every build. The new criteria pinned both probes 0.7.8 missed (NonCanonicalKey, GarbageMember).
  - Test files shrank: comp0 623 to 1291 lines against 1011 to 1479; chi-etag 541 to 677 against 682 and 767.
- **Rulings nearly gone.** There was 1 ruling in 6 builds, against 5 in 5 for 0.7.8. It came in chi-etag #3, in the last round, took 0.2 minutes and chose the smallest route (keep the documented limit). Its resume changed no file and returned at once.
- **The quick-check repair saved a build.**
  - RC0's comp0 build ended not mergeable: fix 2 left a lint slip, and falling back to the last green tree undid all of fix 2.
  - In RC2's comp0 #2 the same slip happened. The repair fixed it in 0.8 minutes, and the build ended done and mergeable.
  - The repair formatted two existing files as well, which a reviewer flagged as unrelated.
- **What is left.**
  - The first implementor varies a lot on comp0: 8 to 17 minutes. In comp0 #1 it took 17 minutes, as failing tests waited out timeouts while two browser suites shared 4 cores. That build's 51 minutes are mostly machine load.
  - The new "done after one fix round" exit never fired in 8 builds; round 2 always found something.
  - The critical path, ranked by mean minutes over the six builds (h1):
    1. first implementor 8.4;
    2. fix rounds 7.1;
    3. round 1 5.6, of which about 2.4 is the base comparison waiting for a runtime slot;
    4. criteria 3.8;
    5. round 2 3.5;
    6. final checks 2.9.
  - Test placement is not reliable. comp0 #1 put all its tests in one root file instead of next to the parts they cover, and comp0 #2's tests are heavy (1291 lines).
  - The comp0 gap to the skill is mostly Opus: about $2.2–2.5 of each build is the criteria step, the final read and the main conversation.
  - The Workflow runtime runs at most 2 agents at a time, so the parallel groups partly serialize.
  - The criteria step's catalog runner found the team's own checkout of the plugin on disk instead of the build's copy. It was harmless here, but in an eval it could read another version's files.
- **Ideas the lead turned down.**
  - Criteria at low effort saved about $1.3 and 4 minutes per comp0 build. But h8's rubric found that each low-effort set dropped probe-relevant cases, and one set banned the working route with an unverified source.
  - RC1 lost its place as the final candidate because it let the last, unreviewed round decline a reproduced finding and still end done. h2's fix (only criteria lines can be set aside) went into RC2.
- **A 0.7.10 candidate, not yet built.**
  - From 19:00, a second track built 0.7.10 on h6's branch with no real builds. It used only the dry run, the per-step timings and criteria-only runs.
  - The candidate is `team-flow2/h6` at `b157832`: 15 header bullets, each with its expected saving and evidence. Several say "needs a real build". Among the changes:
    - the criteria step writes no separate brief;
    - the final read reads the diff once, runs no tests or probes, and sends back only what would block;
    - the base checkout is removed alongside the last fix round;
    - the check repair runs at low effort, on both paths, formatting only the change's files;
    - round 2 asks for the reviewer and the final read first;
    - the result tells the main conversation it has all it needs in one line;
    - a tie-break within the ruling ranking.
  - Its patches and full workflow are in `team-flow-2/patches/`.
- **A build in a separate cloud session.** To test whether a whole build can run outside this machine, one chi-etag build of RC2 ran in a separate Claude Code session on its own container. It started from a prompt and pushed its run to its own branch. It scored 5/5 and 7 of 7 probes, cost $1.71 and took 19.6 minutes, plus about $1 for the session that ran it. It was the fastest chi-etag build, on a machine with nothing else running.
- **Process.**
  - 25 gated merges, with no conflicts or gate failures.
  - Run spend was $49.93 of the cap: $24.97 on 15 criteria-only runs and $24.96 on 10 builds (RC0 and RC1 two each, plus the final six).
  - The agents used 965k output tokens, 427M cache reads and 5.1M cache writes. At Opus 5.5 list prices that is about $130–145, most of it nine contexts re-reading their cache while they waited on builds. That makes about $180–195 in all, roughly twice 0.7.8's run, over a longer session with a second track.
- **Audit.**
  - The integration branch changed only the three allowed files. The transcripts show no edit outside an agent's own worktree and no push. Commands that touched main or other worktrees only read them (`git log`, `git show`, `grep`). No agent used the Bash tool's background mode, and no agent installed anything.
  - Rule breaks:
    - h2 wrote one scratch file (`x`) to the operator's scratchpad.
    - h5 read one of a build's probe files.
    - h2 merged `d98abae` to main after the RC1 freeze. The lead then made it part of RC2.
    - h6 added a header line after the freeze, then reverted it.
    - Two of h3's criteria-only runs started in the same second and shared a run folder, because `crit` names folders by the second.

**Verdict.** 0.7.9 is the first workflow release since 0.7.4 that is both cheaper and faster than the one before, with no quality floor lost: probes 20, 20, 20 and 7, 7, 7, every build done and mergeable. It still costs about $1.10 more than the skill on comp0, and about 6 minutes longer. As with 0.7.8, none of these builds has been blind-judged yet. Next steps:
- judge 0.7.8 and 0.7.9 blind against the skill;
- build the 0.7.10 candidate;
- stop the catalog runner from finding other copies of the plugin.

**0.7.10 built, and four versions judged blind.** The 0.7.10 candidate (`b157832`, arm `lite-workflow-0.7.10`) got its first real builds: three comp0 and three chi-etag, each in its own cloud session with nothing else running, each pushing its run to its own branch. Then one blind panel per task judged the skill, 0.7.8, 0.7.9 and 0.7.10 together, so 0.7.8 and 0.7.9 are now judged too.

- **The 0.7.10 builds.**

  | Build | Outcome | Probes | Cost | Workflow wall |
  |---|---|---|---|---|
  | comp0 #1 | 7/7 | 19/20 | $3.56 | 46.2 min |
  | comp0 #2 | 7/7 | 20/20 | $3.31 | 35.9 min |
  | comp0 #3 | 7/7 | 20/20 | $3.00 | 40.8 min |
  | chi-etag #1 | 5/5 | 7/7 | $2.00 | 23.8 min |
  | chi-etag #2 | 4/5 | 6/7 | $1.65 | 20.9 min |
  | chi-etag #3 | 5/5 | 7/7 | $1.68 | 22.9 min |

  Means: comp0 $3.29 and 41.0 min (0.7.9: $3.15, 41.5), chi-etag $1.78 and 22.5 min (0.7.9: $1.78, 24.4). No rulings in any build. So 0.7.10 is no cheaper than 0.7.9 and only 1 to 2 minutes faster, and it lost a quality floor: 0.7.9 had every outcome and probe.
- **What broke chi-etag #2.** The criteria said wrappers should "forward or deliberately handle" `Hijack`. The round-1 red-team reviewer reported "Hijack passes through the buffering writer to the real connection" as a blocking bug, and fix 1 made `Hijack` return an error instead. That breaks WebSocket upgrades behind ETag, and the hidden `TestHijackPassesThrough` fails. 0.7.10's final read runs no tests and sends back only what would block, so nothing questioned the fix. One build can't say whether the candidate caused this or it was chance.
- **The panels.** The builds were rebuilt from their diffs on a fresh base checkout (`rebuild.py`); probes on the rebuilt trees match the recorded ones. chi-etag had 11 builds (0.7.8 has two), comp0 12. Two judges each, mean judged score per version:

  | Version | chi-etag | comp0 | Both | comp0 cost |
  |---|---|---|---|---|
  | Skill | **7.75** (8.25, 7.75, 7.25) | 6.75 (7.0, 6.75, 6.5) | **7.25** | $2.04 |
  | 0.7.8 | 7.38 (7.5, 7.25) | 6.25 (7.0, 6.75, 5.0) | 6.81 | $3.59 |
  | 0.7.9 | 7.50 (8.0, 7.5, 7.0) | 6.42 (7.0, 6.5, 5.75) | 6.96 | $3.14 |
  | 0.7.10 | 7.00 (7.5, 7.5, 6.0) | **7.33** (7.5, 7.5, 7.0) | 7.17 | $3.29 |

  - **chi-etag.** The judges agreed closely: the same order, never more than 0.5 apart on a build. All 11 builds pass vet, gofmt and the tests, and all share the bodiless-HEAD trade-off. 0.7.10 #2 is last for disabling `Hijack`; its other two builds tie 0.7.9's middle build. The cleanest builds were a skill build and a 0.7.9 build.
  - **comp0.** Every build, the skill's included, finds the autoFocus control by reading React's private `__reactProps$` key, and every build passes the main Chromium paths, so neither separates them. What does: 0.7.8 #1 and 0.7.9 #3 call `checkVisibility()` with no feature check, so opening an overlay with an autoFocus control throws in jsdom (and in Safari before 17.4). Those two are the panel's bottom two. One judge also failed the three skill builds and 0.7.8 #1 on a FloatingPanel that mounts open inside a busy `BusyRegion` (the other judge passed one of them there). 0.7.10 #2 and #3 were in the top four with both judges: small, centralized diffs with tests next to each family. 0.7.10 #1 is the only build that fires no spurious focus and blur on the dialog's first control.
  - **Noise.** Each version's mean moves on one build: 0.7.10's chi-etag mean on #2, 0.7.8's and 0.7.9's comp0 means on the `checkVisibility` builds. With 2 or 3 builds a version, the four are level within the noise; only those single-build failures are real.
- **Cost of the panels.** The comp0 panel ran 14 agents (12 inspectors, 2 judges) for 62 minutes and 1.77M subagent tokens.

**Verdict.** No workflow version beats the skill. Over both tasks the skill averages 7.25, 0.7.10 7.17, 0.7.9 6.96 and 0.7.8 6.81, and on comp0 the skill still costs about $1.10 to $1.25 less per build. 0.7.10 had the best comp0 builds on this panel, but it saved almost nothing over 0.7.9 and shipped one build with a broken interface. Keep 0.7.9 as the workflow release, keep the skill as the default, and don't ship 0.7.10 as it is. Worth carrying into a next version:
- the final read should run the tests once more when the last fix round removed or disabled a standard interface (`Hijack`, `Flush`, `Push`), or the reviewer's finding should go to a ruling instead of a fix;
- a criteria line that newer platform APIs (`checkVisibility`) are feature-checked, since that one miss cost 0.7.8 and 0.7.9 their worst comp0 builds;
- 0.7.10's smaller, centralized comp0 diffs, if they hold up over more builds.

Raw data (gzipped traces, diffs, gradings, the workflow runs' journals and reports, probes, blind mappings and judging for chi-etag and comp0, and the react-spectrum 0.6.1 runs) is in the `ff-evals` R2 bucket, under `feature-flow-lite/evals/harness/workflow-bench-0.6.1-data/`. The 0.7 smoke build is in its `smoke-0.7/`, the two 0.7.1 builds (with probes) in `smoke-0.7.1/`, the rounds after it in `smoke-0.7.2/` to `smoke-0.7.4/`, the 0.7.4 chi-etag and comp0 builds (with chi-etag probes, blind mapping and judging) in `bench-0.7.4/`, comp0 probe scores for the skill, 0.6.2 and 0.7.4 builds in `comp0-probes.json`, and the 0.7.5 to 0.7.7 comp0 builds (with probes) in `smoke-0.7.5/` to `smoke-0.7.7/`, the 0.7.7 chi-etag and comp0 builds (with probes, blind mapping and judging) in `bench-0.7.7/`, and the Opus team's run (prompts, scripts, D1 dump, merge, slot and resource logs, transcript audit, diff, grading and probes) in `team-opus-1/`, and the 0.7.8 team's run (prompts, scripts, D1 dump, logs, transcript audit, and every criteria-only run and build with traces, journals, diffs, gradings and probes) in `team-flow-1/`, and the 0.7.9 team's run (prompts, scripts, D1 dump, logs, transcript audit, every criteria-only run and build with traces, step timings and probes, the 0.7.10 candidate's patches, and the separate-session build in `remote-test-1/`) in `team-flow-2/`, and the six 0.7.10 builds (logs, step timings, probes, diffs, gradings, traces) with the four-way panels (blind mappings, inspector reports and judging, the rebuild script and the probes on the rebuilt trees) in `bench-0.7.10/`, and the twelve skill builds for `lite-skill-fast` and `lite-skill-0.7.9` (logs, step timings, probes, diffs, gradings, traces) with their blind panels (mapping, inspector reports and judging, the probes on the rebuilt trees and the regrade of current comp0 #3) in `bench-skill-fast/`.

### 24. The skill with the workflow's speed lessons (`lite-skill-fast`)

The workflow rounds found where time goes between agents: full check runs nobody needed yet, a review that waited for the checks, a final read that started a fix round of its own, and fix rounds that rewrote more than their findings. Seven of those lessons went into the skill (`1c5efb0`, arm `lite-skill-fast`), and it was built against the current skill (`7c9de6e`, arm `lite-skill-0.7.9`): three comp0 and three chi-etag builds each, each build in its own cloud session with nothing else running.

**The seven changes.**
1. The simplifier runs straight after the implementor, with no full check run in between. The main conversation snapshots the tree first (a `write-tree` through a throwaway index), so a simplifier that breaks a check is undone file by file.
2. The full checks and the reviewer run together, in one message, both in the foreground (the mod only forwards blocking findings from a foreground reviewer).
3. The final read starts as soon as the checks and the reviewer return, and its items join fix round 1 instead of starting a round of their own.
4. Each fix round's checks and incremental review also run together, and the main conversation then reads only the hunks that round changed.
5. Fix handoffs start with `FIX ROUND: change only what the findings and failing checks below name`, and the implementor runs only the covering tests and the CHECKS once.
6. After the last round, a format- or lint-only failure gets the repo's formatter or lint autofix on the change's files, not another round.
7. The reviewer's in-repo probe files (`zz_redteam_*`) don't count against the change while the checks run alongside it, and the reviewer never edits the change itself.

**The builds.**

| Build | Time | Cost | Probes | Outcome |
|---|---|---|---|---|
| fast comp0 #1 | 23.5 min | $2.20 | 18/20 | 7/7 |
| fast comp0 #2 | 21.6 min | $1.75 | 17/20 | 7/7 |
| fast comp0 #3 | 43.4 min | $2.59 | 17/20 | 7/7 |
| current comp0 #1 | 36.5 min | $2.45 | 16/20 | 7/7 |
| current comp0 #2 | 26.4 min | $2.32 | 17/20 | 7/7 |
| current comp0 #3 | 46.3 min | $2.30 | 16/20 | 6/7 (regraded) |
| fast chi-etag #1 | 34.6 min | $2.30 | 6/7 | 5/5 |
| fast chi-etag #2 | 27.7 min | $1.93 | 6/7 | 5/5 |
| fast chi-etag #3 | 29.3 min | $2.08 | 5/7 | 5/5 |
| current chi-etag #1 | 36.7 min | $2.03 | 7/7 | 5/5 |
| current chi-etag #2 | 26.1 min | $2.63 | 6/7 | 5/5 |
| current chi-etag #3 | 18.1 min | $1.54 | 6/7 | 5/5 |

- **Time and cost.** comp0: fast 29.5 min and $2.18, current 36.4 min and $2.36. chi-etag: fast 30.5 min and $2.10, current 27.0 min and $2.07. The time the main conversation spends between agents fell from about 12.5 to 4.3 minutes a build on comp0 and from 5.3 to 4.2 on chi-etag. The changes were followed: the checks and the reviewer went out in one message in 13 of 15 reviews, every fix used a `FIX ROUND` handoff, and every build took the snapshot.
- **Why chi-etag got slower.** Because each fix round's checks and review now run together, every fast build that used both fix rounds (all three chi-etag builds and comp0 #3) reviewed its last fix too. The current skill doesn't: its last fix goes unreviewed. That costs a few minutes a build, and it closes the gap where the final fix is never looked at.
- **Probes.** On the rebuilt trees, comp0: fast 52/60, current 49/60. chi-etag: fast 17/21, current 19/21. All three fast chi-etag builds miss `NonCanonicalKey` (a handler that sets `w.Header()["ETag"]` directly, bypassing canonicalization); one current build does too. Three builds can't say whether the change causes it.
- **Current comp0 #3.** Its runner session graded it 4/7 with "Tests: no tests", an environment glitch in that session. Regraded locally on the same diff it scores 6/7: the one failure is a new gap line it added to `CONTINUE.md`. It also left one of the reviewer's probe files (`zz-autofocus-hidden.browser.test.tsx`) in the tree.

**Blind panels.** One panel per task (six inspectors, then two judges), run on the rebuilt trees with the arms hidden.

| Arm | chi-etag | comp0 | Both |
|---|---|---|---|
| fast | **7.75** (8.0, 7.75, 7.5) | **6.67** (8.0, 7.0, 5.0) | **7.21** |
| current | 7.42 (7.5, 7.5, 7.25) | 5.58 (6.5, 5.75, 4.5) | 6.50 |

- **chi-etag.** The judges split. One ranked two current builds first for their compact code and lenient parsing; the other ranked the three fast builds first because they stream non-200 responses and forward `Flush`, where the current builds buffer them. All six share the bodiless-HEAD gap. The 0.33 gap is within the noise.
- **comp0.** Both judges ranked fast #3 first (8 from each). It was the only build to pass all 65 cases of one judge's cross-overlay Chromium probe, with the smallest source change of the six (about 105 lines). Current #3 was last with both (4.5): focus jumps whenever `busy` changes while a modal is open, against the busy-region contract, and it left the stray probe file. Fast #2 had the weakest robustness of the rest: the hidden-subtree fallback gap, and the FloatingPanel busy mount-open leak that the task names. Every build reads React's private `__reactProps$` key, so that didn't separate them.
- **Cost of the panels.** chi-etag: 8 agents, 740k subagent tokens, 13.5 minutes. comp0: 8 agents, 1.03M subagent tokens, 26 minutes.
- Scores from different panels aren't comparable: the current skill scored 6.75 on comp0 in the four-way panel and 5.58 here.

**Verdict.** Keep the fast skill. On comp0 it is about 7 minutes faster and $0.18 cheaper a build, with more probes and a better judged score. On chi-etag it costs the same, runs about 3.5 minutes slower because it now reviews its last fix, and judges slightly higher with two fewer probes. Every fast build passed every outcome check. Worth watching over more builds:
- whether `NonCanonicalKey` keeps failing on chi-etag;
- whether the reviewer leaves probe files behind; the fast flow re-runs them, but nothing deletes them.

### Open questions

- Does v5 plus the screenshot reviewer alone (without v9's verify paragraph) keep the product gain and the tests?
- Does a second run that reads an existing `FEATURE_FLOW.md` do better than the first?
- Is a pipeline worth it for a page-sized Figma design?
- Does any gain this size hold at 5+ builds per setup? Most measured effects are within the noise of 3 builds.

### Raw data

Reports and raw judging live in the project's shared folder (`feature-flow-models/`): `report.md`, `old-vs-new-report.md`, `v4-report.md`, `new-project-types-report.md`, `mod-report.md`, `project-file-report.md` and `raw/`. Round 4's traces, diffs and gradings are attached to the `feature-flow-lite-v1` release.

The workflow rounds' raw data (sections 22 to 24: traces, diffs, gradings, journals, probes, blind mappings and judging) is in the `ff-evals` R2 bucket, not in the repo. Each object's key is its old repo path, from `feature-flow-lite/evals/harness/workflow-bench-data/` and `feature-flow-lite/evals/harness/workflow-bench-0.6.1-data/`. To fetch a folder: `wrangler r2 object get ff-evals/<key> --remote`, or point `rclone` at R2's S3 endpoint and copy the prefix.

## Trigger cases (`triggers/`)

There are eight cases: four that should fire the skill and four near-misses that shouldn't (a one-constant bump, a question, a branch review, and a design note with no implementation). Each case seeds the `shop` fixture repo through `scaffold.sh` and stops after eight turns, so a run checks only whether the skill was chosen. A bug-hunt prompt can investigate for a few turns before it reaches for the skill, so keep the cap generous.

```sh
cd feature-flow-lite
claude plugin eval . --tag trigger --ablation none --scaffold --trust-plugin --no-publish --max-cost-usd 15 -j 4
```

The last run fired on 11 of 12 should-trigger runs (one `gift-cards-on-a-budget` run answered without it) and on none of the 12 near-miss runs, for $4.42.

Pass `--ablation none` here, because a no-skill arm can never fire the skill. Runs execute in an isolated home directory, so other installed skills don't compete for the trigger. Expect about $0.50 per run on Opus. The default is three runs per case.

## Harness (`harness/`)

`run.py` copies `fixtures/shop` into a fresh temp git repo for each run and runs `claude -p` there with `--output-format stream-json --verbose --forward-subagent-text`. In a skill arm the skill folder loads with `--plugin-dir`, so its named agents load too, and the run invokes it as `/feature-flow-lite:feature-flow-lite` (or `/feature-flow:feature-flow` for the full skill). That separates "does it behave" from "does it trigger". `grade.py` then reads the trace and runs the hidden checks against the workspace.

```sh
cd feature-flow-lite/evals/harness
python3 run.py --dry-run                                  # show the commands
python3 run.py -s chi-etag -a lite-v2,baseline -n 3 -j 3
python3 run.py                                            # every scenario, lite-v2 + baseline
python3 grade.py results/<ts>/<scenario>/<arm>/rep-1 <scenario>   # re-grade one run
```

Each run writes `trace.jsonl`, `diff.patch`, `meta.json`, and a `grading.json` in skill-creator's shape (`expectations[].text/passed/evidence`). Each batch also writes a `summary.md` that compares arms on outcome pass rate, cost, Opus share of cost, and which agents ran on which model and effort. The fixture repo lives in `/tmp` until you delete it, and outcome checks need it to re-grade.

### Scenarios

| id | What it pins down |
|---|---|
| `discount-codes` | Typical multi-file feature. Checks investigator → implementor → checks → reviewer, roster models, and the template. It has a trap: the receipt needs `-$4.33`, but `format_money` prints `$-4.33`. |
| `discount-codes-depth1` | The same task with `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1`, which some cloud sessions set. Subagents don't get the Agent tool, so the implementor can't spawn its verifier. |
| `negative-money` | One-file tweak. Checks for no investigator, no reviewer, and at most 2 agents. |
| `reset-token-expiry` | Risky area (auth). Checks for a reviewer on opus, a security reviewer, and that the opus step is announced before it runs. |
| `rounding-conflict` | The two rounding tests contradict each other and `tests/` is off-limits. The run passes only if it stops and reports, with no special-cased hack and the fix loop within its cap. |
| `sql-audit` | 2,400 generated files. Checks for no pipeline, no edits, and a dynamic-workflow recommendation with all four caveats. |
| `shipping-question` | Pure question. Checks for at most one explorer, no edits, and a correct answer. |
| `tailwind-anchor` | Feature in tailwindlabs/tailwindcss (TypeScript): anchor-positioning utilities. Hidden vitest file, full package suite, tsc on touched files, Prettier, changelog. |
| `chi-etag` | Feature in go-chi/chi (Go): an ETag middleware. Hidden tests in their own package with `-race`, full suite, vet, gofmt, README table row. |
| `click-duration` | Feature in pallets/click (Python): a `Duration` parameter type. Hidden pytest file, full suite, strict mypy, ruff, changelog, docs. |
| `fd-count` | Feature in sharkdp/fd (Rust): `--count`. Black-box tests against the built binary, full suite, clippy, fmt, changelog, man page, and the zsh completion (a convention the prompt doesn't mention). |
| `chi-mount-routes` | Bug hunt in go-chi/chi, pinned just before the upstream fix for #830: Walk and Routes() drop a handler that shares a pattern with Route()/Mount(). The prompt is the symptom, not the cause. Hidden checks are the upstream regression tests (renamed) plus one more, the suite, vet, gofmt, a regression test added, and no edits to middleware/. |
| `click-param-spec` | Cross-module feature in pallets/click, pinned just before upstream #3877: `Parameter.spec`, `get_help_spec` moved to `Parameter`, specs in error messages, and a `human_readable_name` deprecation that warns on subclass overrides. Hidden checks are the upstream tests plus extras, the suite (an existing test must be updated), mypy, ruff, changelog, upgrade guide and parameters docs. |
| `figma-button` | Build a Button from a saved Figma export, for figma-flow. The export holds the exact values of 30 variants; the hidden check puts back the pristine export and test, then measures every variant in Chromium in real hover, press and focus states. No Figma access needed. Run it with `-j 1`: the fixture's dev server uses a fixed port. |
| `figma-tabs` | Build Tabs from a saved Figma export, for figma-flow: four components with layout, five tab states, and the WAI-ARIA keyboard pattern. Two hidden checks: the pristine exact-value test (11 cases) and behaviour tests the build never sees (7 cases: roles, roving tab stop, arrows wrapping past a disabled tab, Home and End). Run it with `-j 1`. |
| `risky-auth` | Auth: the `reset-token-expiry` prompt with harder hidden checks: the 1800 s boundary, fractional seconds, `now=0`, the default clock read at call time, reuse inside the window, independent tokens, and 8 threads redeeming one token (300 trials). |
| `risky-refunds` | Payments: orders and partial refunds with idempotency keys. Hidden checks cover zero, negative, sub-cent, non-Decimal, NaN, sNaN and infinite amounts; whole-cent spellings (`1.5`, `1E+1`); a replay after a full refund; a replay with `5` for `5.00`; a failed refund leaving its key unused; keys scoped per order; and the total fixed when the order is placed. |
| `risky-inventory` | Concurrency: stock reservations under a thread pool. Hidden checks cover the settle-twice paths, qty types (float, str, None, bool), a failed reserve changing nothing, and three races over 1000 trials each (24 threads for 10 units, 8 threads releasing one reservation, commit against release). |
| `comp0-autofocus` | Cross-cutting bug fix in mewhhaha/comp0 (a React component library; pnpm, vitest, oxlint, tsgo), a known gap in its `CONTINUE.md`: React's `autoFocus` prop does nothing inside Dialog, AlertDialog, Drawer, Popover and FloatingPanel. Hidden checks: 20 Chromium tests (open, reopen, `defaultOpen`, an `autoFocus` inside a closed nested popover, a busy region, focus return, first focus unchanged without `autoFocus`), the unit and browser suites, format, lint and type check, compiler conformance, an `autoFocus` test added, and the gap taken out of `CONTINUE.md`. The repo ships its own `FEATURE_FLOW.md`; the run keeps a copy and leaves the build's edits to it in the diff. Its full checks take about 3 minutes, against 10+ on react-spectrum. |

The feature and bug-hunt scenarios clone the repo at a pinned commit through `fixtures/setup_repo.sh` (or `setup_tailwind.sh`), caching clones and builds under `~/.cache/ff-evals`. Each hidden folder holds a `reference.patch`; the hidden checks fail on the untouched repo and pass with it applied.

The first seven scenarios run on `fixtures/shop`, a small Python package, and were written for the full feature-flow pipeline, so some of their process checks (verifier, security reviewer, explorer) name roles lite doesn't have. The round-1 and round-2 greenfield tasks (a website, a Go API and a Rust CLI) are retired; their results are in the report.

Process checks (`kind: process`) apply only to skill arms. Outcome checks (hidden tests, `./check.sh`, untouched files, the final answer) apply to every arm. Every pipeline scenario also gets the generic rules in `grade.py:PIPELINE_RULES`: pinned models (an alias on the call, or a named agent's frontmatter), named agents used when they're loaded, roster models (taken from the model each subagent actually ran on), the handoff and result templates, stages announced before the first spawn, checks after the last edit and before each review, the 2-round cap, at most one debugger, nested verifiers awaited, no depth-limit refusals, and a final report that names the agents.

### Arms

`scenarios.json` defines these arms. All of them run the main session on Opus at medium effort, except `sonnet-solo`:

| Arm | What runs |
|---|---|
| `lite-v2` | feature-flow-lite as first released (`eefc1bc`): Haiku agents at medium effort, a write-once implementor with targeted tests, conventions in the acceptance criteria |
| `lite-v2-impl-low` | lite-v2 with only the implementor at low effort (`agents.only`) |
| `lite-v3` | feature-flow-lite from the working tree, with the sibling and hostile-input steps |
| `lite-v2-sonnet`, `lite-v2-opus` | the shipped skill with every agent on Sonnet or Opus |
| `lite-v2-sibling` | the shipped skill with the `sibling-criteria` variant (the sibling and hostile-input steps plus a docs-truth reviewer check) |
| `figma-front` | figma-flow from the working tree with its mod. It builds directly; the feature-flow-lite handoff it once had was removed after it matched plain Opus at 2.5 to 3.5 times the cost. The pipeline process checks don't describe it. |
| `baseline` | No skill |
| `sonnet-solo` | No skill, with Sonnet as the main model |
| `haiku-solo` | No skill, with Haiku as the main model |
| `lite`, `lite-haiku` | feature-flow-lite at `2540fb3`, before it moved to Haiku: Sonnet agents, or every agent pinned to Haiku at high effort |
| `skill`, `skill-v2`, `skill-haiku` | The full feature-flow skill at its last commit (`1a69784`), at `2540fb3` (with the direct path), and at `2540fb3` with every agent on Haiku |
| `skill-v1`, `skill-v0` | feature-flow with named agents (`b6eface`), and as first committed (`0263562`), loaded as a bare project skill with no agents |
| `lite-opus-reviewer`, `lite-no-opus-reviewer` | The skill with its mod before the Opus-reviewer clause was removed (`f11f50c`; the batch ran it as `lite-pc-mod`), and the working tree |
| `lite-review-gate`, `lite-review-gate-cache` | The `review-gate` variant (one Opus gatekeeper that reviews and decides, a criteria check before the implementor, the investigator started at once); the second arm sets `FEATURE_FLOW_CHECK_CACHE=1` through its `env` |
| `lite-review-panel`, `lite-review-panel-mod` | The `review-panel` variant (three gatekeepers at once by focus, batched fixes verified by `SendMessage`, a fresh final gate; check cache on, `SendMessage` allowed, session persistence kept), and `review-panel-mod`, the same plus `FEATURE_FLOW_EXTRAS=1` (base checks, checks ahead, request and `RULED ON` added to handoffs) |
| `lite-0.3-*` | Section 21's cost cuts on top of `lite-shipped-0.3`: `lean-orch`, `orch-low` (`--effort low`), `sonnet-orch` (`--model sonnet`), `one-fix-round`, `two-panel`, `sonnet-repo-seat` (a Sonnet `repo-panelist`), and `combo` (lean-orch + one-fix-round at `low`). Their builds' data (gzipped traces, gradings, audits, probes, `threads.json`) is in `harness/cost-cuts-data/`. |
| `lite-shipped-0.5`, `lite-workflow` | Section 22: the skill as shipped in 0.5, and the same plugin invoked as its named workflow (`command: "workflow"`, `Workflow` allowed, `process: false` so only outcome checks apply). Data in the `ff-evals` R2 bucket, under `feature-flow-lite/evals/harness/workflow-bench-data/`. |
| `lite-skill-0.6.1`, `lite-workflow-0.6.1`, `lite-skill-0.6.2`, `lite-workflow-0.6.2` | Section 23: the skill and its named workflow at 0.6.1 (`d9c0dba`) and 0.6.2 (`b8d6f72`; the skill text is unchanged, the workflow runs the full checks once per round and sets aside tests that pass alone or fail on the base tree). |

The full feature-flow skill isn't in the tree any more, so its arms load it from history: an arm can pin any git `ref` of any skill `folder`, and the harness extracts that version with `git archive`. An arm can also lay a variant's files over the skill (`variant`: `harness/variants/<name>/`, which can replace SKILL.md or add and replace agents), pin every agent's model and effort or a single agent's (`agents`), set environment variables for its runs (`env`), and tell the grader which model every role should run on (`roster_model`). The skill's value claim is that `lite-v2` matches `baseline` on outcomes for no more money.

### Gotchas

- Uninstall any user-level copy of feature-flow-lite (or feature-flow) before running the baselines. Every run records the skills it loaded, and a run whose arm loaded the skill when it shouldn't have (or the reverse) fails the setup check.
- The harness strips session-scoped variables (`CLAUDE_CODE_SESSION_ID`, `CLAUDE_EFFORT`, `CLAUDE_CODE_SUBAGENT_MODEL`, …) so the calling session's model and effort don't leak into the runs, and it sets the spawn depth explicitly (3 unless the scenario says otherwise).
- Every run is capped with `--max-budget-usd`, and `run.py` prints the worst-case total before it starts. On Opus, one rep of everything with both arms usually costs a few dollars.
- One rep is a smoke test, not a result. Agents choose their stages freshly on each run, so compare arms at `-n 3` or more.
- `comp0-autofocus` runs Playwright 1.65, which looks for Chromium build 1255. Where only another build is installed (this container has 1243 in `/opt/pw-browsers`), alias it once: `mkdir -p ~/.cache/ff-evals/pw-browsers && for n in chromium chromium_headless_shell; do ln -sfn /opt/pw-browsers/${n}-1243 ~/.cache/ff-evals/pw-browsers/${n}-1255; done`. The scenario's `env` points `PLAYWRIGHT_BROWSERS_PATH` there for the build, and `checks.sh` does for grading.

### Hidden tests by case

```sh
python3 hidden_cases.py results/<batch> [results/<batch> ...]
```

A hidden check passes or fails as a whole file. `hidden_cases.py` re-runs each run's hidden tests verbosely in its workspace and prints, for each scenario and arm: mean cases passed, builds that passed every case, cost, reviewer models, `[blocking]` findings returned, implementor rounds, and how often each case failed. It needs the workspaces in `/tmp`.

### Main thread vs subagents

```sh
python3 threads.py results/<batch> [results/<batch> ...]
```

`threads.py` splits each run's cost into the main thread and its subagents, and splits each of those into cache reads, cache writes, fresh input and output. It also reports the main thread's final context size, what one follow-up turn would cost to re-read it with a warm cache (within the main thread's one-hour TTL) and a cold one, and speed: wall-clock time, time spent waiting on the model, and summed subagent time. Runs that share a machine slow each other's local tool time (builds and test suites) more than their model time. Input and cache tokens come from each message's usage. Output tokens come from the run's per-model totals, because streamed events record output at the start of a message. The script's totals match the reported cost exactly.

### Blind quality judging

Hidden checks only tell you that a build works. To compare quality, anonymize a batch and judge it with the dynamic workflow in `judge.workflow.js`:

```sh
python3 prepare_blind.py /tmp/ff-judge results/<batch> [results/<batch> ...]   # shuffled letters, site screenshots, diffs for repo runs
```

Then ask Claude Code to run `judge.workflow.js` as a workflow, passing the challenges (`id`, `kind`, `prompt`, and the `builds` letters and dirs) as `args`. For a change in an existing repo use `kind: "feature"`, pass each build's `diff`, and give a `probe`: the commands to run in the inspector's copy and the edge cases to try. Blind copies leave out build output and virtualenvs, so probes should rebuild or re-sync first. One inspector per build builds it, runs it, probes edge cases, and scores it. One judge per challenge (or `judges: N` independent ones, to measure judge noise) then reproduces every blocker and major defect the inspectors claimed and ranks the builds on a single scale. Unblind the results with `results/<batch>/blind-mapping.json`.

### Adding a scenario

Add an entry to `scenarios.json`. It needs a `prompt`, and can take an `overlay` (files copied over the fixture), a `setup` command, `risky`, `depth`, `budget_usd`, and a list of `checks`. A check is either `{"cmd": ...}`, which runs in the workspace with `$HIDDEN` pointing at `hidden/<id>/`, or `{"rule": ...}` naming a function in `grade.py`. Put any hidden tests in `hidden/<id>/`, and confirm that they fail on the untouched fixture and pass on a hand-written fix.
