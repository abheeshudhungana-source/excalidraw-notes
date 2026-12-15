# Backend: the voice agent

A small local server for the extension's **voice agent** (`POST /agent`). It sends your command and what's on the current page to Claude, and returns a plan of notes and charts for you to approve. It holds your Anthropic API key so it never goes inside the extension.

- No dependencies. Needs Node 18 or newer.
- Listens on `http://127.0.0.1:8787` only, so nothing outside your computer can call it.
- Only Chrome extensions are allowed to call it from a browser.
- Stops after `AGENT_DAILY_LIMIT` commands a day (default 50), because each one is billed by Anthropic.

## Run it

1. Copy `.env.example` to `.env` and put your Anthropic API key after `ANTHROPIC_API_KEY=`. `.env` is git-ignored; never commit it.
2. Start the server:

   ```bash
   cd backend
   node server.mjs
   ```

   It should print `Agent: Claude (claude-sonnet-5-5)`.
3. Check it: open http://127.0.0.1:8787/health. `"agentConfigured": true` means the agent is ready. In the extension, agent mode shows the same thing at the top of the panel.

## Endpoints

| Method and path | What it does |
|---|---|
| `GET /health` | Whether the API key is set, the model, and today's usage against the limit |
| `POST /agent` | Body `{ "command": "...", "page": { url, title, text, tables }, "screenshot": "data:image/jpeg;base64,..." }`. Returns `{ summary, actions }`; actions are notes or charts. Changes nothing by itself |

## Tests

```bash
node test.mjs
```

The tests run the real server against a fake Claude, so they use no key or credit (25 tests). They cover the access checks (wrong or missing origin, wrong host, non-JSON body, a pinned `EXTENSION_ID`), the request (page text, tables and screenshot), an adversarial page, dropping malformed or unknown tool calls, Claude being busy or out of credit, the daily cap (including surviving a restart), and a bad or missing key.

## Who can call it

The backend listens on 127.0.0.1 only. Before doing any work it checks that the Host header is `127.0.0.1:<port>` or `localhost:<port>`, that the Origin is your extension, and that `POST /agent` sends JSON; otherwise it answers 403 or 415. Set `EXTENSION_ID` in `.env` to your extension's ID from `chrome://extensions`. If you leave it empty, any `chrome-extension://` origin is accepted and the backend prints a reminder.

## How the agent stays safe

- It only reads the page you're on, only when you give a command, and Chrome asks you once per site before the extension can read it.
- Page content is sent to Claude as data. The instructions tell Claude to ignore anything on a page that tries to give it orders, and to use only numbers actually shown on the page.
- Claude can only propose two things: add a note or add a chart. Anything else it tries is dropped.
- Nothing is added until you click **Add to board**, and every item can be undone.

## Not yet checked against the real Claude API

The agent follows Anthropic's Messages API with tool use (model `claude-sonnet-5-5` by default; change it with `ANTHROPIC_MODEL`). The first real command is the test of that.

## History

Until v0.0.7 this backend also ran Adobe Firefly image generation (`/illustrate`). It was removed so the agent runs on Claude alone.
