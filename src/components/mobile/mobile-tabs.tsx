import { useEffect, useId, useRef, useState } from "react"
import { LayoutGroup, motion, useReducedMotion } from "framer-motion"
import { useLanguage } from "@/components/language-provider"
import {
  mobileSpring,
  mobileInstant,
} from "@/components/layout/mobile/mobile-motion"

export function MobileTabs({
  items,
  value,
  onChange,
  label,
  compact = false,
}: {
  /** `count` shows as a small number after the label. */
  items: ReadonlyArray<{ id: string; label: string; count?: number }>
  value: string
  onChange: (id: string) => void
  label: string
  /** Tighter tabs and no scrollbar, for narrow columns. */
  compact?: boolean
}) {
  const { t } = useLanguage()
  const id = useId()
  const reduced = useReducedMotion()
  const scroller = useRef<HTMLDivElement>(null)
  // Which edges have tabs hidden past them. A fade on that edge shows the
  // row scrolls; without it, a cut-off last tab looked like the whole set.
  const [more, setMore] = useState({ start: false, end: false })

  useEffect(() => {
    const node = scroller.current
    if (!node) return
    const update = () => {
      const max = node.scrollWidth - node.clientWidth
      setMore({ start: node.scrollLeft > 1, end: node.scrollLeft < max - 1 })
    }
    update()
    node.addEventListener("scroll", update, { passive: true })
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update)
    observer?.observe(node)
    // Counts come and go, which changes the tabs but not the row itself.
    for (const tab of node.children) observer?.observe(tab)
    return () => {
      node.removeEventListener("scroll", update)
      observer?.disconnect()
    }
  }, [items.length])

  useEffect(() => {
    const selected = scroller.current?.querySelector<HTMLElement>(
      '[aria-pressed="true"]'
    )
    // jsdom has no scrollIntoView.
    if (selected && "scrollIntoView" in selected) {
      selected.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: reduced ? "auto" : "smooth",
      })
    }
  }, [value, reduced])

  const fade = 24
  const mask =
    more.start || more.end
      ? `linear-gradient(to right, ${more.start ? "transparent" : "#000"} 0, #000 ${more.start ? fade : 0}px, #000 calc(100% - ${more.end ? fade : 0}px), ${more.end ? "transparent" : "#000"} 100%)`
      : undefined
  return (
    <LayoutGroup id={id}>
      <div
        ref={scroller}
        role="group"
        aria-label={t(label)}
        data-overflow-start={more.start || undefined}
        data-overflow-end={more.end || undefined}
        style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
        className={`mobile-segmented-control flex gap-1 overflow-x-auto rounded-xl bg-muted p-1 ${compact ? "[scrollbar-width:none]" : ""}`}
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={value === item.id}
            onClick={() => onChange(item.id)}
            className={`relative isolate min-h-11 flex-1 shrink-0 rounded-lg ${compact ? "px-1.5" : "px-3"} text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ring ${value === item.id ? "text-foreground" : "text-muted-foreground"}`}
          >
            {value === item.id && (
              <motion.span
                aria-hidden
                layoutId={reduced ? undefined : "selected"}
                className="absolute inset-0 -z-10 rounded-lg bg-card shadow-xs"
                transition={reduced ? mobileInstant : mobileSpring}
              />
            )}
            {t(item.label)}
            {item.count !== undefined && (
              <span className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-foreground/10 px-1.5 text-xs leading-5 tabular-nums">
                {item.count}
              </span>
            )}
          </button>
        ))}
      </div>
    </LayoutGroup>
  )
}
