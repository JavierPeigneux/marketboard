export type Currency = "USD" | "EUR";
export type Movement = {
  date: string;
  currency: Currency;
  amount: number;
  kind: "deposit" | "withdrawal" | "buy" | "sell" | "dividend";
  fx?: number;
};
export type Rate = { date: string; rate: number };
export const kinds = {
  "CASH TOP-UP": "deposit",
  "CASH WITHDRAWAL": "withdrawal",
  BUY: "buy",
  SELL: "sell",
  DIVIDEND: "dividend",
} as const;
export function balance(
  movements: Movement[],
  rates: Rate[],
  marketUSD: number | null,
) {
  const sorted = rates
    .filter((r) => r.rate > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted.at(-1);
  if (!latest) throw Error("Falta el cambio EUR/USD.");
  const cash = { USD: 0, EUR: 0 };
  const flows = { USD: { in: 0, out: 0 }, EUR: { in: 0, out: 0 } };
  let deposits = 0,
    withdrawals = 0;
  for (const m of movements) {
    const { kind, currency, amount, date } = m;
    cash[currency] +=
      Math.round(amount * 100) *
      (kind === "buy" || kind === "withdrawal" ? -1 : 1);
    if (kind !== "deposit" && kind !== "withdrawal") continue;
    const key = kind === "deposit" ? "in" : "out";
    if (kind === "deposit") deposits++;
    else withdrawals++;
    const fx =
      currency === "USD" && m.fx
        ? m.fx
        : sorted.findLast((r) => r.date <= date)?.rate;
    if (!fx || fx <= 0) throw Error("Falta el cambio histórico de " + date);
    flows.USD[key] += currency === "USD" ? amount : amount * fx;
    flows.EUR[key] += currency === "EUR" ? amount : amount / fx;
  }
  if (!deposits)
    throw Error("Importa el historial desde la primera aportación.");
  const cashUSD = (cash.USD + cash.EUR * latest.rate) / 100;
  function result(c: Currency) {
    const { in: paid, out: withdrawn } = flows[c];
    const net = paid - withdrawn;
    const factor = c === "USD" ? 1 : 1 / latest!.rate;
    const market = marketUSD === null ? null : marketUSD * factor;
    const available = cashUSD * factor;
    const equity = market === null ? null : market + available;
    const pnl = equity === null ? null : equity - net;
    return {
      paid,
      withdrawn,
      net,
      market,
      available,
      equity,
      pnl,
      percent: net > 0 && pnl !== null ? (pnl / net) * 100 : null,
    };
  }
  const USD = result("USD"),
    EUR = result("EUR");
  // Translate the dollar result at the same rate as the current portfolio.
  // The difference between current and historical net funding is the FX effect.
  const investmentEUR = USD.pnl === null ? null : USD.pnl / latest.rate;
  const currencyEffectEUR = USD.net / latest.rate - EUR.net;
  return {
    latest,
    deposits,
    withdrawals,
    USD,
    EUR,
    investmentEUR,
    currencyEffectEUR,
  };
}
