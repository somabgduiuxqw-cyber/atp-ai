# ATP AI Chat — Netlify + Cloudflare edition

A lightweight React/Vite frontend and a shared edge-compatible API handler. The same `server/api.ts` logic is called by Netlify Functions and Cloudflare Pages Functions.

## What works in this starter

- Existing ATP AI Chat website UI and browser-side Puter sign-in/chat.
- `GET /api/health` and `GET /api/v1/health`.
- `GET /api/v1/models` (cached for 5 minutes).
- `POST /api/v1/chat` (compact single-message format).
- `POST /api/v1/chat/completions` (OpenAI-compatible request/response shape).
- Private bot/API-key authentication and server-side AI provider key.
- Request-size and message-count validation.
- One shared API implementation for Netlify and Cloudflare Pages.

## Important provider distinction

The website's browser Puter.js sign-in/chat remains separate and uses the signed-in visitor's Puter account. The server API in this package uses an OpenAI-compatible provider endpoint configured by `AI_API_BASE_URL` and `AI_API_KEY`. This is intentional: a Telegram bot cannot automatically spend a Telegram user's personal Puter allowance just because their Telegram ID is linked. Do not assume the server-side API is free; the selected provider may charge for usage.

This starter does not yet implement persistent ATP accounts, database-backed conversation history, Telegram linking codes, or a Telegram webhook. Those need a shared database and a proper account/session design before they can be safely enabled on both hosts.

## Configure backend variables

Set these as backend environment variables/secrets on whichever host you deploy to:

- `BOT_API_KEY`: long random secret for server-to-server bot access.
- `AI_API_BASE_URL`: base URL of an OpenAI-compatible API, usually ending in `/v1` (do not append `/chat/completions`).
- `AI_API_KEY`: provider secret.
- `AI_DEFAULT_MODEL`: one model ID enabled by your provider.
- `AI_MODELS`: comma-separated model IDs exposed by `/api/v1/models`.

Never put secrets in frontend code, `VITE_` variables, the Android APK, Telegram bot source distributed to users, or GitHub. Keep the Telegram bot key on your bot's private server and call this API server-to-server.

## Deploy to Netlify

1. Push this folder to a Git repository.
2. Import it into Netlify.
3. Build command: `npm run build:netlify`.
4. Publish directory: `dist`.
5. Add all five variables above in Site configuration → Environment variables.
6. Deploy.

The function is routed at `/api/*`. Netlify function-level rate limiting is configured for 30 requests per IP per 60 seconds. Adjust after testing and review your plan limits.

## Deploy to Cloudflare Pages

1. Create a Pages project connected to this repository.
2. Framework preset: Vite (or None).
3. Build command: `npm run build:cloudflare`.
4. Build output directory: `dist`.
5. Add the same five variables as secrets/environment variables in the Pages project settings.
6. Deploy. `functions/api/[[path]].ts` handles `/api/*` using the same shared handler.

For CLI deployment, authenticate Wrangler first, then run:

```bash
npm install
npm run deploy:cloudflare
```

`wrangler.toml` is configured for Cloudflare Pages. If you later move to Cloudflare Workers, use a Workers-specific configuration and migration guide; Pages and Workers configuration files are not interchangeable.

## Test API

```bash
curl https://YOUR-SITE.example/api/health
curl https://YOUR-SITE.example/api/v1/models

curl -X POST https://YOUR-SITE.example/api/v1/chat \\
  -H 'Authorization: Bearer YOUR_BOT_API_KEY' \\
  -H 'Content-Type: application/json' \\
  -d '{"model":"your-model-id","message":"Hello ATP AI"}'
```

## Compact request format

```json
{"model":"your-model-id","message":"Hello"}
```

The API deliberately does not accept full chat history on `/api/v1/chat`. For multi-turn context, the caller must send the relevant messages to `/api/v1/chat/completions`. A conversation ID by itself does not preserve history until database-backed conversation storage is implemented.

## Credit and usage notes

- Static frontend files are served as assets; API calls invoke a function on either platform.
- Cache model discovery responses for five minutes to avoid repeated calls.
- Avoid polling health endpoints continuously.
- This package does not claim unlimited free hosting or AI usage. Provider charges and platform quotas still apply.
- Netlify and Cloudflare have different limits, configuration formats, and rate-limiting controls. The application logic is shared, not the platform billing or quotas.


Cloudflare Pages + D1 setup: see [README-CLOUDFLARE.md](./README-CLOUDFLARE.md).


## Conversation interface

The current frontend includes a conversation sidebar, new-chat creation, selecting/opening saved chats, and browser-local history persistence. Cross-device D1 synchronization is not yet implemented; see README-CLOUDFLARE.md.
