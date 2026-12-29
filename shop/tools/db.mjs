import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
export const sql = (name) => readFileSync('supabase/' + name + '.sql', 'utf8')
export async function cluster(dir, port, persistent = false) {
  mkdirSync(dir, { recursive: true })
  const key = resolve(dir, 'pg.key')
  if (!existsSync(key)) writeFileSync(key, randomBytes(24).toString('hex'), { mode: 0o600 })
  const password = readFileSync(key, 'utf8')
  const databaseDir = resolve(dir, 'pg')
  const pgServer = new EmbeddedPostgres({
    databaseDir,
    port,
    password,
    persistent,
    authMethod: 'scram-sha-256',
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    postgresFlags: ['-h', '127.0.0.1'],
    onLog: () => {},
    onError: console.error,
  })
  if (!existsSync(resolve(databaseDir, 'PG_VERSION'))) await pgServer.initialise()
  await pgServer.start()
  const pool = new pg.Pool({ host: '127.0.0.1', user: 'postgres', database: 'postgres', password, port, max: 10 })
  return {
    pool,
    async stop() {
      await pool.end()
      await pgServer.stop()
    },
  }
}
export async function bootstrap(pool) {
  await pool.query(`create role anon; create role authenticated;
 create schema auth; create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 insert into auth.users values('11111111-1111-4111-8111-111111111111','owner@example.test');`)
  for (const name of [
    'schema',
    'upgrade_staff_permissions',
    'add_inventory_images',
    'add_inventory_locations',
    'add_box_labels',
  ])
    await pool.query(sql(name).replace('create extension if not exists pgcrypto;', ''))
  await pool.query("insert into members(user_id,email,role) select id,email,'admin' from auth.users")
}
