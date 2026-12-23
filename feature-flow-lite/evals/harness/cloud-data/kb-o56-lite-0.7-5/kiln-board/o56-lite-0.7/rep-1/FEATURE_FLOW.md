# Feature Flow: Kiln Board

## Kind

Website: one static page, plain HTML, CSS and JavaScript, no build step, no dependencies.

## Checks

- Full: `NODE_PATH=$(npm root -g) node --test tests/*.test.js`
- Targeted: add `--test-name-pattern="shelves"`
- Run it: open `index.html` from disk, or serve the folder with `python3 -m http.server`

## Conventions

- Booking rules (durations, overlap, free time, sample bookings) go in `schedule.js`, which never touches the page.
- Page behaviour goes in `app.js`. Text a member typed goes through `esc()` before it reaches `innerHTML`.
- Colours are custom properties at the top of `styles.css`, each with a light and a dark value.
- Tests drive the page in Chromium with a fixed clock, in `tests/kiln-board.test.js`.

## Standing criteria

- No requests to other hosts, and the page works from `file://`.
- 360px wide without sideways scrolling; touch targets at least 44px tall on a phone.
- WCAG AA in light and dark; everything works from the keyboard.
- The page always opens on this week, so the week shown is not kept in the URL.
- The page says that bookings live in this browser only.

## Reviewer checklist

- Keyboard navigation, visible focus, and where focus goes after a dialog closes or a ticket disappears.
- Form labels and errors; nothing decorative that looks interactive.
- Two tabs open on the same bookings: no double booking, no lost booking, never more than 4 shelves.
- Weeks with a clock change; firings over Sunday midnight; a firing that starts the minute cooling ends.
- Missing, corrupt or blocked `localStorage`.
- A double click on a form’s button, and a click made straight after a form closes: neither may do something unexpected.
