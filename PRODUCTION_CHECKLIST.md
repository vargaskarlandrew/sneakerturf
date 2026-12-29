# Release decision • NO-GO

A checked item means the named local check passed. An open item needs evidence from its responsible person. Keep production checkout disabled. No commercial service or deployment was activated.

## Verified here

- [x] Baseline preserved as backup/pre-audit-9786fed. Working branch feature/commerce.
- [x] Store modules, selected lint and JS type checks, Hub placeholder build and 31 local tests passed. See [test record](TEST_RESULTS.md).
- [x] Local login, checkout, admin payment decisions, refund and stock accounting exercised with synthetic data. No checkout can extend the first-transfer deadline through refresh.
- [x] Local migration applied after a stopped preview database snapshot. Local counts still show 49 styles and 99 size rows. Those are sample listings only.
- [x] A separate synthetic cold-copy restore preserved the account, order, proof, audit record and held QR. Hosted recovery remains open.
- [x] Sitemap, public metadata code, sample navigation and mobile engine checks reviewed. Actual public discovery and social previews still need validation.

## Hard release gates

| Owner | Required evidence before opening |
|---|---|
| Business owner | Approved legal business identity, branded domain, contacts, social links, service hours, customer support, delivery, cancellation, authenticity, privacy, terms, returns and dispute policies. Replace every draft. |
| Finance | Confirm receiving account, QR recipient and image scan for GCash, Maya and bank transfer. Approve fees, consignment, service areas, minimums, COD, pickup, initial offline timeout, vouchers and Christmas promotion. Walk through refund liabilities and late-payment handling with staff. |
| Inventory lead | Count Warehouse and COP Garden by SKU, size, location and QR. Resolve duplicates and unpublished or consignment restrictions. Verify all sales paths use the protected box functions and updated Hub. Test real labels and both print formats. |
| Database operator | Separate staging and production. Compare actual schema, Auth mapping, role grants, RLS, functions, legacy catalog RPC, storage, triggers and indexes. Confirm dedicated no-inherit login, TLS, capacity and session connection for LISTEN. No hosted migration was applied. |
| Recovery owner | Secure encrypted backups including Auth dependencies, private shop schema, public inventory, labels, storage objects and roles. Agree on maximum acceptable loss and recovery time. Demonstrate a timed restore and point-by-point reconciliation in isolation. Confirm retention and access control. |
| Authentication owner | Verify owner identity, active admin and disabled/staff denial. Enroll TOTP, set STORE_REQUIRE_MFA=true, configure the Supabase recovery email code template and test password recovery, factor loss and session termination. Keep preview files out of hosting and deployment artifacts. |
| Hosting operator | Approved always-running Node 24 service, independent staging URL, canonical HTTPS, trusted proxy path, no direct route around it, protected settings from .env.shop.example, origin and cookie checks, private no-cache responses, readiness checks, streaming and connection budgets. No static-only hosting for this server. |
| Mail operator | Verify sender DNS, alert recipient and sender secret. Check receipt, proof, correction, decision, assistance, restock and recovery delivery and bounce handling. Avoid releasing stale queued mail. Monitor retry exhaustion. |
| Security and privacy lead | Complete current dependency and provider review, least privilege, rotation of previously shared passwords, ACLs, retention/deletion process, export handling, incident response and professional policy review. See [security review](SECURITY_REVIEW.md). |
| QA | Repeat isolated staging acceptance including concurrent physical and web sales, mail failures, restart, slow connections, loss of responses, busy-day volume and backlog recovery. Verify all remaining admin controls manually. Check screen readers, camera evidence, keyboards and payment-app switching on real iPhone Safari, Android Chrome, Instagram and Facebook. |
| Marketing and operations | Check actual domain, hero assets, sharing cards, canonical tags, product markup, sitemap and crawl policy. Measure real mobile page and image load, database pressure and dashboard responsiveness. Verify the old catalog redirect separately. Keep the printed Hub QR domain unchanged. |
| On-call operator | Set alerts for outages, DB capacity and locks, 5xx rate, cleanup lag, expired holds still locked, proof wait times, unresolved corrections and claims, unprocessed refunds, mail failures and stock drift. Protect logs from credentials, headers, tracking links and customer details. Assign an escalation contact and a tested rollback plan. |

## Migration rehearsal and recovery

1. Follow [deployment and recovery](shop/RELEASE.md) only in an authorized change window. Rehearse with sanitized staging data first. Stop the old service, background jobs and stock edits at both locations. Take and verify a backup before migration.
2. Check the installed Hub prerequisites. Apply only missing scripts in order, **commerce.sql → commerce_events.sql → payment_reservations.sql** in supabase/. Never replay base schema on existing stock. Keep shop tables out of the public API. Preserve existing private user data and legacy catalog functions.
3. Check held box counts, active review records with no deadline, untouched historical amounts, refunds and non-voided revenue. Reconcile available units to QR labels. Verify the updated Hub and service together. Do not run an older cleanup worker against these rows.
4. If a check fails, close checkout, stop writers, preserve the database and collect a redacted incident record. Keep the previous public browsing route if safe. Never downgrade to code that can release reviewed orders. Reconcile later transactions before any restoration or switch.
5. For accidental deletion stop writes and preserve evidence. Restore a known-good backup into a restricted separate database. Compare with newer records, recover only verified missing data with approval and verify affected identities, stock, QR boxes, payments and notices. Disable external mail in the restore. Without a valid backup data can be permanently lost. Git and the activity log cannot reconstruct all customer records.
6. Obtain owner sign-off and separate deployment authorization after all gates pass. Reconcile the first real orders individually.
