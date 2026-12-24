// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"

import { ImportMenuDialog } from "./import-menu-dialog"
import type { MenuProposal } from "./model"

interface Runtime {
  pdfAndPhoto: boolean
}
const runtime = vi.hoisted((): Runtime => ({ pdfAndPhoto: false }))
const save = vi.hoisted(() => vi.fn())
const auth = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({
    data: {
      menuImportSettings: { pdfAndPhoto: runtime.pdfAndPhoto, maxItems: 500 },
    },
  }),
  useMutation: () => [save, { loading: false }],
}))
vi.mock("@/lib/auth-session", () => ({
  getValidAccessToken: () => Promise.resolve("token"),
  refreshAccessToken: auth.refresh,
}))

const proposal: MenuProposal = {
  source: "SPREADSHEET",
  notes: ["Only the first sheet was read."],
  items: [
    {
      category: "Mains",
      name: "jollof  rice",
      description: null,
      price: 4550,
      problems: [],
      modifierGroups: [
        {
          name: "Size",
          minSelections: 1,
          maxSelections: 1,
          options: [
            { name: "Small", priceDelta: 0 },
            { name: "Large", priceDelta: 1005 },
          ],
        },
      ],
    },
    {
      category: "Specials",
      name: "Waakye",
      description: "With shito",
      price: null,
      problems: ["Enter the price."],
      modifierGroups: [],
    },
  ],
}
const items = [
  {
    id: "1",
    categoryId: "mains",
    name: "Jollof rice",
    description: null,
    price: 4000,
    preparationTimeMinutes: null,
    active: true,
    available: true,
    imageUrl: null,
    modifierGroups: [],
  },
]
const request = vi.fn<typeof fetch>()
const onClose = vi.fn()
const onImported = vi.fn()

function open() {
  render(
    <ImportMenuDialog
      categories={[{ id: "mains", name: "Mains", sortOrder: 0 }]}
      items={items}
      onClose={onClose}
      onImported={onImported}
    />
  )
}
function choose() {
  fireEvent.change(screen.getByLabelText("Menu file"), {
    target: { files: [new File(["Item,Price"], "menu.csv")] },
  })
}
const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name })

beforeEach(() => {
  runtime.pdfAndPhoto = false
  for (const mock of [save, request, onClose, onImported, auth.refresh])
    mock.mockReset()
  request.mockImplementation(() => Promise.resolve(Response.json(proposal)))
  vi.stubGlobal("fetch", request)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("importing a menu", () => {
  it("offers only spreadsheets until PDF and photo reading is set up", () => {
    open()
    expect(screen.getByLabelText("Menu file").getAttribute("accept")).toBe(
      ".csv,.xlsx"
    )
    expect(screen.getByText(/isn’t set up yet/)).toBeTruthy()
    cleanup()
    runtime.pdfAndPhoto = true
    open()
    expect(screen.getByLabelText("Menu file").getAttribute("accept")).toContain(
      ".pdf"
    )
    expect(screen.queryByText(/isn’t set up yet/)).toBeNull()
  })

  it("saves nothing until every item is fixed and confirmed", async () => {
    save.mockResolvedValue({
      data: { importMenuItems: { created: 1, updated: 1, unchanged: 0 } },
    })
    open()
    choose()
    const jollof = await screen.findByRole("listitem", { name: /jollof/ })
    expect(within(jollof).getByText("Updates existing item")).toBeTruthy()
    expect(within(jollof).getByText(/GHS\s40\.00/)).toBeTruthy()
    const waakye = screen.getByRole("listitem", { name: "Waakye" })
    expect(within(waakye).getByText("New item")).toBeTruthy()
    expect(within(waakye).getByText("New category")).toBeTruthy()
    expect(button("Save to menu").disabled).toBe(true)

    fireEvent.change(within(waakye).getByLabelText("Price in cedis"), {
      target: { value: "30.05" },
    })
    fireEvent.click(within(jollof).getByRole("button", { name: "Choices (1)" }))
    fireEvent.change(
      within(jollof).getByLabelText("Extra price in cedis Large"),
      { target: { value: "12" } }
    )
    expect(save).not.toHaveBeenCalled()
    fireEvent.click(button("Save to menu"))
    await waitFor(() => expect(onImported).toHaveBeenCalledOnce())
    expect(save).toHaveBeenCalledWith({
      variables: {
        items: [
          {
            category: "Mains",
            name: "jollof  rice",
            description: null,
            price: 4550,
            modifierGroups: [
              {
                name: "Size",
                minSelections: 1,
                maxSelections: 1,
                options: [
                  { name: "Small", priceDelta: 0 },
                  { name: "Large", priceDelta: 1200 },
                ],
              },
            ],
          },
          {
            category: "Specials",
            name: "Waakye",
            description: "With shito",
            price: 3005,
            modifierGroups: [],
          },
        ],
      },
    })
  })

  it("flags the same item listed twice, and leaves out what is removed", async () => {
    open()
    choose()
    const waakye = await screen.findByRole("listitem", { name: "Waakye" })
    fireEvent.change(within(waakye).getByLabelText("Item name"), {
      target: { value: "Jollof Rice" },
    })
    fireEvent.change(within(waakye).getByLabelText("Category"), {
      target: { value: "mains" },
    })
    expect(screen.getAllByText(/listed twice/)).toHaveLength(2)
    fireEvent.click(button("Leave out Jollof Rice"))
    expect(screen.queryByText(/listed twice/)).toBeNull()
    expect(button("Save to menu").disabled).toBe(false)
  })

  it("shows why a file couldn't be read, and keeps the review when saving fails", async () => {
    request.mockResolvedValueOnce(
      Response.json(
        { error: { message: "That file is empty." } },
        { status: 400 }
      )
    )
    open()
    choose()
    expect((await screen.findByRole("alert")).textContent).toBe(
      "That file is empty."
    )
    choose()
    await screen.findByRole("listitem", { name: "Waakye" })
    fireEvent.click(button("Leave out Waakye"))
    save.mockRejectedValue(new Error("Item 1: too long"))
    fireEvent.click(button("Save to menu"))
    expect((await screen.findByRole("alert")).textContent).toContain("Item 1")
    expect(screen.getByRole("listitem", { name: /jollof/ })).toBeTruthy()
    expect(onImported).not.toHaveBeenCalled()
  })

  it("asks before throwing a review away", async () => {
    open()
    choose()
    await screen.findByRole("listitem", { name: "Waakye" })
    fireEvent.click(button("Close dialog"))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(button("Discard import"))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it("signs in again once when the session has expired", async () => {
    request.mockResolvedValueOnce(new Response("{}", { status: 401 }))
    auth.refresh.mockResolvedValue("fresh")
    open()
    choose()
    await screen.findByRole("listitem", { name: "Waakye" })
    expect(request.mock.calls[1][1]?.headers).toMatchObject({
      Authorization: "Bearer fresh",
    })
  })
})
