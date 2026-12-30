// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { AccountSheet } from "./account-sheet"
import type { GuestAccount } from "./guest-session"
import { UPDATE_MY_PROFILE } from "./operations"

vi.mock("./my-offers", () => ({ MyOffers: () => null }))
vi.mock("./my-records", () => ({ MyRecords: () => null }))
afterEach(cleanup)

const account: GuestAccount = {
  id: "a1",
  phone: "0241234567",
  contactPhone: null,
  phoneVerified: true,
  displayName: "Ama",
  allergies: [],
  dietaryPreferences: [],
  allergyNotes: null,
  birthday: null,
  profileTermsAcceptedAt: null,
}

function show(over: Partial<GuestAccount> = {}, mocks: object[] = []) {
  render(
    <MockedProvider mocks={mocks as never}>
      <AccountSheet
        open
        onOpenChange={vi.fn()}
        session={{
          accessToken: "a",
          refreshToken: "r",
          account: { ...account, ...over },
        }}
      />
    </MockedProvider>
  )
}

it("saves a birthday given for offers", async () => {
  const saved = vi.fn(() => ({
    data: { updateMyProfile: { ...account, birthday: "02-29" } },
  }))
  show({}, [
    {
      request: {
        query: UPDATE_MY_PROFILE,
        variables: {
          input: {
            displayName: "Ama",
            birthday: "02-29",
            allergies: [],
            dietaryPreferences: [],
            allergyNotes: null,
            acceptProfileTerms: true,
          },
        },
      },
      result: saved,
    },
  ])
  fireEvent.change(screen.getByLabelText("Day"), { target: { value: "29" } })
  fireEvent.change(screen.getByLabelText("Month"), { target: { value: "02" } })
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
})

it("doesn't ask a guest whose number isn't confirmed", () => {
  show({ phone: null, phoneVerified: false })
  expect(screen.queryByLabelText("Month")).toBeNull()
})
