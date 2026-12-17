import type { Position } from "./portfolio";

export function allocation(
  positions: Position[],
  prices: Record<string, { price: number }>,
  basis: "market" | "cost",
  currency = "USD",
) {
  const rows = positions
    .filter((p) => p.currency === currency && p.qty > 0)
    .map((p) => ({
      symbol: p.symbol,
      value: p.qty * (basis === "cost" ? p.avg : prices[p.symbol]?.price),
    }));
  if (
    !rows.length ||
    rows.some((r) => !Number.isFinite(r.value) || r.value <= 0)
  )
    return null;
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  rows.sort((a, b) => b.value - a.value || a.symbol.localeCompare(b.symbol));
  // Apportion hundredths of a percent so the displayed labels add up to 100%.
  let offset = 0;
  const slices = rows.map((r) => {
    const share = r.value / total;
    const start = offset;
    offset += share;
    return { ...r, start, share, units: Math.floor(share * 10000) };
  });
  const remaining = 10000 - slices.reduce((sum, r) => sum + r.units, 0);
  const ranked = [...slices].sort(
    (a, b) => b.share * 10000 - b.units - (a.share * 10000 - a.units),
  );
  for (const slice of ranked.slice(0, remaining)) slice.units++;
  return { total, slices };
}
