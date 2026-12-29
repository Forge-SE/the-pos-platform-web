export interface ActiveOrder {
  id: string
  ticketNumber: string
  status: "NEW" | "PREPARING" | "READY" | "COMPLETED" | "CANCELLED"
  diningType: "DINE_IN" | "TAKEAWAY" | "DELIVERY"
  notes: string | null
  tip: number
  total: number
  createdAt: string
  updatedAt: string
  payment: {
    method:
      | "CASH"
      | "MOMO"
      | "MOMO_MANUAL"
      | "TRANSFER"
      | "PLATFORM"
      | "CARD"
      | "ROOM"
  } | null
  items: Array<{
    id: string
    name: string
    quantity: number
    notes: string | null
    modifiers: Array<{ id: string; name: string }>
  }>
}

export interface SalesData {
  salesToday: {
    totalSales: number
    orderCount: number
    paymentBreakdown: Array<{
      method: "CASH" | "MOMO" | "MOMO_MANUAL" | "TRANSFER" | "CARD"
      amount: number
    }>
  }
}

const currency = new Intl.NumberFormat("en-GH", {
  style: "currency",
  currency: "GHS",
  currencyDisplay: "code",
  minimumFractionDigits: 2,
})

export function formatMoney(value: number) {
  return currency.format(value / 100)
}

export const paymentLabels: Record<
  NonNullable<ActiveOrder["payment"]>["method"],
  string
> = {
  CASH: "Cash",
  MOMO: "Mobile money",
  MOMO_MANUAL: "MoMo to our number",
  TRANSFER: "Transfer",
  PLATFORM: "Delivery app",
  CARD: "Card",
  ROOM: "Charged to room",
}

export function elapsedLabel(createdAt: string, language: "en" | "fr") {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000)
  )
  const fr = language === "fr"
  if (minutes < 1) return fr ? "À l’instant" : "Just now"
  if (minutes < 60) {
    if (fr) return `Il y a ${minutes} min`
    return minutes === 1 ? "1 min ago" : `${minutes} min ago`
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const rest = minutes % 60
    const span = rest ? `${hours} h ${rest} min` : `${hours} h`
    return fr ? `Il y a ${span}` : `${span} ago`
  }
  const days = Math.floor(hours / 24)
  if (days < 7) {
    if (fr) return days === 1 ? "Hier" : `Il y a ${days} jours`
    return days === 1 ? "Yesterday" : `${days} days ago`
  }
  // Older than a week: a date reads better than a count.
  return new Intl.DateTimeFormat(fr ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "short",
  }).format(new Date(createdAt))
}

export function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}
