/** The timings in motion.css, for animations run from JavaScript. */
export const motionMs = { fast: 150, base: 200, slow: 250 } as const
export const motionEase = "cubic-bezier(0.2, 0, 0, 1)"

export function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}
