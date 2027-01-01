export default {
  async fetch(request, env) {
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 })
    const url = new URL(request.url)
    url.host = 'sneakerturf-ph.pages.dev'
    const headers = new Headers()
    for (const name of ['accept', 'if-none-match', 'if-modified-since', 'range']) {
      if (request.headers.has(name)) headers.set(name, request.headers.get(name))
    }
    try {
      const response = await env.CATALOG.fetch(url.href, { method: request.method, headers, redirect: 'manual' })
      if (response.status < 500) return response
    } catch {
      // Keep the last bundled catalog available during an upstream outage.
    }
    return env.ASSETS.fetch(request)
  },
}
