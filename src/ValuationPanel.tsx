import { useEffect, useState } from "react";
import { fetchEarnings, pe, type Earnings } from "./valuation";
import { money } from "./chart";

const cache = new Map<string, { data: Earnings | null; expires: number }>();
const ttl = 15 * 60 * 1000;

export function Valuation({
  symbol,
  exchange,
  price,
  source,
}: {
  symbol: string;
  exchange?: string;
  price?: number;
  source?: string;
}) {
  const [result, set] = useState<Earnings | null | "error">();
  const [retry, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const key = (exchange ?? "") + ":" + symbol;
    async function load() {
      const cached = cache.get(key);
      if (cached && cached.expires > Date.now()) {
        set(cached.data);
        return;
      }
      try {
        const data = await fetchEarnings(
          symbol,
          exchange,
          AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        );
        if (controller.signal.aborted) return;
        cache.set(key, { data, expires: Date.now() + ttl });
        set(data);
      } catch {
        if (!controller.signal.aborted) set("error");
      }
    }
    load();
    const interval = setInterval(load, ttl);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [symbol, exchange, retry]);
  if (result === null)
    return <p className="peNote">PER no disponible para este valor.</p>;
  if (result === "error")
    return (
      <div className="peNote">
        No se pudo consultar el PER.{" "}
        <button
          onClick={() => {
            set(undefined);
            refresh((n) => n + 1);
          }}
        >
          Reintentar
        </button>
      </div>
    );
  const current = price ?? result?.price ?? null;
  return (
    <section
      className="valuation"
      aria-label="Valoración actual"
      aria-live="polite"
    >
      <div>
        <small>PER · 12 meses</small>
        <strong>{result ? pe(current, result.trailing) : "…"}</strong>
      </div>
      <div>
        <small>PER forward · Próx. ejercicio</small>
        <strong>{result ? pe(current, result.forecast) : "…"}</strong>
      </div>
      <details>
        <summary>
          Cómo se calcula · {price ? "Alpaca + TradingView" : "TradingView"}
        </summary>
        <p>
          Precio de referencia {current ? money(current) : "—"} ·{" "}
          {price ? (source ?? "Alpaca") : "TradingView"}. Los dos múltiplos usan
          el último precio disponible, con independencia del rango del gráfico.
        </p>
        <p>
          El PER usa el beneficio por acción diluido de los últimos 12 meses (
          {result?.trailing != null ? money(result.trailing) : "sin datos"}). El
          PER forward usa la estimación para el próximo ejercicio fiscal (
          {result?.forecast != null ? money(result.forecast) : "sin datos"}). Si
          el beneficio es negativo o cero, el múltiplo no es significativo.
        </p>
        <p>
          Beneficios por acción de TradingView. Las estimaciones pueden cambiar.
        </p>
      </details>
    </section>
  );
}
