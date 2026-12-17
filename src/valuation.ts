export type Earnings = {
  price: number | null;
  trailing: number | null;
  forecast: number | null;
};
const fields = [
  "name",
  "exchange",
  "type",
  "currency",
  "fundamental_currency_code",
  "close",
  "earnings_per_share_diluted_ttm",
  "earnings_per_share_forecast_next_fy",
];
const numeric = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

export function pe(price: number | null, eps: number | null) {
  if (eps === null) return "Sin datos";
  if (eps < 0) return "Pérdidas";
  if (eps === 0) return "BPA cero";
  if (!price || price <= 0) return "Sin precio";
  return (
    (price / eps).toLocaleString("es-ES", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + "×"
  );
}

export async function fetchEarnings(
  symbol: string,
  exchange: string | undefined,
  signal: AbortSignal,
): Promise<Earnings | null> {
  const exchanges = exchange ? [exchange] : ["NASDAQ", "NYSE", "AMEX"];
  for (const market of exchanges) {
    const params = new URLSearchParams({
      symbol: market + ":" + symbol,
      fields: fields.join(","),
    });
    const response = await fetch(
      "https://scanner.tradingview.com/symbol?" + params,
      {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        signal,
      },
    );
    if (!response.ok && response.status !== 404)
      throw Error("Datos de valoración no disponibles");
    const row = await response.json();
    if (row.code === "symbol_not_exists") continue;
    if (!response.ok || row.name !== symbol || row.exchange !== market)
      throw Error("Valor no identificado");
    if (
      !["stock", "dr"].includes(row.type) ||
      row.currency !== "USD" ||
      row.fundamental_currency_code !== "USD"
    )
      return null;
    return {
      price: numeric(row.close),
      trailing: numeric(row.earnings_per_share_diluted_ttm),
      forecast: numeric(row.earnings_per_share_forecast_next_fy),
    };
  }
  return null;
}
