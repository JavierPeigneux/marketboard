import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchEarnings, pe } from "../src/valuation.ts";
import { parseExchanges } from "../src/names.ts";

test("distinguishes historical and estimated earnings at the same price", () => {
  assert.equal(pe(100, 4), "25,00×");
  assert.equal(pe(100, 8), "12,50×");
  assert.equal(pe(100, -1), "Pérdidas");
  assert.equal(pe(100, 0), "BPA cero");
  assert.equal(pe(100, null), "Sin datos");
  assert.equal(pe(null, 4), "Sin precio");
});
test("exchange selection handles share classes and excludes test listings", () => {
  assert.deepEqual(
    parseExchanges(
      "Y|ABC|Demo|Q|Q|N|100|N\nY|XYZ.B|Demo|N| |N|100|N\nY|TEST|Demo|Q|Q|N|100|Y",
    ),
    { ABC: "NASDAQ", "XYZ.B": "NYSE" },
  );
});
const quote = {
  name: "ABC",
  exchange: "NYSE",
  currency: "USD",
  fundamental_currency_code: "USD",
  type: "stock",
  close: 120,
  earnings_per_share_diluted_ttm: 4,
  earnings_per_share_forecast_next_fy: 6,
};
test("requests only the public symbol and fields, handles unavailable forecasts", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const u = new URL(url);
    assert.equal(u.origin, "https://scanner.tradingview.com");
    assert.deepEqual([...u.searchParams.keys()], ["symbol", "fields"]);
    assert.equal(u.searchParams.get("symbol"), "NYSE:ABC");
    assert.equal(options.credentials, "omit");
    assert.equal(options.headers, undefined);
    return Response.json({
      ...quote,
      earnings_per_share_forecast_next_fy: null,
    });
  });
  assert.deepEqual(
    await fetchEarnings("ABC", "NYSE", new AbortController().signal),
    { price: 120, trailing: 4, forecast: null },
  );
});
test("ignores funds and mismatched currencies, rejects mismatched symbols", async (t) => {
  let row = { ...quote, type: "fund" };
  t.mock.method(globalThis, "fetch", async () => Response.json(row));
  const get = () => fetchEarnings("ABC", "NYSE", new AbortController().signal);
  assert.equal(await get(), null);
  row = { ...quote, fundamental_currency_code: "EUR" };
  assert.equal(await get(), null);
  row = { ...quote, name: "XYZ" };
  await assert.rejects(get(), /identificado/);
});
