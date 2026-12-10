# Excalidraw Notes: prototype

Throwaway prototype from Dec 7, 2026, built with Claude Code (running in Agent Orchestrator) from SPEC.md. It proves that Excalidraw (`@excalidraw/excalidraw` 0.18.1) runs inside a Chrome side panel, and it demos the note flow.

Restored on Dec 9, 2026 from the session log, after macOS cleared the original temp folder. Both builds were checked after restoring.

## Two builds

- **Chrome extension** (`vite.config.ts`): `public/manifest.json` (MV3 side panel), `sidepanel.html` + `src/sidepanel.tsx`, `permission.html` + `src/permission.ts` (grants the mic once; the side panel can't show the prompt).
  `npm install && npx vite build`, then copy fonts: `cp -R node_modules/@excalidraw/excalidraw/dist/prod/fonts dist/fonts`. Load `dist/` unpacked in chrome://extensions.
- **Demo page** (`vite.demo.config.ts`): `demo.html` + `src/demo.tsx` + `src/demo.css`. A fake article beside a narrow board, with hold-to-talk (Web Speech, or `?sim` for scripted voice), highlight-to-quote, stickies, one undo per note, Markdown export.
  `npx vite build -c vite.demo.config.ts` builds into `dist-demo/`. Serve this folder (`python3 -m http.server 3011`) and open `http://127.0.0.1:3011/dist-demo/demo.html` (add `?sim` for scripted voice).

## Scripts (Playwright + Chrome for Testing)

- `probe.cjs`: loads the extension pages and checks for errors and CSP problems.
- `demo-test.cjs`: drives the demo (place notes, undo, export).
- `record.cjs` / `record2.cjs`: record the 48 s demo video and the 68 s pitch video. Set `DEMO_URL` and `OUT` to change the page and output file. Needs `playwright` installed and `CHROME_BIN` pointing at a Chrome binary.

## Known gaps (from the Dec 7 review)

Mic in the real side panel: works (Dec 9). The full build is 21 MB, 12 MB of it the CJK font. The toolbar covers notes in a narrow panel. Long headings overflow.
