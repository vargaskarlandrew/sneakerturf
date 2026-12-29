# Count the boxes once

**Physical = Available + Reserved.** Physical here means unsold units, including holds. A paid pair awaiting collection is sold in the system even if it is on a shelf. A dispatched, uncollected COD pair is reserved even when the courier has it. Count those separately during a shelf check. Sold is cumulative non-voided sales and can include earlier trading periods.

## One Nike pair left in US 9

| Moment | Physical | Available | Reserved | Sold in this example |
|---|---:|---:|---:|---:|
| A and B browse, add to bag and review checkout | 1 | 1 | 0 | 0 |
| A places the first successful order | 1 | 0 | 1 | 0 |
| B submits and the owner gets an Instagram inquiry | 1 | 0 | 1 | 0 |
| A's transfer proof is accepted | 1 | 0 | 1 | 0 |
| The store is closed for three days | 1 | 0 | 1 | 0 |
| Owner matches the funds and approves | 0 | 0 | 0 | 1 |
| Alternative outcome if A never submitted proof and the deadline passed | 1 | 1 | 0 | 0 |

A's bag gives no priority. If B places first, B wins. Old stock shown in an open tab cannot override the final database check. The losing customer receives a stock message. Staff should tell the Instagram buyer the pair is on hold. A scan should show **Reserved online** on the updated Hub. The box cannot be sold through the ordinary QR sale function. If the unpaid hold expires or verification ends in final rejection, B or the Instagram buyer can buy it through a fresh availability check. A late transfer requires assistance.

## What staff must do

- Use **Inventory** for size and location counts. Warehouse and COP Garden have distinct rows. Products share a normalized style code. A missing SKU can fall back to a model name during migration. Reconcile duplicate sizes, spelling, prices and consignment rights before opening. The shop prevents new duplicate size/location entries for the same product through its editor. Other writers and old rows need reconciliation.
- The quantity you can edit is **available**. If there are six unsold boxes and two are reserved, enter four. Recording six would manufacture two extra available boxes. Do not add units to work around a hold. Check retiring labels before confirming a reduction.
- For a website order use the assigned labels on its packing slip. For a separate physical or social sale use **Sales** or the updated Hub. Confirm location, size, actual amount and box numbers. The web dashboard uses existing labels. Printing A4 or thermal and camera scanning belong to the Hub.
- Archive an unwanted listing to remove it from the storefront. Finish active orders. Avoid reusing an old SKU for a different shoe. A full inspected return restores the assigned labels and voids matching sales. Set damaged or incomplete returns aside for manual reconciliation. Do not restock via the full-return button.
- Pause affected sales if counts disagree. Compare unsold, nonretired QR boxes with available inventory. Compare held boxes to open order lines, and sold boxes to non-voided sales. Check **Activity**, the physical box and the [reconciliation procedure](shop/RELEASE.md) before correcting anything.

## Engineering record

The checkout transaction locks the cart and inventory in a stable order. It selects exactly the needed free box IDs, marks each held and unavailable to legacy sales, and reduces public.inventory.quantity. Stock movement, per-unit lines, cost and price snapshots, order event and notification work commit together. The box synchronization trigger sees the new available count. A paid transition links the same boxes to one sale per line and clears the hold. It never subtracts quantity again. Release checks each previous assignment before incrementing quantity. Returns reverse the sale rather than deleting its history.

Deadline decisions lock the same order. Cleanup runs at startup, every 30 seconds and on relevant requests. It skips busy rows and checks for recorded payments. A failed release is rolled back independently and retried, with payment instructions hidden after the deadline. Review any repeated reconciliation messages immediately. UI refreshes can lag the committed state. Server decisions are authoritative. Legacy printed codes encode the Hub URL and box UUID. No cost, credential, buyer, sale command or admin grant is encoded. Someone with a label still needs an authorized Hub session. Keep the existing Hub host working.

Evidence comes from `tests/boxes.test.mjs`, `tests/shop.test.mjs` and `tests/reservations.test.mjs`. The local databases execute the actual inventory and box SQL with simulated Auth. No physical stocktake, print, real camera or hosted Hub test occurred.
