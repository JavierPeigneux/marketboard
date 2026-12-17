import { useEffect, useState } from "react";
import { balance, type Rate, type Currency, type Movement } from "./balance";
import { money, pct, tone } from "./chart";
import { RefreshCw, Wallet } from "lucide-react";
const cache = "marketboard.ecb.v1";
function cached(): Rate[] {
  try {
    return JSON.parse(localStorage.getItem(cache) ?? "[]");
  } catch {
    return [];
  }
}
export function BalanceView({
  movements,
  market,
  hide,
  onImport,
  connected,
  invested,
}: {
  movements?: Movement[];
  market: number | null;
  hide: boolean;
  onImport: () => void;
  connected: boolean;
  invested: number;
}) {
  const [rates, setRates] = useState<Rate[]>(cached);
  const [error, fail] = useState(false);
  const [retry, refresh] = useState(0);
  const [loading, wait] = useState(false);
  const dates = movements?.map((m) => m.date).sort() ?? [];
  const first = dates[0];
  useEffect(() => {
    if (!first) return;
    const controller = new AbortController();
    const from = new Date(Date.parse(first) - 10 * 86400000)
      .toISOString()
      .slice(0, 10);
    async function load() {
      wait(true);
      fail(false);
      try {
        const res = await fetch(
          "https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD&providers=ECB&from=" +
            from,
          {
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(12000),
            ]),
            referrerPolicy: "no-referrer",
            credentials: "omit",
          },
        );
        if (!res.ok) throw Error();
        const data: Rate[] = await res.json();
        if (
          !Array.isArray(data) ||
          !data.length ||
          data.some((d) => !Number.isFinite(d.rate) || !d.date)
        )
          throw Error();
        if (controller.signal.aborted) return;
        setRates(data);
        localStorage.setItem(cache, JSON.stringify(data));
      } catch {
        if (!controller.signal.aborted) fail(true);
      } finally {
        if (!controller.signal.aborted) wait(false);
      }
    }
    load();
    const timer = setInterval(load, 3600000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [first, retry]);
  if (!movements?.length)
    return (
      <section className="panel empty pad">
        <Wallet />
        <h2>Faltan los movimientos de efectivo</h2>
        <p>
          Importa el CSV completo de operaciones desde la primera aportación,
          con ingresos y retiradas. Se conservarán la watchlist y el historial
          de ventas.
        </p>
        <button className="primary" onClick={onImport}>
          Importar movimientos
        </button>
      </section>
    );
  const reload = (
    <button onClick={() => refresh((v) => v + 1)} disabled={loading}>
      <RefreshCw className={loading ? "spin" : ""} />
      Actualizar cambio
    </button>
  );
  if (!rates.length)
    return (
      <section className="panel empty pad">
        {error
          ? "No se ha podido obtener el cambio del BCE."
          : "Consultando los cambios históricos del BCE…"}
        {reload}
      </section>
    );
  let report;
  try {
    report = balance(movements, rates, market);
  } catch (e) {
    return (
      <div className="warn">
        {(e as Error).message} {reload}
      </div>
    );
  }
  const { latest, deposits, withdrawals } = report;
  const date = (v: string) =>
    new Date(v + "T12:00Z").toLocaleDateString("es-ES", {
      dateStyle: "medium",
    });
  return (
    <>
      {market === null && (
        <div className="warn">
          {connected
            ? "Se necesitan precios para todas las posiciones en USD."
            : "Conecta Alpaca para calcular el valor actual y el resultado."}
        </div>
      )}
      {error && (
        <div className="warn">
          No se pudo actualizar el cambio. Usando la última referencia guardada
          del {date(latest.date)}.
        </div>
      )}
      <div className="balances">
        {(["USD", "EUR"] as Currency[]).map((cur) => {
          const r = report[cur];
          const amount = (n: number | null) =>
            n === null ? "—" : hide ? "••••" : money(n, cur);
          const loss = r.pnl !== null && r.pnl < 0;
          return (
            <section className="panel balance" key={cur}>
              <div className="between">
                <h2>
                  <span>{cur === "USD" ? "$" : "€"}</span>
                  {cur === "USD" ? "Dólares" : "Euros"}
                </h2>
                <small>{cur}</small>
              </div>
              <div className="result">
                <p>
                  {r.pnl === null
                    ? "Resultado total"
                    : loss
                      ? "Pérdida total"
                      : r.pnl > 0
                        ? "Ganancia total"
                        : "Resultado total"}
                </p>
                <div className={"price " + tone(r.pnl ?? 0)}>
                  {amount(r.pnl)}
                  {!hide && r.percent !== null && (
                    <span className="delta">{pct(r.percent)}</span>
                  )}
                </div>
              </div>
              <div className="net">
                <div>
                  <p>Aportación neta</p>
                  <b>{amount(r.net)}</b>
                </div>
                <div>
                  <p>Patrimonio actual</p>
                  <b>{amount(r.equity)}</b>
                </div>
              </div>
              <div className="balanceRows">
                {[
                  ["Ingresos (" + deposits + ")", amount(r.paid)],
                  ["Retiradas (" + withdrawals + ")", amount(-r.withdrawn)],
                  ["Aportación neta", amount(r.net)],
                  ["Acciones a precio de mercado", amount(r.market)],
                  ["Efectivo estimado", amount(r.available)],
                  ["Patrimonio actual", amount(r.equity)],
                ].map(([label, v]) => (
                  <div key={label} className="between">
                    <span>{label}</span>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <section className="panel method">
        <div className="between">
          <h2>
            1 EUR ={" "}
            {latest.rate.toLocaleString("es-ES", { minimumFractionDigits: 4 })}{" "}
            USD
          </h2>
          {reload}
        </div>
        <p>
          Cambio de referencia del{" "}
          <a href="https://frankfurter.dev/" target="_blank" rel="noreferrer">
            BCE vía Frankfurter
          </a>{" "}
          del {date(latest.date)}. Extracto del {date(first)} al{" "}
          {date(dates.at(-1)!)}.
        </p>
        <p>
          El resultado es el patrimonio actual menos las aportaciones netas. El
          porcentaje se calcula sobre esas aportaciones. El efectivo incorpora
          ventas, compras y dividendos por el importe total del extracto. Se
          parte de saldo cero.
        </p>
        <p>
          El coste de las posiciones abiertas es{" "}
          {hide ? "••••" : money(invested)} antes de comisiones. El resultado
          total incluye también las operaciones cerradas y los gastos incluidos
          en los movimientos. Las cifras son estimaciones, sin impuestos
          pendientes.
        </p>
        <p>
          Cada ingreso y retirada se convierte al cambio del extracto o, si
          falta, al último cambio del BCE disponible en esa fecha. El patrimonio
          se convierte al cambio de referencia más reciente. Por eso las
          rentabilidades en euros y dólares pueden diferir.
        </p>
      </section>
    </>
  );
}
