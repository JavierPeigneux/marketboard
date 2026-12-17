import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCSV, merge, empty } from "../src/portfolio.ts";
test("sales match closed lots and preserve live quantities on repeat imports", () => {
  const data = parseCSV(
    "Income from Sells\nDate acquired,Date sold,Symbol,Quantity,Cost basis,Gross proceeds,Gross PnL,Currency\n2025-01-01,2025-02-01,ABC,2,24,27,3,USD\n\nOther income & fees\nSymbol,Withholding tax\nABC,0",
  );
  const b = {
    ...empty(),
    positions: [{ symbol: "ABC", qty: 1, avg: 13, currency: "USD" }],
  };
  assert.equal(data.income, 1);
  assert.equal(data.book.sales[0].avg, 12);
  assert.deepEqual(data.book.positions, []);
  assert.deepEqual(merge(merge(b, data), data), merge(b, data));
  assert.deepEqual(merge(b, data).positions, b.positions);
});
test("chronological weighted average remains on partial disposal", () => {
  const { book } = parseCSV(
    "Date,Ticker,Type,Quantity,Price per share,Currency\n2025-02-01,ABC,BUY - MARKET,3,$20,USD\n2025-01-01,ABC,BUY,1,10,USD\n2025-03-01,ABC,SELL,2,30,USD",
  );
  assert.equal(book.positions[0].avg, 17.5);
  assert.equal(book.positions[0].qty, 2);
});
test("reject overselling", () =>
  assert.throws(() =>
    parseCSV(
      "Date,Ticker,Type,Quantity,Price per share,Currency\n2025-03-01,ABC,SELL,2,30,USD",
    ),
  ));
test("Spanish decimal quantities", () =>
  assert.equal(
    parseCSV("Symbol;Quantity;Average Price;Currency\nABC;0,2;32,45;EUR").book
      .positions[0].avg,
    32.45,
  ));
import { summarizeSales } from "../src/portfolio.ts";
test("group sold lots using share weights without mixing currencies", () => {
  const base = {
    symbol: "ABC",
    currency: "USD",
    qty: 2,
    avg: 10,
    pnl: -2,
    proceeds: 18,
  };
  const groups = summarizeSales([
    base,
    { ...base, qty: 3, avg: 20 },
    { ...base, currency: "EUR" },
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].avg, 16);
  assert.equal(groups[0].pnl, -4);
});
test("thousands and decimal separators in both supported formats", () => {
  const r = parseCSV(
    "Symbol;Quantity;Average Price;Currency\nA;1.245,25;12,42;EUR\nB;1,245.25;12.42;USD",
  );
  assert.deepEqual(
    r.book.positions.map((p) => p.qty),
    [1245.25, 1245.25],
  );
  assert.throws(() =>
    parseCSV("Symbol;Quantity;Average Price;Currency\nA;-24;12,42;EUR"),
  );
});
test("fully sold shares disappear and repurchases reset average cost", () => {
  const { book } = parseCSV(
    "Date,Ticker,Type,Quantity,Price per share,Currency\n2026-03-01,ABC,BUY,1,1,USD\n2026-04-01,ABC,SELL,-1,20,USD\n2026-07-01,ABC,BUY,0.5,50,USD",
  );
  assert.equal(book.positions.length, 1);
  assert.equal(book.positions[0].avg, 50);
  assert.equal(book.positions[0].qty, 0.5);
});
import { compareValue } from "../src/portfolio.ts";
test("sort by position value in both directions with missing prices last", () => {
  const quotes = { A: { price: 10 }, B: { price: 50 } };
  const rows = [
    ["C", 2],
    ["B", 1],
    ["A", 7],
  ].map(([symbol, qty]) => ({ symbol, qty, currency: "USD" }));
  const order = (asc) =>
    rows
      .toSorted((a, b) => compareValue(a, b, quotes, asc))
      .map((p) => p.symbol);
  assert.deepEqual(order(false), ["A", "B", "C"]);
  assert.deepEqual(order(true), ["B", "A", "C"]);
});
import { compareGross } from "../src/portfolio.ts";
test("gross result sorting uses signed cents for both groups and lots", () => {
  const lots = [
    { symbol: "A", pnl: -21 },
    { symbol: "B", pnl: 10 },
    { symbol: "A", pnl: 24 },
    { symbol: "C", pnl: -10 },
  ].map((s) => ({
    ...s,
    qty: 1,
    avg: 30,
    currency: "USD",
    proceeds: 30 + s.pnl,
  }));
  const order = (rows, direction) =>
    rows.toSorted((a, b) => compareGross(a, b, direction)).map((s) => s.pnl);
  assert.deepEqual(order(lots, "descending"), [24, 10, -10, -21]);
  assert.deepEqual(order(summarizeSales(lots), "ascending"), [-10, 3, 10]);
  assert.equal(compareGross({ pnl: 0.1 + 0.2 }, { pnl: 0.3 }, "ascending"), 0);
});
