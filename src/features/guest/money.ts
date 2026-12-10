/** Formats pesewas (or the currency's minor unit) for guests, e.g. "GHS 24.00". */
export function formatMoney(minor: number, currency = "GHS"): string {
  const major = minor / 100
  try {
    return new Intl.NumberFormat("en-GH", {
      style: "currency",
      currency,
      currencyDisplay: "code",
      minimumFractionDigits: 2,
    })
      .format(major)
      .replace(/\u00a0/g, " ")
  } catch {
    return `${currency} ${major.toFixed(2)}`
  }
}

/** Parses what a guest types for cash ("100", "100.50") into pesewas. */
export function parseCashAmount(value: string): number | null {
  const cleaned = value.replace(/[^\d.]/g, "")
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null
  const minor = Math.round(Number(cleaned) * 100)
  return minor > 0 ? minor : null
}

/** Ghana notes a guest is likely to hand over that cover the amount due. */
export function suggestedNotes(amountDue: number): number[] {
  const notes = [500, 1000, 2000, 5000, 10000, 20000]
  const exact = Math.ceil(amountDue / 100) * 100
  const options = new Set<number>([exact])
  for (const note of notes) {
    const rounded = Math.ceil(amountDue / note) * note
    if (rounded >= amountDue) options.add(rounded)
  }
  return [...options].sort((a, b) => a - b).slice(0, 4)
}
