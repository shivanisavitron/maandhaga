// Cloudflare Worker: serves the built SPA (static assets) and forwards API traffic to the backend.
// The browser only ever talks to this Worker's origin, so there is no CORS and cookies stay first-party.
const PROXIED = /^\/(api|media|placeholders)(\/|$)/

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (PROXIED.test(url.pathname)) {
      const origin = new URL(env.API_ORIGIN)
      const target = new URL(url.pathname + url.search, origin)
      const headers = new Headers(request.headers)
      headers.set('X-Forwarded-Host', url.host)
      headers.set('X-Forwarded-Proto', url.protocol.replace(':', ''))
      return fetch(new Request(target, { method: request.method, headers, body: request.body, redirect: 'manual' }))
    }
    // Everything else: static files, with index.html fallback for client-side routes (see wrangler.jsonc).
    return env.ASSETS.fetch(request)
  },
}
