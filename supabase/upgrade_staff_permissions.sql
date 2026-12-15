-- Sneaker Turf PH: apply ONCE to the EXISTING Supabase project. Does not delete business data.
-- Staff can view, create, and update expenses; only admin can delete expenses.
-- Profit reporting remains a client-side admin-only view. Costs/sales are intentionally
-- readable by staff, so staff could calculate profitability independently.
BEGIN;
DROP POLICY IF EXISTS "expenses admin all" ON public.expenses;
DROP POLICY IF EXISTS "expenses team read" ON public.expenses;
DROP POLICY IF EXISTS "expenses team insert" ON public.expenses;
DROP POLICY IF EXISTS "expenses team update" ON public.expenses;
DROP POLICY IF EXISTS "expenses admin delete" ON public.expenses;
CREATE POLICY "expenses team read" ON public.expenses FOR SELECT TO authenticated USING (public.my_role() IN ('admin','staff'));
CREATE POLICY "expenses team insert" ON public.expenses FOR INSERT TO authenticated WITH CHECK (public.my_role() IN ('admin','staff') AND created_by = (SELECT auth.uid()));
CREATE POLICY "expenses team update" ON public.expenses FOR UPDATE TO authenticated USING (public.my_role() IN ('admin','staff')) WITH CHECK (public.my_role() IN ('admin','staff'));
CREATE POLICY "expenses admin delete" ON public.expenses FOR DELETE TO authenticated USING (public.is_admin());
COMMIT;
