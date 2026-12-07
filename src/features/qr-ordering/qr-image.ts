import QRCode from "qrcode"

/** A PNG data URL of the QR code for `url`, sized for print. */
export function qrDataUrl(url: string, width = 640) {
  return QRCode.toDataURL(url, {
    width,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  })
}

export function qrFileName(restaurant: string, label: string) {
  const slug = `${restaurant} ${label}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return `${slug || "qr-code"}.png`
}

export async function downloadQr(url: string, fileName: string) {
  const link = document.createElement("a")
  link.href = await qrDataUrl(url)
  link.download = fileName
  link.click()
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export interface PrintableCode {
  label: string
  url: string
  caption: string
}

/** The HTML of a print sheet: one card per code, four to an A4 page. */
export async function printSheetHtml(
  restaurant: string,
  codes: PrintableCode[]
) {
  const cards = await Promise.all(
    codes.map(
      async (code) => `
      <figure>
        <img src="${await qrDataUrl(code.url)}" alt="" />
        <figcaption>
          <strong>${escapeHtml(code.label)}</strong>
          <span>${escapeHtml(code.caption)}</span>
          <small>${escapeHtml(restaurant)}</small>
        </figcaption>
      </figure>`
    )
  )
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>${escapeHtml(restaurant)} QR codes</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, sans-serif; color: #111; }
  main { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; }
  figure { margin: 0; break-inside: avoid; border: 1px dashed #bbb; border-radius: 4mm;
    padding: 8mm; display: flex; flex-direction: column; align-items: center; text-align: center; }
  img { width: 62mm; height: 62mm; }
  figcaption { display: grid; gap: 1.5mm; margin-top: 4mm; }
  strong { font-size: 18pt; }
  span { font-size: 11pt; }
  small { font-size: 9pt; color: #666; }
</style></head>
<body><main>${cards.join("")}</main></body></html>`
}

/** Prints the codes from a hidden frame, so no pop-up window is needed. */
export async function printQrCodes(restaurant: string, codes: PrintableCode[]) {
  const html = await printSheetHtml(restaurant, codes)
  const frame = document.createElement("iframe")
  frame.setAttribute("aria-hidden", "true")
  frame.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden"
  document.body.append(frame)
  const remove = () => setTimeout(() => frame.remove(), 1000)
  frame.onload = () => {
    const view = frame.contentWindow
    if (!view) return remove()
    view.addEventListener("afterprint", remove, { once: true })
    view.focus()
    view.print()
  }
  frame.srcdoc = html
}
