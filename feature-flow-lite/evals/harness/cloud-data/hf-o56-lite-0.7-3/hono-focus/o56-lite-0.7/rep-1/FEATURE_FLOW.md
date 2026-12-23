# Feature Flow: hono

## Kind

Existing library: TypeScript web framework that runs on many JavaScript runtimes. `src/jsx/dom` ships to browsers.

## Checks

- Full: `pnpm run build`, `pnpm run check`, `pnpm run editorconfig-checker`, `pnpm run test`
- `runtime-tests` need Deno, Bun, workerd and others. Without them, run `pnpm exec vp test --run --project main --project jsx-runtime-default --project jsx-runtime-dom` plus the `tsc` part of `pnpm run test`.
- Targeted: `pnpm exec vp test --run --project main --coverage.enabled=false src/jsx/dom/index.test.tsx`
- Run `pnpm exec` only in the repo itself: in a copy with a symlinked `node_modules` it reinstalls the dependencies.

## Conventions

- Bug fix: the source file plus a test in the `*.test.ts(x)` file next to it. No changelog.
- Commit: `fix(jsx/dom): ...`

## Standing criteria

- The existing test suite still passes, unchanged.
- Browser code stays small: no new options or layers.

## Reviewer checklist

- The change follows the patterns around it (naming, tests, comments).
- Changes to DOM placement in `render.ts`: compare random updates of nested, memoized and portal children with a fresh render of the same state.
