import express from 'express'
import { build } from 'vite'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSampleDB } from '../tests/sample-db.mjs'
import { loadStock } from '../cloudflare-catalog/stock.js'

const dir = resolve('output/playwright/analytics')
const read = (path) => readFileSync(path, 'utf8')
let { VITE_SUPABASE_URL: origin, VITE_SUPABASE_ANON_KEY: key } = process.env
if (!origin && !key) {
  const config = read('catalog/config.js')
  origin = config.match(/url:\s*['"]([^'"]+)['"]/)?.[1]
  key = config.match(/key:\s*['"]([^'"]+)['"]/)?.[1]
}
origin = origin?.replace(/\/$/, '')
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origin) || !key?.startsWith('sb_publishable_'))
  throw Error('Local preview needs the public feed config')
const db = await createSampleDB()
await db.exec(read('supabase/storefront_analytics.sql'))
await db.exec("update members set role='admin' where user_id=auth.uid()")
const items = await loadStock({ origin, key })
const shoes = items.map((p) => ({ model: p.title, sku: p.code, image_url: p.images[0] }))
for (const p of items)
  for (const v of p.variants)
    await db.query('insert into inventory(model,sku,size,price,cost,quantity) values($1,$2,$3,$4,0,0)', [
      p.title,
      p.code,
      v.size,
      v.net / 100,
    ])
const selected = ['IE5836', 'FD0884 025', 'KI6918', 'M1906RA', 'KI6915', 'KK3680', 'B75806', 'KK3677']
  .map((code) => items.find((p) => p.code === code))
  .filter(Boolean)
const seed = []
for (let i = 0; i < 60; i++) {
  const trend = [173, 268, 211, 149, 185, 152, 112, 143, 178, 151, 116, 152, 128, 97][i % 14]
  function add(event, hits, item = '', source = '', device = '') {
    if (hits > 0) seed.push({ ago: i, event, item, source, device, hits })
  }
  for (const [src, f] of Object.entries({
    Instagram: 0.61,
    Direct: 0.22,
    Facebook: 0.11,
    Google: 0.06,
    Internal: 1.72,
  })) {
    for (const [dev, ratio] of Object.entries({ Mobile: 0.79, Desktop: 0.17, Tablet: 0.04 }))
      add('page', Math.round(trend * f * ratio), '', src, dev)
  }
  selected.forEach((p, j) => {
    const views = Math.round(
      trend * [0.26, 0.19, 0.15, 0.12, 0.1, 0.08, 0.06, 0.04][j] * (1 + 0.2 * Math.sin(j + i)),
    )
    add('product', views, p.id)
    add('wishlist', Math.round(views * (0.14 + (j % 3) * 0.05)), p.id)
    add('bag', Math.round(views * (0.08 + ((i + j) % 3) * 0.04)), p.id)
    add('instagram', Math.round(views * (0.035 + (j % 3) * 0.019)), p.id)
  })
  add('instagram', Math.round(trend * 0.022))
  ;['8', '9', '7.5', '8.5', '6W', '10'].forEach((size, j) =>
    add('filter', Math.round(trend * (0.084 - j * 0.012)), size),
  )
}
await db.query(
  `insert into storefront_counts(day,event,item,source,device,hits)
select (now() at time zone 'Asia/Manila')::date-ago,event,item,source,device,hits from jsonb_to_recordset($1::jsonb)
as x(ago int,event text,item text,source text,device text,hits int)`,
  [JSON.stringify(seed)],
)
execFileSync(process.execPath, ['cloudflare-catalog/build.mjs', '--analytics-preview'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_SUPABASE_URL: origin, VITE_SUPABASE_ANON_KEY: key },
})
await build({
  mode: 'analytics-preview',
  configFile: false,
  envFile: false,
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://127.0.0.1:5198'),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('local'),
  },
  plugins: [
    {
      name: 'local-only-database',
      enforce: 'pre',
      resolveId(id) {
        if (id === '@supabase/supabase-js') return resolve('tools/preview-client.js')
      },
    },
  ],
  build: { outDir: dir + '/hub' },
})
const hub = express(),
  store = express()
for (const [app, port] of [
  [hub, 5198],
  [store, 5199],
]) {
  app.use((req, res, next) => {
    if (req.headers.host !== '127.0.0.1:' + port) return res.sendStatus(403)
    res.set('Cache-Control', 'no-store')
    next()
  })
}
hub.get('/favicon.ico', (req, res) => res.sendFile(resolve('catalog/logo.png')))
hub.get('/report', async (req, res) => {
  const rows = await db.query('select public.storefront_report($1) as report', [Number(req.query.days)])
  res.json(rows.rows[0].report)
})
hub.get('/items.js', (req, res) => res.type('js').send('window.previewItems=' + JSON.stringify(shoes)))
hub.get('/', (req, res) =>
  res
    .type('html')
    .send(
      read(dir + '/hub/index.html').replace(
        '<head>',
        '<head><script src="/items.js"></script><style>.nav:not(.active),#logout{opacity:.52;cursor:default;pointer-events:none}</style>',
      ),
    ),
)
hub.use(express.static(dir + '/hub'))
store.post('/rest/v1/rpc/storefront_event', express.json({ limit: '2kb' }), async (req, res) => {
  if (req.headers.origin !== 'http://127.0.0.1:5199') return res.sendStatus(403)
  const { p_event, p_item, p_source, p_device } = req.body
  await db.query('select public.storefront_event($1,$2,$3,$4)', [p_event, p_item, p_source, p_device])
  res.status(204).end()
})
store.use(express.static(dir + '/catalog'))
store.get('/{*path}', (req, res) => res.sendFile(dir + '/catalog/index.html'))
hub.listen(5198, '127.0.0.1', () => console.log('Local sample dashboard http://127.0.0.1:5198/'))
store.listen(5199, '127.0.0.1', () => console.log('Local test catalog http://127.0.0.1:5199/'))
