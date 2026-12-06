# Feature Flow: react-spectrum monorepo

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: TypeScript/React monorepo (React Spectrum, React Aria, React Stately), Yarn 4 workspaces, Jest + Testing Library

## Checks

- Full:
  - `yarn check-types`
  - `yarn eslint packages`
  - `node scripts/lint-packages.js`
  - `yarn constraints`
  - `yarn test:lint`
  - `yarn test`
  - `yarn test:ssr`
- Targeted: `yarn jest <path to test file>`, e.g. `yarn jest packages/@react-aria/overlays/test/ariaHideOutside.test.js`
- Run it: no app to start; probe through Jest tests (jsdom) with `yarn jest <path>`, or `yarn start` for Storybook on port 9003.

## Conventions

- Tests live in `packages/@<scope>/<pkg>/test/<Name>.test.{js,tsx}`, next to the existing tests for the module they cover.
- New source and test files start with the Adobe Apache 2.0 copyright header (see any existing file).
- Shadow DOM behavior is gated on `shadowDOM()` from `@react-stately/flags`; tests turn it on with `enableShadowDOM()` (there is no disable, so flag-off tests must run before it, e.g. in an earlier describe or a separate file). Use the shadow-safe helpers in `@react-aria/utils` (`nodeContains`, `getActiveElement`, `getEventTarget`, `createShadowTreeWalker`); eslint rule `rsp-rules/no-non-shadow-contains` bans raw `.contains`.
- A package that imports another workspace package lists it in its `package.json` dependencies (checked by `yarn constraints` and `scripts/lint-packages.js`).
- No changelog file; PR titles follow conventional commits (`fix:`, `feat:`, `chore:`).

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, flags); anything the sibling named in FILES does that the new code should and doesn't is a finding.
- With the relevant feature flag off (e.g. `shadowDOM()`), behavior is byte-for-byte what it was before.
