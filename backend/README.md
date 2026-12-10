# Firefly backend

A small local server for the **Illustrate (Firefly)** note type. It holds your Adobe Firefly credentials so they never go inside the extension, calls Firefly's Generate Images API, and passes the finished images back to the side panel.

- No dependencies. Needs Node 18 or newer.
- Listens on `http://127.0.0.1:8787` only, so nothing outside your computer can call it.
- Only Chrome extensions are allowed to call it from a browser.
- Stops after `DAILY_LIMIT` generations a day (default 20), because every generation is a paid Firefly operation.

## Run it

1. Copy `.env.example` to `.env` and fill in your Client ID and Client Secret from Adobe Developer Console. `.env` is git-ignored; never commit it.
2. Start the server:

   ```bash
   cd backend
   node server.mjs
   ```

3. Check it: open http://127.0.0.1:8787/health. You should see `"configured": true`.

## Endpoints

| Method and path | What it does |
|---|---|
| `GET /health` | Whether credentials are set, and today's usage against the limit |
| `POST /illustrate` | Body `{ "prompt": "...", "numVariations": 1-4 }`. Starts a Firefly job and returns its `id` |
| `GET /illustrate/:id` | `running`, `succeeded` (with image links), `failed` or `cancelled` |
| `GET /illustrate/:id/image/:index` | The image itself, proxied so the extension never needs Adobe's storage links |
| `POST /illustrate/:id/cancel` | Asks Firefly to cancel a running job |

## Tests

```bash
node test.mjs
```

The tests run the real server against a fake Adobe sign-in and Firefly service, so they use no credentials or credits. They cover the success path, failed jobs, blocked prompts, Firefly rate limits, the daily cap, token refresh, bad credentials and missing credentials.

## Not yet checked against real Firefly

The request and response shapes follow Adobe's Firefly API docs (token from `ims-na1.adobelogin.com/ims/token/v3`, `POST /v3/images/generate-async`, polling the returned `statusUrl`, images at `result.outputs[].image.url`). The first real run is the test of that. Two things to watch for:

- **Cancel:** the HTTP method Firefly expects on `cancelUrl` wasn't confirmed. If cancel fails, the job is still marked cancelled here and nothing is placed.
- **Errors:** blocked prompts are recognised by Firefly's 400, 403 and 422 responses. If Firefly reports them differently, the side panel will show a general error instead.
