// Imported only by the local preview builder. No real Supabase client or credentials.
export function createClient() {
  // Limit this sample session to the reporting screen.
  const restrict = () =>
    document.querySelectorAll('.nav:not(.active),#logout').forEach((el) => {
      el.disabled = true
    })
  new MutationObserver(restrict).observe(document.getElementById('app'), { childList: true, subtree: true })
  const member = { role: 'admin', email: 'preview@example.test', active: true }
  const state = { user: { id: 'local-preview', email: member.email } }
  const channel = { on: () => channel, subscribe: () => {} }
  return {
    auth: {
      getSession: async () => ({ data: { session: state } }),
      onAuthStateChange: () => {},
      signOut: () => location.reload(),
    },
    from(table) {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        maybeSingle: async () => ({ data: member }),
        then: (resolve) => resolve({ data: table === 'inventory' ? window.previewItems : [] }),
      }
      return query
    },
    async rpc(name, body) {
      if (name !== 'storefront_report') return { error: new Error('Local preview') }
      const r = await fetch('/report?days=' + body.p_days, { cache: 'no-store' })
      return { data: await r.json() }
    },
    channel: () => channel,
  }
}
