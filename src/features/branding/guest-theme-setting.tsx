import { useMemo, useState } from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import {
  SAMPLE_COVER,
  previewMenu,
} from "@/features/branding/theme-preview-menu"
import { ThemePhone } from "@/features/branding/theme-phone"
import type { PhoneScreen } from "@/features/branding/theme-phone"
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
import { GUEST_MENU } from "@/features/guest/operations"
import { cn } from "@/lib/utils"
import "@/features/guest/guest.css"

const THEME_FIELDS = `preset accent layout corners font`

export const GUEST_THEME_SETTING = gql`
  query GuestThemeSetting {
    restaurant {
      id
      slug
      name
      currency
      logoUrl
      guestCoverUrl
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
    logoUrl: string | null
    guestCoverUrl: string | null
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
const SCREENS: { value: PhoneScreen; label: string }[] = [
  { value: "FRONT", label: "Front page" },
  { value: "DISHES", label: "Dishes" },
]
const FONTS = (Object.keys(GUEST_FONTS) as GuestThemeFont[]).map((value) => ({
  value,
  label: GUEST_FONTS[value].name,
}))

const clean = ({ preset, accent, layout, corners, font }: GuestTheme) => ({
  preset,
  accent,
  layout,
  corners,
  font,
})

/** How the QR ordering menu looks: a theme, then small changes to it. */
export function GuestThemeSetting({ canManage }: { canManage: boolean }) {
  // The preview reads the menu the way a guest's phone does.
  const [client] = useState(createGuestApolloClient)
  const { t } = useLanguage()
  const { data, error: loadError } = useQuery<SettingData>(GUEST_THEME_SETTING)
  const [save, { loading: saving }] = useMutation(SET_GUEST_THEME)
  const [draft, setDraft] = useState<GuestTheme | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [screen, setScreen] = useState<PhoneScreen>("FRONT")
  const slug = data?.restaurant.slug ?? ""
  const menu = useQuery(GUEST_MENU, {
    client,
    variables: { slug },
    skip: !slug,
  })
  const ownMenu = menu.data?.guestMenu
  const preview = useMemo(() => previewMenu(ownMenu), [ownMenu])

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

  const phone = {
    name: restaurant.name,
    logoUrl: restaurant.logoUrl,
    cover:
      restaurant.guestCoverUrl ??
      (preview.sample
        ? SAMPLE_COVER
        : (preview.categories[0]?.items[0]?.imageUrl ?? null)),
    currency: restaurant.currency,
    categories: preview.categories,
  }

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
    <section className="@container border-b border-border/70 py-6">
      <h3 className="text-sm font-medium">{t("Menu theme")}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {t(
          "How your menu looks when guests scan a QR code. Nothing changes for them until you save."
        )}
      </p>
      <div
        role="radiogroup"
        aria-label={t("Theme")}
        className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3"
      >
        {(Object.keys(GUEST_PRESETS) as GuestThemePreset[]).map((id) => {
          const option = GUEST_PRESETS[id]
          const on = resolved.preset === id
          return (
            <div
              key={id}
              className={cn(
                "relative flex flex-col items-center rounded-xl border px-2 pt-3 pb-2.5 text-center transition",
                on
                  ? "border-primary bg-primary/5 ring-1 ring-primary"
                  : "border-border hover:border-foreground/30"
              )}
            >
              <ThemePhone
                {...phone}
                theme={{ ...CLASSIC_THEME, preset: id }}
                screen="FRONT"
                width={100}
              />
              <p className="mt-2.5 text-sm font-medium">{t(option.name)}</p>
              {id === "CLASSIC" ? (
                <p className="text-[11px] text-muted-foreground">
                  {t("Default")}
                </p>
              ) : null}
              <button
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={t(option.name)}
                disabled={!canManage || saving}
                onClick={() => {
                  // A new theme starts from its own colours and layout.
                  change({ ...CLASSIC_THEME, preset: id })
                  setScreen("FRONT")
                }}
                className="absolute inset-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {t(preset.description)}
      </p>
      <div className="mt-5 grid gap-6 @lg:grid-cols-[minmax(0,1fr)_15.75rem]">
        <fieldset disabled={!canManage || saving} className="min-w-0 space-y-5">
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
                  "This colour is close to the colour behind it, so buttons will be harder to spot. A stronger one works better."
                )}
              </p>
            ) : null}
          </div>

          <Choice
            label={t("Items")}
            options={LAYOUTS}
            value={theme.layout ?? preset.layout}
            onChange={(layout) => {
              change({ layout })
              setScreen("DISHES")
            }}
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
        <div className="justify-self-center @lg:sticky @lg:top-0 @lg:self-start">
          <div className="mb-3 flex h-8 items-center justify-between gap-2">
            <p className="text-xs font-medium">{t("Preview")}</p>
            {resolved.paged ? (
              <div className="flex gap-1">
                {SCREENS.map(({ value, label }) => (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    aria-pressed={screen === value}
                    variant={screen === value ? "secondary" : "ghost"}
                    onClick={() => setScreen(value)}
                  >
                    {t(label)}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
          <div data-testid="theme-preview">
            <ThemePhone {...phone} theme={theme} screen={screen} width={250} />
          </div>
          {preview.sample && !menu.loading ? (
            <p className="mt-3 max-w-[250px] text-xs text-muted-foreground">
              {t(
                "Showing sample dishes. Your own appear here once four of them have photos."
              )}
            </p>
          ) : null}
        </div>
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
