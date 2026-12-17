import { useEffect, useState } from "react";
import { balance, type Rate, type Currency, type Movement } from "./balance";
import { money, pct, tone } from "./chart";
import {
  RefreshCw,
  Wallet,
  ChartNoAxesCombined,
  ArrowLeftRight,
  Equal,
} from "lucide-react";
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
  const {
    latest,
    deposits,
    withdrawals,
    USD,
    EUR,
    investmentEUR,
    currencyEffectEUR,
  } = report;
  const signed = (n: number | null, currency = "EUR") =>
    n === null
      ? "—"
      : hide
        ? "••••"
        : (n >= 0.005 ? "+" : "") +
          money(Math.abs(n) < 0.005 ? 0 : n, currency);
  const indicators = [
    {
      label: "Inversiones en USD",
      icon: <ChartNoAxesCombined />,
      amount: USD.pnl,
      currency: "USD",
      percent: USD.percent,
      detail:
        investmentEUR === null
          ? "Pendiente de cotización"
          : signed(investmentEUR) + " al cambio actual",
    },
    {
      label: "Efecto de la divisa",
      icon: <ArrowLeftRight />,
      amount: currencyEffectEUR,
      currency: "EUR",
      percent: null,
      detail: hide
        ? "Cambio EUR/USD"
        : Math.abs(currencyEffectEUR) < 0.005
          ? "Sin efecto del cambio"
          : currencyEffectEUR > 0
            ? "El cambio te favorece"
            : "El cambio te perjudica",
    },
    {
      label: "Resultado final en EUR",
      icon: <Equal />,
      amount: EUR.pnl,
      currency: "EUR",
      percent: EUR.percent,
      detail: "Incluye el efecto de la divisa",
    },
  ];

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
      <section
        className="panel attribution"
        aria-label="Desglose del resultado"
      >
        <div className="indicators">
          {indicators.map(
            ({ label, icon, amount, currency, percent, detail }) => (
              <div key={label}>
                <h2>
                  {icon}
                  {label}
                </h2>
                <div className={"price " + (hide ? "" : tone(amount ?? 0))}>
                  {signed(amount, currency)}
                  {!hide && percent !== null && (
                    <span className="delta">{pct(percent)}</span>
                  )}
                </div>
                <small>{detail}</small>
              </div>
            ),
          )}
        </div>
        {!hide && investmentEUR !== null && EUR.pnl !== null && (
          <div className="reconcile">
            <span>Desglose en euros</span>
            <b>
              {money(investmentEUR, "EUR")} {currencyEffectEUR < 0 ? "−" : "+"}{" "}
              {money(Math.abs(currencyEffectEUR), "EUR")} ={" "}
              {money(EUR.pnl, "EUR")}
            </b>
          </div>
        )}
      </section>
      <div className="balances">
        {(["USD", "EUR"] as Currency[]).map((cur) => {
          const r = report[cur];
          const amount = (n: number | null) =>
            n === null ? "—" : hide ? "••••" : money(n, cur);

          return (
            <section className="panel balance" key={cur}>
              <div className="between">
                <h2>
                  <span>{cur === "USD" ? "$" : "€"}</span>
                  {cur === "USD" ? "Dólares" : "Euros"}
                </h2>
                <small>{cur}</small>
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
          Para calcular el efecto de la divisa, convertimos las aportaciones
          netas en dólares al último cambio del BCE y restamos lo que aportaste
          en euros al cambio de cada movimiento. Para los cambios históricos
          usamos el extracto y, cuando falta el dato, la última referencia del
          BCE disponible en esa fecha. Los importes se redondean al mostrarlos.
        </p>
      </section>
    </>
  );
}
