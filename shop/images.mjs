import sharp from 'sharp'
import { tx, uuid, check } from './core.mjs'

// Only resize existing public product photos from the configured Supabase bucket.
export function thumbs(app, pool, config) {
  const cache = new Map(),
    active = new Map()
  let total = 0
  async function resize(url, width) {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) })
    if (!response.ok || !response.headers.get('content-type')?.match(/^image\/(jpeg|png|webp)/)) throw Error()
    const parts = []
    let length = 0
    for await (const chunk of response.body) {
      length += chunk.length
      if (length > 8 * 1024 * 1024) throw Error()
      parts.push(chunk)
    }
    return sharp(Buffer.concat(parts), { limitInputPixels: 24000000 })
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer()
  }
  app.get('/thumb/:id/:width', async (req, res) => {
    const id = uuid(req.params.id),
      width = Number(req.params.width)
    check([360, 720].includes(width))
    const item = await tx(pool, (d) =>
      d.one(
        `select i.image_url from public.inventory i join products p on i.shop_product=p.id where i.id=$1 and not p.archived and i.shop_online`,
        id,
      ),
    )
    check(item?.image_url && URL.canParse(item.image_url), 'Missing image', 404)
    const url = new URL(item.image_url)
    check(
      url.protocol === 'https:' &&
        url.origin === config.supabase &&
        url.pathname.startsWith('/storage/v1/object/public/sneaker-images/'),
      'Missing image',
      404,
    )
    const key = url.href + '@' + width
    let result = cache.get(key)
    if (!result) {
      if (!active.has(key)) {
        if (active.size >= 6) return res.redirect(url.href)
        active.set(
          key,
          resize(url, width)
            .then((data) => {
              cache.set(key, data)
              total += data.length
              while (total > 24000000) {
                const first = cache.keys().next().value
                total -= cache.get(first).length
                cache.delete(first)
              }
              return data
            })
            .finally(() => active.delete(key)),
        )
      }
      try {
        result = await active.get(key)
      } catch {
        return res.redirect(url.href)
      }
    }
    res.set('Cache-Control', 'public, max-age=1800').type('image/webp').send(result)
  })
}
