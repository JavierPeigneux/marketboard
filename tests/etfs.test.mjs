import test from "node:test";
import assert from "node:assert/strict";
import { fundFor, chartUrl } from "../src/etfs.ts";

test("identify the accumulating ETF by ISIN and keep the distributing class separate", () => {
  const fund = fundFor("IE00BFMXXD54");
  assert.equal(fund, fundFor("VUAA"));
  assert.equal(fund, fundFor("XETR:VUAA"));
  assert.equal(fundFor("IE00B3XXRP09").ticker, "VUSA");
  assert.equal(fundFor("VOO"), undefined);
  assert.equal(fundFor("AAPL"), undefined);
});
test("embed only a public Xetra symbol, without any position data", () => {
  const url = new URL(
    chartUrl({ ...fundFor("VUAA"), qty: 123456, avg: 98765 }),
  );
  assert.equal(url.origin, "https://www.tradingview-widget.com");
  const settings = JSON.parse(decodeURIComponent(url.hash.slice(1)));
  assert.equal(settings.symbol, "XETR:VUAA");
  assert.equal(settings.allow_symbol_change, false);
  assert.doesNotMatch(url.href, /123456|98765/);
});
