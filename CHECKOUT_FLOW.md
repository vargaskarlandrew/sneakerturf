# From the storefront to a completed sale

Only use synthetic orders in the [local shop](http://127.0.0.1:5190/). Never send real money here. [Customer payment screen](audit-images/payment-after.png) · [Accepted proof](audit-images/protected.png)

```mermaid
flowchart TD
  Visit[Browse or search] --> Size[Choose a pair and US size]
  Size --> Cart[Bag or Buy now]
  Cart --> Details[Contact, address, delivery and payment]
  Details --> Quote[Review live prices, savings, fees and total]
  Quote --> Place{Place order and recheck in database}
  Place -->|Changed or invalid| Details
  Place -->|Success| Hold[Assign available boxes, reserve, issue reference and private link]
  Place -->|Connection lost| Receipt[Look up original request on same cart]
  Receipt -->|Committed| Hold
  Receipt -->|Unknown| Check[Reconnect and check before retrying same request]
  Hold -->|Manual transfer| Due[Awaiting Payment for 30 minutes]
  Due -->|Proof accepted before deadline| Review[Awaiting Payment Verification, no expiry]
  Review -->|Request correction| Correct[Hold indefinitely, show reason]
  Correct -->|Replacement proof| Review
  Correct -->|Final rejection| Cancel[Cancel and release once]
  Review -->|Final rejection| Cancel
  Due -->|Time runs out without proof| Expired[Expired, unpaid, release once]
  Expired --> Again[Buy Again checks availability]
  Again --> Cart
  Expired --> Help[Late transfer assistance, no automatic allocation]
  Review -->|Merchant verifies exact funds| Paid[Paid and Confirmed, convert hold to sale]
  Hold -->|COD or pay on pickup| Pending[Pending and unpaid]
  Pending -->|No confirmation by offline deadline| Expired
  Pending -->|Owner accepts| Confirm[Confirmed, remain held]
  Confirm --> Prepare[Preparing]
  Paid --> Prepare
  Prepare --> Shipment[Shipped with courier and waybill]
  Shipment --> Out[Out for Delivery]
  Prepare --> Pickup[Ready for Pickup]
  Out --> Delivered[Delivered]
  Pickup --> Delivered
  Delivered -->|Paid including any cash collected| Completed[Completed]
  Shipment --> Returned[Received and inspected return]
  Delivered --> Returned
  Completed --> Returned
  Returned --> Reconcile[Restock, void sale where present and reconcile any refund]
```

The diagram shows the main paths. Staff may cancel unshipped orders outside payment review. A failed shipment can also return from Out for Delivery. Cash collection is a separate paid action from Ready for Pickup, Out for Delivery or Delivered. See [all permitted decisions](PAYMENT_LOGIC.md).

| Stage | What you see and what the browser does | Server, durable records and staff | If the shopper leaves or something fails |
|---|---|---|---|
| Visit | Branded listings, search, size and budget filters, product photos and price | Catalog projects eligible inventory, active offers and approved reviews. Guest gets a session and cart. | No hold. Missing images show a fallback. The store may refresh stock while browsing. |
| Pair and size | Product page shows available sizes. Select a US size. | Selection points to an actual inventory row. No quantity changes. | The browser may remember recent products. A selection alone has no priority. |
| Bag | Add, change quantity or size, enter a voucher. Buy now also adds to the bag. | Server checks quantities and saves cart items. Guest carts are tied to the cookie. A customer login merges bag and saved pairs. | Another buyer can still win the last pair. Refresh for new prices or remove unavailable items. |
| Delivery | Enter name, email, Philippine mobile, street, barangay, city, province, region and postal code. Choose eligible shipping, then payment. | Quote calculates rules, discounts and fees. Saved addresses belong to a signed-in account. A quote creates no order. | Editing the location or payment recalculates. A page reload can lose unsaved address fields. Even pickup currently needs a full address. |
| Review | Check sizes, quantities, contact details, delivery, payment, total and policy links. | The browser keeps a retry ID per reviewed cart. The server checks the current offer, voucher capacity, size, SKU, price, quantity, listing and total on submission. | Invalid or changed quotes are refused. Review the bag again. |
| Place order | One click. The button waits for the response. | A single database transaction locks the cart, variants and boxes, writes the reference, tracking secret, address, delivery and method snapshots, per-pair lines and events, clears the bag and queues notices. Available stock falls now. Staff see a new order. | A rollback leaves the bag and stock intact. After a lost response the browser checks the original request. Reopen checkout in that tab. If uncertain, check order history or contact support before creating another order. |
| Pay | Save the private link. Transfers display instructions, amount, optional QR and countdown. Submit both image and reference. | Upload stores a private image. The separate confirmation records the payment claim and stops expiry if accepted in time. Admin queue updates and a configured alert is queued. | A file alone never stops the clock. Check for Under Review after a disconnect. If time runs out after transferring, request help. Never transfer twice. |
| Verify and prepare | The private page shows decisions, requests for correction or confirmation. | Staff compare actual funds, then act. Approval creates merchandise sales once. Staff use the assigned boxes and packing slip, then manually enter tracking or pickup readiness. | Accepted claims stay reserved until resolved. A late payment needs human investigation. |
| Track and finish | Open the private link or signed-in order history. Status, courier, waybill and timeline appear. | The page rechecks while visible. Staff update delivery and record cash when collected. Completed requires Paid. Updates queue email. | Status survives restarts. Email delivery is separate. Guest history is not attached based on email alone. Protect the link. A lost link and missing email require support and identity checks. |

Primary code lives in `shop/web/shop.js`, `shop/store.mjs`, `shop/checkout.mjs`, `shop/orders.mjs`, `shop/account.mjs`, `shop/web/admin.js` and `shop/server.mjs`. The hosted email sender, payment accounts and courier are unverified. No automated fund transfer or courier booking runs here.
