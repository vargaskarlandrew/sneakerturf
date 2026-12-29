# Test record • 29 December 2026

**Local only.** Final run on Windows, Node 24.13.0, npm 11.6.2, branch feature/commerce, based on 9786fed. Independent disposable PostgreSQL instances use the repository migrations, a simulated Supabase identity layer, random session and order tokens, synthetic names, example addresses and sample images. The browser suite restricts requests to its own loopback origin. No production login, sale, mail delivery, real payment or external service test.

## Results

| Check | Observation |
|---|---|
| npm test | **31 passed, 0 failed, 0 skipped**, final run 28.2 seconds. The 20 reservation scenarios are grouped assertions, included in the 31 tests. |
| node tests/browser.cjs | **Passed** in Playwright Chromium and WebKit. Each retrieved all 16 public sitemap entries in the final synthetic fixture. Chromium also drove the expanded owner and exception suites. |
| npm run shop:check | Passed syntax, server imports, frontend marker and asset checks, including the third migration. The Node storefront runs directly. |
| TypeScript 5.9.3 checkJs | Passed with zero diagnostics on shop/*.mjs and shop/web/*.js using NodeNext, ES2023, allowJs, noEmit, skipLibCheck and Node 22 declarations. This is inferred JS checking, not a strict typed codebase. |
| ESLint 10.15.0 | Zero diagnostics with shop/eslint.config.mjs over shop and tests. Selected correctness rules only. Lint and type tools used the local offline cache outside runtime dependencies. |
| npm run build | Vite 6.4.6 Hub build passed with dummy public configuration, 99 modules, 297.32 kB JS, 83.92 kB gzip. No hosted connection. This build is separate from the Node storefront. |
| Dependency tree and lock | npm ls --all --offline exited 0. npm ci --dry-run --offline --ignore-scripts --no-audit passed in a disposable lockfile directory. Two local extra packages related to Sharp's optional WASM path were reported. No production lockfile changes. |
| Advisory check | npm audit --offline returned an empty list. No fresh registry check, maintenance assessment against current releases or verified security upgrade available offline. This is an open release gate. |
| Preview | Read-only aggregate count before and after the local migration showed 49 styles, 99 size listings, one existing hold. Stopped local PostgreSQL cleanly and took an offline data-directory copy before migration. 1,146 files and 44,521,978 bytes matched. This particular private snapshot was not used for testing. After restart, /health, / and /admin/login returned 200, /admin returned 303 to /admin/login. No owner password read or reset. |

The first attempt to run the PostgreSQL, WASM and browser suites together exhausted memory in a test process. The standard unit test command now runs files sequentially. Earlier checks also exposed invalid CLI glob expansion, JS type issues, a hidden form ID collision, WebKit QR rendering trouble and test assumptions about option removal, export fields, ordering and mock code length. These were corrected before the final run. A WebKit run also flagged an access-control error on the test server’s empty /changes stub. The fixture now serves the real local PostgreSQL change stream. The full browser suite then passed. The mail retry warning, pending reconciliation message and generic database error in the final test log are expected simulated failures.

## Restore drill

A clean shutdown and cold copy of a separate **synthetic** PostgreSQL instance was restored to a second temporary directory. The restored database started successfully, ran cleanup and preserved the same customer account, order reference, held box UUID, zero available stock, payment evidence bytes, Under Review status, null deadline and associated audit entry. The drill took 9.5 seconds including setup on this PC. This establishes basic local recovery only. It does not establish hosted backup availability, recovery time, point-in-time coverage, real Auth recovery or storage object recovery.

## Reservation acceptance

The database function uses real PostgreSQL time in the application. Only the disposable SQL fixture substitutes a controlled clock. The browser warning tests move both timestamps equally in that fixture. There is no public time override.

| Requirement | Observed passing check |
|---|---|
| 1 | Cart leaves stock alone. One order from concurrent identical requests, exactly 1,800 seconds even with an obsolete 12-minute setting. |
| 2 | Reload and a second read after 150 simulated seconds leave 1,650 seconds. Browser refresh and Back keep the same reference. |
| 3 | A fresh browser context opens the private link and closes. Fresh guest identity sees the original deadline. No physical app kill test. |
| 4 | GCash accepted at 300 seconds. Duplicate confirmation creates one proof. |
| 5 | Maya accepted at second 1,799. Bank transfer also tested. |
| 6–7 | After 24 or 72 simulated hours, two cleanups and maintenance leave the box held, deadline null and payment Under Review. |
| 8 | Owner approval after the original deadline writes amount, actor, time and one sale. Wrong amount and guest decision denied. |
| 9 | Correction requires a reason. No new timer after three days. Same reference with a replacement image works. A stale decision fails. |
| 10 | Final rejection requires reason and confirmation. Cancelled / Rejected. Repeating it does not add another box. Chromium exercised both decisions. |
| 11 | Concurrent expiration at exactly 1,800 seconds restored two units once. A separate startup sweep restored overdue stock without a customer request. |
| 12 | First proof refused at the exact cutoff and after cleanup. Assistance, outcome, availability check, successful Buy Again and unavailable quantity checked. |
| 13–14 | Real child Node processes stopped and restarted against the same disposable database. The original deadline and the protected review both survived. |
| 15 | Two carts competed in concurrent transactions for the final pair. Exactly one succeeded. Unpaid alternative returned the pair for a new purchase. |
| 16 | Manual Instagram sale of that exact box refused before and after proof. Another suite covers the QR procedure and permissions. |
| 17 | Proof inserted under lock at 1,799.99 seconds. Cleanup ran at the boundary before commit, then again after commit. Hold remained. Equality without acceptance was refused. |
| 18 | Simultaneous approvals produced a single payment and sale. Later stale actions refused or acknowledged without side effects. |
| 19 | Startup and manual sweeps preserved review and correction. Synthetic earlier-schema claims were migrated without the old deadline. |
| 20 | Unsubmitted image did not count as proof and expired normally. Both browsers saw a failed image upload and successfully retried a valid one. |

## What was actually exercised

The previous ten tests comprise one QR migration/permission suite and nine shop scenarios. They cover backfill and grants, signup and role separation, product edits and box sales, checkout contention, review and fulfillment, release, customer recovery and isolation, offers and restock, CSV and registered COD/reorder/review. They did not establish indefinite review holds, the exact boundary, restarted processes, real provider behavior or complete UI coverage. Expectations were revised for the new state machine.

The additional 21 tests and browser helpers cover the cases above, multiple products and sizes, centavo allocation, immutable historical cost and price, expired voucher, negative quantities, empty bag, stale size, bad postal code, three-open-order limit, COD fee and unsuccessful delivery, pickup collection and full return/refund, profit reversal, forced transaction rollback, mock email failure and queued retry, unavailable database, failed cleanup and recovery, isolation of an interrupted single release with payment instructions hidden until reconciliation, mock TOTP and OTP, local password rotation and session revocation, private refresh events and notification queue.

**Browser walkthrough.** Both engines covered discovery and filters, wishlist, size required, bag, checkout, a successful order with the HTTP response dropped, original receipt recovery, link reopening, countdown warnings, merchant image permissions, invalid and valid proof, owner login, private media refusal and access, approval, logout and verified account activation from a local outbox. Chromium also simulated an image failure, checked the 1/6/12/24-hour alerts and filter options, correction, resubmission, rejection, assistance, Buy Again, request handling and expired admin session.

**Admin.** Chromium navigated all twelve sections. Covered overview time ranges, product create, edit, duplicate, archive, two photos, reordering, removal, category/brand form, CSV import and both exports, per-location adjustments, manual sale, delivery stages and waybill, receipt and packing actions, customer notes, five campaign types, toggle, store, shipping, payment and content settings. SQL tests cover review moderation and refunds. Print actions were invoked without testing paper output. Activity and some other controls received navigation or code review only. This was scripted interaction plus screenshot inspection. A person did not manually press every button or test every form permutation.

**Display coverage.** Browser emulation at 390 px through checkout, 360 px on reopen, 375 px on the admin queue, admin tablet and desktop. Selected Chromium views checked widths 320, 360, 390, 430, 768 and 1,366 px for page overflow. WebKit on Windows does not certify iPhone Safari. No physical Android, Instagram or Facebook webview, camera, keyboard, screen reader or printer verification. No measured mobile speed budget, load test or full hosted failure drill.

| Before | After |
|---|---|
| [Original login](audit-images/login-before.png) | [Dedicated owner login](audit-images/login-after.png) |
| [Original payment page](audit-images/payment-before.png) | [Payment deadline and instructions](audit-images/payment-after.png) |
| Previous review could expire | [Customer confirmation](audit-images/protected.png) and [owner queue](audit-images/reservations.png) |

All screenshots are synthetic. The merchant QR area uses a harmless logo fixture. A dropped response and rollback simulate timeout outcomes. A real carrier interruption, email acceptance, physical phone shutdown and DNS failure remain untested.

## Repeat locally

Use Node 24 and the locked dependencies with Playwright engines available. From the repository root run `npm run shop:check`, `npm test`, then `npm run shop:browser` separately. Tests use loopback database ports 55465–55468 and HTTP 5191–5193. Leave the preview on 5190 and its separate database on 55469. For lint use `eslint --config shop/eslint.config.mjs shop tests`. For the JS check in PowerShell with local type declarations available run `tsc --checkJs --allowJs --noEmit --target es2023 --module nodenext --skipLibCheck (Get-ChildItem shop/*.mjs,shop/web/*.js).FullName`. Supply --typeRoots when using separate cached declarations. For a Hub build use dummy public Supabase variables and an isolated output directory. Do not supply live settings to these checks.
