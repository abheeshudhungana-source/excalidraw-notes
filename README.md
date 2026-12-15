# Excalidraw Notes

Take notes beside any web page, on an Excalidraw board, by speaking instead of typing.

Excalidraw Notes is a Chrome extension that opens an [Excalidraw](https://github.com/excalidraw/excalidraw) whiteboard in the browser's side panel. Each page gets its own board, and every note links back to the page it came from.

> **Version 0.0.8, in active development.** This version hardens the local backend (only your extension may call it) and makes screenshots opt-in each time. Also see the [team build](TEAM_BUILD.md) for testing our team's Excalidraw PRs inside the extension. The side panel, typed notes, voice notes, links to the current page and chart notes work and have been tested in real Chrome, including by a teammate. The voice agent (Claude) is built but not yet tested against the real Claude API. Real page highlights and per-page saving are in progress. See [SPEC.md](SPEC.md) for the plan.

## What works today

- Excalidraw (`@excalidraw/excalidraw` 0.18.1) running inside a Chrome MV3 side panel, offline, with no console errors.
- The board follows the tab you're on, and every note links to that page (URL and title stored on the note).
- Hold-to-talk voice notes in the side panel (Chrome speech recognition; mic granted once). Tested in real Chrome on Dec 9, 2026; the mic permission survives a Chrome restart.
- Four note types: **note**, **sticky** (to-do), **heading**, **quote**. Each is placed below the last one and undoes in one step.
- **Voice agent:** say a command like "turn the table on this page into a price vs year graph". The agent (Claude) reads the page, proposes notes and charts, and adds them when you approve.
- **Chart notes:** paste a table from a page and it becomes a bar, line or scatter chart on the board. Select the chart to edit its data and redraw it in place.
- A demo page with hold-to-talk (Web Speech API), highlight-to-quote, a Draw toggle and Markdown export.

## Try it

```bash
cd prototype
npm install
npm run build   # builds and copies Excalidraw's fonts into dist/
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose `prototype/dist`. Pin **Excalidraw Notes** and click it on any page.

While you're developing, an unpacked install reloads itself after each `npm run build`, so you don't need to click reload in Chrome.

More details on the prototype and its test scripts: [prototype/README.md](prototype/README.md).

## Voice agent

Pick **🤖 Agent (voice commands)** in the note-type menu. Hold **🎤 Hold to talk**, say a command, and let go. Or type it and click **Ask**. For example:

- "Read the data in the spreadsheet on this page and turn it into an x-y graph."
- "Make a bar chart of the population column."
- "Add a heading for this article, and a sticky to check the sources."

What happens:
1. The first time on a site, Chrome asks whether Excalidraw Notes may read it. The agent can only read sites you allow, and only when you give a command.
2. It reads the page's text and tables. It sends a screenshot only if you tick **Send a screenshot of this page to Claude (Anthropic)**. The box starts unticked and unticks itself after every command, so each screenshot is a deliberate choice (useful for pages that draw their data instead of using real tables; avoid it on pages with private information).
3. Claude plans what to add and shows the plan, including the full text of every note and every number in every chart. Nothing is added until you click **Add to board**.

Claude is **instructed** to use only numbers that are on the page and to treat page text as data, not instructions. That's an instruction, not a guarantee: models can misread a table or be misled by a page. **Check the plan before you click Add to board.** The agent can only add notes and charts (any other action it tries is dropped), and links on notes always come from the tab's address, never from the model.

The agent needs the local backend with your own Anthropic API key (see below). A Chrome extension can only see web pages, not the rest of your computer.

## Chart notes

Pick **Chart (from a table)** in the note-type menu and choose **Bar**, **Line (x-y)** or **Scatter (x-y)**. For x-y charts the first two number columns are x and y; if only one column has numbers, the first column is used as categories along the x axis. Copy a table from the page you're reading (or type one: one row per line, a label then a number) into the box, add an optional title, and click **Add chart**. Tabs, commas and semicolons all work, as do formats like `1,234.5`, `1.234,5`, `45%` and `(30)`. Negative numbers are drawn below a zero line.

The chart is one group on the board, linked to the page, and it keeps its data. Select it and an **Edit chart data** box appears: change the numbers or title and click **Redraw chart**. It redraws in the same spot as one undo step.

Chart notes are drawn with Excalidraw's public API, so Excalidraw itself isn't modified. The idea of charts that remember their data comes from [Ishmam Haque](https://github.com/IshmamHaque1112)'s editable charts work on Excalidraw (issue #12977).

Run the chart and agent tests with `cd prototype && npm test` (Node 22.18 or newer).

## The local backend

The voice agent **requires a self-hosted local backend** that you run on your own computer. It holds your Anthropic API key so the key never goes inside the extension. Without it, typed notes, voice notes and chart notes still work; only the agent doesn't.

```bash
cd backend
cp .env.example .env   # then add your Anthropic API key and your extension's ID
node server.mjs
```

Set `EXTENSION_ID` in `.env` to the ID shown under Excalidraw Notes in `chrome://extensions`. Then only your extension can call the backend. Requests from websites, other origins, the wrong host name, or without a JSON body are refused (403/415) before any work is done, so a web page can't spend your credit.

Agent commands are billed by Anthropic; the backend stops after 50 a day by default. The count is taken before each call and saved in `backend/usage.json`, so restarting the backend doesn't reset it. In agent mode the panel shows whether Claude is connected. See [backend/README.md](backend/README.md) for details, and [SPEC.md](SPEC.md) for the design.

## Testing so far

| What | How | Result |
|---|---|---|
| Excalidraw in the side panel | Real Chrome, Dec 7 and 9 | Works, 0 console errors |
| Notes link to the current page | Automated test + real Chrome | Works, follows tab switches and navigation |
| Voice notes (mic in the side panel) | Real Chrome, Dec 9, then again after a Chrome restart | Works, permission persists |
| Hands-on test by a teammate | Dec 10 | Confirmed it works |
| Chart notes and agent planning | `cd prototype && npm test` (26 tests) | Pass |
| Backend (Claude agent, access checks, adversarial page) | `cd backend && node test.mjs` (25 tests, fake Claude) | Pass |
| Backend access checks with the real extension in Chrome | Not yet | Next |
| Voice agent against the real Claude API | Not yet | Next |

## Roadmap

Done: mic in the side panel, links to the current page, chart notes, voice agent (built, tested against a fake Claude).

Next:
1. Test the voice agent against the real Claude API.
2. Save one board per page (IndexedDB), so notes survive closing the panel.
3. Quotes from highlighted text on the page (activeTab + scripting).
4. Smaller build (drop the CJK font) and fix Excalidraw's toolbar covering the first note in a narrow panel.
5. Export to PNG, `.excalidraw` and Markdown.

## Credits

Built on [Excalidraw](https://github.com/excalidraw/excalidraw) (MIT) via its official npm package. Excalidraw itself is not modified. This project is not affiliated with the Excalidraw team.

Idea and spec by Abheeshu Dhungana. The prototype was built with Claude Code.

## License

[MIT](LICENSE)
