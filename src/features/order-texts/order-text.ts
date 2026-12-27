/** The longest message the API accepts. */
export const MAX_ORDER_TEXT = 160

/** Letters every phone can show without switching to a costlier format. */
const PLAIN =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
/** Also plain, but each takes two places. */
const PLAIN_DOUBLE = "^{}\\[~]|€"

/** What a customer called Ama would receive, worked out the way the API does. */
export function previewOrderText(message: string, restaurantName: string) {
  const text = message
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\{\s*name\s*\}/gi, "Ama")
    .replace(/\{\s*order\s*\}/gi, "T0042")
  return text.toLowerCase().includes(restaurantName.toLowerCase())
    ? text
    : `${restaurantName}: ${text}`
}

/** How many texts a message is billed as, and whether special letters raised it. */
export function countTexts(text: string) {
  const letters = Array.from(text)
  const special = letters.some(
    (letter) => !PLAIN.includes(letter) && !PLAIN_DOUBLE.includes(letter)
  )
  const length = special
    ? text.length
    : letters.reduce(
        (total, letter) => total + (PLAIN_DOUBLE.includes(letter) ? 2 : 1),
        0
      )
  const [single, joined] = special ? [70, 67] : [160, 153]
  return {
    texts: length <= single ? 1 : Math.ceil(length / joined),
    special,
  }
}
