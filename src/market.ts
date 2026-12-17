import { intradayBounds, groupMinutes, type Intraday } from "./intraday.ts";
export type Keys = { id: string; secret: string };
export type Point = { t: number; c: number };
export type Quote = {
  price: number;
  prev: number;
  time: number;
  mini: number[];
  source?: "IEX" | "SIP";
  close?: number;
  closeDate?: string;
  post?: Point;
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
    new URLSearchParams({ feed: "iex", ...params });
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
          source: "IEX",
          close: q.dailyBar?.c,
          closeDate: q.dailyBar?.t ? ny(Date.parse(q.dailyBar.t)) : undefined,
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
  intraday?: Intraday,
) {
  const bounds =
    period === "Rango" && intraday ? intradayBounds(intraday) : undefined;
  const { a, b, frame } = bounds
    ? { a: "", b: "", frame: "1Min" }
    : windowFor(period, from, to);
  const params: Record<string, string> = {
    symbols: symbols.join(","),
    start: bounds ? new Date(bounds.start).toISOString() : a + "T00:00:00Z",
    end: new Date(
      bounds?.end ?? Math.min(Date.now(), Date.parse(b) + day - 1),
    ).toISOString(),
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
      (out[s] ??= []).push(...(frame === "1Day" ? pts : pts.filter(inSession)));
    }
    params.page_token = data.next_page_token;
  } while (params.page_token);
  if (frame !== "1Day") {
    const cutoff = delayedEnd();
    if (Date.parse(params.start) < cutoff) {
      const combined: Record<string, Point[]> = {};
      const sip: Record<string, string> = {
        ...params,
        feed: "sip",
        end: new Date(Math.min(Date.parse(params.end), cutoff)).toISOString(),
      };
      delete sip.page_token;
      try {
        do {
          const data = await request("bars", sip, keys, signal);
          for (const s of symbols) {
            for (const bar of data.bars?.[s] ?? []) {
              const point = { t: Date.parse(bar.t), c: bar.c };
              if (inSession(point) && !regular(point))
                (combined[s] ??= []).push(point);
            }
          }
          sip.page_token = data.next_page_token;
        } while (sip.page_token);
        for (const s of symbols) {
          const byTime = new Map(out[s].map((p) => [p.t, p]));
          for (const p of combined[s] ?? []) byTime.set(p.t, p);
          out[s] = [...byTime.values()].sort((a, b) => a.t - b.t);
        }
      } catch (err) {
        if (signal.aborted) throw err;
        throw Error(
          "Histórico ampliado no disponible. " + (err as Error).message,
        );
      }
    }
  }
  if (bounds && intraday)
    for (const s of symbols)
      out[s] = groupMinutes(out[s], bounds.start, bounds.end, intraday.minutes);
  if (period === "1D")
    for (const s of symbols) {
      const last = out[s].at(-1);
      if (last) out[s] = out[s].filter((p) => ny(p.t) === ny(last.t));
    }
  return out;
}

export function session(t: number) {
  const h = clock(t);
  return h < "04:00" || h >= "20:00"
    ? "Fuera de sesión"
    : h < "09:30"
      ? "Premercado"
      : h < "16:00"
        ? "Regular"
        : "Posmercado";
}
const inSession = (p: Point) => session(p.t) !== "Fuera de sesión";
// SIP history is available on Basic once it is more than 15 minutes old.
const delayedEnd = (now = Date.now()) =>
  Math.floor(now / 60000) * 60000 - 16 * 60000;

export async function extended(
  input: Quotes,
  keys: Keys,
  signal: AbortSignal,
  now = Date.now(),
) {
  const result: Quotes = {};
  const end = delayedEnd(now);
  const symbols = Object.keys(input);
  for (const s of symbols) {
    const q = input[s];
    result[s] = { ...q };
    if (q.closeDate && q.closeDate < ny(now) && q.close)
      result[s].prev = q.close;
  }
  // Use the last regular session to cover weekends and holidays.
  const candidates = symbols.filter((s) => input[s].time < end);
  for (let i = 0; i < candidates.length; i += 40) {
    const batch = candidates.slice(i, i + 40);
    const start = Math.max(
      now - 5 * day,
      Math.min(
        ...batch.map((s) => {
          const q = input[s];
          const date = q.closeDate ?? ny(q.time);
          return Date.parse(
            date +
              "T" +
              (date === ny(now) && clock(now) < "09:30" ? "08" : "20") +
              ":00:00Z",
          );
        }),
      ),
    );
    if (start >= end) continue;
    const params: Record<string, string> = {
      symbols: batch.join(","),
      timeframe: "1Min",
      feed: "sip",
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      limit: "10000",
      sort: "desc",
    };
    do {
      const data = await request("bars", params, keys, signal);
      for (const s of batch) {
        const q = result[s];
        for (const bar of data.bars?.[s] ?? []) {
          const t = Date.parse(bar.t);
          if (!(bar.c > 0) || t > end || t < input[s].time - 60000) continue;
          const kind = session(t);
          if (kind !== "Posmercado" && kind !== "Premercado") continue;
          if (kind === "Posmercado" && (!q.post || t > q.post.t))
            q.post = { t, c: bar.c };
          if (t <= q.time) continue;
          q.price = bar.c;
          q.time = t;
          q.source = "SIP";
          if (q.closeDate && ny(t) > q.closeDate && q.close) q.prev = q.close;
        }
      }
      params.page_token = data.next_page_token;
    } while (params.page_token);
  }
  return result;
}
