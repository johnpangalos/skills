# Feature Flow: Marginalia Books

## Kind

Website: static HTML, CSS and JavaScript, no build step, no framework.

## Checks

- Full: `npm test`, then `npm run format:check`
- Targeted: `node --test --test-name-pattern="genre" tests/site.test.js`
- Browser: `npx playwright install chromium`, or set `BROWSER_CHANNEL=chrome` to use an installed Chrome
- Run it: `python3 -m http.server`, or open `index.html` directly

## Conventions

- New page: copy the header and footer from an existing page, add the link to the nav on every page, set `aria-current="page"`, add the file to `PAGES` in `tests/site.test.js`.
- New book: one entry in `js/books-data.js`. The genre has to be in `GENRES`; the cover is drawn in SVG there.
- New event, opening hours or closure: `js/shop.js`. Dates are worked out in the shop's time zone, so nothing goes stale.
- Scripts are plain `<script>` files sharing the `Marginalia` global, so the site works from `file://`.

## Standing criteria

- No external requests of any kind: no CDNs, web fonts or remote images.
- 360px wide without sideways scrolling.
- Filter state lives in the URL.
- No axe violations on any page.
- JavaScript is required; nothing needs to work without it.

## Reviewer checklist

- Keyboard navigation and visible focus on every control.
- 360px width without sideways scrolling.
- Form labels and errors; the form says plainly that it is a demo and never claims a message was sent.
- Nothing decorative that looks interactive.
- A filtered catalogue can be bookmarked, shared and reached with Back.
- Real content: no lorem ipsum, no placeholder sections.
- Opening status and event dates on closed days, after hours and across a year end.
- Behaviour is tested in a headless browser, not by reading the source.
- Text at 200% on a 360px screen: long words and email addresses must wrap, not widen the page.
