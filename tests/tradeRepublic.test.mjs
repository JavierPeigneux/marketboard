import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCSV, merge } from "../src/portfolio.ts";
import { republicTotals } from "../src/tradeRepublic.ts";
import { allocation } from "../src/allocation.ts";
const header =
  "datetime,date,category,type,name,symbol,shares,price,amount,fee,tax,currency,transaction_id,counterparty_iban";
const first =
  '2025-01-01T10:00:00Z,2025-01-01,TRADING,BUY,"Demo, Acc",IE0000000001,1.5,10,-15,-1,,EUR,a,';
const second =
  '2025-01-01T11:00:00Z,2025-01-01,TRADING,BUY,"Demo, Acc",IE0000000001,2,20,-40,-1,,EUR,b,';
const sell =
  '2025-01-02T10:00:00Z,2025-01-02,TRADING,SELL,"Demo, Acc",IE0000000001,-2.5,30,75,-1,-2,EUR,c,';
const cash =
  "2025-01-01T09:00:00Z,2025-01-01,CASH,TRANSFER_INBOUND,Private name,,,,50,,,EUR,d,Private reference";
const parse = (...rows) => parseCSV([header, ...rows].join("\r\n"));
test("Trade Republic isolates cash, allocates partial lots and expenses FIFO in time order", () => {
  const r = parse(sell, second, cash, first);
  assert.equal(r.ignored, 1);
  assert.equal(r.operations, 3);
  assert.doesNotMatch(JSON.stringify(r), /Private/);
  assert.deepEqual(r.book.watch, []);
  const { gross, net, openCharges, cost, open } = republicTotals(r.book);
  assert.deepEqual([gross, net, openCharges, cost], [40, 35.5, 0.5, 20]);
  assert.deepEqual(
    r.book.sales.map((s) => s.qty),
    [1.5, 1],
  );
  assert.equal(open[0].name, "Demo, Acc");
  assert.equal(allocation(open, {}, "cost", "EUR").slices[0].units, 10000);
});
test("Trade Republic replaces only its own data across repeat and conventional imports", () => {
  const plain = parseCSV("Symbol,Quantity,Average Price,Currency\nABC,2,3,USD");
  const initial = {
    ...plain.book,
    watch: ["XYZ"],
    movements: [{ kind: "deposit" }],
  };
  const r = parse(first, second, sell);
  const combined = merge(initial, r);
  assert.deepEqual(merge(combined, r), combined);
  assert.equal(combined.positions.length, 2);
  assert.deepEqual(combined.movements, initial.movements);
  assert.deepEqual(combined.watch, initial.watch);
  assert.equal(merge(combined, plain).sales.length, 2);
  assert.equal(merge(combined, parse(first)).sales.length, 0);
  const closed = merge(combined, parse(first, sell.replace("-2.5", "-1.5")));
  assert.deepEqual(closed.positions, plain.book.positions);
});
test("rejects incomplete or duplicate exports and unsupported trades", () => {
  assert.throws(() => parse(sell), /Faltan compras/);
  assert.throws(() => parse(first, first), /duplicada/);
  assert.throws(() => parse(first.replace("EUR", "GBP")), /EUR/);
  assert.throws(() => parse(first.replace("BUY", "SPLIT")), /compatible/);
  assert.throws(() => parse(cash), /no contiene/);
});
