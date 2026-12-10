# Backend: voice agent and Firefly

A small local server for two features of the extension:

- **The voice agent** (`POST /agent`): sends your command and what's on the current page to Claude, and returns a plan of notes and charts for you to approve.
- **Illustrate (Firefly)** (`/illustrate`): generates images with Adobe Firefly.

It holds your Anthropic and Firefly credentials so they never go inside the extension.

- No dependencies. Needs Node 18 or newer.
- Listens on `http://127.0.0.1:8787` only, so nothing outside your computer can call it.
- Only Chrome extensions are allowed to call it from a browser.
- Stops after `DAILY_LIMIT` Firefly generations (default 20) and `AGENT_DAILY_LIMIT` agent commands (default 50) a day, because both cost money.

## Run it

1. Copy `.env.example` to `.env` and fill in your Anthropic API key (for the agent) and your Firefly Client ID and Client Secret (for Illustrate). You can set just one of them; the other feature then reports that it isn't set up. `.env` is git-ignored; never commit it.
2. Start the server:

   ```bash
   cd backend
   node server.mjs
   ```

3. Check it: open http://127.0.0.1:8787/health. `"agentConfigured": true` means the agent is ready, `"configured": true` means Firefly is.

## Endpoints

| Method and path | What it does |
|---|---|
| `GET /health` | Whether credentials are set, and today's usage against the limits |
| `POST /agent` | Body `{ "command": "...", "page": { url, title, text, tables }, "screenshot": "data:image/jpeg;base64,..." }`. Returns `{ summary, actions }`; actions are notes, charts or Firefly prompts. Changes nothing by itself |
| `POST /illustrate` | Body `{ "prompt": "...", "numVariations": 1-4 }`. Starts a Firefly job and returns its `id` |
| `GET /illustrate/:id` | `running`, `succeeded` (with image links), `failed` or `cancelled` |
| `GET /illustrate/:id/image/:index` | The image itself, proxied so the extension never needs Adobe's storage links |
| `POST /illustrate/:id/cancel` | Asks Firefly to cancel a running job |

## Tests

```bash
node test.mjs
```

The tests run the real server against a fake Claude and a fake Adobe service, so they use no credentials or credits (26 tests). They cover the agent's request (page text, tables and screenshot), dropping malformed or unknown tool calls, Claude being busy or out of credit, Firefly's success path, failed jobs, blocked prompts, rate limits, the daily caps, token refresh, and bad or missing credentials.

## How the agent stays safe

- It only reads the page you're on, only when you give a command, and Chrome asks you once per site before the extension can read it.
- Page content is sent to Claude as data. The instructions tell Claude to ignore anything on a page that tries to give it orders, and to use only numbers actually shown on the page.
- Claude can only propose three things: add a note, add a chart, or ask Firefly for an image. Anything else it tries is dropped.
- Nothing is added until you click **Add to board**, and every item can be undone.

## Not yet checked against the real services

The agent follows Anthropic's Messages API with tool use (model `claude-sonnet-5-5` by default; change it with `ANTHROPIC_MODEL`). The Firefly calls follow Adobe's Firefly API docs (token from `ims-na1.adobelogin.com/ims/token/v3`, `POST /v3/images/generate-async`, polling the returned `statusUrl`, images at `result.outputs[].image.url`). The first real run is the test of that. Two things to watch for:

- **Cancel:** the HTTP method Firefly expects on `cancelUrl` wasn't confirmed. If cancel fails, the job is still marked cancelled here and nothing is placed.
- **Errors:** blocked prompts are recognised by Firefly's 400, 403 and 422 responses. If Firefly reports them differently, the side panel will show a general error instead.
