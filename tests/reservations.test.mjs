import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cluster, bootstrap, sql } from '../shop/tools/db.mjs'
import { tx, identity } from '../shop/core.mjs'
import { checkout, cart, expire } from '../shop/checkout.mjs'
import { orders } from '../shop/orders.mjs'
import { adminActions } from '../shop/admin.mjs'
import { notify } from '../shop/account.mjs'
const dir = mkdtempSync(join(tmpdir(), 'turf-holds-'))
let db,
  pool,
  owner,
  seq = 0,
  worker
const run = (fn, u = owner) =>
  tx(pool, (d) => {
    d.u = u
    return fn(d)
  })
const query = async (text, ...params) => (await pool.query(text, params)).rows[0]
const clock = (seconds) =>
  query("update test_clock set instant=timestamptz '2030-01-01 00:00:00+08'+$1*interval '1 second'", seconds)
const api = (o, k, b = {}, who = owner) => run((d) => orders(d, k, { id: o.id, token: o.tracking, ...b }), who)
const read = (o) => api(o, 'track', {}, o.buyer)
const manage = async (o, k, b = {}) => api(o, k, { ...(await api(o, 'order')), ...b })
const detail = (o) => query('select * from shop.orders where id=$1', o.id)
const set = (v, key, val) => run((d) => cart(d, 'change', { id: key, qty: val }), v)
const guest = () => run((d) => identity(d))
const stock = async (id, available, held, sold) => {
  const row = await query(
    `select i.quantity,count(b.id) filter(where not shop_held and sale_id is null and retired_at is null)::int free,
 count(b.id) filter(where shop_held)::int held,count(b.id) filter(where b.sale_id is not null)::int sold
 from inventory i join inventory_boxes b on i.id=b.inventory_id where i.id=$1 group by i.id`,
    id,
  )
  assert.deepEqual(row, { quantity: available, free: available, held, sold })
}
async function newPair(qty = 1, size = '9', sku = 'TEST' + ++seq) {
  return (
    await query(
      "insert into inventory(model,sku,size,price,cost,quantity) values('Nike Test',$1,$2,5000.25,2400.75,$3) returning id",
      sku,
      size,
      qty,
    )
  ).id
}
const address = {
  name: 'Test buyer',
  mobile: '09171234567',
  street: 'Unit 5',
  barangay: 'Test',
  city: 'Manila',
  province: 'Metro Manila',
  region: 'NCR',
  postal: '1000',
  shipping: 'ncr',
  payment: 'GCash',
}
const quote = (buyer, b) => run((d) => checkout(d, b), buyer)
const submit = (buyer, b) => run((d) => checkout(d, b, true), buyer)
async function draft({ buyer, id, qty = 1, ...fields } = {}) {
  buyer ||= await guest()
  id ||= await newPair(qty)
  await set(buyer, id, qty)
  const b = { ...address, email: randomUUID() + '@example.test', ...fields }
  const q = await quote(buyer, b)
  return { buyer, id, b: { ...b, request: randomUUID(), total: q.total, lines: q.lines } }
}
async function reserve(opts) {
  const { id: variant, buyer, b } = await draft(opts)
  const r = await submit(buyer, b)
  return { ...r, buyer, b, variant, ...(await query('select id from shop.orders where ref=$1', r.ref)) }
}
async function evidence(o, reference = randomUUID()) {
  const { id } = await query(
    "insert into shop.media(scope,data,purchase) values('proof','fixture',$1) returning id",
    o.id,
  )
  return { reference, proof: id, revision: (await detail(o)).revision, submission: randomUUID() }
}
const proof = async (o, b) => api(o, 'proof', b || (await evidence(o)), o.buyer)
async function restart() {
  if (worker) {
    const done = once(worker, 'exit')
    worker.send('stop')
    await done
  }
  worker = fork('tests/restart-fixture.mjs', [dir], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
  await once(worker, 'message', { signal: AbortSignal.timeout(10000) })
}
const web = async (o, k = 'track', extra = {}) => {
  const origin = 'http://127.0.0.1:5192'
  const r = await fetch(origin + '/api/orders/' + k, {
    method: 'POST',
    headers: { origin, 'Content-Type': 'application/json', 'X-Store': '1' },
    body: JSON.stringify({ token: o.tracking, ...extra }),
  })
  assert.equal(r.status, 200)
  return r.json()
}
test.before(async () => {
  db = await cluster(dir, 55466)
  pool = db.pool
  await bootstrap(pool)
  for (const k of ['commerce', 'commerce_events']) await pool.query(sql(k))
  await pool.query(`insert into shop.carts(guest) values('migration');
 insert into shop.orders(ref,tracking,request_id,cart,address,delivery,method,subtotal,discount,fee,total,state,payment,stock,expires)
 select 'LEGACY-'||n,gen_random_uuid()::text,gen_random_uuid(),id,'{}','{}','{"type":"GCash"}',1000,0,0,1000,'Awaiting Payment',s,'held',now()-interval '1 hour'
 from shop.carts cross join (values (1,'Payment Submitted'),(2,'Under Review'),(3,'Rejected')) a(n,s);
 insert into shop.payments(purchase,status,reference) select id,payment,ref from shop.orders`)
  await pool.query(sql('payment_reservations'))
  await pool.query(`create table test_clock(instant timestamptz); insert into test_clock values(now());
 grant select on test_clock to turf_shop;
 create or replace function shop.business_time() returns timestamptz language sql volatile set search_path='' as $$select instant from public.test_clock$$;
 update shop.offers set active=false;`)
  owner = {
    ...(await query(
      'insert into shop.accounts(email,verified,member_id) select email,true,user_id from members returning id,member_id',
    )),
    admin: true,
  }
  await query('update shop.settings set config=config||$1::jsonb', {
    open: true,
    minutes: 12,
    alerts: 'alerts@example.test',
    payments: ['GCash', 'Maya', 'Bank transfer', 'COD', 'Pickup'].map((type) => ({
      type,
      active: true,
      fee: type === 'COD' ? 2525 : 0,
      instructions: 'Test only ' + type,
    })),
    shipping: [
      { name: 'NCR', id: 'ncr', type: 'Metro Manila', fee: 8900, minimum: 0, active: true },
      {
        name: 'Pickup',
        id: 'pick',
        type: 'Pickup',
        fee: 9999,
        minimum: 0,
        active: true,
        instructions: 'Test location',
      },
    ],
  })
})
test.beforeEach(() => clock(0))
test.after(async () => {
  if (worker?.connected) {
    const end = once(worker, 'exit')
    worker.send('stop')
    await end
  }
  await db?.stop()
})

test('R01–03 exact 1800s from placement, bag free, reload and fresh guest preserve deadline', async () => {
  const { id, buyer, b } = await draft()
  await stock(id, 1, 0, 0)
  const [a, r] = await Promise.all([submit(buyer, b), submit(buyer, b)])
  assert.deepEqual(a, r)
  const one = await read({ ...a, buyer })
  assert.equal(one.expires - one.created, 1800000)
  assert.equal(one.state, 'Awaiting Payment')
  await clock(150)
  const two = await read({ ...a, buyer: await guest() })
  assert.equal(two.expires - two.serverTime, 1650000)
  await stock(id, 0, 1, 0)
})
for (const [i, payment, second, delay] of [
  [4, 'GCash', 300, 24],
  [5, 'Maya', 1799, 72],
  [6, 'Bank transfer', 1, 72],
]) {
  test(
    'R0' +
      i +
      ' R06–08 R18–19 ' +
      payment +
      ' proof at ' +
      second +
      's, protected ' +
      delay +
      'h, concurrent approval',
    async () => {
      const o = await reserve({ payment })
      assert.match((await read(o)).method.instructions, new RegExp(payment))
      await clock(second)
      const p = await evidence(o)
      await Promise.all([proof(o, p), proof(o, p)])
      const hold = await read(o)
      assert.equal(hold.payment, 'Under Review')
      assert.equal(hold.state, 'Awaiting Payment Verification')
      assert.equal(hold.expires, null)
      await clock(second + 3600 * delay)
      await Promise.all([expire(pool), expire(pool)])
      await notify(pool, { local: true })
      await stock(o.variant, 0, 1, 0)
      assert.equal((await read(o)).payment, 'Under Review')
      const a = { ...(await api(o, 'order')), amount: '5089.25' }
      await assert.rejects(api(o, 'approve', a, o.buyer))
      await assert.rejects(api(o, 'approve', { ...a, amount: '5089.24' }))
      await Promise.all([api(o, 'approve', a), api(o, 'approve', a)])
      await stock(o.variant, 0, 0, 1)
      const paid = await api(o, 'order')
      assert.equal(paid.payments.length, 1)
      assert.equal(paid.payments[0].reviewed_by, owner.id)
      assert.equal(+paid.payments[0].amount, 508925)
      assert(paid.payments[0].reviewed_at)
      assert.equal(paid.state, 'Confirmed')
      assert.equal(paid.payment, 'Paid')
      assert.equal((await query('select count(*)::int n from sales where inventory_id=$1', o.variant)).n, 1)
    },
  )
}
test('R09–10 corrected proof never expires, stale decision denied, reason and explicit rejection required', async () => {
  const o = await reserve()
  const p = await evidence(o)
  await proof(o, p)
  const stale = await api(o, 'order')
  await assert.rejects(manage(o, 'correct'))
  await manage(o, 'correct', { reason: 'Need full reference' })
  await clock(259200)
  await expire(pool)
  assert.equal((await read(o)).reason, 'Need full reference')
  assert.equal((await read(o)).expires, null)
  await stock(o.variant, 0, 1, 0)
  await proof(o, await evidence(o, p.reference))
  await assert.rejects(api(o, 'approve', { ...stale, amount: 5089.25 }))
  await assert.rejects(manage(o, 'reject', { reason: 'Unmatched' }))
  await assert.rejects(manage(o, 'reject', { confirmed: true }))
  await manage(o, 'reject', { reason: 'Unmatched', confirmed: true })
  await assert.rejects(manage(o, 'reject', { reason: 'Unmatched', confirmed: true }))
  assert.equal((await read(o)).state, 'Cancelled')
  assert.equal((await read(o)).payment, 'Rejected')
  await stock(o.variant, 1, 0, 0)
})
test('R11–12 exact deadline rejects new proof, concurrent cleanup releases once, late claim cannot revive order', async () => {
  const o = await reserve({ qty: 2 })
  const p = await evidence(o)
  await clock(1800)
  await assert.rejects(proof(o, p))
  await Promise.all([expire(pool), expire(pool)])
  await assert.rejects(proof(o, p))
  const status = await read(o)
  assert.equal(status.state, 'Expired')
  assert.equal(status.payment, 'Unpaid')
  await stock(o.variant, 2, 0, 0)
  await api(o, 'help', { message: 'Please check my transfer.' }, o.buyer)
  await manage(o, 'resolve', { reason: 'Contacted buyer' })
  assert((await read(o)).resolved)
  await api(o, 'again', {}, o.buyer)
  await reserve({ id: o.variant })
  await assert.rejects(api(o, 'again', {}, o.buyer))
  await stock(o.variant, 1, 1, 0)
})
test('R13–14 restart Node process during active and verified-pending states', async () => {
  const o = await reserve()
  await restart()
  const original = await web(o)
  await clock(1100)
  await restart()
  assert.equal((await web(o)).expires, original.expires)
  await web(o, 'proof', await evidence(o))
  await clock(300000)
  await restart()
  assert.equal((await web(o)).payment, 'Under Review')
  await stock(o.variant, 0, 1, 0)
})
test('R15–16 real checkout competition and exact Instagram box conflict both before and after proof', async () => {
  const id = await newPair(),
    a = await draft({ id }),
    b = await draft({ id })
  const result = await Promise.allSettled([submit(a.buyer, a.b), submit(b.buyer, b.b)])
  assert.equal(result.filter((x) => x.status === 'fulfilled').length, 1)
  const winner = result.find((x) => x.value).value
  const o = { ...winner, ...(await query('select id from shop.orders where ref=$1', winner.ref)), buyer: a.buyer }
  const box = await query('select id from inventory_boxes where inventory_id=$1', id)
  const sale = () =>
    run((d) => adminActions(d, 'sale', { variant: id, boxes: [box.id], channel: 'Instagram', price: 5000 }))
  await assert.rejects(sale())
  await proof(o)
  await assert.rejects(sale())
  await manage(o, 'approve', { amount: 5089.25 })
  await stock(id, 0, 0, 1)
  const unpaid = await reserve()
  await clock(1801)
  await expire(pool)
  await reserve({ id: unpaid.variant })
  await stock(unpaid.variant, 0, 1, 0)
})
test('R17 expiration job skips an accepted proof still holding the order lock across deadline', async () => {
  const o = await reserve(),
    p = await evidence(o)
  await clock(1799.99)
  await run(async (d) => {
    await orders(d, 'proof', { ...p, token: o.tracking })
    await clock(1800)
    await expire(pool)
  }, o.buyer)
  await expire(pool)
  await stock(o.variant, 0, 1, 0)
  assert.equal((await read(o)).payment, 'Under Review')
})
test('R20 abandoned image upload has no payment effect', async () => {
  const o = await reserve()
  await evidence(o)
  assert.equal((await read(o)).payment, 'Awaiting Payment')
  await clock(1800)
  await expire(pool)
  await stock(o.variant, 1, 0, 0)
})

const totals = async () => (await run((d) => adminActions(d, 'summary', {}))).totals
test('COD charges both fees, no proof, failed delivery requires inspection and never earns revenue', async () => {
  const baseline = await totals()
  const o = await reserve({ payment: 'COD' })
  const row = await read(o)
  assert.equal(row.payable, false)
  assert.equal(row.fee, 8900)
  assert.equal(row.service, 2525)
  assert.equal(+row.total, 511450)
  await assert.rejects(proof(o))
  await assert.rejects(manage(o, 'approve', { amount: 5114.5 }))
  await manage(o, 'advance')
  await clock(86401)
  await expire(pool)
  await stock(o.variant, 0, 1, 0)
  await manage(o, 'advance')
  await assert.rejects(manage(o, 'advance'))
  await manage(o, 'advance', { courier: 'Example', waybill: 'ABC' })
  await manage(o, 'courier', { courier: 'Example', waybill: 'DEF' })
  await manage(o, 'advance')
  assert.equal((await read(o)).waybill, 'DEF')
  await assert.rejects(manage(o, 'return', { confirmed: true }))
  await stock(o.variant, 0, 1, 0)
  await manage(o, 'return', { confirmed: true, inspected: true })
  assert.equal((await read(o)).payment, 'Unpaid')
  await stock(o.variant, 1, 0, 0)
  assert.deepEqual(await totals(), baseline)
})
test('Pickup zero shipping, collect then complete, inspected full return and one refund', async () => {
  const before = await totals()
  const o = await reserve({ payment: 'Pickup', shipping: 'pick' })
  const r = await read(o)
  assert.equal(r.instructions, 'Test location')
  assert.equal(+r.total, 500025)
  assert.equal(r.fee, 0)
  for (const expected of ['Confirmed', 'Preparing', 'Ready for Pickup']) {
    await manage(o, 'advance')
    assert.equal((await read(o)).state, expected)
  }
  await manage(o, 'approve', { amount: '5000.25' })
  const paid = await totals()
  assert.equal(Math.round((paid.revenue - before.revenue) * 100), 500025)
  assert.equal(Math.round((paid.profit - before.profit) * 100), 259950)
  await manage(o, 'advance')
  await manage(o, 'advance')
  assert.equal((await read(o)).state, 'Completed')
  await manage(o, 'return', { confirmed: true, inspected: true })
  await manage(o, 'refund', { confirmed: true, reference: 'TEST-RETURN' })
  await assert.rejects(manage(o, 'refund', { confirmed: true, reference: 'TEST-REPEAT' }))
  assert.equal((await read(o)).payment, 'Refunded')
  assert.deepEqual(await totals(), before)
  await stock(o.variant, 1, 0, 0)
})
test('Account, multiple models and sizes, centavo split and immutable snapshots', async () => {
  const buyer = await query(
    "insert into shop.accounts(email,name,verified) values('fixture@example.test','Test',true) returning id,email",
  )
  const a = await newPair(2, '8', 'PAIR-A'),
    b = await newPair(1, '9', 'PAIR-A'),
    c = await newPair()
  await set(buyer, a, 2)
  await set(buyer, b, 1)
  await query(
    "insert into shop.offers(title,kind,amount,voucher,starts,ends,active) values('Test','Fixed',101,'QA',now()-interval '1 hour',now()+interval '1 hour',true)",
  )
  const o = await reserve({ buyer, id: c, email: buyer.email, voucher: 'QA' })
  assert.equal(o.b.lines.length, 3)
  assert.equal(o.b.total, 2000100 - 101 + 8900)
  assert.equal((await detail(o)).account, buyer.id)
  await query('update inventory set price=999,cost=988 where id=$1', a)
  const hist = await query(
    'select sum(price) prices,sum(net) paid,sum(cost) costs from shop.lines where purchase=$1',
    o.id,
  )
  assert.equal(+hist.prices, 2000100)
  assert.equal(+hist.paid, 1999999)
  assert.equal(+hist.costs, 960300)
  await stock(a, 0, 2, 0)
  await manage(o, 'cancel', { confirmed: true })
  await stock(a, 2, 0, 0)
  await stock(b, 1, 0, 0)
  await stock(c, 1, 0, 0)
  await assert.rejects(manage(o, 'advance'))
})
test('Empty, invalid, expired, changed size, and repeated unpaid reservations fail safely', async () => {
  const buyer = await guest()
  await assert.rejects(quote(buyer, address), /empty/)
  const { id, b } = await draft({ buyer, voucher: 'QA' })
  await assert.rejects(set(buyer, id, -1))
  await assert.rejects(submit(buyer, { ...b, postal: 'x' }))
  await query("update shop.offers set ends=now()-interval '1 second' where voucher='QA'")
  await assert.rejects(submit(buyer, b), /Voucher/)
  const normal = await draft({ buyer, id })
  await query("update inventory set size='11' where id=$1", id)
  await assert.rejects(submit(buyer, normal.b), /quote changed/)
  await stock(id, 1, 0, 0)
  for (let k = 0; k < 3; k++) await reserve({ buyer, id: k ? await newPair() : id })
  await assert.rejects(reserve({ buyer }), /existing reservation/)
})
test('Failed transaction rolls back, failed cleanup retries, provider failure keeps queued receipt', async () => {
  const { buyer, id, b } = await draft()
  await assert.rejects(
    run(async (d) => {
      await checkout(d, b, true)
      throw Error('simulated abort')
    }, buyer),
    /simulated/,
  )
  await stock(id, 1, 0, 0)
  assert.equal(await query('select id from shop.orders where request_id=$1', b.request), undefined)
  const r = await submit(buyer, b)
  const o = { ...r, ...(await query('select id from shop.orders where ref=$1', r.ref)), buyer }
  await query("update shop.outbox set retry=now()+interval '2 hours' where recipient<>$1", b.email)
  let calls = 0
  await notify(pool, {
    origin: 'http://127.0.0.1',
    mail: {},
    sendMail: async () => {
      calls++
      throw Error('mock outage')
    },
  })
  assert.equal(calls, 1)
  assert(
    await query(
      'select 1 from shop.outbox where recipient=$1 and attempts=1 and retry>now() and sent is null',
      b.email,
    ),
  )
  await clock(1800)
  await assert.rejects(
    expire({
      connect: async () => {
        throw Error('mock disconnect')
      },
    }),
    /mock disconnect/,
  )
  await stock(id, 0, 1, 0)
  await expire(pool)
  await stock(id, 1, 0, 0)
  assert.equal((await read(o)).state, 'Expired')
})

import { auth, random, makePassword } from '../shop/core.mjs'
test('Owner password rotation revokes sessions and hosted MFA and OTP gates use an isolated provider', async () => {
  const old = random(),
    next = random(),
    code = random().slice(0, 8),
    otp = String(Math.floor(100000 + Math.random() * 900000))
  const address = 'qa@example.com'
  const u = await query(
    'update shop.accounts set password=$1 where id=$2 returning email',
    await makePassword(old),
    owner.id,
  )
  const local = { local: true }
  async function sign(path, body, cfg, token) {
    return run(async (d) => {
      d.u = await identity(d, token)
      await auth(d, path, body, cfg)
      return d.cookie
    })
  }
  const session = await sign('owner', { email: u.email, password: old }, local)
  assert((await run((d) => identity(d, session))).admin)
  await sign('ownerChange', { password: old, next }, local, session)
  assert(!(await run((d) => identity(d, session))).admin)
  const fresh = await sign('owner', { email: u.email, password: next }, local)
  assert((await run((d) => identity(d, fresh))).admin)
  await sign('logout', {}, local, fresh)
  assert(!(await run((d) => identity(d, fresh))).admin)
  let verified = false,
    reset = false
  const success = { data: { session: {}, user: { id: owner.member_id, email_confirmed_at: new Date() } } }
  const mock = {
    signInWithPassword: async () => success,
    verifyOtp: async (b) => {
      assert.equal(b.type, 'recovery')
      assert(b.token === code)
      return success
    },
    updateUser: async (b) => {
      reset = b.password === next
      return {}
    },
    signOut: async () => {},
    mfa: {
      listFactors: async () => ({ data: { all: [], totp: [{ status: 'verified', id: 'fixture' }] } }),
      challengeAndVerify: async (b) => {
        verified = b.code === otp
        return { data: { access_token: verified } }
      },
    },
  }
  const hosted = { ownerProvider: mock, requireMfa: true }
  await assert.rejects(sign('owner', { email: u.email, password: next }, hosted), { status: 401 })
  await assert.rejects(sign('owner', { email: address, password: old }, hosted), { status: 401 })
  const full = await sign('owner', { email: address, password: old, otp }, hosted)
  assert(verified)
  assert((await run((d) => identity(d, full))).admin)
  await sign('ownerReset', { email: address, code, next, otp }, hosted)
  assert(reset)
  assert(!(await run((d) => identity(d, full))).admin)
})

test('Pre-upgrade pending evidence and unresolved corrections lose old review deadlines', async () => {
  await expire(pool)
  const result = await pool.query(
    "select payment from shop.orders where ref like 'LEGACY-%' and stock='held' and expires is null and state='Awaiting Payment Verification' order by ref",
  )
  assert.deepEqual(
    result.rows.map((x) => x.payment),
    ['Under Review', 'Under Review', 'Resubmission Requested'],
  )
})

test('Startup sweep releases overdue unpaid order without a customer request and proof signals a private-data-free refresh', async () => {
  const overdue = await reserve()
  const held = await reserve()
  await clock(120)
  await proof(held)
  assert(
    await query(
      "select 1 from shop.outbox where subject=$1 and recipient='alerts@example.test'",
      'Payment submitted · ' + held.ref,
    ),
  )
  await clock(1900)
  await restart()
  for (let i = 0; i < 80 && (await detail(overdue)).state !== 'Expired'; i++)
    await new Promise((resolve) => setTimeout(resolve, 50))
  await stock(overdue.variant, 1, 0, 0)
  await stock(held.variant, 0, 1, 0)
  const controller = new AbortController()
  const stop = setTimeout(() => controller.abort(), 6000)
  try {
    const stream = await fetch('http://127.0.0.1:5192/changes', { signal: controller.signal })
    const reader = stream.body.getReader()
    await reader.read()
    const o = await reserve()
    let msg = ''
    while (!msg.includes('data: refresh')) msg += Buffer.from((await reader.read()).value).toString()
    await proof(o)
    const event = Buffer.from((await reader.read()).value).toString()
    assert.match(event, /^(data: refresh\n\n)+$/)
    assert.equal((await detail(o)).payment, 'Under Review')
  } finally {
    clearTimeout(stop)
    controller.abort()
  }
})
test('Database unavailable gives generic failure and no success response', async () => {
  const { application } = await import('../shop/server.mjs')
  const { createServer } = await import('node:http')
  const app = createServer().listen(0, '127.0.0.1')
  try {
    await once(app, 'listening')
    const origin = 'http://127.0.0.1:' + app.address().port
    app.on(
      'request',
      application(
        {
          connect: async () => {
            throw Error('Synthetic confidential details')
          },
        },
        { origin, local: true },
      ),
    )
    const result = await fetch(origin + '/api/store/place', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Store': '1' },
      body: '{}',
    })
    assert.equal(result.status, 500)
    assert.deepEqual(await result.json(), { error: 'Unable to complete this operation. Try again shortly.' })
  } finally {
    app.close()
  }
})

test('One interrupted release rolls back only that order, hides overdue payment details and recovers on retry', async () => {
  const first = await reserve(),
    second = await reserve()
  await clock(1801)
  let interrupted = false
  const temporary = {
    async connect() {
      const c = await pool.connect()
      return {
        release: () => c.release(),
        query: (sql, args) => {
          if (sql.startsWith("update orders set state='Expired'") && args[0] === first.id) {
            interrupted = true
            throw new Error('mock single-order interruption')
          }
          return c.query(sql, args)
        },
      }
    },
  }
  await expire(temporary)
  assert(interrupted)
  await stock(first.variant, 0, 1, 0)
  const pending = await read(first)
  assert.equal(pending.payable, false)
  assert.equal(pending.method.instructions, undefined)
  await stock(second.variant, 1, 0, 0)
  assert.equal((await detail(second)).state, 'Expired')
  await expire(pool)
  await expire(pool)
  await stock(first.variant, 1, 0, 0)
  await stock(second.variant, 1, 0, 0)
})
