# Staging isolation report

The work was done in the local feature/private-staging branch based on f954ca2. The pre-staging branch backup/pre-staging-f954ca2 remains available. No push, production deployment, production query, inventory update, DNS edit, live analytics or payment provider action was used for this setup.

| Boundary | Implementation and checks |
|---|---|
| Process | The launcher imports the application, never the production startup path. It rejects production mode and inherited database, Supabase, store, mail, tunnel or payment environment settings. It does not load a production environment file. |
| Database | PostgreSQL 18 binds to 127.0.0.1 on 55472 under the private staging directory. A separate generated pg.key is used with SCRAM authentication. Startup verifies the directory and port. The database guard checks loopback, database, port and a marker tied to the private key before maintenance or lab mutations. Store transactions assume the existing restricted turf_shop role. |
| Schema | The isolated bootstrap recreates local auth and inventory prerequisites, then applies commerce, commerce_events and payment_reservations. No change was applied to Supabase. |
| Fixtures | Sanitized public names, sizes, prices, SKUs and product photos only. 49 products, 99 variants, synthetic costs, two locations, 190 synthetic box records, out-of-stock cases and an illustrative offer. No live customer records, proofs, purchase costs, supplier records or sales were copied. |
| Files | Private working directory under %LOCALAPPDATA% outside Git. Windows permissions on the credential files restrict access to the signed-in Windows user and SYSTEM. This protects against other regular users, not someone controlling this Windows session. Uploaded media and private receipts stay in the local staging database. Do not share logs or local database files. |
| Remote entry | One temporary HTTPS hostname. The tunnel binds only to a loopback gateway. Before the host is known the listener fails closed. The gateway requires the expected host, HTTPS, exact origin for POST and an eight-hour opaque tester session. The application additionally requires its own session and API request header. Logout clears both cookies. Restart invalidates tester sessions. |
| Admin | Two tester identities, two separate admin accounts, individual audit actors and separate customer access. Tester access does not grant an admin session. The owner account must match the current tester. Password changes revoke existing admin sessions. Lab actions also require admin identity and confirmation. The lab module and handlers are not mounted in the ordinary application. |
| Search and cache | The staging gateway enforces noindex, nofollow, noarchive and private no-store responses. No public sitemap, anonymous app assets, analytics tags or external product image fetches. |
| Simulations | GCash, Maya, bank transfer, COD and pickup are illustrative. Merchant editing and payment QR uploads are disabled in staging. The sample payment graphic is non-payable. Proof submission never captures funds. The test outbox is local with no mail credentials or real delivery. Use fictional data even in the private site. |
| QR and reset | Generated label URLs point to the staging origin. The live dashboard's box labels and links are unchanged. Full reset operates transactionally on the isolated tables and preserves admin credentials and audit records. A shared transaction lock prevents routine app reads from competing with the exclusive reset. |

## Evidence and limits

Signed-out route checks, session expiry, guest versus admin proof access, sample checkout, QR count, admin access and linked reset were exercised. See [test results](STAGING_TEST_RESULTS.md). Production isolation was evaluated by checking the code paths, local cluster identity and the changes in this workspace. No live database was queried to compare business data. No external penetration test or physical phone test is claimed.

The HTTPS address is externally reachable. Only the tester challenge is public. Share the verified link and private keys carefully. Cloudflare terminates public HTTPS, so do not use real business or financial information. Stop the tunnel when testing ends. The public catalog and dashboard remain on their existing deployments.
