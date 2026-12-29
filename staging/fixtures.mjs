import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import pg from 'pg'
import EmbeddedPostgres from 'embedded-postgres'
import { bootstrap, sql } from '../shop/tools/db.mjs'
import { admin, check, random, hash, makePassword, tx, identity, audit } from '../shop/core.mjs'
import { cart, checkout, expire } from '../shop/checkout.mjs'
import { maintain } from '../shop/store.mjs'
const items = JSON.parse(readFileSync('staging/catalog.json', 'utf8'))
const port = 55472
const stagingLock = 20261229
const brand = 'Sneaker Turf PH'
export function validateEnvironment() {
  const forbidden =
    /^(?:PG(?:HOST|USER|PORT|PASSWORD|DATABASE|SERVICE|SERVICEFILE|SSLMODE|HOSTADDR|PASSFILE)|(?:VITE_|NEXT_PUBLIC_)?(?:SUPABASE_|DATABASE_URL|POSTGRES_|STORE_|RESEND_|MAIL_FROM|STRIPE_|PAYMONGO_|PAYMENT_|TUNNEL_|CLOUDFLARE_|VERCEL))/i
  check(
    process.env.NODE_ENV !== 'production' &&
      !Object.keys(process.env).some((k) => forbidden.test(k) && process.env[k]),
    'Refusing staging with external service configuration.',
  )
}
export function credentials(root) {
  const auth = []
  for (const [id, email] of [
    ['developer', 'developer@turf.test'],
    ['owner', 'partner@turf.test'],
    ['customer', 'customer@turf.test'],
  ]) {
    const file = join(root, id + '.json')
    if (!existsSync(file)) {
      check(
        !existsSync(join(root, 'pg', 'PG_VERSION')),
        'Missing private credentials. Restore the staging folder.',
      )
      writeFileSync(
        file,
        JSON.stringify(
          {
            ...(id === 'customer' ? {} : { tester: id, accessKey: random().slice(0, 32) }),
            email,
            password: random().slice(0, 28),
          },
          null,
          2,
        ),
        { mode: 0o600, flag: 'wx' },
      )
    }
    const a = JSON.parse(readFileSync(file, 'utf8'))
    check(
      a.email === email &&
        a.password?.length >= 24 &&
        (id === 'customer' || (a.tester === id && a.accessKey?.length === 32)),
    )
    auth.push(a)
  }
  return auth
}
async function media(c, scope, data) {
  const { rows } = await c.query('insert into shop.media(scope,data) values($1,$2) returning id', [scope, data])
  return '/media/' + rows[0].id
}
async function defaults(c) {
  const qr = await media(c, 'payment', await sharp('staging/demo.webp').toBuffer())
  const payments = ['GCash', 'Maya', 'Bank transfer', 'COD', 'Pickup'].map((type, i) => ({
    type,
    active: true,
    fee: type === 'COD' ? 2500 : 0,
    ...(i < 3
      ? {
          account: 'SIMULATION ONLY · TURF-DEMO',
          qr,
          instructions: 'Do not pay. Use a fictional reference and one of the sample images below.',
        }
      : { instructions: 'Simulated collection only. Do not pay.' }),
  }))
  const shipping = ['Metro Manila', 'Provincial', 'Same-day', 'Pickup'].map((type, i) => ({
    type,
    name: type,
    id: 'sample' + i,
    active: true,
    minimum: 0,
    fee: [8900, 16500, 20000, 0][i],
    cities: i === 2 ? 'Dasmariñas,Manila' : '',
    instructions: i === 3 ? 'Test pickup only · Wait for Ready for Pickup.' : '',
  }))
  await c.query('update shop.settings set config=$1', [
    {
      open: true,
      threshold: 1,
      minutes: 30,
      reviewMinutes: 1440,
      instagram: 'https://www.instagram.com/sneaker_turf/',
      facebook: '',
      messenger: '',
      pages: {},
      announcement: '',
      contact: 'Sneaker Turf PH',
      address: 'Dasmariñas City, Cavite',
      payments,
      shipping,
      alerts: 'alerts@turf.test',
    },
  ])
}
async function reset(c) {
  await c.query(
    `truncate shop.events,shop.payments,shop.lines,shop.cart_items,shop.wishlist,shop.orders,shop.carts,shop.reviews,shop.restocks,shop.photos,shop.media,shop.offers,shop.products,shop.requests,shop.outbox,shop.movements,shop.notes,shop.addresses,shop.challenges,public.inventory_boxes,public.sales,public.inventory restart identity`,
  )
  await c.query("delete from shop.accounts where member_id is null and email<>'customer@turf.test'")
  await c.query("insert into shop.brands values ('Jordan') on conflict do nothing")
  await defaults(c)
  const seen = new Set()
  for (const [i, p] of items.entries()) {
    const quantity = ['FZ1519600', 'IH0296400'].includes(p.code) || i === 9 ? 0 : (i % 3) + 1
    const {
      rows: [{ shop_product: id }],
    } = await c.query(
      `insert into public.inventory(model,sku,size,location,quantity,cost,price,created_at)
  values($1,$2,$3,$4,$5,$6,$7,now()-$8*interval '1 hour') returning shop_product`,
      [
        p.model,
        p.sku,
        p.size,
        i % 4 === 1 ? 'COP Garden' : 'Warehouse',
        quantity,
        Math.round(p.price * 0.56),
        p.price,
        i,
      ],
    )
    if (!seen.has(p.code)) {
      seen.add(p.code)
      const path = await media(c, 'product', readFileSync('staging/pairs/' + p.code + '.webp'))
      await c.query('insert into shop.photos values($1,$2,0)', [id, path])
      await c.query('update shop.products set brand=$1,featured=$2 where id=$3', [
        p.brand,
        ['FD0884025', 'B75806', 'KI6918', 'M1906RA'].includes(p.code),
        id,
      ])
    }
  }
  await c.query(`insert into shop.offers(title,kind,amount,starts,ends,brand,voucher) values
 ('Test markdown','Percent',10,now()-interval '1 day',now()+interval '90 days','Adidas',null),
 ('Test voucher','Fixed',10000,now()-interval '1 day',now()+interval '90 days',null,'TURF100')`)
}
async function marker(c, root) {
  const {
    rows: [r],
  } = await c.query(
    'select host(inet_server_addr()) host,inet_server_port() port,current_database() db, (select token from public.staging_guard) token',
  )
  check(
    r.host === '127.0.0.1' &&
      r.port === port &&
      r.db === 'postgres' &&
      r.token === hash(readFileSync(join(root, 'pg.key'), 'utf8')),
    'Staging identity mismatch',
  )
}
async function isolated(pool, root, fn) {
  // A read from another tester can overlap TRUNCATE. Retry only rolled-back lock failures.
  for (let i = 0; ; i++) {
    try {
      return await transaction(pool, root, fn)
    } catch (err) {
      if (!['40P01', '55P03'].includes(err.code) || i >= 2) throw err
      await new Promise((resolve) => setTimeout(resolve, 150 * (i + 1)))
    }
  }
}
async function transaction(pool, root, fn) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    await marker(c, root)
    await c.query("set local lock_timeout='4s'")
    await c.query('select pg_advisory_xact_lock($1)', [stagingLock])
    const result = await fn(c)
    await c.query('commit')
    return result
  } catch (e) {
    await c.query('rollback')
    throw e
  } finally {
    c.release()
  }
}
// Use native pg_ctl for a checkpointed Windows shutdown. The embedded
// library's taskkill-based stop can leave an orphaned IO worker on Windows.
async function stagingCluster(root, fresh) {
  const databaseDir = join(root, 'pg'),
    key = join(root, 'pg.key')
  check(!existsSync(databaseDir) || realpathSync(databaseDir) === databaseDir, 'Unexpected staging data directory')
  if (fresh && !existsSync(key)) writeFileSync(key, random(), { flag: 'wx', mode: 0o600 })
  const password = readFileSync(key, 'utf8')
  if (fresh) {
    const server = new EmbeddedPostgres({
      databaseDir,
      port,
      password,
      persistent: true,
      authMethod: 'scram-sha-256',
      initdbFlags: ['--encoding=UTF8', '--locale=C'],
      onLog: () => {},
      onError: () => {},
    })
    await server.initialise()
  }
  const control = (...args) =>
    execFileSync(
      resolve('node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe'),
      ['-D', databaseDir, '-w', '-t', '25', ...args],
      { stdio: 'ignore', windowsHide: true },
    )
  control('-l', join(root, 'postgres.log'), '-o', '-h 127.0.0.1 -p ' + port + ' -c io_method=sync', 'start')
  const pool = new pg.Pool({ host: '127.0.0.1', user: 'postgres', database: 'postgres', password, port, max: 10 })
  return {
    pool,
    async stop() {
      await pool.end()
      control('-m', 'fast', 'stop')
    },
  }
}
export async function database(root, accounts) {
  validateEnvironment()
  const fresh = !existsSync(join(root, 'pg', 'PG_VERSION'))
  const db = await stagingCluster(root, fresh)
  const { pool } = db
  pool.stagingLock = stagingLock
  try {
    const {
      rows: [info],
    } = await pool.query("select inet_server_port() port,current_setting('data_directory') dir")

    check(
      info.port === port && realpathSync(info.dir) === realpathSync(join(root, 'pg')),
      'Unexpected local cluster',
    )
    if (fresh) {
      await bootstrap(pool)
      for (const name of ['commerce', 'commerce_events', 'payment_reservations']) await pool.query(sql(name))
      await pool.query('create table public.staging_guard(token text primary key)')
      await pool.query('insert into public.staging_guard values($1)', [
        hash(readFileSync(join(root, 'pg.key'), 'utf8')),
      ])
      await isolated(pool, root, async (c) => {
        await c.query('update public.members set active=false')
        for (const a of accounts) {
          const member = a.tester ? randomUUID() : null
          if (member) {
            await c.query('insert into auth.users values($1,$2)', [member, a.email])
            await c.query("insert into public.members(user_id,email,role) values($1,$2,'admin')", [
              member,
              a.email,
            ])
          }
          await c.query(
            'insert into shop.accounts(email,name,verified,member_id,password) values($1,$2,true,$3,$4)',
            [a.email, a.tester || 'Sample customer', member, await makePassword(a.password)],
          )
        }
        await reset(c)
      })
    }
    await marker(pool, root)
    await maintain(pool, { local: true })
    const sweep = setInterval(
      () => maintain(pool, { local: true }).catch(() => console.error('Staging maintenance needs attention')),
      30000,
    )
    return {
      pool,
      stop: async () => {
        clearInterval(sweep)
        await db.stop()
      },
      async lab(cookie, b) {
        const actor = await tx(pool, async (d) => {
          const u = await identity(d, cookie)
          admin(u)
          return u
        })
        check(b.confirmed === true, 'Confirm this staging action.')
        const task = b.task
        let result = {}
        if (task === 'order') {
          const key = randomUUID()
          result = await tx(pool, async (d) => {
            d.u = await identity(d)
            const v = await d.one(
              'select id from public.inventory where quantity>0 and shop_online and price>0 order by quantity desc limit 1',
            )
            check(v, 'No test stock available.')
            await cart(d, 'change', { id: v.id, qty: 1 })
            const form = {
              name: 'Demo shopper',
              mobile: '09170000000',
              region: 'NCR',
              city: 'Manila',
              street: 'Sample St',
              barangay: 'Demo',
              province: 'Metro Manila',
              postal: '1000',
              email: key + '@turf.test',
              shipping: 'sample0',
              payment: 'GCash',
            }
            const q = await checkout(d, form)
            return checkout(d, { ...form, request: key, total: q.total, lines: q.lines }, true)
          })
        } else
          await isolated(pool, root, async (c) => {
            if (task === 'reset') await reset(c)
            else if (task === 'defaults') await defaults(c)
            else if (task === 'expire') {
              const change = await c.query(
                "update shop.orders o set created=created-interval '31 minutes',expires=expires-interval '31 minutes' where ref=$1 and state='Awaiting Payment' and payment='Awaiting Payment' and stock='held' and not exists(select 1 from shop.payments where purchase=o.id)",
                [b.ref],
              )
              check(change.rowCount === 1, 'Select an unpaid transfer without proof.')
            } else if (task === 'customer') {
              const address = 'sample-' + random().slice(0, 8) + '@turf.test'
              await c.query(
                "insert into shop.accounts(email,name,verified,password) values($1,'Demo shopper',true,$2)",
                [address, await makePassword(random())],
              )
              result = { message: 'Sample customer created · ' + address }
            } else check(false, 'Unknown testing action.')
          })
        if (task === 'expire') await expire(pool)
        await tx(pool, (d) => audit({ ...d, u: actor }, 'Test lab · ' + task, result.ref || b.ref || brand))
        return result
      },
    }
  } catch (e) {
    await db.stop()
    throw e
  }
}
