# Excalidraw Notes

Take notes beside any web page, on an Excalidraw board, by speaking instead of typing.

Excalidraw Notes is a Chrome extension that opens an [Excalidraw](https://github.com/excalidraw/excalidraw) whiteboard in the browser's side panel. Each page gets its own board, and every note links back to the page it came from.

> **Status: early prototype.** The side panel and typed notes work. Voice, real page highlights and per-page saving are in progress. See [SPEC.md](SPEC.md) for the plan.

## What works today

- Excalidraw (`@excalidraw/excalidraw` 0.18.1) running inside a Chrome MV3 side panel, offline, with no console errors.
- Four note types: **note**, **sticky** (to-do), **heading**, **quote**. Each is placed below the last one and undoes in one step.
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

## Roadmap

1. Test microphone access from the side panel (granted once on an extension page).
2. Content script for the real page: URL, title, highlighted text, correct source links.
3. Hold-to-talk with a transcript preview before a note is placed.
4. One saved board per page (IndexedDB), and a smaller build (drop the CJK font).
5. Export to PNG, `.excalidraw` and Markdown.

## Credits

Built on [Excalidraw](https://github.com/excalidraw/excalidraw) (MIT) via its official npm package. Excalidraw itself is not modified. This project is not affiliated with the Excalidraw team.

Idea and spec by Abheeshu Dhungana. The prototype was built with Claude Code.

## License

[MIT](LICENSE)
