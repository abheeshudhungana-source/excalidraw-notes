# Changelog

## v0.0.4 (Dec 10, 2026)

- **Chart notes.** New **Chart (from a table)** note type: paste a table copied from a page (or type one) and it becomes a bar chart on the board, linked to the page. Understands tabs, commas and semicolons, thousands separators, decimal commas, percentages and negative numbers (drawn below a zero line).
- **Edit chart data.** Select a chart to see its data in the side panel, change it, and redraw it in place as one undo step.
- 13 tests for table parsing and chart layout (`cd prototype && npm test`).
- Credit: the "chart remembers its data" idea comes from Ishmam Haque's editable charts work on Excalidraw (issue #12977).

## v0.0.3 (Dec 10, 2026)

- **Illustrate with Adobe Firefly (experimental).** New note type: describe an image, Firefly generates 4 options, and the one you pick is placed on the board as a single image linked to the page. Cancel discards the results; nothing is placed without your choice.
- **Local Firefly backend** (`backend/`): holds the Firefly credentials so they never go in the extension, caps generations at 20 a day by default, and reports Firefly errors plainly instead of placing fake results. 15 tests against a fake Firefly service (`cd backend && node test.mjs`).
- Not yet tested against the real Firefly API.

## v0.0.2 (Dec 9, 2026)

- The side panel follows the active tab, and notes link to the real page.
- Hold-to-talk voice notes, tested in real Chrome.
- Dev auto-reload for unpacked installs and a one-command build (`npm run build`).

## v0.0.1 (Dec 7, 2026)

- First prototype: Excalidraw running in a Chrome side panel with note, sticky, heading and quote notes.
