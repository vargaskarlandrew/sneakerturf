# Payment and order decisions

**Never approve from a screenshot alone.** Compare the merchant ledger or cash actually received with the amount, recipient, transaction number and date. Never ask for a PIN, password or one-time code.

## Transfers

GCash, Maya and bank transfer use the same manual process. The owner configures enabled methods, merchant instructions and an optional QR in Settings. Existing orders keep the details they were issued. Check all unpaid orders separately if you change the receiving account. The preview displays examples only.

| Situation or action | Order and payment | What happens to the pair |
|---|---|---|
| Place a transfer order | Awaiting Payment / Awaiting Payment | Held for exactly 1,800 seconds from the database creation timestamp. |
| Upload an image only | No change | The clock continues. The reference and successful confirmation are essential. |
| Confirm before the deadline | Awaiting Payment Verification / Under Review | Deadline becomes empty. The pair remains held indefinitely. The dashboard is signalled immediately and the configured alert is queued. |
| Request New Payment Proof | Awaiting Payment Verification / Resubmission Requested | Reason required. Hold stays. No countdown. Ask only for corrected evidence. |
| Customer resubmits | Awaiting Payment Verification / Under Review | A new proof is recorded. No automatic deadline returns. |
| Verify funds & approve | Confirmed / Paid | Enter the exact pesos received. Save reviewer, time and amount. Convert each reserved box into a sale once. |
| Reject Payment and Cancel Order | Cancelled / Rejected | Use only after investigation, from review or correction. Requires reason and explicit confirmation. Restore once. |
| No proof accepted by the deadline | Expired / Unpaid | Cleanup returns available stock once. Buy Again checks today's availability and requires a new quote and order. |
| Money allegedly sent late | Expired / Unpaid | Request payment assistance. Owner checks the merchant account and records the outcome. Agree on a refund or a new order only if available. No automatic revival or promise of stock. |

The customer sees the order reference, image, size, quantity, amount, instructions and countdown. Warnings appear at 10, 5 and 1 minute. The page recalculates using server time and a monotonic browser timer, rechecks while visible and on return. Network delay can affect the displayed second. The database checks the first submission strictly before the deadline while holding the row lock. At equality it is too late. Reopening a link never creates more time. Check the [success screen](audit-images/protected.png) before leaving.

**Reservations** includes active, awaiting payment, awaiting verification, correction, verified, rejected, expired and assistance views. Waiting reminders use the highest reached threshold of 1, 6, 12 or 24 hours. They never authorize release. Dashboard refresh can be delayed while an editor is open. Keep checking unresolved corrections and the alert inbox. Notifications are queued with transactions. A queued message is not proof of delivery.

## COD, pickup and fulfillment

1. COD and payment upon pickup start Pending / Unpaid. No screenshot is needed. The initial confirmation window defaults to 1,440 minutes and is separately configurable. A worker may release an unconfirmed order after that window. Owner confirmation stops that deadline. A prepaid order collected in store still follows the transfer rules.
2. Confirmed → Preparing → Shipped → Out for Delivery → Delivered, or Preparing → Ready for Pickup → Delivered. Enter a courier and waybill when shipping. Staff can correct tracking before delivery.
3. For unpaid orders the collection action is available at Ready for Pickup, Out for Delivery or Delivered. Record only actual funds. Uncollected shipments stay outside revenue. Completion requires Delivered and Paid.
4. Cancel an eligible unshipped order with confirmation. Investigated payments must use the separate decision process. After shipping or unsuccessful delivery, wait for the goods to come back. Confirm receipt and inspection of **every pair** before using Inspected return & restock.
5. Cancelling or returning a paid order removes its merchandise sales from reports. It still shows Paid until staff send the full refund outside the application and record the external reference. Check the transfer history before paying. The system prevents a second refund entry. It cannot prevent someone sending money twice in a banking app. Partial refunds, damaged stock and disputes need separate reconciliation.

## Money

- Authoritative checkout amounts are integer centavos. Merchandise sales are stored in decimal pesos in the Hub. Current product prices, acquisition costs, quantities, applicable promotions, voucher rules, address and payment eligibility are checked by the server. Historical lines keep the original and net price and cost. A changed quote requires review.
- The best matching automatic reduction per pair wins. Minimum spend for automatic item promotions uses the original subtotal. One eligible voucher can then reduce the discounted merchandise subtotal. Voucher capacity counts non-released orders. An order-wide discount is allocated across eligible pairs in centavos, with the remainder carried forward. Shipping offers waive delivery. Pickup delivery costs zero. COD service fees remain separate.
- **Amount due = line subtotal − promotions − voucher + shipping + COD fee.** In the COD test, ₱5,000.25 + ₱89 + ₱25.25 = ₱5,114.50. The pickup test charged ₱5,000.25. With cost ₱2,400.75 its merchandise gross profit was ₱2,599.50.
- Dashboard merchandise revenue excludes shipping, service charges, uncollected orders and voids. Gross profit subtracts acquisition cost before operating expenses. Customer spend includes paid, still-sold web totals. Reconcile delivery fees, COD fees, refunds owed and cash separately.
- The seeded Christmas offer actually reduces eligible checkout prices by 10% through December 31, 2026 Philippine time. Earlier display-only marketing is not approval to run that offer. Confirm or disable it before taking orders.

Code is in `shop/checkout.mjs`, `shop/orders.mjs`, `shop/content.mjs`, `shop/admin.mjs` and `supabase/payment_reservations.sql`. See [tests](TEST_RESULTS.md) and [owner guide](ADMIN_GUIDE.md).
