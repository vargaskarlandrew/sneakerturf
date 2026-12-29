# Staging test results · 29 December 2026

**Verified through the external HTTPS endpoint** from this Windows machine. Public DNS and certificate checks were enabled. The launcher verified the challenge, authenticated pages and catalog API before advertising a URL. A subsequent Chromium session signed in as the developer tester, loaded the hero photograph, opened Shop and found 49 styles. A separate WebKit session signed in through the owner gate and admin form, opened Test-lab, found 190 selectable labels and loaded the QR image. Signed-out checks returned HTTP 401. Both browsers exited to the tester prompt. The URL is intentionally ephemeral. Use npm run staging:status for the active address.

## Automated evidence

| Test | Result |
|---|---|
| npm test | 34 passed, zero failures or skips. Includes time, budget, tester-session and configuration guard tests in addition to 31 previous tests. |
| npm run shop:check | Passed asset, runtime dependency and syntax checks. |
| ESLint and TypeScript checkJs | Passed using the local audit tooling for shop and tests lint and shop browser/server type checking. |
| node tests/browser.cjs | Chromium and WebKit passed guest checkout, lost-response recovery, protected uploads, admin approval, account activation, responsive views and 20 links per engine. Admin and payment queue suites also passed. |
| Local HTTPS staging with two independent Chromium sessions | Passed brand, budget and size routes, quick view, preview without saving, expired hero/notice, lab access and confirmation, sample customer/order/expiration, label selection, one-pair GCash order, exact 1,800-second deadline, availability dropping from 190 to 189, cross-session review alert, proof access denied to shopper and granted to admin, approval, fulfillment, automatic tracking, sale totals, margin, manual sale, full reset and logout. |
| WebKit restart exercise | The test customer signed in, ordered with Maya, uploaded sample B and saw the order in account history. After a real worker and PostgreSQL restart the old tester session was denied. The other admin found the same held order and proof under review. Reset restored 190 boxes. |
| Isolated reservation and order cases | Concurrent final-pair checkouts, accepted proof at second 1,799, exact deadline rejection, 24 and 72 hour holds, corrected proof, resubmission, final rejection, start-up expiration, late assistance, COD, pickup, return, refund, password rotation, disabled accounts and invoice totals are covered by the isolated regression or browser runs. Elapsed-time boundary tests use controlled timestamps. |
| Layout | Chromium checked horizontal overflow at 320, 375, 390, 430, 768 and 1440 pixels on the landing page, checkout and admin overview. No overflow remained. WebKit exercised mobile flows. |

An early repeat reset competed with a catalog read. Routine transactions now share a lock, fixture resets take it exclusively and rolled-back lock failures can retry. A Windows embedded database stop also left an orphan worker holding the port. Staging now uses native pg_ctl with checkpointed shutdown. Consecutive stop/start cycles and the payment review restart passed after the change. Final state was reset to the synthetic baseline.

## Screenshots

| View | Phone-sized | Desktop |
|---|---|---|
| Landing page | [390 px](staging/screens/landing-mobile.png) | [1440 px](staging/screens/landing-desktop.png) |
| Checkout | [390 px](staging/screens/checkout-mobile.png) | [1440 px](staging/screens/checkout-desktop.png) |
| Admin overview | [390 px](staging/screens/admin-mobile.png) | [1440 px](staging/screens/admin-desktop.png) |

## Reproduction and limits

Run standard tests with npm test and npm run shop:browser. For fixture QA only, with both testers paused and no tunnel running, launch npm run staging:start -- --local. Run node tests/staging.cjs --reset-fixture and node tests/staging.cjs --reset-fixture --restart --webkit. These two commands intentionally erase simulated business records. They require the isolated local state. Stop and start normally afterward. Only local automated tests accept the loopback test certificate.

These were automated browser sessions. Physical iPhone and Android use, third-party app webviews, live camera permissions, payment-app switching, separate cellular carriers and Wi-Fi handoff remain [manual acceptance checks](MOBILE_TEST_CHECKLIST.md). No real customer, transaction or production deployment was used.
