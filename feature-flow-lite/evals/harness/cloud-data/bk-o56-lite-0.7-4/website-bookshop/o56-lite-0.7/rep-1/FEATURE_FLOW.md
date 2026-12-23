# Feature Flow: Marginalia Books

## Kind

Website: static HTML, CSS and classic (non-module) JavaScript. No framework, no build step.

## Checks

- Full: `npm test`, then `npm run format:check`
- Targeted: `node --test --test-name-pattern="<criterion>" tests/*.test.js`
- Run it: open `index.html`, or `npx http-server .`
- Tests drive a real browser. Run `npx playwright install chromium` once, or set `CHROME_PATH`.

## Conventions

- New page: copy the header and footer from an existing page unchanged (only `aria-current` moves),
  link it from the nav on every page, add it to `PAGES` in `tests/site.test.js`.
- New book: `BOOKS` in `js/books.js`, with its cover art in `ART`. New genre: `GENRES` in the same
  file, plus a `.genre-<id>` colour pair in `css/style.css`.
- New event: `EVENTS` in `js/events.js`, as a recurring rule, never a fixed date that will go stale.
- Opening hours and closed days live only in `js/shop.js`; pages render them from there.
- Book, event and form text goes in through `textContent` or `value`, never `innerHTML`.

## Standing criteria

- No sideways scrolling at 360px wide.
- Filter state lives in the URL.
- No request leaves the site's own origin, and pages also work opened straight from disk.
- JavaScript is required; working without it is not a goal.
- Dates and opening times are worked out in the shop's time zone, not the visitor's.
- No axe violations at WCAG 2.2 A/AA.

## Reviewer checklist

- Keyboard navigation and visible focus on every control.
- 360px width without sideways scrolling; 200% text size.
- Form labels and errors; the form never claims a message was sent.
- Nothing decorative looks interactive.
- A filtered catalog can be bookmarked, shared, and stepped through with Back.
- No lorem ipsum; lists long enough to need their filter.
