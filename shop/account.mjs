import { user, check, uuid, str, queue, tx } from './core.mjs'
import { address, cart } from './checkout.mjs'
export async function account(d, path, b) {
  user(d.u)
  const id = d.u.id
  const addresses = () => d.rows('select id,details from addresses where account=$1', id)
  if (path === 'addresses') return addresses()
  if (path === 'profile')
    return {
      addresses: await addresses(),
      orders: await d.rows(
        'select ref,state,payment,total,tracking,created from orders where account=$1 order by created desc',
        id,
      ),
    }
  if (path === 'name') return d.one('update accounts set name=$2 where id=$1 returning name', id, str(b.name, 100))
  if (path === 'save') {
    const a = address(b)
    if (b.id)
      check(
        await d.one('update addresses set details=$3 where id=$1 and account=$2 returning id', uuid(b.id), id, a),
        'Missing address.',
        404,
      )
    else await d.rows('insert into addresses(account,details) values($1,$2)', id, a)
    return {}
  }
  if (path === 'remove') {
    await d.rows('delete from addresses where account=$1 and id=$2', id, uuid(b.id))
    return {}
  }
  if (path === 'reorder') {
    const items = await d.rows(
      'select variant id,count(*)::int qty from orders o join lines l on l.purchase=o.id where o.account=$1 and o.ref=$2 group by variant',
      id,
      str(b.ref),
    )
    check(items.length, 'Order unavailable.', 404)
    for (const item of items) await cart(d, 'change', { ...item, add: true })
    return {}
  }
  check(false, 'Unknown action.', 404)
}
export async function reminders(d) {
  const subs =
    await d.rows(`select r.*,p.title from restocks r join products p on p.id=r.product where not p.archived and r.notified is null
 and exists(select 1 from public.inventory i where i.shop_product=p.id and upper(trim(i.size))=r.size and i.quantity>0 and i.shop_online and i.price>0)
 limit 50 for update of r skip locked`)
  for (const r of subs) {
    await queue(
      d,
      r.email,
      'Back in stock · US ' + r.size,
      r.title + ' is available again. Stock may change.',
      '/?q=' + encodeURIComponent(r.title) + '#shop',
    )
    await d.rows('update restocks set notified=now() where id=$1', r.id)
  }
}
const safe = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export async function notify(pool, config) {
  await tx(pool, async (d) => {
    await reminders(d)
    for (const table of ['sessions', 'challenges', 'limits'])
      await d.rows('delete from ' + table + ' where expires<now()')
    await d.rows(
      `delete from carts where guest is not null and updated<now()-interval '91 days' and not exists(select 1 from orders where cart=carts.id)`,
    )
    await d.rows(
      `delete from media m where scope in ('proof','request') and created<now()-interval '24 hours' and not exists(select 1 from payments where proof=m.id) and not exists(select 1 from requests where photo=m.id)`,
    )
    await d.rows(
      "delete from outbox where link like '/activate#%' and created<now()-interval '30 minutes' or sent<now()-interval '7 days'",
    )
  })
  if (!config.mail || config.local) return
  for (let i = 0; i < 8; i++) {
    const job = await tx(pool, (d) =>
      d.one(`update outbox set attempts=attempts+1,retry=now()+interval '1 minute'*power(2,attempts)
   where id=(select id from outbox where sent is null and attempts<8 and retry<=now() order by created limit 1 for update skip locked) returning *`),
    )
    if (!job) return
    const target = config.origin + job.link
    const html = `<div style="max-width:560px;font:16px/1.55 Arial;color:#123b29"><h2>SNEAKER TURF PH</h2><h1>${safe(job.subject)}</h1><p>${safe(job.body)}</p><a style="display:inline-block;background:#123b29;color:white;padding:12px 20px" href="${safe(target)}">View details →</a><p>Keep this link private.</p></div>`
    try {
      const r = await (config.sendMail || fetch)('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + config.mail.key,
          'Idempotency-Key': job.id,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.mail.from,
          to: [job.recipient],
          subject: job.subject,
          text: job.body + '\n' + target,
          html,
        }),
        signal: AbortSignal.timeout(7000),
      })
      if (!r.ok) {
        console.warn('Mail provider returned', r.status)
        return
      }
      await tx(pool, (d) => d.rows("update outbox set sent=now(),link='' where id=$1", job.id))
    } catch {
      console.warn('Email delivery pending retry.')
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 600))
  }
}
