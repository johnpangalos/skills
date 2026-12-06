# Feature Flow: React Spectrum / React Aria monorepo

## Kind

Existing codebase of a library monorepo: TypeScript, React, yarn workspaces, Jest (jsdom).

## Checks

- Full: `yarn jest <changed packages' test dirs>` (CI runs `yarn test` = `STRICT_MODE=1 VIRT_ON=1 jest` over all packages); `yarn eslint <changed files>` (CI: `eslint packages`); `yarn check-types`; `yarn constraints` and `node scripts/lint-packages.js` when a package.json changes
- Known baseline: `yarn check-types` reports two `TS2300 Duplicate identifier 'JSX'` errors in `node_modules/@mdx-js/react/lib/index.d.ts` on a clean tree; treat only new errors as failures.
- Targeted: `yarn jest packages/@react-aria/<pkg>/test/<file>`
- Run it: Jest tests with jsdom (supports `attachShadow`); storybook (`yarn start`) for manual checks

## Conventions

- Tests live in `packages/@<scope>/<pkg>/test/`, next to the existing tests for the same module.
- Shadow DOM behaviour is gated on `shadowDOM()` from `@react-stately/flags`; tests turn it on with `enableShadowDOM()` (there is no disable; it stays on for the rest of the test file, so flag-off tests live in a file that never enables it). `createShadowRoot()` in `packages/dev/test-utils/src/shadowDOM.ts` builds a host + shadow root for tests.
- Shadow-safe DOM helpers (`nodeContains`, `getActiveElement`, `getEventTarget`, `createShadowTreeWalker` in `@react-aria/utils/src/shadowdom/`; `isShadowRoot`, `getOwnerWindow` in `domHelpers.ts`), all exported from `@react-aria/utils`; use them instead of raw `contains` (lint rule `rsp-rules/no-non-shadow-contains`).
- A new workspace dependency goes in the package's package.json with the same version range other packages use, and `yarn.lock` is updated.
- No changelog file; changes are described in the PR.

## Standing criteria

- The existing test suite of every touched package still passes.
- `yarn eslint` on the changed files and `yarn check-types` pass.
- With the shadow DOM flag off, behaviour is unchanged.

## Reviewer checklist

- The change follows the patterns around it (naming, shadow DOM flag gating, shadow-safe helpers, tests beside the existing ones).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Shadow DOM tests live in their own test file, because `enableShadowDOM()` can't be turned off; flag-off tests stay in files that never enable it.
- Any code that climbs or walks shadow roots stops at the `root`/container bound and never walks into a target's own shadow root. Probe both with a target that is a shadow host and a root inside a shadow root.
