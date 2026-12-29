import { sections, faq, benefits } from './landing.js'
import { field, select, esc as e, btn, box, submit, fileField, upload } from './shared.js'
const choices = ['/shop', '/new-arrivals', '/sale', '/brands', '/request']
const local = (t) => (t ? new Date(Date.parse(t) + 28800000).toISOString().slice(0, 16) : '')
const group = (title, body) => '<details><summary>' + title + '</summary>' + body + '</details>'
const art = (name, title, url) =>
  fileField(title, name) +
  (url ? '<img width="100" alt="" src="' + e(url) + '">' + box('clear' + name, 'Remove current image') : '')
const list = (s, h, key) =>
  [...new Set([...(h[key] || []), ...s.inventory.map((p) => p.id)])]
    .map((id) => s.inventory.find((p) => p.id === id))
    .filter(Boolean)
const label = (p) => p.title + ' · ' + p.code
const order = (h) =>
  [...new Set([...(h.order || []), ...Object.keys(sections)])].filter((k) => Object.hasOwn(sections, k))
export function editor(s) {
  const a = s.settings,
    h = a.homepage || {}
  const brands = [...new Set(s.inventory.map((p) => p.brand))]
  const text = (k, t, v = '') => field(k, t, h[k] ?? v, 'text', 'maxlength="240"')
  const time = (k, t) => field(k, t, local(h[k]), 'datetime-local', '')
  const links = (k, t, v) =>
    text(k, t + ' label', v) +
    select(k + 'Link', t + ' destination', choices, h[k + 'Link'] || (k === 'primary' ? '/shop' : '/new-arrivals'))
  const pairs = (k) =>
    '<div class="editGrid">' +
    list(s, h, k)
      .map((p) => box(k + p.id, label(p), h[k]?.includes(p.id)))
      .join('') +
    '</div>'
  const entries = (k, defaults) =>
    '<div class="editGrid">' +
    (h[k] || defaults)
      .map(
        ([t, v], i) =>
          field(k + i, 'Heading', t, 'text', 'required maxlength="120"') +
          field(k + 'body' + i, 'Details', v, 'textarea', 'maxlength="800"'),
      )
      .join('') +
    '</div>'
  const reviews = s.reviews.filter((r) => r.approved)
  return (
    '<form id="homepage"><p>Dates use Manila time. Empty hero fields use the default design. Schedule offers in <a class="link" href="#Promotions">Promotions</a>.</p>' +
    field('announcement', 'Announcement', a.announcement, 'text', 'maxlength="240"') +
    time('noticeEnds', 'Hide announcement at') +
    group(
      'Campaign &amp; hero',
      select(
        'hero',
        'Featured sneaker',
        [['', 'Automatic'], ...s.inventory.map((p) => [p.id, label(p)])],
        h.hero,
        '',
      ) +
        field(
          'headline',
          'Headline · use a new line for green text',
          h.headline ?? 'Your next pair.\nRight here.',
          'textarea',
          'maxlength="85"',
        ) +
        text('subtitle', 'Supporting line', 'Discover your next everyday essential.') +
        '<div class="editGrid">' +
        art('desktop', 'Desktop artwork', h.desktop) +
        art('mobile', 'Mobile artwork', h.mobile) +
        links('primary', 'Primary', 'Shop now') +
        links('secondary', 'Secondary', 'Explore new arrivals') +
        time('starts', 'Start hero') +
        time('ends', 'End hero') +
        '</div>',
    ) +
    group(
      'Visibility &amp; order',
      order(h)
        .map(
          (k, i) =>
            '<div class="editGrid">' +
            box('hide' + k, 'Hide ' + sections[k], h.hidden?.includes(k)) +
            field('rank' + k, 'Position', String(i + 1), 'number', 'min="0" max="100" required') +
            '</div>',
        )
        .join(''),
    ) +
    group(
      'Featured brands · show first',
      brands.map((b, i) => box('brand' + i, b, h.brands?.includes(b))).join(''),
    ) +
    group('Featured sneakers · first three available', pairs('featured')) +
    group('Staff picks · first four available', pairs('staff')) +
    group('Store services · enter approved claims only', entries('benefits', benefits)) +
    group(
      'Verified reviews · use photos with permission only',
      reviews
        .map(
          (r) =>
            box('show' + r.id, r.title + ' / ' + r.body, h.reviews?.includes(r.id) ?? true) +
            art('pic' + r.id, 'Customer photo', h.photos?.[r.id]),
        )
        .join('') || 'No approved reviews.',
    ) +
    group('Frequently asked questions · clear details to hide', entries('faq', faq)) +
    group(
      'Social links &amp; store information',
      ['instagram', 'facebook', 'messenger', 'contact', 'address']
        .map((k) => field(k, k[0].toUpperCase() + k.slice(1), a[k], 'text', 'maxlength="240"'))
        .join(''),
    ) +
    '<div class="tools">' +
    btn('previewHome', 'Preview draft', 'outline') +
    submit('Save homepage') +
    '</div></form>'
  )
}
export async function draft(form, s) {
  const b = Object.fromEntries(new FormData(form)),
    h = s.settings.homepage || {}
  const image = async (k, old) => {
    const input = form.elements.namedItem(k)
    if (!input.files[0]?.size) return b['clear' + k] ? '' : old || ''
    const f = input.files[0]
    if (input.uploaded !== f) {
      input.url = (await upload('banner', f)).url
      input.uploaded = f
    }
    return input.url
  }
  /** @type {Record<string, any>} */
  const result = Object.fromEntries(
    [
      'hero',
      'headline',
      'subtitle',
      'primary',
      'secondary',
      'primaryLink',
      'secondaryLink',
      'starts',
      'ends',
      'noticeEnds',
      'announcement',
      'instagram',
      'facebook',
      'messenger',
      'contact',
      'address',
    ].map((k) => [k, b[k]]),
  )
  for (const k of ['desktop', 'mobile']) result[k] = await image(k, h[k])
  result.hidden = order(h).filter((k) => b['hide' + k])
  result.order = order(h).sort((a, c) => Number(b['rank' + a]) - Number(b['rank' + c]))
  result.brands = [...new Set(s.inventory.map((p) => p.brand))].filter((x, i) => b['brand' + i])
  for (const k of ['featured', 'staff'])
    result[k] = list(s, h, k)
      .filter((p) => b[k + p.id])
      .map((p) => p.id)
  result.reviews = s.reviews.filter((r) => r.approved && b['show' + r.id]).map((r) => r.id)
  result.photos = {}
  for (const id of result.reviews) result.photos[id] = await image('pic' + id, h.photos?.[id])
  for (const [k, defaults] of Object.entries({ faq, benefits }))
    result[k] = defaults.map((_, i) => [b[k + i], b[k + 'body' + i]])
  return result
}
