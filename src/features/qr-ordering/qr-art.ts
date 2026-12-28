import QRCode from "qrcode"

/** The colours of the Ovaal mark. The code is dark on white so any camera reads it. */
const GREEN = "#173f35"
const LIME = "#b9e769"

const MARGIN = 2
const EYE = 7

/** The Ovaal ring in its lime tile, drawn in a square of this size. */
function mark(x: number, y: number, size: number) {
  const center = size / 2
  const at = (value: number) => +(value * size).toFixed(3)
  return `<g transform="translate(${+x.toFixed(3)} ${+y.toFixed(3)})">
<rect width="${size}" height="${size}" rx="${at(0.26)}" fill="${LIME}"/>
<circle cx="${center}" cy="${center}" r="${at(0.25)}" fill="none" stroke="${GREEN}" stroke-width="${at(0.18)}"/>
<path d="M${center} ${center}V${at(0.12)}M${center} ${center}H${at(0.88)}" stroke="${LIME}" stroke-width="${at(0.035)}"/>
</g>`
}

/**
 * One of the three corners scanners look for first. The outer corners stay
 * square: rounding them, even slightly, made codes fail when small or tilted.
 */
function eye(x: number, y: number) {
  return `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" fill="none" stroke="${GREEN}" stroke-width="1"/>
<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.5" fill="${GREEN}"/>`
}

/**
 * A branded QR code as SVG markup. `box` places it inside another drawing;
 * without it the code is a picture of its own.
 */
export function qrSvg(
  url: string,
  box?: { x: number; y: number; size: number }
) {
  // "Q" still reads with a quarter of the code missing. The mark hides about 3%.
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "Q" })
  const count = modules.size
  // Odd, like every QR code's width, so the mark sits exactly in the middle.
  const hole = Math.floor((count * 0.17) / 2) * 2 + 1
  const holeStart = (count - hole) / 2
  const inHole = (row: number, column: number) =>
    row >= holeStart &&
    row < holeStart + hole &&
    column >= holeStart &&
    column < holeStart + hole
  const inEye = (row: number, column: number) =>
    (row < EYE && (column < EYE || column >= count - EYE)) ||
    (row >= count - EYE && column < EYE)
  const dark = (row: number, column: number) =>
    row >= 0 &&
    column >= 0 &&
    row < count &&
    column < count &&
    !inHole(row, column) &&
    !inEye(row, column) &&
    Boolean(modules.get(row, column))

  let path = ""
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (!dark(row, column)) continue
      const up = dark(row - 1, column)
      const down = dark(row + 1, column)
      const left = dark(row, column - 1)
      const right = dark(row, column + 1)
      // Only outer corners are rounded, so neighbours join into one shape.
      const r = 0.45
      const round = (cut: number, dx: number, dy: number) =>
        cut ? `a${r} ${r} 0 0 1 ${dx} ${dy}` : ""
      const cut = (joined: boolean) => (joined ? 0 : r)
      const [tl, tr, br, bl] = [
        cut(up || left),
        cut(up || right),
        cut(down || right),
        cut(down || left),
      ]
      path +=
        `M${column + tl} ${row}H${column + 1 - tr}${round(tr, r, r)}` +
        `V${row + 1 - br}${round(br, -r, r)}` +
        `H${column + bl}${round(bl, -r, -r)}` +
        `V${row + tl}${round(tl, r, -r)}z`
    }
  }

  const full = count + MARGIN * 2
  const place = box
    ? ` x="${box.x}" y="${box.y}" width="${box.size}" height="${box.size}"`
    : ` width="1024" height="1024"`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-MARGIN} ${-MARGIN} ${full} ${full}"${place}>
<rect x="${-MARGIN}" y="${-MARGIN}" width="${full}" height="${full}" fill="#fff"/>
<path d="${path}" fill="${GREEN}"/>
${eye(0, 0)}${eye(count - EYE, 0)}${eye(0, count - EYE)}
${mark(holeStart + 0.4, holeStart + 0.4, hole - 0.8)}
</svg>`
}

export function svgDataUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export interface PrintableCode {
  label: string
  url: string
  /** What scanning it does, such as "Scan to order & pay". */
  caption: string
  /** The stand also has an NFC tag. */
  tap?: boolean
}

export const CARD = { width: 880, height: 1240 }
export const CARD_FONT = "Tomato Grotesk"

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/** One line centred on `middle`, made smaller until it fits. SVG text does not wrap. */
function line(
  text: string,
  middle: number,
  size: number,
  weight: number,
  width: number
) {
  const letters = Array.from(text.trim())
  const shown =
    letters.length > 44 ? `${letters.slice(0, 43).join("")}…` : text.trim()
  // Capitals in this typeface are about 0.68 of its size wide, the rest 0.56.
  const wide = Array.from(shown).reduce(
    (sum, letter) => sum + (/[a-z0-9 .,'’&-]/.test(letter) ? 0.56 : 0.72),
    0
  )
  const fitted = Math.min(size, width / Math.max(wide, 1))
  return `<text x="${CARD.width / 2}" y="${(middle + fitted * 0.35).toFixed(1)}" font-size="${fitted.toFixed(1)}" font-weight="${weight}" text-anchor="middle" letter-spacing="-0.02em">${escapeHtml(shown)}</text>`
}

/** The card a restaurant prints and puts on a table or its counter. */
export function qrCardSvg(restaurant: string, code: PrintableCode, style = "") {
  const { width, height } = CARD
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="'${CARD_FONT}', Arial, sans-serif" fill="${GREEN}">
${style && `<style>${style}</style>`}
<rect width="${width}" height="${height}" rx="56" fill="${LIME}"/>
${line(restaurant, 82, 40, 500, 760)}
${line(code.caption, 162, 74, 600, 780)}
<rect x="110" y="238" width="660" height="660" rx="48" fill="#fff"/>
${qrSvg(code.url, { x: 134, y: 262, size: 612 })}
${line(code.tap ? "Hold your phone here, or point its camera at the code" : "Point your phone’s camera at the code", 951, 32, 400, 760)}
<rect x="110" y="1000" width="660" height="124" rx="62" fill="${GREEN}"/>
<g fill="#fff">${line(code.label, 1062, 66, 600, 580)}</g>
<g transform="translate(322 1158)">${mark(0, 0, 44)}<text x="58" y="31" font-size="27" font-weight="500">Powered by Ovaal</text></g>
</svg>`
}
