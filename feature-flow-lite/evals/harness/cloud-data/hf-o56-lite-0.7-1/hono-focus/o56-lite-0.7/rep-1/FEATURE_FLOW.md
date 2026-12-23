# Feature Flow: hono

## Kind

Library: existing TypeScript web framework, with a JSX renderer that ships to browsers (`src/jsx/dom`).

## Checks

- Full: `pnpm run check`, `pnpm run editorconfig-checker`, `pnpm run build`, `pnpm run test` (its `runtime-tests` projects need extra runtimes; without them run `pnpm exec tsc -p tsconfig.spec.json` and `pnpm exec vp test --run --project main --project jsx-runtime-default --project jsx-runtime-dom`)
- Targeted: `pnpm exec vp test --run --project main src/jsx/dom/index.test.tsx`

## Conventions

- Bug fix: the source file and the `*.test.ts(x)` next to it, nothing else. No changelog file.
- Commit title: `fix(jsx/dom): ...`

## Standing criteria

- The existing test suite still passes.
- Code under `src/jsx/dom` stays small: it ships to browsers.

## Reviewer checklist

- The change follows the patterns around it (naming, tests).
- For `src/jsx/dom/render.ts`: updates with siblings before and after, text nodes, portals, memoized and empty components.
