import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createSampleDB } from './sample-db.mjs'
import { summarize } from '../src/storefront-metrics.js'
import { referral } from '../cloudflare-catalog/analytics.js'
import { analyticsHTML } from '../cloudflare-catalog/web-analytics.mjs'

test('aggregate attribution, internal navigation, date boundaries and rankings', () => {
  const today = '2027-01-02'
  const sample = {
    today,
    rows: [
      { day: today, event: 'page', source: 'Direct', device: 'Mobile', hits: 5 },
      { day: today, event: 'page', source: 'Internal', device: 'Mobile', hits: 4 },
      { day: today, event: 'instagram', item: '', hits: 3 },
      { day: today, event: 'product', item: 'IE5836', hits: 4 },
      { day: today, event: 'wishlist', item: 'IE5836', hits: 2 },
      { day: '2026-12-27', event: 'filter', item: '8', hits: 4 },
      { day: '2026-12-26', event: 'page', source: 'Google', device: 'Desktop', hits: 6 },
      { day: '2026-12-19', event: 'page', source: 'Direct', device: 'Mobile', hits: 100 },
    ],
  }
  const report = summarize(sample, 7)
  assert.deepEqual(report.totals, { visits: 5, page: 9, product: 4, wishlist: 2, bag: 0, instagram: 3 })
  assert.equal(report.series[0].date, '2026-12-27')
  assert.equal(report.series[6].visits, 5)
  assert.deepEqual(report.sources, [['Direct', 5]])
  assert.equal(report.products[0].instagram, 0)
  assert.equal(report.prior.visits, 6)
  assert.deepEqual(report.sizes, [['8', 4]])
  assert.equal(summarize(sample, 1).sizes.length, 0)
  assert.equal(summarize(sample, 30).totals.visits, 111)
})
test('referring URLs become fixed categories and no identifiers are retained', () => {
  const host = 'sneakerturf-ph.pages.dev'
  assert.equal(referral('https://' + host + '/shop?q=search', host), 'Internal')
  assert.equal(referral('https://l.instagram.com/?source=123', host), 'Instagram')
  assert.equal(referral('https://notinstagram.com/', host), 'Other')
  assert.equal(referral('', host), 'Direct')
})
test('manual Cloudflare beacon appears once with a public snippet token only', () => {
  const html = '<body></body>'
  assert.equal(analyticsHTML(html), html)
  assert.throws(() => analyticsHTML(html, 'not-a-site-token'))
  const output = analyticsHTML(html, 'a'.repeat(32))
  assert.equal(output.match(/beacon\.min\.js/g).length, 1)
  assert.match(output, /"spa":false/)
})
test('analytics migration aggregates anonymous events without granting reads or changing stock', async (t) => {
  const db = await createSampleDB()
  t.after(() => db.close())
  const sql = await readFile(new URL('../supabase/storefront_analytics.sql', import.meta.url), 'utf8')
  await db.exec(sql)
  await db.exec(sql)
  const read = async (query) => (await db.query(query)).rows
  const stock = () => read('select id,quantity from inventory order by id')
  const initial = await stock()
  await db.exec('set role anon')
  await assert.rejects(read('select * from storefront_counts'), /permission denied/)
  await assert.rejects(read('select storefront_report(7)'), /permission denied/)
  await db.exec(`
  select storefront_event('product','fd0884 025');
  select storefront_event('product','FD0884 025');
  select storefront_event('filter','6W');
  select storefront_event('page','','Instagram','Mobile');
  select storefront_event('page','','Internal','Desktop');
  select storefront_event('instagram');
  select storefront_event('bag','KI6915');
  select storefront_event('wishlist','KI6915');
  select storefront_event('product','nonexistent');
  select storefront_event('filter','impossible');
  select storefront_event('page','','arbitrary','Mobile');
  select storefront_event('sale','KI6915');
  reset role;
  set role authenticated;
 `)
  await assert.rejects(read('select storefront_report(7)'), /Admin access required/)
  await assert.rejects(read('select * from storefront_counts'), /permission denied/)
  await db.exec("reset role;update members set role='admin';set role authenticated")
  await assert.rejects(read('select storefront_report(42)'), /Invalid date range/)
  const report = (await read('select storefront_report(7) as result'))[0].result
  assert.equal(report.rows.length, 7)
  assert.deepEqual(summarize(report, 7).totals, {
    visits: 1,
    page: 2,
    product: 2,
    bag: 1,
    instagram: 1,
    wishlist: 1,
  })
  await db.exec('reset role;update members set active=false;set role authenticated')
  await assert.rejects(read('select storefront_report(7)'), /Admin access required/)
  await db.exec('reset role')
  assert.deepEqual(await stock(), initial)
})
