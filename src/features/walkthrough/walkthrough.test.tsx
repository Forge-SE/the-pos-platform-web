// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"

import { LanguageProvider } from "@/components/language-provider"
import type { AccessTokenProfile } from "@/lib/auth-token"
import { QUIET_CHECK_MS, Walkthrough } from "./walkthrough"
import { rememberWalkthrough, walkthroughSeen } from "./walkthrough-memory"

const has = () => true
const cashier: AccessTokenProfile = {
  sub: "ama",
  restaurantId: "restaurant",
  name: "Ama",
  role: "CASHIER",
}

let compact = false
beforeEach(() => {
  vi.useFakeTimers()
  compact = false
  window.localStorage.clear()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: compact,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  )
})
afterEach(() => {
  cleanup()
  document.body.innerHTML = ""
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function tour(props: Partial<Parameters<typeof Walkthrough>[0]> = {}) {
  return (
    <LanguageProvider>
      <Walkthrough
        profile={cashier}
        has={has}
        ready
        blocked={false}
        replay={0}
        {...props}
      />
    </LanguageProvider>
  )
}
const wait = () => act(() => vi.advanceTimersByTimeAsync(QUIET_CHECK_MS))
const card = () => screen.queryByRole("dialog")
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }))

/** Something on the page outside the tour. */
function add(html: string) {
  const holder = document.createElement("div")
  holder.innerHTML = html
  document.body.append(holder)
  return holder
}
function navItem(to: string, visible = true) {
  const item = add(`<a data-nav="${to}">Item</a>`).firstElementChild!
  item.getClientRects = () => (visible ? [{}] : []) as unknown as DOMRectList
  item.getBoundingClientRect = () => new DOMRect(10, 200, 180, 40)
  return item
}

describe("walkthrough", () => {
  it("opens the first time, takes the focus and walks to the end", async () => {
    render(tour())
    expect(card()).toBeNull()
    await wait()
    expect(document.activeElement).toBe(card())
    expect(screen.getByText("Welcome to Ovaal")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull()

    press("Next")
    expect(screen.getByText("Open the shift")).toBeTruthy()
    screen.getByRole("button", { name: "Back" }).focus()
    press("Back")
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Next" })
    )
    for (
      let left = 20;
      left && screen.queryByRole("button", { name: "Next" });
      left--
    )
      press("Next")
    expect(screen.getByText("Make it yours")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull()
    expect(walkthroughSeen("ama")).toBe(false)
    press("Done")
    expect(card()).toBeNull()
    expect(walkthroughSeen("ama")).toBe(true)
  })

  it.each(["button", "Escape"])("remembers a skip with %s", async (how) => {
    const view = render(tour())
    await wait()
    if (how === "button") press("Skip")
    else fireEvent.keyDown(document.body, { key: "Escape" })
    expect(card()).toBeNull()
    view.unmount()
    render(tour())
    await wait()
    expect(card()).toBeNull()
  })

  it("starts each step at its top, however far the last was scrolled", async () => {
    render(tour())
    await wait()
    press("Next")
    const content = card()!.querySelector("[aria-live]")!
    content.scrollTop = 80
    press("Next")
    expect(content.scrollTop).toBe(0)
  })

  it("remembers each person apart on a shared till", async () => {
    rememberWalkthrough("ama")
    render(tour({ profile: { ...cashier, sub: "kofi" } }))
    await wait()
    expect(card()).toBeTruthy()
  })

  it("opens again on request and gives the focus back", async () => {
    rememberWalkthrough("ama")
    const trigger = add("<button>Menu</button>")
      .firstElementChild as HTMLElement
    const view = render(tour())
    await wait()
    expect(card()).toBeNull()
    trigger.focus()
    view.rerender(tour({ replay: 1 }))
    expect(document.activeElement).toBe(card())
    press("Skip")
    expect(document.activeElement).toBe(trigger)
    view.rerender(tour({ replay: 2 }))
    expect(card()).toBeTruthy()
  })

  it.each([
    '<div role="dialog">Take payment</div>',
    "<section data-urgent>Delivery order</section>",
  ])("waits for %s, then steps aside for the next one", async (html) => {
    const first = add(html)
    render(tour())
    await wait()
    expect(screen.queryByText("Welcome to Ovaal")).toBeNull()
    first.remove()
    await wait()
    press("Next")

    let second!: HTMLElement
    await act(async () => void (second = add(html)))
    expect(screen.queryByText("Open the shift")).toBeNull()
    // Escape belongs to the dialog while it is open.
    fireEvent.keyDown(document.body, { key: "Escape" })
    const field = add("<input>").firstElementChild as HTMLElement
    field.focus()
    await act(async () => second.remove())
    expect(screen.getByText("Open the shift")).toBeTruthy()
    expect(document.activeElement).toBe(field)
  })

  it("waits while someone is typing, in fullscreen, or without the plan", async () => {
    const field = add("<input>").firstElementChild as HTMLElement
    field.focus()
    const view = render(tour())
    await wait()
    expect(card()).toBeNull()
    field.blur()
    view.rerender(tour({ blocked: true }))
    await wait()
    expect(card()).toBeNull()
    view.rerender(tour({ ready: false }))
    await wait()
    expect(card()).toBeNull()
    view.rerender(tour())
    await wait()
    expect(card()).toBeTruthy()
  })

  it("points at the navigation item when it is on screen", async () => {
    navItem("/shift")
    navItem("/orders", false)
    render(tour())
    await wait()
    expect(screen.queryByTestId("walkthrough-highlight")).toBeNull()
    press("Next")
    expect(screen.getByTestId("walkthrough-highlight").style.top).toBe("200px")
    expect(card()!.style.left).toBe("206px")
    press("Next")
    expect(screen.getByText("Take an order")).toBeTruthy()
    expect(screen.queryByTestId("walkthrough-highlight")).toBeNull()
    expect(card()!.style.left).toBe("")
  })

  it("says what is under More on a phone", async () => {
    compact = true
    render(tour())
    await wait()
    press("Next")
    expect(screen.getByText("You’ll find it under More.")).toBeTruthy()
    press("Next")
    expect(screen.getByText("Take an order")).toBeTruthy()
    expect(screen.queryByText("You’ll find it under More.")).toBeNull()
  })

  it("speaks French", async () => {
    window.localStorage.setItem("pos.language", "fr")
    render(tour())
    await wait()
    expect(screen.getByText("Bienvenue sur Ovaal")).toBeTruthy()
    press("Suivant")
    expect(screen.getByText("Ouvrir le service")).toBeTruthy()
  })

  it("never opens by itself when the browser blocks storage", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    const view = render(tour())
    await wait()
    expect(card()).toBeNull()
    view.rerender(tour({ replay: 1 }))
    press("Skip")
    expect(card()).toBeNull()
  })
})
