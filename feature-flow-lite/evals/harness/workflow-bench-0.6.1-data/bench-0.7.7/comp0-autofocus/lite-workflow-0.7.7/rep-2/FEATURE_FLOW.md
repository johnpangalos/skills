# Feature Flow: comp0

## Kind

Existing codebase of a library: headless React component library (`@comp0/react`, `@comp0/core`, `@comp0/genui`), TypeScript, pnpm monorepo, React Compiler on. `AGENTS.md` is the source of truth for conventions.

## Checks

- Full: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test:all` (unit + browser projects), `pnpm test:compiler-conformance`. `pnpm verify` runs all of these plus package, compiler-smoke and e2e.
- Targeted: `pnpm vitest run --project unit packages/react/src/<family>` (jsdom) and `pnpm vitest run --project browser packages/react/src/<family>` (Chromium).
- This pnpm rejects `-s` (`pnpm -s lint` errors with "unexpected argument"); run scripts as `pnpm lint`. `pnpm lint` prints a synckit `SYNCKIT_GUARD_ORDERING` Node warning that is not a failure.
- Run it: browser tests and `pnpm bench` launch headless Chromium, which needs to run outside the macOS sandbox. Benchmarks: `pnpm bench packages/react/bench/<file>.bench.tsx`. Compare before/after with the same file and `-t` filter (JIT warm-up from earlier scenarios changes the numbers), and note `$TMPDIR` differs inside and outside the sandbox. A bench result that depends on what ran before it is suspect: React's dev build throttles owner-stack capture per second (`measure.tsx` resets it), so measure both sides in one session.

## Conventions

- Component behavior change: tests next to the family (`packages/react/src/<family>/*.test.tsx`), interact through `setup(ui)` from `packages/react/test/render.tsx`; no synthetic events without a `comp0/no-synthetic-events` disable comment.
- DOM state: attributes on elements comp0 renders come from render; collection-dependent values read via `useSyncExternalStore(collection.subscribe, ...)` (see `AGENTS.md` "DOM state", `ListBox` is the reference). Perf-motivated changes get a bench in `packages/react/bench/` and a row in `packages/react/PERFORMANCE.md`.
- Focus behavior (overlay open/close, `autoFocus`): assert it in `*.browser.test.tsx` suites (Chromium), since jsdom does not model focusability or the top layer; a test that writes `autoFocus` needs `// oxlint-disable-next-line jsx-a11y/no-autofocus -- <why>`.
- Reading React-private fields from DOM nodes (`__reactProps$…`, `__reactFiber$…`) is a maintainer decision, not an implementation detail: keep it in one internal helper, name it in the PR, and pin it with a test that fails when React renames the key.
- Docs for a family live in `apps/docs/src/content/components/<slug>.ts`; new `data-*` attributes must be documented there.

## Standing criteria

- The existing test suite, lint, typecheck, format and compiler conformance still pass.
- Every changed component file is still compiled by the React Compiler.
- No compatibility aliases; follow `AGENTS.md`.

## Reviewer checklist

- The change follows the patterns around it (naming, `ComponentProps` props types, contexts via `createRequiredContext`, `dataAttr` presence attributes, no nested ternaries).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Exactly one tab stop in every roving composite after mount, keyboard moves, item disable/unmount, and controlled-value rejection.
- Registration ref callbacks do not depend on a context value that changes with the state they feed.
- Trigger: a new overlay focus test in dialog/alert-dialog/drawer or an SSR/hydration focus test. Native `showModal()` already focuses the first focusable control and honors a server-rendered `autofocus` attribute, so a test passes on the base commit unless a non-autofocus focusable control comes before the `autoFocus` one (and, for nesting, the closed nested overlay comes before the outer's own control). Probe: run the test with the source change stashed.
- Trigger: `querySelectorAll("[popover]")`, `showPopover()` or `hidePopover()` in `internal/overlay/modal-dialog.ts` or `surface.ts`. It reaches every popover-backed part nested in the dialog (Select, Combobox, Menu, Tooltip, date pickers), not only Popover. Probe: a Combobox or Select held open inside a Dialog that opens in the same commit, before and after the change.
