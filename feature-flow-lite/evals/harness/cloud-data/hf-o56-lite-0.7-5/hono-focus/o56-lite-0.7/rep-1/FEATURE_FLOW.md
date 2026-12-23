# Feature Flow: hono

## Kind

Existing codebase of a library: web framework in TypeScript, with a JSX renderer for the browser in `src/jsx/dom`.

## Checks

- Full: `pnpm run check`
- Full: `pnpm run editorconfig-checker`
- Full: `pnpm run build`
- Full: `pnpm run test` (the `runtime-tests` projects need extra runtimes; without them use `pnpm exec tsc -p tsconfig.spec.json` and `pnpm exec vp test --run --project main --project jsx-runtime-default --project jsx-runtime-dom`)
- Targeted: `pnpm exec vp test --run --project main src/jsx/dom/index.test.tsx`

## Conventions

- Bug fix: the source file and tests in the `*.test.ts(x)` file next to it. No changelog file.
- Commit title: `fix(<area>): <what>`, for example `fix(jsx/dom): ...`.

## Standing criteria

- The existing test suite still passes.
- Code under `src/jsx/dom` ships to browsers: keep it small.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs).
- DOM placement changes: compare random updates with the old renderer. `hooks` imports `./render`, so swap the file between runs instead of importing both.
