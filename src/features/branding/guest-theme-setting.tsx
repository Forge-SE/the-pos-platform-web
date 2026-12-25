import { useMemo, useState } from "react"
import { gql } from "@apollo/client"
import { ApolloProvider, useMutation, useQuery } from "@apollo/client/react"
import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { createGuestApolloClient } from "@/features/guest/guest-client"
import {
  CLASSIC_THEME,
  GUEST_FONTS,
  GUEST_PRESETS,
  resolveGuestTheme,
} from "@/features/guest/guest-theme"
import type {
  GuestTheme,
  GuestThemeCorners,
  GuestThemeFont,
  GuestThemeLayout,
  GuestThemePreset,
} from "@/features/guest/guest-theme"
import { loadLocalFonts } from "@/features/guest/local-fonts"
import { ItemList } from "@/features/guest/menu-cards"
import { GUEST_MENU } from "@/features/guest/operations"
import type { GuestMenuItem } from "@/features/guest/operations"
import { cn } from "@/lib/utils"
import "@/features/guest/guest.css"

loadLocalFonts()

const THEME_FIELDS = `preset accent layout corners font`

export const GUEST_THEME_SETTING = gql`
  query GuestThemeSetting {
    restaurant {
      id
      slug
      name
      currency
      guestTheme { ${THEME_FIELDS} }
    }
  }
`
const SET_GUEST_THEME = gql`
  mutation SetGuestTheme($theme: GuestThemeInput) {
    setGuestTheme(theme: $theme) {
      id
      guestTheme { ${THEME_FIELDS} }
    }
  }
`

interface SettingData {
  restaurant: {
    id: string
    slug: string
    name: string
    currency: string
    guestTheme: GuestTheme | null
  }
}

const LAYOUTS: { value: GuestThemeLayout; label: string }[] = [
  { value: "LIST", label: "List" },
  { value: "GRID", label: "Photo grid" },
  { value: "POSTER", label: "Posters" },
]
const CORNERS: { value: GuestThemeCorners; label: string }[] = [
  { value: "ROUND", label: "Round" },
  { value: "SOFT", label: "Soft" },
  { value: "SQUARE", label: "Square" },
]
const FONTS = (Object.keys(GUEST_FONTS) as GuestThemeFont[]).map((value) => ({
  value,
  label: GUEST_FONTS[value].name,
}))

const sampleItem = (
  id: string,
  name: string,
  price: number,
  minutes: number
): GuestMenuItem => ({
  id,
  categoryId: "sample",
  name,
  description: null,
  price,
  preparationTimeMinutes: minutes,
  available: true,
  imageUrl: null,
  modifierGroups: [],
})
/** Shown until the restaurant has a menu of its own. */
const SAMPLE_ITEMS = [
  sampleItem("1", "Grilled chicken", 6500, 20),
  sampleItem("2", "House burger", 5500, 15),
  sampleItem("3", "Fresh juice", 2500, 5),
  sampleItem("4", "Chocolate cake", 3000, 5),
]

const clean = ({ preset, accent, layout, corners, font }: GuestTheme) => ({
  preset,
  accent,
  layout,
  corners,
  font,
})

/** How the QR ordering menu looks: a theme, then small changes to it. */
export function GuestThemeSetting({ canManage }: { canManage: boolean }) {
  const { t } = useLanguage()
  const { data, error: loadError } = useQuery<SettingData>(GUEST_THEME_SETTING)
  const [save, { loading: saving }] = useMutation(SET_GUEST_THEME)
  const [draft, setDraft] = useState<GuestTheme | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  if (loadError && !data)
    return (
      <p className="text-sm text-muted-foreground">
        {t("The menu theme could not be loaded. Refresh to try again.")}
      </p>
    )
  if (!data) return <div className="h-80 animate-pulse rounded-lg bg-muted" />

  const { restaurant } = data
  const current = clean(restaurant.guestTheme ?? CLASSIC_THEME)
  const theme = draft ?? current
  const resolved = resolveGuestTheme(theme)
  const changed = JSON.stringify(theme) !== JSON.stringify(current)
  const preset = GUEST_PRESETS[resolved.preset]

  const change = (part: Partial<GuestTheme>) => {
    setSaved(false)
    setError(null)
    setDraft({ ...theme, ...part })
  }
  const submit = async () => {
    setError(null)
    try {
      await save({ variables: { theme } })
      setDraft(null)
      setSaved(true)
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : t("Could not save.")
      )
    }
  }

  return (
    <section className="@container border-b border-border pb-6">
      <h3 className="text-sm font-medium">{t("Menu theme")}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {t(
          "How your menu looks when guests scan a QR code. Nothing changes for them until you save."
        )}
      </p>
      <div className="mt-4 grid gap-6 @xl:grid-cols-[minmax(0,1fr)_17rem]">
        <fieldset disabled={!canManage || saving} className="min-w-0 space-y-5">
          <div
            role="radiogroup"
            aria-label={t("Theme")}
            className="grid grid-cols-2 gap-2"
          >
            {(Object.keys(GUEST_PRESETS) as GuestThemePreset[]).map((id) => {
              const option = GUEST_PRESETS[id]
              const on = resolved.preset === id
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() =>
                    // A new theme starts from its own colours and layout.
                    change({ ...CLASSIC_THEME, preset: id })
                  }
                  className={cn(
                    "rounded-lg border p-2.5 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                    on ? "border-primary ring-1 ring-primary" : "border-border"
                  )}
                >
                  <span
                    aria-hidden
                    className="mb-2 flex h-10 gap-1 rounded-md border border-black/10 p-1.5"
                    style={{ backgroundColor: option.surface }}
                  >
                    {(
                      option.tints?.slice(0, 3).map(([tint]) => tint) ?? [
                        "#e5e5e5",
                        "#e5e5e5",
                        "#e5e5e5",
                      ]
                    ).map((tint, index) => (
                      <span
                        key={index}
                        className="flex-1 rounded-sm"
                        style={{ backgroundColor: tint }}
                      />
                    ))}
                    <span
                      className="w-3 rounded-sm"
                      style={{ backgroundColor: option.accent }}
                    />
                  </span>
                  <span className="block text-sm font-medium">
                    {t(option.name)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {t(option.description)}
                  </span>
                </button>
              )
            })}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium">{t("Button colour")}</p>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label={t("Button colour")}
                value={theme.accent ?? preset.accent}
                onChange={(event) => change({ accent: event.target.value })}
                className="h-9 w-14 cursor-pointer rounded-md border border-border bg-transparent p-1"
              />
              <span className="text-xs text-muted-foreground uppercase">
                {theme.accent ?? preset.accent}
              </span>
              {theme.accent ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => change({ accent: null })}
                >
                  {t("Use the theme's colour")}
                </Button>
              ) : null}
            </div>
            {resolved.faintAccent ? (
              <p className="mt-1.5 text-xs text-warning-foreground">
                {t(
                  "This colour is close to the page colour, so buttons will be harder to spot. A stronger one works better."
                )}
              </p>
            ) : null}
          </div>

          <Choice
            label={t("Items")}
            options={LAYOUTS}
            value={theme.layout ?? preset.layout}
            onChange={(layout) => change({ layout })}
          />
          <Choice
            label={t("Corners")}
            options={CORNERS}
            value={theme.corners ?? preset.corners}
            onChange={(corners) => change({ corners })}
          />
          <Choice
            label={t("Font")}
            options={FONTS}
            value={theme.font ?? "MODERN"}
            onChange={(font) => change({ font })}
          />

          {canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                disabled={!changed || saving}
                onClick={() => void submit()}
              >
                {t(saving ? "Saving…" : "Save theme")}
              </Button>
              {changed ? (
                <Button variant="ghost" onClick={() => setDraft(null)}>
                  {t("Undo changes")}
                </Button>
              ) : null}
              {saved ? (
                <span
                  role="status"
                  className="flex items-center gap-1.5 text-xs"
                >
                  <CheckCircleIcon weight="fill" className="size-4" />
                  {t("Saved. Guests see it now.")}
                </span>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("Only managers and owners can change branding.")}
            </p>
          )}
          {error ? (
            <p
              role="alert"
              className="flex items-center gap-1.5 text-xs text-destructive"
            >
              <WarningCircleIcon className="size-3.5" weight="fill" />
              {error}
            </p>
          ) : null}
        </fieldset>
        <ThemePreview
          theme={theme}
          name={restaurant.name}
          slug={restaurant.slug}
          currency={restaurant.currency}
        />
      </div>
    </section>
  )
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  const { t } = useLanguage()
  return (
    <div role="radiogroup" aria-label={label}>
      <p className="mb-1.5 text-xs font-medium">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            role="radio"
            aria-checked={option.value === value}
            variant={option.value === value ? "default" : "outline"}
            onClick={() => onChange(option.value)}
          >
            {t(option.label)}
          </Button>
        ))}
      </div>
    </div>
  )
}

/** The guest menu in miniature, using the restaurant's own items. */
function ThemePreview(props: {
  theme: GuestTheme
  name: string
  slug: string
  currency: string
}) {
  const [client] = useState(createGuestApolloClient)
  return (
    <ApolloProvider client={client}>
      <PreviewPhone {...props} />
    </ApolloProvider>
  )
}

function PreviewPhone({
  theme,
  name,
  slug,
  currency,
}: {
  theme: GuestTheme
  name: string
  slug: string
  currency: string
}) {
  const { t } = useLanguage()
  const { data } = useQuery(GUEST_MENU, { variables: { slug } })
  const resolved = resolveGuestTheme(theme)
  const items = useMemo(() => {
    const own = (data?.guestMenu.items ?? []).filter((item) => item.available)
    const best = [...own].sort(
      (a, b) => Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl))
    )
    return best.length > 0 ? best.slice(0, 4) : SAMPLE_ITEMS
  }, [data])
  return (
    <div className="@xl:sticky @xl:top-0 @xl:self-start">
      <p className="mb-1.5 text-xs font-medium">{t("Preview")}</p>
      <div
        inert
        data-testid="theme-preview"
        data-guest-themed={resolved.preset === "CLASSIC" ? undefined : ""}
        style={resolved.style}
        className="guest-app h-[30rem] overflow-hidden rounded-[1.75rem] border-4 border-black bg-white text-neutral-900"
      >
        <div className="p-4">
          <p className="font-heading text-2xl leading-tight">{name}</p>
          <div className="mt-3 rounded-2xl border border-neutral-200 p-3">
            <p className="font-heading text-base">{t("Being prepared")}</p>
            <div className="mt-2 flex gap-1">
              {[true, true, false, false].map((on, index) => (
                <span
                  key={index}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    on ? "bg-guest-accent" : "bg-neutral-200"
                  )}
                />
              ))}
            </div>
          </div>
          <span className="mt-3 flex h-10 items-center justify-center rounded-full bg-guest-accent text-sm font-semibold text-guest-on-accent">
            {t("View order")}
          </span>
          <ItemList
            items={items}
            theme={resolved}
            currency={currency}
            canOrder
            badgeOf={() => null}
            onOpen={() => {}}
            onQuickAdd={() => () => {}}
          />
        </div>
      </div>
    </div>
  )
}
