import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
export const random = () => randomBytes(32).toString('hex')
export const hash = (x) => createHash('sha256').update(x).digest('hex')
export const check = (ok, message = 'Invalid request', status = 400) => {
  if (!ok) throw Object.assign(new Error(message), { status })
}
export function str(v, max = 160, required = true) {
  check(typeof (v ?? '') === 'string')
  const val = (v ?? '').trim()
  check((!required || val) && val.length <= max, 'Please check required fields and text lengths.')
  return val
}
export function email(v) {
  const a = str(v, 254).toLowerCase()
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a), 'Enter a valid email.')
  return a
}
export function uuid(v) {
  check(typeof v === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v), 'Invalid ID')
  return v
}
export function int(v, max = 100000000, min = 0) {
  check(
    ['number', 'string'].includes(typeof v) &&
      v !== '' &&
      Number.isSafeInteger(Number(v)) &&
      +v >= min &&
      +v <= max,
    'Check the amount or quantity.',
  )
  return +v
}
export const cents = (n) => Math.round(Number(n) * 100)
export function money(v) {
  check(
    ['number', 'string'].includes(typeof v) && /^\d{1,7}(\.\d{1,2})?$/.test(String(v)),
    'Enter a valid peso amount.',
  )
  return cents(v)
}
export function url(v, local = false) {
  const val = str(v, 1400, false)
  if (!val || (local && /^\/media\/[0-9a-f-]{36}$/.test(val))) return val
  check(URL.canParse(val) && new URL(val).protocol === 'https:' && !new URL(val).username, 'Use an HTTPS link.')
  return val
}
export const admin = (u) => check(u?.admin, 'Active administrator sign-in required.', 403)
export const user = (u) => check(u?.id, 'Sign in first.', 401)
export async function tx(pool, work) {
  const db = await pool.connect()
  try {
    await db.query('begin')
    await db.query(
      "set local role turf_shop; set local search_path=shop,public; set local timezone='Asia/Manila'; set local lock_timeout='6s'; set local statement_timeout='15s'",
    )
    // Staging readers can run concurrently but must finish before the fixture reset.
    if (pool.stagingLock) await db.query('select pg_advisory_xact_lock_shared($1)', [pool.stagingLock])
    const rows = async (sql, ...p) => (await db.query(sql, p)).rows
    const one = async (...a) => (await rows(...a))[0]
    const val = await work({ one, rows })
    await db.query('commit')
    return val
  } catch (e) {
    await db.query('rollback')
    throw e
  } finally {
    db.release()
  }
}
export async function audit(d, action, target) {
  await d.rows(
    'insert into audit(actor,action,target) values($1,$2,$3)',
    d.u?.id,
    action,
    String(target ?? '').slice(0, 150),
  )
}
export async function queue(d, to, title, body, link = '') {
  if (to)
    await d.rows('insert into outbox(recipient,subject,body,link) values($1,$2,$3,$4)', to, title, body, link)
}
export async function limit(pool, key, max, seconds) {
  const row = await tx(pool, (d) =>
    d.one(
      `insert into limits values($1,1,now()+$2*interval '1 second')
 on conflict(key) do update set hits=case when limits.expires<=now() then 1 else limits.hits+1 end,
 expires=case when limits.expires<=now() then excluded.expires else limits.expires end returning hits`,
      hash(key),
      seconds,
    ),
  )
  check(row.hits <= max, 'Too many attempts. Please try again later.', 429)
}
export async function identity(d, raw) {
  if (raw && /^[a-f0-9]{64}$/.test(raw)) {
    const u = await d.one(
      `select s.id sid,a.id,a.name,a.email,a.member_id,coalesce(m.active and m.role='admin',false) admin
   from sessions s left join accounts a on a.id=s.account left join public.members m on m.user_id=a.member_id
   where s.id=$1 and expires>now() and (a.member_id is null or m.active and m.role='admin')`,
      hash(raw),
    )
    if (u) return u
  }
  const token = random()
  await d.rows("insert into sessions values($1,null,now()+interval '90 days')", hash(token))
  d.cookie = token
  return { sid: hash(token) }
}
export async function cartId(d) {
  const { id, sid } = d.u
  const field = id ? 'account' : 'guest'
  return (
    await d.one(
      `insert into carts(${field}) values($1) on conflict(${field}) do update set updated=now() returning id`,
      id || sid,
    )
  ).id
}
export async function actor(d, reason) {
  await d.one(
    "select set_config('shop.actor',$1,true), set_config('shop.reason',$2,true), set_config('request.jwt.claim.sub',$3,true)",
    d.u?.id || '',
    reason,
    d.u?.member_id || '',
  )
}
const derive = async (pw, salt) =>
  new Promise((resolve, reject) =>
    scrypt(pw, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, buf) =>
      err ? reject(err) : resolve(buf),
    ),
  )
export async function makePassword(p) {
  check(typeof p === 'string' && p.length >= 12 && p.length <= 160, 'Use a password of 12–160 characters.')
  const salt = random()
  return salt + ':' + (await derive(p, salt)).toString('hex')
}
export async function auth(d, path, b, config) {
  if (path === 'logout') {
    if (d.u.admin) await audit(d, 'Owner sign-out', d.u.id)
    await d.rows('delete from sessions where id=$1', d.u.sid)
    d.cookie = ''
    return {}
  }
  if (path === 'activate') {
    const challenge = await d.one(
      'delete from challenges where id=$1 and expires>now() returning *',
      hash(str(b.token)),
    )
    check(challenge, 'This link is invalid or expired. Request another email.')
    const pass = await makePassword(b.password)
    await d.rows(
      'update accounts set verified=true,password=$2 where id=$1 and member_id is null',
      challenge.account,
      pass,
    )
    await d.rows('delete from challenges where account=$1', challenge.account)
    await d.rows('delete from sessions where account=$1', challenge.account)
    return { message: 'Password saved. Sign in to continue.' }
  }
  if (['ownerChange', 'ownerRecover', 'ownerReset'].includes(path)) return ownerAccess(d, config, path, b)
  const address = email(b.email)
  let acc = await d.one('select * from accounts where email=$1', address)
  if (['signup', 'recover'].includes(path)) {
    check(config.mail || config.local, 'Email setup is pending. Guest checkout remains available.', 503)
    if (!acc && path === 'signup')
      acc = await d.one('insert into accounts(email,name) values($1,$2) returning *', address, str(b.name, 100))
    if (acc && !acc.member_id && (path === 'recover' || !acc.verified)) {
      const key = random()
      await d.rows("insert into challenges values($1,$2,$3,now()+interval '30 minutes')", hash(key), acc.id, path)
      await queue(
        d,
        address,
        path === 'signup' ? 'Verify your email' : 'Reset your password',
        'Use the secure link within 30 minutes to set your password. If you did not request this, ignore this email.',
        '/activate#' + key,
      )
      if (config.staging && path === 'signup')
        return { message: 'Test inbox · No email sent.', activation: '/activate#' + key }
    }
    return {
      message: config.local
        ? 'Local email queued. No email was sent.'
        : 'If eligible, you will receive a link to set your password.',
    }
  }
  check(path === 'login' || path === 'owner')
  const password = b.password
  check(typeof password === 'string' && password.length <= 160 && password.length > 0)
  if (path === 'owner' && !config.local) {
    const data = await verifiedOwner(d, config, address, b)

    acc = await d.one(
      `insert into accounts(email,verified,member_id,name) values($1,true,$2,'Store owner')
  on conflict(member_id) do update set verified=true returning *`,
      'owner+' + data.user.id + '@internal.invalid',
      data.user.id,
    )
  } else {
    const [salt, digest] = (acc?.password || random() + ':' + '0'.repeat(128)).split(':')
    const match = timingSafeEqual(await derive(password, salt), Buffer.from(digest, 'hex'))
    check(match && acc?.verified && !!acc.member_id === (path === 'owner'), 'Email or password incorrect.', 401)
  }
  if (acc.member_id) await audit({ ...d, u: acc }, 'Owner sign-in', acc.id)
  const prev = await cartId(d)
  const token = random()
  await d.rows(
    "insert into sessions values($1,$2,now()+$3*interval '1 hour')",
    hash(token),
    acc.id,
    acc.member_id ? 8 : 168,
  )
  await d.rows('delete from sessions where id=$1', d.u.sid)
  if (!d.u.id && !acc.member_id) {
    const guest = d.u
    d.u = acc
    const next = await cartId(d)
    await d.rows(
      'insert into wishlist select $1,product from wishlist where cart=$2 on conflict do nothing',
      next,
      prev,
    )
    await d.rows(
      'insert into cart_items select $1,variant,qty from cart_items where cart=$2 on conflict(cart,variant) do update set qty=greatest(cart_items.qty,excluded.qty)',
      next,
      prev,
    )
    d.u = guest
  }
  d.cookie = token
  return {}
}

// Session-scoped Auth client. No service role, credentials or provider session in the browser.
function provider(config) {
  return (
    config.ownerProvider ||
    createClient(config.supabase, config.publishable, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }).auth
  )
}
async function verifiedOwner(d, config, address, b, client = provider(config), reset = false) {
  const denied = 'Unable to verify owner access. Check your sign-in details and authenticator code.'
  check(!address.endsWith('.test') && !address.endsWith('.invalid'), denied, 401)
  if (!reset)
    check(typeof b.password === 'string' && b.password.length > 0 && b.password.length <= 160, denied, 401)
  const { data, error } = reset
    ? await client.verifyOtp({ email: address, token: str(b.code, 20), type: 'recovery' })
    : await client.signInWithPassword({ email: address, password: b.password })
  check(!error && data.user?.email_confirmed_at && data.session, denied, 401)
  const member = await d.one(
    "select user_id from public.members where user_id=$1 and active and role='admin'",
    data.user.id,
  )
  check(member, denied, 401)
  const factors = await client.mfa.listFactors()
  check(!factors.error && factors.data, denied, 401)
  const factor = factors.data.totp.find((f) => f.status === 'verified')
  if (factor) {
    check(/^\d{6}$/.test(b.otp || ''), denied, 401)
    const result = await client.mfa.challengeAndVerify({ factorId: factor.id, code: b.otp })
    check(!result.error && result.data?.access_token, denied, 401)
  } else check(!config.requireMfa && !factors.data.all.some((f) => f.status === 'verified'), denied, 401)
  return data
}
async function ownerAccess(d, config, path, b) {
  if (path === 'ownerChange') admin(d.u)
  if (path === 'ownerRecover') {
    check(!config.local, 'Use the local recovery command in the owner guide.')
    const address = email(b.email)
    const member = await d.one(
      "select 1 from public.members where lower(email)=$1 and active and role='admin'",
      address,
    )
    if (member && !address.endsWith('.test')) await provider(config).resetPasswordForEmail(address)
    return {
      message:
        'If eligible, check your email for the recovery code. Contact the store operator if it does not arrive.',
    }
  }
  check(typeof b.next === 'string' && b.next.length >= 12 && b.next.length <= 160, 'Use 12–160 characters.')
  let member
  if (config.local) {
    check(path === 'ownerChange', 'Use the local recovery command in the owner guide.')
    const a = await d.one('select password from accounts where id=$1 for update', d.u.id)
    const [salt, digest] = a.password.split(':')
    check(
      timingSafeEqual(
        await derive(typeof b.password === 'string' && b.password.length <= 160 ? b.password : '', salt),
        Buffer.from(digest, 'hex'),
      ),
      'Check the current password.',
      401,
    )
    await d.rows('update accounts set password=$1 where id=$2', await makePassword(b.next), d.u.id)
    member = d.u.member_id
  } else {
    const client = provider(config)
    const data = await verifiedOwner(d, config, email(b.email), b, client, path === 'ownerReset')
    member = data.user.id
    check(path === 'ownerReset' || member === d.u.member_id, 'Use your own owner account.', 403)
    const result = await client.updateUser({ password: b.next })
    check(!result.error, 'Password change declined. Check password rules and try again.')
    await client.signOut().catch(() => {})
  }
  await d.rows('delete from sessions using accounts where accounts.id=sessions.account and member_id=$1', member)
  await audit(d, path === 'ownerChange' ? 'Owner password changed' : 'Owner password recovered', member)
  d.cookie = ''
  return { message: 'Password updated. Sign in again.' }
}
