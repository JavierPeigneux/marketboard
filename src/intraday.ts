import type { Point } from "./market";

export type Intraday = {
  date: string;
  from: string;
  to: string;
  minutes: 1 | 5 | 15 | 60;
};

export const madridZone = "Europe/Madrid";
const madridTime = new Intl.DateTimeFormat("es-ES", {
  timeZone: madridZone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const madridClock = (t: number) => madridTime.format(t);
export const madridDate = (t: number) =>
  new Date(t).toLocaleDateString("sv-SE", { timeZone: madridZone });

const easternHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/New_York",
  hour: "2-digit",
  hourCycle: "h23",
});

// The session date is the trading day. Madrid's clock can pass midnight
// before the 20:00 New York close, but neither clock changes during trading.
export function madridSession(date: string) {
  const noon = Date.parse(date + "T12:00Z");
  if (
    !Number.isFinite(noon) ||
    new Date(noon).toISOString().slice(0, 10) !== date
  )
    return undefined;
  const start = noon + (4 - Number(easternHour.format(noon))) * 3600000;
  const end = start + 16 * 3600000;
  return {
    start,
    end,
    first: madridClock(start),
    last: madridClock(end),
    open: madridClock(start + 330 * 60000),
    close: madridClock(start + 12 * 3600000),
  };
}

export function intradayBounds(range: Intraday, now = Date.now()) {
  const { date, from, to } = range;
  const session = madridSession(date);
  if (!session || date < "2016-01-01")
    throw Error("Elige una fecha válida desde 2016.");
  const at = (time: string) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
    const [hour, minute] = time.split(":").map(Number);
    const hours = (hour - Number(session.first.slice(0, 2)) + 24) % 24;
    return session.start + (hours * 60 + minute) * 60000;
  };
  const start = at(from),
    end = at(to);
  if (!(start < end && end <= session.end))
    throw Error(
      `Elige un inicio anterior al fin entre las ${session.first} y las ${session.last} del día siguiente (hora de Madrid).`,
    );
  if (start > now)
    throw Error("La hora de inicio aún no ha llegado en Madrid.");
  return { start, end: Math.min(now, end + 59999, session.end - 1) };
}

// Keep the actual observation time, including for partial or sparse buckets.
export function groupMinutes(
  points: Point[],
  start: number,
  end: number,
  minutes: number,
) {
  let first: Point | undefined;
  const groups = new Map<number, Point>();
  for (const point of points) {
    if (point.t < start || point.t > end) continue;
    if (!first || point.t < first.t) first = point;
    const index = Math.ceil((point.t - start) / (minutes * 60000));
    const previous = groups.get(index);
    if (!previous || point.t >= previous.t) groups.set(index, point);
  }
  if (first) groups.set(0, first);
  return [...new Set(groups.values())].sort((a, b) => a.t - b.t);
}

export function nearestPoint(points: Point[], ratio: number) {
  const target = points[0].t + ratio * (points.at(-1)!.t - points[0].t);
  let lo = 0,
    hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t < target) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && target - points[lo - 1].t < points[lo].t - target
    ? lo - 1
    : lo;
}
