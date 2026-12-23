# Feature Flow: Kiln Board

## Kind

Website: one static page in plain HTML, CSS and JavaScript. No build step, no dependencies.

## Checks

- Full: `for f in *.js tests/*.js; do node --check "$f"; done`
- Full: `NODE_PATH=$(npm root -g) node --test tests/*.test.js`
- Targeted: `NODE_PATH=$(npm root -g) node --test --test-name-pattern='cooling' tests/*.test.js`
- Run it: open `index.html`, or `python3 -m http.server` in the repo root

## Conventions

- Scripts are classic scripts, not modules: browsers block modules on `file://`.
- Scheduling rules, storage format and starting bookings: `schedule.js`, no DOM in it. Pictures: `drawings.js`. The page: `app.js`.
- Text a member typed goes in with `textContent`, never `innerHTML`.
- Colours are custom properties at the top of `styles.css`, each with a light and a dark value.
- Tests drive the page in Chromium with a fixed clock: `tests/board.test.js`.

## Standing criteria

- 360px wide without sideways scrolling; touch targets at least 44px high.
- No request leaves the page's own folder, and it works from `file://`.
- WCAG AA in light and in dark. State is never shown by colour alone.
- Dates and times are in the member's local time zone.
- Unreadable or missing stored data never leaves a blank page.

## Reviewer checklist

- Keyboard only: every action reachable, focus visible, focus lands somewhere sensible after a dialog closes or a card goes away.
- Form labels, inline errors tied to their field, focus on the first field that is wrong.
- Nothing decorative looks interactive.
- Week edges: a firing over Sunday midnight, one ending exactly at midnight, a week with a clock change.
- Two tabs open at once; a browser that refuses `localStorage`.
