import type { Point } from "./market";

export type Intraday = {
  date: string;
  from: string;
  to: string;
  minutes: 1 | 5 | 15 | 60;
};

const easternHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/New_York",
  hour: "2-digit",
  hourCycle: "h23",
});

export function intradayBounds(range: Intraday, now = Date.now()) {
  const { date, from, to } = range;
  const noon = Date.parse(date + "T12:00Z");
  if (
    !Number.isFinite(noon) ||
    new Date(noon).toISOString().slice(0, 10) !== date ||
    date < "2016-01-01"
  )
    throw Error("Elige una fecha válida desde 2016.");
  if (
    ![from, to].every((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) ||
    from < "04:00" ||
    to > "20:00" ||
    from >= to
  )
    throw Error(
      "Elige un inicio anterior al fin entre las 04:00 y las 20:00 de Nueva York.",
    );
  // Both US clock changes occur before the extended session begins.
  const offset = (12 - Number(easternHour.format(noon))) * 3600000;
  const at = (time: string) => Date.parse(date + "T" + time + ":00Z") + offset;
  const start = at(from);
  if (start > now)
    throw Error("La hora de inicio aún no ha llegado en Nueva York.");
  return { start, end: Math.min(now, at(to) + 59999, at("20:00") - 1) };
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
