import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'vite'
import { analyticsHTML } from './web-analytics.mjs'
import express from 'express'

const preview = process.argv.includes('--preview')
const local = process.argv.includes('--analytics-preview')
let { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = process.env
// Local previews can reuse the original catalog's public settings without executing that script.
if ((preview || local) && !url && !key) {
  const config = readFileSync('catalog/config.js', 'utf8')
  url = config.match(/url:\s*['"]([^'"]+)['"]/)?.[1]
  key = config.match(/key:\s*['"]([^'"]+)['"]/)?.[1]
}
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !/^sb_publishable_[\w-]+$/.test(key)) {
  throw Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (sb_publishable_ only).')
}
const origin = new URL(url).origin
const out = resolve(local ? 'output/playwright/analytics/catalog' : 'catalog-dist')
await build({
  configFile: false,
  publicDir: false,
  envFile: false,
  define: { __PUBLIC_FEED__: JSON.stringify({ origin, key }), __LOCAL_ANALYTICS__: JSON.stringify(local) },
  build: {
    outDir: out,
    lib: { entry: 'cloudflare-catalog/catalog.js', formats: ['es'], fileName: () => 'catalog.js' },
  },
})
// Only these files go to Cloudflare. Never upload the repository root.
function copy(source, destination, pattern) {
  mkdirSync(resolve(out, destination), { recursive: true })
  for (const file of readdirSync(source).filter((x) => pattern.test(x))) {
    copyFileSync(source + '/' + file, resolve(out, destination, file))
  }
}
copy('cloudflare-catalog', '', /^store\.css$/)
const html = readFileSync('cloudflare-catalog/index.html', 'utf8')
writeFileSync(
  resolve(out, 'index.html'),
  analyticsHTML(html, preview || local ? '' : process.env.CF_WEB_ANALYTICS_TOKEN),
)
copy('catalog', '', /^(logo\.png|catalog\.css)$/)
copy('catalog/assets', 'assets', /^(vomero\.webp|.*\.woff2|.*LICENSE\.txt)$/)
copy('shop/web', 'ui', /^(theme\.js|icons\.svg|shop\.css|landing\.css|.*\.woff2|.*LICENSE\.txt)$/)
const headers = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com " +
    origin +
    "; img-src 'self' https: data:; frame-src https://www.google.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Cache-Control': 'public, no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}
writeFileSync(
  resolve(out, '_headers'),
  '/*\n' +
    Object.entries(headers)
      .map(([k, v]) => '  ' + k + ': ' + v + '\n')
      .join(''),
)
if (preview) {
  const app = express()
  app.use((req, res, next) => {
    res.set(headers)
    next()
  })
  app.use(express.static(out, { cacheControl: false }))
  app.get('/{*path}', (req, res) =>
    req.accepts('html') ? res.sendFile(resolve(out, 'index.html'), { cacheControl: false }) : res.sendStatus(404),
  )
  app.listen(5196, '127.0.0.1', () => console.log('Local storefront http://127.0.0.1:5196/'))
}
