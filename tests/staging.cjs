// Operates only on the dedicated local test cluster. Run before inviting testers.
const { chromium, webkit } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const baseURL = 'https://127.0.0.1:5443'
const folder = process.env.LOCALAPPDATA + '/SneakerTurf-Staging/'
const account = (name) => JSON.parse(fs.readFileSync(folder + name + '.json', 'utf8'))
const dir = 'output/playwright/staging/'
fs.mkdirSync(dir, { recursive: true })
const errors = []
async function enter(browser, key, admin = false) {
  const a = account(key)
  const p = await browser.newPage({ baseURL, ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } })
  p.setDefaultTimeout(11000)
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('dialog', (d) => d.accept())
  p.on('response', (r) => {
    if (r.status() >= 400 && r.status() !== 401)
      console.log('HTTP', r.status(), new URL(r.url()).pathname.split('/').slice(0, 3).join('/'))
  })
  const gate = await p.goto(admin ? '/admin/login' : '/')
  assert.equal(gate.status(), 401)
  assert.equal(gate.headers()['x-turf-trial'], 'protected')
  await p.fill('[name=tester]', a.tester)
  await p.fill('[name=accessKey]', a.accessKey)
  await p.click('button')
  if (admin) {
    await p.fill('#login [name=email]', a.email)
    await p.fill('#login [name=password]', a.password)
    await p.click('#login button')
    await p.waitForSelector('aside')
  } else await p.waitForSelector('.cover')
  return p
}
async function api(page, route, data = {}, expected = 200) {
  const res = await page.request.post(route, { headers: { Origin: baseURL, 'X-Store': '1' }, data })
  const body = await res.json()
  assert.equal(res.status(), expected, body.error || route)
  return body
}
const summary = (p) => api(p, '/api/admin/summary')
async function fit(p, label, shots = true) {
  for (const width of [320, 375, 430, 768, 1024, 1920, 1440, 390]) {
    await p.setViewportSize({ width, height: width === 1440 ? 1000 : 844 })
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(95)
    const extra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (extra > 1) errors.push(label + ' ' + width + ' overflows ' + extra)
    if (shots && (width === 1440 || width === 390)) {
      await p.evaluate(() => window.scrollTo(0, 0))
      await p.waitForTimeout(300)
      await p.screenshot({ path: dir + label + '-' + (width === 390 ? 'mobile' : 'desktop') + '.png' })
    }
  }
}
async function start(browser) {
  if (process.argv.includes('--reset-fixture')) {
    const state = JSON.parse(fs.readFileSync(folder + 'state.json'))
    assert(state.phase === 'local' && state.origin === baseURL, 'Destructive QA requires local mode')
    if (process.argv.includes('--restart')) return recovery(browser)
  }
  const owner = await enter(browser, 'owner', true)
  const p = await enter(browser, 'developer')
  const lab = (task, ref) => api(owner, '/lab/run', { task, ref, confirmed: true })
  if (process.argv.includes('--reset-fixture')) {
    await api(owner, '/lab/run', { task: 'reset' }, 400)
    await api(p, '/lab/run', { task: 'reset', confirmed: true }, 403)
    await p.goto('/info/order')
    await lab('reset')
    await owner.reload()
    await owner.waitForSelector('aside')
    await p.goto('/')
    await p.waitForSelector('.cover')
  }
  await fit(p, 'landing')
  await fit(owner, 'admin')
  console.log('Layout', errors)
  const cat = await api(p, '/api/store/catalog')
  assert.equal(cat.inventory.length, 49)
  assert.equal(cat.inventory.flatMap((x) => x.variants).length, 99)
  assert.equal((await summary(owner)).boxes.length, 190)
  await p.goto('/shop')
  await p.waitForSelector('#grid .pairSizes a')
  await p.click('.brandTab[data-id="Adidas"]')
  await p.selectOption('#sizePick', '7.5W')
  const matching = cat.inventory.filter(
    (pair) => pair.brand === 'Adidas' && pair.variants.some((v) => v.quantity && v.size === '7.5W'),
  )
  assert(matching.length)
  assert.equal(await p.locator('#grid article').count(), matching.length)
  assert.equal(await p.locator('.pairSizes a[aria-current]').count(), matching.length)
  await p.click('.pairSizes a[aria-current]')
  await p.waitForSelector('.choose button[aria-pressed="true"]')
  assert.match(await p.innerText('.choose button[aria-pressed="true"]'), /7\.5W/)
  await p.goto('/')
  await p.waitForSelector('.cover')
  if (!cat.manualCheckout) {
    const visit = p.locator('#visit')
    await visit.waitFor()
    assert.match(await visit.locator('h2').innerText(), /see them\s+in person/i)
    const pin = await visit.locator('iframe').getAttribute('src')
    assert.match(pin, /^https:\/\/www\.google\.com\/maps\/embed\?pb=.*!2d120\.93181\d*!3d14\.3437622!/)
    assert.match(pin, /Sneaker%20Turf%20Warehouse%202/)
    await p.click('header [data-act="menu"]')
    await p.waitForSelector('#panel a[href="/warehouse"]')
    assert.equal(await p.locator('a[href="/track"]').count(), 0)
    await p.click('#panel a[href="/warehouse"]')
    await p.waitForSelector('.warehouse iframe')
    assert.match(await p.innerText('.warehouse address'), /Sydney Street corner Bonn Street/)
    const maps = new URL(await p.getAttribute('.warehouseLinks a', 'href'))
    assert.equal(maps.origin, 'https://www.google.com')
    assert.equal(maps.pathname, '/maps/dir/')
    assert.equal(maps.searchParams.get('destination'), '14.3437622,120.9318104')
    assert.equal(await p.getAttribute('.warehouse iframe', 'src'), pin)
    await fit(p, 'warehouse')
    await p.goto('/track')
    await p.waitForURL('**/info/order')
    await p.waitForSelector('.instagramOrder')
    assert.equal(await p.locator('form#track').count(), 0)
    assert.equal(await p.locator('footer a[href="/admin"], footer a[href="/account"]').count(), 0)
    await p.click('.storeGuide summary:has-text("How do I pay?")')
    await p.waitForSelector('.storeGuide details[open] p')
    for (const key of ['returns', 'authenticity', 'privacy', 'terms']) {
      await p.click('footer a[href="/info/' + key + '"]')
      await p.waitForURL('**/info/' + key)
      await p.waitForSelector('.storeGuide .instagramOrder')
      assert.doesNotMatch(await p.innerText('.storeGuide'), /pending owner confirmation/i)
    }
    // Check the legacy handoff without requesting a real order.
    const token = 'a'.repeat(64)
    await p.addInitScript((key) => {
      if (location.pathname !== '/track' || location.hash !== '#' + key) return
      const original = window.fetch
      window.fetch = (url, options) => {
        if (url !== '/api/orders/track') return original(url, options)
        if (JSON.parse(options.body).token !== key) throw Error('Incorrect legacy order token')
        return Promise.resolve(
          Response.json({
            ref: 'SAMPLE',
            state: 'Confirmed',
            payment: 'Paid',
            method: { type: 'Cash' },
            total: 100,
            subtotal: 100,
            fee: 0,
            discount: 0,
            items: [],
            events: [],
          }),
        )
      }
    }, token)
    await p.goto('/track#' + token)
    await p.waitForSelector('.orderState h2:has-text("Confirmed")')
    await p.goto('/')
    await p.waitForSelector('.cover')
  }
  if (!process.argv.includes('--reset-fixture')) return
  try {
    await exercise(p, owner, lab, cat)
  } catch (err) {
    for (const page of [owner, p])
      console.log(
        new URL(page.url()).pathname,
        (
          await page
            .locator('#toast')
            .textContent({ timeout: 700 })
            .catch(() => '')
        )?.slice(0, 90),
      )
    throw err
  }
}
;(async () => {
  for (const engine of process.argv.includes('--webkit') ? [webkit] : [chromium]) {
    const browser = await engine.launch()
    try {
      await start(browser)
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  }
})().catch((e) => {
  console.error(
    e.message.slice(0, 175),
    e.stack
      .split('\n')
      .filter((x) => x.includes('staging.cjs:'))
      .slice(0, 2),
  )
  process.exitCode = 1
})

async function exercise(p, owner, lab, cat) {
  const ready = (page, el) => page.waitForSelector(el)
  const product = cat.inventory.find((x) => x.code === 'JH6208')
  const v = product.variants.find((x) => x.size === '7.5W')
  assert.equal(v.quantity, 1)
  await p.setViewportSize({ width: 1440, height: 900 })
  await p.locator('#arrivals .pair').first().hover()
  await p.click('#arrivals .quick')
  await ready(p, '.quickPhoto img')
  await p.click('[data-act=close]')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('/brands')
  await p.click('.makers a:has-text("Adidas")')
  await ready(p, '#grid article')
  assert.equal(await p.locator('#grid article').count(), cat.inventory.filter((x) => x.brand === 'Adidas').length)
  await p.goto('/')
  await p.click('#sizes summary')
  await p.click('.sizeRow a:text-is("7.5W")')
  await ready(p, '#grid article')
  assert.equal(
    await p.locator('#grid article').count(),
    cat.inventory.filter((x) => x.variants.some((y) => y.quantity && y.size === '7.5W')).length,
  )
  assert.equal(
    await p.locator('#grid article > a[href$="size=7.5W"]').count(),
    await p.locator('#grid article').count(),
  )
  await p.goto('/shop')
  await p.selectOption('#sortPick', 'high')
  assert.equal(await p.textContent('#sortName'), 'Price ↓')
  await p.click('[data-act=filters]')
  assert.equal(await p.locator('#filterDrawer').isVisible(), true)
  await p.selectOption('[name=availability]', 'out')
  await p.click('#filters [data-act=doneFilters]')
  assert.equal(
    await p.locator('#grid article').count(),
    cat.inventory.filter((x) => !x.variants.some((y) => y.quantity)).length,
  )
  await p.click('[data-act=unfilter]')
  assert.equal(await p.locator('#grid article').count(), cat.inventory.length)
  for (const k of ['under', 'mid', 'upper', 'premium']) {
    await p.goto('/shop?budget=' + k)
    await ready(p, '#matched:not(:empty)')
    assert.equal(await p.inputValue('[name=budget]'), k)
    const sorted = [0, 300000, 500000, 800000, Infinity],
      i = ['under', 'mid', 'upper', 'premium'].indexOf(k)
    assert.equal(
      await p.locator('#grid article').count(),
      cat.inventory.filter((x) =>
        x.variants.some((y) => y.quantity && y.net >= sorted[i] && y.net < sorted[i + 1]),
      ).length,
    )
  }
  console.log('Brands, size, quick view, budgets passed')
  await owner.click('a[href="#Homepage"]')
  await owner.fill('[name=announcement]', 'Private announcement')
  await owner.fill('[name=noticeEnds]', '2020-01-02T01:00')
  await owner.click('summary:has-text("Campaign")')
  await owner.fill('[name=headline]', 'Preview only')
  await owner.fill('[name=ends]', '2020-01-02T01:00')
  await owner.click('[data-act=previewHome]')
  const popup = owner.waitForEvent('popup')
  await owner.click('[data-act=showPreview]')
  const prev = await popup
  await ready(prev, '.cover h1:has-text("Preview only")')
  await prev.close()
  assert(!(await api(p, '/api/store/catalog')).settings.homepage.headline)
  await owner.click('#homepage [type=submit]')
  await owner.waitForSelector('#toast:has-text("Saved")')
  await p.goto('/')
  await ready(p, '.split #collectionName')
  const model = await p.textContent('#collectionName')
  assert.notEqual(model, 'Preview only')
  const targets = await p.locator('.split .campaignPhoto').evaluateAll((links) => links.map((a) => a.pathname))
  assert.equal(new Set(targets).size, 2)
  await p.click('.collectionTitle a')
  await ready(p, '#grid article')
  assert.equal(new URL(p.url()).searchParams.get('q'), model)
  assert.equal(new URL(p.url()).searchParams.get('availability'), 'stock')
  const results = await p.locator('#grid article > a').evaluateAll((links) => links.map((a) => a.pathname))
  assert(targets.every((path) => results.includes(path)))
  assert.equal(await p.locator('.notice').count(), 0)
  assert.equal((await summary(owner)).settings.homepage.headline, 'Preview only')
  console.log('Editor preview and expired hero/announcement passed')
  await owner.click('a[href="#Test-lab"]')
  await ready(owner, '#label img')
  await owner.waitForFunction(() => document.querySelector('#label img')?.naturalWidth === 340)
  await owner.click('#label button')
  assert.equal(await owner.locator('#saleBoxes :checked').count(), 1)
  await owner.click('[data-act=close]')
  await lab('customer')
  const sample = await lab('order')
  await lab('expire', sample.ref)
  assert.equal((await summary(owner)).orders[0].state, 'Expired')
  await lab('defaults')
  console.log('Labels, lab authorization, reset, sample, expiration passed')
  await owner.click('a[href="#Orders"]')
  await p.goto('/shop?q=JH6208')
  await p.click('#grid article > a')
  await p.click('[data-act=size]:has-text("7.5W")')
  if (!cat.manualCheckout) {
    const before = await summary(owner)
    const instagram = 'https://www.instagram.com/sneaker_turf/'
    assert.equal(await p.getAttribute('.buy .instagramOrder', 'href'), instagram)
    assert.equal(await p.locator('[data-act=buy]').count(), 0)
    await p.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.testCopy = text
          },
        },
      }),
    )
    await p.click('[data-act=copyPairs]')
    assert.match(await p.evaluate(() => window.testCopy), /JH6208.*US 7\.5W/)
    await p.click('[data-act=add]')
    await p.click('a[href="/bag"].cta')
    await ready(p, '.handoff')
    await fit(p, 'instagram-bag')
    assert.equal(await p.getAttribute('.handoff .instagramOrder', 'href'), instagram)
    await p.goto('/checkout')
    await ready(p, '.handoff')
    assert.equal(new URL(p.url()).pathname, '/bag')
    assert.equal(await p.locator('#delivery,[data-act=checkout],[data-act=place]').count(), 0)
    for (const action of ['quote', 'place']) await api(p, '/api/store/' + action, { manualCheckout: true }, 403)
    const after = await summary(owner)
    assert.deepEqual(
      after.orders.map((x) => x.ref),
      before.orders.map((x) => x.ref),
    )
    assert.equal(after.boxes.length, before.boxes.length)
    await lab('reset')
    await p.click('.testbar button')
    await ready(p, '[name=tester]')
    console.log('Instagram handoff, copy, bag, disabled checkout and logout passed')
    return
  }
  await p.click('[data-act=add]')
  await p.click('a[href="/bag"].cta')
  await ready(p, '#quote .totals')
  await p.click('[data-act=checkout]')
  await ready(p, '#addressFields')
  for (const [k, x] of Object.entries({
    name: 'Test Customer',
    email: 'demo@turf.test',
    mobile: '09170000000',
    street: '1 Test',
    barangay: 'Test Village',
    city: 'Manila',
    province: 'Metro Manila',
    postal: '1000',
  }))
    await p.fill('[name=' + k + ']', x)
  await p.selectOption('[name=region]', 'NCR')
  await p.selectOption('[name=shipping]', 'sample0')
  await p.selectOption('[name=payment]', 'GCash')
  await fit(p, 'checkout')
  await p.click('[data-act=reviewOrder]')
  await p.click('[data-act=place]')
  await ready(p, '#holdClock')
  await ready(owner, 'td:has-text("Awaiting Payment")')
  const held = await summary(owner)
  assert.equal(held.boxes.length, 189)
  assert.equal(
    (await api(p, '/api/store/catalog')).inventory.flatMap((x) => x.variants).find((x) => x.id === v.id).quantity,
    0,
  )
  const order = held.orders.find((x) => x.stock === 'held')
  assert.equal(
    Date.parse((await api(owner, '/api/orders/order', { id: order.id })).expires) - Date.parse(order.created),
    1800000,
  )
  await p.fill('[name=reference]', 'STAGING-TEST-0001')
  await p.setInputFiles('#proof input[type=file]', 'staging/sample-a.png')
  await p.click('#proof button[type=submit]')
  await ready(p, 'h3:has-text("Under Review")')
  await ready(owner, '#reviewAlerts a')
  console.log('Guest checkout, 30-minute hold, second device and review alert passed')
  await owner.locator('[data-act=order]').first().click()
  const proof = await owner.getAttribute('#panel a[href^="/media/"]', 'href')
  assert.equal((await p.request.get(proof)).status(), 403)
  assert.equal((await owner.request.get(proof)).status(), 200)
  await owner.click('[data-id=approve]')
  await owner.fill('#transition [name=amount]', String(order.total / 100))
  await owner.click('#transition button')
  await ready(p, 'h3:has-text("Paid")')
  for (const state of ['Preparing', 'Shipped', 'Out for Delivery', 'Delivered', 'Completed']) {
    await owner.locator('[data-act=order]').first().click()
    await owner.click('[data-id=advance]')
    if (state === 'Shipped') {
      await owner.fill('[name=courier]', 'Demo')
      await owner.fill('[name=waybill]', 'TEST-101')
    }
    await owner.click('#transition button')
    await owner.locator('#panel').waitFor({ state: 'hidden' })
    await ready(owner, 'td:has-text("' + state + '")')
    if (state === 'Shipped') await ready(p, 'text=TEST-101')
  }
  await ready(p, 'text=Completed')
  const { totals } = await summary(owner)
  assert.equal(Number(totals.sold), 1)
  assert(Number(totals.revenue) > 0 && Number(totals.profit) > 0)
  console.log('Proof privacy, approval, shipping, completion, revenue and margin passed')
  await owner.click('a[href="#Test-lab"]')
  await owner.click('#label button')
  await owner.click('#manual button[type=submit]')
  await owner.locator('#panel').waitFor({ state: 'hidden' })
  assert.equal(Number((await summary(owner)).totals.sold), 2)
  await owner.click('[data-task=reset]')
  await owner.waitForSelector('#toast:has-text("Test data updated")')
  assert.equal((await summary(owner)).boxes.length, 190)
  assert.equal((await summary(owner)).orders.length, 0)
  await p.click('.testbar button')
  await ready(p, '[name=tester]')
  assert.equal((await p.request.get('/shop')).status(), 401)
  console.log('Manual sale, reset and logout passed')
}
async function recovery(browser) {
  const { execFileSync } = require('node:child_process')
  const p = await enter(browser, 'owner')
  const creds = account('customer')
  await p.goto('/account')
  await p.fill('#signIn [name=email]', creds.email)
  await p.fill('#signIn [name=password]', creds.password)
  await p.click('#signIn button')
  await p.waitForSelector('[data-act=profile]')
  const data = await api(p, '/api/store/catalog')
  const id = data.inventory.find((x) => x.code === 'JH6208').variants.find((x) => x.size === '7.5W').id
  await api(p, '/api/store/change', { id, qty: 1 })
  const form = {
    name: 'Sample Customer',
    email: creds.email,
    mobile: '09170000000',
    region: 'NCR',
    street: '1 Sample',
    barangay: 'Demo',
    city: 'Manila',
    province: 'Metro Manila',
    postal: '1000',
    shipping: 'sample0',
    payment: 'Maya',
  }
  const q = await api(p, '/api/store/quote', form)
  const receipt = await api(p, '/api/store/place', {
    ...form,
    total: q.total,
    lines: q.lines,
    request: crypto.randomUUID(),
  })
  await p.goto('/track#' + receipt.tracking)
  await p.fill('#proof [name=reference]', 'MAYA-SAMPLE')
  await p.setInputFiles('#proof input[type=file]', 'staging/sample-b.png')
  await p.click('#proof button[type=submit]')
  await p.waitForSelector('h3:has-text("Under Review")')
  await p.goto('/account')
  await p.waitForSelector('text=' + receipt.ref)
  await p.goto('/info/order')
  console.log('Customer login, Maya upload and account history passed')
  for (const args of [['stop'], ['start', '--local']])
    execFileSync(process.execPath, ['staging/run.mjs', ...args], {
      windowsHide: true,
      timeout: 60000,
      stdio: 'ignore',
    })
  assert.equal((await p.request.get('/shop')).status(), 401)
  const admin = await enter(browser, 'developer', true)
  const state = await summary(admin)
  assert.equal(state.orders[0].ref, receipt.ref)
  assert.equal(state.orders[0].payment, 'Under Review')
  assert.equal(state.boxes.length, 189)
  assert.equal((await admin.request.get('/media/' + state.orders[0].proof)).status(), 200)
  await api(admin, '/lab/run', { task: 'reset', confirmed: true })
  assert.equal((await summary(admin)).boxes.length, 190)
  console.log('Restart, gate invalidation, second admin, proof persistence and protected stock passed')
}
