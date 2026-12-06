# Feature Flow: react-spectrum (React Aria / React Spectrum monorepo)

## Kind

Existing codebase of a library: TypeScript/React monorepo (yarn workspaces), Jest + jsdom tests.

## Checks

- Full: `yarn test` (jest, STRICT_MODE=1 VIRT_ON=1); `yarn eslint packages`; `yarn check-types`; `node scripts/lint-packages.js`; `yarn constraints`
- Targeted: `yarn jest <path to test file or package dir>`
- Run it: library only; probe through Jest tests (jsdom supports `attachShadow` and MutationObserver).

## Conventions

- Tests live in `packages/<scope>/<pkg>/test/<name>.test.{js,tsx}` next to the source they cover.
- Shadow DOM behaviour is gated on `shadowDOM()` from `@react-stately/flags`; use the shadow-safe helpers in `@react-aria/utils` (`nodeContains`, `getActiveElement`, `getEventTarget`, `createShadowTreeWalker`). ESLint rules `rsp-rules/no-non-shadow-contains`, `faster-node-contains`, `shadow-safe-active-element` enforce this.
- `enableShadowDOM()` cannot be turned off again within a Jest module: put shadow-DOM tests in a trailing `describe('... with Shadow DOM')` block that calls it in `beforeAll` (see `FocusScope.test.js`), after the flag-off tests.
- No changelog file in the repo; no docs change for internal behaviour fixes.

## Standing criteria

- The existing test suite still passes.
- With the shadow DOM flag off, behaviour is unchanged.

## Reviewer checklist

- The change follows the patterns around it (shadow-safe helpers, flag gating, test placement).
- Anything the sibling named in FILES does that the new code should and doesn't is a finding.
- Code that walks or hides inside shadow roots: a light-DOM target slotted into a shadow root keeps its `<slot>` and the slot's wrappers visible, including when another target sits in that same shadow root.
