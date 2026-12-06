# comp0-autofocus notes

- Each run's `diff.patch` was rebuilt from its workspace after the batch. comp0's `.gitignore`
  lists `.claude`, so the harness's `git add -A -N . ':!.claude'` exited 1 and the `&&` skipped
  the diff; `run.py` now runs the diff regardless.
- `lite-skill-0.6.2/rep-1` failed `[outcome] browser suite passes` on one test,
  `tour.browser.test.tsx > blocks pointer interaction with the application behind an open step`,
  while a workflow build ran beside it. The file passes 3 of 3 runs alone and the full browser
  suite passes 2 of 2 on a quiet machine (227/227), and the build doesn't touch the tour: a flake
  under load, counted as a pass in the write-up.
- `lite-workflow-0.6.2/rep-1` failed `[outcome] unit suite passes` for real:
  `overlay.composition.test.tsx > moves focus to the first focusable control when a popover opens`
  now finds the popover surface focused. Fix round 2 (sent by the final read) introduced it; the
  last check step caught it and the workflow's report names it and says not to merge.
- `lite-workflow-0.6.2/rep-2`: the check step's first run failed one of the build's own new
  tests (`drawer.autofocus.browser.test.tsx`, focus after a swipe close); it passed alone and the
  step set it aside as not the change.
