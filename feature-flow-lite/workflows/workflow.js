export const meta = {
  name: 'workflow',
  description: 'feature-flow-lite as code: Opus criteria, Haiku map, Haiku build (optionally several side by side), simplify, red-team and base-behavior review, at most two fix rounds',
  whenToUse:
    'A feature, a small project or a multi-file bug fix, when you want the feature-flow-lite pipeline run as a fixed script instead of by the main conversation. Pass the request as args: a string, or { request, pluginRoot, mode, setup, candidates }.',
  phases: [
    { title: 'Criteria', detail: 'project file, acceptance criteria, sibling, hostile inputs, files with what later steps need to know' },
    { title: 'Investigate', detail: 'investigator (haiku): files, callers and conventions for the build' },
    { title: 'Build', detail: 'implementors (haiku), tests first; with candidates > 1, side by side in separate checkouts and the best passing one is kept' },
    { title: 'Simplify', detail: 'simplifier (haiku), then the first check run; its edits are undone if the checks fail' },
    { title: 'Review', detail: 'red-team reviewer and a base-behavior comparison (haiku); blocking findings back to the implementor; a blocked end keeps only a clean tree or the base' },
    { title: 'Final read', detail: 'the whole diff against the sibling and hostile inputs, alongside the first review when there is a base checkout' },
  ],
}

// The same flow as SKILL.md, with the parts the mod enforces done by the
// script instead: every implementor and reviewer handoff is built here from one
// ACCEPTANCE CRITERIA and one TRIGGERED CHECKS block, the reviewer's [blocking]
// findings go to the implementor in its own words, a [minor] finding that says a
// test can't fail is treated as [blocking], and a fix round is any implementor
// call after the first, two at most,
// and the review loop leaves the last one for the final read. When the implementor stops on criteria that
// contradict each other or leave no route, an Opus ruling decides and the same round resumes with
// it; two rulings at most. The full checks run once per round as their own step,
// so the implementor runs only targeted tests and the quick checks, and the checks
// step sets aside tests that pass alone or fail on the base tree, never one the
// change added or edited.
//
// What a script does that the skill's conversation can't, or doesn't reliably:
// - Optional parallel builds. With `candidates` above 1 (default 1, at most 3) the
//   first build runs that many times in separate git worktrees. The one that passes
//   the checks with the fewest blocking review findings is kept; its review is the
//   first review. Off by default: it cost time without improving results in testing.
// - Back to green. A fix round that leaves the checks failing with no round left
//   is undone: the tree goes back to the last one that passed, and what that round
//   was sent stays open in the report.
// - A base comparison. A second Haiku reviewer runs the same probes on the change
//   and on the base tree and reports what moved. Only a difference it reproduced on
//   both trees, which the request didn't ask for, counts as blocking; findings about
//   new behavior with no base counterpart are minor.
// - Fewer Opus re-reads. The criteria step reads the code itself (writing the
//   criteria from an investigator's map first lost the sibling's docs and output
//   details in testing) and hands a short brief to the final read and the rulings,
//   which don't re-read the skill or the repo. Picking the triggered checks from
//   the diff is Haiku's.
// - Two ways in. mode 'criteria' stops after the criteria and returns them, for the
//   user to edit; passing that setup back in builds from it. While a build runs,
//   the main conversation can leave a note in the steer file the run logs at the
//   start: each checks step reads it, and the note goes into every later handoff
//   (or stops the run, if it says so).
// - A run summary in what it returns, for follow-up questions. (Writing it into
//   .git needed an approval an unattended run can't give.)
// - A blocked end hands over only a tree the run can stand behind (see 0.7.8 below),
//   and every result says whether the tree is mergeable.
// - One check run before review. A single build goes straight to the simplifier,
//   and the full checks run once, on the simplified tree; only if they fail are the
//   simplifier's edits undone and the checks run again before any fix round.
//
// What changed in 0.7.8. 0.7.7's weakest comp0 build (judged 4 of 10) had criteria
// that ruled out the route every good build took without naming one that met every
// criterion, and stated a platform rule narrower than its spec; the implementor took
// a route the reviewers marked blocking, blocked in the fix round, the ruling left
// the choice to the user, and the run handed over the rejected tree because its
// checks passed. Each change below is general, not tied to that task:
// - Criteria. A way of building it is ruled out only with a source (the request,
//   the project file, the repo's docs, or a hostile input it fails; seeming fragile
//   or unusual is not one), and each ruled-out approach comes with a route that meets
//   every criterion, checked against the code; with no such route the approach is
//   left open and what it must not break becomes criteria. Platform rules come from
//   the specification's text, cited, no wider and no narrower, even where a library
//   in between handles the feature more narrowly; a case outside the usual set
//   becomes a hostile input. An existing FEATURE_FLOW.md is left as it is (see
//   below). The plugin-root fallback search prunes node_modules and .git and stops
//   at the first hit (it averaged 45 s of the criteria step on comp0). A hostile
//   input is one case a careless build gets wrong, at the smallest size that shows
//   it: no stress sizes or repetition counts unless the request is about scale or
//   limits (0.7.7's chi-etag criteria asked for multi-megabyte bodies and
//   10,000-member lists, which fed the test bloat judges flagged).
// - Rulings rank each line by where it comes from (the request and the user's notes,
//   then rules the repo writes down, then the criteria step's own judgment). When
//   the lines leave no route, the lowest-ranked one that unblocks a route is lifted
//   or narrowed, never behavior the request asks for. A ruling names a concrete route,
//   prefers one whose cost stays in the code over one users would see, returns the
//   constraints as well as the criteria (later handoffs carry them), and asks the
//   user only when every route left changes something users would see that nothing
//   decides.
// - The first build's implementor (one build, or each parallel build) looks for a
//   route that meets every criterion and constraint first (hard work on one stays
//   its own); only if every route it found breaks one does it build none and stop
//   blocked, naming each route and the line it breaks, so the conflict reaches the
//   ruling before any review. Fix rounds and resumes after a ruling don't get this
//   line. (0.7.7's weakest build shipped a route its constraints ruled out, and paid
//   for a full review before the ruling saw it.)
// - A blocked end hands over only the last tree that passed the checks with no
//   blocking review finding left, or else the base tree. Code the reviewers marked
//   blocking, and edits no review saw, are taken out; the rejected tree stays in
//   git and rejected_change says how to bring it back. No full check run on a
//   blocked end (a snapshot instead). Every result says plainly whether the tree is
//   mergeable (mergeable, tree_state, the summary's first line); only a done run is.
//   The result and the run summary show the constraints as the rulings left them.
// - Proportion. Every implementor handoff asks for code and tests sized like the
//   sibling's (`wc -l` it first; past about twice its size, cut what nothing asks
//   for), one test per criterion and hostile input, and no stress loops, huge inputs
//   or thousand-case generated tests unless asked; the simplifier merges duplicate
//   tests and shrinks oversized ones. Judges marked test bloat and over-scoped code
//   in every 0.7.x chi-etag build.
// - An existing FEATURE_FLOW.md is the user's: neither the criteria step nor the
//   final read writes it; the lines they would add come back under
//   project_file_suggested and in the run summary. Only a project file the run
//   created gets lines written. (Judges flagged project-file edits as out of scope
//   in 7 of 9 comp0 builds.)
// - Final read alongside the second review. When the review loop reaches its
//   second review, the final read runs at the same time on the same tree, read by
//   its hash (git diff, git show) so the reviewer taking the change out can't
//   disturb it, and it skips what fix round 1 was sent. The final read writes no
//   file; when the run created FEATURE_FLOW.md, a runner adds its lines afterwards.
//   It takes the final read (1.5 to 2.3 min on comp0) off the critical path.
// - The dry run (evals/harness/wf_dryrun.js) checks each scenario's outcome and the
//   steps it must and must not reach, so a path that stops being reached fails
//   flowcheck; 0.7.7's check-run cut had moved four scenarios off their paths unseen.
//
// What changed in 0.7.9. 0.7.8 fixed the criteria (every set named its routes and
// stated platform rules right; comp0 probes 20, 20, 20) but cost more than 0.7.7:
// $3.59 and 48 min a comp0 build, $2.01 and 29 min on chi-etag, against the
// skill's $2.04 and 35 min on comp0. Most of the extra was 5 rulings in 5 builds,
// each a ruling plus a resumed implementor (3 to 6 min), four of them avoidable,
// and Opus volume (about $2.70 of the $3.59). 0.7.9 aims at time and cost with the
// quality floors held. Each change below is general, not tied to a task:
// - Criteria check themselves before they reach the build. Every line that says
//   what the code does today (a criterion, hostile input or unchanged behavior) is
//   checked by reading the code before it is written, or left out; no probe runs
//   (with probes the comp0 criteria step took 5.1 to 5.5 min). Where the platform
//   or a library acts on the feature by itself at some moment (at mount, on load),
//   the criteria say per path whether that comes before or after the new code,
//   with a hostile input for the path where it comes first, above all where the
//   request says nothing may happen. Before returning, the step checks its own
//   lines hold together (each criterion and hostile input along a route that keeps
//   every constraint and unchanged behavior, each unchanged behavior against every
//   criterion on the same inputs; an unchanged behavior or constraint of its own
//   never forbids what a criterion or hostile input needs, so it is narrowed to
//   inputs that don't use the feature, or the hostile input goes if the request
//   doesn't name it; it never narrows the request), and for each shared part the
//   change will edit it searches once for the other users one level up (callers,
//   and users of the parts that call it), lists them under unchanged behavior and
//   keeps a route that leaves them as they are. Evidence: three of 0.7.8's five
//   rulings came from the criteria step's own lines (a wrong "as today" claim
//   whose resume changed no file; a constraint against its own hostile input; a
//   scope line against another user of a shared part).
// - Compound inputs and spellings. Where an input is a list or another compound
//   value, the criteria say what an invalid part does to the rest (the spec where
//   it says; else each part is read on its own), with a hostile input that puts
//   the invalid part before a valid one, and one where a special value is only the
//   start of a longer invalid one. A value another component writes in a spelling
//   the platform treats as the same but the usual accessor would not produce gets
//   a hostile input too. Both 0.7.8 chi-etag builds missed exactly the probes
//   their criteria left without such an input; a criteria-only run of this prompt
//   pinned both cases in one set for the first time.
// - Less Opus output in the criteria step. references/checks.md is copied by a
//   Haiku runner alongside the criteria step instead of by Opus (6.6k of the 25 to
//   29k characters the step wrote in 0.7.8), and the step writes each fact once
//   (files one line per path, criteria and hostile inputs as short lines, no
//   restated request prose). On criteria-only runs the step stayed at 0.7.8's time
//   and cost with the added checks (comp0 3.8 to 4.1 min; chi 2.5 to 3.7 min). The
//   criteria step stays at medium effort: at low it cost $0.5 to $0.8 less but
//   dropped probe-relevant cases on both scenarios, and on one narrowed the
//   request.
// - PROPORTION bounds the sizes a triggered check's own text suggests (a 0.7.8
//   implementor met a 1000-iteration property check against it).
// - Implementors rank the lines themselves. Every implementor handoff carries the
//   request in the user's words and a RANKING line: (1) the request, the user's
//   notes, behavior they keep, and a base difference a reviewer reproduced that
//   the criteria don't ask for; (2) rules the repo writes down; (3) every other
//   line, which the criteria step added on its own judgment. A rank-3 line that
//   conflicts with a higher one, or misstates what the code does today, is set
//   aside without stopping and listed in set_aside, quoted as written; set-aside
//   lines ride with the user's notes into every later step (a reviewer marks a
//   wrong one blocking), the result and the run summary. An implementor blocks
//   only on lines of the same rank or no route. Three of 0.7.8's five rulings (a
//   wrong "as today" claim, a scope line against an unchanged user of a shared
//   part, a criteria constraint against a criterion) were decided by exactly this
//   ranking, each a ruling plus a resume of 3 to 6 min; the first 0.7.9 chi build
//   set a wrong "as today" line aside the same way and paid no ruling. Only a
//   criteria or constraint line can be set aside, never a finding from a reviewer,
//   the base comparison or the final read: the script checks each set_aside entry
//   against the current lists, and one that quotes neither goes to
//   declined_findings (a note, the result, and a run-summary section) instead.
//   That first chi build's last, unreviewed fix round had set aside a reviewer's
//   reproduced base difference and the run ended done.
// - Fix rounds may edit a test a reviewer named where that finding asks; they must
//   not weaken or delete it. 0.7.8's "don't edit a test the reviewer named"
//   stopped a fix round whose finding asked for that edit (a ruling and a 2.7 min
//   resume).
// - Rulings name only edits, and say (edits_needed) when the tree already meets
//   them. The resume then runs only the targeted tests and returns at once; any
//   resume runs only targeted tests and quick checks, since the full checks are
//   their own step. In 0.7.8 a resume after a ruling that kept the code took 4.0
//   min and changed no file, and every comp0 resume ran the full suite itself (2
//   to 2.4 of its 4 to 5 min), once because the ruling said to.
// - Fix rounds are told the change and its tests are already in the tree: read and
//   change only what the findings and failing checks name, add or change a test
//   only where a finding asks or the fix changes behavior no test covers, and skip
//   the sizing pass unless a test file is added. 0.7.8's fix rounds took 10.2
//   agent-min a comp0 build (fix 2 up to 43 tool calls at 9 to 10 s each) on a
//   handoff that read like a fresh build.
// - A resume that returns pass touching no file after a ruling that asked for
//   edits is asked once more, then noted (0.7.8 accepted such a resume silently).
// - A ruling in the last fix round, which nothing reviews afterwards, prefers the
//   smallest route that closes the stop (documenting a limit where the request
//   does not ask for that case) over code reaching into another component's
//   internals; 0.7.8's one last-round ruling coupled the change to another
//   component's private fields, the over-scoped kind of code judges docked.
// - A ruling returns the criteria and constraints empty when it rewrites none of
//   them (the run keeps the current lists). Every 0.7.8 ruling re-emitted both
//   full lists, about 2.5k Opus output tokens and 20 to 30 s each, even when one
//   line changed or none did.
// - Parallel review. A Haiku runner makes a checkout of the base commit while the
//   first implementor works (dependencies installed offline from the local cache
//   only, never the network; at most about 4 min; its size is in the run summary;
//   removed on every exit, a thrown error included). With it nothing takes the
//   change out of the main checkout, so steps that used to wait for each other run
//   together on one snapshot read by its hash (two at a time: the Workflow tool
//   runs at most two agent() calls per workflow and queues the rest, in the order
//   given): after the simplifier, the first check run, the reviewer and the base
//   comparison (its base side probed in the base checkout), and the final read.
//   They count only if those checks pass; otherwise they are set aside and 0.7.8's
//   order runs. The triggered-check pick, which only reads the diff, runs
//   alongside the simplifier, so the first review starts as soon as the simplified
//   tree is snapshotted. Review round 2 runs its checks and reviewer side by side
//   on the fixed tree. Reviewers name in-repo probe files zz_*; snapshots leave
//   them out (files and folders), the checks runner doesn't count failures that
//   name only them, and when a probe kept a whole package or suite from building
//   or running (probes_in_the_way) the checks run again once the reviewers are
//   done. Reviewers put back what they overwrote in the base checkout, and the
//   round-2 snapshot resets it. Without a base checkout (it fails, parallel
//   builds, a new project) the order is 0.7.8's. In 0.7.8 the base comparison (3.1
//   min on comp0), the first and second check runs (2.4 to 3.0 min each) and the
//   triggered-check pick all sat on the critical path (in the first 0.7.9 chi
//   build the pick, then beside the first check run, was still the longer leg by
//   0.2 min); every full check run in the 11 builds of 0.7.7 and 0.7.8 passed
//   first time.
// - The final read runs with the first review, not the second, so fix round 1 gets
//   every finding (reviewer, base comparison, final read) at once and review round
//   2 checks the final read's items too (one not done is blocking). A round 2 with
//   nothing blocking and passing checks ends the run done after one fix round;
//   only otherwise does the last fix round run, on round 2's blocking findings and
//   failing checks, and back-to-green then goes to the tree before fix round 1
//   with all of its items open again. In every 0.7.7 and 0.7.8 build the final
//   read sent back 2 to 6 items after the second review, so a second fix round
//   that no reviewer saw (about 5 to 8 min plus a check run on comp0) ran every
//   time. This replaces 0.7.8's final read alongside the second review.
// - After the last fix round, when the only failing commands are quick checks
//   (lint, format, types), one narrow implementor call outside the round count
//   fixes exactly what they report, with no behavior or assertion change, and the
//   checks run again; only if they still fail does back-to-green run. The first
//   0.7.9 comp0 build (a pre-release) passed every hidden check and probe yet
//   ended not mergeable: a lint warning in a test line of its last fix round sent
//   the whole round back and reopened what it had fixed. Without a base checkout,
//   the serial path's last back-to-green still has no such repair.
//
// What changed in 0.7.10 (from 0.7.9's final candidate, 1403688; not yet built).
// Same goal: faster and cheaper per build with the quality floors held. Each
// change below is general, with its expected saving and evidence:
// - The quick-check repair is one function, applied at both back-to-green points
//   after the rounds are used up: the final round and the serial review path (no
//   base checkout), which 0.7.9 left without it. Expected: no time on builds whose
//   checks pass; on the serial path it keeps a lint-only slip from costing the
//   last round, as on the first 0.7.9 comp0 build. The repair call runs at low
//   effort: it only fixes what lint, format or type checks name, and the checks
//   run again after it. Fix rounds take about 2.5 min and 25 tool calls even for
//   two findings (9 builds of 0.7.8 and 0.7.9), so effort, not handoff size, sets
//   their floor; a low-effort first fix round (always re-reviewed) is a lead for a
//   real build.
// - The base checkout is removed alongside the last fix round's implementor (no
//   reviewer uses it after that; the checks after it take the change out of the
//   main checkout as in 0.7.8), not after the final checks. Expected: 0.1 to 0.2
//   min off the path on builds that reach the last round (0.7.9 pre-release
//   builds: 0.1 and 0.2 min at the very end); a run that ends after one round
//   still removes it at the end.
// - No separate brief from the criteria step: FILES carries what later steps need
//   (one line per path, the sibling first, with the facts the change relies on:
//   what the sibling does that it shares, how a library or the platform behaves
//   there, a name already taken), and nothing the constraints or criteria say.
//   Rulings and the final read get FILES instead of BRIEF; the final read also
//   gets CONSTRAINTS (the brief used to carry the route). In 0.7.9's first builds
//   files and brief repeated the same paths and roles (comp0: 2.9k plus 2.3k
//   characters). On criteria-only runs FILES shrank (comp0 4.1k against 5.3k to
//   5.6k characters, chi 1.9k against 3.3k) and the step took 3.1 min on comp0 and
//   2.7 on chi against 3.8 to 4.5 and 3.7, with the probe-relevant cases still
//   pinned. Expected: about 350 Opus output tokens and 0.3 to 0.7 min per build.
// - Test placement in PROPORTION: tests go where the request or the repo's docs
//   say, otherwise next to the existing tests of the code they cover, as the
//   sibling's are; a shared test file only for cases that span several parts. The
//   first 0.7.9 comp0 build put all 918 test lines in one root file though the
//   request asked for tests next to the parts they cover. Untested in a real
//   build.
// - The final read reads the diff once, opens a whole file only where a hunk needs
//   more context and the sibling only where FILES leaves the comparison open, and
//   runs no tests or probes (the reviewers do). Under the two-agent cap about half
//   its minutes land on the path of the round it runs in; in the 0.7.9 release
//   candidate's comp0 build it made 22 tool calls in 2.9 min against 4 to 12 in
//   0.7.8. Expected: $0.05 to $0.1 and 0.5 to 1 min per comp0 build. In the third
//   0.7.9 final-eval chi build the final read took 6.9 min, 5.6 of them one
//   command that exported the tree outside the workspace and built and ran a probe
//   test there (1.2 to 1.6 min in the other four final-eval builds); its round-1
//   group waited on it. Risk: in 0.7.8 its findings were real and probe-relevant;
//   whether it found them by reading or by running is not in the traces, so this
//   needs a real build before it ships.
// - The result tells the main conversation that everything to relay is in it: run
//   no command and read no file to check it. The main conversation cost $0.24 to
//   $0.34 a build in 4 to 5 Opus turns, and in 2 of 3 0.7.9 builds one turn
//   re-checked the work itself (a git diff, a grep of the test file). Expected:
//   about $0.03 and 5 to 10 s where it fires.
// - The final read sends back only what a maintainer would block the merge on: a
//   wrong behavior or edge case, anything that throws, crashes or corrupts state
//   where the repo or its users plausibly run it, a capability the sibling has, a
//   missing or weak test that lets a criterion or hostile input break, duplicate
//   tests or code or tests well past the sibling's size, a docs sentence the code
//   doesn't back, an over-scoped part or unrelated edit; one item per problem with
//   its hunk and fix. Naming, style, structure and cosmetic rare-setup items go
//   under remarks, which become run notes and never reach a fix round; what lint,
//   format or type checks decide is left to them. In the 0.7.9 release candidate's
//   comp0 build it sent 7 items, among them a lint-comment request lint rejects;
//   under this bar 5. With the final read back in round 2 (below) its items go to
//   the last, unreviewed fix round, so keeping them to merge-blocking ones matters
//   more. Expected: under a minute of Haiku per build, and no last-round edit
//   started by a cosmetic or lint item.
// - Implementors read every failure from one run's own output and fix them
//   together before the next run, instead of re-running only to see why, and run
//   new tests against the old code with a short per-test timeout. Across 21 comp0
//   first implementors in the history, writing the tests took the same 160 to 340
//   s in fast and slow builds; the slow ones (10.6 to 14.0 min against 6.4 to 7.4)
//   ran 13 to 17 test runs against 6 or 7, 4 to 8 of them only to inspect a
//   failure. The first 0.7.9 final-eval comp0 build took 17.2 min because about 20
//   expected failures each waited out a 15 s timeout (a 475 s red run, then about
//   9 min of waiting and re-running). Expected: about 1 to 3 min in slow builds
//   and up to 9 in one like that, about 0 in fast ones. Needs a real build.
// - A tie-break inside RANKING: within rank 3, an acceptance criterion or one of
//   its hostile inputs wins over a constraint or an unchanged-behavior line on the
//   inputs the criterion names. The implementor narrows the losing line to inputs
//   without the feature, lists it under set_aside quoted with the narrowing, and
//   goes on; it blocks only when two rank-1 or rank-2 lines conflict, two criteria
//   conflict, or no route is left. Unchanged-behavior lines now count as the
//   criteria step's own lines when an entry is checked. This is the one conflict
//   0.7.9's ranking left to a ruling (0.7.8's ruling 3, a criterion against the
//   criteria step's own "output must not change"); 0.7.9's self-consistency rule
//   caught it in one final-eval comp0 criteria set and not in the next. Expected:
//   one ruling and resume (3 to 6 min, about $0.3) in builds where it fires.
// - The final read is back alongside review round 2 (0.7.8's layout;
//   FINAL_READ_IN_ROUND_1 = false brings 0.7.9's back): round 1 is the first check
//   run, the reviewer and the base comparison; round 2 is the second check run,
//   review round 2 and the final read on one snapshot. The trade, plainly: the
//   final read's items go to the last fix round, which no reviewer sees, as in
//   0.7.8, with the send-back bar above keeping them to merge-blocking items.
//   0.7.9 moved the final read to round 1 so a clean round 2 could end the run
//   after one fix round; that never happened (0 of 8 0.7.9 builds; round 2 found 1
//   to 4 blocking items in every one), while fix round 1 and review round 2 grew
//   with the final read's items (the release candidate's comp0 build: 9 items,
//   review round 2 8.7 min against 3.3 to 4.2 in 0.7.8). Expected: round 1 one
//   agent lighter on the two-agent cap and a shorter fix round 1 and review round
//   2, about 1 to 3 min a comp0 build; round 2 gains about half the final read's
//   minutes. Needs a real build.
// - A reviewer leaves the base checkout as it was: it copies in only probes and
//   tests, never a source file of the change, and deletes every file it added. In
//   the second 0.7.9 final-eval comp0 build the red-team reviewer left the new
//   tests and a new source file of the change in the base checkout, and the base
//   comparison running there at the same time reported that it was no longer a
//   clean base.
// - The check repair runs the project's own formatter or auto-fixer only on the
//   files the failing check names, never on the whole repo. In the second 0.7.9
//   final-eval comp0 build the repair fired and saved the run (checks passed after
//   it, done and mergeable where the first pre-release build had ended not
//   mergeable), but it also reformatted two unrelated existing files, the kind of
//   unrelated edit judges dock.
// - Fix rounds run the project's formatter on the files they touched (only those)
//   and then the quick checks before they return, and add a lint-disable comment
//   only where lint itself reports that rule. In two of the 0.7.9 comp0 builds the
//   last fix round left format and lint failures (unformatted new test files,
//   unused lint-disable comments): one pre-release build ended not mergeable, and
//   in a final-eval build the check repair and an extra full check run cost 3.5
//   min of the path. Expected: the repair path fires less often, saving about 3.5
//   min where it would have. Needs a real build.
// - Round 2 asks for review round 2 and the final read first and the second check
//   run third (it was checks, reviewer, final read). Round 2 is three agents on
//   the two-agent cap, so the third waits for the first free slot; the reviewer
//   and the final read take longest and vary most. On the five 0.7.9 final-eval
//   builds measured then, round 2 would take the same in four (2.2 to 4.3 min) and
//   8.1 min against 10.3 in the third chi build, whose final read took 6.9 min.
//   With the final read in round 1, round 2 has two agents and only their order
//   changes; the serial path (no base checkout) is unchanged. Unlike round 1
//   (below), the order matters here: the final read's length varies by build.
// - A set_aside entry with no "| gave way to" sets nothing aside: it goes to the
//   notes as a remark, never to set_aside or declined_findings. In the third 0.7.9
//   final-eval comp0 build a fix round put "the full suites were not re-run" there,
//   and the run summary told the user a finding was not fixed when none was. No
//   effect on the outcome or the gate.
//
// Open from 0.7.9's builds: the Workflow tool runs at most two agent() calls per
// workflow and queues the rest, so a group of more than two takes about its
// agent-minutes over two, not its longest leg. Round 1 on comp0 still took about
// 6.5 to 7 min against 9.5 in 0.7.8's order, on chi about 5.3 against 5.8.
// Reordering the group doesn't help: with the measured legs every fixed order is
// within 0.3 to 0.6 min of the best, and the longest leg differs between repos.
// The lever is round 1's work: e.g. base-side probes written and run in the
// base checkout while the implementor works (one lane is idle then), or a first
// check run of the quick checks and the touched tests only. Both need real builds.
//
// Not adopted, with evidence: (1) The criteria step at low effort (about 3 min and
// $0.8 less per comp0 build, 2 min on chi). Five criteria-only sets: plain low
// dropped probe-relevant cases on comp0 and narrowed the request without a source
// on chi; a closing coverage checklist fixed chi but not comp0, where each run
// dropped a different case and one banned the working route and narrowed the
// platform rule (the 0.7.4 to 0.7.7 failure); a closing hard check (quote the
// sentence behind every ban and platform rule) restored R1 and R2 but still named
// no working route and missed two probe-relevant cases. At low effort the step
// reads 6 to 9 files' worth of code where medium reads 20 to 35, and prompt items
// moved the gaps around instead of closing them.
//
// (2) A repair call for any failing check after the last fix round, not just the
// quick checks. Of the four failures after a last round in the whole history,
// three were tests that the unreviewed last round broke for real; a repair would
// be a second unreviewed edit whose easiest way to green is to change the test or
// the behavior it pins, which back-to-green exists to prevent.

const opts = typeof args === 'object' && args !== null ? args : {}
const request = typeof args === 'string' ? args : opts.request
if (typeof request !== 'string' || request.trim() === '') {
  throw new Error('feature-flow-lite:workflow needs the request as args: a string, or { request, pluginRoot, mode, setup, candidates }.')
}
const pluginRootHint = typeof opts.pluginRoot === 'string' ? opts.pluginRoot : undefined
const MODE = opts.mode === 'criteria' ? 'criteria' : 'build'
const CANDIDATES = Number.isInteger(opts.candidates) ? Math.max(1, Math.min(3, opts.candidates)) : 1

const MAX_FIX_ROUNDS = 2
const MAX_RULINGS = 2

// The roles' pins, as in agents/*.md. Passed on every call so the pins hold
// whatever the session's model is.
const ROLES = {
  investigator: { agentType: 'feature-flow-lite:investigator', model: 'haiku', effort: 'low' },
  implementor: { agentType: 'feature-flow-lite:implementor', model: 'haiku', effort: 'medium' },
  simplifier: { agentType: 'feature-flow-lite:simplifier', model: 'haiku', effort: 'medium' },
  reviewer: { agentType: 'feature-flow-lite:reviewer', model: 'haiku', effort: 'medium' },
}
// Running commands, taking snapshots and matching triggers is mechanical.
const RUNNER = { model: 'haiku', effort: 'low' }

// A tree object for the whole working tree, ignored files aside, without
// touching the real index. `git diff <tree> <tree>` then shows new files too.
// Reviewers' probe files (zz_*) are left out: reviewers run alongside the checks
// and the final read, and a probe must never land in a tree the run hands on.
const SNAPSHOT =
  't=$(mktemp) && { cp "$(git rev-parse --git-path index)" "$t" 2>/dev/null || rm -f "$t"; } && ' +
  `GIT_INDEX_FILE="$t" git add -A -- . ':(exclude,glob)**/zz_*' ':(exclude,glob)**/zz_*/**' && GIT_INDEX_FILE="$t" git write-tree; rm -f "$t"`
const diffSince = tree => `git diff ${tree} "$(${SNAPSHOT})"`

// ---- Schemas -------------------------------------------------------------

const FINDING = {
  type: 'object',
  properties: {
    tag: { type: 'string', enum: ['blocking', 'minor', 'note'] },
    text: { type: 'string', description: 'The finding in your own words; for a reproduced one, the command and the failing line.' },
  },
  required: ['tag', 'text'],
}
const CHECK_LINE = {
  type: 'object',
  properties: {
    command: { type: 'string' },
    result: { type: 'string', enum: ['pass', 'fail'] },
  },
  required: ['command', 'result'],
}
// The agents' result template, as data.
const RESULT = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['pass', 'fail', 'blocked'] },
    summary: { type: 'string', description: '2-3 sentences. The implementor lists each criterion with the test that covers it.' },
    files_touched: { type: 'array', items: { type: 'string' }, description: 'Repo-relative paths, empty for none.' },
    findings: { type: 'array', items: FINDING },
    checks: { type: 'array', items: CHECK_LINE, description: 'Commands and probes run, one per entry, the passing ones included.' },
    open_questions: { type: 'string', description: '"none" if none.' },
  },
  required: ['status', 'summary', 'files_touched', 'findings', 'checks', 'open_questions'],
}
// The implementor's result: RESULT plus the lines it set aside under RANKING.
const IMPL_RESULT = {
  ...RESULT,
  properties: {
    ...RESULT.properties,
    set_aside: {
      type: 'array',
      items: { type: 'string' },
      description: 'Each line you set aside under RANKING, as "<the line> | gave way to: <the higher-ranked line, quoted> | why: <one sentence>"; empty for none.',
    },
  },
  required: [...RESULT.required, 'set_aside'],
}
const INVESTIGATION = {
  ...RESULT,
  properties: {
    ...RESULT.properties,
    conventions: {
      type: 'array',
      items: { type: 'string' },
      description: 'Conventions this kind of change must follow here (changelog, docs, registries, test layout), one per entry, each a testable statement.',
    },
  },
  required: [...RESULT.required, 'conventions'],
}
const SETUP = {
  type: 'object',
  properties: {
    plugin_root: { type: 'string', description: 'Absolute path of the feature-flow-lite folder you read SKILL.md and references/checks.md from.' },
    git_dir: { type: 'string', description: 'The output of `git rev-parse --absolute-git-dir`, run after step 3.' },
    project_file: {
      type: 'object',
      properties: {
        written: { type: 'boolean', description: 'True only if FEATURE_FLOW.md did not exist and you created it in this run.' },
        lines_added: {
          type: 'array',
          items: { type: 'string' },
          description: 'Lines you wrote into a file you created, or, when it already existed, the lines you suggest adding.',
        },
      },
      required: ['written', 'lines_added'],
    },
    existing_codebase: { type: 'boolean', description: 'False only for a new project in an empty repo.' },
    base_tree: { type: 'string', description: 'The output of the snapshot command.' },
    goal: { type: 'string' },
    files: {
      type: 'string',
      description:
        'One line per path to read or change, the sibling first: its role and the facts about it the change relies on (what the sibling ' +
        'does that the change shares, how a library or the platform behaves there, a name already taken). The later Opus steps work from ' +
        'this instead of re-reading the repo. Facts only; what the constraints or criteria already say is not repeated here.',
    },
    constraints: {
      type: 'string',
      description: 'Scope and rules for the build, one per line; each approach ruled out with its source and the route that meets every criterion.',
    },
    acceptance_criteria: {
      type: 'string',
      description: 'The full list, one "- " line per criterion with its hostile inputs indented beneath it.',
    },
    unchanged_behaviors: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Behavior the change must leave exactly as on the base commit, one per entry, each something a probe can observe the same way before and ' +
        'after: what the request says stays the same, and what the code being changed does today that the request does not ask to change.',
    },
    approved_differences: { type: 'string', description: 'Wrappers only; empty otherwise.' },
    targeted_check: { type: 'string', description: 'How to run one test file or package.' },
    full_checks: { type: 'array', items: { type: 'string' }, description: 'Every command the project file lists under Checks: Full, in order.' },
    quick_checks: {
      type: 'array',
      items: { type: 'string' },
      description: 'The full checks that are not a run of the whole test suite (lint, format, type check), in order; empty if every one is.',
    },
    run_it: { type: 'string', description: "The project file's Run it line." },
    project_checklist: { type: 'string', description: "The project file's Reviewer checklist, word for word." },
    triggered: { type: 'array', items: { type: 'string' }, description: 'Titles of the checks whose trigger the request or the criteria already match.' },
  },
  required: [
    'plugin_root', 'git_dir', 'project_file', 'existing_codebase', 'base_tree', 'goal', 'files', 'constraints', 'acceptance_criteria',
    'unchanged_behaviors', 'approved_differences', 'targeted_check', 'full_checks', 'quick_checks', 'run_it', 'project_checklist',
    'triggered',
  ],
}
// references/checks.md, copied by a runner (see the criteria step). A setup passed back in carries it as checks_catalog.
const CATALOG = {
  type: 'object',
  properties: {
    plugin_root: { type: 'string', description: 'Absolute path of the feature-flow-lite folder you read references/checks.md from.' },
    sections: {
      type: 'array',
      description: 'Every "## " section of references/checks.md, in file order.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'The heading text after "## ".' },
          text: { type: 'string', description: 'The section exactly as in the file: "## <title>", a blank line, then its body, byte for byte.' },
        },
        required: ['title', 'text'],
      },
    },
  },
  required: ['plugin_root', 'sections'],
}
// Finding the plugin folder: shared by the criteria step and the catalog runner.
const FIND_PLUGIN =
  'Find the feature-flow-lite folder.' +
  (pluginRootHint ? ` It is ${pluginRootHint}.` : '') +
  ' Otherwise find references/checks.md: first ' +
  "`find ~/.claude \"$PWD\" -path '*feature-flow-lite*/references/checks.md' -not -path '*/evals/*' 2>/dev/null`, " +
  "and if that finds nothing (a plugin loaded with --plugin-dir), `find / -xdev \\( -name node_modules -o -name .git -o -path /proc \\) " +
  "-prune -o -path '*feature-flow-lite*/references/checks.md' -not -path '*/evals/*' -print -quit 2>/dev/null`. Prefer a folder that also has workflows/workflow.js, and the " +
  'highest version among several.'
const CHECK_RUN = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          command: { type: 'string' },
          passed: { type: 'boolean' },
          failing_lines: { type: 'string', description: 'Only the failing lines, at most ~20; empty when it passed.' },
          not_the_change: {
            type: 'string',
            description: 'Tests that failed in the full run but passed when re-run alone, or failed the same way on the base tree, each with which; never a test file the change added or edited; empty if none.',
          },
        },
        required: ['command', 'passed', 'failing_lines', 'not_the_change'],
      },
    },
    tree: { type: 'string', description: 'The output of the snapshot command.' },
    changed_lines: { type: 'number', description: 'Insertions plus deletions from the shortstat command; 0 if none.' },
    steer_text: { type: 'string', description: 'The steer file\'s whole text, word for word; empty if there was none.' },
    steer_stop: { type: 'boolean', description: 'True only if the steer file asks the run to stop.' },
    probes_in_the_way: {
      type: 'boolean',
      description: "True if a reviewer's zz_* probe file stopped a package or suite from building or running, so tests of its own did not run.",
    },
  },
  required: ['results', 'tree', 'changed_lines', 'steer_text', 'steer_stop'],
}
const RULING = {
  type: 'object',
  properties: {
    decided: { type: 'boolean', description: 'False only when every route left changes something users would see that the request does not settle.' },
    ruling: {
      type: 'string',
      description:
        'What the implementor does now, in a few sentences: the route to take (concrete enough to follow: which mechanism, in which files), ' +
        'which criterion or constraint gave way and why, each test to change because it encodes the one that lost, and any earlier attempt in the tree to remove.',
    },
    edits_needed: {
      type: 'boolean',
      description:
        'False when the tree as the implementor left it already meets this ruling (it keeps that code and only a criteria or constraint line is ' +
        'rewritten); true when the implementor must change a file.',
    },
    // Empty when unchanged: re-emitting both lists cost each ruling ~2.5k Opus output tokens (~25 s) even when no line changed.
    acceptance_criteria: {
      type: 'string',
      description: 'Empty if this ruling rewrites no criterion (the current list stays). Otherwise the full list again, any losing line rewritten; every other line unchanged.',
    },
    constraints: {
      type: 'string',
      description:
        'Empty if this ruling lifts or narrows no constraint (the current ones stay). Otherwise the full constraints again, any line it lifts or narrows rewritten or removed; every other line unchanged.',
    },
    question: { type: 'string', description: 'When not decided: the one question for the user. Empty otherwise.' },
  },
  required: ['decided', 'ruling', 'edits_needed', 'acceptance_criteria', 'constraints', 'question'],
}
const FINAL_READ = {
  type: 'object',
  properties: {
    send_back: {
      type: 'array',
      items: { type: 'string' },
      description: 'What a maintainer would block the merge on, one item each, with the file and lines and the fix.',
    },
    remarks: {
      type: 'array',
      items: { type: 'string' },
      description: 'What would not block the merge but is worth saying (naming, structure, a cosmetic difference in a rare setup), one line each; they go to the summary, not to a fix round.',
    },
    project_file_lines_added: {
      type: 'array',
      items: { type: 'string' },
      description: 'The lines for FEATURE_FLOW.md, each with its section: the ones you added, or, where you were told not to edit it, the ones you suggest.',
    },
  },
  required: ['send_back', 'project_file_lines_added'],
}
const TREE = {
  type: 'object',
  properties: {
    tree: { type: 'string', description: 'The output of the snapshot command at the end.' },
    did: { type: 'string', description: 'What you did, in two lines.' },
  },
  required: ['tree', 'did'],
}
const WORKTREES = {
  type: 'object',
  properties: {
    ok: { type: 'boolean', description: 'True only if every checkout exists and its targeted test ran.' },
    dirs: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of the checkouts, in order.' },
    error: { type: 'string', description: 'What failed, if anything; empty otherwise.' },
  },
  required: ['ok', 'dirs', 'error'],
}
const BASE_CHECKOUT = {
  type: 'object',
  properties: {
    ok: { type: 'boolean', description: 'True only if the checkout exists and its targeted test ran.' },
    path: { type: 'string', description: 'Absolute path of the checkout; empty if it was not made or was removed.' },
    size: { type: 'string', description: 'What du -sh printed for it.' },
    error: { type: 'string', description: 'Only when ok is false: what failed. Empty when ok is true.' },
    remarks: { type: 'string', description: 'Anything else worth knowing (a test pattern that matched nothing, a step you did differently); empty if none.' },
  },
  required: ['ok', 'path', 'size', 'error'],
}
const APPLIED = {
  type: 'object',
  properties: {
    main_tree: { type: 'string', description: 'The snapshot of the main checkout after applying.' },
    build_tree: { type: 'string', description: 'The snapshot of the chosen checkout.' },
    did: { type: 'string', description: 'What you did, in two lines, and any command that failed.' },
  },
  required: ['main_tree', 'build_tree', 'did'],
}

// ---- State ---------------------------------------------------------------

const notes = []
const history = [] // one line per implementor, reviewer and checks result, for the run summary
const steering = [] // notes the main conversation left in the steer file
let stopRequested = false
const ran = []
const note = text => {
  notes.push(text)
  log(text)
}

let setup
if (opts.setup !== undefined) {
  // A build from criteria a 'criteria' run returned, maybe edited by the user.
  setup = opts.setup
  const missing = [...SETUP.required, 'checks_catalog'].filter(k => setup === null || typeof setup !== 'object' || !(k in setup))
  if (missing.length) throw new Error(`feature-flow-lite:workflow: args.setup is missing ${missing.join(', ')}; pass the setup a 'criteria' run returned.`)
  log('Building from the criteria passed in.')
} else {
  // ---- Criteria ----------------------------------------------------------

  phase('Criteria')
  // references/checks.md is copied by a Haiku runner alongside the criteria step: copied by
  // Opus it was about a quarter of the criteria step's output (6.6k of 25-29k characters).
  const [written, copied] = await parallel([
    () => agent(
    [
      'You are the orchestrator of a feature-flow-lite run. You write the acceptance criteria; you never edit code or tests.',
      '',
      `REQUEST:\n${request.trim()}`,
      '',
      `1. ${FIND_PLUGIN}`,
      '2. Read its SKILL.md: the "Project file" section, and step 1 of "Flow" (acceptance criteria, the sibling, hostile inputs). ' +
        'Do what they say, here, yourself: read FEATURE_FLOW.md at the repo root, or write it from templates/project-criteria.md if it is missing. ' +
        "If it already exists, leave it as it is (it is the user's file, and any edit lands in the change): list the lines it should gain " +
        'under project_file.lines_added, for the user to add, and set written to false. ' +
        'Then write the acceptance criteria with the sibling and hostile inputs. Name the sibling first under files. Spawn no agents. ' +
        'A hostile input is one case a careless build gets wrong, at the smallest size that shows it: no stress sizes or repetition ' +
        'counts unless the request is about scale or limits. ' +
        'Where the change makes a platform feature work (an HTML attribute, an ARIA role, a standard header or status code, a CLI or ' +
        "file-format convention), that platform's rules for it are criteria too: which elements, values or forms it applies to, and what " +
        'happens where it cannot apply. Write them from the specification, not from helpers the repo already has (a helper written for ' +
        'another purpose often covers only the common case), and give each a hostile input. A build that narrows a rule to the common case is wrong. ' +
        'Where the specification text itself is wider than the usual case (a rule that covers every element, value or form of a kind, ' +
        'including ones rarely written or not reachable by default), say so in the criterion, citing the section, and make a hostile input ' +
        'of a case outside the usual set. Take each rule from what the specification says, no wider and no narrower; add no rule it does not state. ' +
        'A library or framework in between that handles the feature more narrowly (on one platform, for a few element types, for the common ' +
        "form) is a fact about that library for files, not the rule: the criterion is the specification's rule unless the request asks for the library's. " +
        'Where an input is a list or another compound value, say what an invalid or malformed part does to the rest: what the specification ' +
        'says where it says, and where it is silent, each part is read on its own (a bad part is skipped and later valid parts still count) ' +
        'unless the repo already rejects such input. Give a hostile input with the invalid part placed before a valid one, so a parser that ' +
        'stops at the first bad part fails it; and where a special value (a wildcard, a keyword) has a meaning, one where it is only the start of a longer, invalid value. ' +
        'For each value the change reads from what other code or the caller wrote (a field, key, option or name), where the platform ' +
        'treats several spellings of it as the same (letter case, normalization) and a caller can write one the usual accessor would ' +
        'not produce, a hostile input writes it that way and the change must still see it.',
      "2a. Routes. Rule out a way of building it (an API, a dependency, reading a library's private state, patching shared or global code, " +
        "a new public option) only where the request, the project file or the repo's own docs rule it out, or where a criterion's hostile " +
        'input shows it fails, and give that source; that it seems fragile or unusual is not a source. For every approach you rule out, name under constraints a route that meets every criterion, ' +
        'checked against the code: the functions and data it relies on exist, are reachable from where the change runs, and hold what ' +
        'it needs at the moment it needs it. If you cannot name such a route, do not rule the approach out: leave it open, and write ' +
        'what it must not break as criteria a test can check. Never leave the build with no allowed route.',
      '2b. Today\'s behavior. Every line that says what the code does now (a criterion, a hostile input or an unchanged behavior that says ' +
        '"as today", "stays", "falls back to", or gives a current result) is checked by reading the code before you write it; run no probe ' +
        'for it. Leave out a claim reading cannot settle. Where the platform or a library already acts on the feature by itself at some ' +
        'moment (at mount, on load, on first read), say for each path whether that happens before or after the new code runs, and give a ' +
        'hostile input for a path where it happens first, above all where the request says that nothing may happen.',
      '3. If the current folder is not inside a git repository, run `git init` and say so in constraints.',
      `4. After FEATURE_FLOW.md is final, run this and return its output as base_tree:\n${SNAPSHOT}`,
      '5. Read references/checks.md. Under triggered, list the titles (the text after "## ") of the sections whose trigger the request or ' +
        'your criteria already match. Usually 0 to 3. (Another step copies the sections; don\'t.)',
      '6. full_checks are every command under Checks: Full in the project file, even ones the request did not name. ' +
        'quick_checks are those of them that do not run the whole test suite (lint, format, type check).',
      '7. Under unchanged_behaviors, list what must behave exactly as on the base commit, each as something a probe can observe ' +
        "(\"run without the new option, the command prints exactly what it printed before\").",
      '8. Before you return, check the set holds together, and fix it here rather than leave it to the build. (a) Every criterion and ' +
        'hostile input can hold at the same time as every constraint and unchanged behavior, along a route you named or left open; check ' +
        'each unchanged behavior against every criterion on the same inputs (the same path, the same moment). An unchanged behavior or a ' +
        'constraint of yours never forbids what a criterion or hostile input needs: narrow it to the inputs that do not use the feature ' +
        '(for example "without the new option"), or drop the hostile input if the request does not name it. (b) For each shared part the change will edit (a function, component, ' +
        'module or type that other code uses), search once for its other users, one level up: its callers, and the users of the parts that ' +
        'call it. No deep reads. List them under unchanged_behaviors, and make sure your scope lines leave a route that keeps each of them as it ' +
        'is today; widen a scope line that would force a change to one of them.',
      'Write each fact once: the goal in one or two sentences; files as one line per path with its role; criteria and hostile inputs as ' +
        'short lines, without restating the request\'s prose; files without repeating the constraints or criteria.',
    ]
      .filter(Boolean)
      .join('\n'),
    { label: 'criteria', phase: 'Criteria', schema: SETUP },
    ),
    () => agent(
      [
        FIND_PLUGIN,
        'Then read its references/checks.md and return every "## " section of it, in file order: title is the heading text after "## ", ' +
          'and text is the section exactly as in the file, "## <title>", a blank line, then its body, byte for byte: same words, same line breaks. ' +
          'Edit no file. Return plugin_root, the folder\'s absolute path, too.',
      ].join('\n'),
      { ...RUNNER, label: 'checks catalog', phase: 'Criteria', schema: CATALOG },
    ),
  ])
  setup = written
  if (!setup) throw new Error('feature-flow-lite:workflow: the criteria step returned nothing.')
  if (copied && typeof copied === 'object' && Array.isArray(copied.sections) && copied.sections.length) setup.checks_catalog = copied.sections
  else {
    setup.checks_catalog = []
    log('The checks catalog step returned nothing: TRIGGERED CHECKS will be empty.')
  }
  ran.push('criteria')

  if (MODE === 'criteria') {
    return {
      for_the_main_conversation:
        "Show the user the acceptance criteria and the behavior that must stay unchanged, and ask what to change. Then run the workflow again with args { request, setup }: this request, and this setup with acceptance_criteria (and unchanged_behaviors, if they changed it) replaced by the user's version, everything else as it is. Edit no file yourself.",
      outcome: 'criteria ready',
      acceptance_criteria: setup.acceptance_criteria,
      unchanged_behaviors: setup.unchanged_behaviors,
      project_file: setup.project_file,
      request: request.trim(),
      setup,
    }
  }
}

const catalog = new Map(setup.checks_catalog.map(c => [c.title.trim(), c.text.trim()]))
if (catalog.size === 0) log('references/checks.md was not read: TRIGGERED CHECKS will be empty.')
let triggered = setup.triggered.map(t => t.trim()).filter(t => catalog.has(t))
const dropped = setup.triggered.filter(t => !catalog.has(t.trim()))
if (dropped.length) log(`Not in references/checks.md, dropped: ${dropped.join(', ')}`)

const base = setup.base_tree.trim()
// FEATURE_FLOW.md is the user's once it exists: a run that didn't create it suggests
// lines instead of writing them, so the change holds only what the request asked for.
const runWroteProjectFile = Boolean(setup.project_file && setup.project_file.written)
const steerFile = `${setup.git_dir.trim().replace(/\/+$/, '')}/ff-steer.md`
log(`To steer this run, write a note to ${steerFile}. It is read at the next checks step; a note that says to stop ends the run there.`)

let files = setup.files.trim()
let constraints = setup.constraints.trim()
let criteria = setup.acceptance_criteria.trim()
const unchanged = setup.unchanged_behaviors.map(b => b.trim()).filter(Boolean)

// ---- Investigate ---------------------------------------------------------

if (setup.existing_codebase) {
  phase('Investigate')
  const found = await agent(
    [
      `GOAL: ${setup.goal}`,
      `FILES: ${files}`,
      `ACCEPTANCE CRITERIA:\n${criteria}`,
      '',
      'Under conventions, list each convention a change like this has to follow here, as a testable statement. ' +
        'Only where this change does what the code you copy it from does: where it differs (it buffers what that code ' +
        'streams, say), write what the convention becomes here, or leave it out.',
    ].join('\n'),
    { ...ROLES.investigator, label: 'investigator', phase: 'Investigate', schema: INVESTIGATION },
  )
  ran.push('investigator')
  if (found) {
    const lines = found.findings.map(f => `- ${f.text}`).join('\n')
    if (lines) {
      files += `\nFrom the investigator:\n${lines}`
      constraints += `\nFrom the investigator: respect the conventions, callers and risks listed under FILES.`
    }
    const fresh = found.conventions.map(c => c.trim()).filter(c => c && !criteria.includes(c))
    if (fresh.length) criteria += `\n${fresh.map(c => `- ${c}`).join('\n')}`
  } else {
    note('The investigator returned nothing; the implementor works from the criteria alone.')
  }
}
// From here on the criteria block is fixed, but for a ruling: every handoff carries it unchanged.

const triggeredBlock = () =>
  triggered.length ? `TRIGGERED CHECKS:\n\n${triggered.map(t => catalog.get(t)).join('\n\n')}` : 'TRIGGERED CHECKS: none'
// Lines an implementor set aside under RANKING ride along with the user's notes, so every
// later step (reviewers, base comparison, rulings, final read, simplifier) sees them.
const setAside = []
const notesBlock = () =>
  [
    steering.length ? `NOTES FROM THE USER, SENT DURING THE RUN: (where one conflicts with the criteria, the note wins)\n${steering.map(s => `- ${s}`).join('\n')}` : '',
    setAside.length
      ? 'LINES THE IMPLEMENTOR SET ASIDE: (each one a line the criteria step added on its own judgment, giving way to the request, the ' +
        "user's notes or a rule the repo writes down; a reviewer who finds the higher line doesn't say that, or that the line set aside came " +
        `from the request or the repo, marks it [blocking])\n${setAside.map(s => `- ${s}`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n')
// Where a parallel build works: its own checkout, never the main one.
const workIn = dir =>
  dir
    ? `WHERE: work only in ${dir}, a separate checkout of this repo made for this build. cd there before anything else; every path above is ` +
      'relative to it. Never read from or edit any other checkout of the repo.'
    : ''

// Builds ran past their repo's norms (tests four times the sibling's, stress and
// thousand-case random tests, machinery no criterion named), which judges marked
// down and which made the implementor and every check run slower.
const proportion = () =>
  'PROPORTION: size the change like ' +
  (setup.existing_codebase ? 'the sibling (named first under FILES): `wc -l` its code and test files before you write, and ' : '') +
  'keep code and tests in the repo\'s style and of about the size its neighbours have; where yours grows past about twice that, ' +
  'cut what no criterion, hostile input, triggered check or finding asks for. One test per criterion and hostile input, unless one test ' +
  'covers several. A triggered check gets one test of the kind it names, kept small: dozens of generated cases or iterations, not ' +
  'thousands, and no multi-megabyte inputs or stress loops unless a criterion asks for them, whatever size or count the check\'s own text suggests. ' +
  'Tests go where the request or the repo\'s docs say; otherwise next to the existing tests of the code they cover, as the sibling\'s are. ' +
  'A shared test file only for cases that span several parts, never for all of them.'

// The first build's implementor, finding no allowed route, stops for a ruling instead of
// building a route the criteria or constraints rule out (0.7.7: one did, and the run paid
// for a review of it before the conflict reached the ruling). Fix rounds and resumes after
// a ruling don't get it: a blocked fix round can end the run on an earlier tree.
const NO_ROUTE =
  'Look for a route that meets every acceptance criterion and constraint first; hard or long work on one is still yours to do. Only if ' +
  'you have looked and every route you found breaks a line RANKING doesn\'t let you set aside, build none: stop with status blocked, name ' +
  'each route and the line it breaks, and the orchestrator rules on them.'

// RC0 comp0 and RC2 comp0 #2: the last fix round left format and lint failures (unformatted new test files, five
// unused lint-disable comments); RC2's check repair and the extra check run cost 3.5 min of the path.
const FIX_QUICK =
  'Before you return, run the project\'s formatter on the files you touched (only those) and then the quick checks from the CHECKS ' +
  'line, and fix what they report. Add a lint-disable comment only on a line where lint itself reports that rule.'
// A fix round gets the first build's whole handoff, so it read and planned as if building anew
// (0.7.8: fix rounds 10.2 agent-min a comp0 build, fix 2 up to 43 tool calls at ~9-10 s each).
const FIX_ROUND =
  'FIX ROUND: the change and its tests are already in the tree. Read and change only what the findings and failing checks below name, ' +
  'add or change a test only where a finding asks for one or where your fix changes behavior no existing test covers, and don\'t redo the PROPORTION sizing unless you add a test file. ' +
  FIX_QUICK
// 0.7.8: "don't edit a test the reviewer named" stopped a fix round whose finding asked for exactly that edit.
const NAMED_TESTS =
  "Don't edit the acceptance criteria or the triggered checks. Don't weaken or delete a test a reviewer named; edit it where that " +
  'reviewer\'s finding asks you to.'

// 0.7.8's rulings mostly settled a line the criteria step added on its own judgment against the
// request or the code as it is, each a ruling plus a resumed implementor (3 to 6 minutes). The
// implementor applies the same ranking itself and blocks only on what ranking can't settle.
// Within rank 3 a criterion beats the criteria step's own constraint or unchanged line on the criterion's
// inputs: 0.7.8's ruling 3 ('server output must not change' vs a criterion) was that pair, and 0.7.9's
// self-consistency rule in the criteria step catches it in some sets, not all.
const RANKING =
  'RANKING: the lines above don\'t weigh the same. (1) The request (REQUEST above), notes from the user, and behavior they say stays ' +
  'the same; a reviewer\'s finding that reproduces a difference from the base tree which the criteria don\'t ask for counts here too. ' +
  '(2) Rules the repo writes down (contributor docs, agent instructions, FEATURE_FLOW.md, CI config). (3) Every other CONSTRAINTS or ' +
  'ACCEPTANCE CRITERIA line: the criteria step added it on its own judgment (a scope limit, a route it ruled out, a stricter reading, an ' +
  'extra hostile case, a claim about what the code does today). When a rank-3 line conflicts with a rank-1 or rank-2 line, or states ' +
  'what the code does today and the code does otherwise, follow the higher one or the code without stopping: set the rank-3 line aside ' +
  'and list it under set_aside, quoting the line as written above. Only a line of the criteria step (CONSTRAINTS, ACCEPTANCE CRITERIA, or a behavior it listed as unchanged) can be set aside: a ' +
  'finding from a reviewer, the base comparison or the final read never is; fix it, and if you are sure it is wrong, say why in the ' +
  'summary. Never set aside behavior the request asks for or says stays the same. Within rank 3, an ACCEPTANCE CRITERIA line (a ' +
  'criterion or one of its hostile inputs) wins over a CONSTRAINTS line or a behavior listed as unchanged, on the inputs that ' +
  'criterion names: keep the losing line for every other input (narrow it to inputs without the feature), list it under set_aside ' +
  'quoted as written, with the narrowing, and go on without stopping. Stop with status blocked only when two rank-1 or rank-2 ' +
  'lines conflict, two criteria conflict, or no route you can find meets the lines left.'

// The slow first implementors on comp0 (10.6-14.0 min against 6.4-7.4) ran 13-17 test runs against 6-7, 4-8 of
// them only to see why something failed (show failure reasons, details, an assertion diff, instrument and re-run);
// each such cycle is a run plus two or three ~7-second turns. RC2 comp0 #1 (17.2 min) ran its new tests against the
// old code at the default timeout: about 20 failing cases each waited out 15 s, the run took 475 s, and waiting on it
// and re-running it took ~9 min where every earlier build's red run took 3-22 s.
const ONE_RUN_FAILURES =
  'When a run fails, read every failure from that run\'s own output (have the runner print each failing assertion with its message ' +
  'and diff) and fix them together before the next run; don\'t re-run only to see why. Run new tests against the old code with a ' +
  'short per-test timeout (a few seconds), so the expected failures come back in seconds instead of each waiting out the default timeout.'

function handoff(role, extra, dir, firstBuild = false) {
  const checks =
    role === 'reviewer'
      ? `CHECKS: run it with: ${setup.run_it}. The orchestrator has run the full checks; don't re-run them.`
      : `CHECKS: while working: ${setup.targeted_check}\nAt the end, once: ${[setup.targeted_check, ...setup.quick_checks].join(' && ')}\n` +
        `The full checks (${setup.full_checks.join(' && ')}) run as their own step right after you; don't run them.\n` +
        ONE_RUN_FAILURES
  return [
    workIn(dir),
    role === 'reviewer' ? '' : `REQUEST: (the user's words)\n${request.trim()}`,
    `GOAL: ${setup.goal}`,
    `FILES: ${files}`,
    `CONSTRAINTS: ${constraints}`,
    `ACCEPTANCE CRITERIA:\n${criteria}`,
    notesBlock(),
    setup.approved_differences.trim() ? `APPROVED DIFFERENCES: ${setup.approved_differences.trim()}` : '',
    checks,
    role === 'reviewer' ? `PROJECT CHECKLIST: ${setup.project_checklist}` : '',
    triggeredBlock(),
    role === 'reviewer' ? '' : proportion(),
    role === 'reviewer' ? '' : RANKING,
    firstBuild ? NO_ROUTE : '',
    ...extra,
  ]
    .filter(Boolean)
    .join('\n')
}

// ---- Helpers -------------------------------------------------------------

const TEST_DIRS = new Set(['test', 'tests', '__tests__', 'spec'])
const TEST_BASENAME = /^test_|_test\.[^/]+$|\.test\.[^/]+$|\.spec\.[^/]+$/
function isTestFile(path) {
  const parts = path.split('/')
  const base = parts.pop() ?? ''
  return parts.some(part => TEST_DIRS.has(part)) || TEST_BASENAME.test(base)
}

// A finding that says a test can't catch the bug it is for (as in hooks/register.ts).
const WEAK_TEST = new RegExp(
  [
    "test(?:s)? (?:that )?(?:can'?t|cannot|can not|could not|couldn'?t|doesn'?t|does not|never) (?:fail|catch|detect)",
    "(?:can'?t|cannot|doesn'?t|does not|never) fail",
    '(?:still )?pass(?:es|ed)? (?:with|without|even with|on|against) (?:the )?(?:lock|code|fix|change|guard|check)[^.;]*(?:removed|reverted|broken|deleted|unchanged|disabled|gone)',
    'passes? on the unchanged',
    "(?:wouldn'?t|would not|won'?t) (?:fail|catch)",
    'catch(?:es)? (?:a |the )?(?:lock|race)[^.;]* only (?:when|if) widened',
    '(?:would|will|does) (?:still )?pass (?:with|on|against|even with|despite) (?:the |this |that )?(?:bug|mutant|mutation|regression|broken)',
    "(?:can'?t|cannot|doesn'?t|does not) (?:see|observe|detect|notice) (?:the |this |that )?(?:bug|duplicate|race|regression|difference)",
  ].join('|'),
  'i',
)

// The reviewer's [blocking] findings, plus any [minor] one that says a test can't fail.
function blockingOf(review) {
  if (!review) return []
  const blocking = review.findings.filter(f => f.tag === 'blocking').map(f => f.text)
  const weak = review.findings.filter(f => f.tag === 'minor' && /test/i.test(f.text) && WEAK_TEST.test(f.text)).map(f => f.text)
  if (weak.length) note(`Treated ${weak.length} [minor] finding(s) that say a test can't fail as [blocking].`)
  return [...blocking, ...weak]
}

let implementorCalls = 0
let fixRounds = 0
let testsTouched = false
let blocked
let question
const rulings = []

// The orchestrator's ruling on what stopped the implementor. Returns the ruling
// text, or undefined when only the user can decide (question is then set).
// The criteria step writes constraints of its own (a route it rules out, say) next
// to what the request and the repo require; when those leave no route, the ruling
// may lift or narrow the criteria step's own lines, and returns the constraints too.
async function rule(phaseName, stopped, sent) {
  const ruling = await agent(
    [
      'You are the orchestrator of a feature-flow-lite run. The implementor stopped: it found the acceptance criteria and constraints ' +
        'contradicting each other or a test, or leaving no route that meets them all. Deciding what gives way is your job, not its. Edit no code or test.',
      `REQUEST:\n${request.trim()}`,
      `FILES: (what the criteria step learned about this repo; read code only where it leaves the question open)\n${files}`,
      `CONSTRAINTS:\n${constraints}`,
      `ACCEPTANCE CRITERIA:\n${criteria}`,
      notesBlock(),
      setup.approved_differences.trim() ? `APPROVED DIFFERENCES: ${setup.approved_differences.trim()}` : '',
      sent.filter(x => x && x !== FIX_ROUND).length ? `WHAT THE IMPLEMENTOR WAS SENT THIS ROUND:\n${sent.filter(x => x && x !== FIX_ROUND).join('\n')}` : '',
      `WHAT STOPPED IT:\n${stopped.summary}\n${stopped.findings.map(f => `- [${f.tag}] ${f.text}`).join('\n')}\n${stopped.open_questions}`,
      '',
      'The lines above do not weigh the same. Rank each by where it comes from: (1) the request and notes from the user; (2) rules the repo ' +
        'writes down (its contributor docs, agent instructions, project file, CI config), which you check before counting a line as one; ' +
        '(3) everything else the criteria step added on its own judgment, such as a route or technique it ruled out, a stricter reading of a ' +
        'rule, or an extra case. When the lines leave no route, the lowest-ranked line that unblocks a route gives way: lift or narrow it, and say ' +
        'so. Never rewrite behavior the request asks for, or behavior it says stays the same, while a lower-ranked line could give instead.',
      'Then pick the route a maintainer of this repo would merge, and name it concretely enough for the implementor to follow. Prefer a route ' +
        'whose cost stays in the code (an unofficial or undocumented API used in one place, pinned by a test that fails if it changes; more ' +
        'code) over one whose cost users would see (behavior that differs from today where the request did not ask for it, lost state). A ' +
        'route whose behavior a reviewer reproduced going wrong (a [blocking] finding with a probe, not only a cited constraint) does not meet ' +
        'the criteria, and neither does a heuristic that guesses what the request asks the code to know. ' +
        'If the tree holds an attempt along a route you reject, say to remove it.',
      // The last round's tree gets the checks and nothing else: 0.7.8's one last-round ruling chose a route that
      // reached into another component's internals, which judges mark as over-scoped and no reviewer saw.
      phaseName === 'Final read'
        ? 'This is the last fix round: after it only the checks run, no reviewer or final read. Prefer the smallest route that closes what ' +
          'stopped the implementor, documenting a limit included where the request does not ask for that case, over new code that reaches ' +
          'into another component\'s internals.'
        : '',
      'Name only the edits; the targeted tests and the full checks run after the implementor as their own steps. If the tree as the ' +
        'implementor left it already meets the ruling (it keeps that code and only a line of the criteria or constraints is rewritten), ' +
        'set edits_needed to false and say so in the ruling.',
      'Set decided to false only if every route left changes something users would see that the request does not settle, and nothing in ' +
        'the request, the repo or the platform decides between them. A route that exists but costs code you would rather not write is not that.',
    ]
      .filter(Boolean)
      .join('\n'),
    { label: `ruling ${rulings.length + 1}`, phase: phaseName, schema: RULING },
  )
  ran.push('ruling')
  if (!ruling) return undefined
  if (!ruling.decided) {
    question = ruling.question
    note(`Only the user can decide: ${ruling.question}`)
    return undefined
  }
  rulings.push(ruling.ruling)
  if (ruling.acceptance_criteria.trim()) criteria = ruling.acceptance_criteria.trim()
  const newConstraints = typeof ruling.constraints === 'string' ? ruling.constraints.trim() : ''
  if (newConstraints && newConstraints !== constraints) {
    constraints = newConstraints
    note(`Ruling ${rulings.length} changed the constraints; every later handoff carries the new ones.`)
  }
  note(`Ruling ${rulings.length}: ${ruling.ruling}`)
  return { text: ruling.ruling, editsNeeded: ruling.edits_needed !== false }
}

async function implementorCall(label, phaseName, extra, dir, firstBuild = false) {
  // A check repair fixes only what lint, format or type checks name: mechanical, so low effort.
  const effort = label === 'implementor check repair' ? { effort: 'low' } : {}
  const result = await agent(handoff('implementor', extra, dir, firstBuild), { ...ROLES.implementor, ...effort, label, phase: phaseName, schema: IMPL_RESULT })
  ran.push(label)
  if (!result) note(`${label} returned nothing.`)
  else {
    history.push(`${label} (${result.status}): ${result.summary}`)
    if (result.files_touched.some(isTestFile)) testsTouched = true
    // Only a line of the criteria or constraints can be set aside. RC0's chi build set aside a reviewer's
    // reproduced finding in the last, unreviewed round; such an entry is kept as a declined finding instead.
    // An entry without "| gave way to" sets nothing aside (RC2 comp0 #3 put "the full suites were not re-run" there): a note.
    const all = (result.set_aside || []).map(x => String(x).trim()).filter(x => x && !setAside.includes(x) && !declined.includes(x))
    const fresh = all.filter(x => GAVE_WAY.test(x))
    const loose = all.filter(x => !GAVE_WAY.test(x))
    if (loose.length) note(`${label} (a remark, not a line set aside): ${loose.join(' || ').slice(0, 500)}`)
    const own = fresh.filter(isCriteriaLine)
    const notOwn = fresh.filter(x => !isCriteriaLine(x))
    if (own.length) {
      setAside.push(...own)
      note(`${label} set aside ${own.length} line(s) of the criteria step's own under RANKING: ${own.join(' || ').slice(0, 500)}`)
    }
    if (notOwn.length) {
      declined.push(...notOwn)
      note(`${label} declined ${notOwn.length} item(s) that are not lines of the criteria or constraints (a finding is fixed, not set aside): ${notOwn.join(' || ').slice(0, 500)}`)
    }
  }
  return result
}

// Whether a set_aside entry quotes a line of the current criteria or constraints (loosely: its
// first words, ignoring case, spacing, list marks and quotes).
const GAVE_WAY = /\|\s*gave way to/i
const squash = t => String(t).toLowerCase().replace(/[`'"*]/g, '').replace(/\s+/g, ' ').trim()
function isCriteriaLine(entry) {
  const line = squash(String(entry).split(/\s\|\s*gave way to/i)[0].replace(/^\s*[-*]\s*/, ''))
  const head = line.slice(0, 40)
  return head.length >= 8 && squash(`${constraints}\n${criteria}\n${unchanged.join('\n')}`).includes(head)
}
const declined = [] // set_aside entries that were not criteria or constraint lines (a finding the implementor didn't fix)

// No file touched: an empty list, or entries that only say none.
const touchedNothing = r => r.files_touched.every(f => /^\s*(none\b|$)/i.test(String(f)))

// One implementor call and the rulings it needs. A ruling resumes the same call:
// it was cut short by the criteria, not by the implementor.
async function implementOnce(label, phaseName, extra, dir, firstBuild = false) {
  let result = await implementorCall(label, phaseName, extra, dir, firstBuild)
  while (result && result.status === 'blocked' && rulings.length < MAX_RULINGS) {
    const ruling = await rule(phaseName, result, extra)
    if (ruling === undefined) break
    // 0.7.8: a resume after a ruling that kept the code as it was took 4 minutes and changed no file, and every
    // comp0 resume ran the whole test suite itself (2 of its 4-5 minutes), one because the ruling said to.
    const resume = [
      ...extra,
      `ORCHESTRATOR'S RULING: (this settles what stopped you; the criteria and constraints above already say so, and it overrides "don't edit" and "don't weaken" for the tests it names)\n${ruling.text}`,
      ruling.editsNeeded
        ? 'Your earlier edits are still in the tree: make only the edits the ruling names, and keep what already meets it. Run only the ' +
          'targeted tests and the quick checks; the full checks run as their own step after you, whatever the ruling says.'
        : 'The ruling says the tree as you left it already meets it. Run only the targeted tests for the lines it rewrote; if they pass, ' +
          'change nothing and return status pass at once.',
    ]
    result = await implementorCall(`${label} after ruling`, phaseName, resume, dir)
    // 0.7.8: a resume returned pass with no file touched after a ruling that asked for edits, and the run took it.
    if (result && result.status === 'pass' && ruling.editsNeeded && touchedNothing(result)) {
      note(`${label} after ruling returned pass without touching a file, though the ruling asks for edits; asked once more.`)
      result = await implementorCall(`${label} after ruling, again`, phaseName, [
        ...resume,
        'You returned without changing a file, but the ruling asks for edits. Make them now, or say in the summary why the tree already meets it.',
      ], dir)
      if (result && result.status === 'pass' && touchedNothing(result)) note(`${label} after ruling still changed no file; the ruling's edits may be missing, and the review sees the tree as it is.`)
    }
  }
  return result
}

// One implementor call on the main checkout; a fix round when it isn't the first.
// Undefined when no fix round is left.
async function implement(label, phaseName, extra) {
  if (implementorCalls > 0) {
    if (fixRounds >= MAX_FIX_ROUNDS) return undefined
    fixRounds += 1
    if (fixRounds === MAX_FIX_ROUNDS) log('This is the second fix round, the last one.')
  }
  const firstBuild = implementorCalls === 0
  implementorCalls += 1
  const result = await implementOnce(label, phaseName, firstBuild ? extra : [FIX_ROUND, ...extra], undefined, firstBuild)
  if (!result) return null
  if (result.status === 'blocked') {
    blocked = `${label}: ${result.summary} ${result.open_questions}`
    note(`The implementor is blocked: ${result.summary}`)
  }
  if (!testsTouched) note(`${label} changed no test files; the acceptance criteria require tests.`)
  return result
}

// A checkout of the base commit beside the main one, made while the first implementor
// works. With it, nothing takes the change out of the main checkout to look at the
// base, so the base comparison runs alongside the first reviewer, and the checks
// alongside the second review and the final read. Without it the steps run one
// after another, as in 0.7.8.
let baseDir
const NO_CHECKS = { passed: false, failing: 'the checks step returned nothing', tree: undefined, changed: 0 }
const INSTALL_DEPS =
  'Install its dependencies the way the repo does, from the local cache where the ' +
  'tool allows (pnpm install --prefer-offline, npm ci --prefer-offline, yarn install --immutable, uv sync, bundle install --local, ' +
  'go mod download; nothing for a repo with no dependencies). Never copy or link a dependency folder (node_modules, .venv, vendor) ' +
  'from the main checkout. Copy any other ignored file the checks need (a local env file, a generated config) from the main checkout.'
async function makeBaseCheckout() {
  const made = await agent(
    [
      'From the repo root, make one separate checkout of the base state, for reviewers to run probes on the code as it was. ' +
        'Another agent is editing the main checkout right now: never edit, stash, restore or check out anything in it.',
      `- Run this as one command; it prints the checkout's path:`,
      `  \`c=$(git commit-tree ${base} $(git rev-parse -q --verify HEAD >/dev/null && echo -p HEAD) -m "feature-flow-lite base") && ` +
        'd=$(mktemp -d)/base && git worktree add -q --detach "$d" "$c" && echo "$d"`',
      '- Make it runnable the way the main checkout is, only from what is already on this machine, never from the network: install its ' +
        'dependencies offline from the local cache (pnpm install --offline, npm ci --offline, uv sync --offline, bundle install --local, ' +
        'GOFLAGS=-mod=mod GOPROXY=off go mod download; nothing for a repo with no dependencies). Copy any other ignored file the checks ' +
        'need (a local env file, a generated config) from the main checkout. If the tool has no offline mode or the offline install fails, stop there.',
      `- In it, run ${setup.targeted_check} on one existing test file to show it runs.`,
      '- Report its size on disk: `du -sh <path>`.',
      "Return the checkout's absolute path as path. ok is false if any step failed, with what failed under error. Don't spend more than " +
        'about 4 minutes: if it is not runnable by then, or any step failed, remove it (`git worktree remove --force <path>`) and return ok false.',
    ].join('\n'),
    { ...RUNNER, label: 'base checkout', phase: 'Build', schema: BASE_CHECKOUT },
  )
  const d = made && made.ok ? made.path.trim() : ''
  if (d) {
    baseDir = d
    history.push(`base checkout: ${d} (${made.size.trim()})`)
  } else note(`No base checkout (${made ? made.error || 'no path' : 'no answer'}); the review steps ran one after another.`)
}
async function removeBaseCheckout() {
  if (!baseDir) return
  const d = baseDir
  baseDir = undefined
  await agent(
    `From the repo root, remove this checkout and its temporary folder, then confirm \`git worktree list\` no longer shows it:\n` +
      `- \`git worktree remove --force "${d}" && rm -rf "$(dirname "${d}")"\`\n- \`git worktree prune\`\nReply "done".`,
    { ...RUNNER, label: 'remove base checkout', phase: 'Final read' },
  )
}

let checkRuns = 0
// The last tree of the main checkout that passed the checks and whose review left no
// blocking finding: the only tree besides the base a blocked run may hand over.
let clean
async function runChecks(phaseName, dir) {
  checkRuns += 1
  const result = await agent(
    [
      dir ? `Work in ${dir}, a separate checkout of this repo: cd there first and run everything below there.` : '',
      `From the ${dir ? 'checkout' : 'repo'} root, run each command below once, in order, and report each result. Edit no file.`,
      ...setup.full_checks.map(c => `- ${c}`),
      'For a failing command, quote only the failing lines, at most about 20.',
      baseDir && !dir
        ? "Reviewers run probes in this checkout while you work; their files are named zz_*. They are not this change: a failure that " +
          'names only zz_* files does not count (list it under not_the_change), and never edit, move or delete them. But if a zz_* file ' +
          'stopped a whole package or suite from building or running, so its other tests did not run, set probes_in_the_way to true.'
        : '',
      'A test run can fail for reasons that are not this change: a machine under load, a test killed for memory, a failure already on the base commit. ' +
        'So for a failing test command, re-run only its failing test files, alone, once. For any that still fail, run them again on the base tree: ' +
        (baseDir && !dir
          ? `in ${baseDir}, a separate checkout of the base commit (\`cd ${baseDir} && <the failing test files>\`). Never take the change out of ` +
            'this checkout: reviewers run probes in it at the same time. '
          : `\`p=$(mktemp) && git diff --binary ${base} "$(${SNAPSHOT})" > "$p" && git apply -R "$p" && { <the failing test files>; ` +
            'git apply "$p"; } ; rm -f "$p"` (it takes the change out, runs them, and puts the change back; run `git status --short` after to confirm). ') +
        'List under not_the_change the tests that passed alone or failed the same way on the base tree. The command passed if nothing else failed. ' +
        `Never set aside a test file this change added or edited (\`git diff --name-only ${base} "$(${SNAPSHOT})"\` lists them): ` +
        'a new test that fails under load is flaky, and that is the change\'s to fix, so it stays failing.',
      `Then run this and return its output as tree:\n${SNAPSHOT}`,
      `Return as changed_lines the insertions plus deletions that \`git diff --shortstat ${base} <that tree>\` prints.`,
      `Last, if ${steerFile} exists: return its whole text as steer_text, word for word; set steer_stop to true only if it asks the run to ` +
        `stop; then move it aside with \`mv "${steerFile}" "${steerFile}.read-${checkRuns}"\`. If it doesn't exist, steer_text is empty and steer_stop false.`,
    ]
      .filter(Boolean)
      .join('\n'),
    { ...RUNNER, label: `checks ${checkRuns}${dir ? ` (${dir.split('/').pop()})` : ''}`, phase: phaseName, schema: CHECK_RUN },
  )
  if (!result) return { ...NO_CHECKS }
  for (const r of result.results) {
    if (r.not_the_change.trim()) note(`checks ${checkRuns}: set aside as not this change (${r.command}): ${r.not_the_change.trim()}`)
  }
  if (result.steer_text.trim()) {
    steering.push(result.steer_text.trim())
    note(`Note from the user, read at checks ${checkRuns}: ${result.steer_text.trim()}`)
  }
  if (result.steer_stop) {
    stopRequested = true
    note('The note asks the run to stop; it stops here.')
  }
  const failing = result.results
    .filter(r => !r.passed)
    .map(r => `${r.command}\n${r.failing_lines}`)
    .join('\n\n')
  history.push(`checks ${checkRuns}${dir ? ` in ${dir}` : ''}: ${failing === '' ? 'pass' : `fail: ${failing.slice(0, 300)}`}`)
  return {
    passed: failing === '',
    failing,
    failingCommands: result.results.filter(r => !r.passed).map(r => r.command.trim()),
    tree: result.tree.trim(),
    changed: result.changed_lines,
    probesInTheWay: result.probes_in_the_way === true,
  }
}

// When no fix round is left and the only failing commands are quick checks (lint, format, types),
// one narrow repair outside the fix-round count, then the checks again, before back-to-green.
// (RC0 comp0: a lint warning in a new test line sent the whole last round back and the run ended
// not mergeable.) Test failures go straight to back-to-green.
async function repairQuickChecks(checks, phaseName) {
  const quick = new Set(setup.quick_checks.map(c => c.trim()))
  const failingCommands = checks.failingCommands || []
  if (checks.passed || stopRequested || blocked || !failingCommands.length || !failingCommands.every(c => quick.has(c))) return checks
  note(`Only quick checks failed after the last fix round (${failingCommands.join(', ')}); one call fixed just those, then the checks ran again.`)
  const fixed = await implementorCall(`implementor check repair`, phaseName, [
    'CHECK REPAIR: no fix round is left and only the checks below fail. Fix exactly what they report, in the lines they name, with the ' +
      `smallest edit: change no behavior and no test's assertions, and add nothing else. A formatter or auto-fixer is the project's own ` +
      `(the one the failing check runs) and runs only on the files it names, never on the whole repo or on lines the change did not touch ` +
      `(\`git diff --name-only ${base} "$(${SNAPSHOT})"\` lists the change's files). Then run ${failingCommands.join(' && ')} until they pass.\n${checks.failing}`,
  ])
  if (!fixed || fixed.status === 'blocked') return checks
  return await runChecks(phaseName)
}

// Checks, and failing checks back to the implementor while fix rounds are left.
async function checkAndFix(phaseName, first) {
  let checks = first || (await runChecks(phaseName))
  while (!checks.passed && !blocked && !stopRequested) {
    const fixed = await implement(`implementor fix ${fixRounds + 1}`, phaseName, [`FAILING CHECKS: (fix these)\n${checks.failing}`])
    if (fixed === undefined) break
    checks = await runChecks(phaseName)
  }
  return checks
}

// Put the main checkout back to an earlier snapshot.
async function restoreTree(tree, label, phaseName) {
  const done = await agent(
    [
      `Put the working tree back to tree ${tree}, which is how it was at an earlier step. Edit nothing else.`,
      `- Files added since: \`git diff --name-only --diff-filter=A ${tree} "$(${SNAPSHOT})"\`. Delete each.`,
      `- Every other changed file: \`git diff --name-only --diff-filter=a ${tree} "$(${SNAPSHOT})"\`, then ` +
        `\`git restore --source=${tree} --worktree -- <those paths>\`.`,
      `- Confirm \`${diffSince(tree)}\` prints nothing, then run this and return its output as tree:\n${SNAPSHOT}`,
    ].join('\n'),
    { ...RUNNER, label, phase: phaseName, schema: TREE },
  )
  if (!done || done.tree.trim() !== tree) note(`${label}: the tree did not come back to ${tree}; check \`${diffSince(tree)}\`.`)
}

// A blocked end hands over only a tree the run can stand behind: the last one that
// passed the checks with no blocking review finding left (clean), or else the base
// tree. Edits the blocked implementor left, and code the reviewers marked blocking,
// come out; the rejected tree stays in git's objects and the report says how to bring
// it back. (0.7.7 handed over a tree whose review was still blocking because its checks
// passed.) A rerun with the user's answer then starts from a tree with nothing rejected in it.
async function finishBlocked(phaseName, extra) {
  const target = clean || base
  const where = clean
    ? 'the last tree that passed the checks with no blocking review finding'
    : 'the base tree: no change from this run is kept'
  const snap = await agent(`Edit no file. Run this and return its output as tree:\n${SNAPSHOT}`, {
    ...RUNNER,
    label: 'snapshot after blocked',
    phase: phaseName,
    schema: TREE,
  })
  const now = snap ? snap.tree.trim() : ''
  if (now === target) {
    return await finish('blocked', {
      blocked,
      ...extra,
      checks_passed: clean ? true : undefined,
      tree_state: `the run ended blocked on ${where}; nothing a review rejected or no review saw is in it`,
    })
  }
  if (!now) {
    // Without the tree's hash the rejected edits couldn't be brought back, so they stay; the report says so.
    note('The run ended blocked and the tree could not be snapshotted, so it was left as it is; it holds edits no review cleared.')
    return await finish('blocked', {
      blocked,
      ...extra,
      checks_passed: undefined,
      tree_state: 'the run ended blocked and the tree still holds edits no review cleared (it could not be snapshotted to set them aside)',
    })
  }
  const bringBack = `git diff --binary ${target} ${now} | git apply`
  const rejected = [...(extra.open_blocking || [])]
  note(`The run ended blocked with edits no review cleared${rejected.length ? ` (${rejected.length} blocking finding(s) open)` : ''}, so they were taken out: the tree is back to ${where}. The rejected tree is ${now}; to bring it back: \`${bringBack}\``)
  await restoreTree(target, clean ? 'back to last clean tree' : 'back to base tree', phaseName)
  return await finish('blocked', {
    blocked,
    ...extra,
    open_blocking: [],
    open_final_read: clean ? extra.open_final_read : [],
    rejected_change: {
      tree: now,
      bring_back: bringBack,
      diff_command: `git diff ${target} ${now}`,
      blocking_findings: rejected,
      final_read: clean ? [] : extra.open_final_read || [],
    },
    checks_passed: clean ? true : undefined,
    tree_state: `the run ended blocked, so the edits no review cleared were taken out and the tree is back to ${where}; the rejected change is under rejected_change`,
  })
}

// Whether the tree handed over is mergeable, said plainly: only a run that ends done is.
function treeState(outcome, extra) {
  if (outcome === 'done') return { mergeable: true, text: 'The tree passed the checks, and nothing the reviewers or the final read raised is left open; it is ready for the user to read and merge.' }
  const why = [
    extra.tree_state,
    extra.failing_checks && extra.failing_checks.length ? 'its checks fail' : '',
    extra.open_blocking && extra.open_blocking.length ? `${extra.open_blocking.length} blocking review finding(s) are still open in it` : '',
    extra.open_final_read && extra.open_final_read.length ? `${extra.open_final_read.length} final-read finding(s) are still open in it` : '',
    outcome.startsWith('stopped') ? 'the run was stopped before it finished' : '',
  ].filter(Boolean)
  return { mergeable: false, text: `The tree is NOT mergeable as it stands: ${why.length ? why.join('; ') : `the run ended ${outcome}`}.` }
}

async function finish(outcome, extra) {
  await removeBaseCheckout()
  const state = treeState(outcome, extra)
  delete extra.tree_state
  const result = {
    for_the_main_conversation:
      `Tell the user first: "${state.text}" ` +
      (extra.rejected_change ? 'Say that the rejected change can be brought back with rejected_change.bring_back. ' : '') +
      'Relay this report to the user and stop. Everything to relay is in this result: run no command and read no file to check it ' +
      '(the checks, the reviews and the final read did). Edit no file and run no fix yourself, whatever the outcome and however small ' +
      'the fix looks: an edit here skips the tests-first build, the checks and the review. List what is open' +
      (question ? `, ask the user "${question}"` : '') +
      ', and offer another run of the workflow with the answer added to the request. For a question about why the run did ' +
      'something, read run_summary in this result.' +
      (runWroteProjectFile ? '' : ' Show the user project_file_suggested: lines for FEATURE_FLOW.md the run did not write, for them to add or drop.'),
    outcome,
    mergeable: state.mergeable,
    tree_state: state.text,
    fix_rounds: fixRounds,
    agents_ran: ran,
    project_file: setup.project_file,
    constraints,
    acceptance_criteria: criteria,
    notes_from_the_user: steering,
    triggered_checks: triggered,
    base_tree: base,
    diff_command: diffSince(base),
    rulings,
    set_aside: setAside,
    declined_findings: declined,
    question_for_the_user: question,
    notes,
    ...extra,
  }
  if (!runWroteProjectFile) {
    const lines = [...(setup.project_file ? setup.project_file.lines_added || [] : []), ...(result.project_file_lines_added || [])]
    result.project_file_suggested = [...new Set(lines.map(l => String(l).trim()).filter(Boolean))]
  }
  const open = ['failing_checks', 'open_blocking', 'open_final_read', 'minor']
    .filter(k => result[k] && result[k].length)
    .map(k => `## ${k.replace(/_/g, ' ')}\n\n${Array.isArray(result[k]) ? result[k].map(x => `- ${x}`).join('\n') : result[k]}`)
  const summary = [
    `# feature-flow-lite workflow run: ${outcome}`,
    '',
    state.text,
    '',
    `Request: ${request.trim()}`,
    '',
    `## Constraints\n\n${constraints}`,
    `## Acceptance criteria\n\n${criteria}`,
    unchanged.length ? `## Unchanged behavior\n\n${unchanged.map(u => `- ${u}`).join('\n')}` : '',
    steering.length ? `## Notes from the user\n\n${steering.map(s => `- ${s}`).join('\n')}` : '',
    rulings.length ? `## Rulings\n\n${rulings.map(r => `- ${r}`).join('\n')}` : '',
    declined.length ? `## Findings the implementor declined (not fixed; check them)\n\n${declined.map(r => `- ${r}`).join('\n')}` : '',
    setAside.length ? `## Lines the implementor set aside (the criteria step's own, giving way to a higher-ranked line)\n\n${setAside.map(r => `- ${r}`).join('\n')}` : '',
    `## What ran\n\n${history.map(h => `- ${h}`).join('\n')}`,
    ...open,
    result.rejected_change
      ? `## Rejected change (taken out of the tree)\n\nTree ${result.rejected_change.tree}; see it with \`${result.rejected_change.diff_command}\`, bring it back with \`${result.rejected_change.bring_back}\`.` +
        [...result.rejected_change.blocking_findings, ...result.rejected_change.final_read].map(x => `\n- ${x}`).join('')
      : '',
    notes.length ? `## Notes\n\n${notes.map(n => `- ${n}`).join('\n')}` : '',
    result.project_file_suggested && result.project_file_suggested.length
      ? `## Suggested lines for FEATURE_FLOW.md (not written)\n\n${result.project_file_suggested.map(l => `- ${l}`).join('\n')}`
      : '',
    `## The change\n\n\`${diffSince(base)}\``,
  ]
    .filter(Boolean)
    .join('\n\n')
  result.run_summary = summary
  return result
}

// ---- Build ---------------------------------------------------------------

// The first build `n` times over in parallel checkouts. Keeps the one that passes
// the checks with the fewest blocking review findings, applies it to the main
// checkout and returns its checks and review; undefined when it couldn't run.
async function buildInParallel(n) {
  const prep = await agent(
    [
      `From the repo root, make ${n} separate checkouts of the base state, for builds that run side by side:`,
      `- Run this as one command; it prints the checkouts' paths:`,
      `  \`c=$(git commit-tree ${base} $(git rev-parse -q --verify HEAD >/dev/null && echo -p HEAD) -m "feature-flow-lite base") &&\``,
      `  \`for i in ${Array.from({ length: n }, (_, i) => i + 1).join(' ')}; do d=$(mktemp -d)/build-$i && git worktree add -q --detach "$d" "$c" && echo "$d"; done\``,
      `- Make each one runnable the way the main checkout is. ${INSTALL_DEPS}`,
      `- In each, run ${setup.targeted_check} on one existing test file to show it runs.`,
      'Return the checkouts\' absolute paths, in order, under dirs. ok is false if any step failed, with what failed under error.',
    ].join('\n'),
    { ...RUNNER, label: 'parallel checkouts', phase: 'Build', schema: WORKTREES },
  )
  const dirs = prep && prep.ok ? prep.dirs.map(d => d.trim()).filter(Boolean) : []
  const removeAll = async ds =>
    ds.length &&
    agent(
      `From the repo root, remove these build checkouts and their temporary folders, then confirm \`git worktree list\` no longer shows them:\n` +
        ds.map(d => `- \`git worktree remove --force "${d}" && rm -rf "$(dirname "${d}")"\``).join('\n') +
        '\n- `git worktree prune`\nReply "done".',
      { ...RUNNER, label: 'remove checkouts', phase: 'Build' },
    )
  if (dirs.length < 2) {
    note(`Parallel checkouts couldn't be made (${prep ? prep.error || 'fewer than two' : 'no answer'}); building once in the main checkout.`)
    await removeAll(dirs)
    return undefined
  }

  implementorCalls = 1
  const results = await parallel(dirs.map((d, i) => () => implementOnce(`implementor ${i + 1} of ${dirs.length}`, 'Build', [], d, true)))
  const builds = []
  for (const [i, d] of dirs.entries()) {
    const r = results[i]
    if (!r || r.status === 'blocked') continue
    if (stopRequested) break
    builds.push({ i, dir: d, result: r, checks: await runChecks('Build', d) })
  }
  if (builds.length === 0) {
    const stuck = results.find(r => r && r.status === 'blocked')
    blocked = stuck ? `implementor: ${stuck.summary} ${stuck.open_questions}` : 'every parallel build returned nothing'
    note(`No parallel build finished: ${blocked}`)
    await removeAll(dirs)
    return { checks: { passed: false, failing: blocked, tree: base, changed: 0 }, review: undefined }
  }

  const passing = builds.filter(b => b.checks.passed)
  if (passing.length > 1 && !stopRequested) {
    const reviews = await parallel(
      passing.map(b => () =>
        agent(handoff('reviewer', [`THE CHANGE: \`${diffSince(base)}\` (run it in your checkout)`], b.dir), {
          ...ROLES.reviewer,
          label: `reviewer, build ${b.i + 1}`,
          phase: 'Build',
          schema: RESULT,
        }),
      ),
    )
    passing.forEach((b, k) => {
      b.review = reviews[k]
      b.blocking = reviews[k] ? blockingOf(reviews[k]).length : Infinity
    })
    ran.push(...passing.map(() => 'reviewer'))
  }
  const pool = passing.length ? passing : builds
  pool.sort((a, b) => (a.blocking ?? 0) - (b.blocking ?? 0) || a.checks.changed - b.checks.changed || a.i - b.i)
  const pick = pool[0]
  const why = passing.length > 1
    ? `${passing.length} passed the checks; build ${pick.i + 1} had the fewest blocking review findings (${pool.map(b => `build ${b.i + 1}: ${b.blocking}`).join(', ')}), then the smallest diff.`
    : passing.length === 1
      ? `only build ${pick.i + 1} passed the checks.`
      : `none passed the checks; build ${pick.i + 1} goes on to the fix rounds.`
  note(`Parallel builds: kept build ${pick.i + 1} of ${dirs.length}: ${why}`)
  history.push(`kept build ${pick.i + 1}: ${why}`)
  if (pick.result.files_touched.some(isTestFile)) testsTouched = true
  else note(`Build ${pick.i + 1} changed no test files; the acceptance criteria require tests.`)

  const applied = await agent(
    [
      `Copy build ${pick.i + 1}'s change from its checkout, ${pick.dir}, into the main checkout (the current folder, the repo root). Edit nothing else.`,
      `1. In the main checkout, run the snapshot below. If it doesn't print ${base}, put the main checkout back first: delete the files ` +
        `\`git diff --name-only --diff-filter=A ${base} "$(${SNAPSHOT})"\` lists and run \`git restore --source=${base} --worktree -- <path>\` ` +
        `for each one \`git diff --name-only --diff-filter=a ${base} "$(${SNAPSHOT})"\` lists.`,
      `2. \`p=$(mktemp) && (cd "${pick.dir}" && git diff --binary ${base} "$(${SNAPSHOT})") > "$p" && git apply --whitespace=nowarn "$p"; rm -f "$p"\``,
      `3. Run the snapshot in the main checkout and return it as main_tree; run it in ${pick.dir} and return it as build_tree.`,
      `Snapshot:\n${SNAPSHOT}`,
    ].join('\n'),
    { ...RUNNER, label: `apply build ${pick.i + 1}`, phase: 'Build', schema: APPLIED },
  )
  await removeAll(dirs)
  if (!applied || applied.main_tree.trim() !== applied.build_tree.trim() || applied.main_tree.trim() !== pick.checks.tree) {
    note(`Applying build ${pick.i + 1} didn't reproduce its tree exactly${applied ? ` (${applied.did})` : ''}; the checks run again on the main checkout.`)
    return { checks: await checkAndFix('Build'), review: undefined }
  }
  if (!pick.checks.passed) return { checks: await checkAndFix('Build'), review: undefined }
  return { checks: pick.checks, review: pick.review }
}

// The triggered checks, picked from the diff by a runner, once.
let triggerPicked = false
async function pickTriggered() {
  triggerPicked = true
  if (catalog.size === 0) return
  const titles = [...catalog.keys()]
  const picked = await agent(
    [
      `Read the change: \`${diffSince(base)}\`. Then read each check below and pick every one whose Trigger the diff matches. ` +
        "Usually 2 to 5 match; don't pick one that doesn't.",
      '',
      ...[...catalog.values()],
    ].join('\n'),
    {
      ...RUNNER,
      label: 'triggered checks',
      phase: 'Review',
      schema: {
        type: 'object',
        properties: { titles: { type: 'array', items: { type: 'string', enum: titles } } },
        required: ['titles'],
      },
    },
  )
  if (picked) triggered = titles.filter(t => triggered.includes(t) || picked.titles.includes(t))
}

// From here a base checkout may exist; it is removed on every way out (finish() removes it too).
try {
phase('Build')
let checks
let firstReview
// A single build goes to the simplifier before any check run: the checks run once,
// on the simplified tree, and only if they fail does the simplifier's work come out.
let unchecked = false
const parallelBuild = CANDIDATES > 1 && setup.existing_codebase ? await buildInParallel(CANDIDATES) : undefined
if (parallelBuild) {
  checks = parallelBuild.checks
  firstReview = parallelBuild.review
} else {
  // The base checkout is made while the implementor works, off the critical path.
  await parallel([
    () => implement('implementor', 'Build', []),
    ...(setup.existing_codebase ? [() => makeBaseCheckout()] : []),
  ])
  if (blocked) return await finishBlocked('Build', {})
  unchecked = true
}
if (!unchecked) {
  if (blocked) return await finishBlocked('Build', {})
  if (stopRequested) return await finish('stopped by the user', { checks_passed: checks.passed })
  if (!checks.passed) return await finish('checks failing', { failing_checks: checks.failing })
}

// ---- Simplify ------------------------------------------------------------

// With a base checkout, the reviewer and the base comparison run at the same time in
// the main checkout, and neither takes the change out of it.
const shared = () =>
  baseDir
    ? 'SHARED CHECKOUT: another agent runs probes or checks in this checkout at the same time. Never take the change out of it, stash ' +
      'it, or edit its files (to break the code, edit a copy); name any probe file you put in the repo zz_<something> and delete it ' +
      `before you finish. The code as it was before the change is checked out at ${baseDir}, its dependencies installed: to see how ` +
      'something behaved before, or whether a test fails without the change, copy the probe or test to the same path there and run it ' +
      `there. Copy in only probes and tests, never a source file of the change. When done, delete every file you added there (zz_ ` +
      `probes and any test you copied in) and put back any file you overwrote (\`git -C "${baseDir}" checkout -- <path>\`): the next ` +
      'agent there must find the base tree as it was.'
    : ''
const firstReviewer = () =>
  agent(handoff('reviewer', [`THE CHANGE: \`${diffSince(base)}\``, shared()]), {
    ...ROLES.reviewer,
    label: 'reviewer',
    phase: 'Review',
    schema: RESULT,
  })
const baseSide = () =>
  baseDir
    ? `To run on the base tree: copy the probe to the same path in ${baseDir}, a separate checkout of the base commit with its ` +
      'dependencies installed, and run it there. Never take the change out of this checkout: the other reviewer runs probes in it now. ' +
      'Name probe files you put in either checkout `zz_base_`; delete them before you finish.'
    : `To run on the base tree: \`p=$(mktemp) && git diff --binary ${base} "$(${SNAPSHOT})" > "$p" && git apply -R "$p" && { <run the probe>; git apply "$p"; } ; rm -f "$p"\`, ` +
      'then `git status --short` to confirm the change is back. Keep probe files out of that diff: outside the repo from `mktemp -d`, or, where the ' +
      'runner has to find them, created after taking the change out and named `zz_base_`; delete them before you finish.'
// The base comparison: what should not change, run before and after.
const baseComparison = () => agent(
  [
    'ROLE: base comparison. Another reviewer red-teams what the change adds. You check that what it should not change did not: ' +
      'the same probe gives the same result on the base tree and on the change.',
    `GOAL: ${setup.goal}`,
    `ACCEPTANCE CRITERIA: (the changes the request asks for)\n${criteria}`,
    notesBlock(),
    setup.approved_differences.trim() ? `APPROVED DIFFERENCES: ${setup.approved_differences.trim()}` : '',
    `BEHAVIOR THAT MUST STAY AS ON THE BASE COMMIT:\n${unchanged.length ? unchanged.map(u => `- ${u}`).join('\n') : '- (none listed)'}`,
    `Add what the code the change edits does today that the request doesn't ask to change: read \`${diffSince(base)}\` for the edited functions and their callers.`,
    `CHECKS: run it with: ${setup.run_it}; run one test file with: ${setup.targeted_check}. The full checks have passed; don't re-run them.`,
    '',
    'For each behavior, write the smallest probe that observes it, run it on the change, then on the base tree, and compare. ' + baseSide(),
    'Report what changed. A probe whose result differs between the base tree and the change, where the criteria and approved differences ' +
      'don\'t ask for the difference, is [blocking]: give the probe, then "Base: <result>" and "Change: <result>". A difference the criteria ' +
      'or approved differences ask for is not a finding. Behavior that is new, with no counterpart on the base tree to compare, is not yours ' +
      'to judge (the other reviewer covers it): at most [minor]. Behavior that is the same is not a finding.',
  ]
    .filter(Boolean)
    .join('\n'),
  { ...ROLES.reviewer, label: 'base comparison', phase: 'Review', schema: RESULT },
)

phase('Simplify')
let beforeSimplify = checks && checks.tree
let earlyReview // [review, base comparison], when they ran alongside the first check run
let finalEarly // the final read, when it ran alongside the first review
// Where the final read runs: alongside the first review (its findings go to fix round 1 and the
// second reviewer re-checks them), or, when false, alongside the second review (0.7.8's layout: its
// findings go to the last, unreviewed round, and fix round 1 gets only the reviewers' findings).
const FINAL_READ_IN_ROUND_1 = false
const FIRST_ROUND_LINE =
  'The reviewers are reviewing this same tree now, and every finding, theirs and yours, goes to the next fix round; a reviewer re-checks yours after it.'
if (unchecked) {
  const snap = await agent(`Edit no file. Run this and return its output as tree:\n${SNAPSHOT}`, {
    ...RUNNER,
    label: 'snapshot before simplifier',
    phase: 'Simplify',
    schema: TREE,
  })
  beforeSimplify = snap ? snap.tree.trim() : undefined
}
// Picking the triggered checks only reads the diff (the simplifier changes no behavior), so on a
// single build it runs alongside the simplifier, off the path.
const [simplified] = await parallel([
  () => simplify(),
  ...(unchecked ? [() => pickTriggered()] : []),
])
function simplify() {
  return agent(
  [
    `GOAL: ${setup.goal}`,
    `ACCEPTANCE CRITERIA:\n${criteria}`,
    notesBlock(),
    `The change is: ${diffSince(base)}`,
    `Targeted tests: ${setup.targeted_check}`,
    'Tests count too: merge new tests that check the same thing, and cut stress loops, multi-megabyte inputs and thousands of ' +
      'generated cases down to what still fails on a regression. Every criterion and hostile input keeps a test that fails if it breaks.',
  ]
    .filter(Boolean)
    .join('\n'),
  { ...ROLES.simplifier, label: 'simplifier', phase: 'Simplify', schema: RESULT },
  )
}
ran.push('simplifier')
if (simplified) history.push(`simplifier: ${simplified.summary}`)
const simplerTouched = Boolean(simplified && simplified.files_touched.length > 0)
if (unchecked) {
  // Picking the triggered checks only reads the diff, so it runs alongside the first check run. With a
  // base checkout the whole first review starts there too, on a snapshot of the simplified tree
  // (nothing takes the change out of the main checkout): reviewer, base comparison and, with
  // FINAL_READ_IN_ROUND_1, the final read. It counts only if the checks pass, since a failing
  // tree gets fixed and reviewed afresh.
  const snap1 = baseDir && !stopRequested
    ? await agent(`Edit no file. Run this and return its output as tree:\n${SNAPSHOT}`, { ...RUNNER, label: 'snapshot after simplifier', phase: 'Simplify', schema: TREE })
    : undefined
  const tree1 = snap1 ? snap1.tree.trim() : ''
  const [ran1, both1, read1] = await parallel([
    () => runChecks('Simplify'),
    async () => {
      if (!triggerPicked) await pickTriggered()
      return tree1 ? await parallel([firstReviewer, baseComparison]) : undefined
    },
    async () => (tree1 && FINAL_READ_IN_ROUND_1 ? await finalRead(tree1, FIRST_ROUND_LINE) : undefined),
  ])
  checks = ran1 || { ...NO_CHECKS }
  // A reviewer's probe kept part of the suite from running: run the checks again now that the reviewers are done.
  if (checks.probesInTheWay && !stopRequested) {
    note(`A reviewer's probe file kept part of checks ${checkRuns} from running, so they ran again after the review.`)
    checks = await runChecks('Simplify')
  }
  if (tree1 && checks.passed) {
    if (checks.tree && checks.tree !== tree1) note(`The tree moved while checks ${checkRuns} ran (${tree1} before, ${checks.tree} after); the run goes on from ${tree1}.`)
    checks = { ...checks, tree: tree1 }
    earlyReview = both1 || [undefined, undefined]
    finalEarly = read1 || undefined
  } else if (tree1) note(`The first review${FINAL_READ_IN_ROUND_1 ? ' and final read' : ''} ran alongside a check run that failed, so ${FINAL_READ_IN_ROUND_1 ? 'they were' : 'it was'} set aside; ${FINAL_READ_IN_ROUND_1 ? 'they run' : 'it runs'} again once the checks pass.`)
  if (!checks.passed && simplerTouched && beforeSimplify && !stopRequested) {
    note("The checks failed after the simplifier, so its edits were undone and the checks run again on the implementor's tree.")
    await restoreTree(beforeSimplify, 'revert simplifier', 'Simplify')
    checks = await runChecks('Simplify')
  }
  if (!checks.passed && !stopRequested) checks = await checkAndFix('Build', checks)
  if (blocked) return await finishBlocked('Build', {})
  if (stopRequested) return await finish('stopped by the user', { checks_passed: checks.passed })
  if (!checks.passed) return await finish('checks failing', { failing_checks: checks.failing })
} else if (simplerTouched) {
  checks = await runChecks('Simplify')
  if (!checks.passed) {
    note('The simplifier broke the checks; its edits were reverted.')
    await restoreTree(beforeSimplify, 'revert simplifier', 'Simplify')
    checks = { passed: true, failing: '', tree: beforeSimplify, changed: checks.changed }
  }
}
if (stopRequested) return await finish('stopped by the user', { checks_passed: checks.passed })

// ---- Review --------------------------------------------------------------

phase('Review')
if (!triggerPicked) await pickTriggered()
// From here on TRIGGERED CHECKS is fixed too.

// The first review: the kept parallel build's (made before the simplifier, which
// changes no behavior), or a fresh one.
let review = firstReview
let compared
if (earlyReview) {
  ;[review, compared] = earlyReview
  ran.push('reviewer')
} else if (!review && baseDir) {
  ;[review, compared] = await parallel([firstReviewer, baseComparison])
  ran.push('reviewer')
} else {
  if (!review) {
    review = await firstReviewer()
    ran.push('reviewer')
  }
  if (setup.existing_codebase) compared = await baseComparison()
}
let blocking = blockingOf(review)
if (review) history.push(`review: ${blocking.length} blocking: ${blocking.join(' | ').slice(0, 600)}`)
if (setup.existing_codebase) ran.push('base comparison')
if (compared) {
  // Only a reproduced base/change difference blocks; anything else it marked
  // blocking (new behavior with nothing to compare) is reported as minor.
  const reproduced = f => /\bbase\b[^:]*:/i.test(f.text) && /\bchange\b[^:]*:/i.test(f.text)
  for (const f of compared.findings) if (f.tag === 'blocking' && !reproduced(f)) f.tag = 'minor'
  const moved = compared.findings.filter(f => f.tag === 'blocking').map(f => `(base comparison) ${f.text}`)
  history.push(`base comparison: ${moved.length} blocking${moved.length ? `: ${moved.join(' | ').slice(0, 600)}` : ''}`)
  blocking = [...blocking, ...moved]
}
if (review && (compared || !setup.existing_codebase) && blocking.length === 0) clean = checks.tree
const minor = () => [
  ...(review ? review.findings.filter(f => f.tag === 'minor').map(f => f.text) : []),
  ...(compared ? compared.findings.filter(f => f.tag === 'minor').map(f => `(base comparison) ${f.text}`) : []),
]

// The final read of one tree. It reads the tree by its hash, never the working tree,
// so it can run while a reviewer takes the change out and puts it back, and it writes
// no file: lines for FEATURE_FLOW.md come back and are written after it (if at all).
function finalRead(tree, open) {
  ran.push('final read')
  return agent(
    [
      'You are the orchestrator of a feature-flow-lite run, doing its final read. Edit no file.',
      `Read the whole change as a maintainer reviewing it would: \`git diff ${base} ${tree}\`. Read any file as it is in the change with ` +
        `\`git show ${tree}:<path>\`, not from the working tree: another agent may be using it. Read the diff once; open a whole file ` +
        'only where a hunk needs more context, and the sibling only where FILES leaves the comparison open. Run no tests or probes: the reviewers do.',
      `FILES: (the sibling first; what the criteria step learned about this repo; read code beyond the diff only where the diff needs it)\n${files}`,
      `CONSTRAINTS: ${constraints}`,
      `ACCEPTANCE CRITERIA:\n${criteria}`,
      notesBlock(),
      open,
      'Read it against the sibling and the hostile inputs. Under send_back, list only what that maintainer would block the merge on: a wrong ' +
        "behavior or edge case, anything that throws, crashes or corrupts state in an environment the repo supports or its users plausibly " +
        "run, a capability the sibling has that this lacks, a missing or weak test that would let a criterion or hostile input break " +
        "unnoticed, duplicate tests, code or tests well past the sibling's size (PROPORTION), a docs sentence the code doesn't back, an " +
        'over-scoped part or an edit to an unrelated line. One item per problem, naming the hunk (file and lines) and the code change that ' +
        'fixes it; where the code falls short of the criteria or the sibling, ask for the code to do it, not for the docs or a docstring to ' +
        'stop claiming it. Leave out of send_back what would not block the merge (naming, style, a cleaner structure, a cosmetic difference ' +
        'in a rare setup) and anything the lint, format or type checks decide; put the first kind under remarks, one line each, for the summary.',
      'Then work out one line for FEATURE_FLOW.md at the repo root per thing this run taught it (a check CI runs that it didn\'t list, a convention ' +
        'you caught here, a finding that will recur; a miss a diff can show and a probe can reproduce goes in the Reviewer checklist with its ' +
        'trigger). Do not edit it: list each line under project_file_lines_added as "<section heading>: <line>". ' +
        (runWroteProjectFile
          ? 'This run wrote the file, so the lines are added to it after you.'
          : 'The file was there before this run, so it is the user\'s and an edit would land in the change; the lines go to the user to add.'),
    ]
      .filter(Boolean)
      .join('\n'),
    { label: 'final read', phase: 'Final read', schema: FINAL_READ },
  ).then(read => {
    // Remarks are reported, never sent to a fix round (RC1 comp0 sent 7 items to fix 1, a lint-comment
    // request and a cosmetic rare-setup case among them).
    for (const r of (read && Array.isArray(read.remarks) ? read.remarks : [])) if (String(r).trim()) note(`Final read remark (not sent back): ${String(r).trim()}`)
    return read
  })
}
let early // the final read, when it ran alongside the second review
let lastGreen // with the overlapped round: the last tree that passed, when the round's checks fail
let reopened = [] // findings sent to fix round 1, open again if the tree goes back to before it
let reopenedFinal = []
// The final read's findings still to fix. When it ran alongside the first review they go to fix
// round 1 with the reviewers', and the second reviewer checks they were done; a second round with
// nothing blocking and passing checks then ends the run after one fix round.
let sendBack = []
let projectLinesWritten = false
if (finalEarly) {
  await writeProjectLines(finalEarly)
  sendBack = finalEarly.send_back
  history.push(`final read (alongside the first review): ${sendBack.length} to send back${sendBack.length ? `: ${sendBack.join(' | ').slice(0, 600)}` : ''}`)
}

// Without an early final read, the last fix round is kept for it: what the review loop leaves
// open goes to it together with the final read's findings.
while ((blocking.length > 0 || sendBack.length > 0) && !blocked && !stopRequested && fixRounds < MAX_FIX_ROUNDS - 1) {
  const before = checks.tree
  const fixed = await implement(`implementor fix ${fixRounds + 1}`, 'Review', [
    blocking.length ? `REVIEWER'S BLOCKING FINDINGS: (the reviewers' own words; fix each one. A path under a temporary build-N checkout means the same file here.)\n${blocking.map(b => `- ${b}`).join('\n')}` : '',
    sendBack.length ? `FINAL READ FINDINGS: (a maintainer's read of the whole change; fix each one)\n${sendBack.map(b => `- ${b}`).join('\n')}` : '',
    NAMED_TESTS,
  ].filter(Boolean))
  if (fixed === undefined) break
  if (blocked) break
  const sent = blocking
  const sentFinal = sendBack
  sendBack = []
  const reviewRound = () => agent(
    handoff('reviewer', [
      `ROUND 2: review only the hunks that changed: \`${diffSince(before)}\`. The whole change: \`${diffSince(base)}\`.`,
      sent.length ? `YOUR EARLIER BLOCKING FINDINGS: (re-run the probe behind each, on the base tree too for a base comparison one${baseDir ? ', in the base checkout' : ''}; say which now pass)\n${sent.map(b => `- ${b}`).join('\n')}` : '',
      sentFinal.length ? `ALSO SENT TO FIX ROUND 1, from a maintainer's read of the whole change: (check each was done; one that wasn't is [blocking])\n${sentFinal.map(b => `- ${b}`).join('\n')}` : '',
      'One that still reproduces stays [blocking], however defensible the new behavior looks: only the acceptance criteria and the ' +
        'approved differences approve a difference from the base tree, and you are not the one to approve it.',
      shared(),
    ]),
    { ...ROLES.reviewer, label: `reviewer round ${fixRounds + 1}`, phase: 'Review', schema: RESULT },
  )
  const sentLine = `SENT TO FIX ROUND 1, being re-checked by a reviewer now: (don't repeat these)\n${sent.map(b => `- ${b}`).join('\n')}`
  // With a base checkout nobody takes the change out of the main checkout, so the last review round's
  // checks, review and final read all run at once on one snapshot. Failing checks join the findings
  // for the last fix round, and back-to-green then goes to the tree before this round.
  if (baseDir && fixRounds >= MAX_FIX_ROUNDS - 1 && !stopRequested) {
    const snap = await agent(
      `Edit no file here. First put the base checkout back as it was, for the next reviewer: \`git -C "${baseDir}" checkout -- . && ` +
        `git -C "${baseDir}" clean -fdq\` (installed dependencies stay: they are ignored). Then run this here and return its output as tree:\n${SNAPSHOT}`, {
      ...RUNNER,
      label: 'snapshot for review round',
      phase: 'Review',
      schema: TREE,
    })
    const tree = snap ? snap.tree.trim() : ''
    if (tree) {
      // The runtime runs two agents at a time, in the order they are asked for. The reviewer and the final
      // read take longest and vary most, so they start first and the checks take the first free slot.
      let r, f, ran3
      if (finalEarly) [r, ran3] = await parallel([reviewRound, () => runChecks('Review')])
      else [r, f, ran3] = await parallel([reviewRound, () => finalRead(tree, sentLine), () => runChecks('Review')])
      let c = ran3 || { ...NO_CHECKS }
      if (c.probesInTheWay && !stopRequested) {
        note(`A reviewer's probe file kept part of checks ${checkRuns} from running, so they ran again after the review.`)
        c = await runChecks('Review')
      }
      if (c.tree && c.tree !== tree) note(`The tree moved while checks ${checkRuns} ran (${tree} before, ${c.tree} after); the run goes on from ${tree}.`)
      checks = { ...c, tree }
      review = r
      if (!finalEarly) early = { result: f }
      ran.push('reviewer')
      blocking = blockingOf(review)
      if (!checks.passed) {
        lastGreen = before
        reopened = sent
        reopenedFinal = sentFinal
      } else if (review && blocking.length === 0) clean = tree
      if (review) history.push(`review round ${fixRounds + 1}: ${blocking.length} blocking: ${blocking.join(' | ').slice(0, 600)}`)
      continue
    }
  }
  checks = await checkAndFix('Review')
  if (!checks.passed && fixRounds >= MAX_FIX_ROUNDS) checks = await repairQuickChecks(checks, 'Review')
  if (!checks.passed) {
    // Back to green: the last tree that passed, with these findings open.
    note(`The fix rounds left the checks failing and none is left, so their edits were undone; the findings they were sent stay open. What failed: ${checks.failing.slice(0, 400)}`)
    await restoreTree(before, 'back to last passing tree', 'Review')
    checks = { passed: true, failing: '', tree: before, changed: 0 }
    sendBack = sentFinal
    break
  }
  if (stopRequested) break
  // The loop ends after this review, and the final read comes next whatever it finds, so the
  // final read reads the same tree at the same time. It skips what fix round 1 was sent, which
  // this review re-checks.
  if (fixRounds >= MAX_FIX_ROUNDS - 1 && !finalEarly) {
    const both = await parallel([
      reviewRound,
      () => finalRead(checks.tree, sentLine),
    ])
    review = both[0]
    early = { result: both[1] }
  } else review = await reviewRound()
  ran.push('reviewer')
  blocking = blockingOf(review)
  if (review && blocking.length === 0) clean = checks.tree
  if (review) history.push(`review round ${fixRounds + 1}: ${blocking.length} blocking: ${blocking.join(' | ').slice(0, 600)}`)
}
if (blocked) return await finishBlocked('Review', { open_blocking: blocking, open_final_read: sendBack, minor: minor() })
if (stopRequested) return await finish('stopped by the user', { open_blocking: blocking, minor: minor(), checks_passed: checks.passed })

// ---- Final read ----------------------------------------------------------

phase('Final read')
// Already read alongside the first review, or read now (alongside the second review, or alone).
const final = finalEarly || (early
  ? early.result
  : await finalRead(
      checks.tree,
      blocking.length ? `OPEN BLOCKING FINDINGS: (they go to the last fix round with yours; don't repeat them)\n${blocking.map(b => `- ${b}`).join('\n')}` : '',
    ))
await writeProjectLines(final)
// Lines for a FEATURE_FLOW.md this run created, written once, before the fix round that follows the
// final read, so the checks after it see them.
async function writeProjectLines(final) {
  if (projectLinesWritten || !final || !runWroteProjectFile || !final.project_file_lines_added.length) return
  projectLinesWritten = true
  await agent(
    [
      'Add each line below to FEATURE_FLOW.md at the repo root, under the section it starts with (the text before the first colon); ' +
        'drop that section prefix from the line, and add the section at the end if the file has none by that name. Never remove or reword ' +
        'a line already there. Edit no other file. Reply "done".',
      ...final.project_file_lines_added.map(l => `- ${l}`),
    ].join('\n'),
    { ...RUNNER, label: 'project file lines', phase: 'Final read' },
  )
}
if (!finalEarly) {
  sendBack = final ? final.send_back : []
  if (final) history.push(`final read: ${sendBack.length} to send back${sendBack.length ? `: ${sendBack.join(' | ').slice(0, 600)}` : ''}`)
}
if ((sendBack.length > 0 || blocking.length > 0 || !checks.passed) && !stopRequested) {
  const before = checks.passed ? checks.tree : lastGreen
  // No reviewer runs after this, so the base checkout goes now, alongside the last round, off the
  // critical path; the checks after it take the change out of the main checkout as in 0.7.8.
  const [fixed] = await parallel([
    () => implement(`implementor fix ${fixRounds + 1}`, 'Final read', [
      checks.passed ? '' : `FAILING CHECKS: (fix these)\n${checks.failing}`,
      blocking.length ? `REVIEWER'S BLOCKING FINDINGS: (still open; the reviewers' own words; fix each one)\n${blocking.map(b => `- ${b}`).join('\n')}` : '',
      sendBack.length ? `FINAL READ FINDINGS: (fix each one)\n${sendBack.map(s => `- ${s}`).join('\n')}` : '',
      NAMED_TESTS,
    ].filter(Boolean)),
    ...(baseDir ? [() => removeBaseCheckout()] : []),
  ])
  if (blocked) return await finishBlocked('Final read', { open_blocking: blocking, open_final_read: sendBack, minor: minor() })
  if (fixed !== undefined) {
    checks = await repairQuickChecks(await checkAndFix('Final read'), 'Final read')
    if (checks.passed) {
      if (blocking.length) note(`Sent to the last fix round and not reviewed again: ${blocking.join(' | ').slice(0, 400)}`)
      sendBack = []
      blocking = []
    }
  }
  if (!checks.passed && before) {
    note(`The last fix round left the checks failing, so the tree went back to the last one that passed; the findings stay open. What failed: ${checks.failing.slice(0, 400)}`)
    await restoreTree(before, 'back to last passing tree', 'Final read')
    checks = { passed: true, failing: '', tree: before, changed: 0 }
    if (before === lastGreen) {
      blocking = [...new Set([...reopened, ...blocking])]
      sendBack = [...new Set([...reopenedFinal, ...sendBack])]
    }
  }
}

return await finish(blocked ? 'blocked' : checks.passed && blocking.length === 0 && sendBack.length === 0 ? 'done' : 'open findings', {
  blocked,
  failing_checks: checks.passed ? undefined : checks.failing,
  open_blocking: blocking,
  open_final_read: sendBack,
  minor: minor(),
  project_file_lines_added: final ? final.project_file_lines_added : [],
  checks_passed: checks.passed,
})
} finally {
  await removeBaseCheckout()
}
