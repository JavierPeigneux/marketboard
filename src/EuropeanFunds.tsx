import { useState } from "react";
import { Star } from "lucide-react";
import { chartUrl, funds, type Fund } from "./etfs";

export function FundChart({ fund }: { fund: Fund }) {
  return (
    <section className="panel pad euroFund">
      <div className="between">
        <div>
          <h2>
            {fund.ticker} · {fund.name}
          </h2>
          <p>Xetra · EUR · {fund.isin} · Cotización con posible retraso</p>
        </div>
        <a
          href={"https://www.tradingview.com/symbols/XETR-" + fund.ticker + "/"}
          target="_blank"
          rel="noreferrer"
        >
          Ver en TradingView ↗
        </a>
      </div>
      <iframe
        title={"Cotización e histórico de " + fund.ticker + " en euros"}
        src={chartUrl(fund)}
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      />
    </section>
  );
}

export function EuropeanFunds({
  watch,
  toggle,
  chosen,
}: {
  watch: string[];
  toggle: (s: string) => void;
  chosen: string;
}) {
  const saved = funds.filter((f) => watch.includes(f.ticker));
  const [pick, set] = useState("");
  const current =
    funds.find((f) => f.ticker === (pick || chosen)) ?? saved[0] ?? funds[0];
  return (
    <>
      <section className="panel pad euroFund">
        <div className="between">
          <div>
            <h2>ETF europeos</h2>
            <p>Elige un fondo y pulsa la estrella para seguirlo en euros.</p>
          </div>
          <button
            className="icon"
            aria-label={
              (watch.includes(current.ticker) ? "Quitar " : "Seguir ") +
              current.ticker
            }
            aria-pressed={watch.includes(current.ticker)}
            onClick={() => toggle(current.ticker)}
          >
            <Star
              fill={watch.includes(current.ticker) ? "currentColor" : "none"}
            />
          </button>
        </div>
        <div className="fundList">
          {funds.map((f) => (
            <button
              key={f.ticker}
              className={current === f ? "primary" : "outline"}
              onClick={() => set(f.ticker)}
            >
              {watch.includes(f.ticker) && (
                <Star size={14} fill="currentColor" />
              )}
              {f.ticker}
            </button>
          ))}
        </div>
      </section>
      <FundChart fund={current} />
    </>
  );
}
