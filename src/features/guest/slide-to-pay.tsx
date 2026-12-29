import { useEffect, useRef, useState } from "react"
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion"
import { ArrowRightIcon, CircleNotchIcon } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import { useGuestLanguage } from "@/features/guest/guest-language"

const KNOB = 48
const PAD = 4
/** How far the knob must travel, as a share of the track, to count. */
export const CONFIRM_AT = 0.85

export function reachedEnd(offset: number, travel: number): boolean {
  return travel > 0 && offset >= travel * CONFIRM_AT
}

/**
 * Slide to pay: a deliberate gesture so a stray tap never starts a payment.
 * Keyboard and screen reader users press the knob (Enter or Space) instead.
 */
export function SlideToPay({
  label,
  busyLabel,
  busy = false,
  disabled = false,
  onConfirm,
  className,
}: {
  label: string
  busyLabel?: string
  busy?: boolean
  disabled?: boolean
  onConfirm: () => void
  className?: string
}) {
  const { t } = useGuestLanguage()
  const busyText = busyLabel ?? t("Opening payment…")
  const track = useRef<HTMLDivElement>(null)
  const [travel, setTravel] = useState(0)
  const x = useMotionValue(0)
  const reduced = useReducedMotion()
  const fill = useTransform(x, (value) => value + KNOB + PAD * 2)
  const hint = useTransform(x, [0, Math.max(1, travel * 0.6)], [1, 0])

  useEffect(() => {
    const element = track.current
    if (!element) return
    const measure = () =>
      setTravel(Math.max(0, element.clientWidth - KNOB - PAD * 2))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Back to the start once a payment attempt ends (failed or cancelled).
  useEffect(() => {
    if (!busy) void animate(x, 0, { duration: reduced ? 0 : 0.25 })
  }, [busy, reduced, x])

  const confirm = () => {
    if (disabled || busy) return
    // Safari on iPhone has no vibration API.
    if ("vibrate" in navigator) navigator.vibrate(12)
    void animate(x, travel, { duration: reduced ? 0 : 0.15 })
    onConfirm()
  }

  const locked = disabled || busy

  return (
    <div
      ref={track}
      className={cn(
        "relative h-14 w-full overflow-hidden rounded-full bg-guest-accent text-guest-on-accent select-none",
        disabled && "opacity-50",
        className
      )}
    >
      <motion.div
        aria-hidden
        style={{ width: fill }}
        className="absolute inset-y-0 left-0 rounded-full bg-guest-on-accent/15"
      />
      <motion.span
        aria-hidden
        style={{ opacity: busy ? 1 : hint }}
        className="guest-slide-label pointer-events-none absolute inset-0 flex items-center justify-center pl-12 text-[15px] font-semibold"
      >
        {busy ? busyText : label}
      </motion.span>
      <motion.button
        type="button"
        aria-label={busy ? busyText : label}
        disabled={locked}
        drag={locked ? false : "x"}
        dragConstraints={{ left: 0, right: travel }}
        dragElastic={0}
        dragMomentum={false}
        style={{ x }}
        onDragEnd={() => {
          if (reachedEnd(x.get(), travel)) confirm()
          else void animate(x, 0, { duration: reduced ? 0 : 0.25 })
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            confirm()
          }
        }}
        className="absolute top-1 left-1 grid size-12 cursor-grab touch-none place-items-center rounded-full bg-guest-on-accent text-guest-accent shadow-md outline-none focus-visible:ring-4 focus-visible:ring-guest-on-accent/40 active:cursor-grabbing disabled:cursor-default"
      >
        {busy ? (
          <CircleNotchIcon
            weight="bold"
            className="size-5 animate-spin motion-reduce:animate-none"
          />
        ) : (
          <ArrowRightIcon weight="bold" className="size-5" />
        )}
      </motion.button>
    </div>
  )
}
