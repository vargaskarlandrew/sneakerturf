import { esc as e, icon } from '../shop/web/shared.js'
export const instagram = 'https://www.instagram.com/sneaker_turf/'
export function instagramOrder(label = 'Order on Instagram') {
  return `<a class="dark instagramOrder" href="${e(instagram)}" target="_blank" rel="noopener noreferrer">${e(label)} ${icon('arrowupright')}</a>`
}

export const paper = (title, html) => '<section class="paper read"><h1>' + e(title) + '</h1>' + html + '</section>'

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
  authenticity: 'Authenticity guarantee',
  size: 'Size guide',
}

function orderGuide(key) {
  const topics = [
    [
      'account',
      'Do I need a store account?',
      'No. You can browse as a guest and order through Instagram. Your bag and wishlist stay in this browser on this device.',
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
      'Sneaker Turf PH sells original, authentic sneakers. Check the model, colorway, and SKU on the product page before ordering.',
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
      'Storefront analytics',
      'We count page visits, referral categories, screen sizes, product views, size filters, saves, bag additions and Instagram button clicks to understand what shoppers need. Our inventory dashboard stores daily totals without visitor IDs, search text or message contents. Cloudflare Web Analytics also measures traffic and page performance.',
    ],
    [
      'Browsing and saved items',
      'Your bag, wishlist, theme and recently seen sneakers are saved in this browser. Clear site data to remove them. We don’t require an account or collect payment details here.',
    ],
    [
      'Pair requests',
      'The request form creates a message on your device. Send it on Instagram if you want us to check a pair.',
    ],
    [
      'Instagram orders',
      'Copying pair details puts them on your clipboard. You choose what to send in your DM. We use the contact, payment confirmation and delivery details you share to handle your order and provide support. Instagram handles messages under its own privacy policy.',
    ],
    [
      'Who receives information',
      'Cloudflare serves the catalog and Supabase provides stock and product photos. We share delivery details with the courier when arranging shipping. The homepage and warehouse page embed Google Maps. When the map loads, Google receives your IP address and browser information. Opening directions also takes you to Google Maps.',
    ],
    [
      'Storage and your choices',
      'To ask how long we keep a record, request access, correct details or request deletion, message us on Instagram. We may need to verify your identity or keep records required by law. Never send a password or one-time code.',
    ],
  ],
}

export function information(key) {
  if (['order', 'faq', 'payment', 'shipping'].includes(key)) return orderGuide(key)
  if (key === 'size')
    return paper(
      pages.size,
      '<p>Sizes are listed in US sizing. A W marks women’s sizes. Check the size label on a pair you own and message us with the model for fit advice.</p>' +
        instagramOrder('Ask about sizing'),
    )
  if (!Object.hasOwn(instagramPolicies, key))
    return paper(
      pages.about,
      '<p>Sneaker Turf PH is based in Dasmariñas City, Cavite. Browse our available pairs, order via Instagram or arrange a visit to <a class="link" href="/warehouse">Warehouse 2</a>.</p>' +
        instagramOrder('Message on Instagram'),
    )
  return paper(
    pages[key],
    instagramPolicies[key].map(([title, text]) => '<h2>' + e(title) + '</h2><p>' + text + '</p>').join('') +
      instagramOrder('Message on Instagram'),
  )
}
