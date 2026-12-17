import type { Intraday } from "./intraday";
import { useEffect, useState } from "react";
import { samplePoints, sampleQuotes } from "./demo";
import {
  bars,
  snapshots,
  extended,
  type Keys,
  type Period,
  type Point,
  type Quotes,
} from "./market";
export function useMarket(
  symbols: string[],
  symbol: string,
  keys: Keys | null,
  demo: boolean,
  period: Period,
  from: string,
  to: string,
  intraday?: Intraday,
) {
  const [quotes, setQuotes] = useState<Quotes>({});
  const [tick, refresh] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<{
    id: string;
    points: Point[];
    error?: string;
  }>({ id: "", points: [] });
  const list = symbols.join(",");
  useEffect(() => {
    const update = () => {
      if (!document.hidden) refresh((t) => t + 1);
    };
    const id = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  useEffect(() => {
    setQuotes({});
    setError("");
  }, [keys, demo]);
  useEffect(() => {
    if (!keys || demo || !list) {
      setLoading(false);
      return;
    }
    const controller = new AbortController(),
      signal = controller.signal;
    setLoading(true);
    const all = list.split(",");
    (async () => {
      try {
        const next = await snapshots(all, keys, signal);
        if (signal.aborted) return;
        try {
          const merged = await extended(next, keys, signal);
          if (signal.aborted) return;
          setQuotes(merged);
          setError("");
        } catch (e) {
          if (signal.aborted) return;
          setQuotes(next);
          setError(
            "Sin datos ampliados, se muestra IEX. " + (e as Error).message,
          );
        }
        setLoading(false);
        for (let i = 0; i < all.length; i += 75) {
          const result = await bars(
            all.slice(i, i + 75),
            "1M",
            "",
            "",
            keys,
            signal,
          );
          if (signal.aborted) return;
          setQuotes((q) =>
            Object.fromEntries(
              Object.entries(q).map(([s, v]) => [
                s,
                result[s] ? { ...v, mini: result[s].map((p) => p.c) } : v,
              ]),
            ),
          );
        }
      } catch (e) {
        if (!signal.aborted)
          setError(
            (e as Error).message + " · Revisa las horas de los precios.",
          );
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [list, keys, demo, tick]);
  const id = [
    symbol,
    period,
    from,
    to,
    demo,
    !!keys,
    JSON.stringify(intraday),
  ].join("|");
  useEffect(() => {
    const controller = new AbortController();
    if (!symbol || (!keys && !demo)) {
      setHistory({ id, points: [] });
      return;
    }
    const load = async () => {
      try {
        const points = demo
          ? sampleQuotes[symbol]
            ? samplePoints(symbol, period, from, to, intraday)
            : []
          : (
              await bars(
                [symbol],
                period,
                from,
                to,
                keys!,
                controller.signal,
                intraday,
              )
            )[symbol];
        if (!controller.signal.aborted) setHistory({ id, points });
      } catch (e) {
        if (!controller.signal.aborted)
          setHistory({ id, points: [], error: (e as Error).message });
      }
    };
    const timer = setTimeout(load, intraday && !demo ? 300 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [id, keys, tick]);
  return {
    quotes: demo ? sampleQuotes : quotes,
    error,
    loading,
    update: () => refresh((t) => t + 1),
    series: history.id === id ? history : null,
  };
}
