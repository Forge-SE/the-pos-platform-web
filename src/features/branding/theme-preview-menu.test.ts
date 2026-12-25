import { existsSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { SAMPLE_COVER, SAMPLE_MENU, previewMenu } from "./theme-preview-menu"

describe("theme preview menu (OVA-87)", () => {
  it("has a photo file for every sample dish", () => {
    for (const url of [
      SAMPLE_COVER,
      ...SAMPLE_MENU.items.map((i) => i.imageUrl),
    ])
      expect(existsSync(`public${url}`), String(url)).toBe(true)
  })

  it("uses the restaurant's own dishes once four have photos", () => {
    const own = (photos: number) => ({
      ...SAMPLE_MENU,
      items: SAMPLE_MENU.items.map((entry, index) => ({
        ...entry,
        name: `Own ${entry.name}`,
        imageUrl: index < photos ? "https://example.com/a.webp" : null,
      })),
    })
    expect(previewMenu(undefined).sample).toBe(true)
    expect(previewMenu(own(3)).sample).toBe(true)
    const { sample, categories } = previewMenu(own(4))
    expect(sample).toBe(false)
    expect(categories.flatMap(({ items }) => items)).toHaveLength(4)
    expect(categories.every(({ items }) => items.length > 0)).toBe(true)
  })
})
