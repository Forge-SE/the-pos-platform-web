// @vitest-environment jsdom

import { describe, expect, it } from "vitest"
import type { CapturedNetworkRequest } from "posthog-js"

import { maskNetworkRequest, maskRecordedText, mayRecord } from "./replay"

describe("replay text masking", () => {
  it("keeps ordinary UI text readable", () => {
    expect(maskRecordedText("Jollof rice × 2")).toBe("Jollof rice × 2")
    expect(maskRecordedText("GHS 1,250.00")).toBe("GHS 1,250.00")
    expect(maskRecordedText("Shift opened 2026-12-06 08:30")).toBe(
      "Shift opened 2026-12-06 08:30"
    )
    expect(maskRecordedText("Ticket R0001-0042")).toBe("Ticket R0001-0042")
  })

  it("masks phone numbers and emails wherever they appear", () => {
    expect(maskRecordedText("Call 024 123 4567")).toBe("Call *** *** ****")
    expect(maskRecordedText("+233 24 123 4567")).toBe("**** ** *** ****")
    expect(maskRecordedText("0241234567")).toBe("**********")
    expect(maskRecordedText("ama@example.com")).toBe("***************")
  })

  it("masks everything inside a ph-mask element", () => {
    document.body.innerHTML =
      '<div class="ph-mask"><span id="name">Ama Mensah</span></div>'
    const element = document.getElementById("name") ?? undefined
    expect(maskRecordedText("Ama Mensah", element)).toBe("*** ******")
  })
})

describe("replay network masking", () => {
  it("keeps timings but drops query strings, headers and bodies", () => {
    const request = {
      name: "https://api.example.com/graphql?phone=0241234567",
      entryType: "resource",
      startTime: 10,
      duration: 120,
      requestBody: '{"query":"..."}',
      responseBody: '{"data":{}}',
    } as unknown as CapturedNetworkRequest

    const masked = maskNetworkRequest(request)

    expect(masked.name).toBe("https://api.example.com/graphql")
    expect(masked.duration).toBe(120)
    expect(masked.requestBody).toBeNull()
    expect(masked.responseBody).toBeNull()
  })
})

describe("which tabs may be recorded", () => {
  const till = { role: "CASHIER" as const, opsOnly: false, pathname: "/orders" }

  it("records restaurant staff on a normal connection", () => {
    expect(mayRecord(till)).toBe(true)
    expect(mayRecord({ ...till, connection: { effectiveType: "4g" } })).toBe(
      true
    )
  })

  it("never records the ops console, the kitchen display or the Ready screen", () => {
    expect(mayRecord({ ...till, role: null, opsOnly: true })).toBe(false)
    expect(mayRecord({ ...till, pathname: "/ops/restaurants" })).toBe(false)
    expect(mayRecord({ ...till, role: "KITCHEN" })).toBe(false)
    expect(mayRecord({ ...till, role: null, pathname: "/ready" })).toBe(false)
  })

  it("never records on data-saver or 2G connections", () => {
    expect(mayRecord({ ...till, connection: { saveData: true } })).toBe(false)
    expect(mayRecord({ ...till, connection: { effectiveType: "2g" } })).toBe(
      false
    )
    expect(
      mayRecord({ ...till, connection: { effectiveType: "slow-2g" } })
    ).toBe(false)
  })
})
