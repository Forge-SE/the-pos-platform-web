// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { WaitLine } from "./wait-line"

afterEach(cleanup)

it("names each place, or none when everything is made together", () => {
  const { container, rerender } = render(
    <WaitLine
      waits={[
        { name: "Drinks", minutes: 5 },
        { name: "Food", minutes: 25 },
      ]}
    />
  )
  expect(container.textContent).toBe("Drinks about 5 min · Food about 25 min")
  rerender(<WaitLine waits={[{ name: null, minutes: 15 }]} />)
  expect(container.textContent).toBe("Orders take about 15 min")
  rerender(<WaitLine waits={[]} />)
  expect(container.textContent).toBe("")
})
