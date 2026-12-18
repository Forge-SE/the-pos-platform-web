import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { staticMiddleware } from "srvx/static"
import { securityHeadersMiddleware } from "./security-headers.mjs"

const indexHtml = new URL("./dist/index.html", import.meta.url)

// PostHog is reached through /ingest on this origin so ad blockers do not
// drop product analytics. Keep the hosts in step with vercel.json.
const POSTHOG_API = "https://us.i.posthog.com"
const POSTHOG_ASSETS = "https://us-assets.i.posthog.com"

async function proxyToPosthog(request, url) {
  const path = url.pathname.replace(/^\/ingest/, "")
  const origin = path.startsWith("/static/") ? POSTHOG_ASSETS : POSTHOG_API
  const headers = new Headers(request.headers)
  headers.delete("host")
  headers.delete("cookie")
  const hasBody = request.method !== "GET" && request.method !== "HEAD"
  const response = await fetch(origin + path + url.search, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    duplex: hasBody ? "half" : undefined,
  })
  const responseHeaders = new Headers(response.headers)
  // fetch already decoded the body, so the original encoding no longer applies.
  responseHeaders.delete("content-encoding")
  responseHeaders.delete("content-length")
  return new Response(response.body, {
    status: response.status,
    headers: responseHeaders,
  })
}

export default {
  // The security headers wrap the static files too, which is why this entry
  // serves dist/ itself instead of srvx's --static flag (that runs before any
  // middleware exported here). Keep the headers in step with vercel.json.
  middleware: [
    securityHeadersMiddleware(),
    staticMiddleware({
      dir: fileURLToPath(new URL("./dist", import.meta.url)),
    }),
  ],
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname.startsWith("/ingest/")) {
      try {
        return await proxyToPosthog(request, url)
      } catch {
        return new Response(null, { status: 502 })
      }
    }
    return new Response(await readFile(indexHtml), {
      headers: { "content-type": "text/html; charset=utf-8" },
    })
  },
}
