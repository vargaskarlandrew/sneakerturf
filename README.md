# Sneaker Turf PH

## Business dashboard
https://sneakerturf-deploy.vercel.app

Keep Vercel at repository root with the Vite preset. Use Node 24, npm ci, npm run build and output dist. Copy .env.example to .env.local for npm run dev. Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel before building. Use the public publishable key only. Both clients expose their config to browsers.

For a new isolated Supabase project review supabase/schema.sql first, including RLS and the owner bootstrap after Auth signup. Review upgrade_staff_permissions.sql for older installations, then add_inventory_images.sql, add_inventory_locations.sql and setup_sneaker_photo_storage.sql against the existing schema. The location migration assigns Warehouse by default. Never replay migrations blindly. No inventory import is included.

## Public catalog
https://sneakerturf-ph.pages.dev/

Build from the repository root with node --env-file=.env.local prepare-catalog.mjs using the two public Supabase settings above. Deploy only catalog-public/ with npx wrangler pages deploy catalog-public --project-name sneakerturf-ph --branch main. The root wrangler.jsonc is exclusively for the legacy Worker redirect. Share the production Pages URL above.

app.js sends POST {} to <VITE_SUPABASE_URL>/rest/v1/rpc/sneakerturf_catalog_v1 with the public apikey on load, refresh and every visible minute. It reads model, sku, size, price and image_url. Colorway search depends on the model text. Photos use HTTPS image_url directly, including public dashboard uploads at <VITE_SUPABASE_URL>/storage/v1/object/public/sneaker-images/<path>. Only logo.png is bundled. Inquiries go to https://www.instagram.com/sneaker_turf/.

The RPC definition was absent from the source. A fresh database needs a schema-only export of public.sneakerturf_catalog_v1(), its dependencies, execution grants and associated policies from the existing Supabase project. Do not import business rows or expose a service key.
