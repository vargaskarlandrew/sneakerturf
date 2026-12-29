# Sneaker Turf PH • Store owner guide

Use **/admin** on the shop domain. For the isolated trial, open [the local admin](http://127.0.0.1:5190/admin) and use the file named owner.txt inside .sneaker-turf-preview in your home folder. Keep this file private. Local numbers, examples of delivery fees and payment instructions are for testing only. No funds or mail move in this preview.

## Start here

1. Use your verified Supabase owner login on the hosted shop. Customer logins and Hub staff accounts cannot open store management.
2. Leave **Settings → Edit store & availability → Accept new orders** off during setup. This pauses new orders while tracking and support stay available.
3. Verify your address, alert inbox, public contact, Instagram, Facebook and Messenger URLs. Replace each policy draft in **Settings → Store pages** after review. Check the page from the customer side.
4. Review each product and both locations. Inventory is sellable stock after holds. A quantity of zero means sold out. Turn off **Sell online** on any consignment or warehouse row unavailable for online orders. Use **Archive** to hide a listing while keeping records. Review automatically classified brands, condition, price and authenticity information. Never promise a guarantee without evidence.
5. Set fees and payment instructions, review the existing Christmas offer, then check out in staging. Enable live orders only after the release checklist is signed off.

## Stock, products and manual sales

- **Products → + Product** creates a listing. Add US sizes, location, quantity, retail and private unit cost in pesos. Include W for women's sizing. A SKU groups variants. Existing codes are fixed. Duplicate a listing to reuse a description and photos under another code. Duplicate quantities start at zero.
- Add brands and categories from **Products**. Assign them in the editor. Upload up to 12 images, JPEG, PNG or WebP, under 4 MB each. Use **Move left** to put the cover first. Product images are public. Only upload material meant for shoppers. Hub photos remain available as fallback.
- **Inventory → Adjust** updates available pairs. Add a reason. Never count a held online pair twice. If stock changed while editing, refresh, recount and retry. **Activity** shows recent changes. Check low sizes in Inventory and configure the alert threshold under Settings.
- **Sales → Record sale** filters by sneaker, SKU, location or size. Tick the exact box numbers, select Instagram, Facebook, Walk-in or another channel and verify the actual unit price. Alternatively sell by scanning the Hub label. Record a sale once. Do not manually sell a website order. The Hub still handles printing, scanning, staff, expenses and content planning.
- **Products → Export CSV** includes private costs. Keep it secure. Use the header as a template for **Import CSV**. Add up to 150 new variants per import. Existing size/location combinations are protected. Use plain numbers, Warehouse or COP Garden, and a public HTTPS photo link or a blank image. Use the editor for changes to existing variants and additional photos.
- **Overview** combines non-voided web and manual merchandise sales. Estimated gross profit subtracts recorded acquisition costs. Shipping and operating expenses are outside this figure. Uncollected COD sales enter revenue only once collection is confirmed. Charts use Philippine calendar dates with recorded sales. No sales means an empty chart.

## Payments, delivery and orders

- **Settings → Payment methods** enables GCash, Maya, bank transfer, COD and payment on pickup. Enter merchant receiving details and instructions. Only upload the business payment QR here. It is visible to authorized staff and anyone holding a payable order link. Never enter login secrets. Test scanning the uploaded QR.
- **Settings → Shipping** adds options. Metro Manila matches NCR. Provincial matches other regions. Use the exact region code and optional comma-separated city names to narrow service. Same-day requires cities. Pickup is automatically free of shipping charges. Minimum spend is after merchandise discounts. Use separate thresholds with clear option names. All eligible options are selectable. Disable unused rules.
- **Orders** filters by payment or fulfillment status. Search by reference, name, contact or tracking number. Open a reference to see the address, assigned boxes, timeline and private proofs. Keep exports and printed sheets confidential.
- A guest must save their private order link. The link acts as access to order status and manual proof upload. Signed-in customers can also reopen their own purchases from **My account**. Guest orders never appear automatically in another account.
- Open **Reservations → Awaiting Verification** and compare the actual merchant transaction, exact total, recipient and reference with the proof. **Verify funds & approve** records the sale. **Request New Payment Proof** keeps the pair reserved. **Reject Payment and Cancel Order** permanently releases it after a reason and confirmation.
- Manual transfers have exactly 30 minutes from placement. Accepted proofs and correction requests have no automatic expiry. Check reminders and late claims regularly. For late payments, verify funds separately and agree on a fresh order or refund. See the [owner access guide](../ADMIN_GUIDE.md) and [payment rules](../PAYMENT_LOGIC.md).

- For COD and payment on pickup, confirm the order first. Confirmation stops automatic expiry. Use **Preparing**, then **Ready for Pickup** or **Shipped**. Enter a courier and waybill to ship, then update **Out for Delivery** and **Delivered** as appropriate. Confirm actual cash collection before **Completed**. Courier bookings and updates are manual.
- **Cancel & release** restores unshipped pairs. After shipping, use **Inspected return & restock** only once every pair is back and suitable for resale. This restores the original boxes and reverses recorded sales. For damaged stock, pause checkout and reconcile before reopening. Refund through the original payment channel, then **Record completed refund** with its reference. No funds move through this button. Partial returns and partial refunds require separate manual reconciliation.
- **Print receipt** includes payment status and amounts. **Packing slip** omits prices and lists box numbers. **Customers** groups order contact details by email and supports private service notes. Guest-provided contact details are unverified. Confirm identity independently before discussing personal order details.

## Promotions and customer care

- **Promotions** supports automatic percentage or fixed peso reductions per eligible pair, free shipping, banner messages and upcoming drop announcements. Set Philippine start and end times. Campaigns end at the exact end time. Use January 1 at 00:00 for an offer through December 31. The initial 10% Christmas campaign ends January 1, 2027 at 00:00 Philippine time. Pause it if it should remain display-only.
- Without a code, the best eligible automatic item price wins. Automatic item minimums use the original bag subtotal. With a code, a single voucher reduces the matching discounted subtotal, or waives delivery. The code minimum uses eligible discounted items. A fixed voucher is deducted once per order. Released holds free voucher capacity. Brand and product restrictions both apply if both are set. Automatic shipping minimums use the discounted merchandise total. Check a sample quote before announcing a deal.
- **Drop** is a countdown announcement. It disappears at release. Publish the actual listing in Products when ready. Use a wide promotional photograph with clear space on the left for text.
- **Requests** shows contact details, budgets and private reference images. Contact the shopper and mark it done. **Reviews** lets you publish or hide feedback submitted after delivery. Restock alerts enter the email queue when that size becomes available.
- Check **Unsent emails**. If it keeps rising, review the sender settings and provider dashboard with your operator. An accepted email may still bounce. No mail is sent in local mode.
