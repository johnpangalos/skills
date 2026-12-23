# Feature Flow: hono

## Kind

Existing library: TypeScript web framework, including a JSX renderer for browsers (`src/jsx/dom`).

## Checks

- Full: `pnpm run check`, `pnpm run editorconfig-checker`, `pnpm run build`, `pnpm run test`
- Without the other runtimes: `pnpm exec tsc -p tsconfig.spec.json && pnpm exec vp test --run --project main --project jsx-runtime-default --project jsx-runtime-dom`
- Targeted: `pnpm exec vp test --run --project main src/jsx/dom/index.test.tsx`

## Conventions

- Bug fix: the source file and the `*.test.ts(x)` next to it; no changelog. Commit as `fix(<scope>): ...`.
- JSX DOM: tests use jsdom and run under all three test projects above.

## Standing criteria

- The existing test suite still passes.
- Code under `src/jsx/dom` ships to browsers: keep it small.

## Reviewer checklist

- The change follows the patterns around it (naming, tests, formatting).
- DOM reconciliation: fuzz list updates with siblings before and after, `memo`, portals, text nodes and empty components, and compare the order with the expected one.
