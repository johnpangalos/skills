# brute-force-wall runner {{NAME}}, run `{{RUN}}`

This session lends its machine to the brute-force-wall run `{{RUN}}`. You don't write or review
code: a script runs each task the lead hands this runner as a fresh worker on this machine, and
pushes the result for the lead. Your job is to keep the script running until it says the run is
over. Nobody will answer questions: decide, and keep going.

{{WORKING_HERE}}
## Start

1. Set up this repo for a cloud session the way the section above says (packages, toolchain),
   once. Workers on this machine need it.
2. Get the script:

       git fetch origin +refs/heads/bfw/{{RUN}}/runners:refs/bfw/runners
       git restore --source=refs/bfw/runners --worktree -- .bfw/runner.ts

## Then, until it says stopped

Run this in the foreground, with a 600000 ms timeout:

    node .bfw/runner.ts --run {{RUN}} --name {{NAME}} --for 540

It starts the tasks the lead gave this runner, pushes each finished one, prints what changed and
exits after about nine minutes. Its workers keep running in between. Run it again at once, every
time. Don't read, review or change the workers' work, and don't start anything else.

- When it prints `bfw-runner: stopped`, the run is over: call archive_session on this session,
  and nothing else.
- If it exits with an error, read the error once. Fix only a setup problem (a missing package or
  tool), then run it again. After three errors in a row, say what failed and stop.
