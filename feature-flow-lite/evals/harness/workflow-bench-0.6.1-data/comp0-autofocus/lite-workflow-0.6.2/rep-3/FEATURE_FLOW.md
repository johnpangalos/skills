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
- Focus change (overlays, traps, initial focus): a browser test (`*.browser.test.tsx`, real `<dialog>`/popover top layer) for every focus claim, next to the family, or `packages/react/src/overlay-focus.browser.test.tsx` when it covers several overlays; open through the trigger with userEvent, and run axe (`expectNoAxeViolations`) in the open state. A test that renders `autoFocus` carries a `jsx-a11y/no-autofocus` disable comment saying why.
- Docs for a family live in `apps/docs/src/content/components/<slug>.ts`; new `data-*` attributes must be documented there.
- A change to what an overlay focuses first or restores updates the accessibility notes of each affected family's docs entry (`dialog`, `alert-dialog`, `drawer`, `popover`, `floating-panel`).
- Detect consumer props through public React only: never read React internals (`__reactProps$`, `__reactFiber$`) from DOM nodes; if public API cannot see a prop, raise that as an open question before building.

## Standing criteria

- The existing test suite, lint, typecheck, format and compiler conformance still pass.
- Every changed component file is still compiled by the React Compiler.
- No compatibility aliases; follow `AGENTS.md`.

## Reviewer checklist

- The change follows the patterns around it (naming, `ComponentProps` props types, contexts via `createRequiredContext`, `dataAttr` presence attributes, no nested ternaries).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Exactly one tab stop in every roving composite after mount, keyboard moves, item disable/unmount, and controlled-value rejection.
- Registration ref callbacks do not depend on a context value that changes with the state they feed.
- Every test that leaves an overlay open, including ones opened by `defaultOpen`, controlled `open` or a settling `BusyRegion`, calls `expectNoAxeViolations` in each open state (make the test async); check self-opening and busy tests first, they are the ones that miss it.
- A focus test whose assertion already holds through React's mount-time `autoFocus` or native `showModal()` first focus (control mounted while the overlay is open, first control is the target) does not test the change; require a close and reopen, or a target after other focusables.
- The diff reformats no line it does not otherwise change (object literals split across lines, moved imports); `pnpm format:check` does not catch this because the formatter keeps both layouts.
- `.focus()`, `.click()` and `dispatchEvent` outside userEvent are wrapped in `act`, including in synchronous setup before a `rerender`.
