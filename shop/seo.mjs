import { tx } from './core.mjs'
import { listing } from './checkout.mjs'
import { products } from './admin.mjs'
const titles = {
  '/': 'Sneakers in the Philippines',
  '/shop': 'Shop sneakers',
  '/sale': 'Sale',
  '/new-arrivals': 'New arrivals',
  '/brands': 'Brands',
  '/warehouse': 'Warehouse 2 · Dasmariñas City, Cavite',
  '/wishlist': 'Wishlist',
  '/bag': 'Shopping bag',
  '/admin': 'Store admin',
  '/admin/login': 'Owner sign in',
  '/checkout': 'Checkout',
  '/track': 'Track order',
  '/account': 'Your account',
  '/activate': 'Account verification',
  '/request': 'Request a pair',
}
for (const [k, v] of Object.entries({
  about: 'About us',
  contact: 'Contact',
  faq: 'FAQs',
  order: 'How to order',
  payment: 'Payment methods',
  shipping: 'Shipping and delivery',
  returns: 'Returns and exchanges',
  privacy: 'Privacy',
  terms: 'Terms',
  authenticity: 'Authenticity',
  size: 'Size guide',
}))
  titles['/info/' + k] = v
const privatePath = ['/wishlist', '/account', '/activate', '/admin', '/admin/login', '/bag', '/checkout', '/track']
const href = (p) =>
  '/sneakers/' +
  p.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') +
  '-' +
  p.id
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
export async function metadata(pool, { origin, local }, req, res) {
  const path = req.path
  if (path === '/robots.txt') {
    res.type('text/plain').send(
      'User-agent: *\n' +
        (local
          ? 'Disallow: /'
          : privatePath
              .concat('/api/')
              .map((p) => 'Disallow: ' + p)
              .join('\n') +
            '\nSitemap: ' +
            origin +
            '/sitemap.xml'),
    )
    return
  }
  if (path === '/sitemap.xml') {
    const all = await tx(pool, (d) => products(d))
    const paths = Object.keys(titles)
      .filter((x) => !privatePath.includes(x))
      .concat(all.map(href))
    res
      .type('application/xml')
      .send(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          paths.map((x) => '<url><loc>' + esc(origin + x) + '</loc></url>').join('') +
          '</urlset>',
      )
    return
  }
  let p,
    structured = '',
    title = Object.hasOwn(titles, path) ? titles[path] : null
  let description =
    'Shop available sneakers by brand, size and budget from Sneaker Turf PH in Dasmariñas City, Cavite.'
  if (/^\/sneakers\/[a-z0-9-]+$/.test(path)) {
    const data = await tx(pool, listing)
    p = data.inventory.find((x) => x.id === path.slice(-36))
    if (p) {
      if (path !== href(p)) {
        res.redirect(301, origin + href(p))
        return
      }
      title = p.title + ' · ' + p.code
      description = (
        p.description || p.title + ' · ' + p.code + ' · Check US sizes, stock and prices at Sneaker Turf PH.'
      ).slice(0, 165)
      const json = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: p.title,
        sku: p.code,
        description,
        url: origin + path,
        brand: p.brand === 'Other' ? undefined : { '@type': 'Brand', name: p.brand },
        image: p.images.map((x) => new URL(x, origin).href),
        offers: p.variants
          .filter((v) => v.price > 0)
          .map((v) => ({
            '@type': 'Offer',
            name: 'US ' + v.size,
            url: origin + path + '?size=' + encodeURIComponent(v.size),
            priceCurrency: 'PHP',
            price: (v.net / 100).toFixed(2),
            availability: 'https://schema.org/' + (v.quantity ? 'InStock' : 'OutOfStock'),
          })),
      }
      structured =
        '<script type="application/ld+json">' + JSON.stringify(json).replaceAll('<', '\\u003c') + '</script>'
    }
  }
  if (!title) res.status(404)
  if (local || !title || privatePath.includes(path)) res.set('X-Robots-Tag', 'noindex, nofollow')
  const name = esc((title || 'Page not found') + ' | Sneaker Turf PH')
  return `<title>${name}</title><meta name="description" content="${esc(description)}">
 <link rel="canonical" href="${esc(origin + path)}"><meta property="og:type" content="${p ? 'product' : 'website'}">
 <meta property="og:title" content="${name}"><meta property="og:site_name" content="Sneaker Turf PH">
 <meta property="og:url" content="${esc(origin + path)}"><meta property="og:description" content="${esc(description)}">
 <meta property="og:image" content="${esc(new URL(p?.images[0] || '/logo.png', origin).href)}">
 <meta name="twitter:card" content="summary_large_image">${structured}`
}
