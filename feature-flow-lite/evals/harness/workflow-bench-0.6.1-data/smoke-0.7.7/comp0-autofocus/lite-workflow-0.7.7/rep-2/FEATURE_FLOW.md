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
- Docs for a family live in `apps/docs/src/content/components/<slug>.ts`; new `data-*` attributes must be documented there.
- Overlay focus change: per-family tests in `packages/react/src/<family>/` (`*.browser.test.tsx` for real focus), cross-family nesting at `packages/react/src` root next to `overlay-focus.browser.test.tsx`; busy cases in `busy-region/busy-region.test.tsx`; `autoFocus` in tests needs an `oxlint-disable-next-line jsx-a11y/no-autofocus -- <why>` comment.
- Closing a known gap: remove its line from `CONTINUE.md` "Known gaps".
- React 19 never renders `autoFocus` as a DOM attribute on the client and only focuses button/input/select/textarea in the layout phase, before a parent overlay shows; `[autofocus]` selectors only see server HTML. Overlay autoFocus resolution lives in `internal/autofocus.ts`.
- Keep a diff to the lines the change needs: do not reflow untouched object literals or type aliases that already fit the print width.

## Standing criteria

- The existing test suite, lint, typecheck, format and compiler conformance still pass.
- Every changed component file is still compiled by the React Compiler.
- No compatibility aliases; follow `AGENTS.md`.

## Reviewer checklist

- The change follows the patterns around it (naming, `ComponentProps` props types, contexts via `createRequiredContext`, `dataAttr` presence attributes, no nested ternaries).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Exactly one tab stop in every roving composite after mount, keyboard moves, item disable/unmount, and controlled-value rejection.
- Registration ref callbacks do not depend on a context value that changes with the state they feed.
- Overlay first-focus change (trigger: edits to an `initialFocus` callback, `useModalDialog`, or `FloatingPanelSurface`'s open effect): any "focus already inside, return early" guard must run after the autoFocus lookup, because React's commit-phase focus lands on the last committed autoFocus control; probe `popover="none"` + `defaultOpen` with two autoFocus inputs and expect the first.
- Busy-region focus tests (trigger: a test that renders an overlay opening on its own and then asserts focus stayed outside): the test must not call `.focus()` on the outside element after render, or it overwrites commit-time focus and cannot fail; focus the outside element before render.
- Fallback when every autoFocus candidate is unfocusable (trigger: a resolver with an autoFocus branch and a no-autoFocus branch): both branches must end in the same fallback; probe a disabled autoFocus input before a plain button and compare with the same markup without autoFocus.
