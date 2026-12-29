import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { cluster, bootstrap, sql } from '../shop/tools/db.mjs'
import { tx, identity } from '../shop/core.mjs'
import { cart, checkout, expire } from '../shop/checkout.mjs'
import { orders } from '../shop/orders.mjs'

test('Cold copy to separate temporary database restores synthetic proof, order, held QR, account and audit', async () => {
  // Both directories belong exclusively to this fixture. No access to any preview or provider credentials.
  const root = mkdtempSync(join(tmpdir(), 'turf-restore-'))
  const live = join(root, 'source'),
    copy = join(root, 'restored')
  let db
  try {
    db = await cluster(live, 55465, true)
    const { pool } = db
    await bootstrap(pool)
    await pool.query(
      "insert into inventory(model,sku,size,quantity,price,cost) values('Restore sample','RS','9',1,4000,2000)",
    )
    for (const name of ['commerce', 'commerce_events', 'payment_reservations']) await pool.query(sql(name))
    await pool.query('update shop.settings set config=config||$1::jsonb', [
      {
        open: true,
        payments: [{ type: 'GCash', active: true }],
        shipping: [{ id: 's', type: 'Metro Manila', name: 'Sample', minimum: 0, fee: 0, active: true }],
      },
    ])
    const result = await tx(pool, async (d) => {
      d.u = await identity(d)
      const buyer = await d.one(
        "insert into accounts(email,verified) values('restore@example.test',true) returning id",
      )
      d.u = { ...d.u, ...buyer }
      const pair = await d.one('select id from public.inventory')
      await cart(d, 'change', { id: pair.id, qty: 1 })
      const b = {
        email: 'restore@example.test',
        name: 'Fixture',
        region: 'NCR',
        street: 'Test',
        barangay: 'Test',
        city: 'Test',
        province: 'Test',
        mobile: '09171234567',
        postal: '1000',
        shipping: 's',
        payment: 'GCash',
      }
      const { lines, total } = await checkout(d, b)
      const order = await checkout(d, { ...b, request: randomUUID(), lines, total }, true)
      const { id, box } = await d.one(
        'select o.id,l.box from orders o join lines l on l.purchase=o.id where o.ref=$1',
        order.ref,
      )
      const media = await d.one(
        "insert into media(purchase,scope,data) values($1,'proof','fixture') returning id",
        id,
      )
      await orders(d, 'proof', {
        token: order.tracking,
        revision: 0,
        proof: media.id,
        submission: randomUUID(),
        reference: 'Fixture reference',
      })
      return { account: buyer.id, box, ref: order.ref }
    })
    await db.stop()
    db = null
    cpSync(live, copy, { recursive: true })
    db = await cluster(copy, 55465, true)
    await expire(db.pool)
    await tx(db.pool, async (d) => {
      const restored = await d.one(`select a.id account,b.id box,o.ref from orders o
   join accounts a on a.id=o.account join lines l on l.purchase=o.id
   join public.inventory_boxes b on b.id=l.box join public.inventory i on i.id=l.variant
   join payments p on p.purchase=o.id join media m on m.id=p.proof
   where i.quantity=0 and b.shop_held and b.sale_id is null and o.stock='held'
   and o.expires is null and p.status='Under Review' and m.data='fixture'::bytea
   and exists(select 1 from audit where target=o.ref)`)
      assert.deepEqual(restored, result)
    })
  } finally {
    await db?.stop()
    rmSync(root, { recursive: true, force: true, maxRetries: 3 })
  }
})
