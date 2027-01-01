// Offline storefront preview with the bundled sample catalog. No external database or tester login.
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bootstrap, cluster, sql } from './db.mjs'
import { start } from '../server.mjs'

if (process.env.NODE_ENV === 'production') throw Error('Local preview disabled in production')
const origin = 'http://127.0.0.1:5193'
const db = await cluster(mkdtempSync(join(tmpdir(), 'turf-demo-')), 55470)
const { pool } = db
try {
  await bootstrap(pool)
  for (const name of ['commerce', 'commerce_events', 'payment_reservations']) await pool.query(sql(name))
  const items = JSON.parse(readFileSync('staging/catalog.json', 'utf8'))
  await pool.query("insert into shop.brands values ('Jordan') on conflict do nothing")
  const seen = new Set()
  const first = ['IE5836', 'FD0884025', 'KI6918', 'M1906RA']
  for (const item of items) {
    const { model, sku, size, price, code, brand } = item
    const {
      rows: [{ shop_product: id }],
    } = await pool.query(
      "insert into public.inventory(model,sku,size,location,quantity,cost,price) values($1,$2,$3,'Warehouse',1,0,$4) returning shop_product",
      [model, sku, size, price],
    )
    if (seen.has(code)) continue
    seen.add(code)
    const image = readFileSync('staging/pairs/' + code + '.webp')
    await pool.query(
      `with photo as (insert into shop.media(scope,data) values('product',$2) returning id)
      insert into shop.photos(product,url,position) select $1,'/media/'||id,0 from photo`,
      [id, image],
    )
    await pool.query(
      "update shop.products set brand=$2,featured=$3,created=now()-$4*interval '1 hour' where id=$1",
      [id, brand, first.includes(code), first.includes(code) ? first.indexOf(code) : seen.size + 4],
    )
  }
  await pool.query('update shop.settings set config=config||$1::jsonb', [
    {
      announcement: 'Sample inventory',
      address: 'Dasmariñas City, Cavite',
      contact: 'Sneaker Turf PH',
      instagram: 'https://www.instagram.com/sneaker_turf/',
      open: false,
    },
  ])
  const server = start(pool, { local: true, origin, port: 5193, manualCheckout: false })
  server.once('listening', () => console.log('Storefront preview', origin + '/shop'))
  const shutdown = () => {
    server.stopLive()
    server.close(() => db.stop())
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
} catch (error) {
  await db.stop()
  throw error
}
