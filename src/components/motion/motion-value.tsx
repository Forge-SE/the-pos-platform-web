import { useState } from "react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/** Counts how often a value changed since it was first shown. */
export function useChangeCount(value: unknown) {
  const [seen, setSeen] = useState({ value, count: 0 })
  if (!Object.is(seen.value, value)) {
    setSeen({ value, count: seen.count + 1 })
  }
  return seen.count
}

/** Text that gives a small bump when its value changes, but not at first. */
export function MotionValue({
  value,
  children = value,
  className,
}: {
  value: string | number
  children?: ReactNode
  className?: string
}) {
  const changes = useChangeCount(value)
  return (
    <span key={changes} className={cn(changes > 0 && "motion-bump", className)}>
      {children}
    </span>
  )
}
