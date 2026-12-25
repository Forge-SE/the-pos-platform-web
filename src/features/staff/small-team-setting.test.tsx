// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { SmallTeamSetting } from "./small-team-setting"

const { save, refresh } = vi.hoisted(() => ({
  save: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({ data: { restaurant: { smallTeamMode: false } } }),
  useMutation: () => [save, { loading: false }],
}))
vi.mock("@/lib/auth-session", () => ({ refreshAccessToken: refresh }))

const toggle = () => screen.getByRole("switch", { name: "Small team mode" })

beforeEach(() => {
  save.mockReset().mockResolvedValue({})
  refresh.mockReset().mockResolvedValue(null)
  render(<SmallTeamSetting />)
})
afterEach(cleanup)

it("turns the mode on and updates the owner's own screen", async () => {
  fireEvent.click(toggle())
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce())
  expect(save).toHaveBeenCalledWith({ variables: { enabled: true } })
})

it("says so when the change was not saved", async () => {
  save.mockRejectedValue(new Error("Only owners can change this."))
  fireEvent.click(toggle())
  expect(await screen.findByRole("alert")).toBeTruthy()
  expect(refresh).not.toHaveBeenCalled()
})
