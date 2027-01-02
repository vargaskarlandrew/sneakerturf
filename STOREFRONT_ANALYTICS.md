# Storefront analytics

## Keeping both Hub reports live

Deploy the Hub from current GitHub main at repository root using Node 24, npm ci and npm run build. Publish dist only. The build checks the bundled Sales Analytics and Storefront Analytics features and runs both suites against local fixtures. An administrator can verify /#reports and /#storefront. Staff accounts should not see either report. Sales Analytics uses existing non-voided sales and expenses. It needs no additional migration.

The production catalog uses one manual Cloudflare beacon. Keep CF_WEB_ANALYTICS_TOKEN in the Worker build environment, leave automatic injection off, and use npm run catalog:build with the redesigned Worker configuration below. Keep the current Pages bridge and CATALOG binding in place for Hub-only releases. Check /revision.txt, the shop and the legacy redirect after Worker builds. Never redeploy an older Hub checkout to publish catalog-only changes.

## Local review

Use Node 24 and npm ci. Supply the public catalog settings described in [catalog setup](cloudflare-catalog/README.md). Run `npm run analytics:preview`. Open [the local Hub](http://127.0.0.1:5198/) and select **Try local catalog**. Pick a size filter, open a product, save it, and add it to your bag. Refocus or refresh the report. The catalog uses public stock and photos. Sample traffic and new test events stay in a temporary PostgreSQL database in memory. Restarting the preview resets it. The Cloudflare beacon is excluded. Other Hub tabs are disabled in this preview.

## Before the production release

The main branch can trigger automatic deployments. Check the Git commit in Vercel and Cloudflare before deploying again. If a client has already shipped before the SQL, apply the migration next. Shopping still works, but the Hub cannot show the report and events before the migration are lost.

1. Apply `supabase/storefront_analytics.sql` once in the Hub's Supabase project before publishing the new clients. The migration adds aggregate counters and two functions. No inventory or sales rows are modified. The anonymous catalog can increment validated counters only. The report checks active admin membership in PostgreSQL. Keep the existing RLS and member functions.
2. Choose **one** Cloudflare Web Analytics installation method. In [Cloudflare Pages setup](https://developers.cloudflare.com/pages/how-to/web-analytics/) select Workers & Pages → the **sneakerturf-ph Pages project** → Metrics → Web Analytics → Enable. This requires a Pages deployment. A Worker-only build does not itself redeploy the Pages bridge. Preserve the CATALOG binding and the redirect from the old URL. If automatic injection is unavailable with the bridge, use the manual option below.
3. For a manual installation only, select the JS snippet installation option for sneakerturf-ph.pages.dev in Cloudflare Web Analytics. Put the public 32-character site token from data-cf-beacon in the **Worker build** environment as `CF_WEB_ANALYTICS_TOKEN`. Do not use a Cloudflare API token, secret key, account ID or separate tracker. Disable automatic injection before using manual setup. The build adds a single deferred snippet with SPA tracking off because navigation uses full documents and filters update history in place.
4. Deploy the Hub to its existing Vercel project and the catalog per the [Pages and Worker guide](cloudflare-catalog/README.md). For manual builds in a clean checkout, write the full approved commit SHA as plain text to `catalog-dist/revision.txt` after the build and before publishing the assets. Keep production credentials out of the repository. Never publish output/playwright.
5. On the public Pages URL verify exactly one beacon script, a successful /cdn-cgi/rum request and a visit in Cloudflare Web Analytics. Check the Hub independently via Storefront Analytics. Test a product, its size filter, bag and a wishlist save. Opening an order link does not send a message. Check that stock is unchanged. To stop collection, roll back the catalog and disable the Cloudflare beacon. Keep aggregates for review unless deletion is requested.

## Interpretation

The Hub reads its own counters from Supabase. Cloudflare Web Analytics is an independent traffic and performance report. Neither measures unique people. The Hub counts a visit on an external or direct page entry, with one page view per visible document. Screen width determines device groups. An Instagram click counts an order or inquiry button, including the bag. Only product-specific buttons contribute to product rows. Size filters exclude product size choices. Days use Manila time and include the current partial day. Comparisons use the previous period of the same length.

No message, raw referrer, search terms, visitor identifier or IP address is stored in the counters. Hosting providers may process request data. The custom tracker respects Global Privacy Control and Do Not Track. No traffic is backfilled. Ad blockers, referrer policies, bots and public submissions can affect totals. Treat these as estimates. Counters older than the 60-day reporting window are pruned opportunistically during page events. Monitor RPC usage and traffic spikes when the site is public.
