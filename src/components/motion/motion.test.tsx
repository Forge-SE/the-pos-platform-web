// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { MotionList } from "./motion-list"
import { MotionValue } from "./motion-value"

const played: Array<{ id?: string; frames: Array<Keyframe> }> = []
let reduced = false

beforeEach(() => {
  played.length = 0
  reduced = false
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query.includes("reduce"),
  }))
  HTMLElement.prototype.animate = function (this: HTMLElement, frames) {
    played.push({ id: this.dataset.motionId, frames: frames as Keyframe[] })
    return { cancel() {}, playState: "finished" } as unknown as Animation
  }
  // jsdom has no layout: stack the items 50px apart, in order.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const items = Array.from(document.querySelectorAll("[data-motion-id]"))
      const top = Math.max(0, items.indexOf(this)) * 50
      return new DOMRect(0, top, 100, 40)
    }
  )
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete (HTMLElement.prototype as { animate?: unknown }).animate
})

function List({ ids }: { ids: string[] }) {
  return (
    <MotionList>
      {ids.map((id) => (
        <li key={id} data-motion-id={id}>
          {id}
        </li>
      ))}
    </MotionList>
  )
}

it("glides items that moved and fades in the new one", () => {
  const { rerender } = render(<List ids={["a", "b"]} />)
  expect(played).toEqual([])
  rerender(<List ids={["new", "a", "b"]} />)
  expect(played.map(({ id }) => id)).toEqual(["new", "a", "b"])
  expect(played[0].frames[0]).toMatchObject({ opacity: 0 })
  expect(played[1].frames[0]).toEqual({ transform: "translate(0px, -50px)" })
})

it("closes the gap when an item is removed", () => {
  const { rerender } = render(<List ids={["a", "b"]} />)
  rerender(<List ids={["b"]} />)
  expect(played).toEqual([
    {
      id: "b",
      frames: [{ transform: "translate(0px, 50px)" }, { transform: "none" }],
    },
  ])
})

it("stays still when nothing moved or the whole list is replaced", () => {
  const { rerender } = render(<List ids={["a", "b"]} />)
  rerender(<List ids={["a", "b"]} />)
  rerender(<List ids={["c", "d"]} />)
  expect(played).toEqual([])
})

it("plays nothing for people who ask for less motion", () => {
  reduced = true
  const { rerender } = render(<List ids={["a", "b"]} />)
  rerender(<List ids={["new", "a", "b"]} />)
  expect(played).toEqual([])
})

it("bumps a value only once it changes", () => {
  const { rerender } = render(<MotionValue value={1} />)
  expect(screen.getByText("1").className).not.toContain("motion-bump")
  rerender(<MotionValue value={2} />)
  expect(screen.getByText("2").className).toContain("motion-bump")
})
