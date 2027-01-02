// Cloudflare Pages can inject its own beacon. Use the public snippet token only for manual setup.
export function analyticsHTML(html, token) {
  if (!token) return html
  if (!/^[a-f0-9]{32}$/i.test(token)) throw Error('Expected the public Cloudflare Web Analytics snippet token')
  const tag = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${token}","spa":false}'></script>`
  return html.replace('</body>', tag + '\n</body>')
}
