# Feature Flow: Kiln Board

## Kind

One-page website for the Low Fire pottery studio. Plain HTML, CSS and JavaScript, no framework, no build step.

## Checks

- Full: `NODE_PATH=$(npm root -g) node --test tests/*.test.js`
- Targeted: `NODE_PATH=$(npm root -g) node --test --test-name-pattern="overlap" tests/*.test.js`
- Run it: open `index.html`, or `npx serve .` / `python3 -m http.server`

## Conventions

- Scheduling rule: `schedule.js` (no DOM), with a test in `tests/board.test.js`.
- Anything on screen: markup in `index.html`, behaviour in `app.js`, look in `styles.css`.
- Colours are custom properties at the top of `styles.css`, set once for light and once for dark.
- Text a member typed goes through `esc()` before it reaches `innerHTML`.

## Standing criteria

- No requests to other hosts; scripts stay classic (not modules) so `index.html` works from disk.
- No sideways scrolling from 360px up; WCAG AA in light and dark; touch targets 44px on phones.
- The page always opens on the current week, so the viewed week is not kept in the URL.
- Times are the browser's local time. Durations are real hours, also across a clock change.

## Reviewer checklist

- Keyboard only: open, fill, submit and close each dialog; focus is never lost.
- Form errors name the field and what to do, and are tied to the field.
- Nothing decorative looks interactive.
- Two tabs open: a change in one shows in the other and can't be overwritten by it.
- Tests drive the page in a real browser; a test that only reads the source doesn't count.
