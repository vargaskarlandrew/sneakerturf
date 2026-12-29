// Invoked deliberately by the local machine owner. No address, account or provider arguments.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import pg from 'pg'
import { random, makePassword } from '../core.mjs'
if (process.env.NODE_ENV === 'production' || !process.argv.includes('--confirm-local'))
  throw Error('Local confirmation required.')
const root = join(homedir(), '.sneaker-turf-preview')
const client = new pg.Client({
  host: '127.0.0.1',
  database: 'postgres',
  user: 'postgres',
  port: 55469,
  password: readFileSync(join(root, 'pg.key'), 'utf8'),
})
await client.connect()
try {
  await client.query('begin')
  const password = random().slice(0, 22)
  const a = await client.query(
    "update shop.accounts set password=$1 where email='owner@example.test' and member_id='11111111-1111-4111-8111-111111111111' returning id",
    [await makePassword(password)],
  )
  if (a.rowCount !== 1) throw Error('Preview account unavailable')
  await client.query('delete from shop.sessions where account=$1', [a.rows[0].id])
  const temp = join(root, 'owner-' + random() + '.tmp')
  writeFileSync(temp, 'Local preview only\nowner@example.test\n' + password + '\n', { mode: 0o600, flag: 'wx' })
  await client.query('commit')
  renameSync(temp, join(root, 'owner.txt'))
  console.log('Local sessions ended. Open the updated private preview file.')
} finally {
  await client.end()
}
