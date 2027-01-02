/* global __PUBLIC_FEED__, __LOCAL_ANALYTICS__ */
import { storefrontTracker } from './analytics.js'
import {
  $,
  esc as e,
  php,
  icon,
  logo,
  btn,
  field as f,
  select,
  vals,
  submit,
  list,
  panel,
  toast,
  bind,
} from '../shop/web/shared.js'
import {
  caption,
  landing,
  budgets,
  inBudget,
  createRotation,
  startRotation,
  warehouseMap,
} from '../shop/web/landing.js'
import { loadStock } from './stock.js'
import { information, paper, instagramOrder, instagram } from './information.js'

const path = location.pathname.replace(/\/+$/, '') || '/'
const params = new URLSearchParams(location.search)
const savedKey = 'sneakerturf.saved'
const bagKey = 'sneakerturf.bag'
const S = {
  settings: { homepage: { secondary: 'Shop all', secondaryLink: '/shop' } },
  inventory: [],
  saved: [],
  items: [],
}
let selected, prod
const track = storefrontTracker(__PUBLIC_FEED__, __LOCAL_ANALYTICS__)
// Count one product view per document, even on stock refreshes or cross-tab updates.
let viewedProduct = false
document.addEventListener('click', (event) => {
  const link = event.target.closest('a.instagramOrder')
  if (link?.href === instagram) track('instagram', prod?.id || '')
  const sizeLink = event.target.closest('.sizeRow a')
  if (sizeLink) track('filter', new URL(sizeLink.href).searchParams.get('size'))
})
document.addEventListener('change', (event) => {
  if (event.target.matches('#sizePick, #filters select[name=size]') && event.target.value) {
    track('filter', event.target.value)
  }
})
const warehouseSection = (home) => warehouseMap(home, instagram)
const href = (p) => '/sneakers/' + encodeURIComponent(p.id)
const photo = (url, title, extra = 'loading="lazy"') =>
  url ? `<img src="${e(url)}" alt="${e(title)}" ${extra}>` : '<span class="quiet">Photo unavailable</span>'
const price = (v, p) =>
  v
    ? '<span class="cost">' + (p?.variants.some((x) => x.net !== v.net) ? 'From ' : '') + php(v.net) + '</span>'
    : ''
const P = (id) => S.inventory.find((p) => p.id === id)
const V = (id) => S.inventory.flatMap((p) => p.variants).find((v) => v.id === id)
const stock = (p) => p.variants.reduce((sum, v) => sum + v.quantity, 0)
const variants = (p) => p.variants.filter((v) => v.quantity)
const cheapest = (p) => [...(stock(p) ? variants(p) : p.variants)].sort((a, b) => a.net - b.net)[0]
const external = (url, text) => `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`
const localList = (k) => {
  try {
    const v = JSON.parse(localStorage.getItem(k))
    return Array.isArray(v) ? v.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}
const remember = (k, l) => {
  try {
    localStorage.setItem(k, JSON.stringify(l))
  } catch {
    toast('Browser storage is unavailable. Changes may not persist.')
  }
}

const rotation = createRotation(localList, remember)
const uniq = (a) => [...new Set(a)]
const sizes = (a) =>
  uniq(a).sort(
    (a, b) =>
      Number(a.endsWith('W')) - Number(b.endsWith('W')) || parseFloat(a) - parseFloat(b) || a.localeCompare(b),
  )
const ctl = (act, ico, label, id = '') =>
  `<button type="button" class="icon" data-act="${act}" data-id="${e(id)}" aria-label="${e(label)}">${icon(ico)}</button>`

const views = {
  '/shop': 'All pairs',
  '/wishlist': 'Wishlist',
  '/recent': 'Recently viewed',
  '/new-arrivals': 'In stock',
}
const collection = views[path]
const nav = () =>
  [
    ['/shop', 'Shop'],
    ['/brands', 'Brands'],
    ['/wishlist', 'Wishlist'],
    ['/warehouse', 'Warehouse'],
  ]
    .map(
      ([to, title]) => '<a href="' + to + '" ' + (to === path ? 'aria-current="page"' : '') + '>' + title + '</a>',
    )
    .join('')
const search = (p) => [p.title, p.brand, p.code, caption(p)[0]].join(' ').toLowerCase()
const matches = (p, q) =>
  q
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((w) => search(p).includes(w))
const available = () => S.inventory.filter(stock)
const recent = () => localList('turf.recent').map(P).filter(Boolean)

function header() {
  return ` <header class="wrap">${ctl('menu', 'menu', 'Menu')}<nav id="shopnav">${nav()}</nav>${logo}
 <div class="actions">
 <button type="button" class="themeToggle" aria-label="Dark mode" aria-pressed="${document.documentElement.dataset.theme === 'dark'}" title="Toggle dark mode">
   <svg class="moon" aria-hidden="true" viewBox="0 0 24 24"><path d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z"/></svg>
   <svg class="sun" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></svg>
 </button>
 <button type="button" data-act="search" aria-label="Search sneakers">${icon('search')}<span>Search</span></button>

 <a href="/bag" aria-label="Shopping bag" class="bagLink">${icon('shoppingbag')}<span>Bag</span><sup id="count"></sup></a></div></header>`
}
function footer() {
  const arrow = icon('arrowupright')
  return `<footer id="footer" class="wrap">
    <div>${logo}<p>${e('Dasmariñas City, Cavite')}</p>
      ${external(instagram, 'Instagram ' + arrow)}
      <a href="/warehouse">Warehouse location ${arrow}</a>
    </div>
    <div><strong>Shop</strong>
      <a href="/shop">All sneakers</a>
      <a href="/request">Request a pair</a>
      <a href="/wishlist">Wishlist</a>

    </div>
    <div><strong>Customer care</strong>

      <a href="/info/order">How to order &amp; FAQs</a>
      <a href="/info/returns">Returns &amp; exchanges</a>
      <a href="/info/authenticity">Authenticity guarantee</a>
      <a href="/info/about">About us</a>
    </div>
    <div class="footerLegal"><span>© ${new Date().getFullYear()} Sneaker Turf PH</span>
      <a href="/info/privacy">Privacy policy</a>
      <a href="/info/terms">Terms &amp; conditions</a>
    </div>
  </footer>`
}

function card(p) {
  const available = variants(p)
  const options = sizes(available.map((v) => v.size))
  const selectedSize = available.find((v) => v.size === params.get('size'))
  const target = href(p)
  const bySize = (size) => target + '?size=' + encodeURIComponent(size)
  const title = p.title
  const chips = options
    .map(
      (size) =>
        `<a href="${bySize(size)}" aria-label="${e(title)}, US ${e(size)}" ${size === selectedSize?.size ? 'aria-current="true"' : ''}>${e(size.toLowerCase())}</a>`,
    )
    .join('')
  return `<article class="pair"><a href="${selectedSize ? bySize(selectedSize.size) : target}"><div class="photo">${photo(p.images[0], p.title)}</div>
 <span class="sku">${e(p.code || p.brand)}</span><h3>${e(title)}</h3>${selectedSize ? price(selectedSize) : price(cheapest(p), p)}</a>
 ${chips ? '<div class="pairSizes">US ' + chips + '</div>' : '<span class="unavailable">Sold out</span>'}
 ${heart(p)}${btn('quick', 'Quick view', 'quick', p.id)}</article>`
}
function heart(p) {
  return `<button class="save icon" aria-label="Save ${e(p.title)}" aria-pressed="${S.saved.includes(p.id)}" data-act="wish" data-id="${e(p.id)}">${icon('heart')}</button>`
}
function listing() {
  const items = S.inventory
  const all = (a, label) => [['', label], ...a]
  const filter = (key, label, arr) => select(key, label, all(arr, 'Any'), params.get(key), '')
  const priority = ['Nike', 'Adidas', 'New Balance', 'Puma']
  const brands = uniq(items.map((p) => p.brand)).sort((a, b) => {
    const rank = (x) => (priority.includes(x) ? priority.indexOf(x) : priority.length)
    return rank(a) - rank(b) || a.localeCompare(b)
  })
  // Retain an active filter if its last match sells out during a refresh.
  const activeBrand = params.get('brand')
  if (activeBrand && !brands.includes(activeBrand)) brands.push(activeBrand)
  const availableSizes = items.flatMap((p) => variants(p).map((v) => v.size))
  if (params.get('size')) availableSizes.push(params.get('size'))
  const sizesForSale = sizes(availableSizes).map((x) => [x, 'US ' + x])

  return `<section id="shop" class="wrap">
 <div class="listingTitle ${collection === 'All pairs' && !params.get('q') ? 'sr-only' : ''}"><h1>${e(params.get('q') ? 'Search results' : collection === 'All pairs' ? 'Shop' : collection)}</h1><span id="matched" aria-live="polite"></span></div>
 <div class="catalogBar"><div class="brandTabs" role="group" aria-label="Filter by brand">${btn('brandPick', 'All pairs <small id="pairCount"></small>', 'brandTab')}${brands.map((b) => btn('brandPick', e(b), 'brandTab', b)).join('')}</div>
 <div class="sorting">
 <label><span id="sizeName">All sizes</span><select id="sizePick" aria-label="US size"><option value="">All sizes</option>${sizesForSale.map(([x, label]) => '<option value="' + e(x) + '">' + e(label) + '</option>').join('')}</select>${icon('chevrondown')}</label>
 <label><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 3v18m-5-5 5 5 5-5M17 21V3m-5 5 5-5 5 5"/></svg><span id="sortName">Featured</span><select id="sortPick" aria-label="Sort by">${[
   ['', 'Featured'],
   ['name', 'Name, A–Z'],
   ['low', 'Price, low to high'],
   ['high', 'Price, high to low'],
 ]
   .map(
     ([k, v]) =>
       '<option value="' + k + '" ' + (k === params.get('sort') ? 'selected' : '') + '>' + v + '</option>',
   )
   .join('')}</select>${icon('chevrondown')}</label>
 ${ctl('filters', 'slidershorizontal', 'More filters')}${ctl('refresh', 'refreshcw', 'Refresh stock')}</div></div>
 <dialog id="filterDrawer" aria-labelledby="filterTitle"><div class="headrow"><h2 id="filterTitle">Filters</h2>${ctl('doneFilters', 'x', 'Close filters')}</div>
 <form id="filters">${filter('brand', 'Brand', brands)}

 ${filter('size', 'Find my size', sizesForSale)}
 ${filter('budget', 'Budget', [
   ...budgets,
   ['3000', 'Up to ₱3,000'],
   ['4000', 'Up to ₱4,000'],
   ['5000', 'Up to ₱5,000'],
   ['6000', 'Up to ₱6,000'],
   ['more', 'Over ₱6,000'],
 ])}

 <div class="tools">${btn('doneFilters', 'Show results', 'dark')}${btn('clearFilters', 'Clear all', 'link')}</div></form></dialog>
 <div id="selection"></div><div id="grid"></div></section>
`
}
function setFilter(name, value) {
  const form = $('#filters')
  form.elements.namedItem(name).value = value
  form.dispatchEvent(new window.Event('change'))
}
function grid() {
  const form = $('#filters')
  if (!form) return
  const { size, budget, brand } = vals(form)
  const sort = $('#sortPick').value,
    q = params.get('q') || ''
  $('#sortName').textContent = { low: 'Price ↑', high: 'Price ↓', name: 'Name A–Z' }[sort] || 'Featured'
  $('#sizePick').value = size
  $('#sizeName').textContent = size ? 'US ' + size : 'All sizes'
  for (const tab of document.querySelectorAll('.brandTab'))
    tab.setAttribute('aria-pressed', String(tab.getAttribute('data-id') === brand))
  const active = Array.from(form.querySelectorAll('select')).filter(
    (el) => el.value && el.name !== 'brand' && el.name !== 'size',
  )
  $('#selection').innerHTML =
    (q ? btn('unfilter', e(q) + icon('x'), 'clearOne', 'q') : '') +
    active.map((el) => btn('unfilter', e(el.selectedOptions[0].text) + icon('x'), 'clearOne', el.name)).join('')

  const candidates = (collection === 'Recently viewed' ? recent() : S.inventory).filter(
    (p) =>
      (collection !== 'Wishlist' || S.saved.includes(p.id)) &&
      matches(p, q) &&
      p.variants.some((v) => (!size || v.size === size) && inBudget(budget, v.net)),
  )
  $('#pairCount').textContent = candidates.length
  const pool = brand ? candidates.filter((p) => p.brand === brand) : candidates
  const cost = (p) => p.variants.find((v) => v.size === size)?.net ?? cheapest(p).net
  if (sort === 'high' || sort === 'low') pool.sort((a, b) => (cost(a) - cost(b)) * (sort === 'high' ? -1 : 1))
  else if (sort === 'name') pool.sort((a, b) => a.title.localeCompare(b.title))
  else if (collection !== 'Recently viewed') pool.sort((a, b) => Number(b.featured) - Number(a.featured))
  $('#matched').textContent = pool.length + (pool.length === 1 ? ' style' : ' styles')
  $('#filters [data-act=doneFilters]').textContent = 'Show ' + $('#matched').textContent
  $('#grid').innerHTML = list(
    pool.map(card),
    collection === 'Wishlist' && !S.saved.length
      ? 'Tap the heart on a pair to save it here. <a class="link" href="/shop">Shop sneakers</a>'
      : 'No matches. Try another size or <a class="link" href="/request">request a pair</a>.',
  )
}

function product(p) {
  if (!viewedProduct) {
    track('product', p.id)
    viewedProduct = true
  }
  const currentSize = params.get('size')
  prod = p
  selected = variants(p).find((v) => v.size === currentSize)?.id || ''
  remember('turf.recent', [p.id, ...localList('turf.recent').filter((v) => v !== p.id)].slice(0, 10))
  const related = available()
    .filter((x) => x.id !== p.id)
    .sort((a, b) => Number(b.brand === p.brand) - Number(a.brand === p.brand))
    .slice(0, 4)
  return `<section class="wrap product"><a class="back" href="/shop">${icon('arrowleft')} All sneakers</a>
 <div class="pdp"><div><div class="gallery">${list(
   p.images.map(
     (src, i) =>
       `<button data-act="zoom" data-id="${i}" aria-label="Zoom image ${i + 1}">${photo(src, p.title, i ? 'loading="lazy"' : 'fetchpriority="high"')}${icon('zoomin')}</button>`,
   ),
   'Photo unavailable',
 )}</div>
 </div>
 <div class="detailcopy"><div class="headrow"><span class="eyebrow">${e(p.brand)} / ${e(p.code)}</span>${heart(p)}${ctl('share', 'share2', 'Share this pair')}</div>
 <h1>${e(caption(p)[0])}</h1><p class="variantName">${e(caption(p)[1])}</p><div id="retail">${selected ? price(V(selected)) : price(cheapest(p), p)}</div>
 <div class="headrow"><strong>Select US size</strong><a class="link" href="/info/size">Size guide</a></div>
 <div class="choose">${[...p.variants]
   .sort((a, b) => parseFloat(a.size) - parseFloat(b.size))
   .map(
     (v) =>
       `<button data-act="size" data-id="${e(v.id)}" aria-pressed="${v.id === selected}" ${!v.quantity ? 'disabled' : ''}>${e(v.size)}${p.variants.filter((x) => x.size === v.size).length > 1 ? '<small>' + php(v.net) + '</small>' : ''}${!v.quantity ? '<small>Sold out</small>' : ''}</button>`,
   )
   .join('')}</div>
 <small>${currentSize && !selected ? '<span id="sizeWarning">Selected size no longer available. </span>' : ''}W = women’s sizing</small>

 <div class="buy">${instagramOrder()}${btn('add', 'Add to bag', 'cta')}</div>
 <div class="dmNote">${btn('copyPairs', 'Copy pair details', 'link')}<span>Paste into your DM to confirm stock and delivery.</span></div>
 <details><summary>Delivery &amp; returns</summary><p>Message us on Instagram to confirm shipping or pickup.</p><p><a href="/info/shipping">Delivery &amp; pickup</a> · <a href="/info/returns">Returns</a></p></details>
 </div></div>
 <h2>Related sneakers</h2><div class="related">${related.map(card).join('')}</div></section>`
}

function bag() {
  if (!S.items.length) return paper('Your bag is empty', '<a class="cta" href="/shop">Explore sneakers</a>')
  const unavailable = S.items.some((id) => !V(id))
  const subtotal = S.items.reduce((sum, id) => sum + (V(id)?.net || 0), 0)
  return `<section class="wrap page"><h1>Your bag</h1><div class="checkout"><div>
 ${S.items
   .map((id) => {
     const v = V(id),
       p = P(v?.product)
     const remove = btn('remove', 'Remove', 'link', id)
     if (!p) return '<p>This size is no longer available. ' + remove + '</p>'
     return `<div class="item">${photo(p.images[0], p.title)}<div><h3><a href="${href(p)}?size=${encodeURIComponent(v.size)}">${e(p.title)}</a></h3><p>${e(p.code)} · US ${e(v.size)}</p>${price(v)}</div>${remove}</div>`
   })
   .join('')}
 </div><aside class="cardbox handoff"><h2>Order by DM</h2>
 ${
   unavailable
     ? '<p>Remove unavailable sizes before copying your bag.</p>'
     : '<div class="headrow"><strong>Subtotal</strong><strong>' +
       php(subtotal) +
       '</strong></div><p>Copy your bag, then paste it into an Instagram message. We’ll confirm availability, shipping and the final price there.</p>' +
       btn('copyPairs', 'Copy bag details', 'outline')
 }
 ${instagramOrder()}<small>Adding pairs to your bag doesn’t reserve stock.</small></aside></div></section>`
}

async function copyMessage(message) {
  try {
    await navigator.clipboard.writeText(message)
    toast('Copied. Paste into a message on Instagram.')
  } catch {
    panel(
      'Order details',
      f('message', 'Copy and paste into Instagram', message, 'textarea', 'readonly') + instagramOrder(),
    )
    $('#panel textarea').select()
  }
}

async function copyPairs() {
  if (prod && !selected) return toast('Choose an available US size first.')
  const lines = (prod ? [selected] : S.items).map((id) => {
    const v = V(id),
      p = P(v?.product)
    if (!p) throw Error('Remove unavailable sizes first.')
    return [p.title, p.code, 'US ' + v.size, php(v.net)].filter(Boolean).join(' · ')
  })
  await copyMessage(['Hi Sneaker Turf! Could you confirm availability and the total for:', ...lines].join('\n'))
}
function requestPair() {
  return paper(
    'Request a pair',
    `<p>Tell us what you’re looking for. Copy the request and send it to @sneaker_turf on Instagram.</p>
 <form id="requestPair" class="flow">${f('model', 'Sneaker model or SKU')}${f('size', 'US size')}${f('color', 'Colorway (optional)', '', 'text', '')}${submit('Copy request')}${instagramOrder('Message on Instagram')}</form>`,
  )
}
function count() {
  $('#count').textContent = S.items.length || ''
  $('#count').hidden = !S.items.length
}
const actions = {
  copyPairs,
  refresh: () => sync(true),
  quick: (id) => {
    const p = P(id)
    panel(
      p.title,
      '<div class="quickPhoto">' +
        photo(p.images[0], p.title) +
        '</div><p>' +
        e(p.code) +
        '</p>' +
        price(cheapest(p), p) +
        '<div class="chips">' +
        (sizes(variants(p).map((v) => v.size))
          .map((x) => '<a href="' + href(p) + '?size=' + encodeURIComponent(x) + '">US ' + e(x) + '</a>')
          .join('') || 'Sold out') +
        '</div><a class="cta" href="' +
        href(p) +
        '">View details</a>',
    )
  },
  menu: () =>
    panel(
      'Explore',

      `<div class="flow">${nav()}<a href="/recent">Recently viewed</a><a href="/request">Request a pair</a><a href="/info/order">How to order</a></div>`,
    ),
  search: () => {
    panel(
      'Find a pair',
      '<form id="searchForm">' +
        f('q', 'Model, colorway, brand or SKU', params.get('q'), 'search', 'autocomplete="off"') +
        '<div id="suggest"></div>' +
        submit('Search all') +
        '</form>',
    )
    const input = $('#searchForm input')
    input.oninput = () =>
      ($('#suggest').innerHTML = list(
        S.inventory
          .filter((p) => matches(p, input.value))
          .slice(0, 6)
          .map(
            (p) =>
              `<a class="suggest" href="${href(p)}">${photo(p.images[0], '')}<span>${e(p.title)}<br><small>${e(p.code)}</small></span></a>`,
          ),
        'No match. <a href="/request">Request this pair</a>',
      ))
    input.oninput()
    input.focus()
  },
  brandPick: (brand) => setFilter('brand', brand),
  filters: () => $('#filterDrawer').showModal(),
  doneFilters: () => $('#filterDrawer').close(),
  clearFilters: () => {
    for (const el of $('#filters').querySelectorAll('select')) el.value = ''
    $('#filters').dispatchEvent(new window.Event('change'))
  },
  unfilter: (name) => {
    if (name === 'q')
      return location.assign(path + '?' + new URLSearchParams([...params].filter(([k]) => k !== 'q')))
    setFilter(name, '')
  },

  wish(id) {
    if (!S.saved.includes(id)) track('wishlist', id)
    S.saved = S.saved.includes(id) ? S.saved.filter((x) => x !== id) : [...S.saved, id]
    remember(savedKey, S.saved)
    document
      .querySelectorAll('.save')
      .forEach((b) => b.setAttribute('aria-pressed', String(S.saved.includes(b.getAttribute('data-id')))))
    grid()
    toast(S.saved.includes(id) ? 'Added to wishlist' : 'Removed from wishlist')
  },
  size: (id) => {
    selected = id
    $('#sizeWarning')?.remove()

    params.set('size', V(id).size)
    history.replaceState(null, '', path + '?' + params)
    $('#retail').innerHTML = price(V(id))
    document
      .querySelectorAll('.choose button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-id') === id)))
  },
  zoom: (i) =>
    panel(
      prod.title,
      '<div class="zoom">' + photo(prod.images[i], prod.title, 'fetchpriority="high"') + '</div>',
      true,
    ),
  share: async () => {
    if (navigator.share) await navigator.share({ url: location.href, title: prod.title })
    else panel('Share this pair', f('share', 'Copy product link', location.href, 'url', 'readonly'))
  },

  add() {
    if (!V(selected)) return toast('Choose an available US size first.')
    if (!S.items.includes(selected)) {
      track('bag', V(selected).product)
      S.items.push(selected)
      remember(bagKey, S.items)
      count()
      toast('Added to bag')
    } else toast('Already in your bag')
  },
  remove(id) {
    S.items = S.items.filter((x) => x !== id)
    remember(bagKey, S.items)
    render()
  },
}
bind(actions, {
  searchForm: ({ q }) => location.assign('/shop?q=' + encodeURIComponent(q.trim())),
  requestPair: ({ model, size, color }) =>
    copyMessage(
      'Hi Sneaker Turf! Can you source ' +
        model.trim() +
        ' in US ' +
        size.trim() +
        (color.trim() ? ' (' + color.trim() + ')' : '') +
        '?',
    ),
})

function content() {
  if (path === '/warehouse') return warehouseSection(false)
  if (path === '/request') return requestPair()
  if (path.startsWith('/info/')) return information(path.slice(6))
  if (path === '/bag') return bag()
  if (collection) return listing()
  if (path === '/' || path === '/brands') {
    if (!S.inventory.length)
      return paper('No pairs available right now', '<a class="cta" href="/request">Request a pair</a>')
    return landing(
      S,
      { card, stock, href, photo, sizes, rotation, warehouseSection, arrivalsLabel: 'In stock' },
      path === '/brands',
    )
  }
  if (path.startsWith('/sneakers/')) {
    const p = S.inventory.find((x) => href(x) === path)
    return p
      ? product(p)
      : paper(
          'Pair unavailable',
          '<p>This pair is no longer listed. Ask us about a restock.</p>' + instagramOrder('Message on Instagram'),
        )
  }
  return paper('Page unavailable', '<a class="cta" href="/shop">Shop all sneakers</a>')
}
function render() {
  prod = null
  const failed =
    last === null &&
    (path === '/' || path === '/brands' || collection || path.startsWith('/sneakers/') || path === '/bag')
  const body = failed
    ? paper(
        'Unable to check stock',
        '<p>Check your connection or message us on Instagram.</p>' +
          btn('refresh', 'Try again', 'cta') +
          instagramOrder('Message on Instagram'),
      )
    : content()
  $('#app').innerHTML = header() + body + footer()
  document.title =
    (prod?.title || (path === '/' ? 'In-stock sneakers' : $('h1')?.textContent) || 'Shop') + ' | Sneaker Turf PH'
  if (path === '/') startRotation(rotation, S.inventory, stock, href)
  count()
  grid()
  if ($('#filters')) {
    $('#sizePick').onchange = () => setFilter('size', $('#sizePick').value)
    $('#sortPick').onchange = $('#filters').onchange = () => {
      for (const [k, v] of Object.entries(vals($('#filters')))) v ? params.set(k, String(v)) : params.delete(k)
      params.set('sort', $('#sortPick').value)
      history.replaceState(null, '', (views[path] ? path : '/shop') + '?' + params + '#shop')
      grid()
    }
  }
}

function loadLists() {
  S.saved = localList(savedKey)
  S.items = uniq(localList(bagKey))
}
let last,
  syncing = false
async function sync(manual = false) {
  if (syncing || document.hidden) return
  syncing = true
  const first = last === undefined
  let next
  try {
    next = await loadStock(__PUBLIC_FEED__)
  } catch {
    next = null
  } finally {
    syncing = false
  }
  if (manual) toast(next ? 'Stock refreshed' : 'Unable to refresh stock')
  const fingerprint = next && JSON.stringify(next)
  if (last === fingerprint) return
  last = fingerprint
  S.inventory = next || []
  if (!first && (path === '/request' || path === '/warehouse' || path.startsWith('/info/'))) return
  if ($('#panel').open) $('#panel').close()
  render()
  if (first && ['#faq', '#shop', '#footer', '#visit'].includes(location.hash)) {
    const target = $(location.hash)
    if (target) {
      target.open = true
      target.scrollIntoView()
    }
  }
}
loadLists()
sync()
setInterval(() => sync(), 60000)
document.addEventListener('visibilitychange', () => sync())
window.addEventListener('pageshow', (ev) => {
  if (ev.persisted) {
    loadLists()
    render()
    sync()
  }
})
window.addEventListener('storage', (ev) => {
  if ([bagKey, savedKey, null].includes(ev.key)) {
    loadLists()
    if ($('#count')) count()
    if (last !== undefined && path !== '/request') render()
  }
})
