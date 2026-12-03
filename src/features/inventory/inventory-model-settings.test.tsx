// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { PackageIcon } from "@phosphor-icons/react"

import { SettingsDialog } from "@/components/settings/settings-layout"
import { InventoryModelSettings } from "./inventory-model-settings"

const runtime = vi.hoisted(() => ({
  model: "ORDER_LINKED",
  mutate: vi.fn(),
  profile: { role: "OWNER", permissions: undefined as string[] | undefined },
}))

vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({
    data: { restaurant: { id: "r1", inventoryModel: runtime.model } },
    loading: false,
    error: undefined,
    refetch: vi.fn(),
  }),
  useMutation: () => [runtime.mutate, { loading: false }],
}))
vi.mock("@/lib/auth-token", () => ({
  getAccessTokenProfile: () => runtime.profile,
}))

function view() {
  return render(
    <SettingsDialog
      open
      label="Restaurant settings"
      items={[{ id: "inventory", label: "Inventory", icon: PackageIcon }]}
      section="inventory"
      onSectionChange={vi.fn()}
      onOpenChange={vi.fn()}
    >
      <InventoryModelSettings />
    </SettingsDialog>
  )
}

beforeEach(() => {
  runtime.model = "ORDER_LINKED"
  runtime.profile = { role: "OWNER", permissions: undefined }
  runtime.mutate = vi.fn().mockResolvedValue({})
})
afterEach(cleanup)

describe("inventory model settings", () => {
  it("explains a switch to shift stock-take and saves it", async () => {
    view()
    const save = screen.getByRole("button", { name: "Save inventory model" })
    expect(save.hasAttribute("disabled")).toBe(true)
    fireEvent.click(screen.getByLabelText(/Count stock every shift/))
    expect(screen.getByText("When you switch")).toBeDefined()
    expect(
      screen.getByText(/Stock held for open orders is released/)
    ).toBeDefined()
    fireEvent.click(save)
    await waitFor(() =>
      expect(runtime.mutate).toHaveBeenCalledWith({
        variables: { model: "SHIFT_COUNT" },
      })
    )
    expect(await screen.findByText("Inventory model saved.")).toBeDefined()
  })

  it("is read-only without permission to manage inventory", () => {
    runtime.profile = { role: "MANAGER", permissions: ["INVENTORY_VIEW"] }
    view()
    expect(
      screen.getByLabelText(/Count stock every shift/).hasAttribute("disabled")
    ).toBe(true)
    expect(
      screen.queryByRole("button", { name: "Save inventory model" })
    ).toBeNull()
  })
})
