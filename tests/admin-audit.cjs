const assert = require('node:assert/strict')
const fs = require('node:fs')
module.exports = async function exercise(p, pool, fit) {
  const click = (selector) => p.locator(selector).first().click()
  const tab = async (name) => {
    await click('a[href="#' + name + '"]')
    await p.waitForSelector('h1:text-is("' + name + '")')
  }
  const act = (name, scope = '') => click(scope + ' [data-act="' + name + '"]')
  const fill = async (form, data) => {
    for (const [name, value] of Object.entries(data)) await p.fill('#' + form + ' [name=' + name + ']', value)
  }
  const save = async (id) => {
    await click('#' + id + ' button[type=submit]')
    await p.locator('#panel').waitFor({ state: 'hidden' })
    await p.waitForSelector('#toast:visible')
  }
  const check = async (query) => assert((await pool.query(query)).rowCount, query)
  const download = async (name) => {
    const [file] = await Promise.all([p.waitForEvent('download'), act(name)])
    assert(
      (await fs.promises.readFile(await file.path(), 'utf8')).includes(
        name === 'export' ? 'Nike Vomero' : 'Test Customer',
      ),
    )
  }
  p.on('dialog', (d) => d.accept())
  await tab('Overview')
  for (const g of ['week', 'month', 'day']) await click('[data-id=' + g + ']')
  await act('refresh')
  await tab('Products')
  await act('taxonomy')
  await fill('taxonomy', { name: 'TrialBrand' })
  await save('taxonomy')
  await act('edit', '.tools')
  await fill('edit', {
    code: 'TEST-GREEN',
    title: 'Green Test',
    size: '8',
    price: '3200.25',
    cost: '2100',
    quantity: '2',
  })
  await p.selectOption('#edit [name=brand]', 'TrialBrand')
  await p.setInputFiles('#edit input[type=file]', ['catalog/logo.png', 'catalog/assets/vomero.webp'])
  await act('addVariant')
  await p.locator('[data-act=removeRow]').last().click()
  await save('edit')
  await check(
    "select 1 from shop.products p join shop.photos f on p.id=f.product where code='TEST-GREEN' and position=1",
  )
  const row = 'tr:has-text("TEST-GREEN")'
  await act('edit', row)
  await act('up')
  await fill('edit', { description: 'Updated', quantity: '3' })
  await save('edit')
  await act('dup', row)
  await fill('edit', { code: 'TEST-DUP' })
  await act('removeImg')
  await save('edit')
  await act('edit', 'tr:has-text("TEST-DUP")')
  await p.check('#edit [name=archived]')
  await save('edit')
  await check("select 1 from shop.products where code='TEST-DUP' and archived")
  await download('export')
  await act('import')
  await p.setInputFiles('#import [name=csv]', {
    name: 'pairs.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'code,title,brand,category,size,location,quantity,price,cost,image\nCSV1,Trial pair,TrialBrand,Sneakers,11,COP Garden,1,3000,1700,',
    ),
  })
  await save('import')
  await tab('Inventory')
  await p.fill('#find', 'CSV1')
  await act('edit', 'tbody')
  await fill('edit', { quantity: '2', reason: 'Restock test' })
  await save('edit')
  await tab('Sales')
  await act('manual')
  await fill('manual', { filter: 'CSV1' })
  await p.locator('#saleBoxes input').first().check()
  await p.selectOption('#manual [name=channel]', 'Facebook')
  await save('manual')
  await check("select 1 from public.sales where channel='Facebook' and model='Trial pair'")
  await tab('Orders')
  await download('orderCSV')
  await p.selectOption('[name=status]', 'Paid')
  await act('order')
  await act('print')
  await click('[data-id=pack]')
  await act('close')
  for (const stage of ['Preparing', 'Shipped', 'Out for Delivery', 'Delivered', 'Completed']) {
    await act('order')
    await click('[data-id=advance]')
    if (stage === 'Shipped') await fill('transition', { courier: 'Example', waybill: 'Test Waybill' })
    await save('transition')
    await p.waitForSelector('td:text-is("' + stage + '")')
  }
  await check("select 1 from shop.orders where state='Completed' and waybill='Test Waybill'")
  await tab('Customers')
  await act('customer')
  await fill('note', { note: 'Support test' })
  await save('note')
  await check("select 1 from shop.notes where note='Support test'")
  await tab('Promotions')
  for (const kind of ['Banner', 'Fixed', 'Percent', 'Shipping', 'Drop']) {
    await act('offer', '.tools')
    await p.selectOption('#offer [name=kind]', kind)
    await fill('offer', {
      title: 'Test ' + kind,
      starts: '2033-12-01T16:00',
      ends: '2033-12-02T16:00',
      amount: '10',
      voucher: kind === 'Fixed' ? 'TESTCODE' : '',
    })
    if (kind === 'Banner') await p.setInputFiles('#offer [type=file]', 'catalog/logo.png')
    await save('offer')
  }
  await act('toggle', 'tr:has-text("Test Banner")')
  await check("select 1 from shop.offers where title='Test Percent' and starts='2033-12-01 08:00+00'")
  await tab('Settings')
  await act('config')
  await fill('config', { announcement: 'QA preview' })
  await save('config')
  await act('shipping')
  await fill('shipping', { name: 'Local', fee: '125.50' })
  await save('shipping')
  await click('[data-act=method][data-id=Maya]')
  await fill('method', { instructions: 'Test only', account: 'Test merchant' })
  await p.setInputFiles('#method input[type=file]', 'catalog/logo.png')
  await save('method')
  await click('[data-act=page][data-id=about]')
  await fill('page', { body: 'Local preview text' })
  await save('page')
  await p.reload()
  await p.waitForSelector('p:has-text("QA preview")')
  await act('security')
  await act('close')
  for (const t of [
    'Reviews',
    'Requests',
    'Activity',
    'Settings',
    'Inventory',
    'Overview',
    'Products',
    'Sales',
    'Customers',
    'Orders',
    'Promotions',
    'Reservations',
  ]) {
    await tab(t)
    await p.setViewportSize({ width: 360, height: 800 })
    await fit(p)
  }
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1366, 868],
  ]) {
    await p.setViewportSize({ width, height })
    await fit(p)
  }
  console.log('Admin forms, CSV, uploads, print actions, reports and navigation passed')
}
