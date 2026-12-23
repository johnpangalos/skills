# Feature Flow: Kiln Board

## Kind

Website: one static page in plain HTML, CSS and JavaScript. No build step, no dependencies.

## Checks

- Full: `NODE_PATH=$(npm root -g) node --test tests/*.test.js`
- Targeted: `NODE_PATH=$(npm root -g) node --test --test-name-pattern="<name>" tests/*.test.js`
- Run it: open `index.html`, or serve the folder over http for Playwright

## Conventions

- `schedule.js` holds the studio's rules and storage and never touches the page; `art.js` draws; `app.js` renders and handles events.
- Classic scripts, not modules: modules don't load from `file://`.
- Anything a member types goes into the page as text, never as HTML.
- Colours are custom properties in `style.css`, set once for light and once for dark.
- Behaviour tests drive the page in Chromium, in `tests/kiln-board.test.js`.

## Standing criteria

- No sideways scrolling at 360px. Touch targets at least 44px.
- WCAG AA contrast in light and dark. Everything works from the keyboard, with visible focus.
- No requests to other hosts. Works from disk.
- Times are in the user's local time zone.

## Reviewer checklist

- Keyboard path through booking, sharing, cancelling and undo; focus lands somewhere sensible after each.
- 360px width with the longest name the form takes.
- Labels and errors are tied to their fields.
- Missing, corrupt, full or blocked `localStorage`.
- Nothing decorative looks interactive.
