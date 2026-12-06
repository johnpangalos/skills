# Feature Flow: react-spectrum monorepo

## Kind

Existing codebase of a library: TypeScript/React monorepo (React Aria, React Stately, React Spectrum), yarn workspaces, jest + jsdom.

## Checks

- Full: `yarn jest <changed package test dirs>` (full suite: `yarn test`), `yarn eslint <changed files>` (CI: `eslint packages`), `yarn check-types`, `node scripts/lint-packages.js`, `yarn constraints`
- Targeted: `yarn jest packages/@react-aria/<pkg>/test/<file>`
- Known: `yarn check-types` currently fails on base with `node_modules/@mdx-js/react` duplicate `JSX` errors; only new errors count.
- Run it: tests render with `@react-spectrum/test-utils-internal`; shadow DOM tests build hosts with `attachShadow({mode: 'open'})` and call `enableShadowDOM()` from `@react-stately/flags`

## Conventions

- Shadow DOM support: gated by `shadowDOM()` from `@react-stately/flags`; helpers live in `packages/@react-aria/utils/src/shadowdom/` (`nodeContains`, `getRootNode`, `ShadowTreeWalker`). Tests enable the flag in `beforeAll` (see `packages/@react-aria/focus/test/FocusScope.test.js`); there is no API to turn it off, so flag-on tests go in their own file (e.g. `ariaHideOutside.shadowdom.test.js`).
- Tests live in `packages/@<scope>/<pkg>/test/`, next to the existing tests for the same function.
- A new workspace dependency goes in the package's `package.json` with the version range other packages use, and `yarn.lock` must be updated (`yarn install`).
- Lint rule `rsp-rules/no-non-shadow-contains`: use `nodeContains` instead of `Node.contains`.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, flag gating, test placement).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- With the shadow DOM flag off, behavior is byte-for-byte unchanged.
- Shadow DOM traversal (hide-outside, focus scoping): with `root`/scope options, never walk or observe a shadow root whose host is outside that root; probe a root inside a shadow root.
