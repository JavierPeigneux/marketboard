export const funds = [
  {
    ticker: "VUAA",
    isin: "IE00BFMXXD54",
    name: "Vanguard S&P 500 UCITS ETF (Acc)",
  },
  {
    ticker: "VUSA",
    isin: "IE00B3XXRP09",
    name: "Vanguard S&P 500 UCITS ETF (Dist)",
  },
  {
    ticker: "VWCE",
    isin: "IE00BK5BQT80",
    name: "Vanguard FTSE All-World UCITS ETF (Acc)",
  },
  {
    ticker: "SXR8",
    isin: "IE00B5BMR087",
    name: "iShares Core S&P 500 UCITS ETF (Acc)",
  },
];
export type Fund = (typeof funds)[number];
export function fundFor(value: string) {
  return funds.find(
    (f) =>
      f.ticker === value || f.isin === value || "XETR:" + f.ticker === value,
  );
}
export function chartUrl(fund: Fund) {
  const settings = {
    symbol: "XETR:" + fund.ticker,
    interval: "D",
    range: "1M",
    timezone: "Europe/Madrid",
    theme: "dark",
    style: "3",
    locale: "es",
    autosize: true,
    allow_symbol_change: false,
    hide_side_toolbar: true,
    withdateranges: true,
    hide_volume: true,
    save_image: false,
  };
  return (
    "https://www.tradingview-widget.com/embed-widget/advanced-chart/?locale=es#" +
    encodeURIComponent(JSON.stringify(settings))
  );
}
