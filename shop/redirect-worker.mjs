// Optional replacement for the OLD public catalog only, after cutover approval.
// Configure STORE_ORIGIN to the canonical HTTPS shop origin on this Worker.
export default {
  async fetch(request, env) {
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 })
    const current = new URL(request.url)
    const target = new URL(env.STORE_ORIGIN)
    if (target.protocol !== 'https:' || target.host === current.host) return new Response(null, { status: 503 })
    // Discard old setup and unrelated parameters.
    for (const key of ['q', 'size', 'brand']) {
      if (current.searchParams.has(key)) target.searchParams.set(key, current.searchParams.get(key))
    }
    if (target.search) target.hash = 'shop'
    return Response.redirect(target.href, 302)
  },
}
