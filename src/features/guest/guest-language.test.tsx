// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs"
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { allergyWarning } from "@/features/guest/allergies"
import { guestFrench } from "@/features/guest/guest-french"
import {
  GuestLanguageProvider,
  LanguageSwitch,
  readGuestLanguage,
  translator,
  useGuestLanguage,
  useMenuLanguage,
} from "@/features/guest/guest-language"
import { ItemSheet } from "@/features/guest/item-sheet"
import { codeLabel } from "@/features/guest/labels"
import { GUEST_MENU_TRANSLATIONS } from "@/features/guest/operations"
import type { GuestMenuItem } from "@/features/guest/operations"

const FOLDER = "src/features/guest"
/** The API's allergen and diet codes. */
const CODES =
  "PEANUT TREE_NUT MILK EGG FISH SHELLFISH MOLLUSC SOY WHEAT_GLUTEN SESAME MUSTARD CELERY SULPHITES LUPIN VEGETARIAN VEGAN PESCATARIAN HALAL NO_PORK NO_BEEF LOW_SPICE".split(
    " "
  )
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

const phoneSpeaks = (...languages: string[]) =>
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages)

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("guest texts in French", () => {
  it("has every text the guest pages use", () => {
    const files = readdirSync(FOLDER)
      .filter((name) => /\.tsx?$/.test(name) && !name.includes(".test."))
      .map((name) => `${FOLDER}/${name}`)
    const used = [...files, "src/pages/GuestThanks.tsx"].flatMap((file) =>
      [
        ...readFileSync(file, "utf8").matchAll(
          /\b(?:t|guestText)\(\s*"((?:[^"\\]|\\.)*)"/g
        ),
      ].map((match) => match[1])
    )
    expect(used.length).toBeGreaterThan(200)
    expect(used.filter((text) => !(text in guestFrench))).toEqual([])
  })

  it("has a fixed text for every allergen and diet", () => {
    const labels = CODES.map((code) => codeLabel(code))
    expect(labels.filter((label) => !(label in guestFrench))).toEqual([])
    const french = labels.map((label) => guestFrench[label])
    expect(new Set(french).size).toBe(CODES.length)
  })

  it("keeps every placeholder", () => {
    for (const [english, french] of Object.entries(guestFrench))
      expect(placeholders(french), english).toEqual(placeholders(english))
  })

  it("warns about an allergen", () => {
    const diet = { allergens: ["PEANUT", "MILK"], dietaryTags: [] }
    expect(allergyWarning(diet, ["PEANUT"], translator("fr"))?.text).toBe(
      "Contient\u00a0: arachide"
    )
  })
})

describe("choosing a language", () => {
  it("starts with the first of the phone's languages we have", () => {
    phoneSpeaks("de-DE", "fr-CI", "en-GB")
    expect(readGuestLanguage()).toBe("fr")
    phoneSpeaks("de-DE")
    expect(readGuestLanguage()).toBe("en")
  })

  it("remembers the guest's choice over the phone's", () => {
    phoneSpeaks("fr-FR")
    render(
      <MockedProvider mocks={[]}>
        <GuestLanguageProvider>
          <LanguageSwitch />
        </GuestLanguageProvider>
      </MockedProvider>
    )
    fireEvent.change(screen.getByRole("combobox", { name: "Langue" }), {
      target: { value: "en" },
    })
    expect(screen.getByRole("combobox", { name: "Language" })).toBeTruthy()
    expect(readGuestLanguage()).toBe("en")
  })
})

describe("the restaurant's menu in French", () => {
  const description = "With chicken"
  const item: GuestMenuItem = {
    id: "1",
    categoryId: "c",
    name: "Groundnut soup",
    description,
    price: 5000,
    preparationTimeMinutes: null,
    available: true,
    imageUrl: null,
    modifierGroups: [],
  }
  const onAdd = vi.fn()

  function Sheet() {
    useMenuLanguage("alpha")
    const { menuText } = useGuestLanguage()
    return (
      <>
        <p>{menuText("Not translated")}</p>
        <ItemSheet
          item={item}
          currency="GHS"
          canOrder
          onClose={vi.fn()}
          onAdd={onAdd}
        />
      </>
    )
  }

  it("shows the original beside the translation, and orders by the original name", async () => {
    phoneSpeaks("fr")
    render(
      <MockedProvider
        mocks={[
          {
            request: {
              query: GUEST_MENU_TRANSLATIONS,
              variables: { slug: "alpha", language: "fr" },
            },
            result: {
              data: {
                guestMenuTranslations: [
                  { source: item.name, text: "Soupe d’arachide" },
                  { source: description, text: "Au poulet" },
                ],
              },
            },
          },
        ]}
      >
        <GuestLanguageProvider>
          <Sheet />
        </GuestLanguageProvider>
      </MockedProvider>
    )
    expect(await screen.findByText("Soupe d’arachide")).toBeTruthy()
    expect(screen.getByText("Groundnut soup")).toBeTruthy()
    expect(screen.getByText(description)).toBeTruthy()
    expect(screen.getByText("Not translated")).toBeTruthy()
    expect(screen.getByText(/En cas d’allergie/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /^Ajouter/ }))
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Groundnut soup" })
    )
  })
})
