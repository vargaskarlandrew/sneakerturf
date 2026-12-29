import { check, str, uuid, email, int, random, cartId, cents, actor, queue, audit, tx } from './core.mjs'
import { products } from './admin.mjs'
export const conf = async (d) => (await d.one('select config from settings')).config
export const promos = (d) =>
  d.rows(`select id,title,kind,amount,minimum,brand,product,image,starts,ends from offers
 where active and voucher is null and ((starts<=now() and ends>now() and kind<>'Drop') or (kind='Drop' and starts>now())) order by starts desc`)
const applies = (p, v) => (!p.product || p.product === v.shop_product) && (!p.brand || p.brand === v.brand)
const off = (p, base) =>
  Math.min(base, p.kind === 'Percent' ? Math.round((base * p.amount) / 100) : p.kind === 'Fixed' ? p.amount : 0)
function unit(v, sales) {
  const before = cents(v.price)
  return before - Math.max(0, ...sales.filter((p) => !p.minimum && applies(p, v)).map((p) => off(p, before)))
}
const deliveryOption = ({ id, name, type, fee, minimum }) => ({
  id,
  name,
  type,
  fee: type === 'Pickup' ? 0 : fee,
  minimum,
})
export async function listing(d) {
  const inventory = await products(d),
    offers = await promos(d),
    settings = await conf(d)
  for (const p of inventory) {
    for (const v of p.variants) {
      v.net = unit({ ...v, brand: p.brand }, offers)
      if (v.price <= 0) v.quantity = 0
    }
    p.reviews = []
  }
  const map = new Map(inventory.map((p) => [p.id, p]))
  for (const p of inventory) p.sold = 0
  for (const r of await d.rows(
    "select product,count(*)::int qty from lines l join orders o on l.purchase=o.id where o.state='Completed' and o.payment='Paid' and o.stock='sold' group by product",
  )) {
    const p = map.get(r.product)
    if (p) p.sold = r.qty
  }
  for (const r of await d.rows(
    "select id,product,rating,body,created from reviews r where approved and exists(select 1 from lines l join orders o on o.id=l.purchase where o.account=r.account and l.product=r.product and o.state in ('Delivered','Completed') and o.payment='Paid') order by created desc",
  ))
    map.get(r.product)?.reviews.push(r)
  const {
    open,
    announcement,
    instagram,
    facebook,
    messenger,
    address,
    contact,
    pages,
    threshold,
    shipping,
    payments,
  } = settings
  return {
    inventory,
    offers,
    settings: {
      homepage: {
        ...settings.homepage,
        active:
          (!settings.homepage?.starts || Date.parse(settings.homepage.starts) <= Date.now()) &&
          (!settings.homepage?.ends || Date.parse(settings.homepage.ends) > Date.now()),
      },
      open,
      announcement:
        settings.homepage?.noticeEnds && Date.parse(settings.homepage.noticeEnds) <= Date.now()
          ? ''
          : announcement,
      instagram,
      facebook,
      messenger,
      address,
      contact,
      pages,
      threshold,
      shipping: shipping.filter((x) => x.active).map(deliveryOption),
      payments: payments.filter((x) => x.active).map(({ type }) => type),
    },
  }
}
export async function cart(d, action, b) {
  const id = await cartId(d)
  if (action === 'wish') {
    const key = uuid(b.id)
    if (b.remove) await d.rows('delete from wishlist where cart=$1 and product=$2', id, key)
    else await d.rows('insert into wishlist values($1,$2) on conflict do nothing', id, key)
  }
  if (action === 'change') {
    const key = uuid(b.id),
      qty = int(b.qty, 50)
    if (!qty) await d.rows('delete from cart_items where cart=$1 and variant=$2', id, key)
    else {
      if (b.from && b.from !== key) {
        const ok = await d.one(
          `delete from cart_items old using public.inventory a,public.inventory n where old.cart=$1 and old.variant=$2 and a.id=old.variant and n.id=$3 and n.shop_product=a.shop_product returning old.qty`,
          id,
          uuid(b.from),
          key,
        )
        check(ok, 'Cart changed. Refresh and try again.')
      }
      const v = await d.one(
        'select i.quantity from public.inventory i join products p on p.id=i.shop_product where i.id=$1 and shop_online and not archived and price>0',
        key,
      )
      const prev = await d.one('select qty from cart_items where cart=$1 and variant=$2', id, key)
      const desired = qty + (b.add || (b.from && b.from !== key) ? prev?.qty || 0 : 0)
      check(v && desired <= Math.min(v.quantity, 50), 'Not enough pairs in stock. Please check the quantity.', 409)
      await d.rows(
        'insert into cart_items values($1,$2,$3) on conflict(cart,variant) do update set qty=excluded.qty',
        id,
        key,
        desired,
      )
    }
  }
  return {
    items: await d.rows('select variant,qty from cart_items where cart=$1 order by variant', id),
    saved: (await d.rows('select product from wishlist where cart=$1', id)).map((x) => x.product),
  }
}
export function address(b) {
  const a = {}
  for (const key of [
    'name',
    'mobile',
    'street',
    'barangay',
    'city',
    'province',
    'region',
    'postal',
    'instructions',
  ])
    a[key] = str(b[key], key === 'instructions' ? 500 : 140, key !== 'instructions')
  check(
    [
      'NCR',
      'CAR',
      'I',
      'II',
      'III',
      'IV-A',
      'MIMAROPA',
      'V',
      'VI',
      'VII',
      'VIII',
      'IX',
      'X',
      'XI',
      'XII',
      'XIII',
      'BARMM',
      'NIR',
    ].includes(a.region),
    'Select a Philippine region.',
  )
  a.mobile = a.mobile.replace(/[ ()-]/g, '')
  check(/^(09|\+639)\d{9}$/.test(a.mobile), 'Use a Philippine mobile number.')
  check(/^\d{4}$/.test(a.postal), 'Use a 4-digit postal code.')
  a.email = email(b.email)
  return a
}
function methods(config, b, total) {
  const normalize = (s) =>
    String(s || '')
      .trim()
      .toLowerCase()
  const ncr = normalize(b.region) === 'ncr'
  return config.shipping.filter(
    (x) =>
      x.active &&
      x.minimum <= total &&
      (!x.region || normalize(x.region) === normalize(b.region)) &&
      (!x.cities || x.cities.split(',').map(normalize).includes(normalize(b.city))) &&
      (x.type === 'Pickup' ||
        (['Same-day', 'Provincial', 'Metro Manila'].includes(x.type) &&
          b.region &&
          (x.type === 'Same-day' || (x.type === 'Metro Manila') === ncr))),
  )
}
export const allowed = (config, ship) =>
  config.payments.filter(
    (m) =>
      m.active && (m.type === 'Pickup' ? ship?.type === 'Pickup' : m.type !== 'COD' || ship?.type !== 'Pickup'),
  )
export async function checkout(d, b, place = false) {
  const cart = await cartId(d)
  if (place) {
    check(!d.u.admin, 'Use a customer account for checkout.')
    const previous = await d.one('select ref,tracking,cart from orders where request_id=$1', uuid(b.request))
    if (previous) {
      check(previous.cart === cart, 'Order unavailable.', 403)
      return { ref: previous.ref, tracking: previous.tracking }
    }
  }
  const settings = (await d.one('select config from settings for share')).config
  if (place) {
    const contact = address(b)
    await d.one('select pg_advisory_xact_lock(hashtextextended($1,0))', contact.email)
    const active = await d.one(
      "select count(*)::int n from orders where stock='held' and (cart=$1 or address->>'email'=$2) and state in ('Awaiting Payment','Pending')",
      cart,
      contact.email,
    )
    check(active.n < 3, 'Please complete an existing reservation before starting another.', 429)
  }
  const offers = await promos(d)
  let code
  if (b.voucher) {
    code = await d.one(
      `select * from offers where active and voucher=$1 and starts<=now() and ends>now() for update`,
      str(b.voucher, 40).toUpperCase(),
    )
    check(code, 'Voucher is unavailable.')
    if (code.max_uses) {
      const used = await d.one("select count(*) n from orders where voucher=$1 and stock<>'released'", code.id)
      check(+used.n < code.max_uses, 'Voucher limit reached.')
    }
  }
  const rows = await d.rows(
    `select c.qty,i.id,i.sku,i.size,i.price,i.cost,i.shop_product,i.quantity,i.shop_online,p.archived,p.title,p.brand,
 coalesce((select url from photos where product=p.id order by position limit 1),i.image_url) image
 from cart_items c join public.inventory i on i.id=c.variant join products p on p.id=i.shop_product where cart=$1 order by i.id for update of i for share of p`,
    cart,
  )
  check(rows.length, 'Your bag is empty.')
  const units = []
  for (const v of rows) {
    check(
      !v.archived && v.shop_online && v.price > 0 && v.quantity >= v.qty,
      'Stock changed for ' + v.title + ' US ' + v.size + '. Update your bag.',
      409,
    )
    for (let i = 0; i < v.qty; i++) units.push({ ...v, original: cents(v.price), net: unit(v, offers) })
  }
  check(units.length <= 50, 'Please contact the shop for orders above 50 pairs.')
  const sum = (items, k) => items.reduce((a, x) => a + x[k], 0)
  const subtotal = sum(units, 'original')
  for (const p of offers.filter((x) => x.minimum > 0 && x.minimum <= subtotal)) {
    for (const u of units) if (applies(p, u)) u.net = Math.min(u.net, u.original - off(p, u.original))
  }
  const promo = subtotal - sum(units, 'net')
  const eligible = code ? units.filter((x) => applies(code, x)) : []
  const eligibleBase = sum(eligible, 'net')
  if (code)
    check(eligible.length && eligibleBase >= code.minimum, 'This bag does not meet the voucher conditions.')
  let voucher = code ? off(code, eligibleBase) : 0
  let remaining = voucher,
    base = eligibleBase
  for (const x of eligible) {
    const share = base
      ? Number((BigInt(remaining) * BigInt(x.net) + BigInt(Math.floor(base / 2))) / BigInt(base))
      : 0
    base -= x.net
    remaining -= share
    x.net -= share
  }
  const discount = promo + voucher
  const options = methods(settings, b, subtotal - discount)
  const ship = options.find((x) => x.id === b.shipping)
  const free =
    code?.kind === 'Shipping' ||
    offers.some(
      (p) => p.kind === 'Shipping' && subtotal - discount >= p.minimum && units.some((v) => applies(p, v)),
    )
  const payments = allowed(settings, ship)
  const method = payments.find((m) => m.type === b.payment)
  const service = method?.type === 'COD' ? method.fee || 0 : 0
  const fee = free || ship?.type === 'Pickup' ? 0 : ship?.fee || 0
  const total = subtotal - discount + fee + service
  const quote = {
    subtotal,
    promo,
    voucher,
    discount,
    fee,
    service,
    total,
    free,
    options: options.map(deliveryOption),
    payments: payments.map((m) => m.type),
    lines: rows.map((r) => ({
      id: r.id,
      qty: r.qty,
      title: r.title,
      size: r.size,
      sku: r.sku,
      price: cents(r.price),
      total: sum(
        units.filter((v) => v.id === r.id),
        'net',
      ),
    })),
  }
  if (!place) return quote
  check(total > 0, 'Contact support for a zero-value order.')
  check(settings.open, 'Checkout is currently closed.')
  const contact = address(b)
  check(ship && method, 'Choose an available delivery and payment method.')
  check(
    b.total === total && JSON.stringify(b.lines) === JSON.stringify(quote.lines),
    'Your quote changed. Review it before ordering.',
    409,
  )
  const state = ['COD', 'Pickup'].includes(method.type) ? 'Pending' : 'Awaiting Payment'
  const ref = 'ST-' + random().slice(0, 12).toUpperCase(),
    tracking = random()
  const { id } = await d.one(
    `insert into orders(ref,tracking,request_id,cart,account,address,delivery,method,subtotal,discount,fee,total,voucher,state,payment,stock,created,expires,service_fee)
 select $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,case when $14='Pending' then 'Unpaid' else 'Awaiting Payment' end,'held',t,t+$15*interval '1 minute',$16 from (select business_time() t) as stamp returning id`,
    ref,
    tracking,
    b.request,
    cart,
    d.u.id,
    contact,
    ship,
    method,
    subtotal,
    discount,
    fee + service,
    total,
    code?.id,
    state,
    state === 'Pending' ? settings.reviewMinutes : 30,
    service,
  )
  await actor(d, 'Reserved ' + ref)
  for (const v of rows) {
    const boxes = await d.rows(
      `select id from public.inventory_boxes where inventory_id=$1 and sale_id is null and retired_at is null order by box_number limit $2 for update`,
      v.id,
      v.qty,
    )
    check(boxes.length === v.qty, 'Check stock again.', 409)
    await d.rows(
      'update public.inventory_boxes set retired_at=now(),shop_held=true where id=any($1::uuid[])',
      boxes.map((x) => x.id),
    )
    await d.rows(
      'update public.inventory set quantity=quantity-$2,updated_at=clock_timestamp() where id=$1',
      v.id,
      v.qty,
    )
    for (const u of units.filter((x) => x.id === v.id)) {
      await d.rows(
        `insert into lines(purchase,variant,product,box,title,sku,size,image,price,net,cost)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        id,
        v.id,
        v.shop_product,
        boxes.pop().id,
        v.title,
        v.sku,
        v.size,
        v.image,
        u.original,
        u.net,
        cents(v.cost),
      )
    }
  }
  await d.rows('delete from cart_items where cart=$1', cart)
  await d.rows('insert into events(purchase,label) values($1,$2)', id, state)
  await queue(
    d,
    contact.email,
    'Order received · ' + ref,
    'Thank you for your order. Check your reservation deadline and next steps on the private tracking page.',
    '/track#' + tracking,
  )
  await queue(d, settings.alerts, 'New order · ' + ref, 'Review the order and reserved boxes.', '/admin#Orders')
  await audit(d, 'Reserved', ref)
  return { ref, tracking }
}
export async function stock(d, o, next) {
  if (o.stock === next) return
  check(o.stock !== 'released' && (next === 'released' || next === 'sold'), 'Already released.', 409)
  await actor(d, (next === 'released' ? 'Released ' : 'Sold ') + o.ref)
  const items = await d.rows('select * from lines where purchase=$1 order by variant,id', o.id)
  for (const l of items) {
    await d.one('select id from public.inventory where id=$1 for update', l.variant)
    if (next === 'released') {
      if (l.sale) await d.rows('update public.sales set voided_at=now() where id=$1', l.sale)
      check(
        await d.one(
          'update public.inventory_boxes set retired_at=null,sale_id=null,shop_held=false where id=$1 and sale_id is not distinct from $2 and (shop_held or sale_id is not null) returning id',
          l.box,
          l.sale,
        ),
        'Stock needs reconciliation.',
        409,
      )
      await d.rows(
        'update public.inventory set quantity=quantity+1,updated_at=clock_timestamp() where id=$1',
        l.variant,
      )
    } else {
      const { id } = await d.one(
        `insert into public.sales(inventory_id,model,size,quantity,unit_price,unit_cost,channel,created_by)
    values($1,$2,$3,1,$4,$5,'Web',$6) returning id`,
        l.variant,
        l.title,
        l.size,
        l.net / 100,
        l.cost / 100,
        d.u.member_id,
      )
      check(
        await d.one(
          'update public.inventory_boxes set sale_id=$1,retired_at=null,shop_held=false where id=$2 and shop_held and retired_at is not null and sale_id is null returning id',
          id,
          l.box,
        ),
        'Check reserved box.',
      )
      await d.rows('update lines set sale=$1 where id=$2', id, l.id)
    }
  }
  o.stock = next
  o.expires = null
}
export async function expire(pool) {
  await tx(pool, async (d) => {
    const expired = await d.rows(
      "select * from orders where stock='held' and expires<=business_time() and ((state='Awaiting Payment' and payment='Awaiting Payment') or (state='Pending' and payment='Unpaid')) and not exists(select 1 from payments where purchase=orders.id) order by expires limit 40 for update skip locked",
    )
    for (const o of expired) {
      // A reconciliation error must not roll back other orders in this batch.
      await d.rows('savepoint expire_order')
      try {
        await stock(d, o, 'released')
        await d.rows(
          "update orders set state='Expired',payment='Unpaid',stock='released',expires=null,revision=revision+1,updated=business_time() where id=$1",
          o.id,
        )
        await d.rows("insert into events(purchase,label) values($1,'Expired · released without payment')", o.id)
        await queue(
          d,
          o.address.email,
          'Reservation expired · ' + o.ref,
          'This order was cancelled. If you transferred funds, contact us with your reference.',
          '/track#' + o.tracking,
        )

        await audit(d, 'Expired', o.ref)
      } catch (err) {
        await d.rows('rollback to savepoint expire_order')
        console.error('Reservation release pending reconciliation', o.ref, err.code || err.name)
      }
      await d.rows('release savepoint expire_order')
    }
  })
}
