/**
 * Loads fonts that are only being tried out. src/assets/local-fonts is ignored
 * by Git, so other computers and the live site use the next font in the stack.
 */
const files = import.meta.glob<string>("/src/assets/local-fonts/*.woff2", {
  eager: true,
  query: "?url",
  import: "default",
})

export function loadLocalFonts() {
  if (typeof FontFace === "undefined") return
  for (const [path, url] of Object.entries(files)) {
    const family = path
      .split("/")
      .pop()!
      .replace(".woff2", "")
      .replace("-", " ")
    const face = new FontFace(family, `url("${url}")`, {
      weight: "100 900",
      display: "swap",
    })
    document.fonts.add(face)
  }
}
