import { useState } from "react";
import { money, tone } from "./chart";
import { summarizeSales, type Sale } from "./portfolio";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";

export function Realized({
  sales,
  name,
  hide,
  onSelect,
}: {
  sales: Sale[];
  name: (symbol: string) => string;
  hide: boolean;
  onSelect: (s: string) => void;
}) {
  const currencies = [...new Set(sales.map((s) => s.currency))].sort((a, b) =>
    a === "USD" ? -1 : b === "USD" ? 1 : a.localeCompare(b),
  );
  const [pick, set] = useState(currencies[0]);
  const currency = currencies.includes(pick) ? pick : currencies[0];
  const data = sales.filter((s) => s.currency === currency);
  const groups = summarizeSales(data).sort((a, b) => b.pnl - a.pnl);
  const months = new Map<string, number>();
  for (const s of data) {
    const k = s.sold.slice(0, 7);
    months.set(k, (months.get(k) ?? 0) + s.pnl);
  }
  const entries = [...months.entries()].sort(([a], [b]) => a.localeCompare(b));
  const max = Math.max(0.01, ...entries.map(([, v]) => Math.abs(v)));
  const [highlight, focus] = useState("");
  const total = data.reduce((a, b) => a + b.pnl, 0);
  const value = months.get(highlight) ?? total;
  const format = (n: number) => (hide ? "••••" : money(n, currency));
  const month = (key: string, long = false) =>
    new Date(key + "-01T12:00Z").toLocaleDateString("es-ES", {
      month: long ? "long" : "short",
      year: long ? "numeric" : "2-digit",
    });
  return (
    <div className="columns realized">
      <section className="panel">
        <div className="between">
          <div>
            <p>
              {months.has(highlight)
                ? month(highlight, true)
                : "Resultado acumulado"}{" "}
              · {currency}
            </p>
            <strong className={tone(value)}>{format(value)}</strong>
          </div>
          <div className="periods">
            {currencies.map((c) => (
              <button
                key={c}
                className={currency === c ? "chosen" : ""}
                onClick={() => {
                  set(c);
                  focus("");
                }}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="bars" onPointerLeave={() => focus("")}>
          {entries.map(([key, v]) => (
            <button
              key={key}
              className={tone(v) + (key === highlight ? " lit" : "")}
              aria-label={month(key, true) + " " + format(v)}
              onClick={() => focus(key)}
              onFocus={() => focus(key)}
              onPointerEnter={() => focus(key)}
              onBlur={() => focus("")}
            >
              <span
                style={{
                  height: Math.max(1, (Math.abs(v) / max) * 46) + "%",
                  ...(v >= 0 ? { bottom: "50%" } : { top: "50%" }),
                }}
              />
              <small>{month(key)}</small>
            </button>
          ))}
        </div>
        <div className="foot">
          <span>Resultado bruto por mes de venta</span>
          <span>
            {data.length} lotes · {groups.length} valores
          </span>
        </div>
      </section>
      <section className="panel movers">
        <div className="between">
          <h2>Mayor impacto</h2>
          <small>{currency}</small>
        </div>
        {groups
          .sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl))
          .slice(0, 5)
          .map((g) => (
            <button key={g.symbol} onClick={() => onSelect(g.symbol)}>
              <span className={tone(g.pnl)}>
                {g.pnl < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
              </span>
              <div>
                <b>{g.symbol}</b>
                <small title={name(g.symbol)}>{name(g.symbol)}</small>
              </div>
              <small>
                {g.count} {g.count === 1 ? "lote" : "lotes"}
              </small>
              <b className={tone(g.pnl)}>{format(g.pnl)}</b>
            </button>
          ))}
      </section>
    </div>
  );
}
