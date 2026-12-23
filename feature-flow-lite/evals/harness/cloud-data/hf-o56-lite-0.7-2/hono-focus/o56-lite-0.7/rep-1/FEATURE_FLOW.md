# Feature Flow: hono

## Kind

Existing codebase of a library: TypeScript web framework with its own JSX runtime, server and DOM.

## Checks

- Full: `pnpm run check` (lint, format, typecheck), `pnpm run editorconfig-checker`, `pnpm run build`, `pnpm run test`
- Without the runtimes for `runtime-tests`: `pnpm exec tsc -p tsconfig.spec.json && pnpm exec vp test --run --project main --project jsx-runtime-default --project jsx-runtime-dom`
- Targeted: `pnpm exec vp test --run --project main src/jsx/dom/index.test.tsx`

## Conventions

- Fix: the source file and the `*.test.ts(x)` next to it; no changelog file. Commit as `fix(scope): ...`.

## Standing criteria

- The existing test suite still passes, unchanged.
- `src/jsx/dom` ships to browsers: keep the built size from growing where possible.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- `src/jsx/dom`: nodes placed by a ref (`<title>` in head), portals, `memo` and updates from ref callbacks still work.
