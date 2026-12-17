import type { Book } from "./portfolio.ts";
export type Names = Record<string, string>;
export function parseDirectory(source: string) {
  const names: Names = {};
  for (const line of source.split(/\r?\n/)) {
    const [listed, symbol, full, , , , , test] = line.split("|");
    if (
      listed !== "Y" ||
      test !== "N" ||
      !full ||
      !/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)
    )
      continue;
    const name = full
      .replace(
        /\s+-\s+(?:Common Stock|Ordinary Shares|American Depositary Shares|Class [A-Z] (?:Common Stock|Ordinary Shares|Capital Stock)).*$/i,
        "",
      )
      .replace(/\s+(?:Common Stock|Ordinary Shares)$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    if (name) names[symbol] = name;
  }
  return names;
}
export function localNames(book: Book, fallback: Names = {}) {
  const names = { ...fallback };
  function remember(s: string, n: string) {
    if (n?.trim() && n.trim().toUpperCase() !== s.toUpperCase()) names[s] = n;
  }
  for (const p of [...book.sales, ...book.positions])
    remember(p.symbol, p.name);
  for (const [s, n] of Object.entries(book.names)) remember(s, n);
  return names;
}

export function parseExchanges(source: string) {
  const markets: Record<string, string> = {
    Q: "NASDAQ",
    N: "NYSE",
    A: "AMEX",
    P: "AMEX",
    Z: "CBOE",
  };
  const out: Record<string, string> = {};
  for (const line of source.split(/\r?\n/)) {
    const [listed, symbol, , code, , , , test] = line.split("|");
    if (
      listed === "Y" &&
      test === "N" &&
      markets[code] &&
      /^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)
    )
      out[symbol] = markets[code];
  }
  return out;
}
