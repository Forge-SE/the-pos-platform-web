/** Where a guest lands after paying on a page that staff showed them. They may have no account here. */
export function GuestThanks() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 className="text-2xl font-semibold">Thank you</h1>
      <p className="max-w-xs text-muted-foreground">
        Your server will see the payment on their phone as soon as it goes
        through. You can close this page.
      </p>
    </main>
  )
}
