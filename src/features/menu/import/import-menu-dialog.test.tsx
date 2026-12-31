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
import { reviewDrafts, toDrafts } from "./model"
import type { MenuProposal } from "./model"

interface Runtime {
  pdfAndPhoto: boolean
}
const runtime = vi.hoisted((): Runtime => ({ pdfAndPhoto: false }))
const auth = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({
    data: {
      menuImportSettings: { pdfAndPhoto: runtime.pdfAndPhoto, maxItems: 500 },
    },
  }),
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
    modifierGroups: [{ id: "size", name: "size" }],
  },
]
const groups = [
  {
    id: "size",
    name: "size",
    minSelections: 1,
    maxSelections: 1,
    options: [
      { id: "s", name: "Small", priceDelta: 0, active: true },
      { id: "m", name: "Medium", priceDelta: 500, active: true },
      { id: "o", name: "Old", priceDelta: 0, active: false },
    ],
  },
]
const request = vi.fn<typeof fetch>()
const onClose = vi.fn()
const scrolled = vi.fn()
const onImported = vi.fn()

function open() {
  render(
    <ImportMenuDialog
      categories={[{ id: "mains", name: "Mains", sortOrder: 0 }]}
      items={items}
      groups={groups}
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
  for (const mock of [request, onClose, onImported, auth.refresh])
    mock.mockReset()
  request.mockImplementation(() => Promise.resolve(Response.json(proposal)))
  Element.prototype.scrollIntoView = scrolled
  scrolled.mockReset()
  window.history.replaceState(null, "", "/menu?import=1")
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
    expect(screen.queryByText(/sent to Anthropic/)).toBeNull()
    cleanup()
    runtime.pdfAndPhoto = true
    open()
    expect(screen.getByLabelText("Menu file").getAttribute("accept")).toContain(
      ".pdf"
    )
    expect(screen.queryByText(/isn’t set up yet/)).toBeNull()
    expect(screen.getByText(/sent to Anthropic/)).toBeTruthy()
  })

  it("saves nothing until every item is fixed and confirmed", async () => {
    open()
    choose()
    const jollof = await screen.findByRole("listitem", { name: /jollof/ })
    expect(within(jollof).getByText("Updates existing item")).toBeTruthy()
    expect(within(jollof).getByText(/GHS\s40\.00/)).toBeTruthy()
    const waakye = screen.getByRole("listitem", { name: "2. Waakye" })
    expect(within(waakye).getByText("New item")).toBeTruthy()
    expect(within(waakye).getByText(/every restaurant on Ovaal/)).toBeTruthy()
    expect(button("Save to menu").disabled).toBe(true)

    fireEvent.change(within(waakye).getByLabelText("Price in cedis"), {
      target: { value: "30.05" },
    })
    fireEvent.click(within(jollof).getByRole("button", { name: "Choices (1)" }))
    fireEvent.change(
      within(jollof).getByLabelText("Extra price in cedis Large"),
      { target: { value: "12" } }
    )
    expect(request).toHaveBeenCalledOnce()
    request.mockResolvedValue(
      Response.json({ created: 1, updated: 1, unchanged: 0 })
    )
    fireEvent.click(button("Save to menu"))
    await waitFor(() => expect(onImported).toHaveBeenCalledOnce())
    expect(String(request.mock.calls[1][0])).toMatch(/\/menu-import\/save$/)
    expect(JSON.parse(request.mock.calls[1][1]?.body as string)).toEqual({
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
    })
  })

  it("flags the same item listed twice, and leaves out what is removed", async () => {
    open()
    choose()
    const waakye = await screen.findByRole("listitem", { name: "2. Waakye" })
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
    await screen.findByRole("listitem", { name: "2. Waakye" })
    fireEvent.click(button("Leave out Waakye"))
    request.mockResolvedValueOnce(
      Response.json({ error: { message: "Item 1: too long" } }, { status: 400 })
    )
    fireEvent.click(button("Save to menu"))
    expect((await screen.findByRole("alert")).textContent).toContain("Item 1")
    // The focus moves just after the message shows.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("listitem", { name: /jollof/ })
      )
    )
    expect(onImported).not.toHaveBeenCalled()
  })

  it("asks before throwing a review away", async () => {
    open()
    choose()
    await screen.findByRole("listitem", { name: "2. Waakye" })
    fireEvent.click(button("Close dialog"))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(button("Keep reviewing"))

    fireEvent.click(button("Choose another file"))
    expect(screen.getByRole("listitem", { name: "2. Waakye" })).toBeTruthy()
    fireEvent.click(button("Discard import"))
    await screen.findByLabelText("Menu file")

    choose()
    await screen.findByRole("listitem", { name: "2. Waakye" })
    fireEvent.click(button("Close dialog"))
    fireEvent.click(button("Discard import"))
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
  })

  it("asks before Back or a refresh loses the review", async () => {
    window.history.pushState(null, "", "/menu?import=1")
    const refresh = () =>
      window.dispatchEvent(new Event("beforeunload", { cancelable: true }))
    open()
    expect(refresh()).toBe(true)
    choose()
    await screen.findByRole("listitem", { name: "2. Waakye" })
    expect(refresh()).toBe(false)
    for (let press = 0; press < 2; press += 1) {
      window.history.back()
      fireEvent.click(
        await screen.findByRole("button", { name: "Keep reviewing" })
      )
      expect(window.location.search).toBe("?import=1")
      expect(screen.getByRole("listitem", { name: "2. Waakye" })).toBeTruthy()
    }
    expect(onClose).not.toHaveBeenCalled()
  })

  it("shows choice prices, and blocks saving until unclear ones are typed", async () => {
    const [jollof] = proposal.items
    request.mockResolvedValueOnce(
      Response.json({
        ...proposal,
        items: [
          {
            ...jollof,
            problems: ["Check the choice “Large 40”: it ends in a number."],
            modifierGroups: [
              {
                ...jollof.modifierGroups[0],
                options: [
                  { name: "Small", priceDelta: 0 },
                  { name: "Large 40", priceDelta: null },
                ],
              },
            ],
          },
        ],
      })
    )
    open()
    choose()
    const card = await screen.findByRole("listitem", { name: /jollof/ })
    expect(
      within(card).getByText(/Small \+GHS\s0\.00, Large 40 \(\?\)/)
    ).toBeTruthy()
    expect(button("Save to menu").disabled).toBe(true)
    fireEvent.click(button("Go to the first problem"))
    expect(document.activeElement).toBe(card)
    expect(scrolled).toHaveBeenCalledOnce()
    fireEvent.click(within(card).getByRole("button", { name: "Choices (1)" }))
    fireEvent.change(
      within(card).getByLabelText("Extra price in cedis Large 40"),
      { target: { value: "0" } }
    )
    expect(within(card).queryByText(/ends in a number/)).toBeNull()
    expect(button("Save to menu").disabled).toBe(false)
  })

  it("lists existing choices that saving will switch off", async () => {
    open()
    choose()
    const jollof = await screen.findByRole("listitem", { name: /jollof/ })
    expect(within(jollof).getByText("Size: Medium")).toBeTruthy()
    expect(within(jollof).queryByText("Currently unavailable")).toBeNull()
  })

  it("applies the server's limits, and says when a match is off sale", () => {
    const review = (change: object, menuItems = items) =>
      reviewDrafts([{ ...toDrafts(proposal)[0], ...change }], {
        menuCategories: [],
        menuItems,
        modifierGroups: groups,
      })[0]
    const group = toDrafts(proposal)[0].groups[0]
    const [option] = group.options
    const withGroup = (change: object) => ({
      groups: [{ ...group, ...change }],
    })
    expect(review({}).errors).toEqual([])
    for (const [change, message] of [
      [{ category: "c".repeat(121) }, "category is longer"],
      [{ category: "=Mains" }, "category can’t start"],
      [{ name: "n".repeat(161) }, "item name is longer"],
      [{ name: "@SUM" }, "item name can’t start"],
      [{ description: "d".repeat(1001) }, "description is longer"],
      [{ description: "- spicy" }, "description can’t start"],
      [{ price: "100000.01" }, "price is too high"],
      [
        {
          groups: Array.from({ length: 11 }, (_, n) => ({
            ...group,
            name: `G${n}`,
          })),
        },
        "up to 10",
      ],
      [withGroup({ name: "g".repeat(121) }), "group name is longer"],
      [withGroup({ name: "+Extras" }), "group name can’t start"],
      [withGroup({ max: "31" }), "how many choices"],
      [
        withGroup({
          options: Array.from({ length: 31 }, (_, n) => ({
            ...option,
            name: `O${n}`,
          })),
        }),
        "up to 30",
      ],
      [
        withGroup({ options: [{ ...option, name: "o".repeat(121) }] }),
        "choice name is longer",
      ],
      [
        withGroup({ options: [{ ...option, name: "-Egg" }] }),
        "choice name can’t start",
      ],
      [
        withGroup({ options: [{ ...option, price: "-100000.01" }] }),
        "extra price",
      ],
    ] as const)
      expect(review(change).errors.join(), message).toContain(message)
    expect(review({}).match?.unavailable).toBe(false)
    expect(
      review({}, [{ ...items[0], available: false }]).match?.unavailable
    ).toBe(true)
  })

  it("signs in again once when the session has expired", async () => {
    request.mockResolvedValueOnce(new Response("{}", { status: 401 }))
    auth.refresh.mockResolvedValue("fresh")
    open()
    choose()
    await screen.findByRole("listitem", { name: "2. Waakye" })
    expect(request.mock.calls[1][1]?.headers).toMatchObject({
      Authorization: "Bearer fresh",
    })
  })
})
