# Feature Flow: comp0

## Kind

Existing codebase of a library: headless React component library (`@comp0/react`, `@comp0/core`, `@comp0/genui`), TypeScript, pnpm monorepo, React Compiler on. `AGENTS.md` is the source of truth for conventions.

## Checks

- Full: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test:all` (unit + browser projects), `pnpm test:compiler-conformance`. `pnpm verify` runs all of these plus package, compiler-smoke and e2e.
- Targeted: `pnpm vitest run --project unit packages/react/src/<family>` (jsdom) and `pnpm vitest run --project browser packages/react/src/<family>` (Chromium).
- Run it: browser tests and `pnpm bench` launch headless Chromium, which needs to run outside the macOS sandbox. Benchmarks: `pnpm bench packages/react/bench/<file>.bench.tsx`. Compare before/after with the same file and `-t` filter (JIT warm-up from earlier scenarios changes the numbers), and note `$TMPDIR` differs inside and outside the sandbox. A bench result that depends on what ran before it is suspect: React's dev build throttles owner-stack capture per second (`measure.tsx` resets it), so measure both sides in one session.

## Conventions

- Component behavior change: tests next to the family (`packages/react/src/<family>/*.test.tsx`), interact through `setup(ui)` from `packages/react/test/render.tsx`; no synthetic events without a `comp0/no-synthetic-events` disable comment.
- DOM state: attributes on elements comp0 renders come from render; collection-dependent values read via `useSyncExternalStore(collection.subscribe, ...)` (see `AGENTS.md` "DOM state", `ListBox` is the reference). Perf-motivated changes get a bench in `packages/react/bench/` and a row in `packages/react/PERFORMANCE.md`.
- Overlay focus change (initial focus, restore, busy): browser tests (`*.browser.test.tsx`, real `<dialog>`/popover focus) next to each family; cross-family nesting (popover in dialog) in a `src`-root suite such as `overlay-focus.browser.test.tsx`; tests that open a surface call `expectNoAxeViolations`; an `autoFocus` in a test carries an `oxlint-disable-next-line jsx-a11y/no-autofocus -- <reason>` comment; take a fixed gap out of `CONTINUE.md`.
- Docs for a family live in `apps/docs/src/content/components/<slug>.ts`; new `data-*` attributes must be documented there.
- `autoFocus` in overlay content: React renders no `autofocus` attribute on the client and only calls `focus()` at commit (button, input, select, textarea), so overlay initial-focus lookups go through `autoFocusTarget`/`firstFocusTarget` in `packages/react/src/internal/autofocus.ts`, not `querySelector("[autofocus]")`.

## Standing criteria

- The existing test suite, lint, typecheck, format and compiler conformance still pass.
- Every changed component file is still compiled by the React Compiler.
- No compatibility aliases; follow `AGENTS.md`.

## Reviewer checklist

- The change follows the patterns around it (naming, `ComponentProps` props types, contexts via `createRequiredContext`, `dataAttr` presence attributes, no nested ternaries).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Exactly one tab stop in every roving composite after mount, keyboard moves, item disable/unmount, and controlled-value rejection.
- Registration ref callbacks do not depend on a context value that changes with the state they feed.
- Busy-region focus guard (trigger: a change to `useRestoreFocusAfterBusyMount`, `mayMoveFocus`, or overlay mount focus): it must also cover an `autoFocus` control that streams into a surface already open inside `<BusyRegion busy>`, not only the surface's own mount; probe by opening a Popover/FloatingPanel on its own while busy, then mounting `<input autoFocus>` into it, and check `document.activeElement` did not move.
- A test whose harness sidesteps a hostile input from the criteria (for example switching a nested popover to `popover="manual"` with a comment explaining why the default fails) is a finding: fix the code for the default case or record the gap in `CONTINUE.md`.
- Criteria that list several families (Dialog, AlertDialog, Drawer, Popover, FloatingPanel): check every family's test file for each row of the matrix (reopen cycles that mix trigger and controlled open, each `popover` mode with each open path), not just the first family.
