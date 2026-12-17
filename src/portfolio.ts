import { parseTradeRepublic, type TradeRepublic } from "./tradeRepublic.ts";
import { localNames } from "./names.ts";
import { kinds, type Movement } from "./balance.ts";
import Papa from "papaparse";
export type Position = {
  source?: "tr";
  symbol: string;
  name: string;
  currency: string;
  qty: number;
  avg: number;
};
export type Sale = Position & {
  sold: string;
  acquired: string;
  pnl: number;
  proceeds: number;
};
export type Book = {
  tr?: TradeRepublic;
  movements?: Movement[];
  positions: Position[];
  sales: Sale[];
  watch: string[];
  names: Record<string, string>;
};
export const empty = (): Book => ({
  positions: [],
  sales: [],
  watch: [],
  names: {},
});
export const valid = (s: string) => /^[A-Z][A-Z0-9.-]{0,14}$/.test(s);
export function numberOf(value: string) {
  const raw = value.trim().replace(/[$€£\s]|USD|EUR|GBP/g, "");
  const decimalComma = raw.lastIndexOf(",") > raw.lastIndexOf(".");
  const normalized = decimalComma
    ? raw.replaceAll(".", "").replace(",", ".")
    : raw.replaceAll(",", "");
  const n = Number(normalized);
  if (!raw || !Number.isFinite(n)) throw Error("Importe incorrecto: " + value);
  return n;
}
export function trade(pos: Position[], p: Position, sell = false) {
  const old = pos.find((x) => x.symbol === p.symbol);
  if (old && old.currency !== p.currency)
    throw Error("Dos monedas para " + p.symbol + ". Revisa la divisa.");
  const qty = (old?.qty ?? 0) + (sell ? -p.qty : p.qty);
  if (sell && (!old || qty < -1e-10))
    throw Error("Faltan compras anteriores de " + p.symbol);
  const avg = sell
    ? old!.avg
    : ((old?.qty ?? 0) * (old?.avg ?? 0) + p.qty * p.avg) / qty;
  return [
    ...pos.filter((x) => x !== old),
    ...(qty > 1e-10 ? [{ ...p, qty, avg }] : []),
  ];
}
export function parseCSV(raw: string) {
  const rows = Papa.parse<string[]>(raw.trim().replace(/^\uFEFF/, ""), {
    skipEmptyLines: "greedy",
    delimiter: raw
      .split("\n")
      .some((r) => r.includes(";") && /symbol|ticker/i.test(r))
      ? ";"
      : ",",
  });
  if (rows.errors.length)
    throw Error(
      "CSV mal formado, revisa la línea " + ((rows.errors[0].row ?? 0) + 1),
    );
  const header = rows.data[0]?.map((c) => c.trim().toLowerCase());
  if (
    ["datetime", "category", "symbol", "shares", "amount", "type"].every((k) =>
      header?.includes(k),
    )
  )
    return parseTradeRepublic(rows.data, empty(), numberOf);
  const b = empty(),
    ops: { date: number; p: Position; sell: boolean }[] = [];
  let fields: string[] = [],
    income = 0,
    mode = "",
    ignored = 0;
  const movements: Movement[] = [];
  let complete = true;
  const currencies = new Set<string>();
  for (const row of rows.data) {
    const cols = row.map((c) => c.trim().toLowerCase());
    if (cols.includes("symbol") || cols.includes("ticker")) {
      fields = cols;
      mode = fields.includes("date sold")
        ? "sales"
        : fields.includes("withholding tax")
          ? "income"
          : fields.includes("type")
            ? "trades"
            : "positions";
      continue;
    }
    if (row.length < 2 || !fields.length) continue;
    const get = (...keys: string[]) =>
      row[fields.findIndex((c) => keys.includes(c))]?.trim() ?? "";
    const symbol = get("symbol", "ticker").toUpperCase();
    const type = get("type").toUpperCase();
    if (mode === "trades") {
      const kind = kinds[type.split(" - ")[0] as keyof typeof kinds];
      const currency = get("currency").toUpperCase();
      const total = get("total amount");
      const date = get("date", "time").slice(0, 10);
      if (
        !kind ||
        !total ||
        !["USD", "EUR"].includes(currency) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
      )
        complete = false;
      else {
        const fx = get("fx rate");
        movements.push({
          date,
          kind,
          currency: currency as Movement["currency"],
          amount: Math.abs(numberOf(total)),
          fx: fx ? numberOf(fx) : undefined,
        });
        if (kind === "dividend") income++;
        if (kind === "dividend" || kind === "deposit" || kind === "withdrawal")
          continue;
      }
    }
    if (mode === "trades" && !/\b(BUY|SELL)\b/.test(type)) {
      if (/SPLIT|MERG|TRANSFER|SPIN|EXCHANGE|CONVERSION/.test(type))
        throw Error("Revisa la operación corporativa: " + type);
      ignored++;
      continue;
    }
    if (!valid(symbol)) throw Error("Símbolo no válido: " + symbol);
    const name =
      get("security name", "name", "company")
        .replaceAll("&amp;", "&")
        .replace(/ dividend$/i, "") || symbol;
    b.names[symbol] = name;
    const currency = get("currency").toUpperCase() || "USD";
    if (!/^[A-Z]{3}$/.test(currency))
      throw Error("Revisa la moneda de " + symbol);
    if (mode === "income") {
      income++;
      continue;
    }
    const units = numberOf(get("quantity", "qty", "shares", "shares held"));
    const qty = /\bSELL\b/.test(type) ? Math.abs(units) : units;
    if (qty <= 0) throw Error("La cantidad debe ser positiva en " + symbol);
    const cost = get("cost basis", "total cost");
    const avg = cost
      ? numberOf(cost) / qty
      : numberOf(
          get(
            "avg",
            "average price",
            "price",
            "price per share",
            "average cost",
            "avg price",
            "average purchase price",
          ),
        );
    if (avg <= 0) throw Error("Revisa el coste de " + symbol);
    const p = { symbol, name, currency, qty, avg };
    if (mode === "sales") {
      const sold = get("date sold"),
        acquired = get("date acquired");
      if (
        ![sold, acquired].every(
          (v) =>
            /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)),
        ) ||
        sold < acquired
      )
        throw Error("Revisa las fechas del lote de " + symbol);
      b.sales.push({
        ...p,
        sold,
        acquired,
        pnl: numberOf(get("gross pnl")),
        proceeds: numberOf(get("gross proceeds")),
      });
    } else {
      const date = mode === "trades" ? Date.parse(get("date", "time")) : 0;
      if (!Number.isFinite(date)) throw Error("Fecha incorrecta en " + symbol);
      ops.push({ date, p, sell: /\bSELL\b/.test(type) });
    }
    if (currency !== "USD") currencies.add(symbol);
  }
  if (!b.sales.length && !ops.length && !income)
    throw Error("No encuentro posiciones ni operaciones compatibles.");
  for (const op of ops.sort((a, b) => a.date - b.date))
    b.positions = trade(b.positions, op.p, op.sell);
  if (complete && movements.some((m) => m.kind === "deposit"))
    b.movements = movements;
  b.watch = Object.keys(b.names).filter(
    (s) => !currencies.has(s) && !b.positions.some((p) => p.symbol === s),
  );
  return { book: b, income, ignored, operations: ops.length };
}
export function merge(
  previous: Book,
  source: ReturnType<typeof parseCSV>,
): Book {
  const { book, operations } = source;
  const tr = !!book.tr;
  const keep = (p: Position) => (p.source === "tr") !== tr;
  const replace = <T extends Position>(prior: T[], incoming: T[]) => [
    ...prior.filter(keep),
    ...incoming,
  ];
  return {
    tr: book.tr ?? previous.tr,
    movements: operations && !tr ? book.movements : previous.movements,
    positions: operations
      ? replace(previous.positions, book.positions)
      : previous.positions,
    sales:
      tr || book.sales.length
        ? replace(previous.sales, book.sales)
        : previous.sales,
    watch: [...new Set([...previous.watch, ...book.watch])],
    names: {
      ...previous.names,
      ...book.names,
      ...localNames(previous),
      ...localNames(book),
    },
  };
}

export function summarizeSales(sales: Sale[]) {
  const groups = new Map<
    string,
    {
      symbol: string;
      currency: string;
      count: number;
      qty: number;
      cost: number;
      proceeds: number;
      pnl: number;
    }
  >();
  for (const sale of sales) {
    const { symbol, currency, qty, avg, proceeds, pnl } = sale,
      key = symbol + "-" + currency;
    const g = groups.get(key) ?? {
      symbol,
      currency,
      count: 0,
      qty: 0,
      cost: 0,
      proceeds: 0,
      pnl: 0,
    };
    g.count++;
    g.qty += qty;
    g.cost += qty * avg;
    g.proceeds += proceeds;
    g.pnl += pnl;
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) => a.symbol.localeCompare(b.symbol))
    .map((g) => ({ ...g, avg: g.cost / g.qty }));
}

export function compareValue(
  a: Position,
  b: Position,
  quotes: Record<string, { price: number }>,
  ascending: boolean,
) {
  const value = (p: Position) =>
    p.qty > 0 && p.currency === "USD" && quotes[p.symbol]
      ? p.qty * quotes[p.symbol].price
      : null;
  const x = value(a),
    y = value(b);
  if (x === null || y === null) return Number(x === null) - Number(y === null);
  return (ascending ? x - y : y - x) || a.symbol.localeCompare(b.symbol);
}

export function compareGross(
  a: { pnl: number },
  b: { pnl: number },
  direction: string,
) {
  const difference = Math.round(a.pnl * 100) - Math.round(b.pnl * 100);
  return direction === "ascending" ? difference : -difference;
}
