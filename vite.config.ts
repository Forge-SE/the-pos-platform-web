import { defineConfig } from "vite"
import type { Plugin } from "vite"
import { devtools } from "@tanstack/devtools-vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { VitePWA } from "vite-plugin-pwa"
import posthogSourcemaps from "@posthog/rollup-plugin"
import packageJson from "./package.json" with { type: "json" }

// Source maps go to PostHog error tracking so browser stack traces show our
// code, not minified bundles. This needs a personal API key with the
// error_tracking:write scope at build time (never a VITE_ variable, so it is
// not exposed to the browser). Without one, builds skip the upload and emit
// no source maps. The maps are deleted after upload, so they are never served.
const posthogPersonalApiKey = process.env.POSTHOG_PERSONAL_API_KEY
const releaseCommit = (
  process.env.VERCEL_GIT_COMMIT_SHA ??
  process.env.RAILWAY_GIT_COMMIT_SHA ??
  process.env.GITHUB_SHA
)?.slice(0, 7)

/**
 * A PostHog outage must not block a deploy. Any failure in the source map
 * plugin is logged and the build carries on without maps for that release;
 * errors still arrive in PostHog, only with minified stack traces.
 */
function nonFatal(plugin: Plugin): Plugin {
  const wrapped: Record<string, unknown> = { ...plugin }
  let warned = false
  for (const [name, hook] of Object.entries(plugin)) {
    const handler: unknown =
      typeof hook === "function"
        ? hook
        : hook && typeof hook === "object" && "handler" in hook
          ? hook.handler
          : null
    if (typeof handler !== "function") continue
    const safe = async function (this: unknown, ...args: unknown[]) {
      try {
        return await (handler as (...a: unknown[]) => unknown).apply(this, args)
      } catch (error) {
        if (!warned) {
          warned = true
          console.warn(
            `
[posthog] source map upload skipped: ${(error as Error).message}
`
          )
        }
        return null
      }
    }
    wrapped[name] =
      typeof hook === "function" ? safe : { ...(hook as object), handler: safe }
  }
  return wrapped as unknown as Plugin
}

const config = defineConfig({
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
  build: { sourcemap: posthogPersonalApiKey ? "hidden" : false },
  resolve: { tsconfigPaths: true },
  server: {
    proxy: {
      "/graphql": {
        target: "http://localhost:4000",
        changeOrigin: true,
        ws: true,
      },
      "/guest/graphql": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
      "/voice": { target: "http://localhost:4000", changeOrigin: true },
      // PostHog, served from our own origin so ad blockers do not drop it.
      "/ingest/static": {
        target: "https://us-assets.i.posthog.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ingest/, ""),
      },
      "/ingest": {
        target: "https://us.i.posthog.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ingest/, ""),
      },
    },
  },
  plugins: [
    !!posthogPersonalApiKey &&
      nonFatal(
        posthogSourcemaps({
          personalApiKey: posthogPersonalApiKey,
          projectId: process.env.POSTHOG_PROJECT_ID ?? "792663",
          host: process.env.POSTHOG_API_HOST ?? "https://us.posthog.com",
          sourcemaps: {
            enabled: true,
            releaseName: "pos-platform-web",
            releaseVersion: releaseCommit
              ? `${packageJson.version}+${releaseCommit}`
              : packageJson.version,
            deleteAfterUpload: true,
          },
        }) as Plugin
      ),
    devtools(),
    tailwindcss(),
    viteReact(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "universfield-digital-alarm-clock-151927.mp3",
        "favicon.ico",
        "apple-touch-icon.png",
        "pwa-192x192.png",
        "pwa-512x512.png",
      ],
      manifest: {
        name: "Ovaal POS",
        short_name: "Ovaal",
        description: "Run orders, payments, shifts, and restaurant operations.",
        theme_color: "#b9e769",
        background_color: "#f7f9f2",
        display: "standalone",
        orientation: "any",
        scope: "/",
        start_url: "/",
        categories: ["business", "productivity"],
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        shortcuts: [
          {
            name: "Orders",
            short_name: "Orders",
            url: "/orders",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }],
          },
          {
            name: "Overview",
            short_name: "Overview",
            url: "/overview",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }],
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        // Pages are fetched network-first (below), so a deploy shows up on the
        // next load instead of after the cached copy has been served once more.
        navigateFallback: null,
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // The ops console is for platform staff, not restaurant devices, so its
        // chunks are cached on first use (below) instead of downloaded by every
        // till. The login photo is left to the normal HTTP cache.
        globIgnores: [
          "**/auth*.jpg",
          "**/auth-*.webp",
          "**/assets/Ops*.js",
          "**/assets/ops-*.js",
        ],
        runtimeCaching: [
          {
            // Every page is the same single-page shell. Try the network first so
            // guests and staff get the latest build straight away; fall back to
            // the last shell seen (or the precached one) when offline or when
            // the network takes too long.
            urlPattern: ({ request, url }) =>
              request.mode === "navigate" &&
              !url.pathname.startsWith("/ingest/"),
            handler: "NetworkFirst",
            options: {
              cacheName: "app-shell",
              networkTimeoutSeconds: 4,
              plugins: [
                {
                  // One cache entry for every route: the shell is the same.
                  cacheKeyWillBeUsed: async () => "/app-shell",
                },
                {
                  handlerDidError: async () =>
                    (await caches.match("/index.html", {
                      ignoreSearch: true,
                    })) ?? Response.error(),
                },
              ],
            },
          },
          {
            // Hashed build files never change, so cache them forever once seen.
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith("/assets/"),
            handler: "CacheFirst",
            options: {
              cacheName: "assets-on-demand",
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 60 },
            },
          },
        ],
      },
    }),
  ],
})

export default config
