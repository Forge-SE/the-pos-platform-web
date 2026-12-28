import { describe, expect, it } from "vitest"

import { qrCardSvg, qrSvg } from "./qr-art"

const url = "https://app.ovaal.xyz/r/mamas-kitchen?t=2lHayQpSD3FHwybt4lkJBm"
const card = (label: string, caption = "Scan to order & pay") =>
  qrCardSvg("Mama's <Kitchen>", { label, url, caption })
const sizeOf = (svg: string, text: string) =>
  Number(svg.match(new RegExp(`font-size="([\\d.]+)"[^>]*>${text}<`))?.[1])

describe("the Ovaal QR code", () => {
  it("draws a different code for a different link", () => {
    expect(qrSvg(url)).toBe(qrSvg(url))
    expect(qrSvg(url)).not.toBe(qrSvg(`${url}x`))
  })

  it("keeps the outer corners of the eyes square, or phones can't find them", () => {
    const eyes = qrSvg(url).match(/<rect[^>]*width="6"[^>]*>/g)
    expect(eyes).toHaveLength(3)
    for (const eye of eyes ?? []) expect(eye).not.toContain("rx=")
  })
})

describe("the printed card", () => {
  it("names the restaurant and table without letting them add markup", () => {
    const svg = card("Table <4>")
    expect(svg).toContain("Mama's &lt;Kitchen&gt;")
    expect(svg).toContain("Table &lt;4&gt;")
    expect(svg).toContain("Scan to order &amp; pay")
    expect(svg).toContain("Powered by Ovaal")
  })

  it("tells guests they can tap only when the stand has a tag", () => {
    const tap = qrCardSvg("Mama's", {
      label: "Table 4",
      url,
      caption: "Tap or scan to order & pay",
      tap: true,
    })
    expect(tap).toContain("Hold your phone here")
    expect(card("Table 4")).not.toContain("Hold your phone here")
  })

  it("shrinks a long name to fit, and cuts one that is far too long", () => {
    const long = "VIP Lounge Terrace Table 12"
    expect(sizeOf(card(long), long)).toBeLessThan(
      sizeOf(card("Table 4"), "Table 4")
    )
    expect(card("W".repeat(60))).toContain(`>${"W".repeat(43)}…<`)
  })
})
