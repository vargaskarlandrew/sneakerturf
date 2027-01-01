import { metadata } from './seo.mjs'
import { check, hash, cartId, uuid } from './core.mjs'
import { cart, checkout, listing, expire } from './checkout.mjs'
import { content } from './content.mjs'
import { account, notify } from './account.mjs'
export async function maintain(pool, config) {
  await expire(pool)
  if (config) await notify(pool, config)
}
import { orders } from './orders.mjs'
export async function dispatch(d, area, action, b, config) {
  if (area === 'content') return content(d, action, b)
  if (area === 'account') return account(d, action, b)
  if (area === 'orders') return orders(d, action, b)
  if (area === 'store') {
    if (action === 'catalog') {
      const data = { ...(await listing(d)), manualCheckout: config.manualCheckout === true }
      const revision = hash(JSON.stringify(data))
      if (b.revision === revision) return { revision }
      return {
        ...data,
        revision,
        ...(await cart(d, 'read', b)),
        local: config.local,
        me: d.u.id ? { name: d.u.name, admin: d.u.admin, email: d.u.admin ? undefined : d.u.email } : null,
      }
    }
    if (action === 'receipt')
      return (
        (await d.one(
          'select tracking from orders where cart=$1 and request_id=$2',
          await cartId(d),
          uuid(b.request),
        )) || {}
      )
    if (['change', 'wish'].includes(action)) return cart(d, action, b)
    if (['quote', 'place'].includes(action)) {
      check(
        config.manualCheckout === true,
        'Online checkout is disabled. Message Sneaker Turf on Instagram to order.',
        403,
      )
      return checkout(d, b, action === 'place')
    }
  }
  if (area === 'store' && action === 'session')
    return {
      id: d.u.id,
      name: d.u.name,
      email: d.u.admin ? undefined : d.u.email,
      admin: d.u.admin,
      local: !!config.local,
    }
  check(false, 'Unknown action', 404)
}
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
export async function page(pool, config, req, res) {
  const owner = ['/admin', '/admin/login'].includes(req.path)
  const head = await metadata(pool, config, req, res)
  if (res.headersSent) return
  res.type('html')
    .send(`<!doctype html><html lang="en-PH"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${head}
 ${owner ? '' : '<script src="/ui/theme.js"></script>'}
 <link rel="icon" href="/logo.png"><link rel="stylesheet" href="/catalog.css"><link rel="stylesheet" href="/ui/shop.css"><link rel="stylesheet" href="/ui/landing.css"></head>
 <body data-checkout="${config.manualCheckout ? 'manual' : 'instagram'}" class="${owner ? 'owner' : ''}${config.staging ? ' trial' : ''}">${config.staging ? '<div class="testbar"><strong>TEST MODE</strong><span>STAGING WEBSITE — TEST ORDERS ONLY. NO REAL PAYMENTS.</span><form action="/exit-test" method="post"><button>Exit test</button></form></div>' : ''}<main id="app"><div role="status" class="loading">Loading Sneaker Turf…</div></main><dialog id="panel"></dialog><div id="toast" role="status" hidden></div>
 <script type="module" src="/ui/${owner ? 'admin' : 'shop'}.js"></script></body></html>`)
}
