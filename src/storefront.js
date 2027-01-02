import './storefront.css'
import { summarize } from './storefront-metrics.js'
import { createElement, ChartNoAxesCombined, Eye, ShoppingBag, Send, RefreshCw, ArrowUpRight } from 'lucide'
const metrics = {
  visits: 'Visits',
  product: 'Product views',
  bag: 'Bag additions',
  instagram: 'Instagram clicks',
  page: 'Page views',
  wishlist: 'Wishlist saves',
}
const icons = { visits: ChartNoAxesCombined, product: Eye, bag: ShoppingBag, instagram: Send }
const icon = (name, size = 17) =>
  createElement(name, { width: size, height: size, 'stroke-width': 1.8, 'aria-hidden': 'true' }).outerHTML
const number = (n) => n.toLocaleString('en-PH')
const date = (d) =>
  new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' })
let days = 7,
  metric = 'visits',
  sort = 'product'
const labels = { product: 'Views', wishlist: 'Saves', bag: 'Bag', instagram: 'IG clicks' }
const options = (keys, selected) =>
  keys.map((k) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${metrics[k]}</option>`).join('')

function change(n, prev) {
  if (!prev) return '<small>No prior activity</small>'
  const pct = Math.round(((n - prev) * 100) / prev)
  return `<small><b class="${pct < 0 ? 'sfDown' : ''}">${pct > 0 ? '+' : ''}${pct}%</b> vs prior ${days === 1 ? 'day' : days + ' days'}</small>`
}

function chart(series) {
  const values = series.map((row) => row[metric])
  const step = Math.max(1, Math.ceil(Math.max(...values) / 4))
  const max = step * 4,
    y = (n) => 160 - (152 * n) / max
  const x = (i) => (series.length === 1 ? 300 : (i * 600) / (series.length - 1))
  const points = values.map((v, i) => x(i) + ',' + y(v)).join(' ')
  const label = (i) => date(series[i].date) + ' · ' + number(values[i]) + ' ' + metrics[metric].toLowerCase()
  const marks = series.length === 1 ? [0] : series.length === 7 ? [0, 1, 2, 3, 4, 5, 6] : [0, 6, 12, 18, 24, 29]
  return `<div class="sfChart">
 ${[0, 1, 2, 3, 4].map((i) => `<div class="sfLine" style="top:${y(step * i) / 1.6}%"><small>${number(i * step)}</small></div>`).join('')}
 <svg viewBox="0 0 600 160" aria-hidden="true" preserveAspectRatio="none">
 <defs><linearGradient id="sfFill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4ba982" stop-opacity=".30"/><stop offset="100%" stop-color="#4ba982" stop-opacity=".02"/></linearGradient></defs>
 ${
   series.length === 1
     ? `<rect x="260" y="${y(values[0])}" width="80" height="${160 - y(values[0])}" fill="#258367" rx="4"/>`
     : `<polygon fill="url(#sfFill)" points="0,160 ${points} 600,160"/><polyline stroke="#197155" stroke-linejoin="round" stroke-width="2.5" vector-effect="non-scaling-stroke" fill="none" points="${points}"/>`
 }
 </svg>
 ${values.map((v, i) => `<span class="sfPoint" tabindex="0" aria-label="${label(i)}" style="left:${x(i) / 6}%;top:${y(v) / 1.6}%"><span style="transform:translateX(${x(i) < 140 ? '-15%' : x(i) > 460 ? '-88%' : '-50%'})">${label(i)}</span></span>`).join('')}
 <div class="sfAxis">${marks.map((i) => `<small style="left:${x(i) / 6}%">${date(series[i].date)}</small>`).join('')}</div>
 </div>`
}

export function mountStorefront(root, { db, inventory, esc, preview }) {
  const sneakers = new Map(inventory.map((p) => [(p.sku?.trim() || p.model).trim().toUpperCase(), p]))
  const shop = preview ? 'http://127.0.0.1:5199' : 'https://sneakerturf-ph.pages.dev'
  const get = (s) => root.querySelector(s)
  let snapshot,
    expanded = false,
    job = 0
  function bars(items, total, prefix = '') {
    if (!items.length) return '<p class="sfNote">No activity in this period.</p>'
    return items
      .map(
        ([key, n]) =>
          `<div class="sfBar"><div><span>${prefix}${esc(key)}</span><b>${number(n)} <small>${Math.round((n * 100) / total)}%</small></b></div><div><i style="width:${(n * 100) / total}%"></i></div></div>`,
      )
      .join('')
  }
  function render() {
    const { totals, prior, series, sources, sizes, products, devices } = snapshot
    const range = days === 1 ? date(series[0].date) : date(series[0].date) + ' – ' + date(series.at(-1).date)
    const rows = products
      .sort((a, b) => b[sort] - a[sort] || b.product - a.product)
      .slice(0, expanded ? undefined : 5)
    get('#sfBody').innerHTML = `
   <div class="sfCards">${Object.keys(icons)
     .map(
       (k) => `<button type="button" data-metric="${k}" aria-pressed="${metric === k}">
    <span>${metrics[k]} ${icon(icons[k])}</span><strong>${number(totals[k])}</strong>${change(totals[k], prior[k])}</button>`,
     )
     .join('')}</div>
   ${Object.values(totals).every((x) => !x) ? '<p class="sfNote">No activity recorded yet. Only visits after tracking is enabled will appear here.</p>' : ''}
   <div class="sfGrid">
    <section><div class="sfHead"><h2>Activity over time</h2><select aria-label="Chart metric" id="sfMetric">${options(Object.keys(metrics), metric)}</select></div>
    <p class="sfNote">${range} · Manila time</p>
    ${chart(series)}
    <div class="sfFoot"><span><b>${number(totals.page)}</b> page views</span><span><b>${number(totals.wishlist)}</b> wishlist saves</span></div>
    </section>
    <section><h2>Traffic sources</h2><p class="sfNote">Where visits started</p>${bars(sources, totals.visits)}
    <div class="sfFoot">${devices.map(([k, n]) => `<span><b>${Math.round((n * 100) / totals.visits)}%</b> ${esc(k)}</span>`).join('')}</div></section>
    <section><div class="sfHead"><h2>Top sneakers</h2><select aria-label="Rank sneakers by" id="sfSort">${options(['product', 'wishlist', 'bag', 'instagram'], sort)}</select></div>
    ${
      rows.length
        ? `<div class="tablewrap"><table><thead><tr><th>Sneaker</th><th>Views</th><th>Saves</th><th>Bag</th><th>IG clicks</th></tr></thead>
    <tbody>${rows
      .map((r) => {
        const p = sneakers.get(r.item)
        return `<tr><td><div class="sfShoe">${p?.image_url?.startsWith('https://') ? `<img loading="lazy" alt="" src="${esc(p.image_url)}">` : ''}<div><b>${esc(p?.model || r.item)}</b><small>${esc(p?.sku)}</small></div></div></td>
      ${['product', 'wishlist', 'bag', 'instagram'].map((k) => `<td data-label="${labels[k]}">${number(r[k])}</td>`).join('')}</tr>`
      })
      .join('')}</tbody></table></div>`
        : '<p class="sfNote">No product activity yet.</p>'
    }
    ${products.length > 5 ? `<button class="link" id="sfMore">${expanded ? 'Show top 5' : 'Show all ' + products.length + ' styles'}</button>` : ''}
    </section>
    <section><h2>Most filtered sizes</h2><p class="sfNote">Selections in size filters and shortcuts</p>${bars(
      sizes.slice(0, 6),
      sizes.reduce((n, x) => n + x[1], 0),
      'US ',
    )}</section>
   </div>
   <p class="sfNote">Visits count direct and external entries, including return visits. Instagram clicks count order and inquiry links, not messages or sales. Product rows exclude general inquiries and bag links. Source and device figures use referral and screen-size categories.</p>`
  }

  async function load() {
    const current = ++job
    get('#sfRefresh').disabled = true
    get('#sfStatus').textContent = 'Refreshing…'
    try {
      const { data, error } = await db.rpc('storefront_report', { p_days: days })
      if (!root.isConnected || current !== job) return
      if (error || !data) throw Error('unavailable')
      snapshot = summarize(data, days)
      render()
      get('#sfStatus').textContent =
        'Updated ' +
        new Date().toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' }) +
        ' PHT'
    } catch {
      if (current !== job) return
      snapshot = null
      get('#sfBody').innerHTML =
        '<section class="panel"><h2>Analytics unavailable</h2><p>Check the connection, administrator access and storefront analytics migration, then refresh.</p></section>'
      get('#sfStatus').textContent = 'Update failed'
    } finally {
      if (current === job) get('#sfRefresh').disabled = false
    }
  }
  root.innerHTML = `
 <div class="sfTitle"><div><div class="eyebrow">SNEAKER TURF PH / WORKSPACE</div><h1>Storefront analytics</h1>
 <p>See which sneakers shoppers view, save and ask about.</p></div>
 <a class="primary" href="${shop}/shop" rel="noopener noreferrer" target="_blank">${preview ? 'Try local catalog' : 'Open catalog'} ${icon(ArrowUpRight, 16)}</a></div>
 <div class="sfToolbar"><div class="sfRange">${[1, 7, 30].map((n) => `<button data-days="${n}" aria-pressed="${n === days}">${n === 1 ? 'Today' : n + ' days'}</button>`).join('')}</div>
 ${preview ? '<strong>Sample data · Local only</strong>' : ''}
 <small role="status" id="sfStatus"></small><button type="button" title="Refresh analytics" aria-label="Refresh analytics" id="sfRefresh">${icon(RefreshCw)}</button></div>
 <div id="sfBody"></div>`
  root.onclick = (event) => {
    const btn = event.target.closest('button')
    if (!btn) return
    if (btn.dataset.days) {
      days = Number(btn.dataset.days)
      root.querySelectorAll('[data-days]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)))
      get('#sfBody').innerHTML = ''
      expanded = false
      load()
    } else if (btn.id === 'sfRefresh') load()
    else if (btn.dataset.metric || btn.id === 'sfMore') {
      if (btn.id === 'sfMore') expanded = !expanded
      else metric = btn.dataset.metric
      render()
      get(btn.id === 'sfMore' ? '#sfMore' : '[data-metric="' + metric + '"]')?.focus({ preventScroll: true })
    }
  }
  root.onchange = (event) => {
    if (event.target.id === 'sfMetric') metric = event.target.value
    else if (event.target.id === 'sfSort') sort = event.target.value
    else return
    render()
    get('#' + event.target.id).focus({ preventScroll: true })
  }
  const onFocus = () => {
    if (!root.isConnected) window.removeEventListener('focus', onFocus)
    else if (!get('#sfRefresh').disabled) load()
  }
  window.addEventListener('focus', onFocus)
  load()
}
