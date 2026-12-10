# Excalidraw Notes

Take notes beside any web page, on an Excalidraw board, by speaking instead of typing.

Excalidraw Notes is a Chrome extension that opens an [Excalidraw](https://github.com/excalidraw/excalidraw) whiteboard in the browser's side panel. Each page gets its own board, and every note links back to the page it came from.

> **Version 0.0.4, early prototype.** The side panel, typed notes, voice notes, links to the current page and chart notes work. Illustrate with Adobe Firefly is built but not yet tested against the real Firefly API. Real page highlights and per-page saving are in progress. See [SPEC.md](SPEC.md) for the plan.

## What works today

- Excalidraw (`@excalidraw/excalidraw` 0.18.1) running inside a Chrome MV3 side panel, offline, with no console errors.
- The board follows the tab you're on, and every note links to that page (URL and title stored on the note).
- Hold-to-talk voice notes in the side panel (Chrome speech recognition; mic granted once). Tested in real Chrome on Dec 9, 2026.
- Four note types: **note**, **sticky** (to-do), **heading**, **quote**. Each is placed below the last one and undoes in one step.
- **Chart notes:** paste a table from a page and it becomes a bar chart on the board. Select the chart to edit its data and redraw it in place.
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

## Chart notes

Pick **Chart (from a table)** in the note-type menu. Copy a table from the page you're reading (or type one: one row per line, a label then a number) into the box, add an optional title, and click **Add chart**. Tabs, commas and semicolons all work, as do formats like `1,234.5`, `1.234,5`, `45%` and `(30)`. Negative numbers are drawn below a zero line.

The chart is one group on the board, linked to the page, and it keeps its data. Select it and an **Edit chart data** box appears: change the numbers or title and click **Redraw chart**. It redraws in the same spot as one undo step.

Chart notes are drawn with Excalidraw's public API, so Excalidraw itself isn't modified. The idea of charts that remember their data comes from [Ishmam Haque](https://github.com/IshmamHaque1112)'s editable charts work on Excalidraw (issue #12977).

Run the chart tests with `cd prototype && npm test`.

## Illustrate with Adobe Firefly (experimental)

Pick **Illustrate (Firefly)** in the note-type menu, describe an image and click **Generate**. Firefly makes 4 options; click one to place it on the board as a single image, linked to the page. Nothing is placed until you pick, and Cancel discards the results.

This needs the local backend, which holds your Firefly credentials so they never go inside the extension:

```bash
cd backend
cp .env.example .env   # then fill in your Client ID and Client Secret
node server.mjs
```

Every generation is a paid Firefly operation, and the backend stops after 20 a day by default. See [backend/README.md](backend/README.md) for details, and [SPEC.md](SPEC.md) for the design.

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
