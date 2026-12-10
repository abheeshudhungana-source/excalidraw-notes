# Excalidraw Notes

Take notes beside any web page, on an Excalidraw board, by speaking instead of typing.

Excalidraw Notes is a Chrome extension that opens an [Excalidraw](https://github.com/excalidraw/excalidraw) whiteboard in the browser's side panel. Each page gets its own board, and every note links back to the page it came from.

> **Version 0.0.5, early prototype.** The side panel, typed notes, voice notes, links to the current page and chart notes work. The voice agent (Claude) and Illustrate (Adobe Firefly) are built but not yet tested against the real services. Real page highlights and per-page saving are in progress. See [SPEC.md](SPEC.md) for the plan.

## What works today

- Excalidraw (`@excalidraw/excalidraw` 0.18.1) running inside a Chrome MV3 side panel, offline, with no console errors.
- The board follows the tab you're on, and every note links to that page (URL and title stored on the note).
- Hold-to-talk voice notes in the side panel (Chrome speech recognition; mic granted once). Tested in real Chrome on Dec 9, 2026.
- Four note types: **note**, **sticky** (to-do), **heading**, **quote**. Each is placed below the last one and undoes in one step.
- **Voice agent:** say a command like "turn the table on this page into a price vs year graph". The agent (Claude) reads the page, proposes notes and charts, and adds them when you approve.
- **Chart notes:** paste a table from a page and it becomes a bar, line or scatter chart on the board. Select the chart to edit its data and redraw it in place.
- **Illustrate (Firefly):** describe an image, pick one of 4 Firefly results and place it on the board (needs the local backend; see below).
- A demo page with hold-to-talk (Web Speech API), highlight-to-quote, a Draw toggle and Markdown export.

## Try it

```bash
cd prototype
npm install
npx vite build
cp -R node_modules/@excalidraw/excalidraw/dist/prod/fonts dist/fonts
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose `prototype/dist`. Pin **Excalidraw Notes** and click it on any page.

More details on the prototype and its test scripts: [prototype/README.md](prototype/README.md).

## Voice agent

Pick **🤖 Agent (voice commands)** in the note-type menu. Hold **🎤 Hold to talk**, say a command, and let go. Or type it and click **Ask**. For example:

- "Read the data in the spreadsheet on this page and turn it into an x-y graph."
- "Make a bar chart of the population column."
- "Add a heading for this article, and a sticky to check the sources."
- "Illustrate how this water filter works." (hands off to Firefly)

What happens:
1. The first time on a site, Chrome asks whether Excalidraw Notes may read it. The agent can only read sites you allow, and only when you give a command.
2. It reads the page's text and tables, plus a screenshot of what's visible if that box is ticked (useful for pages that draw their data instead of using real tables).
3. Claude plans what to add and shows the plan: "Line chart 'Price': 12 points (Year vs Price)". Nothing is added until you click **Add to board**.

The agent is told to use only numbers that are actually on the page, and never to guess. It needs the local backend with an Anthropic API key (see below). A Chrome extension can only see web pages, not the rest of your computer.

## Chart notes

Pick **Chart (from a table)** in the note-type menu and choose **Bar**, **Line (x-y)** or **Scatter (x-y)**. For x-y charts the first two number columns are x and y; if only one column has numbers, the first column is used as categories along the x axis. Copy a table from the page you're reading (or type one: one row per line, a label then a number) into the box, add an optional title, and click **Add chart**. Tabs, commas and semicolons all work, as do formats like `1,234.5`, `1.234,5`, `45%` and `(30)`. Negative numbers are drawn below a zero line.

The chart is one group on the board, linked to the page, and it keeps its data. Select it and an **Edit chart data** box appears: change the numbers or title and click **Redraw chart**. It redraws in the same spot as one undo step.

Chart notes are drawn with Excalidraw's public API, so Excalidraw itself isn't modified. The idea of charts that remember their data comes from [Ishmam Haque](https://github.com/IshmamHaque1112)'s editable charts work on Excalidraw (issue #12977).

Run the chart and agent tests with `cd prototype && npm test` (Node 22.18 or newer).

## Illustrate with Adobe Firefly (experimental)

Pick **Illustrate (Firefly)** in the note-type menu, describe an image and click **Generate**. Firefly makes 4 options; click one to place it on the board as a single image, linked to the page. Nothing is placed until you pick, and Cancel discards the results.

## The local backend

The voice agent and Illustrate both need the local backend, which holds your Anthropic key and Firefly credentials so they never go inside the extension:

```bash
cd backend
cp .env.example .env   # then add your Anthropic API key and/or Firefly credentials
node server.mjs
```

Agent commands (Claude) and Firefly images both cost money; the backend stops after 50 agent commands and 20 images a day by default. See [backend/README.md](backend/README.md) for details, and [SPEC.md](SPEC.md) for the design.

## Roadmap

1. ~~Mic access from the side panel~~ (works).
2. ~~Links to the current page~~ (works, via the tabs permission). Next: highlighted text for quotes (activeTab + scripting).
3. Hold-to-talk with a transcript preview before a note is placed.
4. One saved board per page (IndexedDB), and a smaller build (drop the CJK font).
5. Export to PNG, `.excalidraw` and Markdown.

## Credits

Built on [Excalidraw](https://github.com/excalidraw/excalidraw) (MIT) via its official npm package. Excalidraw itself is not modified. This project is not affiliated with the Excalidraw team.

Idea and spec by Abheeshu Dhungana. The prototype was built with Claude Code.

## License

[MIT](LICENSE)
