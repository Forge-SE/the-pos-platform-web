// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { countTexts, previewOrderText } from "./order-text"
import { OrderTextSetting } from "./order-text-setting"

const standard = "Your order {order} is ready."
const runtime = vi.hoisted(() => ({
  save: vi.fn(),
  toast: vi.fn(),
  text: {},
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({ data: { orderReadyText: runtime.text } }),
  useMutation: () => [runtime.save, { loading: false }],
}))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))

const box = () => screen.getByRole<HTMLTextAreaElement>("textbox")
const type = (value: string) => fireEvent.change(box(), { target: { value } })
const preview = () => screen.getByTestId("order-text-preview").textContent
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }))

beforeEach(() => {
  runtime.text = {
    id: "1",
    restaurantName: "Mama's Kitchen",
    message: standard,
    defaultMessage: standard,
    sender: "Ovaal POS",
    ownSender: false,
  }
  runtime.save.mockReset().mockResolvedValue({})
  runtime.toast.mockReset()
})
afterEach(cleanup)

it("shows the text as the customer gets it, and saves what was typed", async () => {
  render(<OrderTextSetting />)
  expect(preview()).toBe("Mama's Kitchen: Your order T0042 is ready.")
  expect(screen.getByText("Ovaal POS")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull()

  type("Hi , come and get it! ")
  box().setSelectionRange(3, 3)
  press("+ Customer's first name")
  box().setSelectionRange(box().value.length, box().value.length)
  press("+ Order number")
  expect(box().value).toBe("Hi {name}, come and get it! {order}")
  expect(preview()).toBe("Mama's Kitchen: Hi Ama, come and get it! T0042")
  press("Save")
  await waitFor(() => expect(runtime.toast).toHaveBeenCalled())
  expect(runtime.save).toHaveBeenCalledWith({
    variables: { message: "Hi {name}, come and get it! {order}" },
  })
})

it("keeps what was typed when saving is refused", async () => {
  runtime.save.mockRejectedValue(
    new Error("Include {order}, so customers know which order is ready.")
  )
  render(<OrderTextSetting />)
  type("Your food is ready")
  press("Save")
  expect((await screen.findByRole("alert")).textContent).toContain("{order}")
  expect(box().value).toBe("Your food is ready")
})

it("goes back to the standard text, and drops the sender tip once they have their own", async () => {
  runtime.text = {
    ...runtime.text,
    message: "{order} is up",
    sender: "MamasKitchn",
    ownSender: true,
  }
  render(<OrderTextSetting />)
  expect(screen.queryByText(/ask the Ovaal team/)).toBeNull()
  press("Use the standard text")
  await waitFor(() =>
    expect(runtime.save).toHaveBeenCalledWith({ variables: { message: null } })
  )
})

it("counts texts the way networks bill them", () => {
  expect(countTexts("a".repeat(160))).toEqual({ texts: 1, special: false })
  expect(countTexts("a".repeat(161)).texts).toBe(2)
  expect(countTexts("€".repeat(81)).texts).toBe(2)
  expect(countTexts("é".repeat(160)).texts).toBe(1)
  expect(countTexts("a".repeat(69) + "ɛ")).toEqual({ texts: 1, special: true })
  expect(countTexts("a".repeat(70) + "ɛ").texts).toBe(2)
})

it("does not repeat a restaurant name the owner already wrote", () => {
  expect(previewOrderText("MAMA'S kitchen: {ORDER}", "Mama's Kitchen")).toBe(
    "MAMA'S kitchen: T0042"
  )
})
