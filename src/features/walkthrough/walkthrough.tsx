import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"

import { useLanguage } from "@/components/language-provider"
import { mobileNavigationFor } from "@/components/layout/mobile/mobile-navigation-model"
import { Button } from "@/components/ui/button"
import type { AccessTokenProfile } from "@/lib/auth-token"
import type { HasFeature } from "@/lib/plan-access"
import { useMediaQuery } from "@/lib/use-media-query"
import { walkthroughStepsFor } from "./steps"
import type { WalkthroughStep } from "./steps"
import { rememberWalkthrough, walkthroughSeen } from "./walkthrough-memory"

/** How often to look for a quiet moment to open for the first time. */
export const QUIET_CHECK_MS = 1_000
const GAP = 16

/** Dialogs (payment, PIN approval), menus and waiting delivery orders. */
function somethingOpen() {
  return [
    ...document.querySelectorAll(
      "[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[data-urgent]"
    ),
  ].some((element) => !element.closest("[data-walkthrough],[hidden]"))
}

function watchPage(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.body, { childList: true, subtree: true })
  return () => observer.disconnect()
}

function typing() {
  return Boolean(
    document.activeElement?.closest(
      "input,textarea,select,[contenteditable=true]"
    )
  )
}

/** The navigation item on screen now: the sidebar's or the phone bar's. */
function findTarget(to: string | undefined) {
  if (!to) return null
  return (
    [...document.querySelectorAll<HTMLElement>("[data-nav]")].find(
      (element) =>
        element.dataset.nav === to && element.getClientRects().length > 0
    ) ?? null
  )
}

/**
 * A short tour of the screens someone uses. It opens by itself the first time
 * they sign in on a device, and again from the profile menu. It never covers
 * the page: everything behind it still works.
 */
export function Walkthrough({
  profile,
  has,
  ready,
  blocked,
  replay,
}: {
  profile: AccessTokenProfile
  has: HasFeature
  /** The plan is known, so no locked screen is shown by mistake. */
  ready: boolean
  /** Fullscreen, where the navigation is hidden. */
  blocked: boolean
  /** Goes up each time someone asks to see it again. */
  replay: number
}) {
  const [index, setIndex] = useState<number | null>(null)
  const steps = useMemo(() => walkthroughStepsFor(profile, has), [profile, has])
  const open = index !== null

  const replayed = useRef(replay)
  useEffect(() => {
    if (replayed.current === replay) return
    replayed.current = replay
    setIndex(0)
  }, [replay])

  useEffect(() => {
    if (!ready || blocked || open || !steps.length) return
    if (walkthroughSeen(profile.sub)) return
    const timer = window.setInterval(() => {
      if (!somethingOpen() && !typing()) setIndex(0)
    }, QUIET_CHECK_MS)
    return () => window.clearInterval(timer)
  }, [ready, blocked, open, steps.length, profile.sub])

  const close = useCallback(() => {
    rememberWalkthrough(profile.sub)
    setIndex(null)
  }, [profile.sub])

  if (index === null || blocked || !steps.length) return null
  // A role or plan change can shorten the tour while it is open.
  const current = Math.min(index, steps.length - 1)
  return (
    <WalkthroughCard
      profile={profile}
      step={steps[current]}
      position={current + 1}
      count={steps.length}
      onMove={(by) => setIndex(current + by)}
      onClose={close}
    />
  )
}

function WalkthroughCard({
  profile,
  step,
  position,
  count,
  onMove,
  onClose,
}: {
  profile: AccessTokenProfile
  step: WalkthroughStep
  position: number
  count: number
  onMove: (by: 1 | -1) => void
  onClose: () => void
}) {
  const { t } = useLanguage()
  const id = useId()
  const compact = useMediaQuery("(max-width: 1023px)")
  const paused = useSyncExternalStore(watchPage, somethingOpen, () => false)
  const card = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<Element | null>(null)
  const focused = useRef(false)
  const [place, setPlace] = useState<{ target: DOMRect; top: number } | null>(
    null
  )
  const last = position === count
  // On a phone, whatever isn't in the bar is under More.
  const underMore =
    compact &&
    step.to !== undefined &&
    !mobileNavigationFor(profile).some(
      (item) => item.to === step.to && !item.desk
    )

  // A long step may have been scrolled; the next one starts at its top.
  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0
  }, [step.id])

  useLayoutEffect(() => {
    if (paused) return
    const target = findTarget(step.to)
    target?.scrollIntoView({ block: "nearest" })
    const update = () => {
      const rect = findTarget(step.to)?.getBoundingClientRect()
      const height = card.current?.offsetHeight ?? 0
      setPlace(
        rect
          ? {
              target: rect,
              top: Math.max(
                GAP,
                Math.min(rect.top, window.innerHeight - height - GAP)
              ),
            }
          : null
      )
    }
    update()
    window.addEventListener("resize", update)
    window.addEventListener("scroll", update, true)
    const resize =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update)
    if (target) {
      resize?.observe(target)
      // A notice above the sidebar moves its items without resizing them.
      const sidebar = target.closest("aside")
      if (sidebar) resize?.observe(sidebar)
    }
    return () => {
      window.removeEventListener("resize", update)
      window.removeEventListener("scroll", update, true)
      resize?.disconnect()
    }
  }, [step.to, step.id, paused, compact])

  // Once, when it opens: coming back after a dialog must not take the focus.
  useEffect(() => {
    if (paused || focused.current) return
    focused.current = true
    returnTo.current = document.activeElement
    card.current?.focus({ preventScroll: true })
  }, [paused])

  // Back disappears on the first step, and would take the focus with it.
  const shown = useRef(step.id)
  useEffect(() => {
    if (shown.current === step.id) return
    shown.current = step.id
    if (document.activeElement === document.body) next.current?.focus()
  }, [step.id])

  const close = useCallback(() => {
    const inside = card.current?.contains(document.activeElement)
    onClose()
    if (inside && returnTo.current instanceof HTMLElement)
      returnTo.current.focus({ preventScroll: true })
  }, [onClose])

  useEffect(() => {
    if (paused) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) close()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [paused, close])

  if (paused) return null
  const beside = place && !compact

  return (
    <div data-walkthrough="">
      {place && (
        <div
          aria-hidden="true"
          data-testid="walkthrough-highlight"
          className="motion-fade pointer-events-none fixed z-[61] rounded-lg ring-3 ring-ring"
          style={{
            top: place.target.top,
            left: place.target.left,
            width: place.target.width,
            height: place.target.height,
          }}
        />
      )}
      <div
        ref={card}
        role="dialog"
        aria-modal="false"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-body`}
        tabIndex={-1}
        className={`motion-enter fixed z-[61] flex max-h-[min(32rem,calc(100dvh-var(--mobile-nav-clearance,0px)-2rem))] flex-col rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
          beside
            ? "w-80"
            : "inset-x-4 bottom-[calc(var(--mobile-nav-clearance,0px)+0.5rem)] mx-auto max-w-sm lg:bottom-6"
        }`}
        style={
          beside
            ? { top: place.top, left: place.target.right + GAP }
            : undefined
        }
      >
        <div
          ref={content}
          aria-live="polite"
          className="min-h-0 overflow-y-auto"
        >
          <p className="text-xs font-medium text-muted-foreground tabular-nums">
            {position} {t("of")} {count}
          </p>
          <h2
            id={`${id}-title`}
            className="mt-1 text-base font-semibold tracking-tight"
          >
            {t(step.title)}
          </h2>
          <div
            id={`${id}-body`}
            className="mt-1.5 text-sm leading-6 text-muted-foreground"
          >
            <p>{t(step.body)}</p>
            {step.tips.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {step.tips.map((tip) => (
                  <li key={tip}>{t(tip)}</li>
                ))}
              </ul>
            )}
            {underMore && <p>{t("You’ll find it under More.")}</p>}
          </div>
        </div>
        <div className="mt-4 flex shrink-0 items-center gap-2">
          {!last && (
            <Button variant="ghost" className="-ml-3 h-11" onClick={close}>
              {t("Skip")}
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            {position > 1 && (
              <Button
                variant="outline"
                className="h-11"
                onClick={() => onMove(-1)}
              >
                {t("Back")}
              </Button>
            )}
            <Button
              ref={next}
              className="h-11"
              onClick={() => (last ? close() : onMove(1))}
            >
              {t(last ? "Done" : "Next")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
