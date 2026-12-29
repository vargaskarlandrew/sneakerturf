import { admin, user, check, email, uuid, int, str, money, queue, url, audit } from './core.mjs'
import { conf } from './checkout.mjs'
const pages = [
  'about',
  'contact',
  'faq',
  'order',
  'payment',
  'shipping',
  'returns',
  'privacy',
  'terms',
  'authenticity',
  'size',
]
const photo = async (d, v, scope) => {
  if (!v) return ''
  if (scope === 'banner' && v === '/assets/christmas-2026.webp') return v
  check(
    /^\/media\/[a-f0-9-]{36}$/.test(v) &&
      (await d.one('select 1 from media where id=$1 and scope=$2', uuid(v.slice(7)), scope)),
    'Choose a valid uploaded image.',
  )
  return v
}
const pick = (v, choices) => {
  check(choices.includes(v), 'Choose a supported option.')
  return v
}
const when = (v) => {
  check(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v), 'Enter a Philippine date and time.')
  const stamp = new Date(v + ':00+08:00')
  check(Number.isFinite(stamp.getTime()))
  return stamp
}
export async function content(d, key, b) {
  if (key === 'request') {
    const details = {
      name: str(b.name, 150),
      colorway: str(b.colorway),
      size: str(b.size, 16),
      budget: money(b.budget),
      contact: str(b.contact, 254),
    }
    if (b.photo)
      check(
        await d.one(
          "select 1 from media where id=$1 and scope='request' and submitted_by=$2",
          uuid(b.photo),
          d.u.sid,
        ),
      )
    await d.rows('insert into requests(details,photo) values($1,$2)', details, b.photo || null)
    await queue(
      d,
      (await conf(d)).alerts,
      'New sneaker request',
      'Check your requests in the owner dashboard.',
      '/admin#Requests',
    )
    return { message: 'Request received. The team can contact you about availability.' }
  }
  if (key === 'restock') {
    const id = uuid(b.id),
      size = str(b.size, 16).toUpperCase()
    const a = await d.one(
      `select sum(i.quantity) n from public.inventory i join products p on p.id=i.shop_product where i.shop_product=$1 and upper(trim(size))=$2 and i.shop_online and not p.archived and price>0`,
      id,
      size,
    )
    check(a.n === '0', 'Choose a sold-out size.')
    await d.rows(
      'insert into restocks(product,size,email) values($1,$2,$3) on conflict do nothing',
      id,
      size,
      email(b.email),
    )
    return { message: 'Restock request saved for US ' + size + '.' }
  }
  if (key === 'review') {
    user(d.u)
    const id = uuid(b.id)
    check(
      await d.one(
        "select 1 from orders o join lines l on o.id=l.purchase where o.account=$1 and l.product=$2 and o.payment='Paid' and o.state in ('Delivered','Completed')",
        d.u.id,
        id,
      ),
      'Reviews require a delivered order for this pair.',
    )
    await d.rows(
      'insert into reviews(product,account,rating,body) values($1,$2,$3,$4) on conflict(product,account) do update set rating=excluded.rating,body=excluded.body,approved=false',
      id,
      d.u.id,
      int(b.rating, 5, 1),
      str(b.body, 1400),
    )
    return { message: 'Your review is pending moderation.' }
  }
  admin(d.u)
  if (key === 'moderate' || key === 'resolve' || key === 'toggle') {
    const query = {
      moderate: 'update reviews set approved=$2',
      resolve: 'update requests set done=$2',
      toggle: 'update offers set active=$2',
    }[key]
    await d.rows(query + ' where id=$1', uuid(b.id), !!b.enabled)
  } else if (key === 'offer') {
    const kind = pick(b.kind, ['Percent', 'Fixed', 'Shipping', 'Banner', 'Drop'])
    const amount = kind === 'Percent' ? int(b.amount, 100, 1) : kind === 'Fixed' ? money(b.amount) : 0
    check(kind !== 'Fixed' || amount > 0)
    const voucher = str(b.voucher, 40, false).toUpperCase() || null
    check(
      !voucher || (/^[A-Z0-9_-]+$/.test(voucher) && !['Banner', 'Drop'].includes(kind)),
      'Use letters, numbers, hyphen or underscore for discount codes.',
    )
    const from = when(b.starts),
      end = when(b.ends)
    check(end > from, 'End must be after start.')
    check(!b.max_uses || voucher, 'Set a voucher code to limit uses.')
    const p = [
      str(b.title, 100),
      kind,
      amount,
      money(b.minimum || 0),
      voucher,
      b.max_uses ? int(b.max_uses, 1000000, 1) : null,
      str(b.brand, 60, false) || null,
      b.product ? uuid(b.product) : null,
      await photo(d, b.image, 'banner'),
      from,
      end,
      !!b.active,
    ]
    if (b.id)
      await d.rows(
        'update offers set title=$1,kind=$2,amount=$3,minimum=$4,voucher=$5,max_uses=$6,brand=$7,product=$8,image=$9,starts=$10,ends=$11,active=$12 where id=$13',
        ...p,
        uuid(b.id),
      )
    else
      await d.rows(
        'insert into offers(title,kind,amount,minimum,voucher,max_uses,brand,product,image,starts,ends,active) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
        ...p,
      )
  } else {
    const s = (await d.one('select config from settings for update')).config
    if (key === 'homepage' || key === 'previewHome') {
      const h = {}
      for (const key of [
        'headline',
        'subtitle',
        'primary',
        'secondary',
        'announcement',
        'instagram',
        'messenger',
        'facebook',
        'contact',
        'address',
      ])
        h[key] = str(b[key], key === 'headline' ? 85 : 240, false)
      for (const k of ['instagram', 'messenger', 'facebook']) s[k] = url(h[k])
      for (const k of ['announcement', 'contact', 'address']) s[k] = h[k]
      for (const key of ['primaryLink', 'secondaryLink'])
        h[key] = pick(b[key], ['/shop', '/new-arrivals', '/sale', '/brands', '/request'])
      for (const key of ['desktop', 'mobile']) h[key] = await photo(d, b[key], 'banner')
      for (const key of ['starts', 'ends', 'noticeEnds']) h[key] = b[key] ? when(b[key]) : null
      check(!h.starts || !h.ends || h.ends > h.starts, 'End must follow start.')
      h.hero = b.hero ? uuid(b.hero) : ''
      for (const key of ['staff', 'featured', 'brands', 'order', 'hidden', 'reviews']) {
        check(Array.isArray(b[key]) && b[key].length <= 200)
        h[key] = [...new Set(b[key].map((x) => str(x, 75)))]
      }
      h.photos = {}
      for (const id of h.reviews) {
        check(await d.one('select 1 from reviews where approved and id=$1', uuid(id)), 'Only approved reviews.')
        if (b.photos?.[id]) h.photos[id] = await photo(d, b.photos[id], 'banner')
      }
      for (const k of ['faq', 'benefits']) {
        check(Array.isArray(b[k]) && b[k].length <= 18)
        h[k] = b[k].map((x) => [str(x[0], 120), str(x[1], 800, false)])
      }
      if (key === 'previewHome')
        return { ...h, instagram: s.instagram, messenger: s.messenger, facebook: s.facebook }
      s.homepage = h
    } else if (key === 'settings') {
      for (const k of ['instagram', 'facebook', 'messenger']) s[k] = url(b[k])
      for (const k of ['announcement', 'address', 'contact']) s[k] = str(b[k], 350, false)
      s.alerts = b.alerts ? email(b.alerts) : ''
      s.minutes = 30
      s.reviewMinutes = int(b.reviewMinutes, 10080, 15)
      s.threshold = int(b.threshold, 100)
      s.open = !!b.open
      check(
        !s.open || (s.payments.some((x) => x.active) && s.shipping.some((x) => x.active)),
        'Enable delivery and payment methods first.',
      )
    } else if (key === 'page') {
      s.pages[pick(b.key, pages)] = str(b.body, 18000, false)
    } else if (key === 'method') {
      const type = pick(b.type, ['GCash', 'Maya', 'Bank transfer', 'COD', 'Pickup'])
      const m = {
        type,
        fee: type === 'COD' ? money(b.fee || 0) : 0,
        account: str(b.account, 400, false),
        instructions: str(b.instructions, 2200, false),
        qr: await photo(d, b.qr, 'payment'),
        active: !!b.active,
      }
      check(
        !m.active || ['COD', 'Pickup'].includes(type) || (m.instructions && (m.account || m.qr)),
        'Provide instructions and merchant details or QR.',
      )
      s.payments = s.payments.filter((x) => x.type !== type).concat(m)
    } else if (key === 'shipping') {
      const type = pick(b.type, ['Metro Manila', 'Provincial', 'Same-day', 'Pickup'])
      const rule = {
        type,
        id: b.id ? str(b.id, 50) : crypto.randomUUID(),
        name: str(b.name, 100),
        active: !!b.active,
        region: str(b.region, 25, false),
        cities: str(b.cities, 1300, false),
        minimum: money(b.minimum),
        fee: type === 'Pickup' ? 0 : money(b.fee),
        instructions: str(b.instructions, 500, false),
      }
      check(type !== 'Same-day' || rule.cities, 'Specify serviced cities for same-day delivery.')
      s.shipping = s.shipping.filter((x) => x.id !== rule.id).concat(rule)
    } else check(false, 'Unknown action.', 404)
    await d.rows('update settings set config=$1', s)
  }
  await audit(d, 'Store · ' + key, b.id || b.key || b.type)
  return {}
}
