export const $ = (s) => document.querySelector(s)
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
export const peso = (x) =>
  '₱' +
  Number(x).toLocaleString('en-PH', {
    minimumFractionDigits: Number.isInteger(+x) ? 0 : 2,
    maximumFractionDigits: 2,
  })
export const php = (x) => peso(x / 100)
export const date = (v) =>
  new Date(v).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' })
export const logo =
  '<a class="brand" href="/"><img width="42" height="42" src="/logo.png" alt="">Sneaker Turf <sup>PH</sup></a>'
export const icon = (name) => '<svg aria-hidden="true"><use href="/ui/icons.svg#' + name + '"/></svg>'
export const btn = (name, text, cls = '', id = '') =>
  `<button type="button" class="${cls}" data-act="${name}" data-id="${esc(id)}">${text}</button>`
export const field = (name, label, value = '', type = 'text', extra = 'required') =>
  `<label>${esc(label)}${type === 'textarea' ? `<textarea name="${name}" rows="4" ${extra}>${esc(value)}</textarea>` : `<input name="${name}" type="${type}" value="${esc(value)}" ${extra}>`}</label>`
export const box = (name, label, value = false) =>
  `<label class="tick"><input type="checkbox" name="${name}" ${value ? 'checked' : ''}>${esc(label)}</label>`
export const select = (name, label, values, value, extra = 'required') =>
  `<label>${esc(label)}<select name="${name}" ${extra}>${values
    .map((v) => {
      const [id, text] = Array.isArray(v) ? v : [v, v]
      return `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(text)}</option>`
    })
    .join('')}</select></label>`
export const vals = (form) => Object.fromEntries(new FormData(form))
export const submit = (text) => `<button class="cta" type="submit">${text}</button>`
export const list = (items, empty = 'Nothing here yet.') =>
  items.length ? items.join('') : `<p class="quiet">${empty}</p>`
export const wrap = (title, body) =>
  `<div class="headrow"><h2>${esc(title)}</h2>${'<button type="button" data-act="close" aria-label="Close" class="icon">' + icon('x') + '</button>'}</div>${body}`
export function panel(title, body, wide = false) {
  const p = $('#panel')
  document.body.append($('#toast'))
  $('#toast').hidden = true
  p.innerHTML = wrap(title, body)
  p.className = wide ? 'wide' : ''
  if (!p.open) p.showModal()
  p.scrollTop = 0
}
let toastJob
export function toast(msg) {
  const el = $('#toast'),
    d = $('#panel')
  ;(d.open ? d : document.body).append(el)
  el.hidden = false
  el.textContent = msg
  clearTimeout(toastJob)
  toastJob = setTimeout(() => {
    el.hidden = true
    document.body.append(el)
  }, 4600)
}
export async function api(path, data = {}) {
  const binary = data instanceof File
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), binary ? 45000 : 20000)
  const r = await fetch('/api/' + path, {
    signal: controller.signal,
    method: 'POST',
    headers: {
      'Content-Type': binary ? data.type : 'application/json',
      'X-Store': '1',
      ...(path === 'upload/proof' ? { 'X-Tracking': location.hash.slice(1) } : {}),
    },
    body: binary ? data : JSON.stringify(data),
  })
    .catch(() => {
      throw Error('Connection interrupted. Reconnect and check status before retrying.')
    })
    .finally(() => clearTimeout(timer))
  if (r.status === 403 && location.pathname === '/admin' && path !== 'auth/owner') {
    location.replace('/admin/login?expired=1')
    throw Error('Please sign in again.')
  }
  const j = await r.json().catch(() => ({ error: 'Please check your connection and try again.' }))
  if (j.gate) location.reload()
  if (!r.ok || j.error) throw Error(j.error || 'Request failed.')
  return j
}
export const upload = async (scope, file) => {
  if (file.size > 4194304) throw Error('Choose an image under 4 MB.')
  return api('upload/' + scope, file)
}
export const fileField = (label, name = 'photo', required = false) =>
  field(name, label, '', 'file', 'accept="image/png,image/webp,image/jpeg" ' + (required ? 'required' : ''))
export function bind(actions, forms) {
  document.addEventListener('click', async (e) => {
    if (!(e.target instanceof Element)) return
    const b = /** @type {HTMLButtonElement} */ (e.target.closest('[data-act]'))
    if (!b || b.disabled) return
    if (b.dataset.act === 'close') return $('#panel').close()
    b.disabled = true
    try {
      await actions[b.dataset.act](b.dataset.id, b)
    } catch (err) {
      toast(err.message)
    } finally {
      b.disabled = false
    }
  })
  document.addEventListener('submit', async (e) => {
    if (e.target instanceof HTMLFormElement && e.target.closest('.testbar')) return
    e.preventDefault()
    const f = e.target
    if (!(f instanceof HTMLFormElement) || f.dataset.busy) return
    const data = vals(f)
    f.dataset.busy = '1'
    const b = e.submitter
    if (b instanceof HTMLButtonElement || b instanceof HTMLInputElement) b.disabled = true
    try {
      await forms[f.getAttribute('id')](data, f)
    } catch (err) {
      toast(err.message)
    } finally {
      delete f.dataset.busy
      if (b instanceof HTMLButtonElement || b instanceof HTMLInputElement) b.disabled = false
    }
  })
}
export const logout = async () => {
  await api('auth/logout')
  location.reload()
}
export function errorView(err) {
  $('#app').innerHTML =
    '<section class="paper"><h1>Store unavailable</h1><p>' +
    esc(err.message) +
    '</p><a href="/">Try again</a></section>'
}
export function onChange(handler) {
  if (!window.EventSource || document.body.classList.contains('trial')) return
  let pending
  const source = new EventSource('/changes')
  source.onmessage = () => {
    clearTimeout(pending)
    pending = setTimeout(handler, 400)
  }
  addEventListener('pagehide', () => source.close(), { once: true })
}

if (typeof document !== 'undefined')
  document.addEventListener(
    'error',
    (ev) => {
      const target = ev.target
      if (!(target instanceof HTMLImageElement) || !target.closest('#app,#panel')) return
      if (target.hasAttribute('srcset')) {
        target.removeAttribute('srcset')
        target.src = target.getAttribute('src')
        return
      }
      const hint = document.createElement('span')
      hint.className = 'quiet'
      hint.textContent =
        target.alt === 'Merchant QR' ? 'QR unavailable. Contact the store before paying.' : 'Image unavailable'
      target.replaceWith(hint)
    },
    true,
  )
