# Sneaker Turf box labels

A box belongs to exactly one inventory row. Two identical pairs have different ST numbers and different QR links. The QR encodes a random box identifier on the dashboard URL. Scanning requires an active team account. The sticker shows the size, model, SKU and box number. Staff see the current location and list price after opening the link.

## A4 trial

1. Open Inventory → QR labels. Filter to Warehouse or COP Garden if printing by location. Select individual boxes or **Select visible**. Only checked boxes visible in the current filter print.
2. Start with one pair. Use plain A4 or uncut A4 adhesive paper. Print portrait at 100% / actual size with margins set to none and browser headers and footers off. Cut along the dashed guides. There are 3 columns and 9 rows of 60 × 30 mm labels per sheet. This layout assumes uncut paper.
3. Match the model, SKU and size before attaching one unique label per box. Scan with a phone camera. Sign in if needed. Opening the link does not sell the shoe.
4. For a real sale, use **Mark as sold**, check the location, channel and price, then **Confirm sale**. A blank price uses the current list price. This deducts one pair and writes a sale in the same transaction. Refresh another device if realtime updates are unavailable.
5. If a confirmation times out, rescan the same label. A sold box cannot be sold again. In Sales → Record sale, use the printed box numbers to identify identical stock. Choose a quantity first, then the corresponding numbers.
6. Add sneaker and quantity increases create new labels automatically. Use **QR** on a row or **Reprint this label** on a scan to replace damaged stickers. Remove the old copy.
7. To change printers later choose **Thermal · 50 × 30 mm** and set that same paper size in the printer driver. The same identifiers and links work on either format.

### Stock adjustments

Changing a row's location moves all its available pairs. A manual quantity decrease retires the highest available ST numbers on that row first. Remove those stickers. Replenishing stock creates fresh IDs. Do not use quantity edits for sales or reuse an existing row for an unrelated model. Reprint if the SKU, size or model text changes. The app does not track whether a label actually came out of the printer.

## Release checklist

- Use a staging project and a database backup first. Compare the installed inventory and sales tables, my_role(), and record_sale(uuid,integer,text,numeric) with the repository schema. The existing sale function must return a UUID and decrement the specified inventory row. Run the inventory image and location migrations first if missing.
- Apply [add_box_labels.sql](supabase/add_box_labels.sql) **once** in the Supabase SQL editor as the database owner. This transaction assigns one box per currently available pair, adds a quantity trigger and restricts the original sale function to internal use. Existing sales remain unchanged. Avoid concurrent stock edits during cutover. Deploy the updated dashboard immediately afterward. Older clients must refresh before recording a partial sale of a multi-pair row.
- For the dashboard build, set the existing Supabase project URL and publishable key. Optionally set VITE_BOX_BASE_URL to the permanent HTTPS dashboard origin before building. The default is https://sneakerturf-deploy.vercel.app/. Keep that address working for the life of the labels. Use a staging URL for staging prints. Development builds use the local origin.
- Run npm ci, npm test and npm run build. Deploy the dashboard dist/ to the existing Vercel project. No Cloudflare catalog deployment is required. Check the query below, then scan one production label from a phone and verify the item without confirming a fictitious sale. Do this before printing the full batch.

```sql
-- Expect zero mismatches.
select i.id, i.quantity, count(b.id) as available_labels
from public.inventory i
left join public.inventory_boxes b on b.inventory_id=i.id
  and b.sale_id is null and b.retired_at is null
group by i.id, i.quantity
having count(b.id) <> i.quantity;
```

Keep the label table and IDs when troubleshooting or restoring a backup. Rebuilding it from inventory would invalidate printed labels.
