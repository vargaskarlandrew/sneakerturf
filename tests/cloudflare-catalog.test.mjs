import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../cloudflare-catalog/worker.mjs'
import pages from '../cloudflare-catalog/pages/_worker.js'

test('legacy URLs preserve encoded links and never change the destination host', async () => {
  for (const path of ['/', '/shop?q=New+Balance&size=6%20W', '/sneakers/FD0884%20025', '//example.com/']) {
    const res = await worker.fetch(new Request('https://catalog.example.workers.dev' + path), {})
    assert.equal(res.status, 308)
    assert.equal(res.headers.get('location'), 'https://sneakerturf-ph.pages.dev' + path)
  }
})

test('Pages reaches the catalog through its service binding without redirecting', async () => {
  const url = 'https://sneakerturf-ph.pages.dev/shop?q=Adidas'
  const ASSETS = { fetch: req => new Response(req.url) }
  const CATALOG = { fetch: (input, opts) => worker.fetch(new Request(input, opts), { ASSETS }) }
  const res = await pages.fetch(new Request(url), { CATALOG })
  assert.equal(res.status, 200)
  assert.equal(await res.text(), url)
})
import { inventory, loadStock } from '../cloudflare-catalog/stock.js'
import { stockSpreads } from '../shop/web/landing.js'

const row = {
  model: 'Adidas Samba Black',
  sku: 'AB 123',
  price: '3495',
  size: '6w',
  image_url: 'https://example.org/black.jpg',
}
test('public catalog groups by SKU and keeps per-size peso prices and stable bag links', () => {
  const rows = [row, { ...row, sku: ' ab 123 ', size: '7', price: 3595.5 }, { ...row, size: '6W' }]
  const items = inventory(rows)
  assert.equal(items.length, 1)
  assert.deepEqual(
    items[0].variants.map((v) => [v.size, v.net]),
    [
      ['6W', 349500],
      ['7', 359550],
    ],
  )
  assert.deepEqual(items, inventory(rows.reverse()))
  const repriced = inventory([{ ...row, model: 'Adidas Samba Black White', price: 3695 }])
  assert.equal(repriced[0].variants[0].id, items[0].variants[0].id)
  assert.equal(
    repriced[0].variants.some((v) => v.id === items[0].variants[1].id),
    false,
  )
})
test('unlisted products and unsafe images are excluded from rotation', () => {
  const other = { ...row, model: 'Adidas Samba Red', sku: 'B' }
  const spreads = (rows) => stockSpreads(inventory(rows), (p) => p.variants.length)
  assert.equal(spreads([row, other]).length, 1)
  assert.equal(spreads([row]).length, 0)
  assert.equal(spreads([row, { ...other, image_url: 'javascript:test' }]).length, 0)
  assert.deepEqual(
    inventory([
      { ...row, price: null },
      { ...row, size: '' },
    ]),
    [],
  )
  assert.throws(() => inventory({}))
})
test('stock refresh uses only the public RPC and reports outages', async (t) => {
  const stub = t.mock.method(globalThis, 'fetch', async () => Response.json([row]))
  const feed = { origin: 'https://example.supabase.co', key: 'test-key' }
  assert.deepEqual(await loadStock(feed), inventory([row]))
  const [url, options] = stub.mock.calls[0].arguments
  assert.equal(url, feed.origin + '/rest/v1/rpc/sneakerturf_catalog_v1')
  assert.equal(options.body, '{}')
  assert.equal(options.credentials, 'omit')
  assert.equal(options.cache, 'no-store')
  stub.mock.mockImplementation(async () => new Response(null, { status: 503 }))
  await assert.rejects(loadStock(feed))
})
