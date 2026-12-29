// Independent, loopback-only application process against the disposable test database.
import pg from 'pg'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { start } from '../shop/server.mjs'
const pool = new pg.Pool({
  host: '127.0.0.1',
  port: 55466,
  database: 'postgres',
  user: 'postgres',
  password: readFileSync(join(process.argv[2], 'pg.key'), 'utf8'),
})
const server = start(pool, { origin: 'http://127.0.0.1:5192', port: 5192, local: true })
server.once('listening', () => process.send('ready'))
process.once('message', async () => {
  server.stopLive()
  server.close(async () => {
    await pool.end()
    process.disconnect()
  })
})
