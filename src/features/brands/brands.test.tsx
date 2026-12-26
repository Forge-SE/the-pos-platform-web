// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Mock } from "vitest"
import type { ReactNode } from "react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"

import { BranchesPage } from "./branches-page"
import { BranchSwitcher } from "./branch-switcher"
import type { MyBranch, MyBrand } from "./model"

const state = vi.hoisted(
  (): {
    data: Record<string, unknown>
    mutate: Mock<(...args: unknown[]) => unknown>
    open: Mock<(...args: unknown[]) => unknown>
  } => ({ data: {}, mutate: vi.fn(), open: vi.fn() })
)
vi.mock("./open-branch", () => ({ openBranch: state.open }))
vi.mock("@/lib/auth-token", async (original) => ({
  ...(await original()),
  getAccessTokenProfile: () => ({ sub: "me", restaurantId: "osu" }),
}))
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
  Navigate: ({ to }: { to: string }) => <p>Sent to {to}</p>,
}))
vi.mock("@apollo/client/react", () => {
  const nameOf = (document: {
    definitions: Array<{ name?: { value: string } }>
  }) => document.definitions[0].name?.value ?? ""
  return {
    useQuery: (document: never, options?: { skip?: boolean }) => ({
      data: options?.skip ? undefined : state.data[nameOf(document)],
      refetch: vi.fn(),
    }),
    useMutation: (document: never) => [
      (options?: unknown) => state.mutate(nameOf(document), options),
      { loading: false },
    ],
  }
})

const branch = (id: string, changes: Partial<MyBranch> = {}): MyBranch => ({
  id,
  name: id === "osu" ? "Osu" : "Tema",
  code: id.toUpperCase(),
  address: null,
  city: "Accra",
  suspended: false,
  current: id === "osu",
  role: "OWNER",
  roles: ["OWNER"],
  ...changes,
})
const brand: MyBrand = {
  id: "b1",
  name: "James Town Coffee",
  isAdmin: true,
  payingBranchName: "Osu",
  paysHere: true,
}
const session = { accessToken: "a", refreshToken: "r" }

function seed(isAdmin = true, tema: Partial<MyBranch> = {}) {
  state.data = {
    MyBranches: {
      myBranches: [branch("osu"), branch("tema", tema)],
      myBrand: { ...brand, isAdmin },
    },
    BrandTeam: {
      brandTeam: [
        {
          id: "p1",
          name: "Ama",
          isAdmin: false,
          branches: [
            {
              staffId: "ama-osu",
              branchId: "osu",
              branchName: "Osu",
              roles: ["CASHIER"],
              removable: false,
            },
          ],
        },
        {
          id: "p2",
          name: "Kofi",
          isAdmin: false,
          branches: [
            {
              staffId: "kofi-osu",
              branchId: "osu",
              branchName: "Osu",
              roles: ["CASHIER"],
              removable: false,
            },
            {
              staffId: "kofi-tema",
              branchId: "tema",
              branchName: "Tema",
              roles: ["KITCHEN"],
              removable: true,
            },
          ],
        },
      ],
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
  document.elementFromPoint = () => null
  state.mutate.mockReset()
  state.open.mockReset()
  seed()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("switching branch", () => {
  it("opens the other branch with the session the server gives", async () => {
    state.mutate.mockResolvedValue({ data: { switchBranch: session } })
    render(<BranchSwitcher open onOpenChange={vi.fn()} />)
    const current = screen.getByRole("button", { name: /Osu/ })
    expect(current).toHaveProperty("disabled", true)
    fireEvent.click(screen.getByRole("button", { name: /Tema/ }))
    await waitFor(() => expect(state.open).toHaveBeenCalledWith(session))
    expect(state.mutate).toHaveBeenCalledWith("SwitchBranch", {
      variables: { branchId: "tema", pin: null },
    })
  })

  it("asks for the PIN only when the server wants it", async () => {
    state.mutate.mockRejectedValueOnce(
      Object.assign(new Error("Enter the PIN you use at Tema."), {
        errors: [{ extensions: { code: "PIN_REQUIRED" } }],
      })
    )
    state.mutate.mockResolvedValueOnce({ data: { switchBranch: session } })
    render(<BranchSwitcher open onOpenChange={vi.fn()} />)
    fireEvent.click(screen.getByRole("button", { name: /Tema/ }))
    fireEvent.change(await screen.findByLabelText("PIN"), {
      target: { value: "8642" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Open branch" }))
    await waitFor(() => expect(state.open).toHaveBeenCalledWith(session))
    expect(state.mutate).toHaveBeenLastCalledWith("SwitchBranch", {
      variables: { branchId: "tema", pin: "8642" },
    })
  })

  it("stays put and says why when it is refused", async () => {
    state.mutate.mockRejectedValue(
      new Error("That isn’t one of your branches.")
    )
    render(<BranchSwitcher open onOpenChange={vi.fn()} />)
    fireEvent.click(screen.getByRole("button", { name: /Tema/ }))
    expect((await screen.findByRole("alert")).textContent).toContain(
      "isn’t one of your branches"
    )
    expect(state.open).not.toHaveBeenCalled()
  })

  it("won't open a suspended branch, and mentions unsent orders", () => {
    seed(true, { suspended: true })
    window.localStorage.setItem(
      "pos.offline-queue",
      JSON.stringify([{ userId: "me" }, { userId: "someone-else" }])
    )
    render(<BranchSwitcher open onOpenChange={vi.fn()} />)
    expect(screen.getByRole("button", { name: /Tema/ })).toHaveProperty(
      "disabled",
      true
    )
    expect(screen.getByText(/^1 offline orders/)).toBeTruthy()
  })
})

describe("branches and staff", () => {
  it("is only for people who run the brand", () => {
    seed(false)
    render(<BranchesPage />)
    expect(screen.getByText("Sent to /overview")).toBeTruthy()
  })

  it("adds a branch for someone and removes one they were given", async () => {
    state.mutate.mockResolvedValue({ data: {} })
    render(<BranchesPage />)
    // Kofi already works at both.
    expect(
      screen.queryByRole("button", { name: "Add branch, Kofi" })
    ).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Add branch, Ama" }))
    fireEvent.click(await screen.findByRole("button", { name: "Add branch" }))
    await waitFor(() =>
      expect(state.mutate).toHaveBeenCalledWith("AssignStaffToBranch", {
        variables: { staffId: "ama-osu", branchId: "tema", role: "CASHIER" },
      })
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(
      screen.queryByRole("button", { name: "Remove Kofi, Osu" })
    ).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Remove Kofi, Tema" }))
    await waitFor(() =>
      expect(state.mutate).toHaveBeenCalledWith("RemoveStaffFromBranch", {
        variables: { staffId: "kofi-tema" },
      })
    )
  })
})
