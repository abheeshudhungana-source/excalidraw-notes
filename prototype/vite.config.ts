import { defineConfig } from "vite"; import react from "@vitejs/plugin-react"; import path from "node:path";

// Team build: set EXCALIDRAW_LOCAL to a locally built Excalidraw package (packages/excalidraw in an
// Excalidraw checkout) to use it in place of the published npm package. See TEAM_BUILD.md.
const local = process.env.EXCALIDRAW_LOCAL ? path.resolve(process.env.EXCALIDRAW_LOCAL) : null;

export default defineConfig({ plugins: [react()], define: { "process.env.IS_PREACT": JSON.stringify("false") },
  resolve: local ? {
    alias: [
      { find: /^@excalidraw\/excalidraw\/index\.css$/, replacement: path.join(local, "dist/prod/index.css") },
      { find: /^@excalidraw\/excalidraw$/, replacement: path.join(local, "dist/prod/index.js") },
    ],
    dedupe: ["react", "react-dom"], // one React for the extension and the local Excalidraw
  } : undefined,
  build: { outDir: "dist", emptyOutDir: true, rollupOptions: { input: { sidepanel: "sidepanel.html", permission: "permission.html" } } } });
