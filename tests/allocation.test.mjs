import { test } from "node:test";
import assert from "node:assert/strict";
import { allocation } from "../src/allocation.ts";
const pos = (symbol, qty = 1, avg = 10, currency = "USD") => ({
  symbol,
  qty,
  avg,
  currency,
});
const rows = [pos("A", 3), pos("B"), pos("C", 1, 5, "EUR")];
test("portfolio weights use open USD positions, not watchlist quotes, and update with price", () => {
  const prices = { A: { price: 10 }, B: { price: 20 }, D: { price: 900 } };
  const a = allocation(rows, prices, "market");
  assert.equal(a.total, 50);
  assert.deepEqual(
    a.slices.map((s) => [s.symbol, s.units]),
    [
      ["A", 6000],
      ["B", 4000],
    ],
  );
  prices.B.price = 90;
  assert.equal(allocation(rows, prices, "market").slices[0].symbol, "B");
  assert.equal(allocation(rows, prices, "cost").slices[0].units, 7500);
});
test("missing quotes never inflate the weight of the other securities", () => {
  assert.equal(allocation(rows, { A: { price: 10 } }, "market"), null);
  assert.equal(allocation([], {}, "cost"), null);
  assert.equal(allocation([pos("A")], {}, "cost").slices[0].units, 10000);
});
test("rounding to hundredths preserves the total for equal thirds", () => {
  const a = allocation(
    ["A", "B", "C"].map((s) => pos(s)),
    {},
    "cost",
  );
  assert.deepEqual(
    a.slices.map((s) => s.units),
    [3334, 3333, 3333],
  );
});
