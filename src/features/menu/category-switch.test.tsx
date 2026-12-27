// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"

import { isOff, nextAt } from "./category-pause"
import { CategorySwitch } from "./category-switch"

const mutate = vi.hoisted(() => vi.fn())
vi.mock("@apollo/client/react", () => ({
  useMutation: () => [mutate, { loading: false }],
}))
vi.mock("@/components/ui/toaster", () => ({ toast: vi.fn() }))

const mains = { id: "mains", name: "Mains", sortOrder: 0 }

describe("category pause", () => {
  it("ends by itself once its time passes", () => {
    const now = Date.parse("2026-12-27T12:00:00Z")
    expect(isOff(undefined, now)).toBe(false)
    expect(isOff({ off: true, offUntil: null }, now)).toBe(true)
    expect(isOff({ off: true, offUntil: "2026-12-27T13:00:00Z" }, now)).toBe(
      true
    )
    expect(isOff({ off: true, offUntil: "2026-12-27T11:59:00Z" }, now)).toBe(
      false
    )
  })

  it("takes a time that has passed today to mean tomorrow", () => {
    const now = new Date(2026, 11, 27, 18, 0)
    expect(nextAt("19:30", now)).toEqual(new Date(2026, 11, 27, 19, 30))
    expect(nextAt("17:00", now)).toEqual(new Date(2026, 11, 28, 17, 0))
  })
})

describe("category switch", () => {
  beforeEach(() => mutate.mockReset().mockResolvedValue({}))
  afterEach(cleanup)

  it("asks how long for before turning a category off", async () => {
    render(<CategorySwitch category={mains} />)
    fireEvent.click(screen.getByRole("switch", { name: "Mains on sale" }))
    expect(mutate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("radio", { name: "For 1 hour" }))
    const before = Date.now()
    fireEvent.click(screen.getByRole("button", { name: "Turn off" }))
    await waitFor(() => expect(mutate).toHaveBeenCalledOnce())
    const { variables } = mutate.mock.calls[0][0]
    expect(variables).toMatchObject({ categoryId: "mains", off: true })
    const minutes = (Date.parse(variables.until) - before) / 60_000
    expect(Math.round(minutes)).toBe(60)
  })

  it("turns it back on at once", () => {
    render(<CategorySwitch category={{ ...mains, off: true }} />)
    fireEvent.click(screen.getByRole("switch", { name: "Mains on sale" }))
    expect(mutate).toHaveBeenCalledWith({
      variables: { categoryId: "mains", off: false, until: null },
    })
  })
})
