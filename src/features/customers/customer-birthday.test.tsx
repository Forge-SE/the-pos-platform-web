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

import { CustomerBirthday } from "./customer-birthday"
import { SET_CUSTOMER_BIRTHDAY } from "./profile-operations"
import type { Profile } from "./profile-operations"

afterEach(cleanup)

const profile: Profile = {
  customerId: "c1",
  phoneConfirmed: false,
  visits: 1,
  lastVisitAt: null,
  totalSpent: 0,
  averageSpent: 0,
  favourites: [],
  allergies: [],
  dietaryPreferences: [],
  allergyNotes: null,
  birthday: null,
  birthdayFromGuest: false,
  unconfirmedOrders: 0,
}

it("saves a day and month once both are chosen", async () => {
  const saved = vi.fn(() => ({
    data: { setCustomerBirthday: { ...profile, birthday: "05-01" } },
  }))
  render(
    <MockedProvider
      mocks={[
        {
          request: {
            query: SET_CUSTOMER_BIRTHDAY,
            variables: { customerId: "c1", birthday: "05-01" },
          },
          result: saved,
        },
      ]}
    >
      <CustomerBirthday profile={profile} />
    </MockedProvider>
  )
  fireEvent.click(screen.getByRole("button", { name: "Change birthday" }))
  const save = screen.getByRole<HTMLButtonElement>("button", { name: "Save" })
  fireEvent.change(screen.getByLabelText("Day"), { target: { value: "01" } })
  expect(save.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText("Month"), { target: { value: "05" } })
  fireEvent.click(save)
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
})

it("leaves a birthday the guest gave themselves alone", () => {
  render(
    <MockedProvider>
      <CustomerBirthday
        profile={{ ...profile, birthday: "05-01", birthdayFromGuest: true }}
      />
    </MockedProvider>
  )
  expect(screen.getByText("1 May")).toBeTruthy()
  expect(screen.queryByRole("button")).toBeNull()
})
