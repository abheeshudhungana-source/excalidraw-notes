# Team build (v0.0.6): test the team's Excalidraw fixes inside Excalidraw Notes

> **v0.0.8, watermark demo:** to get the watermark in exports, build Excalidraw from the `center-led-toggle` branch (abheeshudhungana-source/excalidraw) instead of `team-integration`, then run `npm run build:team`. The LED switch and the board watermark work in any build; the watermark in exported and copied images needs that branch.

Normally the extension uses Excalidraw's published npm package (0.18.1). The team build swaps that for Excalidraw built from **`team-integration`**, a branch on [abheeshudhungana-source/excalidraw](https://github.com/abheeshudhungana-source/excalidraw/tree/team-integration) that merges our team's open PRs onto Excalidraw's latest `master` (3eeb602, Dec 14). The normal `npm run build` is unchanged.

## What's in `team-integration`

| PR / branch | Who | What |
|---|---|---|
| #12809 | Ishmam | All-negative charts top out at 0 without an overlapping line |
| #12814 | Ishmam | Decimal commas read correctly in pasted chart data |
| #12901 | Ishmam | Negative values shown in pasted radar charts |
| #12933 | Ishmam | Search results show matches as written, not in the query's casing |
| #12938 | Ishmam | Non-finite positions and sizes in a file are reset instead of blanking the canvas |
| #12968 | Ishmam | Bare-domain links like `example.com` open as https |
| #12970 | Ishmam | Letter shortcuts work on non-Latin keyboard layouts |
| #12991 | Ishmam | Find and replace on the canvas |
| #12993 | Ishmam | Alt text for images, used in SVG exports |
| #13036 | Huma | FontPicker flaky test fix (test only) |
| feat/align-frames-8750 | Huma | Align frames, moving their contents along (#8750) |

All 11 merged with no conflicts. The combined branch has **not been built or tested yet**; a clean merge doesn't prove the fixes work together.

### Not included yet, and why

| PR | Who | Reason |
|---|---|---|
| #12840 | Abheeshu | Conflicts with Excalidraw's current `renderElement.ts`; needs a rebase on `master` |
| #12829, #12835, #12903 | Ishmam | Each conflicts with Excalidraw's current `master`; need rebases |
| #12884 | Lady D | Fixes the same decimal-comma bug as #12814, in the same file. The team should pick one |
| #12978, #12983, #12985, #12987, #12989 | Ishmam | Chart features conflict with each other and with his chart fixes (`charts/index.ts`, `locales/en.json`) |
| #12936 | Ishmam | Conflicts with #12933 in `search.test.tsx` |

A PR can be added once it merges cleanly: `git merge` it into `team-integration`, push, and rebuild.

## Build it (on your Mac, in Terminal)

1. Get the team branch of Excalidraw (once):
   ```bash
   cd ~/Code
   git clone --branch team-integration https://github.com/abheeshudhungana-source/excalidraw.git excalidraw-team
   ```
   Later, to update it: `cd ~/Code/excalidraw-team && git pull`.
2. Build Excalidraw's packages (needs pnpm: `npm install -g pnpm` if you don't have it):
   ```bash
   cd ~/Code/excalidraw-team
   pnpm install
   pnpm build:packages
   ```
3. Build the extension against it:
   ```bash
   cd ~/Code/excalidraw-notes-github/prototype
   git pull
   npm install
   npm run build:team
   ```
   It looks for `~/Code/excalidraw-team/packages/excalidraw`; pass another path if yours differs: `node scripts/build-team.mjs /path/to/packages/excalidraw`.
4. In `chrome://extensions`, click **Reload** on Excalidraw Notes (version 0.0.6). `dist/team-build.txt` records which Excalidraw commit it was built from.

To go back to the published Excalidraw, run `npm run build` and reload.

## What to test in the side panel

| PR | How to test | Testable here? |
|---|---|---|
| #12809 | Copy a table where every value is negative (`A	-3` / `B	-5`), paste it on the board, pick a bar chart. Bars hang from 0; no extra line on top | Yes |
| #12814 | Paste `Jan	0,6` / `Feb	1,25` and make a chart. Bars are 0.6 and 1.25, not 6 and 125 | Yes |
| #12901 | Paste data with negative values and choose the radar chart. Negative values are shown, not drawn as 0 | Yes |
| #12933 | Write `Hello`, open Find (Cmd+F), search `hello`. The result shows `Hello` | Yes |
| #12938 | Open a `.excalidraw` file with a `1e999` position (Ishmam's PR has one). The canvas isn't blank | Yes, if Open works in the panel |
| #12968 | Add the link `example.com` to a shape and open it. It goes to `https://example.com` | Yes |
| #12970 | Switch the Mac keyboard to Russian, click the board, press the key where R is. The rectangle tool turns on | Yes |
| #12991 | Cmd+F, type a word, use Replace | Yes |
| #12993 | Insert an image, add alt text, export as SVG. The SVG has the alt text | Yes |
| #8750 | Draw two frames with a shape in each, select both frames, Align top. Both frames line up and their shapes move with them | Yes |
| #13036 | Test-only change | No: nothing to see in the app |

**Known difference:** newer Excalidraw renamed the prop that hands the board to the app (`excalidrawAPI` became `onExcalidrawAPI`, upstream PR #10870, March 2026). Before v0.0.6's fix (Dec 14), notes did nothing in the team build because of this. The extension now passes both, so it works with either version.

Note anything that works on excalidraw.com but not in the side panel: that's an extension problem (narrow panel, permissions), not a problem with the PR.
