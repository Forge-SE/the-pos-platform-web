import { useLayoutEffect, useRef } from "react"
import type { RefObject } from "react"

import { motionEase, motionMs, prefersReducedMotion } from "@/lib/motion"

type Point = { x: number; y: number }

const still: Point = { x: 0, y: 0 }

/** How far a running animation is currently holding an element from its place. */
function currentShift(element: HTMLElement): Point {
  const { transform } = getComputedStyle(element)
  if (!transform || transform === "none") return still
  const matrix = new DOMMatrixReadOnly(transform)
  return { x: matrix.m41, y: matrix.m42 }
}

/**
 * Animates the `data-motion-id` items inside a container whenever the
 * component re-renders: an item that moved glides from its old place, also
 * between columns, and a new one fades in. Items stay clickable throughout.
 *
 * Nothing plays when the whole list is replaced (first load, next page), so
 * only real changes catch the eye.
 */
export function useListMotion(container: RefObject<HTMLElement | null>) {
  const before = useRef<{ width: number; places: Map<string, Point> } | null>(
    null
  )
  const running = useRef(new Map<string, Animation>())

  useLayoutEffect(() => {
    const root = container.current
    if (!root || typeof root.animate !== "function") {
      before.current = null
      return
    }
    const box = root.getBoundingClientRect()
    const items = Array.from(
      root.querySelectorAll<HTMLElement>("[data-motion-id]")
    ).map((element) => {
      const id = element.dataset.motionId!
      const rect = element.getBoundingClientRect()
      const animation = running.current.get(id)
      const shift =
        animation?.playState === "running" ? currentShift(element) : still
      return {
        id,
        element,
        shift,
        visible: rect.bottom > 0 && rect.top < window.innerHeight,
        place: {
          x: rect.left - box.left + root.scrollLeft - shift.x,
          y: rect.top - box.top + root.scrollTop - shift.y,
        },
      }
    })

    const last = before.current
    before.current = {
      width: box.width,
      places: new Map(items.map(({ id, place }) => [id, place])),
    }
    // A resized container moves everything without anything having changed.
    if (!last || last.width !== box.width || prefersReducedMotion()) return
    const kept = items.some(({ id }) => last.places.has(id))
    if (!kept && items.length > 1) return

    for (const { id, element, shift, visible, place } of items) {
      if (!visible) continue
      const from = last.places.get(id)
      if (from) {
        const moved =
          Math.abs(from.x - place.x) > 1 || Math.abs(from.y - place.y) > 1
        if (!moved) continue
      }
      running.current.get(id)?.cancel()
      const animation = element.animate(
        from
          ? [
              {
                transform: `translate(${from.x - place.x + shift.x}px, ${from.y - place.y + shift.y}px)`,
              },
              { transform: "none" },
            ]
          : [
              { opacity: 0, transform: "translateY(-12px)" },
              { opacity: 1, transform: "none" },
            ],
        { duration: motionMs.slow, easing: motionEase }
      )
      running.current.set(id, animation)
      animation.onfinish = () => {
        if (running.current.get(id) === animation) running.current.delete(id)
      }
    }
  })
}
