import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { gateway } from '../staging/gateway.mjs'
import { validateEnvironment } from '../staging/fixtures.mjs'
import { inBudget, visible } from '../shop/web/landing.js'

test('Time and discounted budget boundaries for the homepage', () => {
  const at = Date.parse('2026-12-31T16:00:00Z')
  assert(visible({ starts: '2027-01-01T00:00:00+08:00' }, at))
  assert(!visible({ ends: '2027-01-01T00:00:00+08:00' }, at))
  for (const [n, budget] of [
    [299999, 'under'],
    [300000, 'mid'],
    [499999, 'mid'],
    [500000, 'upper'],
    [799999, 'upper'],
    [800000, 'premium'],
  ]) {
    assert.deepEqual(
      ['under', 'mid', 'upper', 'premium'].filter((k) => inBudget(k, n)),
      [budget],
    )
  }
})
test('Staging refuses production and inherited database or email settings', () => {
  for (const key of ['NODE_ENV', 'DATABASE_URL', 'SUPABASE_URL', 'PGHOST', 'RESEND_API_KEY', 'STORE_ORIGIN']) {
    const prior = process.env[key]
    try {
      process.env[key] = 'production'
      assert.throws(validateEnvironment, /Refusing staging/)
    } finally {
      if (prior === undefined) delete process.env[key]
      else process.env[key] = prior
    }
  }
})
test('Private routes require the tester session, which expires after eight hours', async (t) => {
  // No store, PostgreSQL, persistent accounts or tunnel. Stub only the limiter database.
  const pool = { connect: async () => ({ query: async () => ({ rows: [{ hits: 1 }] }), release() {} }) }
  const origin = 'https://staging.example.test'
  const account = { tester: 'fixture', accessKey: randomUUID() }
  const server = gateway({ pool }, [account], origin, true).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const { request } = await import('node:http')
  const call = (path, cookie = '', form = false) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: server.address().port,
          path,
          method: form ? 'POST' : 'GET',
          headers: {
            host: new URL(origin).host,
            'x-forwarded-proto': 'https',
            Origin: origin,
            Cookie: cookie,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        },
        (r) => {
          r.resume()
          resolve(r)
        },
      )
      req.on('error', reject)
      req.end(form ? new URLSearchParams(account).toString() : undefined)
    })
  for (const path of [
    '/',
    '/shop',
    '/admin',
    '/api/store/catalog',
    '/media/example',
    '/samples/sample-a.png',
    '/assets/vomero.webp',
    '/ui/shop.js',
    '/lab/admin.js',
    '/sitemap.xml',
  ]) {
    const r = await call(path)
    assert.equal(r.statusCode, 401)
    assert.match(r.headers['x-robots-tag'], /noindex/)
    assert.match(r.headers['cache-control'], /no-store/)
  }
  const now = Date.now()
  const clock = t.mock.method(Date, 'now', () => now)
  const r = await call('/', '', true)
  assert.equal(r.statusCode, 303)
  const token = r.headers['set-cookie'].find((c) => c.startsWith('__Host-turf-access='))
  assert(token.includes('HttpOnly') && token.includes('Secure') && token.includes('SameSite=Lax'))
  const cookie = token.split(';')[0]
  clock.mock.mockImplementation(() => now + 8 * 3600000 - 1)
  assert.equal((await call('/samples/sample-a.png', cookie)).statusCode, 200)
  assert.equal((await call('/sitemap.xml', cookie)).statusCode, 404)
  clock.mock.mockImplementation(() => now + 8 * 3600000)
  assert.equal((await call('/samples/sample-a.png', cookie)).statusCode, 401)
})

test('Disabled web checkout rejects direct quotes and orders independently of the client', async () => {
  const { dispatch } = await import('../shop/store.mjs')
  for (const action of ['quote', 'place']) {
    await assert.rejects(dispatch({}, 'store', action, { manualCheckout: true }, {}), { status: 403 })
  }
})
