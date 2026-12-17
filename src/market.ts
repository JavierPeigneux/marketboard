export type Keys = { id: string; secret: string };
export type Point = { t: number; c: number };
export type Quote = {
  price: number;
  prev: number;
  time: number;
  mini: number[];
};
export type Quotes = Record<string, Quote>;
export type Period = "1D" | "1S" | "1M" | "1A" | "Rango";
export const day = 86400000;
export const ny = (t: number) =>
  new Date(t).toLocaleDateString("sv-SE", { timeZone: "America/New_York" });
export const clock = (t: number) =>
  new Date(t).toLocaleTimeString("en-GB", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
  });
export const regular = (p: Point) =>
  clock(p.t) >= "09:30" && clock(p.t) < "16:00";
export function windowFor(
  period: Period,
  from: string,
  to: string,
  now = Date.now(),
) {
  const today = ny(now),
    start = new Date(today + "T00:00:00Z");
  if (period === "1D") start.setUTCDate(start.getUTCDate() - 8);
  if (period === "1S") start.setUTCDate(start.getUTCDate() - 7);
  if (period === "1M" || period === "1A") {
    const d = start.getUTCDate();
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() - (period === "1M" ? 1 : 12));
    const next = new Date(start);
    next.setUTCMonth(next.getUTCMonth() + 1, 0);
    start.setUTCDate(Math.min(d, next.getUTCDate()));
  }
  const a = period === "Rango" ? from : start.toISOString().slice(0, 10),
    b = period === "Rango" ? to : today;
  if (!a || !b || a > b || b > today || a < "2016-01-01")
    throw Error("Selecciona fechas válidas desde 2016 hasta hoy.");
  const span = (Date.parse(b) - Date.parse(a)) / day;
  return {
    a,
    b,
    frame: period === "1D" || span <= 1 ? "5Min" : span <= 9 ? "15Min" : "1Day",
  };
}
async function request(
  path: string,
  params: Record<string, string>,
  keys: Keys,
  signal?: AbortSignal,
) {
  const url =
    "https://data.alpaca.markets/v2/stocks/" +
    path +
    "?" +
    new URLSearchParams({ ...params, feed: "iex" });
  const res = await fetch(url, {
    headers: { "APCA-API-KEY-ID": keys.id, "APCA-API-SECRET-KEY": keys.secret },
    redirect: "error",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(18000)])
      : AbortSignal.timeout(18000),
  });
  if (!res.ok)
    throw Error(
      [401, 403].includes(res.status)
        ? "Acceso rechazado. Comprueba las claves Paper de Alpaca."
        : res.status === 429
          ? "Límite de Alpaca. Espera un minuto."
          : "Alpaca respondió con error " + res.status,
    );
  return res.json();
}
export async function snapshots(
  symbols: string[],
  keys: Keys,
  signal?: AbortSignal,
) {
  const result: Quotes = {};
  for (let i = 0; i < symbols.length; i += 75) {
    const batch = symbols.slice(i, i + 75);
    const data = await request(
      "snapshots",
      { symbols: batch.join(",") },
      keys,
      signal,
    );
    for (const s of batch) {
      const q = data[s];
      const price = q?.latestTrade?.p ?? q?.dailyBar?.c;
      if (price > 0)
        result[s] = {
          price,
          prev: q.prevDailyBar?.c ?? 0,
          time: Date.parse(q.latestTrade?.t ?? q.dailyBar.t),
          mini: [],
        };
    }
  }
  return result;
}
export async function bars(
  symbols: string[],
  period: Period,
  from: string,
  to: string,
  keys: Keys,
  signal: AbortSignal,
) {
  const { a, b, frame } = windowFor(period, from, to);
  const params: Record<string, string> = {
    symbols: symbols.join(","),
    start: a + "T00:00:00Z",
    end: new Date(Math.min(Date.now(), Date.parse(b) + day - 1)).toISOString(),
    timeframe: frame,
    adjustment: "split",
    limit: "10000",
  };
  const out: Record<string, Point[]> = {};
  do {
    const data = await request("bars", params, keys, signal);
    for (const s of symbols) {
      const pts: Point[] = (data.bars?.[s] ?? []).map(
        (v: { t: string; c: number }) => ({ t: Date.parse(v.t), c: v.c }),
      );
      (out[s] ??= []).push(...(frame === "1Day" ? pts : pts.filter(regular)));
    }
    params.page_token = data.next_page_token;
  } while (params.page_token);
  if (period === "1D")
    for (const s of symbols) {
      const last = out[s].at(-1);
      if (last) out[s] = out[s].filter((p) => ny(p.t) === ny(last.t));
    }
  return out;
}
