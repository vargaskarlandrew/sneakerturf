import express from 'express'
import helmet from 'helmet'
import { timingSafeEqual } from 'node:crypto'
import QRCode from 'qrcode'
import { application } from '../shop/server.mjs'
import { random, hash, check, limit, tx, identity, admin, uuid } from '../shop/core.mjs'
const gate = '__Host-turf-access',
  shop = '__Host-turf',
  duration = 8 * 3600 * 1000
const flags = { secure: true, httpOnly: true, path: '/', sameSite: 'lax' }
const cookie = (req, k) =>
  req.headers.cookie
    ?.split(/; */)
    .find((x) => x.startsWith(k + '='))
    ?.slice(k.length + 1)
function login(error) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sneaker Turf PH · Private trial</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f8f8f6;color:#111;font:15px/1.5 system-ui;display:grid;place-items:center;min-height:100svh}main{max-width:408px;padding:26px;width:100%}p{color:#276040;font:600 11px/1.6 system-ui;letter-spacing:.05em;border-top:1px solid #bfcfc4;padding-top:16px}h1{font-size:34px;font-weight:550;letter-spacing:-1.5px}input,button{display:block;width:100%;padding:14px;border:1px solid #ccc;border-radius:0;font-size:16px;margin:6px 0 20px}button{cursor:pointer;background:#111;border-color:#111;color:white;margin:24px 0 38px}small{color:#555}</style></head><body><main><p>SNEAKER TURF PH / PRIVATE ACCESS</p><h1>Tester sign in</h1><form method="post"><label>Tester ID<input name="tester" required autocomplete="username" autocapitalize="none"></label><label>Access key<input name="accessKey" type="password" required autocomplete="current-password"></label><button>Enter staging →</button></form>${error ? '<strong role="alert">Check your tester ID and key.</strong>' : ''}<p>STAGING WEBSITE — TEST ORDERS ONLY. NO REAL PAYMENTS.</p><small>Use your private tester key here. Admin sign-in is a separate step.</small></main></body></html>`
}
export function gateway(db, accounts, origin, proxy = false) {
  const app = express(),
    sessions = new Map(),
    { pool } = db
  check(new URL(origin).protocol === 'https:')
  app.disable('x-powered-by')
  if (proxy) app.set('trust proxy', 'loopback')
  app.use(helmet({ referrerPolicy: { policy: 'same-origin' } }))
  app.use((req, res, next) => {
    const set = res.setHeader.bind(res)
    res.setHeader = (name, value) =>
      set(
        name,
        { 'cache-control': 'private, no-store, max-age=0', 'x-robots-tag': 'noindex, nofollow, noarchive' }[
          name.toLowerCase()
        ] || value,
      )
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Turf-Trial': 'protected' })
    if (
      !req.secure ||
      req.headers.host !== new URL(origin).host ||
      !req.url.startsWith('/') ||
      req.url.startsWith('//') ||
      req.url.includes('\\')
    )
      return res.sendStatus(400)
    if (proxy) req.headers['x-forwarded-for'] = req.headers['cf-connecting-ip'] || '127.0.0.1'
    if (req.method === 'POST' && req.get('origin') !== origin) return res.sendStatus(403)
    next()
  })
  app.use(express.urlencoded({ extended: false, limit: '4kb' }))
  app.use(async (req, res, next) => {
    const now = Date.now(),
      key = hash(cookie(req, gate) || '')
    for (const [k, v] of sessions) if (v.until <= now) sessions.delete(k)
    if (req.method === 'POST' && req.is('application/x-www-form-urlencoded') && req.body?.tester) {
      await limit(pool, 'access:' + req.ip, 12, 600)
      const a = accounts.find((x) => x.tester === req.body.tester)
      const match = timingSafeEqual(
        Buffer.from(hash(String(req.body.accessKey))),
        Buffer.from(hash(a?.accessKey || random())),
      )
      if (!a || !a.tester || !match) return res.status(401).send(login(true))
      const raw = random()
      sessions.delete(key)
      sessions.set(hash(raw), { until: now + duration, email: a.email })
      res.clearCookie(shop, flags)
      res.cookie(gate, raw, { ...flags, maxAge: duration })
      return res.redirect(303, origin + req.originalUrl)
    }
    const pass = sessions.get(key)
    if (!pass) {
      if (
        req.method === 'GET' &&
        req.accepts(['html', 'json']) === 'html' &&
        !/^\/(api|media|assets|ui|lab|thumb|changes|sitemap|robots|health|samples)\b/.test(req.path) &&
        !req.path.includes('.')
      )
        return res.status(401).send(login(false))
      return res.status(401).json({ error: 'Tester access expired.', gate: true })
    }
    req.trial = pass
    if (req.path === '/exit-test' && req.method === 'POST') {
      sessions.delete(key)
      await tx(pool, (d) => d.rows('delete from sessions where id=$1', hash(cookie(req, shop) || '')))
      res.clearCookie(shop, flags)
      res.clearCookie(gate, flags)
      return res.redirect(303, '/')
    }
    next()
  })
  app.get(['/sitemap.xml', '/robots.txt', '/changes', '/thumb/:id/:width'], (req, res) => res.sendStatus(404))
  for (const name of ['sample-a', 'sample-b'])
    app.get('/samples/' + name + '.png', (req, res) => res.sendFile(name + '.png', { root: 'staging' }))
  app.use('/lab', async (req, res, next) => {
    const u = await tx(pool, (d) => identity(d, cookie(req, shop)))
    admin(u)
    check(u.email === req.trial.email, 'Use your own test administrator.', 403)
    next()
  })
  app.get('/lab/admin.js', (req, res) => res.sendFile('panel.js', { root: 'staging' }))
  app.post('/lab/run', express.json({ limit: '4kb' }), async (req, res) => {
    check(req.get('X-Store') === '1', 'Staging form required', 403)
    res.json(await db.lab(cookie(req, shop), req.body))
  })
  app.get('/lab/box/:id', async (req, res) => {
    const box = await tx(pool, (d) =>
      d.one('select id from public.inventory_boxes where id=$1', uuid(req.params.id)),
    )
    check(box, 'Unknown label', 404)
    res.type('png').send(await QRCode.toBuffer(origin + '/admin#Test-lab/' + box.id, { width: 340 }))
  })
  app.use(application(pool, { origin, proxy: proxy ? 'loopback' : 0, staging: true, local: false }))
  app.use((err, req, res, next) => {
    if (!err.status || err.status >= 500)
      console.error('Gateway failure', err.code, err.constraint, err.routine, err.name)
    return res
      .status(err.status || 500)
      .json({
        error: err.status && err.status < 500 && !err.type ? err.message : 'Private staging request failed.',
      })
  })
  return app
}
