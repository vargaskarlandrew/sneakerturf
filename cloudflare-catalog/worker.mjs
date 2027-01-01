const primary = 'sneakerturf-ph.pages.dev'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.hostname.endsWith('.workers.dev')) {
      url.protocol = 'https:'
      url.hostname = primary
      url.port = ''
      return Response.redirect(url.href, 308)
    }
    const response = await env.ASSETS.fetch(request)
    if (response.status === 404 && request.headers.get('accept')?.includes('text/html')) {
      url.pathname = '/'
      return env.ASSETS.fetch(new Request(url, request))
    }
    return response
  },
}
