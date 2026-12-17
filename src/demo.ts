import { intradayBounds, groupMinutes, type Intraday } from "./intraday";
import {
  day,
  windowFor,
  ny,
  type Period,
  type Point,
  type Quotes,
} from "./market";
import { empty, type Book } from "./portfolio";
export const companies: Record<string, string> = {
  NVDA: "NVIDIA",
  MSFT: "Microsoft",
  AAPL: "Apple",
  AMZN: "Amazon",
  GOOGL: "Alphabet (clase A)",
  GOOG: "Alphabet (clase C)",
  CB: "Chubb Limited",
  GRAB: "Grab Holdings",
  SKHY: "SK hynix",
  ASTS: "AST SpaceMobile",
  IREN: "IREN Limited",
  ASML: "ASML Holding",
  META: "Meta Platforms",
  TSLA: "Tesla",
  AVGO: "Broadcom",
  NFLX: "Netflix",
  AMD: "Advanced Micro Devices",
  SPY: "SPDR S&P 500 ETF",
  QQQ: "Invesco QQQ",
  PLTR: "Palantir",
  JPM: "JPMorgan Chase",
  V: "Visa",
  BRK: "Berkshire Hathaway",
  KO: "Coca-Cola",
  DIS: "Walt Disney",
  MU: "Micron Technology",
  COST: "Costco",
  INTC: "Intel",
  BABA: "Alibaba",
  ORCL: "Oracle",
  CRM: "Salesforce",
  UBER: "Uber",
  SHOP: "Shopify",

  NKE: "Nike",
  MA: "Mastercard",
  TSM: "TSMC",
};
export const sample: Book = {
  ...empty(),
  positions: [
    ["NVDA", 28, 128.48],
    ["AAPL", 18, 198.24],
    ["MSFT", 14, 396.12],
    ["AMZN", 12, 219.45],
    ["GOOGL", 20, 158.39],
  ].map(([symbol, qty, avg]) => ({
    symbol: String(symbol),
    qty: +qty,
    avg: +avg,
    currency: "USD",
    name: companies[symbol],
  })),
  watch: ["META", "TSLA", "AVGO", "AMD", "NFLX", "SPY"],
};
const prices: Record<string, number[]> = {
  NVDA: [148.62, 2.38],
  AAPL: [228.46, -0.83],
  MSFT: [441.26, 1.14],
  AMZN: [207.54, -1.47],
  GOOGL: [174.67, 0.64],
  META: [602.24, 2.13],
  TSLA: [326.38, -1.82],
  AVGO: [248.32, 1.12],
  AMD: [154.21, 3.27],
  NFLX: [112.45, -0.6],
  SPY: [634.12, 0.56],
};
export function samplePoints(
  s: string,
  p: Period,
  from: string,
  to: string,
  intraday?: Intraday,
): Point[] {
  if (intraday && p === "Rango") {
    const { start, end } = intradayBounds(intraday);
    const base = prices[s]?.[0] ?? 100;
    const points = Array.from(
      { length: Math.floor((end - start) / 60000) + 1 },
      (_, i) => {
        const t = start + 60000 * i,
          m = t / 60000;
        return {
          t,
          c:
            base *
            (1 +
              0.006 * Math.sin(m / 23) +
              0.002 * Math.cos(m / 4) +
              0.001 * Math.sin(m * 13)),
        };
      },
    );
    return groupMinutes(points, start, end, intraday.minutes);
  }
  const { a, b } = windowFor(p, from, to);
  const end = Date.parse(b) + 19 * 3600000;
  const span =
    p === "1D" ? 6.5 * 3600000 : Math.max(day, Date.parse(b) - Date.parse(a));
  const n =
    p === "1A"
      ? 250
      : p === "1D"
        ? 78
        : p === "Rango"
          ? Math.min(350, Math.ceil(span / day) * 16)
          : 130;
  let seed = s.split("").reduce((v, c) => v * 7 + c.charCodeAt(0), 0) + n;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [price, diff] = prices[s] ?? [100, 0];
  const amp =
    p === "1D" ? 0.032 : p === "1S" ? 0.065 : p === "1M" ? 0.148 : 0.32;
  const knots = [
    0, 0.09, 0.04, 0.22, 0.31, 0.16, 0.13, 0.34, 0.29, 0.45, 0.52, 0.39, 0.62,
    0.75, 0.73, 0.6, 0.51, 0.67, 0.59, 0.78, 0.85, 0.77, 0.94, 1,
  ];
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = i / n,
      u = f * (knots.length - 1),
      k = Math.floor(u);
    const rise = knots[k] + ((knots[k + 1] ?? 1) - knots[k]) * (u - k);
    const trend = (diff > 0 ? 1 : -1) * amp;
    const noise = i === n ? 0 : amp * (rand() - 0.5) * 0.136;
    return {
      t: end - span * (1 - f),
      c: price * (1 - trend * (1 - rise) + noise),
    };
  });
}
export const sampleQuotes: Quotes = Object.fromEntries(
  Object.entries(prices).map(([s, [price, diff]]) => [
    s,
    {
      price,
      prev: price / (1 + diff / 100),
      time: Date.now(),
      mini: samplePoints(s, "1M", "", ny(Date.now()))
        .filter((_, i) => i % 5 === 0)
        .map((v) => v.c),
    },
  ]),
);
