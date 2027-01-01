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
    await p.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(origin + '/')
        ? route.continue()
        : route.abort(),
    )
    p.setDefaultTimeout(6000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 500) errors.push('HTTP ' + r.status() + ' ' + new URL(r.url()).pathname)
    })
    return p
  }
  const mobile = await page(390)
  let admin
  const fit = async (p) =>
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow on ' + new URL(p.url()).pathname,
    )
  try {
    if (name === 'chromium') {
      await mobile.route('**/assets/vomero.webp', (route) => route.abort(), { times: 1 })
      await mobile.goto('/')
      await mobile.waitForSelector('span:text-is("Image unavailable")', { state: 'attached' })
      for (const width of [320, 360, 430, 768, 1366]) {
        await mobile.setViewportSize({ width, height: 844 })
        await fit(mobile)
      }
      await mobile.setViewportSize({ width: 390, height: 845 })
    }
    await mobile.goto('/shop')
    await mobile.waitForSelector('footer a[href="/info/order"]')
    assert.equal(await mobile.locator('footer a[href="/admin"]').count(), 0)
    await mobile.waitForSelector('.pair')
    await fit(mobile)
    await mobile.emulateMedia({ colorScheme: 'dark' })
    await mobile.waitForSelector('.themeToggle[aria-pressed="true"]')
    await mobile.click('.themeToggle')
    await mobile.reload()
    await mobile.waitForSelector('.themeToggle[aria-pressed="false"]')
    assert.equal(await mobile.getAttribute('html', 'data-theme'), 'light')
    await mobile.emulateMedia({ colorScheme: 'light' })
    await mobile.click('.themeToggle')
    await mobile.reload()
    await mobile.waitForSelector('.themeToggle[aria-pressed="true"]')
    assert.equal(await mobile.getAttribute('html', 'data-theme'), 'dark')
    await mobile.click('.themeToggle')
    await mobile.click('[data-act=filters]')
    await mobile.selectOption('#filters [name=size]', '8')
    await mobile.click('#filters [data-act=doneFilters]')
    assert.equal(await mobile.innerText('#sizeName'), 'US 8')
    assert.equal(await mobile.inputValue('#sizePick'), '8')
    assert.equal(await mobile.innerText('.pairSizes a[aria-current="true"]'), '8')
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
    // Lose the successful response, then let the browser recover the original receipt.
    await mobile.route(
      '**/api/store/place',
      async (route) => {
        await route.fetch()
        await route.abort('failed')
      },
      { times: 1 },
    )
    await mobile.click('[data-act=place]')
    await mobile.waitForSelector('#proof')
    await fit(mobile)
    await mobile.waitForFunction(
      () =>
        document.querySelector('#holdClock')?.textContent.includes(':') &&
        !document.querySelector('#holdClock').textContent.includes('-'),
    )
    if (name === 'chromium') await mobile.screenshot({ path: 'audit-images/payment-after.png', fullPage: true })
    const trackURL = mobile.url()
    await mobile.waitForFunction(() => document.querySelector('#merchantQR img')?.naturalWidth > 0)
    assert(await mobile.locator('#merchantQR img').evaluate((img) => img.complete && img.naturalWidth > 0))
    const qr = (await pool.query("select method->>'qr' qr from shop.orders limit 1")).rows[0].qr
    assert.equal((await mobile.request.get(qr)).status(), 403)
    await mobile.reload()
    await mobile.waitForSelector('#holdClock')
    await mobile.goto('/')
    await mobile.goBack()
    await mobile.waitForSelector('#proof')
    const reopened = await page(360)
    await reopened.goto(trackURL)
    await reopened.waitForSelector('#holdClock')
    await fit(reopened)
    await reopened.close()
    for (const [minutes, note] of [
      [20, '10 minutes'],
      [5, '5 minutes'],
      [4, '1 minute'],
    ]) {
      await pool.query(
        "update shop.orders set created=created-$1*interval '1 minute', expires=expires-$1*interval '1 minute' where address->>'email'=$2",
        [minutes, fields.email],
      )
      await mobile.reload()
      await mobile.waitForSelector('#clockNote:has-text("' + note + '")')
    }
    await mobile.fill('[name=reference]', 'receipt-' + name)
    await mobile.setInputFiles('#proof input[type=file]', {
      name: 'incomplete.png',
      mimeType: 'image/png',
      buffer: Buffer.from('unfinished upload'),
    })
    await mobile.click('#proof button[type=submit]')
    await mobile.waitForSelector('#toast:has-text("Invalid image")')
    await mobile.setInputFiles('#proof input[type=file]', 'catalog/logo.png')
    await mobile.click('#proof button[type=submit]')
    await mobile.waitForSelector('h3:has-text("Under Review")')
    assert.equal(await mobile.locator('#holdClock').count(), 0)
    if (name === 'chromium') await mobile.screenshot({ path: 'audit-images/protected.png', fullPage: true })
    // Open the admin context after closing the second shopper to keep WebKit at two contexts.
    admin = await page(1250)
    await admin.goto('/admin')
    await admin.waitForSelector('#login')
    assert.equal(await admin.locator('.themeToggle').count(), 0)
    assert.equal(await admin.getAttribute('html', 'data-theme'), null)
    assert.equal(new URL(admin.url()).pathname, '/admin/login')
    if (name === 'chromium') await admin.screenshot({ path: 'audit-images/login-after.png' })
    await admin.fill('#login [name=email]', 'owner@example.test')
    await admin.fill('#login [name=password]', password)
    await admin.click('#login button')
    await admin.click('a[href="#Reservations"]')
    await admin.waitForSelector('.verification')
    await admin.setViewportSize({ width: 375, height: 812 })
    await fit(admin)
    if (name === 'chromium') await admin.screenshot({ path: 'audit-images/reservations.png', fullPage: true })
    await admin.setViewportSize({ width: 1250, height: 845 })
    if (name === 'chromium') {
      for (const h of [1, 6, 12, 24]) {
        await pool.query(
          "update shop.payments set submitted=now()-$1*interval '1 hour' where status='Under Review'",
          [h],
        )
        await admin.reload()
        await admin.waitForSelector('#reviewAlerts:has-text("at ' + h + 'h+")')
      }
      for (const opt of await admin.locator('[name=queue] option').allTextContents())
        await admin.selectOption('[name=queue]', { label: opt })
      await admin.selectOption('[name=queue]', 'Awaiting Verification')
      await admin.waitForSelector('.verification')
    }
    await admin.click('a[href="#Orders"]')
    await admin.selectOption('[name=status]', 'Under Review')
    await admin.locator('[data-act=order]').first().click()
    const proof = await admin.getAttribute('#panel a[href^="/media/"]', 'href')
    assert.equal((await mobile.request.get(proof)).status(), 403)
    assert.equal((await admin.request.get(proof)).status(), 200)
    await admin.click('[data-id=approve]')
    const due = await pool.query("select total from shop.orders where address->>'email'=$1", [fields.email])
    await admin.fill('#transition [name=amount]', String(due.rows[0].total / 100))
    await admin.click('#transition button')
    await admin.locator('#panel').waitFor({ state: 'hidden' })
    await admin.waitForSelector('td:text-is("Paid")')
    await mobile.reload()
    await mobile.waitForSelector('h3:has-text("Paid")')
    await admin.click('a[href="#Products"]')
    await admin.click('td [data-act=edit]')
    await admin.waitForSelector('.variant')
    await admin.click('#panel [data-act=close]')
    await admin.click('a[href="#Settings"]')
    await admin.click('[data-act=config]')
    await admin.waitForSelector('#config [name=reviewMinutes]')
    await admin.click('#panel [data-act=close]')
    await admin.click('a[href="#Promotions"]')
    await admin.click('[data-act=offer]')
    await admin.waitForSelector('#offer [name=amount]')
    await admin.click('#panel [data-act=close]')
    await admin.setViewportSize({ width: 768, height: 1024 })
    await fit(admin)
    if (name === 'chromium') await require('./admin-audit.cjs')(admin, pool, fit)
    if (name === 'chromium') await require('./queue-audit.cjs')(mobile, admin, pool, fields, origin)
    await admin.click('[data-act=logout]')
    await admin.waitForSelector('#login')
    assert.equal((await admin.request.get(proof)).status(), 403)
    if (name === 'chromium') {
      await admin.fill('#login [name=email]', 'owner@example.test')
      await admin.fill('#login [name=password]', password)
      await admin.click('#login button')
      await admin.waitForSelector('aside')
      await pool.query("update shop.sessions set expires=now()-interval '1 second' where account is not null")
      await admin.click('[data-act=refresh]')
      await admin.waitForSelector('#login')
      await admin.waitForSelector('p:has-text("session ended")')
    }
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
    for (const [i, p] of [mobile, admin].filter(Boolean).entries()) {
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
  let server, stream
  try {
    await bootstrap(pool)
    await pool.query(
      "insert into inventory(model,sku,size,quantity,cost,price) values('Nike Vomero','SKU','8',3,3000,6000)",
    )
    await pool.query(sql('commerce'))
    await pool.query(sql('commerce_events'))
    await pool.query(sql('payment_reservations'))
    await pool.query(
      "insert into shop.photos(product,url,position) select id,'/assets/vomero.webp',0 from shop.products",
    )
    await pool.query(
      "insert into shop.accounts(email,name,member_id,verified,password) select email,'Owner',user_id,true,$1 from members",
      [await makePassword(password)],
    )
    const qr = (
      await pool.query("insert into shop.media(scope,data) values('payment',$1) returning id", [
        await require('sharp')('catalog/logo.png').webp().toBuffer(),
      ])
    ).rows[0].id
    await pool.query('update shop.settings set config=config||$1::jsonb', [
      {
        open: true,
        shipping: [{ id: 'Metro', name: 'Manila', type: 'Metro Manila', minimum: 0, fee: 9000, active: true }],
        payments: [
          {
            type: 'GCash',
            active: true,
            qr: '/media/' + qr,
            instructions: 'Synthetic order only. Do not send money.',
          },
        ],
      },
    ])
    const { live } = await import('../shop/live.mjs')
    stream = live(pool)
    server = application(pool, { local: true, origin, stream, manualCheckout: true }).listen(5191, '127.0.0.1')
    for (const engine of [chromium, webkit]) await check(engine, pool, password)
  } finally {
    stream?.close()
    server?.close()
    await db.stop()
  }
})().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
