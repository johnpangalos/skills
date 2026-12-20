// brute-force-wall setup: lets Playwright's Chromium run inside Claude Code's sandbox, so a
// worker can run its own browser checks. Merge it into the base `test` the repo's browser tests
// import (often tests/<suite>/helpers.ts or fixtures.ts), keeping that file's own fixtures.
//
// Why: on macOS the sandbox denies the Mach service Chromium registers at startup, so it dies at
// launch. --single-process Chromium starts, but survives only one page, so inside the sandbox
// each test gets a browser of its own (about 0.2 s each). Outside the sandbox (CI, the lead's
// merge) nothing changes. It is the same Chromium, so screenshots match.
import { test as base, chromium } from "@playwright/test";

const sandboxed = base.extend({
  context: async ({ contextOptions, launchOptions }, use) => {
    const browser = await chromium.launch({
      ...launchOptions,
      args: [...(launchOptions.args ?? []), "--single-process"],
    });
    const context = await browser.newContext(contextOptions);
    await use(context);
    await browser.close();
  },
});

// Claude Code sets SANDBOX_RUNTIME in sandboxed commands.
export const test = process.env.SANDBOX_RUNTIME ? sandboxed : base;
export { expect } from "@playwright/test";
