# Feature Flow: Kiln Board

## Kind

Website: one static page in plain HTML, CSS and JavaScript. No build step, no dependencies.

## Checks

- Full: `NODE_PATH=$(npm root -g) node --test tests/*.test.js` (needs Playwright with Chromium installed globally)
- Targeted: add `--test-name-pattern "<words>"`
- Run it: open `index.html`, or serve the folder (`python3 -m http.server`) for scripts that reload

## Conventions

- Booking rules (durations, cooling, overlaps, weeks, sample data): `schedule.js`, with no DOM or storage code.
- Drawings and lettering: `art.js`. Page behaviour and storage: `app.js`. Colours are variables at the top of `styles.css`, light then dark.
- Classic scripts only: `type="module"` doesn't load from `file://`.
- The booking form's labels and button names are fixed by the brief. Don't use `aria-label`s containing them elsewhere; use `.vh` text.
- Escape member names with `esc()` before they go into markup.
- Tests drive the page in Chromium with a fixed clock: `tests/kiln-board.test.js`.

## Standing criteria

- 360px wide without sideways scrolling; touch targets at least 44px.
- No request leaves the page's own folder.
- WCAG AA contrast in light and dark; everything works by keyboard with visible focus.
- Times are shown in the visitor's own time zone; firings last real hours across clock changes.
- The page says plainly that bookings live in this browser only.

## Reviewer checklist

- Keyboard only: book, add shelves, cancel, undo. Focus is never lost to `<body>`.
- 360px, 768px and 1440px, light and dark, looked at as screenshots.
- A 40-letter name without spaces; a name containing HTML.
- Two tabs open: a booking in one can't double-book from the other.
- Corrupt or blocked `localStorage`.
- Nothing decorative looks interactive.
