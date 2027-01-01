import {
  onChange,
  $,
  esc as e,
  api,
  btn,
  submit,
  select,
  field as f,
  vals,
  logo,
  icon,
  peso,
  php,
  date,
  panel,
  bind,
  logout,
  toast,
  list,
  upload,
  fileField,
  errorView,
} from './shared.js'
import { caption, landing, budgets, inBudget, nextSpread, spreadContent } from './landing.js'
// Older storefront HTML can still be open while the new client rolls out.
if (!document.documentElement.dataset.theme) await import('./theme.js')
const trial = document.body.classList.contains('trial')
const run = (action, b) => api('store/' + action, b)
const path = location.pathname
const params = new URLSearchParams(location.search)
const P = (id) => S.inventory.find((p) => p.id === id)
const V = (id) => S.inventory.flatMap((p) => p.variants).find((v) => v.id === id)
const stock = (p) => p.variants.reduce((sum, v) => sum + v.quantity, 0)
const variants = (p) => p.variants.filter((v) => v.quantity)
const cheapest = (p) => [...(stock(p) ? variants(p) : p.variants)].sort((a, b) => a.net - b.net)[0]
const href = (p) =>
  '/sneakers/' +
  p.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') +
  '-' +
  p.id
const ig = () => S.settings.instagram || 'https://www.instagram.com/sneaker_turf/'
const external = (url, text) => `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`
const localList = (k) => {
  try {
    const v = JSON.parse(localStorage.getItem(k))
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}
const remember = (k, l) => {
  try {
    localStorage.setItem(k, JSON.stringify(l))
  } catch {}
}
// Pin the current slide during stock sync. Only the timer or a fresh visit advances it.
const rotation = {
  seen: localList('turf.spreads'),
  paused: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  pinned: [],
  show(ids) {
    if (ids.every((id) => this.pinned.includes(id))) return
    this.pinned = ids
    const prior = localList('turf.spreads').filter((id) => !ids.includes(id))
    this.seen = [...prior, ...ids].slice(-100)
    remember('turf.spreads', this.seen)
  },
}
let stopRotation = () => {}
function startRotation() {
  stopRotation()
  const toggle = $('.rotationToggle')
  if (!toggle) return
  const slide = $('.collectionSlide')
  const unavailable = new Set()
  let visible = false
  let timer
  const updateButton = () => {
    const label = rotation.paused ? 'Play rotation' : 'Pause rotation'
    toggle.setAttribute('aria-label', label)
    toggle.title = label
    toggle.innerHTML = rotation.paused
      ? '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2 18 10 5 18Z"/></svg>'
      : '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 3h4v14H4zm8 0h4v14h-4z"/></svg>'
  }
  function schedule() {
    clearTimeout(timer)
    if (!visible || document.hidden || rotation.paused || slide.matches(':focus-within') || !slide.isConnected)
      return
    const next = nextSpread(
      S.inventory.filter((p) => !unavailable.has(p.id)),
      stock,
      rotation.seen,
      rotation.pinned,
    )
    if (!next) {
      toggle.hidden = true
      return
    }
    // Load both photos off screen. A slow network should never expose a blank slide.
    const pending = document.createElement('div')
    pending.innerHTML = spreadContent(next, href)
    const photos = Array.from(pending.querySelectorAll('img'))
    timer = setTimeout(() => {
      if (!slide.isConnected) return
      photos.forEach((img, i) => {
        if (img.complete && !img.naturalWidth) unavailable.add(next.photos[i].id)
      })
      if (
        !$('#panel').open &&
        !slide.matches(':active') &&
        photos.every((img) => img.naturalWidth && img.complete)
      ) {
        slide.replaceChildren(...Array.from(pending.childNodes))
        rotation.show(next.photos.map((p) => p.id))
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          photos.forEach((img) => img.animate({ opacity: [0.65, 1] }, 350))
        }
      }
      schedule()
    }, 5000)
  }
  toggle.onclick = () => {
    rotation.paused = !rotation.paused
    updateButton()
    schedule()
  }
  updateButton()
  const observer = new window.IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    schedule()
  })
  observer.observe(slide)
  slide.addEventListener('focusin', () => clearTimeout(timer))
  slide.addEventListener('focusout', () => window.queueMicrotask(schedule))
  document.addEventListener('visibilitychange', schedule)
  stopRotation = () => {
    clearTimeout(timer)
    observer.disconnect()
    document.removeEventListener('visibilitychange', schedule)
  }
}
function responsive(url, extra) {
  const v = S?.inventory.flatMap((p) => p.variants).find((v) => v.image_url === url)
  if (!v || !url.includes('/storage/v1/object/public/sneaker-images/') || extra.includes('high')) return ''
  return 'srcset="/thumb/' + v.id + '/360 360w, /thumb/' + v.id + '/720 720w" sizes="(max-width:640px) 45vw, 24vw"'
}
const photo = (url, title, extra = 'loading="lazy"') =>
  url
    ? `<img src="${e(url)}" alt="${e(title)}" ${url.startsWith('/media/') ? 'srcset="' + e(url) + '?w=360 360w, ' + e(url) + '?w=720 720w, ' + e(url) + ' 1600w" sizes="(max-width:640px) 90vw, 45vw"' : responsive(url, extra)} ${extra}>`
    : '<span class="quiet">Photo unavailable</span>'
const price = (v) =>
  v
    ? `<span class="cost ${v.net < v.price * 100 ? 'cut' : ''}">${php(v.net)} ${v.net < Math.round(v.price * 100) ? '<del>' + peso(v.price) + '</del>' : ''}</span>`
    : ''
const uniq = (a) => [...new Set(a)]
const sizes = (a) =>
  uniq(a).sort(
    (a, b) =>
      Number(a.endsWith('W')) - Number(b.endsWith('W')) || parseFloat(a) - parseFloat(b) || a.localeCompare(b),
  )
const ctl = (act, ico, label, id = '') =>
  `<button type="button" class="icon" data-act="${act}" data-id="${e(id)}" aria-label="${e(label)}">${icon(ico)}</button>`
let S,
  selected,
  prod,
  quote,
  orderDraft = {},
  voucher = '',
  request = ''
const views = {
  '/shop': 'All pairs',
  '/sale': 'On sale',
  '/new-arrivals': 'New arrivals',
  '/wishlist': 'Wishlist',
}
const browse =
  !!views[path] ||
  (path === '/' &&
    (location.hash === '#shop' ||
      ['availability', 'q', 'view', 'brand', 'size', 'budget', 'category', 'sort'].some((k) => params.has(k))))
const collection = params.get('view') || views[path] || 'All pairs'
const nav = () =>
  [
    ['/shop', 'Shop'],
    ['/new-arrivals', 'New arrivals'],
    ['/brands', 'Brands'],
    ['/sale', 'Sale'],
    ['/warehouse', 'Warehouse'],
  ]
    .map(
      ([to, title]) => '<a href="' + to + '" ' + (to === path ? 'aria-current="page"' : '') + '>' + title + '</a>',
    )
    .join('')
const search = (p) => [p.title, p.brand, p.code, p.colorway, p.category, caption(p)[0]].join(' ').toLowerCase()
const matches = (p, q) =>
  q
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((w) => search(p).includes(w))
const available = () => S.inventory.filter(stock)
const recent = () => localList('turf.recent').map(P).filter(Boolean)
const modes = ['All pairs', 'New arrivals', 'Best sellers', 'On sale', 'Recently viewed', 'Wishlist']
function header() {
  const a = S.settings
  const notice = a.announcement
  return `${S.local || notice ? '<div class="notice">' + (S.local ? '<b>LOCAL PREVIEW</b>' : '') + e(notice ? a.announcement : '') + '</div>' : ''}
 <header class="wrap">${ctl('menu', 'menu', 'Menu')}<nav id="shopnav">${nav()}</nav>${logo}
 <div class="actions">
 <button type="button" class="themeToggle" aria-label="Dark mode" aria-pressed="${document.documentElement.dataset.theme === 'dark'}" title="Toggle dark mode">
   <svg class="moon" aria-hidden="true" viewBox="0 0 24 24"><path d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z"/></svg>
   <svg class="sun" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></svg>
 </button>
 <button type="button" data-act="search" aria-label="Search sneakers">${icon('search')}<span>Search</span></button>
 <a class="account" href="/account">Account</a>
 <a href="/bag" aria-label="Shopping bag" class="bagLink">${icon('shoppingbag')}<span>Bag</span><sup id="count"></sup></a></div></header>`
}
function footer() {
  const arrow = icon('arrowupright')
  return `<footer id="footer" class="wrap">
    <div>${logo}<p>${e(S.settings.address || 'Dasmariñas City, Cavite')}</p>
      ${external(ig(), 'Instagram ' + arrow)}
      <a href="/warehouse">Warehouse location ${arrow}</a>
    </div>
    <div><strong>Shop</strong>
      <a href="/shop">All sneakers</a>
      <a href="/request">Request a pair</a>
      <a href="/wishlist">Wishlist</a>
      ${S.manualCheckout ? '<a href="/track">Track an order</a>' : ''}
    </div>
    <div><strong>Customer care</strong>
      ${S.manualCheckout ? '<a href="/info/order">How to order</a><a href="/info/faq">FAQs</a><a href="/info/payment">Payment methods</a><a href="/info/shipping">Shipping &amp; delivery</a>' : '<a href="/info/order">How to order &amp; FAQs</a>'}
      <a href="/info/returns">Returns &amp; exchanges</a>
      <a href="/info/authenticity">${pages.authenticity}</a>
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
  const title = p.colorway && !p.title.endsWith(p.colorway) ? p.title + ' ' + p.colorway : p.title
  const chips = options
    .map(
      (size) =>
        `<a href="${bySize(size)}" aria-label="${e(title)}, US ${e(size)}" ${size === selectedSize?.size ? 'aria-current="true"' : ''}>${e(size.toLowerCase())}</a>`,
    )
    .join('')
  return `<article class="pair"><a href="${selectedSize ? bySize(selectedSize.size) : target}"><div class="photo">${photo(p.images[0], p.title)}</div>
 <span class="sku">${e(p.code || p.brand)}</span><h3>${e(title)}</h3>${price(selectedSize || cheapest(p))}</a>
 ${chips ? '<div class="pairSizes">US ' + chips + '</div>' : '<span class="unavailable">Sold out</span>'}
 ${heart(p)}${btn('quick', 'Quick view', 'quick', p.id)}</article>`
}
function heart(p) {
  return `<button class="save icon" aria-label="Save ${e(p.title)}" aria-pressed="${S.saved.includes(p.id)}" data-act="wish" data-id="${p.id}">${icon('heart')}</button>`
}
function home() {
  const items = S.inventory
  const all = (a, label) => [['', label], ...a]
  const filter = (key, label, arr) => select(key, label, all(arr, 'Any'), params.get(key), '')
  const priority = ['Nike', 'Adidas', 'New Balance', 'Puma']
  const brands = uniq(items.map((p) => p.brand)).sort((a, b) => {
    const rank = (x) => (priority.includes(x) ? priority.indexOf(x) : priority.length)
    return rank(a) - rank(b) || a.localeCompare(b)
  })
  const sizesForSale = sizes(items.flatMap((p) => variants(p).map((v) => v.size))).map((x) => [x, 'US ' + x])
  const drops = S.offers.filter((p) => p.kind === 'Drop')
  const banners = S.offers.filter(
    (p) =>
      p.kind !== 'Drop' && (p.kind === 'Banner' || p.minimum || p.brand || p.product || p.kind === 'Shipping'),
  )
  return `<section id="shop" class="wrap">
 <div class="listingTitle ${collection === 'All pairs' && !params.get('q') ? 'sr-only' : ''}"><h1>${e(params.get('q') ? 'Search results' : collection === 'All pairs' ? 'Shop' : collection)}</h1><span id="matched" aria-live="polite"></span></div>
 <div class="catalogBar"><div class="brandTabs" role="group" aria-label="Filter by brand">${btn('brandPick', 'All pairs <small id="pairCount"></small>', 'brandTab')}${brands.map((b) => btn('brandPick', e(b), 'brandTab', b)).join('')}</div>
 <div class="sorting">
 <label><span id="sizeName">All sizes</span><select id="sizePick" aria-label="US size"><option value="">All sizes</option>${sizesForSale.map(([x, label]) => '<option value="' + e(x) + '">' + e(label) + '</option>').join('')}</select>${icon('chevrondown')}</label>
 <label><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 3v18m-5-5 5 5 5-5M17 21V3m-5 5 5-5 5 5"/></svg><span id="sortName">Featured</span><select id="sortPick" aria-label="Sort by">${[
   ['', 'Featured'],
   ['new', 'Newest'],
   ['sold', 'Popularity'],
   ['low', 'Price, low to high'],
   ['high', 'Price, high to low'],
 ]
   .map(
     ([k, v]) =>
       '<option value="' +
       k +
       '" ' +
       (k ===
       (params.get('sort') ??
         (collection === 'New arrivals' ? 'new' : collection === 'Best sellers' ? 'sold' : ''))
         ? 'selected'
         : '') +
       '>' +
       v +
       '</option>',
   )
   .join('')}</select>${icon('chevrondown')}</label>
 ${ctl('filters', 'slidershorizontal', 'More filters')}${ctl('refresh', 'refreshcw', 'Refresh stock')}</div></div>
 <dialog id="filterDrawer" aria-labelledby="filterTitle"><div class="headrow"><h2 id="filterTitle">Filters</h2>${ctl('doneFilters', 'x', 'Close filters')}</div>
 <form id="filters">${filter('brand', 'Brand', uniq(items.map((p) => p.brand)).sort())}
 ${filter('availability', 'Availability', [
   ['stock', 'In stock'],
   ['out', 'Sold out'],
 ])}
 ${filter('size', 'Find my size', sizesForSale)}
 ${filter('budget', 'Budget', [
   ...budgets,
   ['3000', 'Up to ₱3,000'],
   ['4000', 'Up to ₱4,000'],
   ['5000', 'Up to ₱5,000'],
   ['6000', 'Up to ₱6,000'],
   ['more', 'Over ₱6,000'],
 ])}
 ${filter('category', 'Category', uniq(items.map((x) => x.category)))}<div class="tools">${btn('doneFilters', 'Show results', 'dark')}${btn('clearFilters', 'Clear all', 'link')}</div></form></dialog>
 <div id="selection"></div><div id="grid"></div></section>
 ${[...drops, ...banners].map((p) => `<section class="wrap drop">${p.image ? photo(p.image, '') : ''}<div><small>${p.kind === 'Drop' ? 'UPCOMING DROP' : 'STORE PROMO'}</small><h2>${e(p.title)}</h2>${p.kind === 'Percent' ? p.amount + '% off · ' : p.kind === 'Fixed' ? php(p.amount) + ' off · ' : p.kind === 'Shipping' ? 'Free shipping · ' : ''}${e(P(p.product)?.title || p.brand || '')} ${p.minimum ? 'Minimum ' + php(p.minimum) + ' · ' : ''}${p.kind === 'Drop' ? 'Starts ' + date(p.starts) : p.ends ? 'Ends ' + date(p.ends) : ''}</div></section>`).join('')}`
}
function setFilter(name, value) {
  const form = $('#filters')
  form.elements.namedItem(name).value = value
  form.dispatchEvent(new window.Event('change'))
}
function grid() {
  const form = $('#filters')
  if (!form) return
  const { size, budget, category, brand, availability } = vals(form)
  const sort = $('#sortPick').value,
    q = params.get('q') || ''
  $('#sortName').textContent =
    { low: 'Price ↑', high: 'Price ↓', sold: 'Popular', new: 'Newest' }[sort] || 'Featured'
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
  const mode = sort
  const candidates = (collection === 'Recently viewed' ? recent() : S.inventory).filter((p) => {
    if (
      (availability === 'stock' && !stock(p)) ||
      (availability === 'out' && stock(p)) ||
      (collection === 'Wishlist' && !S.saved.includes(p.id)) ||
      (collection === 'Best sellers' && !p.sold) ||
      (collection === 'On sale' && !p.variants.some((v) => v.net < Math.round(v.price * 100)))
    )
      return false
    if (!matches(p, q) || (category && category !== p.category)) return false
    return (
      (!size && !budget) ||
      (availability === 'out' && !size ? p.variants : variants(p)).some(
        (v) => (!size || size === v.size) && inBudget(budget, v.net),
      )
    )
  })
  $('#pairCount').textContent = candidates.length
  const pool = brand ? candidates.filter((p) => p.brand === brand) : candidates
  pool.sort((a, b) =>
    mode === 'sold'
      ? b.sold - a.sold
      : mode === 'new'
        ? Date.parse(b.created) - Date.parse(a.created)
        : mode
          ? (cheapest(a).net - cheapest(b).net) * (mode === 'high' ? -1 : 1)
          : collection === 'Recently viewed'
            ? 0
            : Number(!!stock(b)) - Number(!!stock(a)),
  )
  $('#matched').textContent = pool.length + (pool.length === 1 ? ' style' : ' styles')
  $('#filters [data-act=doneFilters]').textContent = 'Show ' + $('#matched').textContent
  $('#grid').innerHTML = list(
    pool.map(card),
    'No matches. Try another size or <a class="link" href="/request">request a pair</a>.',
  )
}
// Open the store profile directly. No order data or customer information goes into the URL.
function instagramOrder(label = 'Order on Instagram') {
  return `<a class="dark instagramOrder" href="${e(ig())}" target="_blank" rel="noopener noreferrer">${e(label)} ${icon('arrowupright')}</a>`
}
function purchaseButtons(p) {
  if (!stock(p)) return '<strong>Sold out</strong>'
  if (S.manualCheckout) return btn('add', 'Add to bag', 'dark') + btn('buy', 'Buy now', 'cta')
  return instagramOrder() + btn('add', 'Add to bag', 'cta')
}
function bagHandoff() {
  const unavailable = S.items.some(({ variant, qty }) => !(V(variant)?.quantity >= qty))
  const subtotal = S.items.reduce((sum, { variant, qty }) => sum + (V(variant)?.net || 0) * qty, 0)
  return `</div><aside class="cardbox handoff"><h2>Order by DM</h2>
  ${
    unavailable
      ? '<p>Update unavailable sizes or quantities before copying your bag.</p>'
      : '<div class="headrow"><strong>Subtotal</strong><strong>' +
        php(subtotal) +
        '</strong></div><p>Copy your bag, then paste it into an Instagram message. We’ll confirm availability, shipping and the final price there.</p>' +
        btn('copyPairs', 'Copy bag details', 'outline')
  }
  ${instagramOrder()}<small>Adding pairs to your bag doesn’t reserve stock.</small></aside></div></section>`
}
async function copyPairs() {
  if (prod && !selected) return toast('Choose an available US size first.')
  const items = prod ? [{ variant: selected, qty: 1 }] : S.items
  const lines = items.map(({ variant, qty }) => {
    const v = V(variant),
      p = P(v?.shop_product)
    if (!p || qty > v.quantity) throw Error('Update the unavailable pairs in your bag.')
    return (
      qty +
      ' × ' +
      caption(p).filter(Boolean).join(' · ') +
      ' (' +
      p.code +
      ') · US ' +
      v.size +
      ' · ' +
      php(v.net) +
      ' each'
    )
  })
  const message = ['Hi Sneaker Turf! Could you confirm availability and the total for:', ...lines].join('\n')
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
function product(p) {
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
 <div class="thumbs">${p.images.length > 1 ? p.images.map((s, i) => btn('slide', photo(s, 'Photo ' + (i + 1)), '', i)).join('') : ''}</div></div>
 <div class="detailcopy"><div class="headrow"><span class="eyebrow">${e(p.brand)} / ${e(p.code)}</span>${heart(p)}${ctl('share', 'share2', 'Share this pair')}</div>
 <h1>${e(caption(p)[0])}</h1><p class="variantName">${e(caption(p)[1])}</p><div id="retail">${price(V(selected) || cheapest(p))}</div>
 <div class="headrow"><strong>Select US size</strong><a class="link" href="/info/size">Size guide</a></div>
 <div class="choose">${[...p.variants]
   .sort((a, b) => parseFloat(a.size) - parseFloat(b.size))
   .map(
     (v) =>
       `<button data-act="size" data-id="${v.id}" aria-pressed="${v.id === selected}" ${!v.quantity ? 'disabled' : ''}>${e(v.size)}${p.variants.filter((x) => x.size === v.size).length > 1 ? '<small>' + php(v.net) + '</small>' : ''}${!v.quantity ? '<small>Sold out</small>' : ''}</button>`,
   )
   .join('')}</div>
 <small>W = women’s sizing</small>
 <div class="buy">${purchaseButtons(p)}</div>
 ${!S.manualCheckout && stock(p) ? '<div class="dmNote">' + btn('copyPairs', 'Copy pair details', 'link') + '<span>Paste into your DM to confirm stock and delivery.</span></div>' : ''}
 <details><summary>Product details</summary>
 <p class="prose">${e(p.description)}</p>
 <p>${e(p.brand)} · ${e(p.code)} ${e(p.condition)}</p>
 <p class="quiet">${e(p.authenticity)} <a href="/info/authenticity">${pages.authenticity}</a></p>
 <div class="tools">${S.manualCheckout || !stock(p) ? btn('inquire', 'Inquire on Instagram', 'link') : ''}${btn('restock', 'Restock alert', 'link')}</div></details>
 <details><summary>Delivery &amp; returns</summary><p>${S.manualCheckout ? 'Choose a delivery option at checkout to see the cost.' : 'Message us on Instagram to confirm shipping or pickup.'}</p><p><a href="/info/shipping">Delivery & pickup</a> · <a href="/info/returns">Returns</a></p></details>
 <details class="reviews"><summary>Reviews${p.reviews.length ? ' (' + p.reviews.length + ')' : ''}</summary>${list(
   p.reviews.map((r) => '<p>' + r.rating + '/5' + ' · ' + e(r.body) + '</p>'),
   'No published reviews yet.',
 )}${btn('review', 'Write a review', 'outline')}</details></div></div>
 <h2>Related sneakers</h2><div class="related">${related.map(card).join('')}</div></section>`
}
function totals(q, quoted = true) {
  return `<div class="totals">${[
    ['Subtotal', q.subtotal],
    ['Promotion', -q.promo],
    ['Voucher', -q.voucher],
    ['Shipping', q.fee],
    ...(q.service ? [['COD fee', q.service]] : []),
    ['Total', q.total],
  ]
    .filter(([k]) => (k !== 'Voucher' || q.voucher > 0) && (k !== 'Promotion' || q.promo > 0))
    .map(
      ([k, v]) => '<div><span>' + k + '</span><b>' + (k === 'Shipping' && !quoted ? '—' : php(v)) + '</b></div>',
    )
    .join('')}</div>`
}
const addrFields = (
  a = {},
) => `<div class="fields">${f('name', 'Full name', a.name || S.me?.name)}${f('mobile', 'Mobile number', a.mobile, 'tel')}${f('email', 'Email', a.email || S.me?.email, 'email')}</div><h3>Delivery address</h3><div class="fields">${f('street', 'House number and street', a.street)}${f('barangay', 'Barangay', a.barangay)}${f('city', 'City / municipality', a.city)}${f('province', 'Province / Metro Manila', a.province)}
${select('region', 'Region', [['', 'Select region'], 'NCR', 'CAR', 'I', 'II', 'III', 'IV-A', 'MIMAROPA', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'BARMM', 'NIR'], a.region)}
${f('postal', 'Postal code', a.postal, 'text', 'inputmode="numeric" pattern="[0-9]{4}" required')}</div>${f('instructions', 'Delivery instructions (optional)', a.instructions, 'textarea', '')}`
function bag() {
  if (S.me?.admin && path === '/checkout')
    return paper(
      'Owner session',
      '<p>Use a separate customer session for checkout.</p>' + btn('logout', 'Sign out', 'outline'),
    )
  if (!S.items.length)
    return '<section class="paper"><h1>Your bag is empty</h1><a class="cta" href="/shop">Explore sneakers</a></section>'
  const checking = path === '/checkout'
  const items = `<section class="wrap page"><h1>${checking ? 'Checkout' : 'Your bag'}</h1><div class="checkout ${checking ? 'placing' : ''}"><div>
 ${S.items
   .map(({ variant, qty }) => {
     const v = V(variant),
       p = P(v?.shop_product)
     if (!p) return '<p>Unavailable pair ' + btn('remove', 'Remove', 'link', variant) + '</p>'
     return `<div class="item">${photo(p.images[0], p.title)}<div><h3><a href="${href(p)}">${e(p.title)}</a></h3>${price(v)}${
       checking
         ? '<p>US ' + e(v.size) + ' · Qty ' + qty + '</p>'
         : select(
             'v',
             'Size',
             p.variants
               .filter((x) => x.quantity || x.id === variant)
               .map((x) => [x.id, 'US ' + x.size + ' · ' + php(x.net)]),
             variant,
             'data-from="' + variant + '"',
           )
     }${qty > v.quantity ? '<p>Insufficient stock</p>' : ''}</div>
 ${checking ? '' : `<div>${btn('minus', '−', 'outline', variant)} ${qty} ${btn('plus', '+', 'outline', variant)}<br>${btn('remove', 'Remove', 'link', variant)}</div>`}</div>`
   })
   .join('')}
 ${checking ? '<a class="link" href="/bag">Edit bag</a>' : '<a class="link" href="/shop">Continue shopping</a>'}
`
  if (!S.manualCheckout) return items + bagHandoff()
  return (
    items +
    `<form id="delivery">${
      checking
        ? '<h2>Contact details</h2>' +
          (S.me
            ? '<div id="savedAddresses"></div>'
            : '<p>Guest checkout · <a class="link" href="/account">Sign in</a></p>') +
          '<div id="addressFields">' +
          addrFields() +
          '</div>'
        : '<h3>Estimate delivery</h3>' +
          select('region', 'Area', [
            ['', 'Select area'],
            ['NCR', 'Metro Manila'],
            ['Other', 'Provincial'],
          ]) +
          f('city', 'City (same-day options)', '', 'text', '')
    }
 <div id="methods"></div><div id="payments"></div></form></div>
 <aside class="cardbox"><h2>Order summary</h2><details ${voucher ? 'open' : ''}><summary>Have a voucher?</summary><form id="voucher">${f('code', 'Voucher code', voucher, 'text', '')}${submit('Apply code')}</form></details><div id="quote"></div><div id="proceed"></div></aside></div></section>`
  )
}
let version = 0
async function calculate() {
  const ver = ++version,
    fm = $('#delivery')
  if (!fm) return
  quote = null
  $('#proceed').innerHTML = ''
  $('#quote').textContent = 'Checking prices and stock…'
  const b = vals(fm)
  try {
    const r = await run('quote', { ...b, voucher })
    if (ver !== version) return
    quote = r
    const delivery = r.options.find((x) => x.id === b.shipping)
    $('#methods').innerHTML = select(
      'shipping',
      'Delivery method',
      [
        ['', 'Select delivery'],
        ...r.options.map((x) => [x.id, x.name + ' · ' + php(r.free || x.type === 'Pickup' ? 0 : x.fee)]),
      ],
      b.shipping,
    )
    $('#payments').innerHTML =
      path === '/checkout' && delivery
        ? select('payment', 'Payment method', [['', 'Select payment'], ...r.payments], b.payment)
        : ''
    $('#quote').innerHTML =
      totals(r, !!delivery) +
      (delivery ? '' : '<small>Shipping is calculated when a delivery method is selected.</small>')
    $('#proceed').innerHTML = !S.settings.open
      ? 'Checkout is paused. Please contact us.'
      : path === '/bag'
        ? btn('checkout', 'Checkout', 'dark')
        : btn('reviewOrder', 'Review order', 'dark')
  } catch (err) {
    if (ver === version) $('#quote').textContent = err.message
  }
}
function reviewOrder() {
  if (!$('#delivery').reportValidity() || !quote) return
  orderDraft = { ...vals($('#delivery')), voucher, lines: quote.lines, total: quote.total }
  const a = orderDraft
  const key = JSON.stringify(a.lines) + a.shipping + a.payment + a.total
  try {
    const prev = JSON.parse(sessionStorage.getItem('pendingOrder') || '{}')
    request = prev.key === key ? prev.id : crypto.randomUUID()
    sessionStorage.setItem('pendingOrder', JSON.stringify({ id: request, key }))
  } catch {
    request ||= crypto.randomUUID()
  }
  panel(
    'Review your order',
    `<p>${[a.name, a.email, a.mobile, a.street, a.barangay, a.city, a.province, a.region, a.postal, a.instructions].map(e).filter(Boolean).join(' · ')}</p><p>${e(quote.options.find((x) => x.id === a.shipping).name)} / ${e(a.payment)}</p>
 ${quote.lines.map((l) => '<p>' + e(l.title) + ' · US ' + e(l.size) + ' × ' + l.qty + ' · ' + php(l.total) + '</p>').join('')}
 ${totals(quote)}<p><a href="/info/terms" target="_blank">Terms</a> · <a href="/info/privacy" target="_blank">Privacy</a></p>
 ${btn('place', 'Place order', 'cta')}`,
  )
}
async function add(buy) {
  if (!selected) return toast('Choose an available US size first.')
  const updated = await run('change', { id: selected, qty: 1, add: true })
  Object.assign(S, updated)
  count()
  if (buy) location.assign('/checkout')
  else
    panel(
      'Added to bag',
      '<p>' +
        e(prod.title) +
        ' · US ' +
        e(V(selected).size) +
        '</p><a class="cta" href="/bag">View bag</a>' +
        btn('close', 'Continue shopping', 'link'),
    )
}
function count() {
  const n = S.items.reduce((a, x) => a + x.qty, 0)
  $('#count').textContent = n || ''
  $('#count').hidden = !n
}
async function change(id, delta, swap) {
  const x = S.items.find((v) => v.variant === id)
  await run('change', { id: swap || id, qty: delta === null ? 0 : x.qty + delta, from: swap ? id : null })
  location.reload()
}
const actions = {
  copyPairs,
  logout,
  refresh: () => location.reload(),
  close: () => $('#panel').close(),
  quick: (id) => {
    const p = P(id)
    panel(
      p.title,
      '<div class="quickPhoto">' +
        photo(p.images[0], p.title) +
        '</div><p>' +
        e(p.code) +
        ' · ' +
        e(p.colorway) +
        '</p>' +
        price(cheapest(p)) +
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
      `<div class="flow">${nav()}${S.manualCheckout ? '<a href="/track">Track order</a>' : ''}<a href="/account">My account</a>${modes
        .filter((m) => !['New arrivals', 'On sale', 'All pairs'].includes(m))
        .map((m) => '<a href="/shop?view=' + encodeURIComponent(m) + '#shop">' + m + '</a>')
        .join('')}<a href="/request">Request a pair</a><a href="/info/order">How to order</a></div>`,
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
  wish: async (id) => {
    Object.assign(S, await run('wish', { id, remove: S.saved.includes(id) }))
    if (prod) $('.save').setAttribute('aria-pressed', S.saved.includes(prod.id))
    document
      .querySelectorAll('.save')
      .forEach((b) => b.setAttribute('aria-pressed', String(S.saved.includes(b.getAttribute('data-id')))))
    grid()
    toast(S.saved.includes(id) ? 'Added to wishlist' : 'Removed from wishlist')
  },
  size: (id) => {
    selected = id
    $('#retail').innerHTML = price(V(id))
    document
      .querySelectorAll('.choose button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-id') === id)))
  },
  slide: (i) =>
    $('.gallery').children[i].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' }),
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
  inquire: () => {
    const v = V(selected)
    const msg =
      'Hi Sneaker Turf! Is ' +
      prod.title +
      ' (' +
      prod.code +
      ')' +
      (v ? ' in US ' + v.size + ' for ' + php(v.net) : '') +
      ' available?'
    panel(
      'Inquire on Instagram',
      f('message', 'Paste this message on Instagram', msg, 'textarea', 'readonly') +
        btn('copy', 'Copy message', 'link') +
        ' ' +
        external(ig(), 'Open Instagram ↗'),
    )
  },
  copy: async () => {
    const x = $('#panel textarea')
    x.select()
    try {
      await navigator.clipboard.writeText(x.value)
      toast('Copied')
    } catch {
      toast('Select and copy the message.')
    }
  },
  add: () => add(false),
  buy: () => add(true),
  minus: (id) => change(id, -1),
  plus: (id) => change(id, 1),
  remove: (id) => change(id, null),
  checkout: () => {
    try {
      sessionStorage.setItem('voucher', voucher)
    } catch {}
    location.assign('/checkout')
  },
  reviewOrder,
  place: async () => {
    let r
    try {
      r = await run('place', { ...orderDraft, request })
    } catch (err) {
      const receipt = await run('receipt', { request }).catch(() => null)
      if (!receipt)
        throw Error('Connection interrupted. Reopen checkout before retrying. Do not place a separate order.')
      if (!receipt.tracking) throw err
      r = receipt
    }
    try {
      sessionStorage.removeItem('voucher')
      sessionStorage.removeItem('pendingOrder')
    } catch {}
    location.replace('/track#' + r.tracking)
  },
}
const forms = {
  searchForm: (b) => location.assign('/shop?q=' + encodeURIComponent(b.q) + '#shop'),
  voucher: async (b) => {
    voucher = b.code.trim()
    await calculate()
  },
  delivery: () => (path === '/checkout' ? reviewOrder() : calculate()),
  filters: grid,
}
const pages = {
  about: 'About Sneaker Turf PH',
  contact: 'Contact us',
  faq: 'FAQs',
  order: 'How to order',
  payment: 'Payment methods',
  shipping: 'Shipping & delivery',
  returns: 'Returns & exchanges',
  privacy: 'Privacy policy',
  terms: 'Terms & conditions',
  authenticity: document.body.dataset.checkout === 'manual' ? 'Authenticity policy' : 'Authenticity guarantee',
  size: 'Size guide',
}
async function init(next) {
  S = next || (await run('catalog'))
  if (path === '/track' && !S.manualCheckout && !/^#[a-f0-9]{64}$/.test(location.hash)) {
    location.replace('/info/order')
    return
  }
  try {
    voucher = sessionStorage.getItem('voucher') || ''
    if (path === '/checkout') {
      const previous = JSON.parse(sessionStorage.getItem('pendingOrder') || '{}')
      if (previous.id) {
        const receipt = await run('receipt', { request: previous.id })
        if (receipt.tracking) {
          sessionStorage.removeItem('voucher')
          sessionStorage.removeItem('pendingOrder')
          location.replace('/track#' + receipt.tracking)
          return
        }
      }
    }
  } catch {}
  let content = ''
  const preview = path === '/' && S.me?.admin && params.get('preview') === '1'
  if (preview) {
    const draft = JSON.parse(sessionStorage.getItem('homeDraft') || 'null')
    if (draft)
      Object.assign(S.settings, {
        homepage: draft,
        announcement: draft.announcement,
        address: draft.address,
        contact: draft.contact,
        instagram: draft.instagram,
        facebook: draft.facebook,
        messenger: draft.messenger,
      })
    else return location.replace('/admin#Homepage')
  }
  if (browse) content = home()
  else if (path === '/' || path === '/brands')
    content =
      (preview ? '<div class="notice">Draft preview · <a href="/admin#Homepage">Back to editor</a></div>' : '') +
      landing(S, { card, stock, href, photo, sizes, rotation, warehouseSection }, path === '/brands', preview)
  else if (/^\/sneakers\/[a-z0-9-]+$/.test(path) && P(path.slice(-36))) content = product(P(path.slice(-36)))
  else if (['/bag', '/checkout'].includes(path)) content = bag()
  else content = await extraPage()
  $('#app').innerHTML = header() + content + footer()
  if (path === '/') startRotation()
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
  if (!next && location.hash === '#faq' && $('#faq')) {
    $('#faq').open = true
    $('#faq').scrollIntoView()
  }
  if (!next && ['#shop', '#footer', '#visit'].includes(location.hash)) $(location.hash)?.scrollIntoView()
  if ($('#savedAddresses')) {
    const addresses = await api('account/addresses')
    if (addresses.length) {
      $('#savedAddresses').innerHTML = select(
        'saved',
        'Saved address',
        [['', 'New address'], ...addresses.map((x) => [x.id, x.details.street + ' · ' + x.details.city])],
        '',
        '',
      )
      $('#savedAddresses select').onchange = (ev) => {
        $('#addressFields').innerHTML = addrFields(addresses.find((x) => x.id === ev.target.value)?.details)
        calculate()
      }
    }
  }
  if (path === '/bag' || $('#delivery')) {
    if ($('#delivery'))
      $('#delivery').onchange = (ev) => {
        if (['shipping', 'region', 'city', 'payment'].includes(ev.target.name)) calculate()
      }
    /** @type {NodeListOf<HTMLSelectElement>} */
    const sizeFields = document.querySelectorAll('select[data-from]')
    sizeFields.forEach(
      (el) =>
        (el.onchange = () =>
          change(el.dataset.from, 0, el.value).catch((err) => {
            el.value = el.dataset.from
            toast(err.message)
          })),
    )
    if ($('#delivery')) await calculate()
  }
}
function warehouseSection(home = false) {
  // Google Maps place 0x3397d50066000a87:0x18ae27b09b25d0d7, Sneaker Turf Warehouse 2.
  const pin = '14.3437622,120.9318104'
  const directions = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(pin)
  const embed =
    'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d483.180360639785!2d120.93181039999999!3d14.3437622!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3397d50066000a87%3A0x18ae27b09b25d0d7!2sSneaker%20Turf%20Warehouse%202!5e0!3m2!1sen!2sph!4v1798765943514!5m2!1sen!2sph'
  return `<section class="wrap warehouse${home ? ' visit' : ''}" id="visit" aria-labelledby="visitTitle">
    <div>
    ${
      home
        ? `<div class="visitLabel">${icon('mappin')} Visit us · Warehouse 2</div>
      <h2 id="visitTitle">See them<br>in person.</h2>`
        : '<a href="/shop" class="link">← Shop sneakers</a><h1 id="visitTitle">Warehouse 2</h1>'
    }
    <address>Block 3, Lot 16, Southplains Subdivision<br>Sydney Street corner Bonn Street<br>Dasmariñas City, Cavite</address>
    <p>Send us the pair and your US size on Instagram so we can confirm availability and a time to visit.</p>
    <div class="warehouseLinks">
    <a class="dark instagramOrder" href="${e(directions)}" target="_blank" rel="noopener noreferrer">Get directions ${icon('arrowupright')}</a>
    <a class="link" href="${e(ig())}" target="_blank" rel="noopener noreferrer">Message on Instagram ↗</a>
    </div></div>
    <iframe title="Sneaker Turf Warehouse 2 on Google Maps" loading="lazy" allowfullscreen
      referrerpolicy="no-referrer" src="${embed}"></iframe>
  </section>`
}
async function extraPage() {
  if (path === '/warehouse') return warehouseSection()
  if (path === '/track') return tracking()
  if (['/account', '/activate'].includes(path)) return accountPage()
  if (path === '/request' || path.startsWith('/info/')) return information()
  return paper('Pair not found', '<p>This page is unavailable.</p><a class="cta" href="/">Explore sneakers</a>')
}
bind(actions, forms)
init().catch(errorView)
let syncing = false
async function sync() {
  if (
    !S ||
    (!prod && path !== '/' && !browse && path !== '/brands') ||
    document.hidden ||
    syncing ||
    $('#filterDrawer')?.open ||
    $('#panel').open
  )
    return
  syncing = true
  try {
    const next = await run('catalog', { revision: S.revision })
    if (!next.inventory || $('#panel').open || $('#filterDrawer')?.open) return
    const chosen = selected
    const y = window.scrollY
    await init(next)
    if (chosen && V(chosen)?.quantity && $('.choose')) actions.size(chosen)
    window.scrollTo(0, y)
  } catch {
  } finally {
    syncing = false
  }
}
setInterval(sync, trial ? 5000 : 30000)
if (browse || path === '/' || path === '/brands' || path.startsWith('/sneakers/')) onChange(sync)
if (path === '/')
  addEventListener('hashchange', () => {
    if (location.hash === '#shop' && !browse) location.replace('/shop')
  })
document.addEventListener('visibilitychange', sync)
window.addEventListener('pageshow', (ev) => {
  if (ev.persisted) location.reload()
})
const paper = (title, html) => '<section class="paper read"><h1>' + e(title) + '</h1>' + html + '</section>'
const secret = () => location.hash.slice(1)
async function tracking() {
  if (!secret())
    return paper(
      'Track an order',
      '<p>Paste your existing order tracking link. Keep it confidential.</p><form id="track">' +
        f('url', 'Tracking link', '', 'url') +
        submit('View order') +
        '</form>',
    )
  const o = await api('orders/track', { token: secret() })
  const m = o.method
  if (o.payable && m.qr && /^\/media\/[a-f0-9-]{36}$/.test(m.qr)) {
    fetch(m.qr, { headers: { 'X-Tracking': secret() } })
      .then(async (response) => {
        if (!response.ok) throw Error()
        const reader = new FileReader()
        const blob = await response.blob()
        const src = await new Promise((resolve, reject) => {
          reader.onerror = reject
          reader.onload = () => resolve(String(reader.result))
          reader.readAsDataURL(blob)
        })
        const img = document.createElement('img')
        img.alt = 'Merchant QR'
        img.src = src
        $('#merchantQR')?.replaceChildren(img)
      })
      .catch(() => {
        if ($('#merchantQR'))
          $('#merchantQR').textContent =
            'Payment QR unavailable. Refresh or contact the store before transferring.'
      })
  }
  let synced = performance.now(),
    stamp = Date.parse(o.serverTime),
    checking = false,
    disconnected = false,
    lastCheck = -Infinity
  const syncTime = async () => {
    if (checking || document.hidden || $('#proof')?.dataset.busy) return
    checking = true
    lastCheck = performance.now()
    try {
      const fresh = await api('orders/track', { token: secret() })
      if (fresh.revision !== o.revision) {
        location.reload()
        return
      }
      disconnected = false
      synced = performance.now()
      stamp = Date.parse(fresh.serverTime)
      tick()
    } catch {
      disconnected = true
      if ($('#clockNote'))
        $('#clockNote').textContent = 'Reconnect to confirm your reservation before sending money.'
    } finally {
      checking = false
    }
  }
  const tick = () => {
    const el = $('#holdClock')
    if (!el) return
    const sec = Math.max(0, Math.ceil((Date.parse(o.expires) - stamp - (performance.now() - synced)) / 1000))
    el.textContent = [Math.floor(sec / 60), sec % 60].map((n) => String(n).padStart(2, '0')).join(':')
    const note = disconnected
      ? 'Reconnect to confirm your reservation before sending money.'
      : !sec
        ? 'Time is up. Checking the order…'
        : sec <= 60
          ? '1 minute or less. Submit now.'
          : sec <= 300
            ? '5 minutes or less remaining.'
            : sec <= 600
              ? '10 minutes or less remaining.'
              : 'Complete payment and submit proof before the timer expires.'
    if ($('#clockNote').textContent !== note) $('#clockNote').textContent = note
    el.parentElement.classList.toggle('urgent', sec <= 600)
    if (!sec) {
      $('#proof button').disabled = true
      $('#paymentDirections').hidden = true
      if (!checking && performance.now() - lastCheck > 4000) syncTime()
    }
  }
  if (o.expires && o.payable) {
    setInterval(tick, 500)
    setTimeout(tick, 0)
  }
  setInterval(syncTime, document.body.classList.contains('trial') ? 5000 : 15000)
  document.addEventListener('visibilitychange', syncTime)
  const groups = new Map()
  for (const item of o.items) {
    const key = JSON.stringify([item.title, item.sku, item.size])
    if (!groups.has(key)) groups.set(key, { ...item, qty: 0, sum: 0 })
    const g = groups.get(key)
    g.qty++
    g.sum += +item.net
  }
  const copy = {
    'Under Review':
      'Payment proof submitted successfully!\n\nYour pair is secured while we verify your payment. You will receive an update once our team confirms your transaction.',
    'Resubmission Requested':
      'Your pair is still reserved. Upload a clearer proof below. Do not pay a second time.',
    Rejected: 'Payment rejected and order cancelled. Contact us if your account was debited.',
  }
  const message =
    o.state === 'Awaiting Payment' && !o.payable
      ? 'Your payment window has closed. Do not transfer funds. Refresh for the final status or contact us for help.'
      : o.state === 'Expired'
        ? 'Your reservation has expired. The pair has been released back into inventory. Please check availability before placing another order.'
        : o.state === 'Confirmed' && o.payment === 'Paid'
          ? 'Payment verified! Your order is confirmed and will be prepared for shipment.'
          : copy[o.payment]
  return paper(
    o.ref,
    `
    <div class="orderLayout"><div class="orderState"><h2>${e(o.state)}</h2>
    ${o.expires && o.payable ? '<div class="hold"><strong>Time to submit proof</strong><b id="holdClock" role="timer">--:--</b><span id="clockNote" role="status"></span></div>' : ''}
    ${message ? '<p class="hold prose">' + e(message) + '</p>' : ''}
    ${o.reason ? '<p><strong>Store note</strong> · ' + e(o.reason) + '</p>' : ''}
    <h3>${e(m.type)} · ${e(o.payment)}</h3>
    <strong>${o.payable || (o.payment === 'Unpaid' && o.expires) ? 'Amount due' : 'Order total'} · ${php(o.total)}</strong>
    <p>Keep this link private. ${btn('trackCopy', 'Copy tracking link', 'link')}</p>
    ${[...groups.values()].map((x) => '<div class="item">' + photo(x.image, x.title) + '<div>' + e(x.title) + '<span class="pairSize">US ' + e(x.size) + ' · Qty ' + x.qty + ' · ' + php(x.sum) + '</span></div></div>').join('')}
    <p>${e(o.delivery)} · ${e(o.courier)} ${e(o.waybill)}<br>${e(o.instructions)}</p>
    </div><div class="paymentSide">
    ${
      o.payable
        ? `<div id="paymentDirections"><p class="prose">${e(m.instructions)}</p><strong>${e(m.account)}</strong>${m.qr ? '<div id="merchantQR">Loading merchant QR…</div>' : ''}
    ${document.body.classList.contains('trial') ? '<p>Save a sample receipt and attach it below. <a class="link" download href="/samples/sample-a.png">Sample A</a> · <a class="link" download href="/samples/sample-b.png">Sample B</a></p>' : ''}<form id="proof" data-revision="${o.revision}">${f('reference', 'Transaction reference')}${fileField('Upload Proof of Payment · JPEG, PNG or WebP up to 4 MB', 'photo', true)}
    <small>Choosing an image does not submit it. Wait for the Under Review confirmation.</small>${submit('Confirm Payment Submission')}</form></div>`
        : o.payment === 'Unpaid' && !['Cancelled', 'Returned', 'Expired'].includes(o.state)
          ? '<p>' +
            e(m.instructions || 'Pay when you receive your pair.') +
            '</p>' +
            (o.expires ? '<p>Awaiting store confirmation until ' + date(o.expires) + '</p>' : '')
          : ''
    }
    ${o.state === 'Expired' ? btn('again', 'Buy Again', 'dark') + (o.helpRequested ? '<p>' + (o.resolved ? 'Assistance reviewed. Please contact the store.' : 'Your request is with the team.') + '</p>' : '<form id="lateHelp"><h3>Already transferred money?</h3><p>Do not send more money. The team will check your transfer. This does not reserve stock.</p>' + f('message', 'Reference and transfer time only. Never send a PIN.', '', 'textarea', 'required maxlength="500"') + submit('Request payment assistance') + '</form>') : ''}
    ${totals({ ...o, promo: o.discount, voucher: null })}
    </div></div><h3>Order history</h3><ol class="timeline">${o.events.map((t) => '<li>' + e(t.label) + '<small>' + date(t.at) + '</small></li>').join('')}</ol>
    ${btn('refresh', 'Refresh status', 'outline')} <a class="link" href="/info/contact">Contact us</a>`,
  )
}
actions.again = async () => {
  await api('orders/again', { token: secret() })
  location.assign('/bag')
}
forms.lateHelp = async (b) => {
  await api('orders/help', { token: secret(), message: b.message })
  location.reload()
}
actions.trackCopy = async () => {
  try {
    await navigator.clipboard.writeText(location.href)
    toast('Copied')
  } catch {
    panel('Save your link', f('url', 'Copy link', location.href, 'url', 'readonly'))
  }
}
forms.track = (b) => {
  const u = new URL(b.url)
  if (u.origin !== location.origin || u.pathname !== '/track' || !/^#[a-f0-9]{64}$/.test(u.hash))
    throw Error('Check the tracking link.')
  location.replace(u.href)
}
forms.proof = async (b, form) => {
  const key = [b.photo.name, b.photo.size, b.photo.lastModified, b.reference].join('|')
  if (form.dataset.key !== key) {
    const proof = await upload('proof', b.photo)
    form.dataset.key = key
    form.dataset.submission = crypto.randomUUID()
    form.dataset.proof = proof.id
  }
  await api('orders/proof', {
    token: secret(),
    reference: b.reference,
    proof: form.dataset.proof,
    submission: form.dataset.submission,
    revision: Number(form.dataset.revision),
  })
  location.reload()
}
if (path === '/track' || path === '/activate') window.onhashchange = () => location.reload()
let profile
async function accountPage() {
  if (S.me?.admin)
    return paper(
      'Store owner',
      '<a class="cta" href="/admin">Manage store</a> ' + btn('logout', 'Sign out', 'outline'),
    )
  const pw = f('password', 'Password', '', 'password', 'required minlength="12" maxlength="160"')
  if (path === '/activate')
    return paper(
      'Set your password',
      '<form id="activate">' +
        pw +
        '<small>Use at least 12 characters.</small>' +
        submit('Save password') +
        '</form>',
    )
  if (!S.me)
    return paper(
      'Your account',
      '<form id="signIn">' +
        f('email', 'Email', '', 'email') +
        pw +
        submit('Sign in') +
        '</form><div class="tools">' +
        btn('register', 'Create account', 'outline') +
        btn('recover', 'Forgot password?', 'link') +
        '</div><a href="/bag">Continue as a guest →</a>',
    )
  profile = await api('account/profile')
  return paper(
    S.me.name,
    `<p>${e(S.me.email)}</p><div class="tools">${btn('profile', 'Edit name', 'outline')}${btn('logout', 'Sign out', 'link')}<a class="link" href="/wishlist">Wishlist</a></div>
 <h2>Saved addresses</h2>${list(
   profile.addresses.map(
     ({ id, details: a }) =>
       '<p>' +
       [a.name, a.street, a.barangay, a.city].map(e).join(', ') +
       ' ' +
       btn('address', 'Edit', 'link', id) +
       btn('deleteAddress', 'Remove', 'link', id) +
       '</p>',
   ),
   'No saved addresses yet.',
 )}${btn('address', 'Add address', 'outline')}
 ${
   S.manualCheckout || profile.orders.length
     ? '<h2>Order history</h2>' +
       list(
         profile.orders.map(
           (x) =>
             '<p><b>' +
             e(x.ref) +
             ' · ' +
             php(x.total) +
             '</b><br>' +
             date(x.created) +
             ' · ' +
             x.state +
             ' · ' +
             x.payment +
             '<br><a class="link" href="/track#' +
             x.tracking +
             '">Track order</a>' +
             btn('reorder', 'Add again', 'link', x.ref) +
             '</p>',
         ),
         'Orders placed while signed in will appear here.',
       )
     : ''
 }`,
  )
}
const mailForm = (signup) =>
  panel(
    signup ? 'Create your account' : 'Reset password',
    '<form id="' +
      (signup ? 'signup' : 'recover') +
      '">' +
      (signup ? f('name', 'Full name') : '') +
      f('email', 'Email', '', 'email') +
      submit('Email me a private link') +
      '</form>',
  )
const updateAccount = async (k, b) => {
  await api('account/' + k, b)
  location.reload()
}
const mailLink = async (k, b) => {
  const r = await api('auth/' + k, b)
  panel(
    'Email verification',
    '<p>' +
      e(r.message) +
      '</p>' +
      (r.activation ? '<a class="cta" href="' + e(r.activation) + '">Open test activation</a>' : ''),
  )
}
Object.assign(actions, {
  register: () => mailForm(true),
  recover: () => mailForm(false),
  profile: () =>
    panel('Profile', '<form id="profile">' + f('name', 'Full name', S.me.name) + submit('Save') + '</form>'),
  address: (id) =>
    panel(
      'Delivery address',
      '<form id="address"><input type="hidden" name="id" value="' +
        e(id) +
        '">' +
        addrFields(profile.addresses.find((x) => x.id === id)?.details) +
        submit('Save address') +
        '</form>',
      true,
    ),
  deleteAddress: (id) => updateAccount('remove', { id }),
  reorder: async (ref) => {
    await api('account/reorder', { ref })
    location.assign('/bag')
  },
})
Object.assign(forms, {
  signIn: async (b) => {
    await api('auth/login', b)
    location.reload()
  },
  signup: (b) => mailLink('signup', b),
  recover: (b) => mailLink('recover', b),
  activate: async (b) => {
    await api('auth/activate', { ...b, token: secret() })
    location.replace('/account')
  },
  address: (b) => updateAccount('save', b),
  profile: (b) => updateAccount('name', b),
})
function orderGuide(key) {
  const topics = [
    [
      'account',
      'Do I need a store account?',
      'No. You can browse as a guest and order through Instagram. A store account lets you use your bag and wishlist across devices.',
    ],
    [
      'stock',
      'Does my bag reserve a pair?',
      'No. Sizes can sell out while you browse. Wait for our team to confirm availability in your chat.',
    ],
    [
      'payment',
      'How do I pay?',
      'We’ll confirm the price, delivery fee and payment instructions in the same conversation. Check that you’re messaging our official account before sending money. We don’t collect payments on this site.',
    ],
    [
      'shipping',
      'Can I get delivery or pick up my pair?',
      'Send your city or municipality for a delivery estimate. For pickup in Dasmariñas, confirm the time and meeting point with us before visiting. <a class="link" href="/warehouse">View warehouse location</a>',
    ],
    [
      'support',
      'How do I follow up or request a return?',
      'Reply in the same Instagram conversation so we can find your order. For problems with a pair, see <a class="link" href="/info/returns">returns &amp; exchanges</a>.',
    ],
  ]
  return paper(
    'How to order & FAQs',
    `<div class="storeGuide">
    <ol>
      <li>Choose your US size and tap <strong>Copy pair details</strong>. For multiple pairs, add them to your bag and tap <strong>Copy bag details</strong>.</li>
      <li>Tap <strong>Order on Instagram</strong>. Paste the details into a direct message and send it to us.</li>
      <li>Wait for us to confirm stock, your total and delivery or pickup details before paying.</li>
    </ol>
    ${instagramOrder()}
    <h2>Frequently asked questions</h2>
    ${topics.map(([id, question, answer]) => `<details${id === key ? ' open' : ''}><summary>${question}</summary><p>${answer}</p></details>`).join('')}
  </div>`,
  )
}

const instagramPolicies = {
  returns: [
    [
      'Wrong pair or a defect?',
      'Reply in your original Instagram conversation with the model, size and what went wrong. Photos of the pair, box label and proof of purchase can help us check the issue. Keep personal and payment details out of photos.',
    ],
    [
      'If the fit isn’t right',
      'If you received the size you ordered and want to change it, keep the pair unworn and save the packaging. Message us to check exchange options and available sizes.',
    ],
    [
      'Before sending a pair back',
      'Confirm the return address, shipping arrangements and any costs with us first. For a faulty or misdescribed pair, we’ll discuss the remedies that apply, including repair, replacement or refund. Your rights under Philippine consumer law remain in place.',
    ],
  ],
  authenticity: [
    [
      'Our promise',
      'Sneaker Turf PH sells original, authentic sneakers. Check the model, colorway, SKU and listed condition on the product page before ordering.',
    ],
    [
      'Before you buy',
      'Send us the product link or SKU on Instagram. Ask about the box label, materials or any detail you’d like to see up close.',
    ],
    [
      'If you have a concern',
      'Reply in your original conversation and tell us what looks different. Include photos of the shoes and labels if available. We’ll review the concern with you. See our <a class="link" href="/info/returns">returns &amp; exchanges</a> policy for next steps.',
    ],
  ],
  terms: [
    [
      'Ordering on Instagram',
      'The catalog shows prices in Philippine pesos. Adding a pair to your bag, copying its details or requesting a pair doesn’t place an order or reserve stock. Orders are arranged directly with Sneaker Turf PH on Instagram.',
    ],
    [
      'Confirming your order',
      'Check the model, US size, quantity, final price and delivery or pickup arrangements with us in the chat. Stock and prices can change before confirmation. Wait for our payment instructions before sending money.',
    ],
    [
      'Changes and cancellations',
      'If you need to change or cancel an order, reply in the same chat as soon as possible. We’ll check what can still be changed based on the order’s status. For issues after delivery, see <a class="link" href="/info/returns">returns &amp; exchanges</a>.',
    ],
  ],
  privacy: [
    [
      'Browsing and saved items',
      'Sneaker Turf PH uses a session cookie to remember your bag, wishlist and sign-in. The guest cookie lasts up to 90 days. Your browser also stores your light or dark mode preference and recently viewed and featured pairs. You can clear these in your browser settings.',
    ],
    [
      'Optional features',
      'If you create an account, we use your email to verify access and save details you provide, such as your name and addresses. We use your email for restock alerts you request. Pair requests include your contact details, shoe preferences, budget and any image you attach.',
    ],
    [
      'Instagram orders',
      'Copying pair details puts them on your clipboard. You choose what to send in your DM. We use the contact, payment confirmation and delivery details you share to handle your order and provide support. Instagram handles messages under its own privacy policy.',
    ],
    [
      'Who receives information',
      'Hosting and email providers help us run the site and send requested messages. We share delivery details with the courier when arranging shipping. The homepage and warehouse page embed Google Maps. When the map loads, Google receives your IP address and browser information. Opening directions also takes you to Google Maps.',
    ],
    [
      'Storage and your choices',
      'Guest bags without orders are eligible for cleanup after 91 days of inactivity. Account and purchase records are separate. To ask how long we keep a record, request access, correct details or request deletion, message us on Instagram. We may need to verify your identity or keep records required by law. Never send a password or one-time code.',
    ],
  ],
}

function information() {
  if (path === '/request')
    return paper(
      'Request a pair',
      '<p>Tell us what you’re looking for. This request does not place an order or reserve stock.</p><form id="request">' +
        f('name', 'Sneaker or SKU') +
        f('colorway', 'Preferred colorway') +
        f('size', 'US size (include W if applicable)') +
        f('budget', 'Budget ₱', '', 'number', 'min="0" step=".01" required') +
        f('contact', 'Email, mobile or Instagram') +
        fileField('Optional reference image') +
        submit('Send request') +
        '</form>',
    )
  const key = path.slice(6)
  if (!Object.hasOwn(pages, key)) return paper('Page not found', '<a href="/">Back to shop</a>')
  const a = S.settings
  if (!S.manualCheckout) {
    if (['order', 'faq', 'payment', 'shipping'].includes(key)) return orderGuide(key)
    if (Object.hasOwn(instagramPolicies, key)) {
      const content = a.pages[key]
        ? '<p class="prose">' + e(a.pages[key]) + '</p>'
        : instagramPolicies[key].map(([heading, body]) => `<h2>${heading}</h2><p>${body}</p>`).join('')
      return paper(
        pages[key],
        '<div class="storeGuide">' + content + instagramOrder('Message us on Instagram') + '</div>',
      )
    }
  }
  const defaults = {
    about:
      'Sneaker Turf PH is a sneaker retailer based in Dasmariñas City, Cavite. Browse the available styles and sizes, or send a request for a pair you can’t find.',
    contact: [
      a.address,
      a.contact,
      S.manualCheckout
        ? 'For order support, include your order reference. Keep tracking links and payment screenshots private.'
        : 'For order support, reply in your Instagram conversation.',
    ]
      .filter(Boolean)
      .join('\n\n'),
    faq: 'Is a pair reserved when I add it to my bag?\nStock is checked again when you place your order. Only a confirmed reservation holds a pair.\n\nHow can I check my order?\nSave your private tracking link after checkout. If you checked out while signed in, open your account to see your orders.',
    order:
      '1. Pick a pair and select your US size.\n2. Check your bag, enter a voucher if applicable and continue to checkout.\n3. Add your delivery details. Choose an available shipping and payment method.\n4. Check the total and place your order.\n5. Save your private link. Follow the payment instructions and check the order status there.',
    payment:
      'Choose from the available methods at checkout. For transfers, follow the instructions on your order page and submit the reference and a clear screenshot within 30 minutes. Our team verifies the funds before confirming payment.',
    shipping:
      'Enter your region and city at checkout for eligible options and final fees. Use your tracking page for pickup updates or courier details.',
    returns:
      'DRAFT · Pending owner confirmation\nContact the shop with the order reference and details of the issue before returning a pair. Eligibility, time limits, shipping costs and refund steps still need confirmation.',
    privacy:
      'DRAFT · Pending owner confirmation\nThe store uses a session cookie for your bag, wishlist and login. We collect contact, delivery and order details for fulfillment and support. Payment images are restricted to store administrators. Your browser remembers recently viewed products. The owner must confirm retention periods, service providers and privacy request procedures.',
    terms:
      'DRAFT · Pending owner confirmation\nReview your size, delivery details and total before ordering. Unconfirmed reservations can expire. A payment upload is subject to verification. The owner must confirm order, cancellation and dispute terms.',
    authenticity:
      'DRAFT · Pending owner confirmation\nRead the listed condition and product details for each pair. Ask the team for photos or sourcing details before ordering. Verification and dispute procedures are awaiting approval.',
    size: 'Select the US size shown on the shoe box or tongue label. A W suffix indicates women’s sizing. Compare with a pair of the same model you already own. Fit can vary between brands and models. If unsure, message us with the SKU and your usual size before ordering.',
  }
  const extra =
    key === 'payment'
      ? a.payments.map(e).join(' · ')
      : key === 'shipping'
        ? a.shipping
            .map((x) => e(x.name) + ' · ' + php(x.fee) + (x.minimum ? ' from ' + php(x.minimum) : ''))
            .join('<br>')
        : key === 'contact'
          ? '<a class="link" href="/warehouse">Warehouse map</a> ' +
            ['instagram', 'facebook', 'messenger'].map((k) => (a[k] ? external(a[k], k + ' ↗') : '')).join(' ')
          : ''
  return paper(
    pages[key],
    '<p class="prose">' +
      e(a.pages[key] || defaults[key]) +
      '</p><p>' +
      extra +
      '</p><a class="link" href="/shop">Browse sneakers</a>',
  )
}
Object.assign(actions, {
  restock: () => {
    const sold = sizes(
      prod.variants
        .filter((v) => !v.quantity && !variants(prod).some((x) => x.size === v.size))
        .map((x) => x.size),
    )
    panel(
      'Restock alerts',
      sold.length
        ? '<form id="restock">' +
            select('size', 'US size', sold) +
            f('email', 'Email', S.me?.email, 'email') +
            submit('Notify me') +
            '</form>'
        : '<p>All listed sizes are available.</p><a class="link" href="/request">Request a different size</a>',
    )
  },
  review: () =>
    panel(
      'Review this pair',
      S.me
        ? '<form id="review">' +
            select(
              'rating',
              'Your rating',
              [5, 4, 3, 2, 1].map((x) => [x, '★'.repeat(x)]),
            ) +
            f('body', 'Your experience', '', 'textarea') +
            submit('Submit review') +
            '</form>'
        : '<a class="link" href="/account">Sign in with your purchasing account</a>',
    ),
})
const send = async (k, b) => {
  const r = await api('content/' + k, b)
  panel('Sneaker Turf PH', '<p>' + e(r.message) + '</p><a class="link" href="/shop">Explore sneakers</a>')
}
Object.assign(forms, {
  request: async (b) =>
    send('request', { ...b, photo: b.photo?.size ? (await upload('request', b.photo)).id : null }),
  restock: (b) => send('restock', { ...b, id: prod.id }),
  review: (b) => send('review', { ...b, id: prod.id }),
})
