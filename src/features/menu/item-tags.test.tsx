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

import { CategoryOrderDialog, SET_ITEM_ORDER } from "./category-order"
import { ItemTagsEditor, MENU_TAG_OPTIONS, allergenSummary } from "./item-tags"
import type { ItemTags } from "./item-tags"
import type { MenuItem } from "./model"

afterEach(cleanup)

async function edit(tags: ItemTags) {
  const onSave = vi.fn(() => Promise.resolve())
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: MENU_TAG_OPTIONS },
          result: {
            data: {
              menuTagOptions: {
                allergens: ["PEANUT", "MILK"],
                dietaryTags: ["VEGAN", "HALAL"],
              },
            },
          },
        },
      ]}
    >
      <ItemTagsEditor tags={tags} onSave={onSave} />
    </MockedProvider>
  )
  await screen.findByText("It suits these diets")
  return onSave
}
const save = () =>
  fireEvent.click(screen.getByRole("button", { name: /^Save/ }))

it("saves an item nobody has checked as not checked, never as having none", async () => {
  const onSave = await edit({ allergens: null })
  expect(screen.queryByLabelText("Peanut")).toBeNull()
  fireEvent.click(screen.getByLabelText("Halal"))
  save()
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith({
      allergens: null,
      dietaryTags: ["HALAL"],
    })
  )
})

it("says what ticking nothing means once an item is checked", async () => {
  const onSave = await edit({})
  fireEvent.click(screen.getByRole("radio", { name: /^Checked/ }))
  expect(screen.getByText(/tells guests it has none of these/)).toBeTruthy()
  save()
  await waitFor(() =>
    expect(onSave).toHaveBeenLastCalledWith({ allergens: [], dietaryTags: [] })
  )
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /^Save/ })).toHaveProperty(
      "disabled",
      false
    )
  )
  fireEvent.click(screen.getByLabelText("Peanut"))
  save()
  await waitFor(() =>
    expect(onSave).toHaveBeenLastCalledWith({
      allergens: ["PEANUT"],
      dietaryTags: [],
    })
  )
})

it("words the three states differently", () => {
  const t = (text: string) => text
  expect(allergenSummary({}, t)).toBe("Allergens not checked")
  expect(allergenSummary({ allergens: [] }, t)).toBe(
    "Checked: no listed allergens"
  )
  expect(allergenSummary({ allergens: ["MILK"] }, t)).toBe("Contains: Dairy")
})

it("pins, moves and unpins items, and saves only the pinned ones", async () => {
  const saved = vi.fn()
  const onClose = vi.fn()
  const item = (id: string, pinnedPosition: number | null) =>
    ({ id, name: id, categoryId: "drinks", pinnedPosition }) as MenuItem
  render(
    <MockedProvider
      mocks={[
        {
          request: {
            query: SET_ITEM_ORDER,
            variables: (variables: unknown) => {
              saved(variables)
              return true
            },
          },
          result: { data: { setMenuItemOrder: [] } },
        },
      ]}
    >
      <CategoryOrderDialog
        category={{ id: "drinks", name: "Drinks", sortOrder: 0 }}
        items={[item("Beer", 1), item("Malt", 0), item("Bissap", null)]}
        onClose={onClose}
      />
    </MockedProvider>
  )
  fireEvent.click(screen.getByRole("button", { name: "Pin: Bissap" }))
  fireEvent.click(screen.getByRole("button", { name: "Move up: Bissap" }))
  fireEvent.click(screen.getByRole("button", { name: "Unpin: Malt" }))
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(saved).toHaveBeenCalledWith({
    categoryId: "drinks",
    itemIds: ["Bissap", "Beer"],
  })
})
