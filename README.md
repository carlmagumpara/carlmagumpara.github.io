# Portfolio setup guide

This README covers two things: editing site content in `config.json`, and deploying
the site from Vercel to GitHub Pages.

## Deployment overview

How this portfolio is deployed: the **static site** lives on GitHub Pages, while the
**live APIs and WebSocket** stay on Vercel (with GitHub and Spotify on Cloudflare
Workers). GitHub Pages has no server runtime, so the browser talks to those
deployments for anything dynamic.

```
Visitor on carlmagumpara.github.io
        │
        ├─ HTML / CSS / JS / images ──► GitHub Pages (static, built by Actions)
        │
        ├─ GitHub followers ──────────► Cloudflare Worker (GitHub API)
        ├─ /api/visitors, /api/analytics ► Vercel functions (Upstash-backed)
        ├─ Spotify status ────────────► Cloudflare Worker (spotify API)
        │
        └─ WebSocket /api/cursor ─────► Vercel function (cursors / presence / hearts)
```

The floating visitor widget lives on every public page. `/dashboard` (site
analytics) and `/dashboard/chat` (chat inbox) are private and share the owner
login. Both use the `/api/chat` and `/api/analytics` Vercel functions. See
`_docs/chat-system.md` for the full setup, API and security model.

- GitHub Pages: <https://carlmagumpara.github.io/>
- Vercel (API + WebSocket origin): `https://portfolio-v2-iota-jade.vercel.app` — configured through `VITE_VERCEL_API_ORIGIN` and `VITE_CURSOR_WS_URL` (see below)

---

## Editing site content (`config.json`)

`config.json` at the repo root is the source of truth for all portfolio text. The
pages import it directly, so edits appear after the next build/deploy — no code
changes needed.

### What each field controls

| Field | Where it appears |
| --- | --- |
| `profile.name` | Homepage intro + avatar alt text, footer, browser tab title |
| `profile.firstName` | "Hi, I'm ___" greeting on the homepage |
| `profile.roles` | Rotating typing-effect roles under the homepage greeting (optional; falls back to `profile.title`) |
| `profile.title` | Label under the avatar and the suffix of the browser tab title |
| `profile.bio` | Intro paragraph on the homepage |
| `profile.email` | Copy-to-clipboard email and "Send a Message" mailto link |
| `profile.phone` | Contact card on the homepage |
| `profile.github`, `.linkedin`, `.facebook`, `.discord` | Social icon links (use full URLs, e.g. `https://github.com/<user>`) |
| `githubUsername` | Contribution chart, social image URL, and the build-time GitHub fetch in `lib/github.mjs` |
| `technology[]` | "Stack & Tools" card: each group has a `title` and an `items` array of tool names |
| `workExperience[]` | Landing page Work Experience card: `company`, `location`, `role`, `period`, and `bullets[]` |
| `projects[]` | Landing page Projects card: `name`, `href`, `description`, `tags[]`, `images[]`, and optional extra `links[]` (`label`, `href`) |

### How to add information

1. Open `config.json` and edit the existing values, or append a new entry to the
   relevant array. Keep the JSON valid: double-quoted keys/strings, commas between
   entries, and no trailing comma after the last item.
2. Add a technology group:

   ```json
   {
     "title": "Testing",
     "items": ["Vitest", "Playwright"]
   }
   ```

3. Add a job:

   ```json
   {
     "company": "Example Inc",
     "location": "Manila, PH",
     "role": "Software Engineer",
     "period": "Jan 2024 — Present",
     "bullets": ["Built internal APIs", "Shipped the customer portal"]
   }
   ```

4. Add a project (leave `projects` empty to show the "Projects coming soon"
   placeholder):

   ```json
   {
     "name": "My Project",
     "href": "https://github.com/<user>/<repo>",
     "description": "Short description of what it does.",
     "tags": ["React", "Node JS"],
     "images": ["/projects/my-project.png"],
     "links": [{ "label": "Live demo", "href": "https://example.com" }]
   }
   ```

   `images[]` are shown in the card's carousel; `links[]` is optional and adds
   extra links below the description (the title already links to `href`).

5. Preview and verify:

   ```bash
   npm run typecheck   # catches malformed config / type mismatches
   npm run dev         # live preview in the browser
   npm run build       # full static build
   ```

6. Commit and push to `main`. The Pages workflow rebuilds and deploys the site
   automatically (see the deployment steps below).

### Things to watch out for

- Entries are keyed by `company` (jobs), `name` (projects), `title` (technology
  groups), and the bullet text itself — keep those unique to avoid React key
  warnings.
- Changing `githubUsername` changes the build-time fetch in `data/github.json`;
  run `npm run github` locally to refresh it if needed.
- Live follower count and the Spotify "last played" track do **not** come from
  `config.json` — they come from `data/*.json`, the Cloudflare GitHub Worker,
  and the Cloudflare Spotify Worker
  (see `_docs/GITHUB_SETUP.md` and `_docs/SPOTIFY_SETUP.md`).

---

## 1. Keep the Vercel deployment running

Do **not** delete the Vercel project. Pages serves only static files; these
endpoints must stay deployed on Vercel:

| Endpoint | File | Purpose |
| --- | --- | --- |
| `/api/cursor` | `api/cursor.mjs` | WebSocket hub for live cursors, visitor count, and sent hearts |
| `/api/visitors` | `api/visitors.mjs` | Unique visitor counter (total + today) |
| `/api/hearts` | `api/hearts.mjs` | Unique heart counter (one per visitor), backed by Upstash Redis |
| `/api/analytics` | `api/analytics.mjs` | Page-view/click events and aggregates for `/dashboard` |
| `/api/chat/*`, `/api/chat/socket` | `api/chat/socket.mjs` | Chat REST API + Socket.IO (messages, sessions, presence) |

The GitHub follower and Spotify status endpoints are **not** on Vercel anymore.
They run as the Cloudflare Workers in `worker/github` and `worker/spotify`, and
are reached through the `VITE_GITHUB_API_URL` and `VITE_SPOTIFY_API_URL`
build-time variables. If a variable is unset, the UI falls back to the static
snapshot written by `scripts/emit-static-api.mjs`.

The `/dashboard` page shows total views, daily views, top pages, most-clicked
elements, and a viewport heat map. It is private and shares the chat admin login
via `components/AdminGate.tsx`; the owner-only chat inbox lives at
`/dashboard/chat`. Both use the same Upstash Redis credentials as the visitor
counter — no new secrets are needed. See `_docs/analytics.md` for the key layout
and tracking details.

`vercel.json` still governs this deployment:

```json
{
  "framework": null,
  "buildCommand": "npm run build",
  "outputDirectory": "dist/client"
}
```

After any change to `lib/api.ts`, `api/*.mjs`, the Vercel project URL, or the
`VITE_*` values, confirm the functions still respond (e.g. open
`https://<your-project>.vercel.app/api/visitors`).

> WebSocket note: `api/cursor.mjs` needs Vercel Fluid compute. Projects created
> after 2025-04-23 use it by default; older projects may need it enabled.

---

## 2. Prepare the repo for a user site

A **user site** must be named `<username>.github.io` and is served from `/`.

1. Keep the repository name `carlmagumpara.github.io`.
2. Keep Vite's base path at the domain root in `vite.config.ts`:

   ```ts
   export default defineConfig({
     base: '/', // user site → no /repo-name/ prefix
     // ...
   })
   ```

   If you ever switch to a *project* site (`github.io/<repo>/`), change `base`
   to `/<repo>/`; API/WS routing is env-driven, so no `lib/api.ts` change is
   needed.
3. Keep `public/.nojekyll` (an empty file). It stops Jekyll from stripping the
   `assets/` and `.vite/` folders that Vike emits, and it is copied into
   `dist/client` during the build.

---

## 3. Set the Pages source to GitHub Actions

In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

If it is still on **Deploy from a branch**, Pages will try to serve the source
tree (which has no `index.html` at the root) and the site will 404. Switch it to
the workflow source. On first-time setup this can also be done with the API:

```bash
curl -X PUT \
  -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/carlmagumpara/carlmagumpara.github.io/pages \
  -d '{"build_type":"workflow"}'
```

---

## 4. The deploy workflow

The workflow already exists at `.github/workflows/deploy.yml`. It runs on every
push to `main` and on manual dispatch:

1. `actions/checkout@v4`
2. `actions/setup-node@v4` (Node 22, npm cache)
3. `npm ci`
4. `npm run build`
   - `prebuild` refreshes `data/github.json` only; `data/last-played.json` stays as committed
   - `postbuild` runs `scripts/emit-static-api.mjs`
5. `actions/upload-pages-artifact@v3` uploads `dist/client`
6. `actions/deploy-pages@v4` publishes it

Key settings in that file:

```yaml
permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false # a slow build can't overwrite a newer one

jobs:
  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
```

If you are adding this from scratch, create that file at
`.github/workflows/deploy.yml` with the content above and commit it to `main`.

---

## 5. Add Actions secrets and variables

**Settings → Secrets and variables → Actions → New repository secret**

| Secret | Required? | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | Auto | Provided by Actions; raises the GitHub API rate limit (no need to add manually) |

Spotify credentials are **not** Actions secrets anymore. They live in the
Cloudflare Worker as Worker secrets:

```bash
npx wrangler secret put SPOTIFY_CLIENT_ID --config worker/spotify/wrangler.toml
npx wrangler secret put SPOTIFY_CLIENT_SECRET --config worker/spotify/wrangler.toml
npx wrangler secret put SPOTIFY_REFRESH_TOKEN --config worker/spotify/wrangler.toml
```

The GitHub follower count is also served by a Cloudflare Worker
(`worker/github`). Its username is set in `worker/github/wrangler.toml`; deploy
it with `npm run github:worker:deploy`. A `GITHUB_TOKEN` Worker secret is
optional and raises the GitHub API rate limit:

```bash
npx wrangler secret put GITHUB_TOKEN --config worker/github/wrangler.toml
```

For local Worker development, copy `worker/github/.dev.vars.example` to
`worker/github/.dev.vars` and run `npm run github:worker`.

Spotify data is still not refreshed by `npm run dev` or `npm run build`. Builds
use the committed `data/last-played.json` as-is; run `npm run spotify` locally when
you want to update the snapshot, then commit the change. Showing the live "Up next"
track additionally requires a token authorized with
`user-read-currently-playing` and `user-read-playback-state`; see
`_docs/SPOTIFY_SETUP.md` for the re-authorization URL.

The `SpotifyBanner` component polls the Worker through `spotifyUrl()` in
`lib/api.ts`. Credentials stay in the Worker and are never bundled into client JS.
Without `VITE_SPOTIFY_API_URL` the banner polls the same-origin static snapshot and
keeps showing the committed `data/last-played.json`.

### Repository variables for the API URLs

The Vercel URLs are public, so store them as **variables**, not secrets
(**Settings → Secrets and variables → Actions → Variables**):

| Variable | Example | Purpose |
| --- | --- | --- |
| `VITE_VERCEL_API_ORIGIN` | `https://example.vercel.app` | Origin for `/api/visitors`, `/api/hearts`, `/api/analytics` |
| `VITE_GITHUB_API_URL` | `https://portfolio-github.example.workers.dev` | Full URL of the Cloudflare GitHub Worker |
| `VITE_SPOTIFY_API_URL` | `https://portfolio-spotify.example.workers.dev` | Full URL of the Cloudflare Spotify Worker |
| `VITE_CURSOR_WS_URL` | `wss://example.vercel.app/api/cursor` | WebSocket endpoint for live cursors |
| `VITE_CHAT_API_ORIGIN` | `https://example.vercel.app` | Chat backend origin (unset = same-origin in `vite dev`) |
| `VITE_CHAT_WS_URL` | `wss://example.vercel.app/api/chat/socket` | Chat Socket.IO origin |

Chat server secrets (`CHAT_ADMIN_USERNAME`, `CHAT_ADMIN_PASSWORD`, `SESSION_SECRET`,
`CHAT_ALLOWED_ORIGINS`, `UPSTASH_REDIS_URL`) belong in **Vercel → Environment
Variables**, never in GitHub Actions or `VITE_*` values. See `_docs/chat-system.md`.

The workflow falls back to the current Vercel URLs when these variables are
unset. For local overrides, copy the entries from `.env.example` into `.env.local`
(Vite picks up `VITE_*` vars at dev/build time).

---

## 6. Handle the static host's missing runtime

GitHub Pages cannot run `api/*.mjs`, so two things bridge the gap:

**a) Build-time JSON snapshots.** `scripts/emit-static-api.mjs` (the `postbuild`
script) writes:

```
dist/client/api/spotify
dist/client/api/github
```

These are snapshots of `data/last-played.json` and `data/github.json`. A direct
visit to `carlmagumpara.github.io/api/github` therefore returns 200 instead of
404 — useful as a fallback and for local inspection.

**b) Runtime calls go to Vercel or the Cloudflare Workers.** `lib/api.ts` rewrites
most REST API calls to the origin supplied by the build-time env var
`VITE_VERCEL_API_ORIGIN` (e.g. `https://example.vercel.app`). GitHub and Spotify
use `VITE_GITHUB_API_URL` and `VITE_SPOTIFY_API_URL` because their Workers live on
different hosts. The WebSocket endpoint comes from `VITE_CURSOR_WS_URL` (e.g.
`wss://example.vercel.app/api/cursor`). All are set in the deploy workflow for
the GitHub Pages build and documented in `.env.example`:

```ts
export function apiUrl(path) {
  const origin = import.meta.env.VITE_VERCEL_API_ORIGIN
  return origin ? `${origin}${path}` : path // same-origin when unset
}

export function githubUrl() {
  // VITE_GITHUB_API_URL when set, otherwise the same-origin endpoint
}

export function spotifyUrl() {
  // VITE_SPOTIFY_API_URL when set, otherwise the same-origin endpoint
}

export function cursorUrl() {
  // VITE_CURSOR_WS_URL when set, otherwise the current origin
}
```

With the vars unset, calls stay same-origin — which is what `vite dev` uses for
local development. The Vercel handlers and Workers send `Access-Control-Allow-Origin: *`,
so cross-origin fetches from Pages succeed. If you redeploy Vercel under a
different project URL, update `VITE_VERCEL_API_ORIGIN` and `VITE_CURSOR_WS_URL`; if
a Worker URL changes, update `VITE_GITHUB_API_URL` or `VITE_SPOTIFY_API_URL` in
`.github/workflows/deploy.yml` (or the matching repo variables).

---

## 7. Deploy and verify

```bash
npm install
npm run build        # verify the static build locally
git push origin main # triggers the Pages workflow
```

Then check:

1. **Actions** tab → the "Deploy to GitHub Pages" run is green (both `build` and
   `deploy` jobs). The `deploy` step prints the deployed URL.
2. **Settings → Pages** shows the site URL `https://carlmagumpara.github.io/`.
3. Browser smoke test:

   | URL | Expected |
   | --- | --- |
   | `https://carlmagumpara.github.io/` | Prerendered homepage |
   | `/assets/...`, `/avatar.jpg` | 200 (CSS, JS, images load) |
   | `/api/github` | 200 JSON snapshot (fallback only) |
   | `/api/spotify` | 200 JSON snapshot (fallback only) |
   | Vercel `/api/cursor` | Live socket |
   | Worker URL from `VITE_GITHUB_API_URL` | 200 live GitHub profile JSON |
   | Worker URL from `VITE_SPOTIFY_API_URL` | 200 live Spotify JSON |

If dev tools show API calls going to the configured `VITE_VERCEL_API_ORIGIN`, the
runtime routing is working as intended.

---

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Site 404s right after enabling Pages | Source is still "Deploy from a branch" | Set Source to **GitHub Actions** and re-run the workflow |
| Blank page / missing styles | `base` is wrong, or `.nojekyll` is missing | Keep `base: '/'` for a user site; keep `public/.nojekyll` |
| CSS/JS 404 with a `/<repo>/` prefix | Configured as a project site | Rename repo to `<username>.github.io` or set `base: '/<repo>/'` |
| Build fails in Actions but works locally | Missing secret / Node version mismatch | Check Actions secrets and the `node-version: 22` setting |
| Follower count never updates | `VITE_GITHUB_API_URL` is unset, or the Worker is down | Check the Worker URL, its `GITHUB_USERNAME` var, and that CORS headers are present |
| Spotify track never updates | `VITE_SPOTIFY_API_URL` is unset, or the Worker is down | Check the Worker URL, its secrets, and `wrangler tail` |
| Spotify Worker returns `invalid_client` | Wrong or rotated credentials | Re-run `wrangler secret put` for the three values |
| Live cursors don't connect | WebSocket URL unreachable or Fluid compute off | Check `VITE_CURSOR_WS_URL` points at a reachable `wss://.../api/cursor` and that Vercel Fluid compute is on |
| Old deployment still showing | Workflow run still in progress | `concurrency` serializes deploys — wait for the run to finish |

---

## 9. File map

| File | Role in this setup |
| --- | --- |
| `.github/workflows/deploy.yml` | Build and deploy the static site to Pages |
| `vercel.json` | Vercel build/output config for the API functions |
| `vite.config.ts` | `base: '/'`, dev-server mirrors of the API, WebSocket hub |
| `public/.nojekyll` | Prevents Jekyll from stripping generated folders |
| `scripts/emit-static-api.mjs` | Writes static `/api/*` JSON snapshots at build time |
| `lib/api.ts` | Reads `VITE_VERCEL_API_ORIGIN` / `VITE_GITHUB_API_URL` / `VITE_SPOTIFY_API_URL` / `VITE_CURSOR_WS_URL` to route API/WS calls |
| `worker/github/` | Cloudflare Worker serving the live GitHub profile JSON |
| `worker/spotify/` | Cloudflare Worker serving the live Spotify status JSON |
| `.env.example` | Sample values for the build-time `VITE_*` variables |
| `api/cursor.mjs` | Vercel serverless function / socket |
| `api/visitors.mjs`, `api/analytics.mjs` | Vercel functions backed by Upstash Redis |
| `lib/analytics.mjs`, `lib/analytics-client.ts` | Analytics storage/aggregation and shared client types |
| `components/AnalyticsTracker.tsx` | Records page views and batched clicks |
| `data/github.json`, `data/last-played.json` | Build-time data and fallback |
| `api/chat/socket.mjs`, `lib/chat-server.mjs` | Chat HTTP API + Socket.IO function (shared with `vite dev`) |
| `lib/chat-auth.mjs`, `lib/chat-store.mjs` | Sessions, CSRF, rate limits, Upstash persistence |
| `lib/chat-config.js`, `lib/chat-client.js`, `lib/cn.js` | Browser chat config, API/socket client, `twMerge` helper |
| `components/ChatWidget.jsx`, `components/ChatAdmin.jsx` | Visitor widget and private inbox/login |
| `components/AdminGate.tsx` | Login gate shared by private dashboard pages |
| `pages/dashboard/+Page.tsx` | Prerendered `/dashboard` route (site analytics) |
| `pages/dashboard/chat/+Page.tsx` | Prerendered `/dashboard/chat` route (owner inbox) |
| `tests/chat*.test.mjs` | Auth/store unit tests and HTTP + Socket.IO integration test |

Related notes: `_docs/GITHUB_PAGES_SETUP.md` (implementation notes),
`_docs/GITHUB_SETUP.md`, `_docs/SPOTIFY_SETUP.md`, `_docs/cursor-tracking.md`,
`_docs/visitor-counter.md`, `_docs/analytics.md`, `_docs/chat-system.md`.

