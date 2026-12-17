import type { Book } from "./portfolio";

export type TradeRepublic = {
  buys: number;
  sells: number;
  fees: number;
  taxes: number;
  openCharges: number;
};

type Lot = { date: string; qty: number; cost: number; charges: number };
const epsilon = 1e-10;

export function parseTradeRepublic(
  rows: string[][],
  book: Book,
  numberOf: (s: string) => number,
) {
  const fields = rows[0].map((c) => c.trim().toLowerCase());
  const ids = new Set<string>();
  const lots = new Map<string, Lot[]>();
  const stats: TradeRepublic = {
    buys: 0,
    sells: 0,
    fees: 0,
    taxes: 0,
    openCharges: 0,
  };
  let ignored = 0;
  const trades = rows
    .slice(1)
    .flatMap((row, i) => {
      const get = (key: string) => row[fields.indexOf(key)]?.trim() ?? "";
      const category = get("category").toUpperCase();
      const type = get("type").toUpperCase();
      const symbol = get("symbol").toUpperCase();
      const line = i + 2;
      if (category !== "TRADING") {
        if (
          (get("shares") && numberOf(get("shares")) !== 0) ||
          type === "BUY" ||
          type === "SELL"
        )
          throw Error("Movimiento de títulos no compatible en la fila " + line);
        ignored++;
        return [];
      }
      if (!["BUY", "SELL"].includes(type))
        throw Error(
          "Operación de Trade Republic no compatible en la fila " + line,
        );
      const id = get("transaction_id");
      if (id && ids.has(id))
        throw Error("Operación duplicada en la fila " + line);
      if (id) ids.add(id);
      const time = Date.parse(get("datetime")),
        date = get("date");
      const units = numberOf(get("shares")),
        amount = numberOf(get("amount"));
      const sell = type === "SELL";
      if (
        !Number.isFinite(time) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        !/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(symbol) ||
        get("currency").toUpperCase() !== "EUR" ||
        !(sell ? units < 0 && amount > 0 : units > 0 && amount < 0)
      )
        throw Error(
          "Revisa fecha, ISIN, cantidad e importe de la fila " +
            line +
            ". Se admiten operaciones en EUR.",
        );
      return [
        {
          time,
          date,
          symbol,
          name: get("name") || symbol,
          sell,
          qty: Math.abs(units),
          gross: Math.abs(amount),
          fee: -numberOf(get("fee") || "0"),
          tax: -numberOf(get("tax") || "0"),
        },
      ];
    })
    .sort((a, b) => a.time - b.time);
  if (!trades.length)
    throw Error("El CSV de Trade Republic no contiene compras ni ventas.");
  for (const { date, symbol, name, sell, qty, gross, fee, tax } of trades) {
    book.names[symbol] = name;
    stats.fees += fee;
    stats.taxes += tax;
    const queue = lots.get(symbol) ?? [];
    if (!sell) {
      stats.buys++;
      queue.push({ date, qty, cost: gross, charges: fee + tax });
      lots.set(symbol, queue);
      continue;
    }
    stats.sells++;
    let remaining = qty;
    while (remaining > epsilon) {
      const lot = queue[0];
      if (!lot)
        throw Error(
          "Faltan compras anteriores de " +
            symbol +
            ". Exporta todo el historial de Trade Republic.",
        );
      const used = Math.min(remaining, lot.qty);
      const avg = lot.cost / lot.qty,
        proceeds = (gross * used) / qty;
      book.sales.push({
        source: "tr",
        symbol,
        name,
        currency: "EUR",
        qty: used,
        avg,
        acquired: lot.date,
        sold: date,
        proceeds,
        pnl: proceeds - avg * used,
      });
      remaining -= used;
      lot.charges *= 1 - used / lot.qty;
      lot.cost -= avg * used;
      lot.qty -= used;
      if (lot.qty <= epsilon) queue.shift();
    }
  }
  for (const [symbol, queue] of lots) {
    if (!queue.length) continue;
    const qty = queue.reduce((s, l) => s + l.qty, 0);
    const cost = queue.reduce((s, l) => s + l.cost, 0);
    stats.openCharges += queue.reduce((s, l) => s + l.charges, 0);
    book.positions.push({
      source: "tr",
      symbol,
      name: book.names[symbol],
      currency: "EUR",
      qty,
      avg: cost / qty,
    });
  }
  book.tr = stats;
  return { book, income: 0, ignored, operations: trades.length };
}

export function republicTotals({ tr, positions, sales }: Book) {
  if (!tr) return;
  const open = positions.filter((p) => p.source === "tr");
  const cost = open.reduce((s, p) => s + p.qty * p.avg, 0);
  const gross = sales
    .filter((p) => p.source === "tr")
    .reduce((s, p) => s + p.pnl, 0);
  return {
    ...tr,
    open,
    cost,
    gross,
    net: gross - tr.fees - tr.taxes + tr.openCharges,
  };
}
