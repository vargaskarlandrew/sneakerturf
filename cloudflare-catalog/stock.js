// Each row represents availability for a size, never a physical pair count.
const normalize = (value) =>
  String(value ?? '')
    .trim()
    .toUpperCase()
const idFor = (value) => encodeURIComponent(value).replaceAll("'", '%27')

function brandFor(name) {
  if (/\b(nike|vomero|dunk|precision|immortality|lebron|jordan|air max|air force|kd)\b/i.test(name)) return 'Nike'
  if (/\b(adidas|adizero|samba|gazelle|spezial)\b/i.test(name)) return 'Adidas'
  if (/\b(nb|new balance)\b/i.test(name)) return 'New Balance'
  if (/\b(puma|speedcat)\b/i.test(name)) return 'Puma'
  return 'Other'
}

export function inventory(rows) {
  if (!Array.isArray(rows)) throw Error('Invalid inventory response')
  const products = new Map()
  for (const row of rows) {
    const title = String(row.model ?? '')
      .trim()
      .replace(/\s+/g, ' ')
    const code = normalize(row.sku)
    const size = normalize(row.size)
    const net = Math.round(Number(row.price) * 100)
    if (!title || !size || !Number.isSafeInteger(net) || net <= 0) continue
    const id = code || normalize(title)
    if (!products.has(id))
      products.set(id, {
        id,
        code,
        title,
        brand: brandFor(title),
        images: [],
        variants: [],
        reviews: [],
        featured: ['IE5836', 'FD0884 025', 'KI6918', 'M1906RA'].includes(code),
      })
    const p = products.get(id)
    if (!p.images.length && /^https:\/\//i.test(row.image_url)) p.images.push(row.image_url)
    const existing = p.variants.find((v) => v.size === size)
    if (existing) existing.net = Math.min(net, existing.net)
    else p.variants.push({ id: idFor(id) + '|' + idFor(size), size, net, product: id, quantity: 1 })
  }
  for (const p of products.values()) p.variants.sort((a, b) => a.size.localeCompare(b.size))
  return [...products.values()].sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
}

export async function loadStock({ origin, key }) {
  const result = await fetch(origin + '/rest/v1/rpc/sneakerturf_catalog_v1', {
    method: 'POST',
    body: '{}',
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { apikey: key, 'Content-Type': 'application/json' },
  })
  if (!result.ok) throw Error('Stock unavailable')
  return inventory(await result.json())
}
