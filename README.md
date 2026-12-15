# goventi

A personal space to plan, journal and live your list. Live at goventi.com.

## What's in v1

- **Sign-in with passkeys.** No passwords. Joining needs an invite code. The first person to join is the owner.
- **Home.** Greeting, "Turn left.", one red "My world" button, and a floating object for each open item on your list. Click one to open its plan. Lived items leave the table.
- **My world.** Your open items with progress, a row of lived items, today's journal page and your last few pages.
- **Plan.** Within reach or Working toward, steps with a progress bar, When, Sticker price, Why. Finishing the last step marks it lived.
- **Journal.** A month calendar. Each day is one page. Write or edit any day.
- **Bucket list.** The whole list, an add box, and suggestions from one shared collection. Members never see each other's lists.

## How it's built

- One Cloudflare Worker (`src/worker.js`). It serves `public/` as static files (plain HTML, CSS and ES modules, no build step) and runs the API at `/api/*` (`src/api.js`).
- `wrangler.jsonc` holds the Worker's settings: the static files, and the D1 binding `DB` to the database `goventi`.
- Cloudflare D1 stores everything. Tables are created on first request (`src/schema.js`). The shared collection lives in `src/catalog.js`.
- Passkeys use `@simplewebauthn/server`. A passkey is tied to the domain it was made on, so make yours on goventi.com.

## Cloudflare settings

The Worker `goventi` deploys from GitHub (Workers Builds) on every push to `main`.

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Secret | `INVITE_CODE`, a phrase you choose (set in the dashboard) |

The D1 binding comes from `wrangler.jsonc`, so don't add it in the dashboard.

## Run it locally

```
npm install
npm run dev
```

Opens on http://localhost:8788 with a local database and the invite code `letmein`.

With the dev server running, `npm test` runs the API checks with a software passkey.
