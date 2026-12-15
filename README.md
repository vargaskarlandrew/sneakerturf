# Sneaker Turf PH — Cloud Business Hub

Responsive cloud-ready website with Supabase Authentication, PostgreSQL, row-level security, inventory, atomic sales recording, expenses, staff access and posting calendar.

## Run locally
1. Install Node.js 20+.
2. Run `npm install`.
3. Create `.env` from `.env.example`; paste your Supabase Project URL and **publishable/anon** key from Supabase project settings. Never put a service-role/secret key in the frontend.
4. Run `npm run dev` and open the URL shown by Vite on your laptop; deploy for mobile access.

## Create cloud database and owner
1. Create a Supabase project at https://supabase.com/dashboard.
2. In **SQL Editor**, run `supabase/schema.sql`.
3. In **Authentication → Users**, create your owner user with your email and a strong password (or use the sign-up form and confirm email).
4. In SQL Editor run the commented **BOOTSTRAP** query at the bottom of `schema.sql`, replacing `OWNER_EMAIL` with your actual owner email. This must be executed only once for the legitimate owner.
5. Sign in on the site. As administrator, use **Team → Approve staff email** before the staff member signs up. Staff must verify email if email confirmation is enabled.
6. If a staff member signed up *before* approval, the administrator must manually link that existing user using SQL (or ask the staff member to use a new, approved email); the signup trigger only runs when the auth user is created.

## Deploy (free tier available)
Push this project to GitHub and import it into Vercel or Netlify. Set the two `VITE_` environment variables in the hosting dashboard, then deploy. In Supabase Authentication → URL Configuration set Site URL to your deployed URL and add it to redirect URLs. HTTPS is required for future phone camera scanning.

## Security notes
- Members, inventory, sales, posts, expenses and invitations are protected by database row-level security (RLS). Staff cannot read expense rows, manage invitations or change membership roles.
- Staff can see cost/list price in inventory and sold prices in sales because these are operationally necessary for the current workflow; financial dashboard and expense reporting are admin-only. If cost privacy is required, a separate restricted view/RPC is needed before launch.
- `record_sale` is a transactional RPC: it decrements stock and inserts the sale in one database transaction; it rejects overselling.
- Enable **Realtime replication** for inventory, sales, posts and expenses in Supabase Database → Publications → `supabase_realtime` to activate live refresh between devices. Otherwise refresh the page to see changes.
- This is a cloud-ready starter, not a live deployed app. Production readiness requires testing, backups, MFA, auditing, monitoring and tighter access restrictions if needed.
- Posting time recommendations are starting experiments, not connected Meta analytics. Posts are scheduled records, not auto-published.
- Barcode/QR scanning is planned for a later iteration and is **not included** in this version.
