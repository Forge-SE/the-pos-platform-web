import { Dialog } from "@base-ui/react/dialog"
import { ArrowLeftIcon, XIcon } from "@phosphor-icons/react"
import type { ButtonHTMLAttributes, ReactNode } from "react"
import { cn } from "@/lib/utils"
import { guestText, useGuestLanguage } from "@/features/guest/guest-language"

/**
 * A bottom sheet for the guest app: slides up over the menu on a phone and
 * sits as a centred card on wider screens.
 */
export function GuestSheet({
  open,
  onOpenChange,
  title,
  description,
  onBack,
  children,
  footer,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  /** Shows a back button beside the title. */
  onBack?: () => void
  children: ReactNode
  footer?: ReactNode
  className?: string
}) {
  const { t, language } = useGuestLanguage()
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="guest-backdrop fixed inset-0 z-[90] bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Popup
          lang={language}
          className={cn(
            "guest-sheet guest-app fixed inset-x-0 bottom-0 z-[91] mx-auto flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-[28px] bg-white text-neutral-900 shadow-2xl outline-none sm:bottom-6 sm:rounded-[28px]",
            className
          )}
        >
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-neutral-200 sm:hidden" />
          <div className="flex items-start gap-3 px-5 pt-3 pb-2">
            {onBack ? (
              <button
                type="button"
                aria-label={t("Back")}
                onClick={onBack}
                className="motion-enter grid size-9 shrink-0 place-items-center rounded-full bg-neutral-100 text-neutral-700 transition active:scale-95"
              >
                <ArrowLeftIcon weight="bold" className="size-4" />
              </button>
            ) : null}
            <div className="min-w-0 flex-1">
              <Dialog.Title className="font-heading text-xl font-bold tracking-tight">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-0.5 text-sm text-neutral-500">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close
              aria-label={t("Close")}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-neutral-100 text-neutral-700 transition active:scale-95"
            >
              <XIcon weight="bold" className="size-4" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
            {children}
          </div>
          {footer ? (
            <div className="shrink-0 border-t border-neutral-100 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function GuestButton({
  children,
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger"
}) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        variant === "primary" && "bg-guest-accent text-guest-on-accent",
        variant === "secondary" &&
          "border border-neutral-200 bg-white text-neutral-900",
        variant === "ghost" && "text-neutral-700",
        variant === "danger" && "bg-red-50 text-red-700",
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export function GuestError({ message }: { message: string | null }) {
  const { t } = useGuestLanguage()
  if (!message) return null
  return (
    <p
      role="alert"
      className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {t(message)}
    </p>
  )
}

/** For showing through `t`: the API's message when it is meant for people, a calm default otherwise. */
export function errorMessage(error: unknown): string {
  const graphQlErrors = (error as { errors?: { message?: string }[] }).errors
  const message =
    graphQlErrors?.[0]?.message ?? (error as { message?: string }).message
  if (!message || /fetch|network|failed to/i.test(message))
    return guestText(
      "We couldn't reach the restaurant. Check your connection and try again."
    )
  return message
}
