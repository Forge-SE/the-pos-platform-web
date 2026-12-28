import { useQuery } from "@apollo/client/react"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react"
import type { ReactNode } from "react"

import { guestFrench } from "@/features/guest/guest-french"
import { GUEST_MENU_TRANSLATIONS } from "@/features/guest/operations"
import { cn } from "@/lib/utils"

/**
 * The languages guests can choose. To add one: add its code here, its texts
 * below, and its code in the API's menu languages.
 */
export const GUEST_LANGUAGES = { en: "English", fr: "Français" } as const
export type GuestLanguage = keyof typeof GUEST_LANGUAGES

const TEXTS: Record<Exclude<GuestLanguage, "en">, Record<string, string>> = {
  fr: guestFrench,
}

/** Puts an English text in the guest's language. {name} is filled from `values`. */
export type Translate = (
  english: string,
  values?: Record<string, string | number>
) => string

export function translator(language: GuestLanguage): Translate {
  const texts = language === "en" ? undefined : TEXTS[language]
  return (english, values = {}) => {
    const text =
      texts && Object.hasOwn(texts, english) ? texts[english] : english
    return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
      name in values ? String(values[name]) : whole
    )
  }
}

export const inEnglish = translator("en")

/** Marks a text that is translated where it is shown, so a test can check it has a translation. */
export const guestText = <T extends string>(english: T) => english

const STORAGE_KEY = "ovaal.guest.language"
const isGuestLanguage = (code: string | null): code is GuestLanguage =>
  code !== null && Object.hasOwn(GUEST_LANGUAGES, code)

/** What the guest chose on this phone, or else the first of its languages we have. */
export function readGuestLanguage(): GuestLanguage {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (isGuestLanguage(saved)) return saved
  } catch {
    // Storage unavailable; the phone's own language still works.
  }
  return (
    navigator.languages
      .map((tag) => tag.toLowerCase().split("-")[0])
      .find(isGuestLanguage) ?? "en"
  )
}

interface GuestLanguageValue {
  language: GuestLanguage
  setLanguage: (language: GuestLanguage) => void
  t: Translate
  /** The restaurant's own words, such as an item's name. Unchanged without a translation. */
  menuText: (original: string) => string
  showMenuOf: (slug: string) => void
}

const GuestLanguageContext = createContext<GuestLanguageValue>({
  language: "en",
  setLanguage: () => undefined,
  t: inEnglish,
  menuText: (original) => original,
  showMenuOf: () => undefined,
})

export function GuestLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState(readGuestLanguage)
  const [slug, showMenuOf] = useState("")
  // Apart from the menu, which shows as it is until this arrives or if it fails.
  const { data } = useQuery(GUEST_MENU_TRANSLATIONS, {
    variables: { slug, language },
    skip: !slug || language === "en",
  })
  const setLanguage = useCallback((next: GuestLanguage) => {
    setLanguageState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Storage unavailable; it still applies until the page is closed.
    }
  }, [])
  const value = useMemo(() => {
    const translations = new Map(
      language === "en"
        ? []
        : data?.guestMenuTranslations.map(({ source, text }) => [source, text])
    )
    return {
      language,
      setLanguage,
      t: translator(language),
      menuText: (original: string) => translations.get(original) ?? original,
      showMenuOf,
    }
  }, [language, setLanguage, data])
  return (
    <GuestLanguageContext.Provider value={value}>
      {children}
    </GuestLanguageContext.Provider>
  )
}

export const useGuestLanguage = () => useContext(GuestLanguageContext)

/** Says whose menu is on screen, so `menuText` has its translations. */
export function useMenuLanguage(slug: string) {
  const { showMenuOf } = useGuestLanguage()
  useEffect(() => showMenuOf(slug), [showMenuOf, slug])
}

/**
 * The restaurant's original words, under a translation of them. A translation
 * can be wrong, which matters to someone with an allergy, and staff know the
 * item by this name.
 */
export function OriginalText({
  of,
  className,
}: {
  of: string
  className?: string
}) {
  const { menuText } = useGuestLanguage()
  if (menuText(of) === of) return null
  return (
    <span
      lang="en"
      className={cn("block text-sm font-normal text-neutral-500", className)}
    >
      {of}
    </span>
  )
}

/** A small round button showing the language, over the phone's own list. */
export function LanguageSwitch() {
  const { language, setLanguage, t } = useGuestLanguage()
  return (
    <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-neutral-100 text-sm font-semibold text-neutral-800 has-focus-visible:ring-2 has-focus-visible:ring-neutral-900">
      <span aria-hidden>{language.toUpperCase()}</span>
      <select
        aria-label={t("Language")}
        value={language}
        onChange={(event) => setLanguage(event.target.value as GuestLanguage)}
        // 16px, or an iPhone zooms in when it opens.
        className="absolute inset-0 size-full cursor-pointer appearance-none text-base opacity-0"
      >
        {Object.entries(GUEST_LANGUAGES).map(([code, name]) => (
          <option key={code} value={code} lang={code}>
            {name}
          </option>
        ))}
      </select>
    </span>
  )
}
