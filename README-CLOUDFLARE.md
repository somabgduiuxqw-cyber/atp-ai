# ATP AI Chat — Cloudflare Pages + D1

This package includes the existing ATP AI Chat frontend/API adapter and a starter
Cloudflare D1 schema for accounts, conversations, messages, Telegram links, and
one-time Telegram linking codes.

## Does Cloudflare require D1?

No. Cloudflare Pages can serve a website and Functions without D1. D1 is useful
for ATP AI Chat because account links, conversations, message history, and
one-time linking codes need persistent storage shared by the website, Android
app, and Telegram bot.

## D1 is not an API key

Do not put a D1 credential or database secret in a public `env.js`.
Cloudflare Pages Functions receive the database through the server-side `DB`
binding configured in `wrangler.toml`. The browser must never connect directly
to D1. `functions/_shared/env.ts` reads that server-side binding.

## Setup

1. Create a Cloudflare D1 database named `atp-ai-chat-db` in the dashboard
   (Workers & Pages → D1 SQL Database), or run `npx wrangler d1 create atp-ai-chat-db`.
2. Copy the returned database ID into `wrangler.toml`, replacing
   `REPLACE_WITH_YOUR_D1_DATABASE_ID`.
3. Apply the schema with `npx wrangler d1 migrations apply atp-ai-chat-db --remote`.
4. Install packages: `npm install`.
5. Build: `npm run build:cloudflare`.
6. Deploy: `npx wrangler pages deploy dist --project-name atp-ai-chat`.

## Test the D1 binding

After deployment, visit `/api/v1/db/status` on your website.
A successful response is `{"ok":true,"database":"connected"}`.

## Included tables

- `accounts` — ATP account identity.
- `conversations` — conversation metadata.
- `messages` — chat history.
- `telegram_links` — Telegram-to-ATP account links.
- `telegram_link_codes` — hashed one-time linking codes, expiry, and used status.

## Implementation boundary

The D1 schema and server-side binding are included, along with a database
connectivity check. The existing chat handler has not yet been migrated to
read/write conversations and messages in D1, and the Telegram webhook/linking
workflow is not yet implemented. This ZIP is the D1 foundation, not a claim that
those features are already live.

## Secrets

If a Telegram bot token or server-side AI provider key is required, store it as a
Cloudflare Pages secret. Do not put it in `index.html`, frontend JavaScript,
public `env.js`, or committed source files. Base64 is reversible encoding, not
encryption, so a Base64 API path code should not be treated as secure by itself.


## Conversation UI fix (current build)

The website now creates and displays conversations in the sidebar, opens a selected
conversation, and saves its messages in browser local storage under the signed-in
Puter username. This fixes the missing sidebar list and non-opening conversation
behavior in the current frontend.

**Storage scope:** this immediate fix is browser-local. It does not yet sync
conversation history through D1 between different devices, the Android app, and
Telegram. That requires server-verified ATP account authentication and D1-backed
conversation endpoints; the D1 schema alone does not provide that synchronization.


## Deployment repair notes

This package removes the unused Netlify Vite adapter from the Cloudflare build. The root `index.html` is the actual standalone website entry point, so the Cloudflare build now runs `vite build` directly. It also enforces `[hidden] { display: none !important; }`; without this, the mobile sidebar scrim could remain visible and cover the entire page, preventing taps and clicks.

The frontend currently uses Puter.js directly for sign-in and AI chat. Its conversation history is stored in that browser's local storage. The D1 schema and status endpoint are present, but the frontend does not yet use D1 for conversation storage or cross-device synchronization.
