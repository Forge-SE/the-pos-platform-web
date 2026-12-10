/** Words for the guest API's allergen and dietary codes. */
export function codeLabel(code: string): string {
  const special: Record<string, string> = {
    TREE_NUT: "Tree nuts",
    MILK: "Dairy",
  }
  if (special[code]) return special[code]
  const words = code.toLowerCase().replace(/_/g, " ")
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function formatPesewas(minor: number, currency = "GHS") {
  return `${currency} ${(minor / 100).toFixed(2)}`
}

export const REQUEST_LABEL = {
  CALL_WAITER: "Waiter called",
  REQUEST_BILL: "Bill requested",
  CASH_PAYMENT: "Paying cash",
} as const
