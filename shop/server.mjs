import { thumbs } from './images.mjs'
import { live } from './live.mjs'
import express from 'express'
import helmet from 'helmet'
import sharp from 'sharp'
import pg from 'pg'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tx, identity, auth, limit, admin, check, audit, uuid } from './core.mjs'
import { adminActions } from './admin.mjs'
import { dispatch, page, maintain } from './store.mjs'

export function application(pool, config) {
  config = { ...config, manualCheckout: config.manualCheckout ?? process.env.STORE_MANUAL_CHECKOUT === 'true' }
  const app = express()
  const { origin, local } = config
  app.disable('x-powered-by')
  if (config.proxy) app.set('trust proxy', config.proxy)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          imgSrc: config.staging ? ["'self'", 'data:'] : ["'self'", 'https:', 'data:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          frameSrc: [
            (req) =>
              ['/', '/warehouse'].includes(req.url?.split('?')[0])
                ? 'https://www.google.com/maps/embed'
                : "'none'",
          ],
          upgradeInsecureRequests: local ? null : [],
        },
      },
      referrerPolicy: { policy: config.staging ? 'same-origin' : 'no-referrer' },
      strictTransportSecurity: !local,
    }),
  )
  app.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    if (req.headers.host !== new URL(origin).host || (!local && !req.secure)) {
      if (!local && req.method === 'GET') return res.redirect(308, origin + req.originalUrl)
      return res.sendStatus(400)
    }
    next()
  })
  if (config.stream) app.get('/changes', config.stream.connect)
  else app.get('/changes', (req, res) => res.sendStatus(204))
  thumbs(app, pool, config)
  app.use(
    '/assets',
    express.static('catalog/assets', {
      maxAge: '7d',
      index: false,
      setHeaders: (res) => res.set('Cache-Control', 'public, max-age=604800'),
    }),
  )
  for (const f of ['logo.png', 'catalog.css']) app.get('/' + f, (req, res) => res.sendFile(resolve('catalog', f)))
  app.use(
    '/ui',
    express.static('shop/web', {
      index: false,
      setHeaders: (res) => res.set('Cache-Control', 'public, no-cache'),
    }),
  )
  app.get('/media/:id', async (req, res) => {
    const row = await tx(pool, async (d) => {
      const m = await d.one('select scope from media where id=$1', uuid(req.params.id))
      check(m, 'File unavailable.', 404)
      if (['proof', 'request'].includes(m.scope)) admin(await identity(d, cookie(req)))
      if (m.scope === 'payment') {
        const link = req.get('X-Tracking')
        if (!link) admin(await identity(d, cookie(req)))
        else
          check(
            await d.one(
              `select 1 from orders where tracking=$1 and method->>'qr'=$2 and stock='held' and
           ((payment='Awaiting Payment' and expires>business_time()) or payment='Resubmission Requested')`,
              link,
              '/media/' + req.params.id,
            ),
            'Payment QR unavailable.',
            403,
          )
      }
      return d.one('select data,scope from media where id=$1', req.params.id)
    })
    if (['product', 'banner'].includes(row.scope)) res.set('Cache-Control', 'public, max-age=604800, immutable')
    const width = Number(req.query.w)
    res
      .type('image/webp')
      .send(
        row.scope === 'product' && [360, 720].includes(width)
          ? await sharp(row.data).resize({ width, withoutEnlargement: true }).toBuffer()
          : row.data,
      )
  })
  const cookieName = local ? 'turf' : '__Host-turf'
  const cookie = (req) =>
    req.headers.cookie
      ?.split('; ')
      .find((x) => x.startsWith(cookieName + '='))
      ?.slice(cookieName.length + 1)
  for (const [from, to] of Object.entries({
    '/cart': '/bag',
    ...(!config.manualCheckout ? { '/checkout': '/bag' } : {}),
    '/contact': '/info/contact',
    '/about': '/info/about',
    '/faq': '/#faq',
  }))
    app.get(from, (req, res) => res.redirect(302, to))
  app.get('/product/:slug', (req, res) =>
    res.redirect(
      302,
      '/sneakers/' + encodeURIComponent(req.params.slug) + new URL(req.originalUrl, origin).search,
    ),
  )
  app.get('/admin', async (req, res, next) => {
    const token = cookie(req)
    if (!token || !(await tx(pool, async (d) => (await identity(d, token)).admin)))
      return res.redirect(303, '/admin/login')
    next()
  })
  app.use('/api', async (req, res, next) => {
    check(
      req.method === 'POST' && req.get('origin') === origin && req.get('X-Store') === '1',
      'Open the store in a new tab.',
      403,
    )
    const group = req.path.startsWith('/auth/') ? 'auth' : req.path.startsWith('/upload/') ? 'upload' : 'api'
    await limit(pool, req.ip + group, group === 'auth' ? 18 : group === 'upload' ? 25 : 250, 60)
    next()
  })
  app.post(
    '/api/upload/:scope',
    express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '4mb' }),
    async (req, res) => {
      const scope = req.params.scope
      check(!(config.staging && scope === 'payment'), 'Only the built-in sample payment graphic is allowed.', 403)
      check(
        Buffer.isBuffer(req.body) && ['product', 'payment', 'banner', 'proof', 'request'].includes(scope),
        'Upload JPEG, PNG or WebP.',
      )
      if (scope === 'request' || scope === 'proof') await limit(pool, req.ip + scope, 8, 3600)
      const id = await tx(pool, async (d) => {
        const u = await identity(d, cookie(req))
        d.u = u
        let purchase
        if (scope === 'proof')
          check(
            (purchase = await d.one(
              `select id from orders where tracking=$1 and stock='held' and ((payment='Awaiting Payment' and expires>business_time()) or payment='Resubmission Requested') and method->>'type' not in ('COD','Pickup')`,
              req.get('X-Tracking') || '',
            )),
            'Payment upload unavailable.',
            403,
          )
        else if (scope !== 'request') admin(u)
        let bytes
        try {
          const file = sharp(req.body, { limitInputPixels: 24000000, failOn: 'warning' })
          const info = await file.metadata()
          check(['jpeg', 'png', 'webp'].includes(info.format) && !info.pages)
          bytes = await file
            .rotate()
            .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 86 })
            .toBuffer()
        } catch {
          check(false, 'Invalid image. Upload a still JPEG, PNG or WebP under 4 MB and 24 megapixels.')
        }
        const row = await d.one(
          'insert into media(scope,data,purchase,submitted_by) values($1,$2,$3,$4) returning id',
          scope,
          bytes,
          purchase?.id,
          u.sid,
        )
        await audit(d, 'Upload ' + scope, row.id)
        return row.id
      })
      res.json({ id, url: '/media/' + id })
    },
  )
  app.post('/api/:area/:action', express.json({ limit: '600kb' }), async (req, res) => {
    check(req.body && typeof req.body === 'object' && !Array.isArray(req.body))
    const { area, action } = req.params
    if (config.staging) {
      if (area === 'auth' && action === 'owner')
        check(
          String(req.body.email).trim().toLowerCase() === req.trial?.email,
          'Use your own staging administrator.',
          403,
        )
      if (area === 'auth' && action === 'signup')
        check(String(req.body.email).toLowerCase().endsWith('.test'), 'Use a fictional .test email.')
      if (area === 'content' && action === 'method')
        check(false, 'Payment instructions are locked to simulation mode.', 403)
    }
    if (
      area === 'auth' &&
      ['signup', 'recover', 'login', 'owner', 'ownerRecover', 'ownerChange', 'ownerReset'].includes(action) &&
      typeof req.body.email === 'string'
    )
      await limit(
        pool,
        action + '-' + req.body.email.trim().toLowerCase(),
        action === 'login' || action === 'owner' ? 15 : 4,
        1800,
      )
    if (['signup', 'recover', 'request', 'restock', 'place'].includes(action))
      await limit(pool, req.ip + '-' + action, 10, 3600)
    if ((area === 'orders' && action !== 'proof') || ['place', 'summary', 'catalog'].includes(action))
      await maintain(pool)
    let set
    const result = await tx(pool, async (d) => {
      d.u = await identity(d, cookie(req))
      let result
      if (area === 'auth')
        result = await auth(d, action, req.body, config.staging ? { local: true, staging: true } : config)
      else if (area === 'admin') {
        admin(d.u)
        result = await adminActions(d, action, req.body)
      } else result = await dispatch(d, area, action, req.body, config)
      set = d.cookie
      return result
    })
    if (set !== undefined)
      res.cookie(cookieName, set, {
        secure: !local,
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: set ? 90 * 86400000 : 0,
      })
    res.json(result ?? {})
  })
  app.get('/health', async (req, res) => {
    await tx(pool, (d) => d.one('select id from settings'))
    res.json({ ready: true })
  })
  app.use(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.sendStatus(404)
    await page(pool, config, req, res)
  })
  app.use((e, req, res, next) => {
    const known = (e.status && e.status < 500) || e.status === 503
    if (!known && !['23505', 'P0001', '23503'].includes(e.code)) console.error('Store error', e.code || e.name, '')
    const msg =
      e.type === 'entity.too.large'
        ? 'File or request too large.'
        : e.type === 'entity.parse.failed'
          ? 'Invalid input.'
          : known
            ? e.message
            : e.code === '23505'
              ? 'That entry already exists. Check for duplicates.'
              : e.code === 'P0001'
                ? 'Stock or box status changed. Refresh before continuing.'
                : 'Unable to complete this operation. Try again shortly.'
    res
      .status(e.status || (['23505', 'P0001', '55P03', '23503'].includes(e.code) ? 409 : 500))
      .json({ error: msg })
  })
  return app
}
export function start(pool, config) {
  const port = config.port
  const stream = live(pool)
  const server = application(pool, { ...config, stream }).listen(
    port,
    config.local ? '127.0.0.1' : '0.0.0.0',
    () => console.log('Sneaker Turf', config.origin),
  )
  const sweep = () => maintain(pool, config).catch((e) => console.error('Maintenance failed', e.code || e.name))
  void sweep()
  const timer = setInterval(sweep, 30000)
  server.stopLive = stream.close
  server.on('close', () => {
    stream.close()
    clearInterval(timer)
  })
  return server
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const e = process.env
  for (const key of ['STORE_ORIGIN', 'DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'])
    check(e[key], 'Missing ' + key)
  const origin = new URL(e.STORE_ORIGIN)
  check(
    origin.protocol === 'https:' &&
      origin.origin === e.STORE_ORIGIN &&
      e.SUPABASE_URL.startsWith('https://') &&
      new URL(e.SUPABASE_URL).origin === e.SUPABASE_URL,
    'Use HTTPS origins without trailing slashes.',
  )
  const address = new URL(e.DATABASE_URL)
  check(!address.search, 'Configure TLS using PG_CA, without database URL parameters.')
  const pool = new pg.Pool({
    connectionString: address.href,
    ssl: { rejectUnauthorized: true, ca: e.PG_CA?.replaceAll('\\n', '\n') },
    max: 5,
    connectionTimeoutMillis: 9000,
  })
  await tx(pool, (d) => d.one('select shop_held,revision from public.inventory_boxes,orders limit 1'))
  pool.on('error', (e) => console.error('Database connection closed', e.code))
  start(pool, {
    origin: origin.origin,
    port: Number(e.PORT || 3000),
    proxy: Number(e.TRUST_PROXY_HOPS || 0),
    supabase: e.SUPABASE_URL,
    publishable: e.SUPABASE_PUBLISHABLE_KEY,
    requireMfa: e.STORE_REQUIRE_MFA === 'true',
    mail: e.RESEND_API_KEY && e.MAIL_FROM ? { key: e.RESEND_API_KEY, from: e.MAIL_FROM } : null,
  })
}
