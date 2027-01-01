# Sneaker Turf PH

## Cloudflare catalog with Instagram ordering

Run `npm run catalog:preview` to open the [redesigned catalog](http://127.0.0.1:5196/) with public stock. See [Cloudflare catalog setup](cloudflare-catalog/README.md) for the static build, configuration and local checks. No server-side checkout, customer accounts or commerce database are required.

## Node storefront

The redesigned storefront runs as a separate Node service. Follow the [Instagram deployment guide](shop/RELEASE.md). Keep `STORE_MANUAL_CHECKOUT=false`. Shoppers copy their selected pairs and message @sneaker_turf, while staff continue recording sales in the Hub. The homepage rotates in-stock sneaker collections every five seconds while visible, with a pause button. The header theme switch remembers light or dark mode in the browser and defaults to the device preference. The Warehouse 2 map is on the homepage at `/#visit` and at `/warehouse`.

For a local sample storefront, run `npm run shop:demo` after `npm ci` with Node 24. Open [the sample shop](http://127.0.0.1:5193/shop) without a tester login. This loopback-only preview uses bundled photos and temporary sample stock. It never reads live inventory. Stop with Ctrl+C. The private staging server keeps its separate login.

## E-commerce service
Read the [pre-production audit](AUDIT_REPORT.md), [admin access guide](ADMIN_GUIDE.md), [checkout flow](CHECKOUT_FLOW.md) and [launch gates](PRODUCTION_CHECKLIST.md). Manual payments now require the third commerce migration, `supabase/payment_reservations.sql`.

See [deployment and recovery](shop/RELEASE.md), [owner guide](shop/OWNER.md) and [implementation checklist](shop/PLAN.md). Start a separate isolated preview with `npm run shop:local`. The production shop service uses Node and PostgreSQL. Keep the Hub on its existing QR host.

## Business dashboard
https://sneakerturf-deploy.vercel.app

Keep Vercel at repository root with the Vite preset. Use Node 24, npm ci, npm run build and output dist. Copy .env.example to .env.local for npm run dev. Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel before building. Use the public publishable key only. Both clients expose their config to browsers.

For a new isolated Supabase project review supabase/schema.sql first, including RLS and the owner bootstrap after Auth signup. Review upgrade_staff_permissions.sql for older installations, then add_inventory_images.sql, add_inventory_locations.sql and setup_sneaker_photo_storage.sql against the existing schema. The location migration assigns Warehouse by default. Never replay migrations blindly. No inventory import is included.

## Legacy public catalog
The original catalog and the redesigned build target the same Cloudflare Worker, `sneakerturf-ph`. Follow [the redesigned release instructions](cloudflare-catalog/README.md#replacing-the-existing-catalog) to replace the old site. The following commands are for the legacy version only.

The catalog/ files are static. Cloudflare reported zero script handlers and bindings. The root wrangler.jsonc is a new equivalent static assets configuration. Use repository root for Cloudflare builds. Run node --env-file=.env.local prepare-catalog.mjs locally or node prepare-catalog.mjs with the same two build variables in CI. This stages only the catalog files and bundled assets and generated public config.js in catalog-public/. Preview with npx wrangler dev and use npx wrangler deploy only for a separately authorized release. For manual asset uploads select catalog-public/ alone.

app.js sends POST {} to <VITE_SUPABASE_URL>/rest/v1/rpc/sneakerturf_catalog_v1 with the public apikey on load, refresh and every visible minute. It reads model, sku, size, price and image_url. Colorway search depends on the model text. Photos use HTTPS image_url directly, including public dashboard uploads at <VITE_SUPABASE_URL>/storage/v1/object/public/sneaker-images/<path>. The logo, spotlight artwork and fonts are bundled. The spotlight is hidden when its SKU is unavailable. Inquiries go to https://www.instagram.com/sneaker_turf/.

The RPC definition was absent from the source. A fresh database needs a schema-only export of public.sneakerturf_catalog_v1(), its dependencies, execution grants and associated policies from the existing Supabase project. Do not import business rows or expose a service key.

## Individual box QR labels

See [Box labels](BOX_LABELS.md) for A4 trial instructions, the required one-time Supabase migration, deployment order and thermal printing.
