# Upgrade Sneaker Turf PH — staff expense access

1. **Back up** your Supabase database first. Keep your current website folder as a backup.
2. Supabase Dashboard → SQL Editor → New query: paste `supabase/upgrade_staff_permissions.sql`. Review it, then Run. **Do not rerun the original schema.sql**.
3. Extract this updated ZIP into a NEW folder. Copy your existing `.env` into that folder (do not share it or put it in Git).
4. Open Command Prompt in the NEW folder and run `npm install` followed by `npm run dev`.
5. Sign in as admin and verify Inventory, Sales, Expenses, Content Calendar and Team.
6. Approve a separate test staff email in Team; sign up in a private/incognito browser. Verify staff can see costs, sales, expenses, and edit/add expenses, but not the profit card, gross-profit column, or Team section.
7. Check RLS using the staff account, including direct requests; UI hiding is not a database-level prohibition on computing profit from accessible costs and sales.
8. Do not publish until staff access, deletion restrictions, authentication, and the production environment are tested.

**Known limitation:** the current schema grants staff access to raw unit costs and sale prices by design. Staff can compute profit outside the app. There is no independent database profit-report table to deny access to. This upgrade restricts built-in profit reporting in the interface, not derived calculations. Supabase service-role/secret keys must never be placed in `.env`.
