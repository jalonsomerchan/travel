# Stay22 integration

The portal calls Stay22 through a small Cloudflare Function at `functions/api/stay22.js`. It keeps the API key on the server and uses `GET /v2/accommodations` with the `X-API-KEY` header. Never expose the key in `PUBLIC_*` variables, browser JavaScript or commits.

## Deploy with Cloudflare Workers Builds

Cloudflare's current Workers Builds flow deploys the static Astro build and the API under one Worker. `wrangler.jsonc` explicitly sets the asset directory to `dist`, routes `/api/*` to the Worker before the static 404 handler, and `workers/app.js` sends `/api/stay22` to the proxy. This prevents Wrangler automatic configuration from trying to install an Astro SSR adapter.

Configure the Git-connected Worker with:

```txt
Build command: npm run build
Deploy command: npx wrangler deploy
Preview deploy command: npx wrangler versions upload
```

Then add the encrypted `STAY22_API_KEY` secret in **Settings → Variables and Secrets**. Optionally set `ALLOWED_ORIGIN` to the portal's production origin. No `PUBLIC_STAY22_PROXY_URL` is required when the website and Worker share a domain.

The proxy only forwards documented search parameters, caps pages at 20 results, coalesces identical concurrent searches, retains results only in runtime memory for 60 seconds, and allows at most 90 upstream calls per rolling minute per running instance. It sends `429` before reaching the standard Stay22 allowance of 100 requests/minute. Its cache is ephemeral: it does not create a database or persist Stay22 listings.

GitHub Pages can publish the static interface but cannot safely hold a secret or run this function. For GitHub Pages, deploy the proxy separately as a Cloudflare Worker and configure `PUBLIC_STAY22_PROXY_URL`; the portal remains compatible with subpath deployments.

## Local development

For a real search locally, use a Pages-compatible local runtime and set `STAY22_API_KEY` in that runtime's secret configuration. Do not create or commit a real `.env` file. The normal Astro static preview still renders the full interface, but a same-origin `/api/stay22` endpoint requires a deployed function.
