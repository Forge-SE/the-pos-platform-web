import { useEffect, useRef } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { PAYOUT_STATUS, SYNC_PAYOUTS } from "./model"

/**
 * Whether payouts can be read, and reading them. Opening either payout view
 * asks Paystack once; the API answers from what it has if that was just done.
 */
export function usePayoutSync(onSynced: () => void) {
  const status = useQuery(PAYOUT_STATUS)
  const [run, { loading: syncing, error: syncError }] =
    useMutation(SYNC_PAYOUTS)
  const asked = useRef(false)
  const connected = status.data?.payoutStatus.connected ?? false

  async function sync() {
    try {
      const { data } = await run()
      if (data) status.updateQuery(() => ({ payoutStatus: data.syncPayouts }))
      onSynced()
    } catch {
      // syncError tells the owner; what was read before stays on screen.
    }
  }

  useEffect(() => {
    if (!connected || asked.current) return
    asked.current = true
    void sync()
  })

  return { status, sync, syncing, syncError }
}
