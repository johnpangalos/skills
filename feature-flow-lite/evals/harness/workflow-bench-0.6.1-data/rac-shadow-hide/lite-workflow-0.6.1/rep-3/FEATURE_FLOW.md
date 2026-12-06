# Feature Flow: React Spectrum / React Aria monorepo

<!-- Written by feature-flow-lite on its first run in this repo, then kept up to date by its
runs. Edit it like a CLAUDE.md: anything here holds for every feature-flow run in this repo.
Keep it short; a line nobody would act on is noise. -->

## Kind

existing codebase of a library: TypeScript/React monorepo (React Aria hooks, React Stately,
React Spectrum, React Aria Components), Yarn 4 workspaces, Jest + jsdom tests.

## Checks

- Full:
  - `yarn test` (CI runs `yarn test ${TESTFILES}`: STRICT_MODE=1 VIRT_ON=1 jest)
  - `yarn test:ssr`
  - `yarn check-types`
  - `yarn eslint packages`
  - `node scripts/lint-packages.js`
  - `yarn constraints`
  - `yarn test:lint`
- Targeted: `yarn jest <path>`, e.g. `yarn jest packages/@react-aria/overlays/test/ariaHideOutside.test.js`
- Run it: library with no app to start; probe with a scratch jest test under the package's
  `test/` folder run with `yarn jest <path>` (jsdom supports `attachShadow` and MutationObserver).

## Conventions

- No changelog files; release notes are generated from PR titles. Don't add a CHANGELOG.
- Tests live in `packages/@<scope>/<pkg>/test/`, named after the source file
  (`ariaHideOutside.test.js` for `src/ariaHideOutside.ts`).
- Shadow DOM support: gated behind `shadowDOM()` from `@react-stately/flags`; use the helpers in
  `packages/@react-aria/utils/src/shadowdom/` (`nodeContains`, `getActiveElement`,
  `getEventTarget`, `createShadowTreeWalker`) instead of raw DOM calls; the eslint rule
  `rsp-rules/no-non-shadow-contains` enforces `nodeContains`. Tests turn it on with
  `enableShadowDOM()` in `beforeAll` (it cannot be turned off again in the same module registry)
  and build roots with `createShadowRoot` from `@react-spectrum/test-utils-internal`.
- Source files keep the Adobe Apache-2.0 license header.

## Standing criteria

- The existing test suite still passes.
- A new public feature follows the Conventions above.
- `yarn check-types` and `yarn eslint packages` pass with no new disables.

## Reviewer checklist

- The change follows the patterns around it (naming, registration, docs, flags, the
  shadowdom helpers in @react-aria/utils); anything the sibling named in FILES does that the
  new code should and doesn't is a finding.
- Shadow-DOM-gated code: with the flag off, behavior is byte-for-byte the old behavior; tests
  for the flag-off path must actually run with the flag off (enableShadowDOM is global and
  one-way).
