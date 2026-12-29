import test from 'node:test'
import assert from 'node:assert/strict'
import { cluster, bootstrap, sql } from '../shop/tools/db.mjs'
import { tx, identity, auth, makePassword } from '../shop/core.mjs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const owner = '11111111-1111-4111-8111-111111111111'
const local = { local: true }
const password = 'isolated test password'
let pool, db, variant, account, login
const run = (fn, actor = account) =>
  tx(pool, (d) => {
    d.u = actor
    return fn(d)
  })
test.before(async () => {
  db = await cluster(mkdtempSync(join(tmpdir(), 'turf-')), 55468)
  pool = db.pool
  await bootstrap(pool)
  await pool.query(
    "insert into inventory(model,sku,size,quantity,cost,price) values ('Nike Vomero','VV','9',1,2000,6495),('Nike Vomero','VV','7',2,3000,6995)",
  )
  variant = (await pool.query("select id from inventory where size='9'")).rows[0].id
  await pool.query(sql('commerce'))
  await pool.query(sql('commerce_events'))
  await pool.query(sql('payment_reservations'))
  account = (
    await pool.query(
      "insert into shop.accounts(email,member_id,verified,password) values('owner@example.test',$1,true,$2) returning *",
      [owner, await makePassword(password)],
    )
  ).rows[0]
  account.admin = true
})
test.after(async () => db?.stop())
test('backfill preserves stock and labels, blocks public roles', async () => {
  assert.equal((await run((d) => d.rows('select * from products'))).length, 1)
  assert.equal((await run((d) => d.rows('select * from inventory_boxes'))).length, 3)
  for (const role of ['anon', 'authenticated'])
    assert.equal((await pool.query("select has_schema_privilege($1,'shop','usage') ok", [role])).rows[0].ok, false)
})
test('customer verifies email, rotates guest session and cannot sign into admin', async () => {
  const email = 'customer@example.test'
  await run(async (d) => {
    d.u = await identity(d)
    await auth(d, 'signup', { email, name: 'Test' }, local)
    const { link } = await d.one('select link from outbox where recipient=$1', email)
    const token = link.split('#')[1]
    await auth(d, 'activate', { token, password }, local)
    await assert.rejects(auth(d, 'activate', { token, password }, local))
    await assert.rejects(auth(d, 'owner', { email, password }, local))
    await auth(d, 'login', { email, password }, local)
    login = d.cookie
    const me = await identity(d, login)
    assert.ok(me.id && !me.admin)
  })
})

import { adminActions } from '../shop/admin.mjs'
test('owner products, duplicate guards, stock, manual QR sale and reporting', async () => {
  await assert.rejects(
    run((d) => adminActions(d, 'summary', {}), {}),
    /administrator/,
  )
  const b = {
    title: 'Adizero',
    code: 'JJ',
    brand: 'Adidas',
    category: 'Running',
    variants: [{ size: '8', quantity: 3, price: '5000', cost: 2800, location: 'COP Garden' }],
  }
  await run((d) => adminActions(d, 'product', b))
  await assert.rejects(
    run((d) => adminActions(d, 'product', b)),
    /already exists/,
  )
  const s = await run((d) => adminActions(d, 'summary', {}))
  const v = s.inventory.find((i) => i.code === 'JJ').variants[0],
    boxes = s.boxes.filter((q) => q.inventory_id === v.id)
  assert.equal(boxes.length, 3)
  await run((d) =>
    adminActions(d, 'sale', { variant: v.id, boxes: [boxes[1].id], price: 4700, channel: 'Instagram' }),
  )
  const next = await run((d) => adminActions(d, 'summary', {}))
  assert.equal(Number(next.totals.profit), 1900)
  assert.equal(next.movements[0].delta, -1)
  assert.equal(next.inventory.find((i) => i.code === 'JJ').sold, 1)
})
import { randomUUID } from 'node:crypto'
import { cart, checkout, expire, listing } from '../shop/checkout.mjs'
let guest, placed, orderId
const shipping = {
  name: 'Test buyer',
  email: 'buyer@example.test',
  mobile: '09171234567',
  street: '1 Sample',
  barangay: 'A',
  city: 'Quezon City',
  province: 'Metro Manila',
  region: 'NCR',
  postal: '1000',
  shipping: 'Metro',
  payment: 'GCash',
}
const put = (x, v = variant) => run((d) => cart(d, 'change', { id: v, qty: 1 }), x)
const newGuest = () => run((d) => identity(d))
test('unique order and last pair under true concurrent checkouts', async () => {
  await pool.query(
    `update shop.settings set config=config||'{"open":true,"shipping":[{"id":"Metro","type":"Metro Manila","active":true,"minimum":0,"fee":9500}],"payments":[{"type":"GCash","active":true}]}'::jsonb;update shop.offers set active=false`,
  )
  const customers = await Promise.all([newGuest(), newGuest()])
  const catalog = await run((d) => listing(d))
  assert(!JSON.stringify(catalog).includes('"cost"'))
  await Promise.all(customers.map((x) => put(x)))
  const quote = await run((d) => checkout(d, shipping), customers[0])
  assert.equal(quote.total, 659000)
  const b = { ...shipping, lines: quote.lines, total: quote.total }
  await assert.rejects(
    run((d) => checkout(d, { ...b, total: 5, request: randomUUID() }, true), customers[0]),
    /quote changed/,
  )
  const requests = customers.map(() => randomUUID())
  const place = (i) => run((d) => checkout(d, { ...b, request: requests[i] }, true), customers[i])
  const all = await Promise.allSettled([place(0), place(1)])
  const i = all.findIndex((r) => r.status === 'fulfilled')
  assert.equal(all.filter((x) => x.status === 'fulfilled').length, 1, JSON.stringify(all))
  assert.match(all[1 - i].reason.message, /Stock changed/)
  guest = customers[i]
  placed = all[i].value
  assert.deepEqual(await place(i), placed)
  orderId = (await run((d) => d.one('select id from orders'))).id
  assert.equal((await run((d) => d.one('select quantity from inventory where id=$1', variant))).quantity, 0)
})
import { orders } from '../shop/orders.mjs'
const manage = (action, b = {}) =>
  run(async (d) =>
    orders(d, action, {
      confirmed: true,
      inspected: true,
      ...(await d.one(
        'select id,state,payment,revision,(total::numeric/100)::numeric(12,2) as amount from orders where id=$1',
        orderId,
      )),
      ...b,
    }),
  )
const stockCount = () =>
  run((d) =>
    d.one(
      'select quantity,(select count(*)::int from inventory_boxes where inventory_id=$1 and sale_id is null and retired_at is null) boxes from inventory where id=$1',
      variant,
    ),
  )
async function orderMore(payment = 'GCash', customer = guest) {
  await put(customer)
  const b = { ...shipping, payment }
  const q = await run((d) => checkout(d, b), customer)
  placed = await run((d) => checkout(d, { ...b, ...q, request: randomUUID() }, true), customer)
  orderId = (await run((d) => d.one('select id from orders where ref=$1', placed.ref))).id
}
test('private proof, owner review, paid sale, fulfillment, stock-safe return and refund', async () => {
  const token = placed.tracking
  await assert.rejects(
    run((d) => orders(d, 'order', { id: orderId }), guest),
    /administrator/,
  )
  await assert.rejects(
    run((d) => orders(d, 'track', { token: 'wrong' }), guest),
    /unavailable/,
  )
  const read = () => run((d) => orders(d, 'track', { token }), guest)
  const initial = await read()
  assert(!initial.address && !initial.id && !initial.items[0].box_number)
  const proof = (await run((d) => d.one("insert into media(scope,data) values('proof','x') returning id"))).id
  const submission = randomUUID()
  const pay = () =>
    run((d) => orders(d, 'proof', { token, proof, reference: 'XYZ', submission, revision: 0 }), guest)
  await assert.rejects(pay(), /Attach/)
  await pool.query('update shop.media set purchase=$1 where id=$2', [orderId, proof])
  await pay()
  assert.match((await pay()).message, /already/)
  assert.equal((await read()).payment, 'Under Review')
  await assert.rejects(manage('cancel'))
  await manage('approve')
  await assert.rejects(manage('approve'))
  assert.equal((await read()).state, 'Confirmed')
  assert.equal((await manage('order')).payments[0].status, 'Paid')
  await manage('advance')
  await assert.rejects(manage('advance'))
  await manage('advance', { courier: 'LBC', waybill: '123' })
  for (let i = 0; i < 3; i++) await manage('advance')
  assert.equal((await read()).state, 'Completed')
  await manage('return')
  await assert.rejects(manage('return'))
  await manage('refund', { reference: 'transfer-1' })
  assert.equal((await read()).payment, 'Refunded')
  assert.deepEqual(await stockCount(), { quantity: 1, boxes: 1 })
  assert.equal(+(await run((d) => adminActions(d, 'summary', {}))).totals.sold, 1)
})
test('cancel and repeated expiration restore exactly one QR box', async () => {
  await orderMore()
  await manage('cancel')
  await assert.rejects(manage('cancel'))
  await orderMore()
  await pool.query(
    "update shop.orders set created=now()-interval '31 minutes', expires=now()-interval '1 minute' where id=$1",
    [orderId],
  )
  await Promise.all([expire(pool), expire(pool)])
  assert.deepEqual(await stockCount(), { quantity: 1, boxes: 1 })
  assert.equal((await manage('order')).state, 'Expired')
})
import { account as self, notify } from '../shop/account.mjs'
test('customer data isolation, password recovery, no local delivery', async () => {
  const u = await run((d) => identity(d, login)),
    other = { id: account.id }
  const call = (x, k, b = {}) => run((d) => self(d, k, b), x)
  await call(u, 'save', shipping)
  const { addresses, orders } = await call(u, 'profile')
  assert.equal(addresses.length, 1)
  assert.equal(orders.length, 0)
  await assert.rejects(call(other, 'save', { ...shipping, id: addresses[0].id }))
  await call(other, 'remove', { id: addresses[0].id })
  assert.equal((await call(u, 'addresses')).length, 1)
  await assert.rejects(call(u, 'reorder', { ref: placed.ref }))
  await assert.rejects(call(guest, 'profile'))
  await run(async (d) => {
    await auth(d, 'recover', { email: u.email }, local)
    const { link } = await d.one("select link from outbox where subject='Reset your password'")
    await auth(d, 'activate', { token: link.split('#')[1], password: 'updated password for test' }, local)
    assert(!(await identity(d, login)).id)
  }, guest)
  await notify(pool, local)
  assert(!(await run((d) => d.one('select 1 from outbox where sent is not null'))))
})
import { content } from '../shop/content.mjs'
test('scheduled promotions, Philippine shipping, voucher cap and released reservations', async () => {
  const p = {
    title: 'Sale',
    kind: 'Percent',
    amount: 10,
    starts: '2020-01-01T00:00',
    ends: '2099-01-01T00:00',
    active: true,
    brand: 'Nike',
  }
  const campaign = (b) => run((d) => content(d, 'offer', b))
  await campaign({ ...p, ends: '2020-01-02T00:00' })
  await campaign({ ...p, starts: '2098-01-01T00:00' })
  await campaign(p)
  await campaign({ ...p, kind: 'Fixed', amount: 95, voucher: 'HELLO', max_uses: 1, minimum: 5000 })
  const a = await run((d) => listing(d))
  assert.equal(a.offers.length, 1)
  assert(!JSON.stringify(a).includes('HELLO'))
  await put(guest)
  const input = { ...shipping, voucher: 'hello' }
  const quote = (b) => run((d) => checkout(d, b), guest)
  assert.equal((await quote({ ...input, region: 'IV-A' })).options.length, 0)
  const q = await quote(input)
  assert.equal(q.total, 584550)
  placed = await run((d) => checkout(d, { ...q, ...input, request: randomUUID() }, true), guest)
  orderId = (await run((d) => d.one('select id from orders where ref=$1', placed.ref))).id
  await assert.rejects(quote(input), /limit reached/)
  const sub = { id: a.inventory.find((p) => p.code === 'VV').id, size: '9', email: shipping.email }
  await run((d) => content(d, 'restock', sub), guest)
  await manage('cancel')
  await notify(pool, local)
  assert((await run((d) => d.one('select notified from restocks'))).notified)
  await put(guest)
  assert.equal((await quote(input)).total, q.total)
  await assert.rejects(
    run((d) => content(d, 'review', { ...sub, rating: 5, body: 'x' })),
    /delivered/,
  )
  await assert.rejects(
    run((d) => content(d, 'offer', p), guest),
    /administrator/,
  )
  await run(
    (d) =>
      content(d, 'request', {
        name: 'Sneaker',
        colorway: 'White',
        size: '9',
        budget: '5000',
        contact: 'x@example.test',
      }),
    guest,
  )
  assert.equal((await run((d) => adminActions(d, 'summary', {}))).requests.length, 1)
})
test('CSV round trip, owner options, COD collection and authenticated reorder/review', async () => {
  await run((d) =>
    adminActions(d, 'import', {
      csv: 'code,title,brand,category,size,location,quantity,price,cost,image\nCF,Imported pair,Adidas,Running,10,Warehouse,1,5500,2900,',
    }),
  )
  await run((d) => content(d, 'method', { type: 'COD', active: true }))
  await run((d) =>
    content(d, 'shipping', { name: 'Local pickup', type: 'Pickup', fee: 0, minimum: 0, active: true }),
  )
  const u = await run((d) => d.one('select id from accounts where member_id is null limit 1'))
  await orderMore('COD', u)
  const held = await run((d) => d.one('select id,shop_held from inventory_boxes where inventory_id=$1', variant))
  assert(held.shop_held)
  await assert.rejects(
    run((d) => adminActions(d, 'sale', { variant, boxes: [held.id], price: 100, channel: 'Facebook' })),
  )
  await manage('advance')
  await manage('advance')
  await manage('advance', { courier: 'Flash Express', waybill: 'abc' })
  await manage('advance')
  await manage('approve')
  await manage('advance')
  await manage('advance')
  const item = await run((d) => d.one('select shop_product id from inventory where id=$1', variant))
  await run((d) => content(d, 'review', { id: item.id, rating: 4, body: 'Verified example' }), u)
  const r = await run((d) => d.one('select id from reviews'))
  await run((d) => content(d, 'moderate', { id: r.id, enabled: true }))
  assert.equal((await run((d) => listing(d))).inventory.find((p) => p.id === item.id).reviews.length, 1)
  await manage('return')
  await run((d) => self(d, 'reorder', { ref: placed.ref }), u)
  assert.equal((await run((d) => cart(d, 'read', {}), u)).items[0].variant, variant)
  assert.deepEqual(await stockCount(), { quantity: 1, boxes: 1 })
})
