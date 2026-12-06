import { describe, expect, it } from "vitest"

import { uiAction } from "./ui-actions"

describe("uiAction", () => {
  it("names the click for PostHog with a capture attribute", () => {
    expect(uiAction("order_placed")).toEqual({
      "data-ph-capture-attribute-action": "order_placed",
    })
  })

  it("turns details into extra capture attributes", () => {
    expect(
      uiAction("payment_method_selected", { payment_method: "MOMO" })
    ).toEqual({
      "data-ph-capture-attribute-action": "payment_method_selected",
      "data-ph-capture-attribute-payment_method": "MOMO",
    })
  })
})
