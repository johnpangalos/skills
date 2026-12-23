# Feature Flow: Marginalia Books

## Kind

Website: static HTML, CSS and classic (non-module) JavaScript. No build step, no framework.

## Checks

- Full: `npm test` (drives every page in headless Chrome, including axe accessibility rules)
- Targeted: `node --test --test-name-pattern="filter" tests/site.test.mjs`
- Run it: open `index.html` in a browser; no server needed

## Conventions

- New page: copy the header and footer from an existing page, add the link to the nav in every
  page, add the file to `PAGES` in `tests/site.test.mjs`.
- New book, event or change of hours: edit `js/data.js` only. Pages render from it.
- Event dates are computed from a repeat rule in the shop's time zone, never typed in by hand,
  so they can't go stale.
- Scripts are classic `<script defer>` files so the site opens from `file://`.

## Standing criteria

- No request leaves the site: no CDN, web font, analytics or remote image.
- 360px wide without sideways scrolling.
- Filter state lives in the URL.
- No axe violations at WCAG 2.2 AA on any page.
- JavaScript is required; pages don't need to work without it.

## Reviewer checklist

- Keyboard navigation and visible focus on every control.
- 360px width without sideways scrolling, including after the form shows errors or a result.
- Text at 200% on a 360px screen still fits (the nav has to wrap).
- Form labels and errors are tied to their fields; focus goes to the first problem.
- The form is a demo and says so; it never claims a message was sent.
- Nothing decorative looks interactive.
- Content is real enough to judge the design: no lorem ipsum, no one-line placeholder sections.
