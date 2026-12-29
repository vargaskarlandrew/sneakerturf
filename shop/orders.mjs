import { check, str, uuid, admin, audit, queue } from './core.mjs'
import { conf, stock } from './checkout.mjs'
const reviewable = ['Payment Submitted', 'Under Review']
function transitions(o) {
  const pickup = o.delivery.type === 'Pickup'
  return {
    Pending: 'Confirmed',
    Confirmed: 'Preparing',
    Preparing: pickup ? 'Ready for Pickup' : 'Shipped',
    'Ready for Pickup': 'Delivered',
    Shipped: 'Out for Delivery',
    'Out for Delivery': 'Delivered',
    Delivered: 'Completed',
  }[o.state]
}
function choices(o) {
  const offline = ['COD', 'Pickup'].includes(o.method.type),
    options = {}
  if (o.stock !== 'released') {
    if (o.payment === 'Payment Submitted') options.review = 'Start review'
    if (reviewable.includes(o.payment)) {
      options.approve = 'Verify funds & approve'
      options.reject = 'Reject payment'
    }
    if (offline && o.payment !== 'Paid' && ['Ready for Pickup', 'Out for Delivery', 'Delivered'].includes(o.state))
      options.approve = 'Confirm funds collected'
    const next = transitions(o)
    if (next && (next !== 'Completed' || o.payment === 'Paid')) options.advance = next
    if (['Shipped', 'Out for Delivery'].includes(o.state)) options.courier = 'Update tracking'
    if (['Shipped', 'Out for Delivery', 'Delivered', 'Completed'].includes(o.state))
      options.return = 'Return & restock'
    else options.cancel = 'Cancel & release'
  } else if (o.payment === 'Paid' || reviewable.includes(o.payment)) options.refund = 'Record completed refund'
  return options
}
async function detail(d, o, owner) {
  const {
    ref,
    created,
    expires,
    method,
    subtotal,
    discount,
    fee,
    total,
    payment,
    state,
    delivery,
    courier,
    waybill,
  } = o
  const items = await d.rows(
    `select l.title,l.sku,l.size,l.net,l.image${owner ? ',b.box_number,i.location' : ''} from lines l join public.inventory_boxes b on b.id=l.box join public.inventory i on i.id=l.variant where purchase=$1 order by l.id`,
    o.id,
  )
  const events = await d.rows('select label,at from events where purchase=$1 order by id', o.id)
  const extra = owner
    ? {
        id: o.id,
        address: o.address,
        choices: choices(o),
        payments: await d.rows('select * from payments where purchase=$1 order by submitted desc', o.id),
      }
    : {}
  const payable =
    o.stock === 'held' &&
    o.expires &&
    ['Awaiting Payment', 'Rejected'].includes(payment) &&
    !['COD', 'Pickup'].includes(method.type)
  return {
    ref,
    created,
    expires,
    method: payable ? method : { type: method.type },
    subtotal,
    discount,
    fee,
    total,
    payment,
    state,
    delivery: delivery.name,
    courier,
    waybill,
    items,
    events,
    payable: !!payable,
    ...extra,
  }
}
export async function orders(d, action, b) {
  const publicAction = ['track', 'proof'].includes(action)
  if (!publicAction) admin(d.u)
  const read = action === 'track' || action === 'order'
  const o = await d.one(
    'select * from orders where ' + (publicAction ? 'tracking' : 'id') + '=$1' + (read ? '' : ' for update'),
    publicAction ? str(b.token, 64) : uuid(b.id),
  )
  check(o, 'Order unavailable. Check your private link.', 404)
  if (read) return detail(d, o, !publicAction)
  const settings = await conf(d)
  let label
  if (action === 'proof') {
    check(
      o.stock === 'held' &&
        o.expires &&
        (await d.one('select 1 where $1::timestamptz>clock_timestamp()', o.expires)) &&
        ['Awaiting Payment', 'Rejected'].includes(o.payment) &&
        !['COD', 'Pickup'].includes(o.method.type),
      'This payment is no longer open.',
      409,
    )
    const proof = uuid(b.proof)
    check(
      await d.one("select 1 from media where id=$1 and scope='proof' and purchase=$2", proof, o.id),
      'Attach the payment image for this order.',
    )
    await d.rows(
      "insert into payments(purchase,reference,proof,status) values($1,$2,$3,'Payment Submitted')",
      o.id,
      str(b.reference, 100),
      proof,
    )
    o.payment = label = 'Payment Submitted'
    await d.rows(
      "update orders set expires=now()+$2*interval '1 minute' where id=$1",
      o.id,
      settings.reviewMinutes,
    )
    await queue(
      d,
      settings.alerts,
      'Payment submitted · ' + o.ref,
      'Check funds in the merchant account before approving.',
      '/admin#Orders',
    )
  } else {
    const possible = choices(o)
    check(
      Object.hasOwn(possible, action) && b.state === o.state && b.payment === o.payment,
      'Order changed or action unavailable. Refresh the order.',
      409,
    )
    if (action === 'advance' || action === 'courier') {
      if (action === 'courier' || possible.advance === 'Shipped') {
        await d.rows(
          'update orders set courier=$2,waybill=$3 where id=$1',
          o.id,
          str(b.courier, 80),
          str(b.waybill, 120),
        )
      }
      if (action === 'advance') o.state = possible.advance
      if (o.state === 'Confirmed') await d.rows('update orders set expires=null where id=$1', o.id)
      label = action === 'courier' ? 'Tracking updated' : o.state
    } else if (action === 'cancel' || action === 'return') {
      await stock(d, o, 'released')
      o.state = label = action === 'cancel' ? 'Cancelled' : 'Returned'
    } else {
      const next = { approve: 'Paid', reject: 'Rejected', review: 'Under Review', refund: 'Refunded' }[action]
      if (action === 'approve') {
        await stock(d, o, 'sold')
        if (o.state === 'Awaiting Payment') o.state = 'Confirmed'
        if (!reviewable.includes(o.payment))
          await d.rows(
            "insert into payments(purchase,reference,status,reviewed_by) values($1,$2,'Paid',$3)",
            o.id,
            'collection-' + o.ref,
            d.u.id,
          )
      }
      if (action === 'reject')
        await d.rows("update orders set expires=now()+$2*interval '1 minute' where id=$1", o.id, settings.minutes)
      if (action === 'refund')
        await d.rows(
          "insert into payments(purchase,reference,status,reviewed_by) values($1,$2,'Refunded',$3)",
          o.id,
          'refund-' + str(b.reference, 100),
          d.u.id,
        )
      await d.rows(
        "update payments set status=$2,reviewed_by=$3 where purchase=$1 and status in ('Under Review','Payment Submitted')",
        o.id,
        next,
        d.u.id,
      )
      o.payment = label = next
    }
  }
  await d.rows('update orders set payment=$2,state=$3,updated=now() where id=$1', o.id, o.payment, o.state)
  await d.rows('insert into events(purchase,label) values($1,$2)', o.id, label)
  await audit(d, label, o.ref)
  await queue(
    d,
    o.address.email,
    label + ' · ' + o.ref,
    'Order status · ' + o.state + '. Payment · ' + o.payment + '. See the private order page for details.',
    '/track#' + o.tracking,
  )
  return { message: label }
}
