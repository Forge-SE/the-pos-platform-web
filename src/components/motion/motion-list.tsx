import { useRef } from "react"
import type { ComponentProps } from "react"

import { useListMotion } from "./use-list-motion"

/** A `ul` whose `data-motion-id` items glide when they are added or moved. */
export function MotionList(props: ComponentProps<"ul">) {
  const ref = useRef<HTMLUListElement>(null)
  useListMotion(ref)
  return <ul {...props} ref={ref} />
}
