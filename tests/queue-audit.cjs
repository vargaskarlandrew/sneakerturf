const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
// Create a new synthetic order through the guest's normal API, keeping token and credentials out of logs.
module.exports = async function queue(p, admin, pool, fields, origin) {
  const request = async (path, data = {}) => {
    const response = await p.request.post(origin + '/api/' + path, {
      headers: { Origin: origin, 'X-Store': '1' },
      data,
    })
    assert.equal(response.status(), 200, path)
    return response.json()
  }
  const catalog = await request('store/catalog')
  const id = catalog.inventory.find((x) => x.code === 'SKU').variants[0].id
  const place = async () => {
    await request('store/change', { id, qty: 1 })
    const data = { ...fields, region: 'NCR', shipping: 'Metro', payment: 'GCash' }
    const { lines, total } = await request('store/quote', data)
    const result = await request('store/place', { ...data, lines, total, request: randomUUID() })
    await p.goto('/track#' + result.tracking)
    await p.waitForSelector('#proof')
    return result
  }
  const send = async () => {
    await p.fill('#proof [name=reference]', 'Synthetic correction')
    await p.setInputFiles('#proof input[type=file]', 'catalog/logo.png')
    await p.click('#proof button')
    await p.waitForSelector('h3:has-text("Under Review")')
  }
  const decide = async (ref, key) => {
    await admin.goto('/admin#Reservations')
    await admin.reload()
    await admin.selectOption('[name=queue]', key === 'resolve' ? 'Payment Assistance' : 'Awaiting Verification')
    await admin.getByText(ref, { exact: true }).click()
    await admin.click('[data-id=' + key + ']')
    await admin.fill('#transition [name=reason]', 'Local verification example')
    if (key === 'reject') await admin.check('[name=confirmed]')
    await admin.click('#transition button')
    await admin.locator('#panel').waitFor({ state: 'hidden' })
    await admin.waitForSelector('#toast:visible')
    await p.reload()
  }
  const first = await place()
  await send()
  await decide(first.ref, 'correct')
  await p.waitForSelector('#proof')
  assert.equal(await p.locator('#holdClock').count(), 0)
  await send()
  await decide(first.ref, 'reject')
  await p.waitForSelector('h3:has-text("Rejected")')
  const second = await place()
  await pool.query(
    "update shop.orders set created=created-interval '31 minutes',expires=expires-interval '31 minutes' where ref=$1",
    [second.ref],
  )
  await p.reload()
  await p.fill('#lateHelp [name=message]', 'Please check transfer')
  await p.click('#lateHelp button')
  await p.waitForSelector('p:has-text("request is with the team")')
  await decide(second.ref, 'resolve')
  await p.waitForSelector('p:has-text("Assistance reviewed")')
  await p.click('[data-act=again]')
  await p.waitForSelector('#quote .totals')
  await request('store/change', { id, qty: 0 })
  await request('content/request', {
    name: 'Sample',
    colorway: 'Red',
    size: '8',
    budget: '3600',
    contact: fields.email,
  })
  await admin.goto('/admin#Requests')
  await admin.reload()
  await admin.click('[data-act=resolve]')
  await admin.waitForSelector('button:text-is("Reopen")')
  console.log(
    'Proof correction, resubmission, final rejection, expiry, late assistance, Buy Again and request handling passed',
  )
}
