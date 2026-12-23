# Feature Flow: Marginalia Books

## Kind

Website: static HTML, CSS and classic (non-module) JavaScript. No framework, no build step.

## Checks

- Full: `npm test`, then `npm run format:check`
- Targeted: `node --test --test-name-pattern="filter"`
- Run it: open `index.html` directly, or `npx http-server .`

`npm ci` installs the test tools. The tests drive an installed Google Chrome.

## Conventions

- New page: copy the header and footer from an existing page, add the link to the nav on every
  page, and add the file to `PAGES` in `tests/pages.test.js`.
- New book: one entry in `js/data.js`. Its genre must be a key of `genres`.
- New event: one entry in `js/data.js` with a repeat rule, never a fixed date, so the page can't
  go stale.
- Opening hours and closed dates live in `js/data.js` only. Pages render them from there.
- Dates and times are the shop's (Europe/London), whatever the visitor's time zone.

## Standing criteria

- 360px wide without sideways scrolling.
- Filter state lives in the URL.
- No request leaves the site's own origin, and every page works from `file://`.
- axe-core reports no WCAG A or AA violations on any page.
- JavaScript is required; pages don't need to work without it.

## Reviewer checklist

- Keyboard navigation and visible focus.
- 360px width without sideways scrolling.
- Form labels and errors. The form says plainly that it's a demo and never claims a message was
  sent.
- Nothing decorative that looks interactive.
- Filter state in the URL can be bookmarked, shared, and stepped through with Back.
- Content is real enough to judge the design; facts about real books are correct.
- Tests load the page in a headless browser rather than reading the source.
- Selected states show in forced-colors mode, and sticky columns stay reachable in short windows.
