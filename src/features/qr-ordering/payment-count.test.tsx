// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { PaymentCount } from "./table-cards"

afterEach(cleanup)

it("tells staff how many payments a tab has had", () => {
  const { container, rerender } = render(<PaymentCount count={0} />)
  expect(container.textContent).toBe("")
  rerender(<PaymentCount count={1} />)
  screen.getByText("1 payment")
  rerender(<PaymentCount count={3} />)
  screen.getByText("3 payments")
})
