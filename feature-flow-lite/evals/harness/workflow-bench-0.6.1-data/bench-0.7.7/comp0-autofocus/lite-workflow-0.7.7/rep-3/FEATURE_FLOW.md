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
- Focus behavior change in overlays: real-focus tests run in Chromium (`*.browser.test.tsx`), one next to each family touched (`<family>/<family>.browser.test.tsx`); cross-family overlay suites stay at `packages/react/src` (`overlay-focus.browser.test.tsx`); busy-region cases go in `busy-region/busy-region.test.tsx`.
- Fixing a gap listed in `CONTINUE.md` removes its line there in the same change.
- Browser suites (`*.browser.test.tsx`) use `render`/`cleanupRoots` from `packages/react/test/render.tsx` with `act` and `userEvent` from `vitest/browser`; `setup(ui)` is the jsdom pattern. Hydration tests rely on the console guard to fail on a mismatch.
- Shared overlay hooks (`useModalDialog`, `useOverlaySurface`, `OverlayContextValue`) take no flag that names a caller; a caller that needs different first focus (Tour) supplies it from its own part.
- `FEATURE_FLOW.md` lines are the user's: a run adds lines and never deletes or rewrites existing ones.

## Standing criteria

- The existing test suite, lint, typecheck, format and compiler conformance still pass.
- Every changed component file is still compiled by the React Compiler.
- No compatibility aliases; follow `AGENTS.md`.

## Reviewer checklist

- The change follows the patterns around it (naming, `ComponentProps` props types, contexts via `createRequiredContext`, `dataAttr` presence attributes, no nested ternaries).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Exactly one tab stop in every roving composite after mount, keyboard moves, item disable/unmount, and controlled-value rejection.
- Registration ref callbacks do not depend on a context value that changes with the state they feed.
- Overlay focus: React renders `autoFocus` as no attribute on the client and calls `focus()` at mount only for button/input/select/textarea, so a lookup of `[autofocus]` or a list of those tags alone misses it; probe client-rendered content, server-rendered then hydrated content, and a non-form focusable element.
- Trigger: `__reactProps$`, `__reactFiber$` or `Object.keys(element)` in `packages/react/src`. Reading react-dom's private expando keys to recover props it does not render is a finding; take the prop on the comp0 part, or isolate the read behind a test pinned to the react-dom version.
- Trigger: an overlay whose content is visible at mount (`defaultOpen`, `popover="none"`, `portal={false}`, FloatingPanel) inside a busy `BusyRegion`. React's commit-time `focus()` on an autoFocus button/input/select/textarea runs before any `mayMoveFocus` layout-effect guard; probe with the outside element focused before the overlay mounts. A test that focuses the outside element after render cannot catch the steal.
- Trigger: a fix that hides or holds a surface for one case (busy plus autoFocus). Probe the same surface without that case (no autoFocus) and compare `hidden` against the base commit.
- Trigger: a test for FloatingPanelGroup F6 into a panel "with no remembered focus". Opening a panel focuses it, which records focus, so the test must reach the no-memory path (remembered element unmounted, or a panel opened while busy) or it passes on the base commit.
