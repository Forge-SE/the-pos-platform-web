// Security headers for every response of the web app (OVA-29).
//
// Vercel reads them from vercel.json and the Docker image (server.mjs) from
// here. security-headers.test.ts fails if the two drift apart, or if the
// inline theme script in index.html changes without its hash below.
//
// Why each source is allowed:
// - script-src: our bundle, plus the one inline script in index.html that
//   applies the saved theme before first paint (pinned by its hash).
//   PostHog loads its scripts through /ingest on this origin.
// - style-src 'unsafe-inline': React and Radix set inline style attributes.
// - connect-src / img-src / media-src https: the API, its websocket, image
//   storage and Cloudinary uploads differ per environment (staging, prod), so
//   any HTTPS origin is allowed; plain http and inline scripts never are.
// - form-action: guests and owners leave for Paystack checkout.
// - frame-ancestors 'none': nobody may frame the till (clickjacking).
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'sha256-ZLcEgRB3gIUrheb+KQf0LbUfvvnLHLN70I51DiTbDdk='",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https: wss:",
  "media-src 'self' blob: https:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.paystack.com",
].join("; ")

export const SECURITY_HEADERS = {
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // The voice clone recorder needs the microphone; the till needs nothing else.
  "Permissions-Policy":
    "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
}

/** srvx middleware: adds the headers to every response, static files included. */
export function securityHeadersMiddleware() {
  return async (_request, next) => {
    const response = await next()
    // Copy rather than mutate: proxied and static responses may have
    // read-only headers.
    const headers = new Headers(response.headers)
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(name, value)
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  }
}
