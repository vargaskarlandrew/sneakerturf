# Two-person staging walkthrough

Use only simulated names, addresses, payment references and receipts. Never pay, use real customer details or print test labels for actual boxes.

## Open the site

1. On the host laptop, run the [launcher](START-STAGING.bat). Use the URL marked **verified**. On iPhone scan scan.png from the laptop with Camera and open Safari, or open the current HTTPS link directly. The other tester can use mobile data or another Wi-Fi network.
2. In Windows Explorer open `%LOCALAPPDATA%\SneakerTurf-Staging`. The developer uses **developer.json**. Send the business owner only **owner.json** through a secure private channel, separately from the verified link. Never send the whole directory, credentials in screenshots or secrets in a URL. The owner needs no GitHub, Supabase or Cloudflare access.
3. Each tester enters their own **tester** and **accessKey** on the private gate. Copy exactly without quotation marks. This opens the shop. Use **Exit test** to end access. The gate expires after eight hours or a server restart.
4. For management select **Owner sign in** in the footer or open /admin/login and enter **email** and **password** from your own file. The two admins have separate identities. Check **Activity** for individual actions. To rotate the admin password use **Settings → Change owner password**. Save it in your password manager. Rotation ends active admin sessions and does not rewrite the initial JSON file or the separate tester key.
5. For customer tests stay signed out of admin. Shop as a guest or use **Account** with **customer.json**. You can also create a fictional .test account and open the simulated activation link. No email is delivered. Use a separate browser profile or sign out of admin before checking out.

## First test

- Phone A opens Shop, searches JH6208 and selects US 7.5W. The fixture starts with one pair in this size. Add to bag. Try TURF100 for a simulated ₱100 discount. Check the quoted total.
- At checkout use Sample Shopper, 09170000000, demo@turf.test, 1 Sample Street, Test Village, Manila, Metro Manila, NCR, 1000. Choose Metro Manila and GCash. Review and place the order. Save the private tracking URL immediately.
- The bag alone holds nothing. A successful prepaid order starts a 30-minute server deadline. Phone B checks **Reservations** or **Orders** and the inventory count. The same size should no longer be purchasable. Refresh or revisit the tracking link to see the same deadline.
- Phone A downloads **Sample A** from the instructions. Select Files or Browse on iPhone and attach the downloaded PNG. Enter a fictional unique reference such as TEST-101. Tap **Confirm Payment Submission**. Wait for **Under Review**. An upload alone does not stop the clock. After successful submission the pair remains held until a decision, even past the original deadline.
- Phone B opens the order reference under **Reservations → Awaiting Verification** or **Orders**. Inspect **View private proof**, compare the simulated reference and the order total, and choose **Verify funds & approve**. Enter the exact simulated total including fees. No actual transfer is required or allowed. The dashboard should register the sale once. Phone A sees the payment update.
- Reopen the order for each transition through Preparing, Shipped, Out for Delivery, Delivered and Completed. For Shipped use Demo Courier and TEST-101. Check order tracking, sales, stock, revenue and estimated gross profit. Foreground pages refresh automatically. Close any open admin dialog first.

## Other scenarios

- Repeat with Maya or Bank transfer. For a correction choose **Request New Payment Proof** and enter a reason. The shopper uses Sample B and a new fictional reference. The pair remains held. A final rejection needs a reason and confirmation and releases the stock.
- Leave a fresh prepaid order unpaid. **Test-lab → Simulate reservation expiration** works only for a selected unpaid order without proof. Check the expired page and replenished stock. A late-payment help request does not recreate a hold.
- Try COD for delivery or Pickup with payment upon pickup. Confirm the order, advance to collection, then confirm the simulated funds received. Inspect a returned pair before simulated restocking. Use the order's refund action with a fictional reference where eligible.
- In **Test-lab** pick an available label and scan its QR from another signed-in admin device. Check the displayed SKU and size before recording a test sale. The code opens a staging-only link. For a regular offline sale use **Sales**, search by sneaker or location and select the exact box.
- Use **Test-lab** to generate an unpaid order or an extra customer record, or restore settings alone. Generated customer records are for admin views. Use customer.json for login.

## Reset

Ask the other tester to pause. In **Admin → Test-lab → Reset Staging Data** read the confirmation. One linked reset clears orders, payments, receipts, reservations, sales, carts, saved pairs, additional customers, uploads and edited homepage settings. It reseeds products, promotions and test labels together to keep quantities consistent. The original admins, initial customer and audit history remain. Both testers should refresh. Verify 49 styles, 99 size listings, 190 available pairs and zero orders. Old tracking and label links no longer identify a current record.

See the [setup guide](STAGING_SETUP.md) for restarting, the [editor guide](LANDING_PAGE_GUIDE.md) for merchandising and the [physical phone checklist](MOBILE_TEST_CHECKLIST.md) for acceptance testing.
