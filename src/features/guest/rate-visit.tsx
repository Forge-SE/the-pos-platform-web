import { useEffect, useState } from "react"
import { useMutation } from "@apollo/client/react"
import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  StarIcon,
} from "@phosphor-icons/react"

import { guestText, useGuestLanguage } from "@/features/guest/guest-language"
import {
  GuestButton,
  GuestError,
  GuestSheet,
  errorMessage,
} from "@/features/guest/guest-sheet"
import { GOOGLE_REVIEW_OPENED, RATE_VISIT } from "@/features/guest/operations"
import type { GuestRatingTag } from "@/features/guest/operations"
import { cn } from "@/lib/utils"

const WORDS = [
  "",
  guestText("Poor"),
  guestText("Not great"),
  guestText("Okay"),
  guestText("Good"),
  guestText("Great"),
]
const TAGS: { value: GuestRatingTag; label: string }[] = [
  { value: "FOOD", label: guestText("Food") },
  { value: "DRINKS", label: guestText("Drinks") },
  { value: "SERVICE", label: guestText("Service") },
  { value: "WAIT_TIME", label: guestText("Wait time") },
]
/** The API tells the manager about ratings this low. */
const LOW_STARS = 3

/** Long enough to read "Payment received" before the drawer covers it. */
const OPEN_AFTER_MS = 1_200

const closedKey = (reference: string) => `ovaal.rating-closed.${reference}`

/**
 * After paying: a drawer asking how it was. One tap is enough. Closing it
 * leaves a button on the page, and it doesn't open by itself again.
 */
export function RateVisit({
  reference,
  googleReviewUrl,
}: {
  reference: string
  googleReviewUrl?: string | null
}) {
  const { t } = useGuestLanguage()
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const [stars, setStars] = useState(0)
  const [tags, setTags] = useState<GuestRatingTag[]>([])
  const [comment, setComment] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [send, { loading }] = useMutation(RATE_VISIT)
  const low = stars <= LOW_STARS

  useEffect(() => {
    if (sessionStorage.getItem(closedKey(reference))) return
    const timer = setTimeout(() => setOpen(true), OPEN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [reference])

  function changeOpen(next: boolean) {
    setOpen(next)
    if (!next) sessionStorage.setItem(closedKey(reference), "1")
  }

  async function submit() {
    setError(null)
    try {
      await send({
        variables: { reference, stars, tags, comment: comment.trim() || null },
      })
      setSent(true)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <>
      {sent ? (
        googleReviewUrl ? (
          <GoogleReviewLink
            reference={reference}
            url={googleReviewUrl}
            className="motion-enter mt-6"
          />
        ) : null
      ) : (
        <GuestButton
          variant="secondary"
          className="motion-enter mt-6"
          onClick={() => setOpen(true)}
        >
          <StarIcon aria-hidden weight="bold" className="size-4" />
          {t("Rate your visit")}
        </GuestButton>
      )}
      <GuestSheet
        open={open}
        onOpenChange={changeOpen}
        title={sent ? t("Thanks for telling us") : t("How was it?")}
        description={sent ? undefined : t("Only the restaurant sees this.")}
        footer={
          sent ? (
            <GuestButton className="w-full" onClick={() => changeOpen(false)}>
              {t("Done")}
            </GuestButton>
          ) : stars > 0 ? (
            <GuestButton
              className="w-full"
              disabled={loading}
              onClick={() => void submit()}
            >
              {loading ? t("Sending…") : t("Send")}
            </GuestButton>
          ) : (
            <GuestButton
              variant="ghost"
              className="w-full"
              onClick={() => changeOpen(false)}
            >
              {t("Not now")}
            </GuestButton>
          )
        }
      >
        {sent ? (
          <div role="status" className="py-4 text-center">
            <CheckCircleIcon
              aria-hidden
              weight="fill"
              className="motion-success mx-auto size-14 text-emerald-500"
            />
            <p className="mt-3 text-neutral-600">
              {low
                ? t("We've let the manager know.")
                : t("The team will be glad to hear it.")}
            </p>
            {googleReviewUrl ? (
              <div className="mt-6 border-t border-neutral-200 pt-5">
                <p className="mb-3 text-sm text-neutral-600">
                  {t("You can also share your experience publicly.")}
                </p>
                <GoogleReviewLink
                  reference={reference}
                  url={googleReviewUrl}
                  className="w-full"
                />
              </div>
            ) : null}
          </div>
        ) : (
          <>
            <div
              role="radiogroup"
              aria-label={t("Your rating")}
              className="pt-2 text-center"
            >
              <div className="flex justify-center gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <label
                    key={value}
                    className="flex size-12 cursor-pointer items-center justify-center rounded-full transition active:scale-90 has-focus-visible:ring-2 has-focus-visible:ring-neutral-900 motion-reduce:transition-none"
                  >
                    <input
                      type="radio"
                      name="stars"
                      value={value}
                      checked={stars === value}
                      onChange={() => setStars(value)}
                      aria-label={t("{stars} out of 5, {word}", {
                        stars: value,
                        word: t(WORDS[value]),
                      })}
                      className="sr-only"
                    />
                    <StarIcon
                      aria-hidden
                      weight={value <= stars ? "fill" : "regular"}
                      className={cn(
                        "size-9",
                        value <= stars
                          ? "motion-success text-amber-500"
                          : "text-neutral-400"
                      )}
                    />
                  </label>
                ))}
              </div>
              <p aria-hidden className="mt-1 h-5 text-sm font-semibold">
                {t(WORDS[stars])}
              </p>
            </div>

            {stars > 0 ? (
              <div className="motion-enter mt-4 space-y-3 text-left">
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">
                    {low ? t("What could be better?") : t("What did you like?")}
                  </legend>
                  <div className="flex flex-wrap gap-1.5">
                    {TAGS.map(({ value, label }) => {
                      const chosen = tags.includes(value)
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={chosen}
                          onClick={() =>
                            setTags(
                              chosen
                                ? tags.filter((tag) => tag !== value)
                                : [...tags, value]
                            )
                          }
                          className={cn(
                            "h-11 rounded-full border px-4 text-sm font-semibold",
                            chosen
                              ? "border-neutral-900 bg-neutral-900 text-white"
                              : "border-neutral-200 bg-white"
                          )}
                        >
                          {t(label)}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
                <textarea
                  aria-label={t("Anything else? (optional)")}
                  placeholder={t("Anything else? (optional)")}
                  rows={2}
                  maxLength={500}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  className="ph-no-capture w-full resize-none rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-base outline-none focus:border-neutral-900"
                />
                <GuestError message={error} />
              </div>
            ) : null}
          </>
        )}
      </GuestSheet>
    </>
  )
}

/**
 * Shown the same way to everyone who rates. Google doesn't allow asking only
 * happy guests, so never make this depend on the stars.
 */
function GoogleReviewLink({
  reference,
  url,
  className,
}: {
  reference: string
  url: string
  className?: string
}) {
  const { t } = useGuestLanguage()
  const [opened] = useMutation(GOOGLE_REVIEW_OPENED)
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      // Counting it must never get in the guest's way.
      onClick={() =>
        void opened({ variables: { reference } }).catch(() => undefined)
      }
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 rounded-full border border-neutral-200 bg-white px-5 text-[15px] font-semibold text-neutral-900 transition active:scale-[0.98]",
        className
      )}
    >
      {t("Leave a Google review")}
      <ArrowSquareOutIcon aria-hidden weight="bold" className="size-4" />
      <span className="sr-only">{t("(opens in a new tab)")}</span>
    </a>
  )
}
