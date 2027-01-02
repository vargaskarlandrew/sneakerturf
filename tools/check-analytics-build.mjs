import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'

// Check the shipped assets as well as the source-level tests. A removed
// navigation entry or disconnected import can otherwise pass unit tests.
const read = path => readFileSync(path, 'utf8')
const target = process.argv[2]
if (target === 'hub') {
  const js = readdirSync('dist/assets').filter(name => name.endsWith('.js'))
    .map(name => read('dist/assets/' + name)).join('\n')
  for (const marker of ['Sales Analytics', 'Export CSV', 'Storefront Analytics', 'storefront_report']) {
    assert.ok(js.includes(marker), 'Missing dashboard feature in production assets: ' + marker)
  }
} else if (target === 'catalog') {
  assert.ok(read('catalog-dist/catalog.js').includes('/rest/v1/rpc/storefront_event'),
    'Missing storefront event tracking in the catalog bundle')
  const html = read('catalog-dist/index.html')
  const beacons = html.match(/static\.cloudflareinsights\.com\/beacon\.min\.js/g) || []
  // This Worker uses manual installation. Local builds can omit the beacon.
  if (process.env.WORKERS_CI || process.env.CF_WEB_ANALYTICS_TOKEN) {
    assert.equal(beacons.length, 1, 'Expected one manual beacon. Check CF_WEB_ANALYTICS_TOKEN in Worker build settings.')
  } else {
    assert.equal(beacons.length, 0, 'Unexpected hardcoded Cloudflare beacon')
  }
} else {
  throw Error('Choose hub or catalog')
}
