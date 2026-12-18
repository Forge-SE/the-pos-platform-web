import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"
import {
  SECURITY_HEADERS,
  securityHeadersMiddleware,
} from "../security-headers.mjs"

const root = new URL("../", import.meta.url)

/**
 * OVA-29: the web app's security headers are defined once
 * (security-headers.mjs) and served by Vercel (vercel.json) and the Docker
 * image (server.mjs). These checks keep the copies identical and the
 * content policy in step with index.html.
 */
describe("web security headers (OVA-29)", () => {
  it("vercel.json sends exactly the shared headers on every path", async () => {
    const config = JSON.parse(
      await readFile(new URL("vercel.json", root), "utf8")
    ) as {
      headers: { source: string; headers: { key: string; value: string }[] }[]
    }
    const all = config.headers.find((rule) => rule.source === "/(.*)")
    expect(all).toBeDefined()
    expect(
      Object.fromEntries(all!.headers.map(({ key, value }) => [key, value]))
    ).toEqual(SECURITY_HEADERS)
  })

  it("allows the inline theme script in index.html by its hash, and nothing else inline", async () => {
    const html = await readFile(new URL("index.html", root), "utf8")
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
      (match) => match[1]
    )
    expect(inline).toHaveLength(1)
    const hash = createHash("sha256").update(inline[0]).digest("base64")
    const policy = SECURITY_HEADERS["Content-Security-Policy"]
    expect(policy).toContain(`'sha256-${hash}'`)
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/)
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-eval'/)
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).toContain("object-src 'none'")
  })

  it("adds the headers to responses, including ones with read-only headers", async () => {
    const middleware = securityHeadersMiddleware()
    const proxied = await fetch("data:text/plain,hello")
    const response = await middleware(
      new Request("https://pos.test/"),
      () => proxied
    )
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(response.headers.get(name), name).toBe(value)
    }
    expect(await response.text()).toBe("hello")
  })

  it("server.mjs puts the headers middleware before the static files", async () => {
    const { default: entry } = await import("../server.mjs")
    // srvx runs middleware in order: the headers must come first so they wrap
    // the static file responses as well as the app shell.
    expect(entry.middleware).toHaveLength(2)
    const [headers] = entry.middleware as ((
      request: Request,
      next: () => Promise<Response>
    ) => Promise<Response>)[]
    const response = await headers(
      new Request("https://pos.test/assets/app.js"),
      async () =>
        new Response("console.log(1)", {
          headers: { "content-type": "text/javascript" },
        })
    )
    expect(response.headers.get("content-security-policy")).toBe(
      SECURITY_HEADERS["Content-Security-Policy"]
    )
    expect(response.headers.get("content-type")).toBe("text/javascript")
  })
})
