import { homedir } from 'node:os'
import { join } from 'node:path'
import { cluster, bootstrap, sql } from './db.mjs'
import { start } from '../server.mjs'
import { random, makePassword } from '../core.mjs'
import { existsSync, writeFileSync } from 'node:fs'

async function examples() {
  if (process.env.STORE_PREVIEW_PUBLIC_SEED !== 'true' || !existsSync('catalog/config.js')) return []
  globalThis.window = {}
  await import('../../catalog/config.js')
  const { url, key } = window.CATALOG_CONFIG
  delete globalThis.window
  const r = await fetch(new URL('/rest/v1/rpc/sneakerturf_catalog_v1', url), {
    method: 'POST',
    body: '{}',
    signal: AbortSignal.timeout(12000),
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      ...(key.startsWith('ey') ? { Authorization: 'Bearer ' + key } : {}),
    },
  })
  if (!r.ok) throw Error('Catalog unavailable')
  return r.json()
}
if (process.env.NODE_ENV === 'production') throw Error('Local preview disabled in production')
const dir = join(homedir(), '.sneaker-turf-preview')
const db = await cluster(dir, 55469, true)
const { pool } = db
try {
  if (!(await pool.query("select to_regclass('shop.settings') ready")).rows[0].ready) {
    if (!(await pool.query("select to_regclass('public.inventory') ready")).rows[0].ready) await bootstrap(pool)
    const rows = await examples().catch(() => [])
    for (const p of rows)
      await pool.query(
        'insert into inventory(model,sku,size,quantity,cost,price,image_url) values($1,$2,$3,1,0,$4,$5) on conflict do nothing',
        [p.model, p.sku, p.size, p.price, p.image_url],
      )
    console.log(rows.length, 'public catalog rows for isolated preview, ONE example unit per row and zero costs.')
    const password = random().slice(0, 22)
    const payments = ['GCash', 'Maya', 'Bank transfer', 'COD', 'Pickup'].map((type) => ({
      type,
      active: true,
      instructions: 'Local test only. Do not send money.',
    }))
    const shipping = ['Metro Manila', 'Provincial', 'Same-day', 'Pickup'].map((type, i) => ({
      id: 'local' + i,
      type,
      name: type,
      minimum: 0,
      active: true,
      fee: [9500, 18000, 22000, 0][i],
      cities: i === 2 ? 'Dasmariñas' : '',
    }))
    await pool.query(sql('commerce'))
    await pool.query(
      "insert into shop.accounts(email,name,member_id,verified,password) select email,'Local owner',user_id,true,$1 from members",
      [await makePassword(password)],
    )
    writeFileSync(join(dir, 'owner.txt'), 'Local preview only\nowner@example.test\n' + password + '\n', {
      mode: 0o600,
    })
    await pool.query('update shop.settings set config=config||$1::jsonb', [
      { open: true, payments, shipping, announcement: 'Test orders only · No real payments or delivery' },
    ])
  }
  if (!(await pool.query("select to_regprocedure('shop.signal_change()') ready")).rows[0].ready)
    await pool.query(sql('commerce_events'))
  if (!(await pool.query("select to_regprocedure('shop.business_time()') ready")).rows[0].ready)
    await pool.query(sql('payment_reservations'))
  let supabase
  if (existsSync('catalog/config.js')) {
    globalThis.window = {}
    await import('../../catalog/config.js?thumbs')
    if (window.CATALOG_CONFIG?.url) supabase = new URL(window.CATALOG_CONFIG.url).origin
    delete globalThis.window
  }
  const server = start(pool, { supabase, origin: 'http://127.0.0.1:5190', port: 5190, local: true })
  const shutdown = () => {
    server.stopLive()
    server.close(() => db.stop())
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
} catch (e) {
  await db.stop()
  throw e
}
