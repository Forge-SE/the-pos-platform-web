import { readGuestLanguage, translator } from "@/features/guest/guest-language"

/** Where a guest lands after paying on a page that staff showed them. They may have no account here. */
export function GuestThanks() {
  const language = readGuestLanguage()
  const t = translator(language)
  return (
    <main
      lang={language}
      className="flex min-h-dvh flex-col items-center justify-center gap-2 px-6 text-center"
    >
      <h1 className="text-2xl font-semibold">{t("Thank you")}</h1>
      <p className="max-w-xs text-muted-foreground">
        {t(
          "Your server will see the payment on their phone as soon as it goes through. You can close this page."
        )}
      </p>
    </main>
  )
}
