-- Run once in Supabase SQL Editor BEFORE deploying the updated app.
-- Existing inventory records are classified as Warehouse until manually changed.
ALTER TABLE public.inventory ADD COLUMN IF NOT EXISTS location text NOT NULL DEFAULT 'Warehouse';
UPDATE public.inventory SET location = 'Warehouse' WHERE location IS NULL;
ALTER TABLE public.inventory DROP CONSTRAINT IF EXISTS inventory_location_check;
ALTER TABLE public.inventory ADD CONSTRAINT inventory_location_check CHECK (location IN ('Warehouse', 'COP Garden'));
CREATE INDEX IF NOT EXISTS inventory_location_idx ON public.inventory(location);
