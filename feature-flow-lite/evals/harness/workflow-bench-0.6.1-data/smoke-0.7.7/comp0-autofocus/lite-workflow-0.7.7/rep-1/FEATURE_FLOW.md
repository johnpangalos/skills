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
- React 19 renders no `autofocus` attribute for `autoFocus` on the client (only in server HTML) and focuses it once at mount, so `[autofocus]` selectors miss it; overlay first focus goes through `focusAutoFocusTarget` in `packages/react/src/internal/overlay/autofocus.ts`, not a new selector.
- `useModalDialog` serves DialogContent and DrawerContent (AlertDialog through DialogContent); its doc comment still names Tour, which does not call it, so grep callers before assuming a change reaches Tour.

## Standing criteria

- The existing test suite, lint, typecheck, format and compiler conformance still pass.
- Every changed component file is still compiled by the React Compiler.
- No compatibility aliases; follow `AGENTS.md`.

## Reviewer checklist

- The change follows the patterns around it (naming, `ComponentProps` props types, contexts via `createRequiredContext`, `dataAttr` presence attributes, no nested ternaries).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Exactly one tab stop in every roving composite after mount, keyboard moves, item disable/unmount, and controlled-value rejection.
- Registration ref callbacks do not depend on a context value that changes with the state they feed.
- Trigger: a focus helper that skips candidates that cannot take focus. It also changes what a literal `autofocus` attribute on a disabled or hidden element does (base left focus on the opener). Probe PopoverContent with `dangerouslySetInnerHTML` `<button disabled autofocus>` after a plain button against the base commit, and get the difference approved or keep base behavior.
- Trigger: an open-time DOM scan in an overlay (`querySelectorAll("*")`, `Object.keys` per node). It should walk lazily and stop at the first candidate that takes focus, not filter the whole subtree first; a Dialog holding a large Table pays it on every open and every F6.
