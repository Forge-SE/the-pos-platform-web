import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/*
 * Small drawings for paying together. They use the guest theme's own colours,
 * so they suit every restaurant's menu, and are hidden from screen readers.
 */
function Art({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 96 72"
      fill="none"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0 stroke-neutral-900", className)}
    >
      {children}
    </svg>
  )
}

const soft = "fill-neutral-200 stroke-none"
const paper = "fill-white"
const accent = "fill-guest-accent stroke-none"

/** A pizza with one slice pulled out. */
export function EqualArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <ellipse cx="46" cy="63" rx="30" ry="4" className={soft} />
      <path d="M46 36 V12 A24 24 0 1 0 66.8 48 Z" className={paper} />
      <path d="M46 36 25.2 48M46 36 25.2 24" />
      <circle cx="33" cy="36" r="2.5" className={accent} />
      <circle cx="42" cy="51" r="2.5" className={accent} />
      <circle cx="40" cy="21" r="2.5" className={accent} />
      <g className="guest-art-slice">
        <path d="M53 32 V8 A24 24 0 0 1 73.8 44 Z" className={paper} />
        <circle cx="62" cy="24" r="2.5" className={accent} />
      </g>
    </Art>
  )
}

/** A steaming bowl and a drink. */
export function ItemsArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <ellipse cx="48" cy="63" rx="36" ry="4" className={soft} />
      <path
        d="M12 34 H56 C56 50 47 60 34 60 S12 50 12 34 Z"
        className={paper}
      />
      <path
        d="M17 42 H51 C49 52 43 57 34 57 S19 52 17 42 Z"
        className={accent}
      />
      <path d="M26 25 c-4 -5 4 -7 0 -13" className="guest-art-steam" />
      <path
        d="M40 25 c-4 -5 4 -7 0 -13"
        className="guest-art-steam [animation-delay:600ms]"
      />
      <path d="M66 28 H86 L83 60 H69 Z" className={paper} />
      <path d="M67.5 42 H84.5 L83 58 H69.2 Z" className={soft} />
      <path d="M78 28 82 14 H87" />
    </Art>
  )
}

/** A banknote with coins in front. */
export function AmountArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <ellipse cx="48" cy="63" rx="34" ry="4" className={soft} />
      <rect x="14" y="18" width="60" height="34" rx="5" className={paper} />
      <circle cx="44" cy="35" r="8" className="fill-neutral-200" />
      <path d="M22 26 h4 M62 44 h4" />
      <g className="guest-art-coin">
        <circle cx="72" cy="48" r="12" className={paper} />
        <circle cx="72" cy="48" r="6" className={accent} />
      </g>
    </Art>
  )
}

/** Two glasses meeting, for a bill that is paid. */
export function PaidArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <ellipse cx="48" cy="65" rx="30" ry="4" className={soft} />
      <g className="guest-art-left">
        <path d="M22 16 H42 L39 38 A8 8 0 0 1 25 38 Z" className={paper} />
        <path d="M24 27 H40.5 L39 37 A7 7 0 0 1 26 37 Z" className={accent} />
        <path d="M32 46 V60 M25 60 H39" />
      </g>
      <g className="guest-art-right">
        <path d="M54 16 H74 L71 38 A8 8 0 0 1 57 38 Z" className={paper} />
        <path d="M55.5 27 H72 L71 37 A7 7 0 0 1 57.5 37 Z" className={accent} />
        <path d="M64 46 V60 M57 60 H71" />
      </g>
      <path d="M48 4 V10 M39 6 41 11 M57 6 55 11" className="motion-fade" />
    </Art>
  )
}

const point = (angle: number, radius: number) =>
  `${(80 + radius * Math.sin(angle)).toFixed(2)} ${(80 - radius * Math.cos(angle)).toFixed(2)}`

/**
 * The bill as a ring with a slice for each person: taken ones filled in, this
 * guest's lifted out, the rest waiting.
 */
export function SplitRing({
  people,
  taken,
  children,
}: {
  people: number
  taken: number
  children: ReactNode
}) {
  const slice = (Math.PI * 2) / people
  const gap = Math.min(0.1, slice / 5)
  return (
    <div className="relative mx-auto size-52">
      <svg aria-hidden viewBox="0 0 160 160" fill="none" className="size-full">
        {Array.from({ length: people }, (_, index) => {
          const from = index * slice + gap / 2
          const to = (index + 1) * slice - gap / 2
          const middle = (from + to) / 2
          const mine = index === taken
          return (
            <path
              // Drawn afresh when the number of people changes.
              key={`${people}-${index}`}
              d={`M${point(from, 66)} A66 66 0 ${to - from > Math.PI ? 1 : 0} 1 ${point(to, 66)}`}
              strokeWidth={14}
              style={{
                translate: mine
                  ? `${(6 * Math.sin(middle)).toFixed(1)}px ${(-6 * Math.cos(middle)).toFixed(1)}px`
                  : "0px 0px",
                animationDelay: `${index * 20}ms`,
              }}
              data-share={index < taken ? "taken" : mine ? "mine" : "open"}
              className={cn(
                "motion-fade transition-[translate] duration-(--motion-slow)",
                index < taken
                  ? "stroke-emerald-500"
                  : mine
                    ? "stroke-guest-accent"
                    : "stroke-neutral-200"
              )}
            />
          )
        })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        {children}
      </div>
    </div>
  )
}
