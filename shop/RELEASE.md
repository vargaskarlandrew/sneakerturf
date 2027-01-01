# Sneaker Turf PH • Release and recovery

## Instagram storefront

Keep `STORE_MANUAL_CHECKOUT=false` and checkout closed in store settings. This release sends shoppers to @sneaker_turf to confirm a pair, payment and pickup. A bag or Instagram link does not reserve a box. Staff record confirmed sales in the existing Hub. The server still requires the shop schema and all three migrations below for catalog access and compatibility with existing orders.

Before cutover, verify the mobile and desktop layouts, five-second rotation while the homepage banner is visible, pause and resume, matching collection links, light and dark mode across page loads, replacement of sold-out pairs, the bag’s copy action, Instagram links, and the Warehouse 2 visit section below the collections on `/#visit` and on `/warehouse`. Verify the Google Maps embed shows Sneaker Turf Warehouse 2 by Sydney and Bonn and that Get directions targets the same pin (14.3437622, 120.9318104). Check that the address and both links remain usable with the map blocked. Include the external map in the owner’s privacy review. Check that `/checkout` leads to the bag, `/track` leads to ordering instructions and an existing private order link still works. Test with synthetic data on isolated staging.

## What runs where

The new shop is a Node 24 service. It serves the storefront, product URLs, merchant admin at **/admin**, private media, JSON API, server-generated sharing metadata, sitemap, and background tasks from one HTTPS origin. Use a persistent process with PostgreSQL session support. Static Cloudflare assets and the Vite output alone cannot run checkout. Keep the existing Vercel Hub and its printed QR URL. The legacy Worker can continue serving the catalog during review.

The new service shares public.inventory, public.inventory_boxes, public.sales and public.members with the Hub. The shop schema holds merchant listings, media, campaigns, profiles, saved addresses, carts, reviews, private orders, line-level QR reservations, proof metadata, events, audit and email outbox. Shipping, payment and contact details on each order are snapshots. Settings and policy bodies are stored as structured JSON. Only the server assumes turf_shop. Never expose the shop schema through PostgREST or grant it to browser roles.

## Local trial

Use Node 24 and npm on a supported non-root desktop. Run from the repository root.

```sh
npm ci
npm run shop:local
```

Visit [the shop](http://127.0.0.1:5190/) and [the admin](http://127.0.0.1:5190/admin). Local PostgreSQL listens on loopback port 55469. State, the database password and a separate random preview login live under ~/.sneaker-turf-preview outside the repository. Open owner.txt privately. Stop with Ctrl+C. Use a single preview process.

Only with explicit STORE_PREVIEW_PUBLIC_SEED=true can a fresh preview read the original public catalog RPC through an existing ignored catalog/config.js. With no config or feed, start with an empty preview and add test listings in admin. The preview seeds one Warehouse unit per published size row, with zero costs and sample fees. The public feed omits stock counts, private costs, unpublished products and true locations. These preview records must never be imported into production. Photos still use the existing public image host. Local messages stay in the private outbox. The browser suite exercises verification using a disposable database and no inbox credentials.

```sh
npm run shop:check
npm test
npx playwright install chromium webkit
npm run shop:browser
npm run build
npm audit
```

The browser and SQL suites use isolated PostgreSQL on 55465–55468 plus HTTP 5191–5192, with no production configuration. The check script validates shop syntax, assets and imports. The Node service needs no compilation. The last build command builds the existing Hub. Supply its existing public VITE variables before a Hub release.

## Migration and first administrator

1. Use a separate private Supabase staging project first. Obtain a current schema export, compare RLS, grants, existing RPCs and any custom stock triggers with the repository. Stage with sanitized fixtures. Never copy real proof images or customer details into development. Test both roles, review the trigger definitions and rehearse recovery.
2. The existing database should already have the base Hub schema, staff upgrade, image and location migrations and add_box_labels.sql. On a new empty staging project only, review and apply those dependencies in that order, including photo bucket setup as needed. Do not replay them on populated installations. The legacy catalog RPC was missing from source. Preserve it in Supabase. The Node shop reads inventory directly.
3. Before the authorized production window, make and restore-test a backup, pause stock changes at both locations, record counts by location, SKU and size, and check that each inventory quantity equals available QR labels. Only then apply [commerce.sql](../supabase/commerce.sql) once, followed by [commerce_events.sql](../supabase/commerce_events.sql) and [payment_reservations.sql](../supabase/payment_reservations.sql) once in order, using the database administrator. Each script runs in its own transaction. If a script fails, investigate before retrying. Stop the old app and all workers before upgrading. If a later step fails, keep the server offline, resolve that step and never replay successful steps. Verify any pre-existing reviews still have no deadline.
4. The first migration groups existing rows by trimmed uppercase SKU or model, preserving all row IDs, prices, image references, costs, quantities and boxes. It stops on a label mismatch. Review conflicting style codes, missing SKUs, multiple rows per size, sold-out listings, automatic brand matches and online eligibility. Both locations start eligible. Disable private listings and any consignment stock that cannot ship online. Checkout starts closed. Do not import the public preview or run seed scripts.
5. Give the backend a dedicated database login, separate from the owner. Create the login as a database administrator, set its strong random password privately using a password manager and the interactive psql password prompt, and grant the no-login role. Never put passwords in SQL history.

```sql
create role turf_login login noinherit nosuperuser nocreatedb nocreaterole;
grant turf_shop to turf_login;
```

Use the interactive psql command `\password turf_login`. Verify the login can run `begin; set local role turf_shop; select count(*) from shop.products; rollback;` and cannot read shop data before setting the role. Verify the schema stays outside Supabase exposed schemas and test anon and authenticated denial. Inspect existing broad PUBLIC grants before launch. No service-role key is required.

6. Existing active Hub admins sign in at **/admin** with their verified Supabase Auth email and password. For the first admin on a fresh project, create and verify the person through Supabase Authentication, independently confirm identity, and use the one-time BOOTSTRAP block at the end of [schema.sql](../supabase/schema.sql) with their email. Run only that block. Confirm exactly one active admin row. Disable membership to revoke access. Test staff and disabled users are denied. Website customer signup never creates a merchant role. Customer passwords use scrypt and single-use verification or recovery links. Admin login uses Supabase password authentication and an eight-hour store session. Enroll verified TOTP through the provider before enforcing MFA. Configure the Supabase recovery email template to include {{ .Token }}. Verify login, password changes and recovery on staging. See the [admin guide](../ADMIN_GUIDE.md).

Reconciliation query after migration and after restore, expected zero rows:

```sql
select i.id, i.location, i.sku, i.size, i.quantity,
       count(b.id) filter(where b.sale_id is null and b.retired_at is null) as available
from public.inventory i left join public.inventory_boxes b on b.inventory_id=i.id
group by i.id
having i.quantity <> count(b.id) filter(where b.sale_id is null and b.retired_at is null);
```

## Hosting and secrets

Use a separate always-running Node web service, for example Render, with access to the chosen reviewed Git revision. Disable automatic deployment until approval. Set the repository root, Node 24, build command `npm ci --omit=dev && npm run shop:check`, start command `npm run shop` and health path `/health`. Use one instance initially. Never run the preview launcher on a server. If a host's internal health probe sends a different Host header or plain HTTP, set the probe to the public HTTPS origin or use a TCP check. Confirm HTTPS forwarding and cookies in staging.

Use the host's secret store. [.env.shop.example](../.env.shop.example) contains only placeholders. Local production-mode testing can read an ignored .env.shop. Do not put store secrets in VITE variables, catalog/config.js or generated static files.

| Variable | Set to |
| --- | --- |
| STORE_MANUAL_CHECKOUT | Keep false for Instagram ordering. |
| STORE_ORIGIN | Exact approved HTTPS origin without a path or trailing slash |
| DATABASE_URL | Encoded dedicated login URI with no query string. Use the Supabase direct endpoint or session pooler on 5432. Adapt the username for the pooler. |
| PG_CA | PEM chain from the database provider if needed. Literal backslash-n line separators work. Certificate checks stay enabled. |
| SUPABASE_URL | Matching Supabase project HTTPS origin with no trailing slash |
| SUPABASE_PUBLISHABLE_KEY | Publishable key for verifying the existing Hub owner |
| STORE_REQUIRE_MFA | Set true after testing enrollment, recovery and login for every owner. |
| TRUST_PROXY_HOPS | Exact number of trusted, mandatory proxy hops. Default zero. Prevent direct access around the proxy. |
| PORT | Assigned by host, default 3000 |
| RESEND_API_KEY and MAIL_FROM | Sending-only API key and verified sender, for example Sneaker Turf PH <orders@shop.example.com> |

Use a [persistent database connection](https://supabase.com/docs/guides/database/connecting-to-postgres) for LISTEN. Transaction pooling breaks this listener. Database commits signal a refresh without broadcasting private values. A 30-second refresh provides fallback. Allow event streams through the proxy without buffering. The backend rechecks prices, voucher capacity and row-locked inventory on every order. Keep the process awake for timely expiration, restock checks and email retries.

Verify sender-domain DNS through Resend and test delivery to an approved staging inbox before opening. Set the private alert recipient in Settings. The outbox queues transactionally, retries up to eight times with backoff, and records provider acceptance. Monitor failures, bounces and limits. Messages could be delayed or undelivered. Review queued recipients before turning on a previously disabled sender. Expired account links are pruned. With missing email credentials, registration and recovery decline new requests, while guest orders can still use private links. No payment gateway, SMS or courier credentials are needed. A future payment provider should verify signed events server-side, deduplicate its transaction IDs and reuse the guarded settlement and stock transaction in orders.mjs. Never trust a browser callback as payment confirmation.

## Branded cutover

Reserve a clean available subdomain on the selected host or use a domain the business controls. A possible name is sneakerturf-ph.onrender.com, subject to availability. No name is registered by this project. Configure DNS, validate TLS and set STORE_ORIGIN before sending any links. The service uses it for canonical links, Open Graph images, structured data, sitemap and email links. It redirects noncanonical GET requests to HTTPS. Customer activation and tracking secrets stay in URL fragments. Keep the existing Hub callback settings and QR host intact. Add future OAuth callbacks only for exact approved addresses.

After storefront verification, update profile links and the shop link in social bios. For the old public catalog only, [redirect-worker.mjs](redirect-worker.mjs) is an optional standalone Cloudflare Worker entry. Set STORE_ORIGIN on that Worker. Remove its old static asset binding or route requests through the Worker first. Test a temporary 302 redirect and query handling on staging. Keep the previous Worker version available. Change to permanent redirection only after acceptance. Do not replace the Hub host or rewrite printed QR URLs.

## Recovery and recurring operations

- Back up before migration and regularly afterward. Use Supabase project backup facilities when available or an encrypted logical backup with a privileged backup identity, covering public, shop, relevant Auth data and grants. Back up Storage objects separately. Keep private backups outside Git, site folders and logs. Protect the backup key separately. Choose retention, restore targets and access with the owner. A CSV export alone cannot recover orders, payments or box history.
- Practice restoring to a separate secured project. Restore roles, extensions, Auth identities and dependencies, application schemas, data, policies and triggers, then Storage objects. Keep outbound mail disabled and block checkout. Compare preflight totals and original QR IDs, run reconciliation, inspect held boxes against open orders, verify payments, active memberships, grants and sample photo links. Resolve old outbox entries before enabling sending.
- If a release fails, pause checkout, preserve transactions since the checkpoint, roll back the app version and restore the old catalog route. Keep the updated Hub for voided sales. Reconcile held boxes, transfers and orders before allowing sales. Never drop shop or replace the live database with an old snapshot over newer payments. Recover to a separate project and reconcile deltas first.
- Monitor database capacity, egress, frontend errors, delivery failures, expired reservations, proof retention and storage. Uploaded images are optimized WebP in PostgreSQL. Proof and request images require an admin session. Unattached private uploads are removed after 24 hours. Set the retention process for linked proofs, personal records and public assets before launch. Consider migrating media to segregated object storage as usage grows. Never log bodies, credentials, transaction images or private links.

## Monthly planning estimate in USD

[Render Node hosting](https://render.com/hosting/nodejs) offers a free trial option and always-on compute from $7/month. Use always-on hosting for real holds. [Supabase](https://supabase.com/pricing) Free includes 500 MB of database space. Pro starts at $25/month. [Resend](https://resend.com/pricing) has a free allowance of 3,000 emails/month and 100 per day. Several emails may be sent per order. Budget about $7/month initially with the existing free database and sender limits, or about $32/month with Supabase Pro. Domain registration, extra usage, backups, delivery and payment fees are additional. No plan was purchased.
