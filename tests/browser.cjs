const { chromium, webkit } = require('playwright')
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const origin = 'http://127.0.0.1:5191'
const out = 'output/playwright/'
fs.mkdirSync(out, { recursive: true })
async function check(engine, pool, password) {
  const browser = await engine.launch()
  const name = engine.name()
  const errors = []
  const page = async (width) => {
    const p = await browser.newPage({ baseURL: origin, viewport: { width, height: 845 } })
    p.setDefaultTimeout(6000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 500) errors.push('HTTP ' + r.status() + ' ' + new URL(r.url()).pathname)
    })
    return p
  }
  const mobile = await page(390),
    admin = await page(1250)
  const fit = async (p) =>
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow on ' + new URL(p.url()).pathname,
    )
  try {
    await mobile.goto('/')
    await mobile.waitForSelector('.pair')
    await fit(mobile)
    await mobile.selectOption('#filters [name=size]', '8')
    await mobile.click('[data-act=search]')
    await mobile.fill('[name=q]', 'vomero')
    await mobile.click('#suggest a')
    await mobile.waitForSelector('.choose')
    assert((await mobile.locator('head title').innerText()).includes('Vomero'))
    await mobile.click('.detailcopy .save')
    await mobile.waitForSelector('.detailcopy [aria-pressed=true]')
    await mobile.click('[data-act=add]')
    assert.match(await mobile.innerText('#toast'), /Choose/)
    await mobile.click('[data-act=size]:enabled')
    await mobile.click('[data-act=add]')
    await mobile.click('a[href="/bag"].cta')
    await mobile.waitForSelector('#quote .totals')
    await mobile.reload()
    await mobile.click('[data-act=checkout]')
    await mobile.waitForSelector('#addressFields')
    await fit(mobile)
    const fields = {
      name: 'Test Customer',
      email: name + '@example.test',
      mobile: '09171234567',
      street: '1 Test',
      barangay: 'Test Village',
      city: 'Manila',
      province: 'Metro Manila',
      postal: '1000',
    }
    for (const [k, v] of Object.entries(fields)) await mobile.fill('[name=' + k + ']', v)
    await mobile.selectOption('[name=region]', 'NCR')
    await mobile.selectOption('[name=shipping]', 'Metro')
    await mobile.selectOption('[name=payment]', 'GCash')
    await mobile.click('[data-act=reviewOrder]')
    await mobile.click('[data-act=place]')
    await mobile.waitForSelector('#proof')
    await fit(mobile)
    await mobile.fill('[name=reference]', 'receipt-' + name)
    await mobile.setInputFiles('#proof input[type=file]', 'catalog/logo.png')
    await mobile.click('#proof button[type=submit]')
    await mobile.waitForSelector('h3:has-text("Payment Submitted")')
    await admin.goto('/admin')
    await admin.fill('#login [name=email]', 'owner@example.test')
    await admin.fill('#login [name=password]', password)
    await admin.click('#login button')
    await admin.click('a[href="#Orders"]')
    await admin.locator('[data-act=order]').first().click()
    const proof = await admin.getAttribute('#panel a[href^="/media/"]', 'href')
    assert.equal((await mobile.request.get(proof)).status(), 403)
    assert.equal((await admin.request.get(proof)).status(), 200)
    await admin.click('[data-id=approve]')
    await admin.click('#transition button')
    await admin.waitForSelector('td:text-is("Paid")')
    await mobile.reload()
    await mobile.waitForSelector('h3:has-text("Paid")')
    await admin.click('a[href="#Products"]')
    await admin.click('td [data-act=edit]')
    await admin.waitForSelector('.variant')
    await admin.click('#panel [data-act=close]')
    await admin.click('a[href="#Settings"]')
    await admin.click('[data-act=config]')
    await admin.waitForSelector('#config [name=minutes]')
    await admin.click('#panel [data-act=close]')
    await admin.click('a[href="#Promotions"]')
    await admin.click('[data-act=offer]')
    await admin.waitForSelector('#offer [name=amount]')
    await admin.click('#panel [data-act=close]')
    await admin.setViewportSize({ width: 768, height: 1024 })
    await fit(admin)
    await mobile.goto('/account')
    await mobile.click('[data-act=register]')
    await mobile.fill('#signup [name=name]', fields.name)
    await mobile.fill('#signup [name=email]', fields.email)
    await mobile.click('#signup button')
    await mobile.waitForSelector('#panel p:has-text("queued")')
    const token = (
      await pool.query("select link from shop.outbox where subject='Verify your email' and recipient=$1", [
        fields.email,
      ])
    ).rows[0].link
    await mobile.goto(token)
    await mobile.fill('#activate input', password)
    await mobile.click('#activate button')
    await mobile.fill('#signIn [name=email]', fields.email)
    await mobile.fill('#signIn [name=password]', password)
    await mobile.click('#signIn button')
    await mobile.waitForSelector('[data-act=profile]')
    assert.equal(await mobile.locator('[data-act=reorder]').count(), 0)
    await mobile.goto('/?view=Wishlist#shop')
    await mobile.waitForSelector('#grid article')
    assert.equal((await mobile.request.get('/unknown')).status(), 404)
    const xml = await (await mobile.request.get('/sitemap.xml')).text()
    const links = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((x) => x[1])
    assert(links.length >= 14)
    for (const link of links) assert.equal((await mobile.request.get(link)).status(), 200, link)
    assert.deepEqual(errors, [])
    console.log(
      name,
      'passed guest order, owner payment, private proofs, verified account, responsive layout and',
      links.length,
      'links',
    )
  } catch (e) {
    for (const [i, p] of [mobile, admin].entries()) {
      console.log(
        name,
        i,
        new URL(p.url()).pathname,
        await p
          .locator('#toast')
          .textContent({ timeout: 600 })
          .catch(() => ''),
        errors,
      )
      await p.screenshot({ path: out + name + i + '-failure.png' }).catch(() => {})
    }
    throw e
  } finally {
    await browser.close()
  }
}
;(async () => {
  const { cluster, bootstrap, sql } = await import('../shop/tools/db.mjs')
  const { application } = await import('../shop/server.mjs')
  const { random, makePassword } = await import('../shop/core.mjs')
  const password = random().slice(0, 20)
  const db = await cluster(fs.mkdtempSync(path.join(os.tmpdir(), 'turf-browser-')), 55467)
  const pool = db.pool
  let server
  try {
    await bootstrap(pool)
    await pool.query(
      "insert into inventory(model,sku,size,quantity,cost,price) values('Nike Vomero','SKU','8',3,3000,6000)",
    )
    await pool.query(sql('commerce'))
    await pool.query(sql('commerce_events'))
    await pool.query(
      "insert into shop.accounts(email,name,member_id,verified,password) select email,'Owner',user_id,true,$1 from members",
      [await makePassword(password)],
    )
    await pool.query('update shop.settings set config=config||$1::jsonb', [
      {
        open: true,
        shipping: [{ id: 'Metro', name: 'Manila', type: 'Metro Manila', minimum: 0, fee: 9000, active: true }],
        payments: [{ type: 'GCash', active: true }],
      },
    ])
    server = application(pool, { local: true, origin }).listen(5191, '127.0.0.1')
    for (const engine of [chromium, webkit]) await check(engine, pool, password)
  } finally {
    server?.close()
    await db.stop()
  }
})().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
