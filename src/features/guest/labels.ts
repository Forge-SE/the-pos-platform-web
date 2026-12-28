import { guestText } from "@/features/guest/guest-language"

/**
 * Words for the API's allergen and dietary codes. Every one has a fixed, reviewed
 * translation; they are never machine-translated.
 */
export function codeLabel(code: string): string {
  const special: Record<string, string> = {
    TREE_NUT: "Tree nuts",
    MILK: "Dairy",
    GLUTEN: "Gluten",
    SESAME: "Sesame",
    SHELLFISH: "Shellfish",
  }
  if (special[code]) return special[code]
  const words = code.toLowerCase().replace(/_/g, " ")
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export const ORDER_STATUS_LABEL = {
  NEW: guestText("Sent to the kitchen"),
  PREPARING: guestText("Being prepared"),
  READY: guestText("Ready"),
  COMPLETED: guestText("Completed"),
  CANCELLED: guestText("Cancelled"),
} as const

/** Beside every place a guest types a number: typing it is asking for the text. */
export const ORDER_TEXT_HINT = guestText(
  "We'll text you when your order is ready. The restaurant will keep your number."
)
