# Feature Flow: Marginalia Books

## Kind

Website: static HTML, CSS and classic (non-module) JavaScript, no build step, no framework.

## Checks

- Full: `npm test`
- Full: `npm run lint`
- Targeted: `node --test --test-name-pattern="filter"`
- Run it: open `index.html`, or `npx http-server .`

## Conventions

- New book or event: add an entry to `js/data.js`; every page renders from it. A new genre also goes in `GENRES`.
- New page: copy an existing page's header and footer, add it to the nav in every HTML file, and add it to `PAGES` in `tests/site.test.js`.
- Opening hours and closures: `HOURS` and `CLOSED_DAYS` in `js/data.js` only. Never type a dated event into HTML; it goes stale.
- Colours: use the custom properties at the top of `css/style.css`.

## Standing criteria

- 360px wide without sideways scrolling, also with browser text at 150%.
- Filter, sort or search state lives in the URL.
- No requests to any other origin. Pages also work opened straight from disk (`file://`).
- JavaScript is required; nothing needs to work with it off.
- Shop times are Europe/London whatever the visitor's time zone.
- axe reports no violations on any page.

## Reviewer checklist

- Keyboard navigation and visible focus.
- 360px width without sideways scrolling.
- Form labels and errors.
- Nothing decorative that looks interactive.
- Filter state survives reload, sharing and Back.
- The contact form says plainly that it is a demo and never claims a message was sent.
- Content is real enough to judge the design: no lorem ipsum, no one-line placeholder sections.
- Tests load pages in a headless browser; reading the source doesn't count.
