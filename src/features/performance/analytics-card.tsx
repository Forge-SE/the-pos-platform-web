import type { ReactNode } from "react"

export function AnalyticsCard({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section
      className="content-region min-w-0 rounded-lg border border-border/70 bg-card p-5 sm:p-6"
      aria-label={title}
    >
      <h2 className="text-lg font-semibold tracking-[-0.025em]">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <div className="mt-6">{children}</div>
    </section>
  )
}

export function Bar({
  value,
  max,
  thick = false,
}: {
  value: number
  max: number
  thick?: boolean
}) {
  return (
    <div
      className={`mt-1.5 overflow-hidden rounded-full bg-muted ${thick ? "h-2" : "h-1.5"}`}
    >
      <div
        className="h-full rounded-full bg-secondary"
        style={{
          width: `${Math.max(0, Math.min(100, (value / (max || 1)) * 100))}%`,
        }}
      />
    </div>
  )
}
