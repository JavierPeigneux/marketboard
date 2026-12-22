import test from "node:test";
import assert from "node:assert/strict";
import {
  madridClock,
  madridDate,
  madridSession,
  groupMinutes,
  intradayBounds,
  nearestPoint,
} from "../src/intraday.ts";
import { bars } from "../src/market.ts";

const range = { date: "2025-01-08", from: "15:37", to: "16:42", minutes: 5 };
const utc = (n) => new Date(n).toISOString();
test("Madrid labels follow Spanish time regardless of device location", () => {
  assert.equal(madridClock(Date.parse("2026-12-22T11:40:00-05:00")), "17:40");
  assert.equal(madridClock(Date.parse("2026-07-07T11:40:00-04:00")), "17:40");
  assert.equal(madridClock(Date.parse("2026-03-16T11:40:00-04:00")), "16:40");
  assert.equal(madridDate(Date.parse("2026-12-22T23:00Z")), "2026-12-23");
});

test("Madrid session bounds follow both US and European daylight saving changes", () => {
  for (const [date, shifted] of [
    ["2026-01-08", false],
    ["2026-03-16", true],
    ["2026-07-07", false],
    ["2026-10-28", true],
    ["2026-11-02", false],
  ]) {
    const { first, open, close, last } = madridSession(date);
    assert.deepEqual(
      [first, open, close, last],
      shifted
        ? ["09:00", "14:30", "21:00", "01:00"]
        : ["10:00", "15:30", "22:00", "02:00"],
    );
  }
});

test("Madrid ranges preserve the selected minutes and next-day postmarket", () => {
  const now = Date.parse("2025-12-01T22:00Z");
  assert.equal(
    utc(intradayBounds(range, now).start),
    "2025-01-08T14:37:00.000Z",
  );
  assert.equal(
    utc(
      intradayBounds({ ...range, date: "2025-03-14", from: "14:37" }, now)
        .start,
    ),
    "2025-03-14T13:37:00.000Z",
  );
  assert.equal(
    utc(intradayBounds({ ...range, to: "02:00" }, now).end),
    "2025-01-09T00:59:59.999Z",
  );
  const late = intradayBounds({ ...range, from: "23:55", to: "00:05" }, now);
  assert.equal(utc(late.start), "2025-01-08T22:55:00.000Z");
  assert.equal(utc(late.end), "2025-01-08T23:05:59.999Z");
  const live = Date.parse("2025-01-08T14:50Z");
  assert.equal(intradayBounds(range, live).end, live);
});
test("reject empty, reversed, future and out-of-session times", () => {
  for (const patch of [
    { date: "" },
    { from: "" },
    { to: "15:37" },
    { to: "15:00" },
    { from: "09:59" },
    { to: "02:01" },
    { date: "2025-02-30" },
  ])
    assert.throws(() => intradayBounds({ ...range, ...patch }));
  assert.throws(() => intradayBounds(range, Date.parse("2025-01-08T14:00Z")));
});
test("hourly and minute series preserve endpoint prices, partial groups and trading gaps", () => {
  const points = [0, 1, 2, 5, 60, 65].map((m) => ({ t: m * 60000, c: m }));
  for (const [minutes, expected] of [
    [1, [0, 1, 2, 5, 60, 65]],
    [5, [0, 5, 60, 65]],
    [15, [0, 5, 60, 65]],
    [60, [0, 60, 65]],
  ]) {
    assert.deepEqual(
      groupMinutes(points, 0, 65 * 60000, minutes).map((p) => p.c),
      expected,
    );
  }
  assert.equal(nearestPoint(points, 0.8), 4);
  assert.equal(nearestPoint(points, 0.15), 3);
  assert.deepEqual(groupMinutes([], 0, 3600000, 1), []);
});
test("custom minute queries request precise boundaries and trim IEX and delayed SIP", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url).searchParams;
    assert.equal(params.get("timeframe"), "1Min");
    assert.equal(params.get("start"), "2025-01-08T20:59:00.000Z");
    assert.equal(params.get("end"), "2025-01-08T21:02:59.999Z");
    const c = params.get("feed") === "sip" ? 2 : 1;
    return Response.json({
      bars: {
        A: ["20:58", "20:59", "21:00", "21:02", "21:03"].map((h) => ({
          t: "2025-01-08T" + h + "Z",
          c,
        })),
      },
    });
  });
  const result = await bars(
    ["A"],
    "Rango",
    "",
    "",
    {},
    new AbortController().signal,
    { ...range, from: "21:59", to: "22:02", minutes: 1 },
  );
  assert.deepEqual(
    result.A.map((p) => p.c),
    [1, 2, 2],
  );
  assert.equal(mock.mock.calls.length, 2);
});
