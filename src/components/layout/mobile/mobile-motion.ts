import { motionMs } from "@/lib/motion"

// Mobile presentation only. Shared/desktop components must not import this module.
export const mobileSpring = {
  type: "spring",
  duration: motionMs.slow / 1000,
  bounce: 0,
} as const

export const mobileInstant = { duration: 0 } as const
