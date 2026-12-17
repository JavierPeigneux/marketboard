import { test } from "node:test";
import assert from "node:assert/strict";
import { balance } from "../src/balance.ts";
import { parseCSV, merge, empty } from "../src/portfolio.ts";
const csv = `Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate
2025-01-02,,CASH TOP-UP,,,USD 120,USD,1.2
2025-01-03,ABC,BUY - MARKET,2,49,USD 100,USD,1.2
2025-01-04,ABC,SELL - LIMIT,1,55,USD 54,USD,1.2
2025-01-05,ABC,DIVIDEND,,,USD 2,USD,1.2
2025-01-06,,CASH WITHDRAWAL,,,USD -12,USD,1.2
2025-01-07,ABC,BUY - LIMIT,1,50,USD 51,USD,1.2`;
const rates = [
  { date: "2025-01-01", rate: 1.2 },
  { date: "2025-02-01", rate: 1 },
];
test("net contributions exclude reinvestment, account value includes cash, net dividends and trade costs", () => {
  const r = parseCSV(csv);
  const b = merge(merge(empty(), r), r);
  assert.equal(b.movements.length, 6);
  const v = balance(b.movements, rates, 90);
  assert.equal(v.USD.net, 108);
  assert.equal(v.USD.available, 13);
  assert.equal(v.USD.pnl, -5);
  assert.equal(v.EUR.net, 90);
  assert.equal(v.EUR.pnl, 13);
  assert.equal(balance(b.movements, rates, null).USD.pnl, null);
});
test("euro flows use prior ECB rate and current cash uses latest rate", () => {
  const v = balance(
    [{ date: "2025-01-04", currency: "EUR", amount: 100, kind: "deposit" }],
    rates,
    0,
  );
  assert.equal(v.USD.net, 120);
  assert.equal(v.USD.pnl, -20);
  assert.equal(v.EUR.pnl, 0);
});
test("a dollar loss can become a euro gain after currency translation", () => {
  const { book } = parseCSV(csv);
  const r = balance(book.movements, rates, 90);
  assert.equal(r.investmentEUR, -5);
  assert.equal(r.currencyEffectEUR, 18);
  assert.equal(r.investmentEUR + r.currencyEffectEUR, r.EUR.pnl);
  assert.equal(r.USD.percent, (-5 / 108) * 100);
  assert.equal(r.EUR.percent, (13 / 90) * 100);
});
test("currency attribution reconciles with an unchanged or weaker dollar, and handles missing quotes", () => {
  const flows = [
    {
      date: "2025-01-03",
      kind: "deposit",
      currency: "USD",
      amount: 120,
      fx: 1.2,
    },
    { date: "2025-01-03", kind: "buy", currency: "USD", amount: 120 },
  ];
  const unchanged = balance(flows, rates.slice(0, 1), 108);
  assert.equal(unchanged.currencyEffectEUR, 0);
  assert.equal(unchanged.USD.percent, unchanged.EUR.percent);
  const weaker = balance(flows, [{ date: "2025-02-01", rate: 1.5 }], 135);
  assert.equal(weaker.investmentEUR, 10);
  assert.equal(weaker.currencyEffectEUR, -20);
  assert.equal(weaker.EUR.pnl, -10);
  const pending = balance(flows, rates, null);
  assert.equal(pending.investmentEUR, null);
  assert.equal(pending.EUR.percent, null);
});
