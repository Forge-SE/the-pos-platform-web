// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { Mock } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"

import { SharedPriceDialog } from "@/features/menu/modals/shared-price-dialog"
import { BranchSalesPage } from "./branch-sales-page"
import { SharedMenuPage } from "./shared-menu-page"

const state = vi.hoisted(
  (): {
    data: Record<string, unknown>
    mutate: Mock<(...args: unknown[]) => unknown>
  } => ({ data: {}, mutate: vi.fn() })
)
vi.mock("@tanstack/react-router", () => ({
  Navigate: ({ to }: { to: string }) => <p>Sent to {to}</p>,
}))
vi.mock("@apollo/client/react", () => {
  const nameOf = (document: {
    definitions: Array<{ name?: { value: string } }>
  }) => document.definitions[0].name?.value ?? ""
  return {
    useQuery: (document: never, options?: { skip?: boolean }) => ({
      data: options?.skip ? undefined : state.data[nameOf(document)],
      refetch: () => Promise.resolve({}),
    }),
    useMutation: (document: never) => [
      (options?: unknown) => state.mutate(nameOf(document), options),
      { loading: false },
    ],
  }
})

const at = (branchId: string, changes = {}) => ({
  branchId,
  branchName: branchId === "osu" ? "Osu" : "Tema",
  linked: true,
  price: 3000,
  ownPrice: false,
  hidden: false,
  available: true,
  ...changes,
})

function seed(isAdmin = true, tema = {}) {
  state.data = {
    MyBranches: { myBranches: [], myBrand: { id: "b1", isAdmin } },
    SharedMenu: {
      menuCategories: [{ id: "coffee", name: "Coffee", sortOrder: 0 }],
      brandMenu: {
        groups: [
          {
            id: "milk",
            version: 4,
            name: "Milk",
            minSelections: 0,
            maxSelections: 1,
            options: [{ id: "oat", name: "Oat", priceDelta: 500 }],
          },
        ],
        items: [
          {
            id: "latte",
            version: 2,
            categoryId: "coffee",
            categoryName: "Coffee",
            name: "Latte",
            description: null,
            price: 3000,
            preparationTimeMinutes: null,
            imageUrl: null,
            active: true,
            groupIds: ["milk"],
            branches: [at("osu"), at("tema", tema)],
          },
        ],
      },
    },
    BranchItemsToShare: {
      menuItems: [
        { id: "a", name: "Latte", price: 3000, active: true, shared: true },
        { id: "b", name: "Mocha", price: 4000, active: true, shared: false },
      ],
    },
    BrandItemSales: {
      brandItemSales: {
        branches: [
          { id: "osu", name: "Osu" },
          { id: "tema", name: "Tema" },
        ],
        items: [
          {
            key: "latte",
            name: "Latte",
            shared: true,
            quantity: 7,
            revenue: 21000,
            branches: [
              { branchId: "osu", quantity: 2, revenue: 6000 },
              { branchId: "tema", quantity: 5, revenue: 15000 },
            ],
          },
        ],
      },
    },
  }
}

beforeEach(() => {
  window.localStorage.clear()
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  )
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  state.mutate.mockReset().mockResolvedValue({ data: {} })
  seed()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("is only for people who run the brand", () => {
  seed(false)
  render(<SharedMenuPage />)
  expect(screen.getByText("Sent to /overview")).toBeTruthy()
  cleanup()
  render(<BranchSalesPage />)
  expect(screen.getByText("Sent to /overview")).toBeTruthy()
})

it("shows the shared price and what a branch does differently", () => {
  seed(true, { price: 3600, ownPrice: true })
  render(<SharedMenuPage />)
  expect(screen.getByText(/30\.00 · Tema: .*36\.00/)).toBeTruthy()
})

it("shares only items that aren't shared yet", async () => {
  render(<SharedMenuPage />)
  fireEvent.click(
    screen.getByRole("button", { name: "Share items from this branch" })
  )
  const dialog = within(await screen.findByRole("dialog"))
  expect(dialog.queryByText("Latte")).toBeNull()
  fireEvent.click(dialog.getByLabelText(/Mocha/))
  fireEvent.click(dialog.getByRole("button", { name: "Share" }))
  await waitFor(() =>
    expect(state.mutate).toHaveBeenCalledWith("ShareMenuItems", {
      variables: { itemIds: ["b"] },
    })
  )
})

it("changes the shared price in pesewas, keeping the choices", async () => {
  render(<SharedMenuPage />)
  fireEvent.click(screen.getByRole("button", { name: "Edit Latte" }))
  fireEvent.change(await screen.findByLabelText("Shared price (GHS)"), {
    target: { value: "32.50" },
  })
  fireEvent.submit(document.getElementById("shared-item-form")!)
  await waitFor(() =>
    expect(state.mutate).toHaveBeenCalledWith("SaveBrandMenuItem", {
      variables: {
        input: expect.objectContaining({
          id: "latte",
          version: 2,
          price: 3250,
          groupIds: ["milk"],
        }) as unknown,
      },
    })
  )
})

it("sets one branch's price, clears it, and stops selling there", async () => {
  seed(true, { price: 3600, ownPrice: true })
  render(<SharedMenuPage />)
  fireEvent.click(screen.getByRole("button", { name: "Edit Latte" }))
  const price = await screen.findByLabelText("Price at Tema (GHS)")
  expect((price as HTMLInputElement).value).toBe("36.00")
  // Only what was changed, so it can't undo what the branch did meanwhile.
  const saved = (change: { price: number | null } | { hidden: boolean }) =>
    waitFor(() =>
      expect(state.mutate).toHaveBeenLastCalledWith("SetBranchMenuItem", {
        variables: {
          input: { itemId: "latte", branchId: "tema", ...change },
        },
      })
    )
  fireEvent.change(price, { target: { value: "38" } })
  fireEvent.submit(price.closest("form")!)
  await saved({ price: 3800 })
  fireEvent.change(price, { target: { value: "" } })
  fireEvent.submit(price.closest("form")!)
  await saved({ price: null })
  fireEvent.click(screen.getByRole("switch", { name: "Sell at Tema" }))
  await saved({ hidden: true })
})

it("offers to link a branch's own item of the same name", async () => {
  seed(true, { linked: false, price: null })
  render(<SharedMenuPage />)
  expect(screen.getByText(/Tema: own item/)).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Edit Latte" }))
  fireEvent.click(
    await screen.findByRole("button", { name: "Use the shared item" })
  )
  await waitFor(() =>
    expect(state.mutate).toHaveBeenCalledWith("LinkBranchMenuItem", {
      variables: { itemId: "latte", branchId: "tema" },
    })
  )
})

it("saves changed choices with the ids they had", async () => {
  render(<SharedMenuPage />)
  fireEvent.click(screen.getByRole("button", { name: "Edit Milk" }))
  fireEvent.change(await screen.findByLabelText("Extra price (GHS)"), {
    target: { value: "7" },
  })
  fireEvent.submit(document.getElementById("shared-choices-form")!)
  await waitFor(() =>
    expect(state.mutate).toHaveBeenCalledWith("SaveBrandModifierGroup", {
      variables: {
        input: {
          id: "milk",
          version: 4,
          name: "Milk",
          minSelections: 0,
          maxSelections: 1,
          options: [{ id: "oat", name: "Oat", priceDelta: 700 }],
        },
      },
    })
  )
})

it("compares branches by number sold and by value", () => {
  render(<BranchSalesPage />)
  const cells = () =>
    within(screen.getByRole("row", { name: /Latte/ }))
      .getAllByRole("cell")
      .map((cell) => cell.textContent.replace(/\s/g, " "))
  expect(cells()).toEqual(["2", "5", "7"])
  fireEvent.click(screen.getByRole("button", { name: "Sales value" }))
  expect(cells()).toEqual(["GHS 60.00", "GHS 150.00", "GHS 210.00"])
})

it("lets a branch set its own price or go back to the shared one", async () => {
  const onSaved = vi.fn().mockResolvedValue(undefined)
  const item = {
    id: "copy",
    categoryId: "coffee",
    name: "Latte",
    description: null,
    price: 3600,
    preparationTimeMinutes: null,
    active: true,
    available: true,
    imageUrl: null,
    modifierGroups: [],
    shared: true,
    sharedPrice: 3000,
    ownPrice: true,
    hiddenHere: false,
  }
  render(
    <SharedPriceDialog
      item={item}
      canHide
      onClose={vi.fn()}
      onSaved={onSaved}
    />
  )
  fireEvent.change(screen.getByLabelText("Price at this branch (GHS)"), {
    target: { value: "" },
  })
  fireEvent.submit(document.getElementById("shared-price-form")!)
  await waitFor(() => expect(onSaved).toHaveBeenCalled())
  expect(state.mutate).toHaveBeenCalledTimes(1)
  // Not the shared price this form happened to show, which may be old by now.
  expect(state.mutate).toHaveBeenCalledWith("SetMenuItemAtBranch", {
    variables: { input: { itemId: "copy", price: null } },
  })
})

it("keeps what was typed when someone else saved first", async () => {
  const { rerender } = render(<SharedMenuPage />)
  fireEvent.click(screen.getByRole("button", { name: "Edit Latte" }))
  const price =
    await screen.findByLabelText<HTMLInputElement>("Shared price (GHS)")
  fireEvent.change(price, { target: { value: "35" } })
  state.mutate.mockRejectedValueOnce(
    Object.assign(new Error("Someone else changed Latte."), {
      errors: [{ extensions: { code: "CONFLICT" } }],
    })
  )
  const submit = () =>
    fireEvent.submit(document.getElementById("shared-item-form")!)
  submit()
  await screen.findByText("Someone else changed Latte.")
  expect(price.value).toBe("35")

  // The menu loads again with the other person's change.
  const { brandMenu } = state.data.SharedMenu as {
    brandMenu: { items: { version: number; price: number }[] }
  }
  brandMenu.items = [{ ...brandMenu.items[0], version: 3, price: 3300 }]
  rerender(<SharedMenuPage />)
  expect(screen.getByText(/Now saved.*33\.00/)).toBeTruthy()
  expect(price.value).toBe("35")
  fireEvent.click(screen.getByRole("button", { name: "Keep what I typed" }))
  submit()
  await waitFor(() =>
    expect(state.mutate).toHaveBeenLastCalledWith("SaveBrandMenuItem", {
      variables: {
        input: expect.objectContaining({ version: 3, price: 3500 }) as unknown,
      },
    })
  )
})

it("starts again from the latest when that is chosen", async () => {
  const { rerender } = render(<SharedMenuPage />)
  fireEvent.click(screen.getByRole("button", { name: "Edit Milk" }))
  fireEvent.change(await screen.findByLabelText("Name"), {
    target: { value: "Mine" },
  })
  const { brandMenu } = state.data.SharedMenu as {
    brandMenu: { groups: { version: number; name: string }[] }
  }
  brandMenu.groups = [{ ...brandMenu.groups[0], version: 5, name: "Theirs" }]
  rerender(<SharedMenuPage />)
  fireEvent.click(await screen.findByRole("button", { name: "Use the latest" }))
  expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Theirs")
})
