# Excalidraw Notes: voice notes about the page you're on (browser extension)

Status: idea, nothing built. Owner: Abheeshu Dhungana.

## What it is
A Chrome/Edge extension. Open the side panel on any web page and you get that page's board: an Excalidraw canvas (the MIT-licensed `@excalidraw/excalidraw` React component) saved per page URL. Pick an intent from a dropdown, hold to talk, say the note, check the transcript, and it lands on the board as one undo step.

Voice only makes notes. It does not draw arbitrary pictures (no shape geometry, no "move it left" ambiguity).

## Intents (dropdown)
| Intent | Lands on the board as |
|---|---|
| Note (default) | Plain text |
| Sticky | Text in a yellow box |
| Heading | Larger text that starts a new section/column |
| Quote | The text you highlighted on the page plus your spoken comment, linked to the page |

## Data per note
```
id, intent
text            raw transcript, editable before placing
source          page URL, page title, highlighted text (if any), time
position        x, y, width, height
elementIds      the Excalidraw elements it created (text, box)
createdAt
```
Every note also stores the page URL in Excalidraw's element `link` field, so clicking it opens the page.
Placement rule: each note goes 24 px below the previous one; a Heading starts a new column, so notes never overlap.

## Build order
1. MV3 extension skeleton + side panel embedding `@excalidraw/excalidraw`; one saved board per page URL (chrome.storage / IndexedDB).
2. Typed text box + intent dropdown -> notes placed with the placement rule, one undo step each. Proves the note pipeline before voice.
3. Page context: content script sends title, URL and highlighted text (makes Quote work).
4. Voice: a one-time mic-permission extension page (the side panel can't show the mic prompt); hold-to-talk with Chrome's Web Speech API first. If it doesn't work in the side panel: record in an offscreen document, or run Whisper locally (Transformers.js, tiny/base model, ~75 MB).
5. Transcript preview/edit before placing.
6. Export: PNG, .excalidraw file, Markdown list of notes.
7. Later, only if raw transcripts are too messy: Claude cleanup through a small backend (never put an API key in the extension).

## Known constraints and risks
- Chrome's Web Speech API sends audio to Google; local Whisper keeps it on-device. The privacy note must say which.
- Mic permission cannot be requested from the side panel, popup or offscreen document; it needs a normal extension page once.
- Chrome/Edge only at first (side panel API, WebGPU for local Whisper).
- Latency: show a "listening / working" indicator.
- Prior art: Scrawl (open source, draws over pages, per-URL storage), Draw on Page with Excalidraw, Excali Local. None does voice notes tied to page content.

## Out of scope for v1
Drawing shapes from voice, multi-user sync, Firefox/Safari, cloud accounts.
