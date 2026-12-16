# From Vercel to GitHub Pages — setup guide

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
        └─ WebSocket /api/cursor ─────► Vercel function (live cursors / presence)
```

- GitHub Pages: <https://carlmagumpara.github.io/>
- Vercel (API + WebSocket origin): `https://portfolio-v2-iota-jade.vercel.app` — configured through `VITE_VERCEL_API_ORIGIN` and `VITE_CURSOR_WS_URL` (see below)

---

## 1. Keep the Vercel deployment running

Do **not** delete the Vercel project. Pages serves only static files; these
endpoints must stay deployed on Vercel:

| Endpoint | File | Purpose |
| --- | --- | --- |
| `/api/cursor` | `api/cursor.mjs` | WebSocket hub for live cursors and visitor count |
| `/api/visitors` | `api/visitors.mjs` | Persistent unique visitor counter (total + today) |
| `/api/hearts` | `api/hearts.mjs` | Persistent unique heart counter (one per visitor) |
| `/api/analytics` | `api/analytics.mjs` | View/click event ingestion and dashboard aggregates |

The unique visitor counter and the `/dashboard` analytics are backed by the same
Upstash Redis database (see `_docs/visitor-counter.md` and `_docs/analytics.md`).
The visitor counter sends a persistent `visitor:id` from `localStorage` and stores
only an HMAC of it, so repeat visits are deduplicated. Analytics counts pageviews
and clicks without storing a browser id. These credentials are **server-only**
and are set in Vercel, not in GitHub Actions.

`vercel.json` still governs this deployment. It also redirects browser traffic
to GitHub Pages, while leaving the API routes reachable:

```json
{
  "framework": null,
  "buildCommand": "npm run build",
  "outputDirectory": "dist/client",
  "redirects": [
    {
      "source": "/chat",
      "destination": "/dashboard/chat",
      "permanent": true
    },
    {
      "source": "/analytics",
      "destination": "/dashboard",
      "permanent": true
    },
    {
      "source": "/:path((?!api/|dashboard|assets/).*)",
      "has": [{ "type": "host", "value": ".*\\.vercel\\.app$" }],
      "destination": "https://carlmagumpara.github.io/:path*",
      "permanent": true
    }
  ]
}
```

The rule fires only for `*.vercel.app` hosts (production **and** preview
deployments) and sends a `308` to the same path on `carlmagumpara.github.io`
(query strings pass through). The negative lookahead keeps `api/`, `dashboard`,
and `assets/` exempt, so the GitHub Pages site can still call the live Vercel
functions and WebSocket, and `/dashboard` stays on the Vercel origin where chat
login works. Old `/chat` redirects to `/dashboard/chat`, and old `/analytics`
redirects to `/dashboard`.
Requests to custom domains and `localhost` are unaffected. Note that Vercel's
`has` host matching works when deployed but **not** under `vercel dev`, so local
dev never redirects.

The live GitHub follower count is served by the Cloudflare Worker in
`worker/github` and reached through `VITE_GITHUB_API_URL` (deploy with
`npm run github:worker:deploy`). It is not on Vercel.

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

Spotify credentials are Worker secrets, not Actions secrets. Set them once with
`wrangler secret put` (see `worker/spotify`). Spotify data is still not refreshed
by `npm run dev` or `npm run build`; builds use the committed
`data/last-played.json` as-is. Run `npm run spotify` locally when you want to
update the fallback snapshot, then commit the change.

The GitHub follower count is served by the Cloudflare Worker in `worker/github`.
Deploy it with `npm run github:worker:deploy`; an optional `GITHUB_TOKEN` Worker
secret raises the GitHub API rate limit.

### Repository variables for the API URLs

The Vercel URLs are public, so store them as **variables**, not secrets
(**Settings → Secrets and variables → Actions → Variables**):

| Variable | Example | Purpose |
| --- | --- | --- |
| `VITE_VERCEL_API_ORIGIN` | `https://example.vercel.app` | Origin for `/api/visitors`, `/api/hearts`, `/api/analytics` |
| `VITE_GITHUB_API_URL` | `https://portfolio-github.example.workers.dev` | Full URL of the Cloudflare GitHub Worker |
| `VITE_SPOTIFY_API_URL` | `https://portfolio-spotify.example.workers.dev` | Full URL of the Cloudflare Spotify Worker |
| `VITE_CURSOR_WS_URL` | `wss://example.vercel.app/api/cursor` | WebSocket endpoint for live cursors |

### Server-only variables for the visitor counter

Set these in **Vercel → Settings → Environment Variables** (Production and
Preview), not in GitHub Actions. The browser never reads them.

| Variable | Purpose |
| --- | --- |
| `UPSTASH_REDIS_REST_URL` | REST endpoint of the Upstash Redis database |
| `UPSTASH_REDIS_REST_TOKEN` | REST token for that database |
| `VISITOR_HASH_SECRET` | Secret used to HMAC-hash visitor ids before storage (`openssl rand -hex 32`) |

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
    | Vercel `/api/visitors` (POST plain-text id) | 200 JSON with `total` and `today` |
    | `https://carlmagumpara.github.io/` badge | Shows unique count above the live-presence badge |
   | Vercel `/`, `/get-in-touch` | `308` → same path on `carlmagumpara.github.io` |

If dev tools show API calls going to the configured `VITE_VERCEL_API_ORIGIN`, the
runtime routing is working as intended.

---

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Visiting the Vercel URL doesn't redirect | Redirect rule not deployed yet, or host isn't `*.vercel.app` | Redeploy Vercel; check `curl -I https://<project>.vercel.app/get-in-touch` returns a `308` to `carlmagumpara.github.io/get-in-touch` |
| API/WebSocket calls from GitHub Pages fail after adding the redirect | `/api/*` got caught by the redirect rule | Keep the `(?!api/)` lookahead in `vercel.json`; `curl -I https://<project>.vercel.app/api/visitors` must not return `308` |
| Site 404s right after enabling Pages | Source is still "Deploy from a branch" | Set Source to **GitHub Actions** and re-run the workflow |
| Blank page / missing styles | `base` is wrong, or `.nojekyll` is missing | Keep `base: '/'` for a user site; keep `public/.nojekyll` |
| CSS/JS 404 with a `/<repo>/` prefix | Configured as a project site | Rename repo to `<username>.github.io` or set `base: '/<repo>/'` |
| Build fails in Actions but works locally | Missing secret / Node version mismatch | Check Actions secrets and the `node-version: 22` setting |
| Follower count or track never updates | Static snapshot is stale, or a Worker is down | Check `VITE_GITHUB_API_URL` / `VITE_SPOTIFY_API_URL`, Worker logs, and that CORS headers are present |
| Live cursors don't connect | WebSocket URL unreachable or Fluid compute off | Check `VITE_CURSOR_WS_URL` points at a reachable `wss://.../api/cursor` and that Vercel Fluid compute is on |
| Unique visitor badge never appears | Missing Upstash env vars on Vercel, or the function returns 503 | Check Vercel logs for `[visitors] API error` and confirm the three server-only variables are set |
| Unique count never increases | Same `localStorage` id is being reused, or requests fail | Confirm `/api/visitors` returns a new total for a different id; clear `visitor:id` in DevTools to test |
| Old deployment still showing | Workflow run still in progress | `concurrency` serializes deploys — wait for the run to finish |

---

## 9. File map

| File | Role in this setup |
| --- | --- |
| `.github/workflows/deploy.yml` | Build and deploy the static site to Pages |
| `vercel.json` | Vercel build/output config plus the `vercel.app` → GitHub Pages redirect (API routes exempt) |
| `vite.config.ts` | `base: '/'`, dev-server mirrors of the API, WebSocket hub |
| `public/.nojekyll` | Prevents Jekyll from stripping generated folders |
| `scripts/emit-static-api.mjs` | Writes static `/api/*` JSON snapshots at build time |
| `lib/api.ts` | Reads `VITE_VERCEL_API_ORIGIN` / `VITE_GITHUB_API_URL` / `VITE_SPOTIFY_API_URL` / `VITE_CURSOR_WS_URL` to route API/WS calls |
| `worker/github/` | Cloudflare Worker serving the live GitHub profile JSON |
| `worker/spotify/` | Cloudflare Worker serving the live Spotify status JSON |
| `.env.example` | Sample values for the build-time `VITE_*` variables |
| `api/cursor.mjs`, `api/visitors.mjs` | Vercel serverless functions / socket |
| `lib/visitors.mjs`, `lib/visitor.ts`, `components/UniqueVisitors.tsx` | Shared visit handler, browser id, and badge |
| `data/github.json`, `data/last-played.json` | Build-time data and fallback |

Related notes: `_docs/GITHUB_PAGES_SETUP.md` (implementation notes),
`_docs/GITHUB_SETUP.md`, `_docs/SPOTIFY_SETUP.md`, `_docs/cursor-tracking.md`.

