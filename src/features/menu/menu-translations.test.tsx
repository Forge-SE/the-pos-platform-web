// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { expect, it, vi } from "vitest"

import {
  CORRECT_TRANSLATION,
  MENU_TRANSLATIONS,
  MenuTranslationsDialog,
} from "@/features/menu/menu-translations"
import type { MenuTranslation } from "@/features/menu/menu-translations"

const entry: MenuTranslation = {
  source: "Grilled fish",
  kind: "ITEM",
  text: "Poisson",
  corrected: false,
}
const fixed = { ...entry, text: "Poisson braisé", corrected: true }
const list = (text: MenuTranslation) => ({
  request: { query: MENU_TRANSLATIONS, variables: { language: "fr" } },
  result: { data: { menuTranslations: { automatic: true, texts: [text] } } },
})

it("saves the restaurant's own wording", async () => {
  render(
    <MockedProvider
      mocks={[
        list(entry),
        {
          request: {
            query: CORRECT_TRANSLATION,
            variables: {
              language: "fr",
              source: "Grilled fish",
              text: "Poisson braisé",
            },
          },
          result: { data: { correctMenuTranslation: fixed } },
        },
        list(fixed),
      ]}
    >
      <MenuTranslationsDialog onClose={vi.fn()} />
    </MockedProvider>
  )
  const input = await screen.findByLabelText(/Grilled fish/)
  expect(screen.getByText("Automatic")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull()
  fireEvent.change(input, { target: { value: "Poisson braisé" } })
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(screen.getByText("Yours")).toBeTruthy())
  expect(
    screen.getByRole("button", { name: "Use the automatic one" })
  ).toBeTruthy()
})
