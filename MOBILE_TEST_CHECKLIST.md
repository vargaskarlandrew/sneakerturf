# Phone and tablet acceptance checklist

Automated Chromium and WebKit sessions covered the layouts and key flows. These are still hands-on checks for two real devices. Use the [owner guide](STAGING_OWNER_GUIDE.md) for fictional details. Record device, OS, browser, network and pass/fail. Remove private links, keys, receipts and personal details from any screenshots.

## First visit

- [ ] Open the current link in iPhone Safari on mobile data and Android Chrome on a separate Wi-Fi network. Verify a valid HTTPS connection and the tester prompt before shop content.
- [ ] Try Instagram and Facebook in-app browsers. Confirm cookies, back navigation, file picker and preview tabs work. Open in Safari or Chrome if the embedded browser blocks downloads or loses sessions.
- [ ] Check portrait, landscape, larger text and tablet layouts. Confirm the warning, logo, menu, search, cart count, filters, size chips, swipeable product rows, gallery, FAQs and footer fit. Check labels with VoiceOver or TalkBack.
- [ ] Confirm the US letter suffix on women's sizes. Compare the price, sale and availability after filtering by size and budget. Try a sold-out size.
- [ ] Sign into each admin separately. Swipe the admin menu, edit the homepage, preview desktop and mobile artwork, then save and confirm on the other phone.

## Paired checkout

- [ ] Both testers try the same last size in separate shopping sessions. Only one order can take the last pair. Verify the second shopper can recover and choose another size.
- [ ] Test a guest order and a signed-in customer order. Check keyboard, automatic capitalization, numeric fields, address, fees and voucher. Reload the bag. Check a refreshed checkout for duplicate orders before retrying.
- [ ] Copy the tracking link. Switch to another app and back, disconnect Wi-Fi, reconnect using mobile data and check time against the server. Never send a payment.
- [ ] Attach a supplied sample receipt from Files. For a camera test photograph only the sample on another screen. Check permission prompts and unsupported HEIC handling. Use JPEG, PNG or WebP up to 4 MB.
- [ ] Submit proof before the deadline. Verify the other phone sees the alert, can open the private proof as admin and can request a correction. Confirm the submitted pair stays held after the original deadline.
- [ ] Submit a second sample and approve. Verify tracking, delivery, sale and margin. Repeat with final rejection, abandonment and simulated expiration.
- [ ] Scan a test label with the second device and confirm the actual size and location. Make one simulated offline sale. Never attach a staging label to real inventory.
- [ ] Verify a restart during payment review. Re-enter through the new URL and check the held order. End with Exit test and check browser back navigation, then reset if both testers agree.
