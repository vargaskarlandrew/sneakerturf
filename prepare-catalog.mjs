import { cpSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs'
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = process.env
if (!url || new URL(url).protocol !== 'https:' || !key?.startsWith('sb_publishable_'))
  throw Error('Supply an HTTPS Supabase URL and public publishable key')
mkdirSync('catalog-public', {recursive:true})
for (const file of ['robots.txt','sitemap.xml','catalog.css','size.js','app.js','index.html','logo.png'])
  copyFileSync('catalog/'+file,'catalog-public/'+file)
writeFileSync('catalog-public/config.js', 'window.CATALOG_CONFIG = {url:'+quote(url)+', key:'+quote(key)+'};\n')
function quote(value) {
  return "'" + JSON.stringify(value).slice(1,-1).replaceAll("'", "\\'") + "'"
}

cpSync('catalog/assets','catalog-public/assets',{recursive:true})
