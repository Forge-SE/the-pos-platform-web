// @vitest-environment jsdom
import { Dialog } from "@base-ui/react/dialog"
import { InMemoryCache, gql } from "@apollo/client"
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { AlertSettings } from "./alert-settings"

const shown = vi.hoisted(() => vi.fn())
vi.mock("@/components/ui/toaster", () => ({ toast: shown }))
afterEach(() => {
  cleanup()
  shown.mockReset()
})

const settings = (muted: string[]) => ({
  __typename: "ManagerAlertSettings",
  muted,
  requestMinutes: 7,
})
const READ = gql`
  query ManagerAlertSettings {
    managerAlertSettings {
      muted
      requestMinutes
    }
  }
`
const SET = gql`
  mutation SetManagerAlert($alert: ManagerAlert!, $on: Boolean!) {
    setManagerAlert(alert: $alert, on: $on) {
      muted
      requestMinutes
    }
  }
`

function show(answer: object) {
  render(
    <MockedProvider
      cache={new InMemoryCache()}
      mocks={[
        {
          request: { query: READ },
          result: { data: { managerAlertSettings: settings(["STOCK"]) } },
        },
        {
          request: {
            query: SET,
            variables: { alert: "LOW_RATINGS", on: false },
          },
          ...answer,
        },
      ]}
    >
      <Dialog.Root open>
        <AlertSettings />
      </Dialog.Root>
    </MockedProvider>
  )
}
const on = (name: string) =>
  screen.getByRole("switch", { name }).getAttribute("aria-checked")

it("shows this manager's choices and saves a change", async () => {
  show({
    result: { data: { setManagerAlert: settings(["STOCK", "LOW_RATINGS"]) } },
  })
  await screen.findByRole("switch", { name: "Low ratings" })
  expect([on("Low stock"), on("Low ratings")]).toEqual(["false", "true"])
  // A time that isn't in the usual list still shows.
  expect(
    screen.getByRole("combobox", { name: "How long guests can wait" })
      .textContent
  ).toContain("7 minutes")
  fireEvent.click(screen.getByRole("switch", { name: "Low ratings" }))
  await vi.waitFor(() => expect(on("Low ratings")).toBe("false"))
  expect(on("Low stock")).toBe("false")
})

it("stays on and says so when it could not be saved", async () => {
  show({ error: new Error("Network down") })
  fireEvent.click(await screen.findByRole("switch", { name: "Low ratings" }))
  await vi.waitFor(() => expect(shown).toHaveBeenCalledOnce())
  expect(on("Low ratings")).toBe("true")
})
