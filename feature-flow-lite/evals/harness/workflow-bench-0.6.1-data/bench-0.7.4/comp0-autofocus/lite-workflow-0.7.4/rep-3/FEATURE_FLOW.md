# Feature Flow: comp0

## Kind

Existing codebase of a library: headless React component library (`@comp0/react`, `@comp0/core`, `@comp0/genui`), TypeScript, pnpm monorepo, React Compiler on. `AGENTS.md` is the source of truth for conventions.

## Checks

- Full: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test:all` (unit + browser projects), `pnpm test:compiler-conformance`. `pnpm verify` runs all of these plus package, compiler-smoke and e2e.
- Targeted: `pnpm vitest run --project unit packages/react/src/<family>` (jsdom) and `pnpm vitest run --project browser packages/react/src/<family>` (Chromium).
- Run it: browser tests and `pnpm bench` launch headless Chromium, which needs to run outside the macOS sandbox. Benchmarks: `pnpm bench packages/react/bench/<file>.bench.tsx`. Compare before/after with the same file and `-t` filter (JIT warm-up from earlier scenarios changes the numbers), and note `$TMPDIR` differs inside and outside the sandbox. A bench result that depends on what ran before it is suspect: React's dev build throttles owner-stack capture per second (`measure.tsx` resets it), so measure both sides in one session.
- `pnpm lint` runs oxlint with `--deny-warnings --report-unused-disable-directives`, so a stale or unneeded `oxlint-disable` comment (such as `jsx-a11y/no-autofocus` on an element without `autoFocus`) fails CI.

## Conventions

- Component behavior change: tests next to the family (`packages/react/src/<family>/*.test.tsx`), interact through `setup(ui)` from `packages/react/test/render.tsx`; no synthetic events without a `comp0/no-synthetic-events` disable comment.
- DOM state: attributes on elements comp0 renders come from render; collection-dependent values read via `useSyncExternalStore(collection.subscribe, ...)` (see `AGENTS.md` "DOM state", `ListBox` is the reference). Perf-motivated changes get a bench in `packages/react/bench/` and a row in `packages/react/PERFORMANCE.md`.
- Overlay focus change (Dialog, AlertDialog, Drawer, Popover, FloatingPanel): assert real focus in a `*.browser.test.tsx` next to each family it touches, cover open from trigger, controlled `open` and `defaultOpen`, reopen, focus restore on close, and the `BusyRegion` contract (`internal/busy.ts` `mayMoveFocus`).
- A change that closes a gap listed in `CONTINUE.md` removes that line in the same change.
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
- React private DOM keys (trigger: `__reactProps$`, `__reactFiber$`, or `Object.keys(node)` scanned for `__react`): React does not support them and can change them in any release, so flag it and ask for a public-API route or a pinned-version test; also check the scan cost (no `querySelectorAll("*")` with per-node `Object.keys` on every open).
- React `autoFocus` (trigger: an overlay test or feature using `autoFocus`): React calls `.focus()` at commit, outside comp0's `mayMoveFocus(busy)` guard, so probe a surface that mounts already visible (`popover="none"`, FloatingPanel `portal={false}` with `defaultOpen`) inside `<BusyRegion busy>` with an outside input focused.
- `checkVisibility()` (trigger: a focus candidate filtered with it): with no options it accepts `visibility:hidden`, so `focus()` on the candidate does nothing; probe a `visibility:hidden` first candidate and pass `{ visibilityProperty: true }`.
- Focus restore on close (trigger: an overlay that has both a trigger ref and a remembered opener): probe a controlled open from a button outside the overlay, then a controlled close. Focus must return to that button, not to the overlay's own trigger.
