// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { GuestPaidScreen } from "./guest-paid"
import { RateVisit } from "./rate-visit"

const runtime = vi.hoisted(() => ({
  send: vi.fn(),
  confirm: vi.fn(),
  reviewOpened: vi.fn(),
  order: {},
}))
vi.mock("@apollo/client/react", () => ({
  useMutation: (mutation: { definitions: { name: { value: string } }[] }) => [
    {
      RateVisit: runtime.send,
      GoogleReviewOpened: runtime.reviewOpened,
    }[mutation.definitions[0].name.value] ?? runtime.confirm,
    { loading: false },
  ],
  useQuery: (_query: unknown, options: { skip?: boolean }) => ({
    data: options.skip ? undefined : { myGuestOrder: runtime.order },
  }),
}))
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: string }) => <a href="/">{children}</a>,
}))
vi.mock("@/features/guest/use-guest-theme", () => ({ useGuestTheme: vi.fn() }))

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})
/** The drawer opens by itself, a moment after the payment shows. */
const opened = () => screen.findByText("How was it?", {}, { timeout: 3_000 })
afterEach(cleanup)
const tap = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }))
const text = () => document.body.textContent

it("sends a low rating with what it was about, and says the manager knows", async () => {
  runtime.send.mockResolvedValue({ data: { rateVisit: true } })
  render(<RateVisit reference="qr-1" />)
  await opened()
  expect(screen.queryByRole("button", { name: "Send" })).toBeNull()
  fireEvent.click(screen.getByRole("radio", { name: "2 out of 5, Not great" }))
  expect(text()).toContain("What could be better?")
  tap("Wait time")
  tap("Food")
  tap("Food")
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "  Cold rice " },
  })
  tap("Send")
  expect(await screen.findByText("We've let the manager know.")).toBeTruthy()
  expect(runtime.send).toHaveBeenCalledExactlyOnceWith({
    variables: {
      reference: "qr-1",
      stars: 2,
      tags: ["WAIT_TIME"],
      comment: "Cold rice",
    },
  })
})

it("keeps the guest's answer when sending fails", async () => {
  runtime.send.mockRejectedValueOnce(new Error("Offline"))
  runtime.send.mockResolvedValue({ data: { rateVisit: true } })
  render(<RateVisit reference="qr-1" />)
  await opened()
  fireEvent.click(screen.getByRole("radio", { name: /5 out of 5/ }))
  tap("Send")
  await screen.findByRole("alert")
  tap("Send")
  expect(await screen.findByText(/glad to hear/)).toBeTruthy()
  expect(runtime.send.mock.lastCall?.[0].variables).toMatchObject({
    stars: 5,
    comment: null,
  })
})

it("can be put off, and then only opens when asked", async () => {
  const view = render(<RateVisit reference="qr-1" />)
  await opened()
  tap("Not now")
  await waitFor(() => expect(text()).not.toContain("How was it?"))
  view.unmount()

  render(<RateVisit reference="qr-1" />)
  await new Promise((resolve) => setTimeout(resolve, 1_400))
  expect(text()).not.toContain("How was it?")
  tap("Rate your visit")
  await opened()
  expect(runtime.send).not.toHaveBeenCalled()
})

it.each([1, 5])(
  "offers a Google review the same way after %i stars",
  async (stars) => {
    runtime.send.mockResolvedValue({ data: { rateVisit: true } })
    runtime.reviewOpened.mockRejectedValue(new Error("Offline"))
    const url = "https://g.page/r/CdemoOnly/review"
    render(<RateVisit reference="qr-1" googleReviewUrl={url} />)
    await opened()
    expect(text()).not.toContain("Google")
    fireEvent.click(
      screen.getByRole("radio", { name: new RegExp(`^${stars} out of 5`) })
    )
    tap("Send")
    const link = await screen.findByRole("link", {
      name: /Leave a Google review/,
    })
    expect(link.getAttribute("href")).toBe(url)
    expect(text()).toContain("You can also share your experience publicly.")
    fireEvent.click(link)
    expect(runtime.reviewOpened).toHaveBeenCalledExactlyOnceWith({
      variables: { reference: "qr-1" },
    })
    // It stays on the page after the drawer is closed.
    tap("Done")
    await waitFor(() => expect(text()).not.toContain("Thanks for telling us"))
    expect(
      screen.getByRole("link", { name: /Leave a Google review/ })
    ).toBeTruthy()
  }
)

const paid = (change: object) => {
  runtime.confirm.mockResolvedValue({
    data: {
      confirmGuestPayment: {
        id: "p1",
        scope: "CHECKOUT",
        status: "SUCCESS",
        amount: 9000,
        tip: 0,
        currency: "GHS",
        reference: "qr-1",
        orderId: "o1",
        canRate: true,
        ...change,
      },
    },
  })
  return render(<GuestPaidScreen slug="cafe" reference="qr-1" />)
}
const order = (status: string) => ({
  id: "o1",
  ticketNumber: "T0001",
  status,
  items: [],
  tip: 0,
  parts: [],
})

it("asks walk-ins only once their order is ready", async () => {
  runtime.order = order("PREPARING")
  const view = paid({})
  await screen.findByText("Payment received")
  expect(text()).not.toContain("Rate your visit")
  runtime.order = order("READY")
  await act(async () => {
    view.rerender(<GuestPaidScreen slug="cafe" reference="qr-1" />)
  })
  expect(text()).toContain("Rate your visit")
})

it("asks a table straight away, but never twice for one visit", async () => {
  paid({ scope: "TAB", orderId: null })
  expect(await opened()).toBeTruthy()
  cleanup()
  paid({ scope: "TAB", orderId: null, canRate: false })
  await screen.findByText("Payment received")
  expect(text()).not.toContain("Rate your visit")
})
