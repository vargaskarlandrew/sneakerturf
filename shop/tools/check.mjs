import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
assert(Number(process.versions.node.split('.')[0]) >= 24, 'Use Node 24 or newer')
const files = readdirSync('shop', { recursive: true })
for (const rel of files.filter((x) => /\.[mc]?js$/.test(x))) {
  execFileSync(process.execPath, ['--check', 'shop/' + rel])
  if (rel.startsWith('web')) {
    const text = readFileSync('shop/' + rel, 'utf8')
    assert(
      !/service_role|DATABASE_URL|RESEND_API_KEY|workers\.dev|SUPABASE_PUBLISHABLE_KEY/i.test(text),
      'Review client bundle ' + rel,
    )
  }
}
for (const f of [
  'catalog/logo.png',
  'catalog/catalog.css',
  'catalog/assets/vomero.webp',
  'catalog/assets/christmas-2026.webp',
  'supabase/commerce.sql',
  'supabase/commerce_events.sql',
  'supabase/payment_reservations.sql',
  'shop/web/icons.svg',
])
  assert(existsSync(f), f)
await import('../server.mjs')
console.log('Store modules, runtime dependencies and static assets checked.')
