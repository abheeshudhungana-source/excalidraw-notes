# Changelog

## v0.0.19 (Dec 23, 2026)
- Removed the center watermark entirely (the client turned it down). The only watermark is MADE WITH EXCALIDRAW in the bottom-right corner.

## v0.0.18 (Dec 23, 2026)
- One watermark, in the bottom-right corner: MADE WITH EXCALIDRAW, text only, on the board and in exports (the client's choice). If a shape is in that corner, the mark sits just below the drawing at the right edge. The Single/Board style menu is gone.

## v0.0.17 (Dec 21, 2026)
- Watermark text now reads MADE WITH EXCALIDRAW (client's wording, all caps), on the board, in each shape and in exports.

## v0.0.16 (Dec 21, 2026)
- The excalidraw.com link works even with the watermark off: copied images paste as linked pictures, Cmd+C carries the link, and SVG and PNG files carry a hidden "Made with Excalidraw" note. The LINK switch stays in the Export dialog while the watermark is off.

## v0.0.15 (Dec 21, 2026)
- The style drop-down only shows while the WATERMARK LED is on; the chosen style is kept for when it's turned back on.

## v0.0.14 (Dec 21, 2026)
- Watermark style drop-down next to the WATERMARK LED: **Single** puts a mark on each shape; **Board** puts one mark across the whole drawing, sized to its width and height. The choice is remembered and applies to the board and exports.

## v0.0.13 (Dec 21, 2026)
- Per-shape watermarks: while the WATERMARK LED is on, every rectangle, diamond, ellipse and image carries its own faint "Excalidraw", on the board and in exports. Replaces the big background watermark.
- Each shape has its own WATERMARK LED in its style panel (under Opacity) to turn its mark off.
- Needs Excalidraw `center-led-toggle` with the "shapes" style.

## v0.0.12 (Dec 21, 2026)

- **The LINK switch moved into the export toolbar.** The retro LED LINK switch now sits in Excalidraw's Export image dialog, under "Give Excalidraw a nod", whenever the watermark is on, with "Exports link to excalidraw.com" under the preview while it's on. The top bar keeps only the WATERMARK LED. The dialog's switch sets the link for SVG exports, pasted images, the share caption and Cmd+C copies, and the panel remembers your choice. Needs the team build of Excalidraw (`center-led-toggle`).
- Demo in a test Chromium at side-panel width: 14 of 14 checks (LED shows with the watermark on and hides with it off, SVG export and Cmd+C with LINK on and off, choice kept after reopening). Extension tests: 21 and 5 passing.

## v0.0.10 (Dec 21, 2026)

- **Cmd+C carries the link.** While the watermark and LINK are on, copying shapes from the board with Cmd+C now includes the excalidraw.com link in what's copied (a `"source"` line at the top). Pasting back into Excalidraw still pastes the shapes. With LINK or the watermark off, no link is added. Needs the team build of Excalidraw (`center-led-toggle`).
- **Fix: the switches now take effect as soon as the panel opens.** Excalidraw reset the export credit to off after it finished loading, so until you flipped a switch, exports and copies acted as if the watermark was off even though the LED showed ON. The panel now sends its settings again when that happens.
- Demo in a test Chromium with the built extension: 8 of 8 checks (Cmd+C with the link on, off and with the watermark off, and pasting back). The v0.0.9 checks still pass (16 of 16). Extension tests: 21 and 5 passing.

## v0.0.9 (Dec 21, 2026)

- **LINK switch.** The "↗ excalidraw.com" button is now a second LED switch, LINK, shown while the watermark is on (hover: "Link exports to excalidraw.com"). It turns the excalidraw.com link in exports on or off without removing the watermark: the clickable watermark in SVG exports and Copy as SVG, the linked image when pasting into docs and email, and the link in the share caption. It starts on and remembers your choice. Screenshots and PNG files are plain pictures, so they show the watermark but can't carry a clickable link. Needs the team build of Excalidraw (`center-led-toggle`), which gained an `exportAttributionLink` setting for this.
- **Hover labels hide when the pointer leaves.** They used to stay up after a click, because they also showed while the switch had focus. Now they show on hover, or on keyboard focus only.
- Checked in a test Chromium with the built extension loaded: 16 of 16 checks, including copying with the link on and off. Extension tests: 21 and 5 passing.

## v0.0.8 (Dec 21, 2026)

- **Excalidraw watermark with a retro LED switch**, from the team's watermark work for our client (branch `center-led-toggle` on abheeshudhungana-source/excalidraw). The switch sits in the side panel's top bar: green ON or red OFF, "Help us stay free" on hover, and an "↗ excalidraw.com" link while it's on. It starts on and remembers your choice.
- **On the board:** while the switch is on, a faint "Excalidraw" sits across the middle of the drawing, sized and placed like the export's Center watermark. It follows scroll and zoom, and clicks pass through it.
- **In exports (team build):** the switch drives Excalidraw's export credit (Center style, Medium), so PNG, SVG and copy to clipboard carry the same watermark. Turning the credit off in the export dialog turns the LED off too. The npm build (Excalidraw 0.18.1) has no export credit, so there only the board shows the watermark.
- Checked in a test Chromium with the built extension loaded: 15 of 15 checks (switch, hover text, link, board watermark on and off, export preview on and off, choice remembered). Extension tests: 5 of 5.

## v0.0.7 (Dec 14, 2026)

- **Firefly removed.** The voice agent runs on Claude only. The Illustrate note type, the Firefly image picker, the agent's `illustrate` tool and the backend's `/illustrate` routes and Firefly credentials are gone. Asked for a picture, the agent now says it can't make images and offers a note or chart.
- Agent mode shows which brain is connected ("Brain: Claude (claude-sonnet-5-5)") or what's missing, and backend errors name the agent instead of Firefly.
- Backend tests: 15, against a fake Claude.

## v0.0.6 (Dec 14, 2026)

- **Team build.** `npm run build:team` builds the extension against a locally built Excalidraw instead of the npm package, so the team's open Excalidraw PRs can be tested inside the side panel. See [TEAM_BUILD.md](TEAM_BUILD.md).
- The team branch, `team-integration` on abheeshudhungana-source/excalidraw, merges 11 PRs from Ishmam and Huma onto Excalidraw's latest `master`. 11 more PRs aren't in yet because they conflict; TEAM_BUILD.md lists each and why.
- The team build script copies files with Node, so it also works in Windows PowerShell.
- The normal `npm run build` is unchanged and still uses Excalidraw 0.18.1 from npm.

## Testing (Dec 10, 2026)

- Voice notes work in real Chrome, and the mic permission survives a Chrome restart.
- A teammate tested the extension hands-on and confirmed it works.
- All 26 extension tests and 26 backend tests pass. The voice agent and Illustrate are still untested against the real Claude and Firefly APIs.

## v0.0.5 (Dec 10, 2026)

- **Voice agent.** New **🤖 Agent (voice commands)** mode: hold to talk (or type) a command like "turn the table on this page into an x-y graph". Claude reads the current page (text, tables and an optional screenshot), plans notes and charts, and shows the plan; nothing is added until you click **Add to board**. It can also hand image requests to Firefly.
- The agent reads a site only after you allow it (Chrome asks once per site), and only when you give a command.
- **x-y charts.** Chart notes can now be line or scatter charts, from pasted tables or from the agent, and stay editable.
- Bar charts now use a numeric first column (like years) as labels instead of values.
- Backend: new `POST /agent` endpoint, 50 commands a day by default, 11 new tests against a fake Claude (26 in all). Extension: 26 chart and agent tests.
- Not yet tested against the real Claude API.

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
