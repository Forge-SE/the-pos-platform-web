import { useEffect, useState } from "react"
import { HeadContent, Link, Outlet } from "@tanstack/react-router"
import type { ErrorComponentProps } from "@tanstack/react-router"
import { EmptyState, ErrorState } from "@/components/content-state"
import { Button } from "@/components/ui/button"

import { BootLoader } from "@/components/boot-loader"
import { Providers } from "@/providers"
import { captureError } from "@/lib/analytics"

/** Guest ordering pages carry the restaurant's brand, not the POS splash. */
const isGuestPage = () =>
  typeof window !== "undefined" && window.location.pathname.startsWith("/r/")

export function AppRoot() {
  const [showBootLoader] = useState(() => !isGuestPage())
  return (
    <Providers>
      {showBootLoader ? <BootLoader /> : null}
      <HeadContent />
      <Outlet />
    </Providers>
  )
}

export function NotFoundPage() {
  return (
    <main className="flex min-h-svh flex-col bg-background p-4">
      <EmptyState
        title="Page not found."
        description="The requested page could not be found."
        action={
          <Button size="lg" nativeButton={false} render={<Link to="/" />}>
            Go to sign in
          </Button>
        }
      />
    </main>
  )
}

export function RouteErrorPage({ error }: ErrorComponentProps) {
  useEffect(() => {
    captureError(error, { boundary: "route" })
  }, [error])

  return (
    <main className="flex min-h-svh flex-col bg-background p-4">
      <ErrorState
        title="This page could not be loaded."
        description="Reload the page to try again."
        onRetry={() => window.location.reload()}
      />
    </main>
  )
}
