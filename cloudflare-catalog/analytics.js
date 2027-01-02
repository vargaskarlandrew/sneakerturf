// Keep attribution coarse. Never include a referring URL, search, DM, account or visitor ID.
export function referral(referrer, hostname) {
  if (!referrer) return 'Direct'
  let host
  try {
    host = new URL(referrer).hostname
  } catch {
    return 'Other'
  }
  if (host === hostname) return 'Internal'
  const is = (name) => host === name || host.endsWith('.' + name)
  if (is('instagram.com')) return 'Instagram'
  if (is('facebook.com') || is('fb.com')) return 'Facebook'
  if (is('google.com') || is('google.com.ph')) return 'Google'
  if (is('tiktok.com')) return 'TikTok'
  return 'Other'
}

export function storefrontTracker(feed, local) {
  const enabled = local ? location.hostname === '127.0.0.1' : location.hostname === 'sneakerturf-ph.pages.dev'
  const endpoint = (local ? '' : feed.origin) + '/rest/v1/rpc/storefront_event'
  function send(event, item = '', source = '', device = '') {
    if (!enabled || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return
    const headers = { 'Content-Type': 'application/json' }
    if (!local) headers.apikey = feed.key
    fetch(endpoint, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      keepalive: true,
      method: 'POST',
      headers,
      body: JSON.stringify({ p_event: event, p_item: item, p_source: source, p_device: device }),
    }).catch(() => {}) // Analytics must never block shopping.
  }
  let recorded = false
  function recordPage() {
    if (recorded || document.visibilityState !== 'visible') return
    recorded = true
    document.removeEventListener('visibilitychange', recordPage)
    const device = window.innerWidth < 700 ? 'Mobile' : window.innerWidth < 1024 ? 'Tablet' : 'Desktop'
    send('page', '', referral(document.referrer, location.hostname), device)
  }
  document.addEventListener('visibilitychange', recordPage)
  recordPage()
  return send
}
