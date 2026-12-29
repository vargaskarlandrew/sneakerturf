# Store upgrade • December 2026

Checkpoint 4cac48a combines the unmodified catalog (476bf53) and QR dashboard (280430d). Backup branches backup/catalog-before-commerce-20261229 and backup/qr-before-commerce-20261229 are local. No live writes.

## Audit
Cloudflare Worker serves static catalog/ through prepare-catalog.mjs. Vanilla JS, bundled brand fonts and photography, existing offer, size/brand filters, favorites, SKU search, IG handoff. The public RPC returns display rows, no dependable quantity, costs, or order data. Its implementation is absent. Root Vite build is a separate Vercel business hub with Supabase Auth, RLS, storage, manual sales, content, expenses, team and individual QR labels. The SQL migrations use inventory as the shared size/location ledger. Neither branch has a shopping backend, web order system, shipping configuration, customer accounts, verified payments or authoritative campaign pricing. Main is older than both releases.

## Plan and verification gates
Keep both existing deploy targets intact. Add a same-origin Node shop, using the original catalog assets and components, existing Supabase PostgreSQL inventory and active membership, with an isolated local PostgreSQL development target. No production database, DNS, or paid service changes. Complete local phase checks before advancing. Hosted checks stay explicitly pending until access is available.

- [x] 1. Auth, private schema and in-place inventory migration. Verify against isolated PostgreSQL and QR fixtures.
- [x] 2. Owner dashboard, product/stock tools, analytics. Verify roles, changes, and label consistency.
- [x] 3. Storefront, cart, reservations, server quotes, checkout. Verify idempotency and contention.
- [x] 4. Payments, fulfillment, shipping, returns and refunds. Verify transitions and private proofs.
- [x] 5. Customer self-service, tracking, email outbox. Verify isolation and recovery.
- [x] 6. Campaigns, drops, requests, reviews, restock, policies. Verify schedule, eligibility and stock.
- [x] 7. Routing, SEO, security, responsive QA and regression suite.
- [x] 8. Hosting, restoration, owner guide, configuration and release checklist.

Live prerequisites: approved branded host, separate staging database access, merchant terms, fees and payment details, verified sender. Preserve the existing QR domain. No public checkout until owner configuration.
## Historical checks before the audit • December 29, 2026

Use the [audit report](../AUDIT_REPORT.md) and [current test results](../TEST_RESULTS.md) for the current revision.

- Isolated Node 24 and real PostgreSQL with a local Supabase Auth fixture. Ten automated tests passed, including the existing QR permissions suite. Covered inventory migration, active admin checks, manual sales, label contention, concurrent last-pair checkout, retries, rejected total changes, expiration, cancellation, returns, refunds, customer isolation, recovery, campaigns, CSV, shipping, COD, reorder, reviews and restock queue.
- Chromium and WebKit passed guest purchase, admin proof approval, proof denial for a customer, registration via private test outbox, guest history isolation, wishlist persistence, size, search, bag, responsive and sitemap checks. Tested 390px storefront, 768px admin tablet and desktop. This is browser-engine coverage. Real Instagram, Facebook and iPhone browsers still need device testing.
- Preview at http://127.0.0.1:5190 uses the public catalog as sample data only. Checked 49 styles, 99 public size rows, 62 sitemap URLs, product metadata, image resizing, admin and mobile screenshots, and a database notification reaching an SSE client. Test quantities and fees are illustrative.
- Node startup and asset checks, production dependency install/imports, Vite Hub build with public placeholders, temporary redirect smoke test and npm audit passed. No actual payment, external email, courier, production Auth, hosted migration, DNS or production deployment was tested.

## Production readiness gates

- [ ] Approve reviewed commit, staging host, production origin and operating budget. No public cutover yet.
- [ ] Compare live schemas, policies, catalog eligibility and triggers with the staging baseline. Restore-test encrypted database, Auth and Storage backups.
- [ ] Apply both new migrations to private staging. Verify the restricted PostgreSQL login, role grants, TLS, LISTEN, Supabase owner, inactive member denial, sessions, proxy headers and rate limits. Resolve any MFA requirement before rollout.
- [ ] Verify counts by location and QR identity. Review public product visibility including consignment, zero-stock rows, grouped SKUs, conflicting prices, photos, costs, brands, featured products and conditions.
- [ ] Replace policy drafts and configure approved business contact, Facebook, Messenger, payment QR, account details, shipping eligibility and fees. Confirm hold times, stock thresholds, checkout totals and whether the Christmas discount should apply to actual orders.
- [ ] Verify sender DNS, delivery and recovery to authorized test inboxes. Check queue alerts, proof retention, backups and support process for partial returns.
- [ ] Test guest and account orders with authorized staging fixtures. Include rejection and resubmission, COD, pickup, expiry, concurrent Hub/website sales, cancellations, returns, proof privacy and printouts.
- [ ] Verify physical iOS Safari, Android Chrome, Facebook and Instagram in-app browsing, uploads, swiping, performance and social previews on the final HTTPS domain.
- [ ] Obtain production approval and a stock pause at both locations. Recheck backups and counts, migrate in order, deploy the compatible Hub and shop, then repeat reconciliation. Leave checkout closed until owner sign-off.
- [ ] Enable checkout, switch links and test the old Worker redirect. Preserve the QR domain. Monitor errors, order/payment reconciliation, mail, capacity and rollback readiness.

See [release and recovery](RELEASE.md) and [owner guide](OWNER.md).
