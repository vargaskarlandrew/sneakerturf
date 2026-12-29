# Owner access and daily checks

## Sign in on this computer

1. With the local preview running, open [Sneaker Turf PH](http://127.0.0.1:5190/). Scroll to **Store information → Owner sign in**. You can bookmark [the login page](http://127.0.0.1:5190/admin/login). A signed-out visit to [/admin](http://127.0.0.1:5190/admin) goes there automatically.
2. For the preview only, use File Explorer to open **%USERPROFILE%\.sneaker-turf-preview**. Open **owner.txt** privately. It contains the initial local email and random password. Enter those details on the preview login page. If you changed your password, use the new one. Never attach this file to messages or upload it. Never enter a real payment in this preview.
3. Choose **Sign in**. Look for **Overview** and the test data notice. The footer link is visible to everyone. Only an authorized administrator can open your data.
4. Open **Reservations** to check waiting orders. On a small screen swipe across the navigation bar for other sections. Wide tables scroll sideways. Use **Sign out** whenever you leave, especially on a shared device. Closing the tab alone leaves your session active.
5. Your shop admin session lasts eight hours. When it ends the dashboard asks you to sign in again on the next check. Reopen the order and check its current status before repeating an action. Unsaved form edits may be lost.

[Earlier sign-in page](audit-images/login-before.png) · [Current sign-in page](audit-images/login-after.png) · [Mobile reservations queue](audit-images/reservations.png)

## Change a password or regain access

- **Settings → Change owner password** asks for your current password and a new password of 12–160 characters. Use a unique password and save it in a password manager. Hosted owners also enter their email and enrolled authenticator code. A successful update through the shop ends that owner's shop sessions. The preview file does not store changes you type.
- **Local recovery** has no email. If the current password is lost, the authorized computer owner can deliberately run `node shop/tools/owner-reset.mjs --confirm-local` in the project with the local preview running. It rotates only the built-in preview credential, ends its sessions and updates the private file. Restrict the folder to your OS account. Keep the database key private. This command was not run on your preview.
- **Hosted recovery** uses **Forgot password? → Email recovery code**. Enter the emailed code, an authenticator code if enrolled and a new password. Never send either code to support. If the authenticator is lost, ask the verified project administrator to follow the identity recovery procedure. Do not remove MFA as a shortcut.

## Phone and hosted accounts

The local address refers to the device opening it. A phone cannot open this PC's loopback preview, even on the same Wi-Fi. Use the PC for this trial. After an approved HTTPS staging or production deployment, open the actual store domain followed by **/admin/login** in Safari or Chrome. Bookmark it. Avoid shared or social-media browsers for administration. No hosted shop URL has been verified here.

An operator must first create or verify the owner's Supabase Auth identity and grant an active admin membership in the same project. Existing verified active Hub admins qualify once the shop is configured. Customer registration cannot grant access. See [operator setup](shop/RELEASE.md). Enroll TOTP, require it in the service and test the email recovery template. These provider steps were simulated locally only. Never copy the preview database or preview login into the hosted service.

## Daily order routine

- Check **Reservations → Awaiting Verification** and **Resubmission Requested**, then **Payment Assistance**. Reminders at 1, 6, 12 and 24 hours never release pairs. Keep a person responsible for all unresolved cases.
- Open a reference. Match the recipient, exact amount, time and transaction reference to funds in your merchant account. Check against prior receipts. A screenshot is a claim. Use **Verify funds & approve** only after matching the deposit. Enter pesos including centavos.
- Ask for clearer proof with a reason when uncertain. Use **Reject Payment and Cancel Order** only after investigating, with a reason and the confirmation box. Reasons are shown to the shopper. Keep private details out of reasons.
- Use **Orders** for packing slips, courier and tracking updates. Match every assigned box with the physical label. Do not record a second manual sale for a web order. For a separate Instagram sale use **Sales → Record sale** and the exact available box.
- In **Inventory**, an adjustment changes available units. Count reserved boxes separately. Print labels and scan through the existing authorized Business Hub. Watch **Unsent emails** and **Activity**. Escalate stuck jobs or stock discrepancies before selling affected pairs.

See [payment decisions](PAYMENT_LOGIC.md), [stock examples](INVENTORY_LOGIC.md) and [other store controls](shop/OWNER.md).
