// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { GoogleReviewSetting } from "./google-review-setting"

const link = "https://g.page/r/CdemoOnly/review"
const runtime = vi.hoisted(() => ({
  save: vi.fn(),
  toast: vi.fn(),
  url: null as string | null,
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({ data: { googleReviewUrl: runtime.url } }),
  useMutation: () => [runtime.save, { loading: false }],
}))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))

beforeEach(() => {
  runtime.url = null
  runtime.save.mockReset().mockResolvedValue({})
  runtime.toast.mockReset()
})
afterEach(cleanup)

const box = () => screen.getByRole("textbox", { name: "Google review link" })
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }))

it("saves a pasted link", async () => {
  render(<GoogleReviewSetting />)
  expect(screen.queryByRole("button")).toBeNull()
  fireEvent.change(box(), { target: { value: ` ${link} ` } })
  press("Save")
  await waitFor(() => expect(runtime.toast).toHaveBeenCalled())
  expect(runtime.save).toHaveBeenCalledWith({ variables: { url: link } })
})

it("keeps what was typed and says why when a link is refused", async () => {
  runtime.save.mockRejectedValue(new Error("Paste the review link"))
  render(<GoogleReviewSetting />)
  fireEvent.change(box(), { target: { value: "our reviews" } })
  press("Save")
  expect(await screen.findByRole("alert")).toBeTruthy()
  expect(box()).toHaveProperty("value", "our reviews")
  expect(runtime.toast).not.toHaveBeenCalled()
})

it("can be tried, and turned off", async () => {
  runtime.url = link
  render(<GoogleReviewSetting />)
  expect(
    screen.getByRole("link", { name: "Try the link" }).getAttribute("href")
  ).toBe(link)
  press("Stop asking")
  await waitFor(() =>
    expect(runtime.save).toHaveBeenCalledWith({ variables: { url: null } })
  )
})
