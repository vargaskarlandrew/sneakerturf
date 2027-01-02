const iso = (value) => new Date(value).toISOString().slice(0, 10)
export function summarize({ today, rows }, days) {
  const start = Date.parse(today + 'T00:00:00Z') - (days - 1) * 86400000
  const create = () => ({ visits: 0, page: 0, product: 0, bag: 0, wishlist: 0, instagram: 0 })
  const series = Array.from({ length: days }, (_, i) => ({ date: iso(start + i * 86400000), ...create() }))
  const totals = create(),
    prior = create()
  const sources = new Map(),
    devices = new Map(),
    sizes = new Map(),
    products = new Map()
  function add(map, key, n) {
    map.set(key, (map.get(key) || 0) + n)
  }
  for (const { day, event, item, hits, source, device } of rows) {
    const i = (Date.parse(day + 'T00:00:00Z') - start) / 86400000
    if (!Number.isInteger(i) || i < -days || i >= days) continue
    const n = Number(hits)
    const visit = event === 'page' && source !== 'Internal'
    for (const group of i < 0 ? [prior] : [totals, series[i]]) {
      if (Object.hasOwn(group, event)) group[event] += n
      if (visit) group.visits += n
    }
    if (i < 0) continue
    if (visit) {
      add(sources, source, n)
      add(devices, device, n)
    }
    if (event === 'filter') add(sizes, item, n)
    if (item && ['product', 'wishlist', 'bag', 'instagram'].includes(event)) {
      if (!products.has(item)) products.set(item, { item, ...create() })
      products.get(item)[event] += n
    }
  }
  const sorted = (map) => [...map].sort((a, b) => b[1] - a[1])
  return {
    totals,
    prior,
    series,
    products: [...products.values()],
    sources: sorted(sources),
    devices: sorted(devices),
    sizes: sorted(sizes),
  }
}
