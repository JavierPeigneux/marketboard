import test from "node:test";
import assert from "node:assert/strict";
import { groupMinutes, intradayBounds, nearestPoint } from "../src/intraday.ts";
import { bars } from "../src/market.ts";

const range = { date: "2025-01-08", from: "09:37", to: "10:42", minutes: 5 };
const utc = (n) => new Date(n).toISOString();
test("NY minutes use US daylight saving and postmarket extends into the next UTC date", () => {
  const now = Date.parse("2025-12-01T22:00Z");
  assert.equal(
    utc(intradayBounds(range, now).start),
    "2025-01-08T14:37:00.000Z",
  );
  assert.equal(
    utc(intradayBounds({ ...range, date: "2025-03-14" }, now).start),
    "2025-03-14T13:37:00.000Z",
  );
  assert.equal(
    utc(intradayBounds({ ...range, to: "20:00" }, now).end),
    "2025-01-09T00:59:59.999Z",
  );
  const live = Date.parse("2025-01-08T14:50Z");
  assert.equal(intradayBounds(range, live).end, live);
});
test("reject empty, reversed, future and out-of-session times", () => {
  for (const patch of [
    { date: "" },
    { from: "" },
    { to: "09:37" },
    { to: "07:00" },
    { from: "03:59" },
    { to: "20:01" },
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
    { ...range, from: "15:59", to: "16:02", minutes: 1 },
  );
  assert.deepEqual(
    result.A.map((p) => p.c),
    [1, 2, 2],
  );
  assert.equal(mock.mock.calls.length, 2);
});
