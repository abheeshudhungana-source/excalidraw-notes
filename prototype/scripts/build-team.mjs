// Builds the extension against a locally built Excalidraw (the team-integration branch) instead of npm.
//   node scripts/build-team.mjs [path to packages/excalidraw]
// Default path: ~/Code/excalidraw-team/packages/excalidraw
import { existsSync, rmSync, cpSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";

const local = path.resolve(process.argv[2] || process.env.EXCALIDRAW_LOCAL || path.join(homedir(), "Code/excalidraw-team/packages/excalidraw"));
const entry = path.join(local, "dist/prod/index.js");
if (!existsSync(entry)) {
  console.error(`No built Excalidraw at ${local}\nBuild it first: cd ${path.dirname(path.dirname(local))} && pnpm install && pnpm build:packages`);
  process.exit(1);
}
console.log("Using local Excalidraw:", local);
execFileSync(process.execPath, [path.join("node_modules", "vite", "bin", "vite.js"), "build"], { stdio: "inherit", env: { ...process.env, EXCALIDRAW_LOCAL: local } });

const fonts = path.join(local, "dist/prod/fonts");
rmSync("dist/fonts", { recursive: true, force: true });
if (existsSync(fonts)) cpSync(fonts, "dist/fonts", { recursive: true });
else console.warn("Warning: no fonts folder in the local build; text may fall back to system fonts.");

let commit = "unknown";
try { commit = execFileSync("git", ["-C", local, "log", "-1", "--format=%h %s"]).toString().trim(); } catch {}
writeFileSync("dist/build-id.txt", String(Date.now()));
writeFileSync("dist/team-build.txt", `Excalidraw from: ${local}\nCommit: ${commit}\n`);
console.log("Team build done. Load prototype/dist in chrome://extensions (Reload if already loaded).");
