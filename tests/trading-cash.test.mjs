import test from "node:test";
import assert from "node:assert/strict";

globalThis.localStorage ??= { getItem: () => null };
const { computeTradeEditorVerdict, toTradeEditorUsd } = await import("../static/js/views/trading/rules.js");

test("CLP preview preserves pesos while the saved USD quote stays in cents", () => {
  const editor = { currencyInput: "CLP", exchangeRateUsed: 850, cashReceivedStr: "30000", cashPaidStr: "10001" };
  assert.deepEqual(toTradeEditorUsd("30000", "CLP", 850), { usd: 35.29, orig: 30000 });
  for (const type of ["sell", "buy", "trade"]) {
    const result = computeTradeEditorVerdict({ ...editor, type });
    const received = type === "buy" ? 0 : 30000;
    const paid = type === "sell" ? 0 : 10001;
    assert.equal(Math.round(result.inTotal * 850), received);
    assert.equal(Math.round(result.outTotal * 850), paid);
    assert.equal(Math.round(result.balance * 850), received - paid);
  }
});

test("USD cents and zero cash survive an exchange", () => {
  const result = computeTradeEditorVerdict({
    type: "trade", currencyInput: "USD", exchangeRateUsed: 850,
    cashPaidStr: "0", cashReceivedStr: "12.37",
  });
  assert.equal(result.inTotal, 12.37);
  assert.equal(result.outTotal, 0);
});

test("historical CLP cash uses original pesos even when today's rate differs", async () => {
  const { tradeDisplayAdjustments } = await import("../static/js/views/trading/rules.js");
  const trade = {
    currencyInput: "CLP", exchangeRateUsed: 850, cashReceivedOriginal: 30000,
    cashReceivedUsd: 35.29, cashPaidOriginal: 0, cashPaidUsd: 0,
  };
  for (const rate of [850, 912.34]) {
    const { net } = tradeDisplayAdjustments(trade, rate);
    assert.equal(Math.round((35.29 + net) * rate), 30000);
  }
  assert.equal(tradeDisplayAdjustments({ ...trade, cashReceivedOriginal: null }, 850).net, 0);
  assert.equal(tradeDisplayAdjustments({ ...trade, currencyInput: "USD" }, 850).net, 0);
});
