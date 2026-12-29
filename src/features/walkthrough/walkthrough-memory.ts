// One key per person: a till is shared by the whole team.
const KEY = "pos.walkthrough."

export function walkthroughSeen(userId: string): boolean {
  try {
    return window.localStorage.getItem(KEY + userId) !== null
  } catch {
    // Without storage it would open on every load, so leave it to the menu.
    return true
  }
}

export function rememberWalkthrough(userId: string) {
  try {
    window.localStorage.setItem(KEY + userId, "1")
  } catch {
    // Storage unavailable; it may open again the next time the app loads.
  }
}
