# Sneaker Turf PH private staging

The Windows laptop runs Node 24, a separate persistent PostgreSQL cluster and cloudflared. Both testers use the same HTTPS site. The public address serves only an authentication challenge until a tester signs in. The recurring service fee is ₱0. This uses the existing laptop, electricity and internet connection. No card, subscription, domain, provider login or DNS edit was used.

## Start a session

Keep the laptop plugged in, awake and online. Closing the lid may put it to sleep. Use this checkout, not a live dashboard or the old local preview. Dependencies are already installed on this computer. On a new Windows x64 installation use Node 24 and npm ci first.

Double-click [START-STAGING.bat](START-STAGING.bat) or use PowerShell in this folder.

```powershell
npm run staging:start
npm run staging:status
```

Wait for **verified**. The launcher allows up to 10 minutes for a new temporary hostname to resolve and pass the private HTTPS checks. Keep the startup window open during this time. The launcher checks the staging environment and cluster, starts HTTPS and the private gateway, verifies the external login challenge, signs in as a tester, checks the authenticated storefront, Shop, admin sign-in and catalog response, then logs out. It displays the links and a QR code. Scan the QR with Camera on iPhone and open it in Safari. The QR contains only the website URL. Find the image and the private account files in `%LOCALAPPDATA%\SneakerTurf-Staging`. See the [owner guide](STAGING_OWNER_GUIDE.md).

| Destination | Append to the current HTTPS address |
|---|---|
| Home | / |
| Shop | /shop |
| Customer | /account |
| Store admin | /admin/login |
| Test controls | /admin#Test-lab |
| Homepage editor | /admin#Homepage |

Use the current address from the launcher. A new tunnel gets a new random name. Test box QR images and private order links contain that session's host. Regenerate labels after restarting. For a saved tracking link, replace only the old origin with the verified new one before opening it. Keep the entire /track# fragment private. The new host needs a fresh sign-in. Use account history for registered orders. Guest carts are browser and session specific.

## Stop, restart or restore

Double-click [STOP-STAGING.bat](STOP-STAGING.bat) or run the first command. Wait for **Staging is stopped**. To restart, run the second command.

```powershell
npm run staging:stop
npm run staging:start
```

Stopping closes remote access and PostgreSQL. Accounts, uploads, orders, payment decisions and test stock persist. Time continues to pass while stopped. The startup sweep expires overdue unpaid transfers before accepting new requests. A submitted proof under review stays reserved.

To restore fixtures run `npm run staging:reset` or use **Admin → Test-lab**. The command opens the secure panel for confirmation. It does not erase data by itself. Reset deliberately clears both testers' simulated business records and saved homepage configuration. Coordinate first.

## Availability and provider decision

- [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) provide a temporary address without an account or domain. This development tunnel has no uptime guarantee, no fixed guaranteed lifetime, a limit of 200 concurrent in-flight requests and no Server-Sent Events. Foreground store, tracking and admin views poll about every five seconds instead. The [cloudflared binary](https://github.com/cloudflare/cloudflared/releases/tag/2026.12.2) is version pinned and checked before launch.
- [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) would need both testers in the private network and the laptop online. The [Personal plan](https://tailscale.com/pricing?plan=personal) is for noncommercial use, so I did not rely on it for this business.
- [Render free web services](https://render.com/docs/free) can run Node while the laptop is off. They sleep after 15 minutes without inbound traffic, share 750 instance hours per workspace per month and have ephemeral local storage. Free Render PostgreSQL expires after 30 days. A separate [Neon free database](https://neon.com/pricing) could persist state but would require new provider access, a hosted authentication configuration, a separate private store for fixtures and a dependable scheduled worker during web service sleep. This would need additional setup and testing before use.
- [ngrok Free](https://ngrok.com/docs/pricing-limits/free-plan-limits) also depends on an online origin and an account. The 1 GB outbound and 20,000 HTTP request monthly limits are a poor match for a photo catalog with polling.

## Troubleshooting

A local-only or disconnected state is not a working external link. Check internet access, stop and restart. The status command reports the worker's last state. Test the current link in a fresh browser before sharing it. Never enter credentials if the expected private prompt is missing or a certificate warning appears. Do not open router ports or paste live secrets into staging. Use a clean shell without hosted database, provider or production environment variables. Check the private service.log for startup errors. The loopback endpoint on 5443 uses a self-signed test certificate only for automated local QA. Phone users always use the verified public HTTPS URL.

For safe recovery preserve the entire restricted staging directory including pg.key and the account files. Do not upload this directory to source control.
