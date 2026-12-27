import {
  CARD,
  CARD_FONT,
  escapeHtml,
  qrCardSvg,
  qrSvg,
  svgDataUrl,
} from "./qr-art"
import type { PrintableCode } from "./qr-art"

export type { PrintableCode }

const FONTS = [
  { weight: 400, file: "/fonts/TomatoGrotesk-Regular.63ff49eb.otf" },
  { weight: 500, file: "/fonts/TomatoGrotesk-Medium.8b894f94.otf" },
  { weight: 600, file: "/fonts/TomatoGrotesk-SemiBold.1183d758.otf" },
]

/** The Ovaal QR code for `url`, as a picture that stays sharp at any size. */
export function qrDataUrl(url: string) {
  return Promise.resolve(svgDataUrl(qrSvg(url)))
}

export function qrFileName(restaurant: string, label: string) {
  const slug = `${restaurant} ${label}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return `${slug || "qr-code"}.png`
}

function fontFaces(source: (file: string) => string) {
  return FONTS.map(
    ({ weight, file }) =>
      `@font-face { font-family: "${CARD_FONT}"; font-weight: ${weight}; src: url("${source(file)}"); }`
  ).join("\n")
}

async function asDataUrl(file: string) {
  const response = await fetch(file)
  if (!response.ok) throw new Error("The font could not be loaded")
  const blob = await response.blob()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** A picture can't load files, so its fonts travel inside it. */
async function embeddedFonts() {
  try {
    const files = new Map(
      await Promise.all(
        FONTS.map(async ({ file }) => [file, await asDataUrl(file)] as const)
      )
    )
    return fontFaces((file) => files.get(file) ?? "")
  } catch {
    // The card still works in the phone's or computer's own typeface.
    return ""
  }
}

/** Saves the printed card as a picture, for a print shop or a menu. */
export async function downloadQrCard(restaurant: string, code: PrintableCode) {
  const image = new Image()
  image.src = svgDataUrl(qrCardSvg(restaurant, code, await embeddedFonts()))
  await image.decode()
  const canvas = document.createElement("canvas")
  canvas.width = CARD.width * 2
  canvas.height = CARD.height * 2
  const context = canvas.getContext("2d")
  if (!context) throw new Error("This browser can't make the picture")
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const link = document.createElement("a")
  link.href = canvas.toDataURL("image/png")
  link.download = qrFileName(restaurant, code.label)
  link.click()
}

/** The HTML of a print sheet: one card per code, four to an A4 page. */
export function printSheetHtml(restaurant: string, codes: PrintableCode[]) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>${escapeHtml(restaurant)} QR codes</title>
<style>
  ${fontFaces((file) => new URL(file, window.location.href).href)}
  @page { size: A4; margin: 10mm; }
  body { margin: 0; }
  main { display: grid; grid-template-columns: repeat(2, 90mm); gap: 8mm; justify-content: center; }
  figure { margin: 0; break-inside: avoid; }
  figure > svg { display: block; width: 90mm; height: auto; }
</style></head>
<body><main>${codes
    .map((code) => `<figure>${qrCardSvg(restaurant, code)}</figure>`)
    .join("")}</main></body></html>`
}

/** Prints the codes from a hidden frame, so no pop-up window is needed. */
export function printQrCodes(restaurant: string, codes: PrintableCode[]) {
  const frame = document.createElement("iframe")
  frame.setAttribute("aria-hidden", "true")
  frame.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden"
  const remove = () => setTimeout(() => frame.remove(), 1000)
  frame.onload = async () => {
    const view = frame.contentWindow
    if (!view) return remove()
    // Printing before the typeface arrives would use the wrong one.
    await Promise.race([
      view.document.fonts.ready.catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ])
    view.addEventListener("afterprint", remove, { once: true })
    view.focus()
    view.print()
  }
  frame.srcdoc = printSheetHtml(restaurant, codes)
  document.body.append(frame)
}
