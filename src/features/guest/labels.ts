/** Words for the API's allergen and dietary codes. */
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
  NEW: "Sent to the kitchen",
  PREPARING: "Being prepared",
  READY: "Ready",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
} as const
