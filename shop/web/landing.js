import { $, esc as e, icon } from './shared.js'
export const sections = {
  brands: 'Shop by brand',
  arrivals: 'New arrivals',
  featured: 'Featured sneakers',
  budget: 'Shop by budget',
  sizes: 'Find your size',
  picks: 'Best sellers / staff picks',
  benefits: 'Store services',
  reviews: 'Verified reviews',
  request: 'Request a pair',
  faq: 'FAQs',
}
const checkoutFaq = [
  [
    'How do I order?',
    'Choose a pair and an available US size. Review your bag, delivery method and final price before placing your order.',
  ],
  [
    'Which payment methods can I use?',
    'Your checkout shows the payment methods available for your delivery selection.',
  ],
  [
    'How is my payment verified?',
    'Submit a screenshot and transaction reference. The team checks the funds and updates your private tracking page.',
  ],
  [
    'How long is a pair reserved?',
    'For transfers, you have 30 minutes after ordering to submit proof. Accepted proof keeps your pair reserved while we verify it. The bag alone does not hold stock.',
  ],
  [
    'When will my order arrive?',
    'Delivery depends on your location and courier. Check the shipping information or ask the store for an estimate.',
  ],
  [
    'How can I track my order?',
    'Save the private link after checkout. You can also reopen purchases made while signed in from My account.',
  ],
  [
    'How can I check authenticity?',
    'Review the product details and ask the team for additional photos before ordering.',
  ],
  [
    'Can I return or exchange a pair?',
    'Review the return policy and contact the team with your order reference before sending an item back.',
  ],
  [
    'Is pickup available?',
    'If pickup appears at checkout, choose it and wait for the Ready for Pickup update before travelling.',
  ],
]
const instagramFaq = [
  [
    'How do I order?',
    'Select a size, copy the pair details and choose Order on Instagram. Paste the details into a DM. For multiple pairs, copy your bag instead.',
  ],
  ['Does my bag reserve stock?', 'No. Message us on Instagram to confirm availability before paying.'],
  ['How do I pay?', 'Our team will confirm the total and payment instructions in your Instagram conversation.'],
  ['Is pickup available?', 'Ask us on Instagram about pickup or send your city for a delivery estimate.'],
  ['How can I follow up?', 'Reply in your Instagram conversation so we can check your order.'],
  checkoutFaq[6],
  [
    'Can I return or exchange a pair?',
    'Reply in your original Instagram conversation with the pair, size and issue. Check our returns policy before sending anything back.',
  ],
]
export const faq = globalThis.document?.body?.dataset.checkout === 'manual' ? checkoutFaq : instagramFaq
export const benefits = [
  'Authenticity',
  'Delivery',
  'Payment methods',
  'Customer support',
  'Store pickup',
  'Returns & exchanges',
].map((x) => [x, ''])
export const budgets = [
  ['under', 'Under ₱3,000'],
  ['mid', '₱3,000–₱4,999'],
  ['upper', '₱5,000–₱7,999'],
  ['premium', '₱8,000 and above'],
]
export function inBudget(b, x) {
  return (
    !b ||
    ({
      under: x < 300000,
      mid: x >= 300000 && x < 500000,
      upper: x >= 500000 && x < 800000,
      premium: x >= 800000,
      more: x > 600000,
    }[b] ??
      x <= Number(b) * 100)
  )
}
export const visible = (h, at = Date.now()) =>
  (!h.starts || Date.parse(h.starts) <= at) && (!h.ends || Date.parse(h.ends) > at)
function group(s) {
  return /W$/i.test(s) ? 'Women' : /^\d+(\.\d+)?M?$/i.test(s) ? 'Men' : 'Other'
}
// Preserve the recorded title. Separate model and colour only for recognized catalogue names.
export function caption(p) {
  const title = p.title.trim()
  if (p.colorway)
    return [title.endsWith(' ' + p.colorway) ? title.slice(0, -1 - p.colorway.length) : title, p.colorway]
  const m = title.match(
    /^((?:Nike )?Vomero 5|Adizero Evo SL|Adidas Samba(?: W)?|NB (?:1906r|204L|2002r|530|327)|Speedcat Ballet|Dunk Low|Nike P-6000|Jordan 1 (?:High|Low)|Jordan 11|KD 17|Lebron 22|Lebron NXXT|Precision 6|Immortality 4)\s+(.+)$/i,
  )
  if (!m) return [title, '']
  const model = m[1].replace(/^NB /, 'New Balance ')
  return [/^(Adizero|Vomero|Speedcat)/i.test(model) ? p.brand + ' ' + model : model, m[2]]
}
// A fresh visit favors models and colorways the shopper hasn't seen recently.
// On stock sync, keep the current spread if possible, replacing only unavailable pairs.
export function stockSpreads(inventory, stock, seen = [], pinned = []) {
  const groups = new Map()
  const opening = ['KK3677', 'KK3680']
  for (const p of inventory) {
    const qty = stock(p)
    if (qty <= 0 || !p.images[0]) continue
    const [model, tone] = caption(p)
    if (!tone || !model) continue
    const key = (p.brand + ' ' + model).trim().toLowerCase()
    if (!groups.has(key)) groups.set(key, { model, items: [], recent: -1, pinned: false, qty: 0 })
    const group = groups.get(key)
    const recent = seen.lastIndexOf(p.id)
    const fixed = pinned.includes(p.id)
    group.items.push({ p, recent, fixed, qty })
    group.recent = Math.max(group.recent, recent)
    group.pinned ||= fixed
    group.qty += qty
  }
  const priority = (item) => {
    const i = opening.indexOf(item.p.code)
    return i === -1 ? 0 : opening.length - i
  }
  const eligible = []
  for (const group of groups.values()) {
    if (group.items.length < 2) continue
    group.items.sort(
      (a, b) =>
        Number(b.fixed) - Number(a.fixed) || a.recent - b.recent || priority(b) - priority(a) || b.qty - a.qty,
    )
    group.photos = group.items.slice(0, 2).map((item) => item.p)
    group.opening = opening.every((code) => group.photos.some((p) => p.code === code))
    eligible.push(group)
  }
  return eligible.sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      a.recent - b.recent ||
      Number(b.opening) - Number(a.opening) ||
      b.qty - a.qty,
  )
}

// Prefer another model. With one model left, rotate its other available colors.
export function nextSpread(inventory, stock, seen, current) {
  const choices = stockSpreads(inventory, stock, seen)
  return (
    choices.find((group) => !group.items.some(({ p }) => current.includes(p.id))) ||
    choices.find((group) => group.photos.some((p) => !current.includes(p.id)))
  )
}

export function spreadContent(split, href) {
  const title = split.model.replace(/^Adidas (?=Adizero )/, '')
  const query = new URLSearchParams({ q: title, availability: 'stock' })
  return `${split.photos.map((p) => '<a class="campaignPhoto" href="' + href(p) + '"><img alt="' + e(p.title) + '" fetchpriority="high" src="' + e(p.images[0]) + '"></a>').join('')}
    <div class="collectionTitle"><h1 id="collectionName" class="${title.length >= 15 ? 'long' : ''}">${e(title)}</h1>
    <a href="/shop?${e(query.toString())}">Shop the collection ${icon('arrowupright')}</a></div>`
}

export function landing(
  S,
  { card, stock, href, photo, sizes, rotation, warehouseSection, arrivalsLabel = 'New arrivals' },
  directory = false,
  preview = false,
) {
  const h = S.settings.homepage || {},
    active = (h.active ?? visible(h)) || preview
  const all = S.inventory.filter(stock)
  const picked = (ids) => (ids || []).map((id) => all.find((p) => p.id === id)).filter(Boolean)
  const brands = [...new Set(all.map((p) => p.brand))]
  const ordered = [...new Set([...(h.brands || []).filter((b) => brands.includes(b)), ...brands])]
  const brandRow =
    '<div class="makers">' +
    ordered
      .map((b) => '<a href="/shop?brand=' + encodeURIComponent(b) + '">' + e(b) + icon('arrowupright') + '</a>')
      .join('') +
    '</div>'
  if (directory) return '<section class="wrap edition"><h1>Shop by brand</h1>' + brandRow + '</section>'
  const featured = picked(h.featured)
  const stars = h.featured?.length ? featured : all.filter((x) => x.featured)
  const selected = active && picked([h.hero])[0]
  const pair =
    selected ||
    all.find((p) => p.code === 'FD0884 025') ||
    stars.find((p) => p.images[0]) ||
    all.find((p) => p.images[0]) ||
    all[0]
  const turf = pair?.code === 'FD0884 025'
  const custom = active && !!pair && (!h.hero || selected)
  const large = (custom && h.desktop) || (turf ? '/assets/vomero.webp' : pair?.images[0])
  const small = (custom && h.mobile) || large
  const [model, tone] = pair ? caption(pair) : ['Sneaker Turf PH', '']
  const label = custom && h.primary
  const target = label ? h.primaryLink : pair ? href(pair) : '/shop'
  const spreads = stockSpreads(all, stock, rotation.seen, rotation.pinned)
  const split = !(custom && (selected || h.desktop || h.mobile || h.headline || h.subtitle || label)) && spreads[0]
  if (split && !preview) rotation.show(split.photos.map((p) => p.id))
  const rotating = split && !preview && (spreads.length > 1 || split.items.length > 2)
  const hero = split
    ? `<section class="cover split" aria-labelledby="collectionName">
    <div class="collectionSlide">${spreadContent(split, href)}</div>
    ${rotating ? '<button type="button" class="rotationToggle" aria-label="Pause rotation"></button>' : ''}
  </section>`
    : `<section class="cover ${large === '/assets/vomero.webp' ? 'field' : ''} ${small !== large ? 'mobileArtwork' : ''}">
  ${large ? '<a class="campaignPhoto" href="' + e(target) + '"><picture><source media="(max-width:700px)" srcset="' + e(small) + '"><img alt="' + e(pair.title) + '" fetchpriority="high" src="' + e(large) + '"></picture></a>' : ''}
  <div class="caption">
  ${pair?.images[0] && large !== pair.images[0] ? photo(pair.images[0], '', 'loading="eager"') : ''}
  <h1>${e((custom && h.headline) || model)}</h1>
  <span>${e((custom && h.subtitle) || tone)}</span>
  <a class="lineLink" href="${e(target)}">${e(label || (pair ? 'Shop this pair' : 'Shop sneakers'))}${icon('arrowupright')}</a></div></section>`
  const latest = [...all].sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
  const top = all.filter((x) => x.sold > 0).sort((a, b) => b.sold - a.sold)
  const winners = top.length >= 3 ? top : picked(h.staff).length ? picked(h.staff) : stars
  const heading = (name, link = '') =>
    '<div class="editionTitle"><h2>' +
    e(name) +
    '</h2>' +
    (link
      ? '<a href="' +
        link +
        '">' +
        e((active && h.secondary) || 'All arrivals') +
        ' ' +
        icon('arrowright') +
        '</a>'
      : '') +
    '</div>'
  const products = (arr) => '<div class="productRun">' + arr.slice(0, 4).map(card).join('') + '</div>'
  const us = sizes(all.flatMap((p) => p.variants.filter((v) => v.quantity).map((v) => v.size)))
  const published = all
    .flatMap((p) => p.reviews.map((r) => ({ ...r, title: p.title })))
    .filter((r) => !h.reviews || h.reviews.includes(r.id))
  const perks = (h.benefits || benefits).filter((x) => x[1])
  const questions = (h.faq || faq).filter(
    (x) => x[1] && (S.manualCheckout || !/checkout|submit proof|place your order/i.test(x[1])),
  )
  const coverPairs = split ? split.photos : [pair]
  const alternative = spreads.find((group) => !group.photos.some((p) => coverPairs.includes(p)))
  const story = h.featured?.length
    ? stars.filter((p) => p.images[0])
    : alternative?.photos || stars.filter((p) => p.images[0] && !coverPairs.includes(p))
  // Give the most recent eight pairs distinct placements when the edit overlaps.
  const elsewhere = new Set([
    ...coverPairs,
    ...(h.hidden?.includes('picks') ? [] : winners.slice(0, 4)),
    ...(h.hidden?.includes('featured') ? [] : story.slice(0, 3)),
  ])
  const newest = latest.slice(0, 8)
  const fresh = [...newest.filter((item) => !elsewhere.has(item)), ...newest.filter((item) => elsewhere.has(item))]
  const same = story.length > 1 && story.every((p) => caption(p)[0] === caption(story[0])[0])
  const parts = {
    brands: ordered.length && '<div class="brandBand"><strong>Shop by brand</strong>' + brandRow + '</div>',
    arrivals:
      latest.length && heading(arrivalsLabel, (active && h.secondaryLink) || '/new-arrivals') + products(fresh),
    featured:
      story.length &&
      '<div class="story"><h2>' +
        e(same ? caption(story[0])[0] : 'In focus') +
        '</h2><div class="storyPhotos">' +
        story
          .slice(0, 3)
          .map(
            (p) =>
              '<a href="' +
              href(p) +
              '">' +
              photo(p.images[0], p.title) +
              '<span>' +
              e(same ? caption(p)[1] : p.title) +
              icon('arrowupright') +
              '</span></a>',
          )
          .join('') +
        '</div></div>',
    budget:
      heading('Shop by budget') +
      '<div class="budgetRow">' +
      budgets
        .map(([key, label]) => '<a href="/shop?budget=' + key + '">' + label + icon('arrowupright') + '</a>')
        .join('') +
      '</div>',
    sizes:
      us.length &&
      heading('Find your size') +
        ['Men', 'Women', 'Other']
          .map((g) =>
            us.some((s) => group(s) === g)
              ? '<div class="sizeRow"><strong>US ' +
                g +
                '</strong>' +
                us
                  .filter((s) => group(s) === g)
                  .map((s) => '<a href="/shop?size=' + encodeURIComponent(s) + '">' + e(s) + '</a>')
                  .join('') +
                '</div>'
              : '',
          )
          .join(''),
    picks: winners.length && heading(top.length >= 3 ? 'Best sellers' : 'Staff picks') + products(winners),
    benefits:
      perks.length &&
      heading('Store services') +
        '<div class="perkGrid">' +
        perks.map(([a, b]) => '<div><strong>' + e(a) + '</strong><p>' + e(b) + '</p></div>').join('') +
        '</div>',
    reviews:
      published.length &&
      heading('Verified customer reviews') +
        '<div class="perkGrid">' +
        published
          .map(
            (r) =>
              '<article>' +
              (h.photos?.[r.id] ? photo(h.photos[r.id], r.title) : '') +
              '<small>' +
              e(r.title) +
              ' · ' +
              r.rating +
              '/5</small><p>' +
              e(r.body) +
              '</p></article>',
          )
          .join('') +
        '</div>',
    request:
      '<div class="requestBand"><h2>Can’t find your pair?</h2><a class="cta" href="/request">Request a pair ' +
      icon('arrowright') +
      '</a></div>',
    faq:
      questions.length &&
      heading('Frequently asked questions') +
        questions
          .map(([q, a]) => '<details><summary>' + e(q) + icon('plus') + '</summary><p>' + e(a) + '</p></details>')
          .join(''),
  }
  const order = [...new Set([...(h.order || []), ...Object.keys(sections)])].filter(
    (k) => Object.hasOwn(parts, k) && parts[k] && !h.hidden?.includes(k),
  )
  const secondary = ['brands', 'budget', 'sizes', 'benefits', 'request', 'faq']
  const supporting = order
    .filter((k) => secondary.includes(k))
    .map(
      (k) =>
        '<details id="' +
        e(k) +
        '"><summary>' +
        e(sections[k]) +
        icon('plus') +
        '</summary>' +
        parts[k] +
        '</details>',
    )
    .join('')
  return (
    hero +
    order
      .filter((k) => !secondary.includes(k))
      .map((k) => '<section class="edition wrap" id="' + e(k) + '">' + parts[k] + '</section>')
      .join('') +
    warehouseSection(true) +
    (supporting ? '<section class="wrap indexLinks">' + supporting + '</section>' : '')
  )
}

// Both storefronts share the same stock-aware carousel and pickup location.
export function createRotation(localList, remember) {
  // Pin the current slide during stock sync. Only the timer or a fresh visit advances it.
  return {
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
}

let stopRotation = () => {}
export function startRotation(rotation, inventory, stock, href) {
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
      inventory.filter((p) => !unavailable.has(p.id)),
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

export function warehouseMap(home, instagram) {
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
    <a class="link" href="${e(instagram)}" target="_blank" rel="noopener noreferrer">Message on Instagram ↗</a>
    </div></div>
    <iframe title="Sneaker Turf Warehouse 2 on Google Maps" loading="lazy" allowfullscreen
      referrerpolicy="no-referrer" src="${embed}"></iframe>
  </section>`
}
