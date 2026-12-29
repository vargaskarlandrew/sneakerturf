import { check, str, uuid, admin, audit, queue, money } from './core.mjs'
import { conf, stock, cart } from './checkout.mjs'

const verifying = 'Awaiting Payment Verification'
const corrected = 'Resubmission Requested'
const offline = (o) => ['COD', 'Pickup'].includes(o.method.type)
function choices(o) {
  const options = {}
  if (o.state === 'Expired') return o.assistance && !o.resolved_at ? { resolve: 'Record assistance outcome' } : {}
  if (o.state === verifying) {
    if (o.payment === 'Under Review') {
      options.approve = 'Verify funds & approve'
      options.correct = 'Request New Payment Proof'
    }
    options.reject = 'Reject Payment and Cancel Order'
    return options
  }
  if (o.stock === 'released') return o.payment === 'Paid' ? { refund: 'Record completed refund' } : {}
  if (
    offline(o) &&
    o.payment === 'Unpaid' &&
    ['Ready for Pickup', 'Out for Delivery', 'Delivered'].includes(o.state)
  )
    options.approve = 'Confirm funds collected'
  const next = {
    Pending: 'Confirmed',
    Confirmed: 'Preparing',
    Preparing: o.delivery.type === 'Pickup' ? 'Ready for Pickup' : 'Shipped',
    'Ready for Pickup': 'Delivered',
    Shipped: 'Out for Delivery',
    'Out for Delivery': 'Delivered',
    Delivered: 'Completed',
  }[o.state]
  if (next && (next !== 'Completed' || o.payment === 'Paid')) options.advance = next
  if (['Shipped', 'Out for Delivery'].includes(o.state)) options.courier = 'Update tracking'
  if (['Shipped', 'Out for Delivery', 'Delivered', 'Completed'].includes(o.state))
    options.return = 'Inspected return & restock'
  else options.cancel = 'Cancel & release'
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
    reason,
    revision,
  } = o
  const items = await d.rows(
    `select l.title,l.sku,l.size,l.net,l.image${owner ? ',b.box_number,i.location' : ''}
   from lines l join public.inventory_boxes b on b.id=l.box join public.inventory i on i.id=l.variant where purchase=$1 order by l.id`,
    o.id,
  )
  const events = await d.rows('select label,at,reason from events where purchase=$1 order by id', o.id)
  const extra = owner
    ? {
        id: o.id,
        address: o.address,
        choices: choices(o),
        assistance: o.assistance,
        resolution: o.resolution,
        payments: await d.rows('select * from payments where purchase=$1 order by submitted desc', o.id),
      }
    : {}
  const { time } = await d.one('select business_time() time')
  const payable =
    o.stock === 'held' &&
    !offline(o) &&
    (payment === corrected || (payment === 'Awaiting Payment' && expires > time))
  return {
    ref,
    created,
    expires,
    revision,
    serverTime: time,
    method: payable
      ? method
      : { type: method.type, instructions: offline(o) && o.stock === 'held' ? method.instructions : undefined },
    subtotal,
    discount,
    fee: +fee - o.service_fee,
    service: +o.service_fee,
    total,
    payment,
    state,
    reason,
    delivery: delivery.name,
    instructions: o.stock !== 'released' ? delivery.instructions : undefined,
    helpRequested: !!o.assistance,
    resolved: !!o.resolved_at,
    courier,
    waybill,
    items,
    events,
    payable,
    ...extra,
  }
}
async function buyAgain(d, o) {
  check(o.state === 'Expired', 'Check your order first.')
  const lines = await d.rows(
    'select variant id,count(*)::int qty from lines where purchase=$1 group by variant',
    o.id,
  )
  for (const line of lines) await cart(d, 'change', line)
  return { message: 'Available pairs added to your bag. Review current prices.' }
}
export async function orders(d, action, b) {
  const publicAction = ['track', 'proof', 'help', 'again'].includes(action)
  if (!publicAction) admin(d.u)
  const read = action === 'track' || action === 'order'
  const o = await d.one(
    'select * from orders where ' +
      (publicAction ? 'tracking' : 'id') +
      '=$1' +
      (read ? ' for share' : ' for update'),
    publicAction ? str(b.token, 64) : uuid(b.id),
  )
  check(o, 'Order unavailable. Check your private link.', 404)
  if (read) return detail(d, o, !publicAction)
  if (action === 'again') return buyAgain(d, o)
  const settings = await conf(d)
  let label,
    reason = ''
  if (action === 'help') {
    check(o.state === 'Expired', 'Only expired orders can request late payment assistance.')
    if (o.assistance) return { message: 'Request already received.' }
    await d.rows(
      'update orders set assistance=$2,assistance_at=business_time() where id=$1',
      o.id,
      str(b.message, 500),
    )
    label = 'Payment assistance requested'
    await queue(
      d,
      settings.alerts,
      label + ' · ' + o.ref,
      'Review the claim. Stock has been released.',
      '/admin#Reservations',
    )
  } else if (action === 'proof') {
    const reference = str(b.reference, 100),
      proof = uuid(b.proof),
      submission = uuid(b.submission)
    if (
      await d.one(
        'select 1 from payments where purchase=$1 and (submission=$2 or proof=$3) and reference=$4',
        o.id,
        submission,
        proof,
        reference,
      )
    )
      return { message: 'Submission already received.' }
    check(
      o.stock === 'held' &&
        !offline(o) &&
        ['Awaiting Payment', corrected].includes(o.payment) &&
        o.revision === b.revision,
      'Payment status changed. Refresh your order.',
      409,
    )
    check(
      await d.one("select 1 from media where id=$1 and scope='proof' and purchase=$2", proof, o.id),
      'Attach the payment image for this order.',
    )
    // Linearization point under the order lock. The first accepted proof must precede the exact DB deadline.
    const submitted = await d.one(
      `with stamp as (select business_time() t)
     insert into payments(purchase,reference,proof,status,submission,submitted)
     select id,$2,$3,'Under Review',$4,t from orders cross join stamp where id=$1
     and ((payment='Awaiting Payment' and t<expires) or (payment='Resubmission Requested' and expires is null))
     returning id`,
      o.id,
      reference,
      proof,
      submission,
    )
    check(submitted, 'The payment window ended. Refresh for assistance.', 409)
    o.payment = 'Under Review'
    o.state = verifying
    o.expires = null
    o.reason = ''
    label = 'Payment proof submitted · Under Review'
    await queue(
      d,
      settings.alerts,
      'Payment submitted · ' + o.ref,
      'Verify actual funds before approval.',
      '/admin#Reservations',
    )
  } else {
    if (action === 'approve' && o.payment === 'Paid' && o.revision === b.revision + 1)
      return { message: 'Already paid.' }
    const possible = choices(o)
    check(
      Object.hasOwn(possible, action) &&
        b.state === o.state &&
        b.payment === o.payment &&
        o.revision === b.revision,
      'Order changed or action unavailable. Refresh the order.',
      409,
    )
    if (o.expires)
      check(
        await d.one('select 1 from orders where id=$1 and expires>business_time()', o.id),
        'Reservation expired. Refresh.',
        409,
      )
    if (['reject', 'return', 'cancel', 'refund'].includes(action))
      check(b.confirmed === true, 'Confirm the action first.')
    if (action === 'advance' || action === 'courier') {
      if (action === 'courier' || possible.advance === 'Shipped')
        await d.rows(
          'update orders set courier=$2,waybill=$3 where id=$1',
          o.id,
          str(b.courier, 80),
          str(b.waybill, 120),
        )
      if (action === 'advance') o.state = possible.advance
      if (o.state === 'Confirmed') o.expires = null
      label = action === 'courier' ? 'Tracking updated' : o.state
    } else if (action === 'cancel' || action === 'return') {
      if (action === 'return') check(b.inspected === true, 'Confirm all pairs are back and fit for resale.')
      await stock(d, o, 'released')
      o.state = label = action === 'cancel' ? 'Cancelled' : 'Returned'
      if (o.payment !== 'Paid') o.payment = 'Unpaid'
    } else if (action === 'resolve') {
      await d.rows(
        'update orders set resolution=$2,resolved_at=business_time() where id=$1',
        o.id,
        str(b.reason, 500),
      )
      label = 'Payment assistance reviewed · contact the store'
    } else if (action === 'refund') {
      await d.rows(
        `insert into payments(purchase,reference,status,reviewed_by,amount,reviewed_at) values($1,$2,'Refunded',$3,$4,business_time())`,
        o.id,
        'refund-' + str(b.reference, 100),
        d.u.id,
        o.total,
      )
      o.payment = label = 'Refunded'
    } else {
      if (action === 'approve') {
        check(money(b.amount) === +o.total, 'Enter the exact amount received in pesos.')
        if (offline(o))
          await d.rows(
            `insert into payments(purchase,reference,status,reviewed_by,amount,reviewed_at) values($1,$2,'Paid',$3,$4,business_time())`,
            o.id,
            'collection-' + o.ref,
            d.u.id,
            o.total,
          )
        await stock(d, o, 'sold')
        if (o.state === verifying) o.state = 'Confirmed'
        o.payment = label = 'Paid'
        o.reason = ''
      } else {
        o.reason = reason = str(b.reason, 500)
        if (action === 'correct') o.payment = label = corrected
        else {
          await stock(d, o, 'released')
          o.state = 'Cancelled'
          o.payment = 'Rejected'
          label = 'Rejected · Cancelled'
        }
      }
      if (!offline(o)) {
        const result = await d.one(
          `update payments set status=$2,reviewed_by=$3,reason=$4,amount=$5,reviewed_at=business_time()
          where id=(select id from payments where purchase=$1 and status in ('Under Review','Resubmission Requested','Rejected') order by (status='Under Review') desc,submitted desc limit 1) returning id`,
          o.id,
          o.payment,
          d.u.id,
          reason,
          action === 'approve' ? o.total : null,
        )
        check(result, 'Missing payment record. Review the order.', 409)
      }
    }
  }
  await d.rows(
    'update orders set payment=$2,state=$3,stock=$4,expires=$5,reason=$6,revision=revision+1,updated=business_time() where id=$1',
    o.id,
    o.payment,
    o.state,
    o.stock,
    o.expires,
    o.reason,
  )
  await d.rows(
    'insert into events(purchase,label,actor,reason,at) values($1,$2,$3,$4,business_time())',
    o.id,
    label,
    d.u.id,
    reason,
  )
  await audit(d, label, o.ref)
  await queue(
    d,
    o.address.email,
    label + ' · ' + o.ref,
    'Order status · ' +
      o.state +
      '. Payment · ' +
      o.payment +
      '. ' +
      reason +
      ' See your private order page for details.',
    '/track#' + o.tracking,
  )
  return { message: label }
}
