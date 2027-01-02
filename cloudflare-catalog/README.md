# Sneaker Turf PH · Static catalog

This is a separate entry point for the Instagram storefront. It shares the Node storefront’s typography, homepage, rotating collections, theme switch and Warehouse 2 map. The inventory Hub and the original Cloudflare catalog keep their existing build commands and configuration.

## Local preview

1. From the repository root, use Node 24 and run `npm ci`.
2. Supply `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the environment or an ignored root `.env` file. Use the HTTPS Supabase project origin and its public `sb_publishable_` key. The key will be visible in the published browser bundle. Never use a service key. When both settings are absent, local preview can reuse an existing ignored `catalog/config.js` from the old catalog.
3. Run `npm run catalog:preview` and open [the home page](http://127.0.0.1:5196/) or [all pairs](http://127.0.0.1:5196/shop). Restart after editing source files. The server listens on loopback only. Stop it with Ctrl+C.

## Static build

For the paired dashboard and catalog preview, analytics migration, and Cloudflare setup, see [Storefront analytics](../STOREFRONT_ANALYTICS.md).

Run `npm run catalog:build` with the two public settings. Only `catalog-dist/` contains the publishable files. For manual production builds, follow the [revision and release steps](../STOREFRONT_ANALYTICS.md#before-the-production-release). To check Cloudflare routing locally after the build, run `npx wrangler dev --local --config cloudflare-catalog/wrangler.jsonc --port 5197` from the repository root. Test direct navigation to `/shop`, `/warehouse` and a live sneaker link. Building or previewing does not publish anything.

## Automatic production deployments

Cloudflare Workers Builds tracks main for the sneakerturf-ph Worker. Preview builds are disabled. Node 24 installs dependencies with npm ci, runs the two focused test files below, then runs npm run catalog:build. The deployment command is:

    npx wrangler deploy --config cloudflare-catalog/wrangler.jsonc --keep-vars

The build uses the two public inventory settings stored in Cloudflare. Never commit their values. The build writes the Git commit SHA to catalog-dist/revision.txt. Check /revision.txt on the Worker and on https://sneakerturf-ph.pages.dev after a release. The primary Pages address uses the CATALOG service binding to read the Worker assets and has a static fallback. Public workers.dev links redirect to Pages with HTTP 308. Check that redirect before following it. To update the Pages bridge itself, copy catalog-dist into cloudflare-catalog/pages/dist, copy pages/_worker.js into that dist directory, and run npx wrangler pages deploy dist --project-name sneakerturf-ph --branch main from cloudflare-catalog/pages. Ordinary catalog changes require only the automatic Worker build. A missing or different revision needs investigation. Check the live /shop inventory on both addresses.

## Replacing the existing catalog

Use **`cloudflare-catalog/wrangler.jsonc`** from the repository root. This targets the existing [sneakerturf-ph Worker](https://sneakerturf-ph.vargaskarlandrew156-ed1.workers.dev/) with single-page application routing. The root `wrangler.jsonc` targets the same Worker with the **old** catalog. A bare `wrangler deploy` can restore the old site.

1. Verify the Cloudflare account, Worker name and URL. Check for an automatic build that could overwrite this release. Record the currently active version ID with `npx wrangler deployments list --config cloudflare-catalog/wrangler.jsonc`.
2. After building and testing, run `npx wrangler deploy --dry-run --config cloudflare-catalog/wrangler.jsonc --keep-vars`. Check that the output uses static assets only.
3. For an approved production release, run `npx wrangler deploy --config cloudflare-catalog/wrangler.jsonc --keep-vars`. Verify the live URL, inventory, direct product links and Instagram handoff. If automated builds are enabled, use the same build and deploy commands for future releases.
4. If production verification fails, restore the recorded version with `npx wrangler rollback <previous-version-id> --config cloudflare-catalog/wrangler.jsonc` and verify the original URL.

## How stock and orders work

- The browser reads the existing public `sneakerturf_catalog_v1` RPC on load, when the page becomes visible, on manual refresh and once per visible minute. Image URLs come from the same feed. Supabase usage limits still apply to inventory and photos.
- Each row describes a listed size. The feed omits physical unit counts, location breakdowns and arrival dates. The catalog shows available sizes and keeps one entry per style and size in the bag. Confirm extra quantities, pickup location, price and stock on Instagram.
- The wishlist, bag, recently viewed styles and display preferences stay in browser storage for the current site. Shoppers copy their selections and send their own DM to @sneaker_turf. Staff record the sale in the existing Hub. The catalog never reserves stock or writes sales.
- Before release, check current styles, sold-out behavior, deep links, both themes, Instagram on a phone and the warehouse pin. Review the policies with the owner. No changes to Supabase, the dashboard, printed QR links or the live catalog are part of this preview.

Run `node --test tests/cloudflare-catalog.test.mjs tests/stock-spreads.test.mjs` for focused checks.
