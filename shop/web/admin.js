import {
  onChange,
  $,
  esc as e,
  api,
  btn,
  submit,
  box,
  select,
  field as f,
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
import { editor, draft } from './editor.js'
const trial = document.body.classList.contains('trial')
let editing
let preview = false,
  s,
  edited,
  images,
  tab = location.hash.slice(1) || 'Overview',
  term = '',
  group = 'day'
const owner = (path) => api('admin/' + path)
const tabs = [
  'Overview',
  'Reservations',
  'Orders',
  'Inventory',
  'Products',
  'Sales',
  'Homepage',
  'Customers',
  'Promotions',
  'Requests',
  'Reviews',
  'Settings',
  'Activity',
  ...(trial ? ['Test-lab'] : []),
]
const ref = (b) => 'ST-' + String(b.box_number).padStart(6, '0')
const match = (...a) => a.join(' ').toLowerCase().includes(term.toLowerCase())
const metrics = (a) =>
  '<div class="stats">' +
  a.map(([name, val]) => `<div><small>${name}</small><strong>${val}</strong></div>`).join('') +
  '</div>'
const table = (fields, rows) =>
  `<div class="tbl"><table><thead><tr>${fields.map((x) => '<th>' + x + '</th>').join('')}</tr></thead><tbody>${list(
    rows.map((r) => '<tr>' + r.map((v) => '<td>' + v + '</td>').join('') + '</tr>'),
    '<span>No records</span>',
  )}</tbody></table></div>`
function csv(name, rows) {
  const safe = (x) => '"' + (/^\s*[=+@\-\t\r]/.test(x) ? "'" : '') + String(x ?? '').replaceAll('"', '""') + '"'
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(['\uFEFF' + rows.map((r) => r.map(safe).join(',')).join('\r\n')], { type: 'text/csv' }),
  )
  a.download = name + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const price = (n, l, v) => f(n, l, v, 'number', 'min="0" step="0.01" required')
const num = (n, l, v) => f(n, l, v, 'number', 'min="0" step="1" required')
const text = (n, l, v) => f(n, l, v, 'text', '')
const long = (n, l, v) => f(n, l, v, 'textarea', '')
const variant = (v) =>
  `<div class="variant fields" data-variant="${v.id || ''}">${f('size', 'US size', v.size)}${select('location', 'Location', ['Warehouse', 'COP Garden'], v.location)}${num('quantity', 'Available', v.quantity ?? 0)}${price('price', 'Price ₱', v.price)}${price('cost', 'Private cost ₱', v.cost)}${box('online', 'Sell online', v.shop_online !== false)}${v.id ? '' : btn('removeRow', 'Remove', 'link')}</div>`
const rows = () => s.inventory.flatMap((p) => p.variants.map((v) => ({ ...v, p })))
function gallery() {
  $('#photos').innerHTML = images
    .map(
      (src, i) =>
        `<div><img src="${e(src)}" alt="Photo ${i + 1}">${i ? btn('up', 'Move left', 'link', i) : ''} ${btn('removeImg', 'Remove', 'link', i)}</div>`,
    )
    .join('')
}
function edit(id, duplicate = false) {
  const p = s.inventory.find((p) => p.id === id) || {}
  edited = duplicate ? {} : p
  images = [...(p.images || [])]
  panel(
    duplicate ? 'Duplicate product' : id ? 'Edit product' : 'Add a sneaker',
    `<form id="edit"><div class="fields">
 ${f('code', 'SKU / style code', duplicate ? '' : p.code, 'text', edited.id ? 'readonly' : 'required')}${f('title', 'Product name', p.title)}
 ${select(
   'brand',
   'Brand',
   s.brands.map((x) => x.name),
   p.brand,
 )}${select(
   'category',
   'Category',
   s.categories.map((x) => x.name),
   p.category,
 )}
 ${text('colorway', 'Colorway', p.colorway)}${text('condition', 'Condition', p.condition)}
 </div>${long('description', 'Description', p.description)}${long('authenticity', 'Authenticity details', p.authenticity)}
 ${box('featured', 'Featured', p.featured)}${box('archived', 'Archive listing', p.archived)}
 <h3>Photos</h3><div id="photos"></div>${f('photos', 'Add images (4 MB each)', '', 'file', 'multiple accept="image/png,image/jpeg,image/webp"')}
 <h3>Size and inventory</h3><small>Available quantities exclude reserved orders. Record real sales under Sales.</small>
 <div id="variants">${(p.variants || [{}]).map((v) => variant(duplicate ? { ...v, id: null, quantity: 0 } : v)).join('')}</div>
 ${btn('addVariant', '+ Add size or location', 'link')}${text('reason', 'Reason for adjustment')}${submit('Save product')}</form>`,
    true,
  )
  gallery()
}
function tally() {
  const by = {}
  for (const x of s.chart) {
    by[x[group]] = (by[x[group]] || 0) + Number(x.revenue)
  }
  const periods = Object.entries(by).slice(0, 10).reverse(),
    peak = Math.max(...Object.values(by), 1)
  return (
    '<h3>Merchandise sales</h3><div class="tools">' +
    ['day', 'week', 'month'].map((g) => btn('group', g, group === g ? 'dark' : 'outline', g)).join('') +
    '</div><div class="bars">' +
    list(
      periods.map(
        ([key, v]) =>
          `<div><small>${key}</small><i style="width:${(v / peak) * 100}%"></i><b>${peso(v)}</b></div>`,
      ),
      'No sales recorded.',
    ) +
    '</div>'
  )
}
const sales = () =>
  table(
    ['Date', 'Model', 'Size', 'Qty', 'Channel', 'Sold at'],
    s.sales.map((r) => [date(r.sold_at), e(r.model), e(r.size), r.quantity, e(r.channel), peso(r.unit_price)]),
  )
function overview() {
  const held = s.orders.filter((o) => o.stock === 'held')
  const pending = held.filter((o) => o.payment === 'Under Review')
  const queue = [...pending, ...held.filter((o) => o.payment !== 'Under Review')].slice(0, 6)
  return (
    '<div class="worklist"><div class="headrow"><h2>Open orders</h2><a href="#Reservations">Reservations (' +
    held.length +
    ')</a></div>' +
    (queue.length
      ? queue
          .map(
            (o) =>
              '<button data-act="order" data-id="' +
              o.id +
              '"><b>' +
              e(o.ref) +
              '</b><span>' +
              e(o.address.name) +
              '</span><span>' +
              php(o.total) +
              '</span><strong>' +
              e(o.payment === 'Under Review' ? 'Verify payment' : o.state) +
              ' →</strong></button>',
          )
          .join('')
      : '<p>No active reservations.</p>') +
    '</div><h2>Sales & inventory</h2>' +
    metrics([
      ['Merchandise revenue', peso(s.totals.revenue)],
      ['Estimated gross profit', peso(s.totals.profit)],
      ['Pairs sold', s.totals.sold],
      ['Available pairs', s.boxes.length],
    ]) +
    '<div class="opsLinks"><a href="#Orders">Orders · ' +
    s.orders.length +
    '</a><a href="#Inventory">Low stock · ' +
    rows().filter((v) => v.quantity && v.quantity <= s.settings.threshold).length +
    '</a><a href="#Inventory">Sold out · ' +
    rows().filter((v) => !v.quantity).length +
    '</a><a href="#Customers">Customers · ' +
    s.customers.length +
    '</a><span>Unsent emails · ' +
    s.unsent +
    '</span></div>' +
    '<small>Merchandise totals exclude shipping, COD fees and refunds. Profit is before expenses.</small>' +
    (s.sales.length
      ? '<div class="reports">' +
        tally() +
        '</div><h3>Recent sales</h3>' +
        sales() +
        '<h3>Best sellers</h3>' +
        table(
          ['Model', 'Units sold'],
          s.inventory
            .filter((x) => x.sold)
            .sort((a, b) => b.sold - a.sold)
            .slice(0, 6)
            .map((x) => [e(x.title), x.sold]),
        )
      : '')
  )
}
function variantSelect(key) {
  const v = rows().find((v) => v.id === key)
  if (!v) return
  $('#saleBoxes').innerHTML = s.boxes
    .filter((b) => b.inventory_id === key)
    .map((b) => box('box' + b.id, ref(b)))
    .join(' ')
  $('#manual [name=price]').value = v.price
}
function draw() {
  const inv = s.inventory.filter((p) => match(p.title, p.code, p.brand))
  let html = ''
  switch (tab) {
    case 'Homepage':
      editing = s
      html = editor(editing)
      break
    case 'Test-lab':
      html = '<div id="lab"></div>'
      if (trial)
        import(new URL('/lab/admin.js', location.origin).href)
          .then((m) => {
            if ($('#lab'))
              m.mount($('#lab'), s, refresh, (id) => {
                const b = s.boxes.find((x) => x.id === id)
                if (!b) return
                actions.manual()
                const sel = $('#manual select')
                sel.value = b.inventory_id
                sel.onchange()
                $('#saleBoxes [name="box' + id + '"]').checked = true
              })
          })
          .catch(() => toast('Could not load staging controls.'))
      break
    case 'Overview':
      html = overview()
      break
    case 'Products':
      html = table(
        ['', 'Listing', 'SKU', 'Brand', 'Pairs', ''],
        inv.map((p) => [
          p.images.length ? '<img width="52" height="52" src="' + e(p.images[0]) + '" alt="">' : '',
          e(p.title) + (p.archived ? ' · Archived' : ''),
          e(p.code),
          e(p.brand),
          p.variants.reduce((a, v) => a + v.quantity, 0),
          btn('edit', 'Edit', 'link', p.id) + btn('dup', 'Duplicate', 'link', p.id),
        ]),
      )
      break
    case 'Inventory':
      html = table(
        ['Product', 'SKU', 'US', 'Location', 'Physical', 'Reserved', 'Sold', 'Available', 'Retail', 'Cost', ''],
        rows()
          .filter((v) =>
            match(
              v.p.title,
              v.p.code,
              v.size,
              v.location,
              v.quantity <= s.settings.threshold ? (v.quantity ? 'low' : 'sold out') : '',
            ),
          )
          .sort((a, b) => a.quantity - b.quantity)
          .map((v) => [
            e(v.p.title),
            e(v.p.code),
            e(v.size),
            e(v.location),
            v.physical,
            v.reserved,
            v.sold,
            v.quantity + (v.quantity <= s.settings.threshold ? (v.quantity ? ' · Low' : ' · Sold out') : ''),
            peso(v.price),
            peso(v.cost),
            btn('edit', 'Adjust', 'link', v.p.id),
          ]),
      )
      break
    case 'Reservations':
      html = reservations()
      break
    case 'Orders':
      html = orderList(filtered())
      break
    case 'Customers':
      html = table(
        ['Name', 'Mobile', 'Email', 'Orders', 'Spent', ''],
        s.customers
          .filter((x) => match(x.name, x.email, x.mobile))
          .map((x) => [
            e(x.name),
            e(x.mobile),
            e(x.email),
            x.orders + (x.orders > 1 ? ' · Repeat' : ''),
            php(x.spent),
            btn('customer', 'History & notes', 'link', x.email),
          ]),
      )
      break
    case 'Settings':
      html = settingsView()
      break
    case 'Promotions':
      html = table(
        ['Campaign', 'Type', 'Code', 'From', 'Until', 'Status', ''],
        s.offers.map((x) => [
          e(x.title),
          x.kind,
          e(x.voucher),
          date(x.starts),
          date(x.ends),
          !x.active
            ? 'Paused'
            : Date.now() >= Date.parse(x.ends)
              ? 'Expired'
              : Date.now() < Date.parse(x.starts)
                ? 'Scheduled'
                : 'Active',
          btn('offer', 'Edit', 'link', x.id) + btn('toggle', x.active ? 'Pause' : 'Enable', 'link', x.id),
        ]),
      )
      break
    case 'Requests':
      html = table(
        ['When', 'Sneaker', 'Colorway', 'Size', 'Budget', 'Contact', 'Photo', ''],
        s.requests.map(({ details: x, ...r }) => [
          date(r.created),
          e(x.name),
          e(x.colorway),
          e(x.size),
          php(x.budget),
          e(x.contact),
          r.photo ? '<a href="/media/' + r.photo + '" target="_blank" rel="noopener">View</a>' : '',
          btn('resolve', r.done ? 'Reopen' : 'Mark done', 'link', r.id),
        ]),
      )
      break
    case 'Reviews':
      html = table(
        ['Date', 'Shoe', 'Rating', 'Review', ''],
        s.reviews.map((r) => [
          date(r.created),
          e(r.title),
          r.rating,
          e(r.body),
          btn('moderate', r.approved ? 'Hide' : 'Publish', 'link', r.id),
        ]),
      )
      break
    case 'Sales':
      html = sales()
      break
    case 'Activity':
      html =
        '<h3>Stock movements</h3>' +
        table(
          ['Date', 'Model', 'US', 'Location', 'Change', 'Balance', 'Reason'],
          s.movements.map((r) => [
            date(r.at),
            e(r.model),
            e(r.size),
            e(r.location),
            r.delta,
            r.balance,
            e(r.reason),
          ]),
        ) +
        '<h3>Admin log</h3>' +
        table(
          ['When', 'Actor', 'Action', 'Record'],
          s.audit.map((r) => [date(r.at), e(r.actor || 'System'), e(r.action), e(r.target)]),
        )
      break
  }
  $('#data').innerHTML = html
  reminders()
}
function render() {
  if (trial && tab.startsWith('Test-lab/')) tab = 'Test-lab'
  if (!tabs.includes(tab)) tab = tabs[0]
  const tools = {
    Promotions: btn('offer', '+ New campaign', 'dark'),
    Products:
      btn('edit', '+ Product', 'dark') +
      btn('taxonomy', 'Brands & categories', 'outline') +
      btn('import', 'Import CSV', 'outline') +
      btn('export', 'Export CSV', 'outline'),
    Reservations: select('queue', 'Payment verification', queues, queueView, ''),
    Orders:
      btn('orderCSV', 'Export orders', 'dark') +
      select(
        'status',
        'Status',
        [['', 'All orders'], ...new Set(s.orders.flatMap((x) => [x.payment, x.state]))],
        statusFilter,
        '',
      ),
    Settings: btn('security', 'Change owner password', 'outline'),
    Sales: btn('manual', '+ Record sale', 'dark'),
  }
  $('#app').innerHTML =
    `<aside>${logo}<small>${trial ? 'PRIVATE STAGING' : preview ? 'LOCAL PREVIEW · TEST STOCK' : 'STORE MANAGEMENT'}</small><div>${tabs.map((t) => `<a class="${t === tab ? 'selected' : ''}" href="#${t}">${t === 'Test-lab' ? 'Test lab' : t}</a>`).join('')}</div>${btn('logout', 'Sign out', 'link')}</aside>
 <section class="desk"><div class="headrow"><h1>${tab}</h1>${preview ? '<small>Test data only</small>' : ''}${btn('refresh', icon('refreshcw') + ' Refresh', 'outline')}</div>
 <div class="tools">${tools[tab] || ''}${['Products', 'Inventory', 'Customers', 'Orders', 'Reservations'].includes(tab) ? '<input id="find" placeholder="Search ' + tab.toLowerCase() + '" aria-label="Search" value="' + e(term) + '">' : ''}</div><div id="reviewAlerts" role="status"></div><div id="data"></div></section>`
  if ($('[name=queue]'))
    $('[name=queue]').onchange = (ev) => {
      queueView = ev.target.value
      draw()
    }
  if ($('[name=status]'))
    $('[name=status]').onchange = (ev) => {
      statusFilter = ev.target.value
      draw()
    }
  if ($('#find'))
    $('#find').oninput = (ev) => {
      term = ev.target.value
      draw()
    }
  draw()
}
async function refresh() {
  s = await summary()
  render()
}
async function save(path, b) {
  const r = await api(path, b)
  if (path.startsWith('orders/')) statusFilter = ''
  $('#panel').close()
  await refresh()
  toast(r.message || 'Saved')
}
const actions = {
  previewHome: async () => {
    const form = $('#homepage')
    if (!form.reportValidity()) return
    const data = await api('content/previewHome', await draft(form, editing))
    sessionStorage.setItem('homeDraft', JSON.stringify(data))
    panel(
      'Preview ready',
      '<p>Review the hero outside its schedule. Close the preview tab to keep editing.</p>' +
        btn('showPreview', 'Open preview', 'cta'),
    )
  },
  showPreview: () => {
    window.open('/?preview=1', '_blank')
    $('#panel').close()
  },
  logout,
  refresh,
  group: (id) => {
    group = id
    draw()
  },
  edit: (id) => edit(id),
  dup: (id) => edit(id, true),
  addVariant: () => $('#variants').insertAdjacentHTML('beforeend', variant({})),
  removeRow: (_, el) => el.closest('.variant').remove(),
  up: (i) => {
    images.splice(i - 1, 0, ...images.splice(i, 1))
    gallery()
  },
  removeImg: (i) => {
    images.splice(i, 1)
    gallery()
  },
  taxonomy: () =>
    panel(
      'Add a brand or category',
      '<form id="taxonomy">' +
        select('type', 'Type', ['brand', 'category']) +
        f('name', 'Name') +
        submit('Add') +
        '</form>',
    ),
  export: () =>
    csv('products', [
      ['code', 'title', 'brand', 'category', 'size', 'location', 'quantity', 'price', 'cost', 'image'],
      ...rows().map((v) => [
        v.p.code,
        v.p.title,
        v.p.brand,
        v.p.category,
        v.size,
        v.location,
        v.quantity,
        v.price,
        v.cost,
        v.p.images[0],
      ]),
    ]),
  import: () =>
    panel(
      'Import new variants',
      '<form id="import"><p>Use the exported CSV columns. Existing sizes at a location are protected. Up to 150 new rows per import.</p>' +
        f('csv', 'CSV file', '', 'file', 'accept=".csv" required') +
        submit('Import') +
        '</form>',
    ),
  manual: () => {
    const available = rows().filter((v) => v.quantity)
    if (!available.length) return toast('No available boxes.')
    panel(
      'Record a sale',
      '<form id="manual">' +
        text('filter', 'Search by name, SKU, location or size') +
        select(
          'variant',
          'Pair',
          available.map((v) => [v.id, [v.location, v.p.title, v.p.code, 'US ' + v.size].join(' · ')]),
        ) +
        '<div id="saleBoxes"></div>' +
        price('price', 'Actual price per pair ₱', '') +
        select('channel', 'Channel', ['Instagram', 'Facebook', 'Walk-in', 'TikTok', 'Other']) +
        submit('Confirm sale') +
        '</form>',
    )
    const sel = $('#manual select')
    sel.onchange = () => variantSelect(sel.value)
    sel.onchange()
    $('#manual [name=filter]').oninput = (ev) => {
      const q = ev.target.value.toLowerCase()
      for (const o of sel.options) o.disabled = o.hidden = !o.text.toLowerCase().includes(q)
      sel.selectedIndex = [...sel.options].findIndex((o) => !o.hidden)
      $('#saleBoxes').innerHTML = ''
      sel.onchange()
    }
  },
}
const forms = {
  homepage: async (_, form) => save('content/homepage', await draft(form, editing)),
  login: async (b) => {
    await api('auth/owner', b)
    location.replace('/admin' + location.hash)
  },
  edit: async (b, form) => {
    if (b.archived && !edited.archived && !confirm('Archive this listing and remove it from the store?')) return
    const variants = [...form.querySelectorAll('.variant')].map((el) => {
      const v = edited.variants?.find((v) => v.id === el.dataset.variant)
      return {
        ...Object.fromEntries([...el.querySelectorAll('input,select')].map((n) => [n.name, n.value])),
        shop_online: el.querySelector('[name=online]').checked,
        id: v?.id,
        original: v?.quantity,
        updated_at: v?.updated_at,
      }
    })
    if (
      variants.some((x) => x.id && Number(x.quantity) < x.original) &&
      !confirm('Reduce available stock and retire the affected labels?')
    )
      return
    const add = []
    for (const file of form.elements.photos.files) add.push((await upload('product', file)).url)
    await save('admin/product', {
      ...b,
      photos: undefined,
      variants,
      id: edited.id,
      updated: edited.updated,
      images: [...images, ...add],
    })
  },
  taxonomy: (b) => save('admin/taxonomy', b),
  import: async (b) =>
    confirm('Add all new inventory rows from this CSV?') && save('admin/import', { csv: await b.csv.text() }),
  manual: (b) =>
    confirm('Record this sale and deduct the selected boxes?') &&
    save('admin/sale', {
      ...b,
      boxes: Object.keys(b)
        .filter((k) => k.startsWith('box'))
        .map((k) => k.slice(3)),
    }),
}
bind(actions, forms)
async function boot() {
  const me = await api('store/session')
  preview = trial || !!me.local
  if (!me.admin) {
    if (location.pathname !== '/admin/login') {
      location.replace('/admin/login' + location.hash)
      return
    }
    $('#app').innerHTML = `<section class="paper ownerLogin">${logo}
    <p class="eyebrow">${trial ? 'Private staging' : preview ? 'Local preview · Test data only' : 'Owner access'}</p>
    <h1>Store admin</h1>
    ${location.search.includes('expired') ? '<p>Your session ended. Sign in again.</p>' : ''}
    ${location.search.includes('updated') ? '<p>Password updated. Please sign in again.</p>' : ''}
    ${trial ? '<p>Use the separate admin email and password in your tester file.</p>' : preview ? '<p>Use the preview login from <strong>owner.txt</strong>. Your live account stays separate.</p>' : ''}
    <form id="login">${ownerEmail()}${passwordField('password', 'Password')}${otpField()}${submit('Sign in')}</form>
    <div class="tools">${btn('forgot', 'Forgot password?', 'link')}<a class="link" href="/">Back to shop</a></div></section>`
    return
  }
  if (location.pathname === '/admin/login') {
    location.replace('/admin' + location.hash)
    return
  }
  await refresh()
}
function ownerEmail() {
  return f('email', 'Owner email', '', 'email', 'required autocomplete="username"')
}
function otpField() {
  return preview
    ? ''
    : f(
        'otp',
        'Authenticator code, if enrolled',
        '',
        'text',
        'inputmode="numeric" autocomplete="one-time-code" maxlength="6"',
      )
}
function passwordField(k, label) {
  return f(
    k,
    label,
    '',
    'password',
    k === 'next'
      ? 'required minlength="12" maxlength="160" autocomplete="new-password"'
      : 'required autocomplete="current-password"',
  )
}
actions.forgot = () => {
  if (trial) return panel('Test access', 'Use your private staging login. Password recovery emails are disabled.')
  if (preview)
    return panel(
      'Recover preview access',
      '<p>Use the local owner file in your home folder, under .sneaker-turf-preview. If you changed the password, follow local recovery in the admin guide. No email is sent from this preview.</p>',
    )
  panel(
    'Recover owner access',
    '<form id="ownerRecover">' +
      ownerEmail() +
      submit('Email recovery code') +
      '</form>' +
      btn('resetOwner', 'I already have a code', 'link'),
  )
}
actions.resetOwner = (email = '') =>
  panel(
    'Reset owner password',
    '<form id="ownerReset">' +
      f('email', 'Owner email', email, 'email') +
      f('code', 'Email recovery code') +
      otpField() +
      passwordField('next', 'New password · 12 or more characters') +
      submit('Reset password') +
      '</form>',
  )
actions.security = () =>
  panel(
    'Change owner password',
    '<form id="ownerChange">' +
      (preview ? '' : ownerEmail()) +
      passwordField('password', 'Current password') +
      otpField() +
      passwordField('next', 'New password · 12 or more characters') +
      '<small>This ends all store admin sessions for this account.</small>' +
      submit('Change password') +
      '</form>',
  )
forms.ownerRecover = async (b) => {
  const r = await api('auth/ownerRecover', b)
  actions.resetOwner(b.email)
  toast(r.message)
}
for (const key of ['ownerReset', 'ownerChange'])
  forms[key] = async (b) => {
    await api('auth/' + key, b)
    location.replace('/admin/login?updated=1')
  }
window.onhashchange = () => {
  tab = location.hash.slice(1)
  term = ''
  if (s) render()
}
const update = async () => {
  if (s && !document.hidden)
    try {
      if (!(await api('store/session')).admin) {
        location.replace('/admin/login?expired=1')
        return
      }
    } catch {
      return
    }
  if (s && !document.hidden && !$('#panel').open)
    try {
      s = await summary()
      if (['Inventory', 'Overview', 'Orders', 'Reservations'].includes(tab)) draw()
      else reminders()
    } catch {
      toast('Refresh failed. Check the connection.')
    }
}
setInterval(update, trial ? 5000 : 30000)
onChange(update)
boot().catch(errorView)
window.addEventListener('pageshow', (ev) => {
  if (ev.persisted) location.reload()
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && s) update()
})
let statusFilter = '',
  opened
const filtered = () =>
  s.orders.filter(
    (o) =>
      match(o.ref, o.address.name, o.address.email, o.address.mobile, o.waybill) &&
      (!statusFilter || [o.state, o.payment].includes(statusFilter)),
  )
const orderList = (a) =>
  table(
    ['Reference', 'When', 'Customer', 'Order', 'Payment', 'Total'],
    a.map((o) => [
      btn('order', e(o.ref), 'link', o.id),
      date(o.created),
      e(o.address.name),
      o.state,
      o.payment,
      php(o.total),
    ]),
  )
function customer(id) {
  const a = s.customers.find((x) => x.email === id)
  panel(
    a.name || id,
    '<p>' +
      e(id) +
      ' · ' +
      e(a.mobile) +
      '</p>' +
      orderList(s.orders.filter((x) => x.address.email === id)) +
      '<form id="note">' +
      f('email', 'Email', id, 'hidden', 'readonly') +
      long('note', 'Private service notes', a.note) +
      submit('Save notes') +
      '</form>',
    true,
  )
}
function documentBody(o, packing = false) {
  const a = o.address
  return `<h3>Sneaker Turf PH · ${packing ? 'Packing slip' : 'Order receipt'}</h3><b>${e(o.ref)} · ${date(o.created)}</b>
 <p>${[a.name, a.mobile, a.email].map(e).join(' · ')}<br>${[a.street, a.barangay, a.city, a.province, a.region, a.postal].map(e).join(', ')}<br>${e(a.instructions)}</p>
 <p>${e(o.delivery)} · ${o.state} · ${e(o.courier)} ${e(o.waybill)}</p>
 ${table(
   ['Product', 'SKU', 'US', ...(packing ? ['Box', 'Location'] : ['Price'])],
   o.items.map((i) => [e(i.title), e(i.sku), e(i.size), ...(packing ? [ref(i), e(i.location)] : [php(i.net)])]),
 )}
 ${packing ? '' : '<p>' + e(o.method.type) + ' · ' + o.payment + '<br>Subtotal ' + php(o.subtotal) + ' · Savings ' + php(o.discount) + ' · Delivery ' + php(o.fee) + ' · COD fee ' + php(o.service) + '</p><strong>Total ' + php(o.total) + '</strong>'}`
}
async function order(id) {
  const o = (opened = await api('orders/order', { id }))
  const evidence = o.payments.find((x) => x.proof && x.status === 'Under Review')
  const decisions =
    '<div class="tools decisions">' +
    Object.entries(o.choices)
      .map(([id, label]) => btn('transition', e(label), id === 'approve' ? 'dark' : 'outline', id))
      .join('') +
    '</div>'
  const review =
    evidence && o.choices.approve
      ? '<div class="proofReview"><a href="/media/' +
        evidence.proof +
        '" target="_blank" rel="noopener"><img src="/media/' +
        evidence.proof +
        '" alt="Open full payment proof"></a><div><h3>' +
        e(o.method.type) +
        ' · ' +
        php(o.total) +
        '</h3><p>' +
        e(o.address.name) +
        '</p><p>Reference · ' +
        e(evidence.reference) +
        '</p><small>' +
        date(evidence.submitted) +
        '</small>' +
        decisions +
        '</div></div>'
      : ''
  panel(
    o.ref,
    review +
      documentBody(o) +
      `<div class="tools">${btn('print', 'Print receipt', 'outline')}${btn('print', 'Packing slip', 'outline', 'pack')}</div>
 <h3>Reserved / assigned boxes</h3>${o.items.map((x) => ref(x) + ' · ' + e(x.location) + ' · US ' + e(x.size)).join('<br>')}
 ${o.expires ? '<p>Reservation until ' + date(o.expires) + '</p>' : ''}
 ${o.assistance ? '<p>Late payment assistance · ' + e(o.assistance) + ' ' + e(o.resolution) + '</p>' : ''}
 <h3>Payments</h3>${list(
   o.payments.map(
     (x) =>
       '<p>' +
       date(x.submitted) +
       ' · ' +
       e(x.reference) +
       ' · ' +
       e(x.status) +
       (x.reviewed_at
         ? ' · ' + date(x.reviewed_at) + ' ' + (x.amount != null ? php(x.amount) : '') + ' ' + e(x.reason)
         : '') +
       (x.proof
         ? ' <a class="link" href="/media/' +
           x.proof +
           '" target="_blank" rel="noopener">View private proof ↗</a>'
         : '') +
       '</p>',
   ),
   'No transactions yet.',
 )}
 <p>${o.events.map((x) => e(x.label)).join(' → ')}</p>
 ${review ? '' : decisions}`,
    true,
  )
}
Object.assign(actions, {
  order,
  customer,
  orderCSV: () =>
    csv('orders', [
      ['ref', 'date', 'name', 'email', 'mobile', 'status', 'payment', 'total', 'courier', 'tracking'],
      ...filtered().map((x) => [
        x.ref,
        x.created,
        x.address.name,
        x.address.email,
        x.address.mobile,
        x.state,
        x.payment,
        x.total / 100,
        x.courier,
        x.waybill,
      ]),
    ]),
  print: (key) => {
    const print = document.createElement('section')
    print.id = 'print'
    print.innerHTML = documentBody(opened, !!key)
    document.body.append(print)
    window.print()
    print.remove()
  },
  transition: (k) => {
    const o = opened,
      ship = k === 'courier' || o.choices[k] === 'Shipped'
    const warn = {
      reject: 'This permanently cancels the order and releases stock. Confirm no valid transfer exists.',
      correct: 'The pair stays reserved until a final decision. Your reason is shown to the customer.',
      approve: 'Check the actual funds received in the merchant account or in cash first.',
      return: 'Only restock after receiving and checking every pair.',
      refund: 'Confirm the actual refund outside the store first.',
      cancel: 'This releases all boxes. Reconcile funds and record any refunds separately.',
    }
    panel(
      o.choices[k],
      `<form id="transition"><p>${o.ref} · ${php(o.total)} · ${e(o.method.type)}<br>${trial && k === 'approve' ? 'Test mode · Compare the simulated amount and sample proof. Do not transfer money.' : warn[k] || ''}</p>
 <input type="hidden" name="action" value="${k}">
 ${ship ? f('courier', 'Courier', o.courier, 'text', 'required list="couriers"') + '<datalist id="couriers">' + ['J&T Express', 'LBC', 'Flash Express', 'Lalamove', 'GrabExpress'].map((x) => '<option>' + e(x) + '</option>').join('') + '</datalist>' + f('waybill', 'Tracking number', o.waybill) : ''}
 ${k === 'approve' ? price('amount', 'Amount actually received ₱', '') : ''}
 ${['correct', 'reject', 'resolve'].includes(k) ? f('reason', k === 'resolve' ? 'Internal outcome' : 'Reason shown to the customer', '', 'textarea', 'required maxlength="500"') : ''}
 ${k === 'return' ? box('inspected', 'All pairs have been received, inspected and cleared for resale') : ''}
 ${['reject', 'cancel', 'return', 'refund'].includes(k) ? box('confirmed', 'I confirm this action') : ''}
 ${k === 'refund' ? f('reference', 'External refund reference') : ''}${submit('Confirm · ' + o.choices[k])}</form>`,
    )
  },
})
Object.assign(forms, {
  note: (b) => save('admin/note', b),
  transition: (b) =>
    save('orders/' + b.action, {
      ...b,
      confirmed: !!b.confirmed,
      inspected: !!b.inspected,
      revision: opened.revision,
      id: opened.id,
      payment: opened.payment,
      state: opened.state,
    }),
})
const methods = ['GCash', 'Maya', 'Bank transfer', 'COD', 'Pickup']
const docs = {
  about: 'About',
  contact: 'Contact',
  faq: 'FAQs',
  order: 'How to order',
  payment: 'Payment methods',
  shipping: 'Shipping',
  returns: 'Returns',
  privacy: 'Privacy',
  terms: 'Terms',
  authenticity: 'Authenticity',
  size: 'Size guide',
}
const stamp = (v) => (v ? new Date(Date.parse(v) + 8 * 3600000).toISOString().slice(0, 16) : '')
const hidden = (k, v) => '<input type="hidden" name="' + k + '" value="' + e(v) + '">'
function settingsView() {
  const a = s.settings
  return `<div class="cardbox"><h2>${document.body.dataset.checkout === 'instagram' ? 'Instagram orders · Online checkout disabled' : a.open ? 'Checkout open' : 'Checkout paused'}</h2><p>${e(a.announcement)}</p>${btn('config', 'Edit store & availability', 'dark')}</div>
 <h2>Payment methods</h2><div class="tools">${methods.map((k) => btn('method', k + (a.payments.find((x) => x.type === k)?.active ? ' · On' : ' · Off'), 'outline', k)).join('')}</div>
 <h2>Shipping</h2>${btn('shipping', '+ Delivery rule', 'outline')}${table(
   ['Name', 'Type', 'Minimum', 'Fee', 'Status', ''],
   a.shipping.map((x) => [
     e(x.name),
     e(x.type),
     php(x.minimum),
     php(x.fee),
     x.active ? 'Active' : 'Off',
     btn('shipping', 'Edit', 'link', x.id),
   ]),
 )}
 <h2>Store pages</h2><p>Review and replace policy drafts before taking orders.</p><div class="tools">${Object.entries(
   docs,
 )
   .map(([k, v]) => btn('page', v + (a.pages[k] ? '' : ' · Default'), 'outline', k))
   .join('')}</div>`
}
const formPanel = (title, id, body) =>
  panel(title, '<form id="' + id + '">' + body + submit('Save changes') + '</form>', true)
Object.assign(actions, {
  config: () => {
    const a = s.settings
    formPanel(
      'Store settings',
      'config',
      box(
        'open',
        document.body.dataset.checkout === 'instagram'
          ? 'Accept website orders if manual checkout is re-enabled'
          : 'Accept new orders',
        a.open,
      ) +
        text('announcement', 'Announcement', a.announcement) +
        '<div class="fields">' +
        '<p>Prepaid reservations last 30 minutes. Submitted proofs are held until a decision.</p>' +
        num('reviewMinutes', 'Initial COD / pickup hold (minutes)', a.reviewMinutes) +
        num('threshold', 'Low stock threshold', a.threshold) +
        '</div>' +
        f('alerts', 'Private alert email', a.alerts, 'email', '') +
        text('address', 'Public location', a.address) +
        text('contact', 'Business contact', a.contact) +
        ['instagram', 'facebook', 'messenger'].map((k) => f(k, k, a[k], 'url', '')).join(''),
    )
  },
  method: (type) => {
    if (trial) return panel('Test mode', 'Only simulated payment details are enabled here.')
    const a = s.settings.payments.find((x) => x.type === type) || {}
    formPanel(
      type,
      'method',
      hidden('type', type) +
        box('active', 'Enabled', a.active) +
        text('account', 'Merchant account details', a.account) +
        (type === 'COD' ? price('fee', 'COD service fee ₱', (a.fee || 0) / 100) : '') +
        long('instructions', 'Payment instructions', a.instructions) +
        (a.qr ? '<img width="160" src="' + e(a.qr) + '">' + box('clear', 'Remove existing QR') : '') +
        fileField('Merchant QR shown to paying customers'),
    )
  },
  shipping: (id) => {
    const x = s.settings.shipping.find((x) => x.id === id) || {}
    formPanel(
      'Delivery rule',
      'shipping',
      hidden('id', id) +
        box('active', 'Enabled', x.active) +
        f('name', 'Name shown to customer', x.name) +
        select('type', 'Delivery type', ['Metro Manila', 'Provincial', 'Same-day', 'Pickup'], x.type) +
        text('region', 'Region code, optional (NCR, IV-A, etc.)', x.region) +
        text('cities', 'Eligible cities, comma separated', x.cities) +
        price('minimum', 'Minimum after discounts ₱', (x.minimum || 0) / 100) +
        text('instructions', 'Delivery or pickup instructions', x.instructions) +
        price('fee', 'Fee ₱', (x.fee || 0) / 100),
    )
  },
  page: (key) =>
    formPanel(
      docs[key],
      'page',
      hidden('key', key) +
        '<a href="/info/' +
        key +
        '" target="_blank" rel="noopener">View current page ↗</a>' +
        f(
          'body',
          'Page text · clear to restore default',
          s.settings.pages[key],
          'textarea',
          'style="min-height:300px"',
        ),
    ),
  offer: (id) => {
    const a = s.offers.find((x) => x.id === id) || {}
    formPanel(
      'Promotion · Philippine time',
      'offer',
      hidden('id', id) +
        box('active', 'Enabled', a.active ?? true) +
        f('title', 'Campaign title', a.title) +
        '<div class="fields">' +
        select('kind', 'Offer', ['Percent', 'Fixed', 'Shipping', 'Banner', 'Drop'], a.kind) +
        price('amount', 'Whole percent or fixed ₱ (else 0)', a.kind === 'Fixed' ? a.amount / 100 : a.amount || 0) +
        price('minimum', 'Minimum spend ₱', (a.minimum || 0) / 100) +
        text('voucher', 'Code (empty = automatic)', a.voucher) +
        f('max_uses', 'Code usage limit', a.max_uses, 'number', 'min="1"') +
        select('brand', 'Eligible brand', [['', 'All brands'], ...s.brands.map((x) => x.name)], a.brand, '') +
        select(
          'product',
          'Eligible pair',
          [['', 'All pairs'], ...s.inventory.map((x) => [x.id, x.title + ' · ' + x.code])],
          a.product,
          '',
        ) +
        f('starts', 'Start / drop release', stamp(a.starts), 'datetime-local') +
        f('ends', 'End', stamp(a.ends), 'datetime-local') +
        '</div><small>Upcoming drops count down to their release. Codes stay private. Automatic item discounts use the best eligible price.</small>' +
        (a.image ? '<img width="180" src="' + e(a.image) + '">' + box('clear', 'Remove image') : '') +
        fileField('Banner image'),
    )
  },
  toggle: (id) => save('content/toggle', { id, enabled: !s.offers.find((x) => x.id === id).active }),
  moderate: (id) => save('content/moderate', { id, enabled: !s.reviews.find((x) => x.id === id).approved }),
  resolve: (id) => save('content/resolve', { id, enabled: !s.requests.find((x) => x.id === id).done }),
})
const artwork = async (b, scope, old) =>
  b.photo?.size ? (await upload(scope, b.photo)).url : b.clear ? '' : old || ''
Object.assign(forms, {
  config: (b) => save('content/settings', b),
  page: (b) => save('content/page', b),
  shipping: (b) => save('content/shipping', b),
  method: async (b) =>
    confirm('Save these merchant details for future orders? Verify the recipient and any QR first.') &&
    save('content/method', {
      ...b,
      qr: await artwork(b, 'payment', s.settings.payments.find((x) => x.type === b.type)?.qr),
    }),
  offer: async (b) =>
    save('content/offer', { ...b, image: await artwork(b, 'banner', s.offers.find((x) => x.id === b.id)?.image) }),
})
let queueView = 'Active Reservations',
  offset = 0
const queues = [
  'Active Reservations',
  'Awaiting Payment',
  'Awaiting Verification',
  'Resubmission Requested',
  'Verified Payments',
  'Rejected Payments',
  'Expired Reservations',
  'Payment Assistance',
]
async function summary() {
  const current = await owner('summary')
  offset = Date.parse(current.serverTime) - performance.now()
  return current
}
const now = () => offset + performance.now()
const elapsed = (t) => Math.max(0, Math.floor((now() - Date.parse(t)) / 1000))
const age = (t) => Math.floor(elapsed(t) / 3600) + 'h ' + (Math.floor(elapsed(t) / 60) % 60) + 'm'
const threshold = (t) => [24, 12, 6, 1].find((h) => elapsed(t) >= h * 3600)
function reservations() {
  const rows = s.orders.filter(
    (o) =>
      match(o.ref, o.address.name, o.address.email, o.reference, ...o.items.map((x) => x.title)) &&
      {
        'Active Reservations': o.stock === 'held',
        'Awaiting Payment': o.state === 'Awaiting Payment',
        'Awaiting Verification': o.payment === 'Under Review',
        'Resubmission Requested': o.payment === 'Resubmission Requested',
        'Verified Payments': o.payment === 'Paid',
        'Rejected Payments': o.payment === 'Rejected',
        'Expired Reservations': o.state === 'Expired',
        'Payment Assistance': o.assistance_at && !o.resolved_at,
      }[queueView],
  )
  return (
    '<h2>Payment verification</h2><p>Open an order reference to verify funds or request a correction. Review reminders never release stock.</p>' +
    list(
      rows.map(
        (o) => `<section class="cardbox verification">
 <div class="headrow">${btn('order', e(o.ref), 'dark', o.id)}<strong>${e(o.address.name)} · ${php(o.total)}</strong></div>
 <p>${e(o.state)} · ${e(o.method)} · <b>${e(o.payment)}</b></p>
 ${o.items.map((i) => '<div class="item">' + (i.image ? '<img loading="lazy" alt="" src="' + e(i.image) + '">' : '') + '<div>' + e(i.title) + ' · US ' + e(i.size) + ' × ' + i.qty + '</div></div>').join('')}
 <p>Reserved ${date(o.created)} ${o.expires ? '<strong data-end="' + o.expires + '"></strong>' : ''}</p>
 ${o.proof ? '<p>Submitted ' + date(o.submitted) + ' · ' + e(o.reference) + ' <a class="link" target="_blank" rel="noopener" href="/media/' + o.proof + '">View private proof ↗</a></p>' : ''}
 ${o.payment === 'Under Review' ? '<b data-wait="' + o.submitted + '"></b>' : ''}
 ${o.assistance_at && !o.resolved_at ? '<b>Late payment assistance requested</b>' : ''}</section>`,
      ),
      'No orders in this view.',
    )
  )
}
function reminders() {
  const el = $('#reviewAlerts')
  if (!s || !el) return
  const waiting = s.orders.filter((o) => o.payment === 'Under Review' && o.stock === 'held')
  const pending = s.orders.filter((o) => o.assistance_at && !o.resolved_at)
  const counts = [1, 6, 12, 24]
    .map((h) => [h, waiting.filter((o) => threshold(o.submitted) === h).length])
    .filter((x) => x[1])
  const msg = [
    waiting.length ? waiting.length + ' awaiting verification' : '',
    ...counts.map(([h, n]) => n + ' at ' + h + 'h+'),
    pending.length ? pending.length + ' late claims' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  if (msg !== el.dataset.msg) {
    el.dataset.msg = msg
    el.innerHTML = msg ? '<a href="#Reservations">' + e(msg) + ' →</a>' : ''
  }
  document.querySelectorAll('[data-end]').forEach((x) => {
    const n = Math.max(0, Math.ceil((Date.parse(x.getAttribute('data-end')) - now()) / 1000))
    x.textContent = ' · ' + Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') + ' remaining'
  })
  document
    .querySelectorAll('[data-wait]')
    .forEach(
      (x) =>
        (x.textContent =
          'Waiting ' +
          age(x.getAttribute('data-wait')) +
          (threshold(x.getAttribute('data-wait')) ? ' · Review due' : '')),
    )
}
setInterval(reminders, 1000)
