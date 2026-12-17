import { test } from "node:test";
import assert from "node:assert/strict";
import { windowFor, bars, regular, snapshots } from "../src/market.ts";
test("range boundaries and calendar months", () => {
  const now = Date.parse("2026-03-31T12:00Z");
  assert.equal(windowFor("1M", "", "", now).a, "2026-02-28");
  assert.equal(windowFor("1A", "", "", now).a, "2025-03-31");
  assert.equal(windowFor("1S", "", "", now).frame, "15Min");
  assert.throws(() => windowFor("Rango", "2026-02-02", "2026-01-01", now));
});
test("New York trading session handles daylight saving", () => {
  assert.ok(regular({ t: Date.parse("2026-07-07T13:30Z") }));
  assert.ok(!regular({ t: Date.parse("2026-01-07T13:30Z") }));
});
test("pages, last session and snapshot cost reference", async (t) => {
  const fake = t.mock.method(globalThis, "fetch", async (url) => {
    assert.ok(url.includes("feed=iex"));
    if (url.includes("snapshots"))
      return Response.json({
        ABC: {
          latestTrade: { p: 42, t: "2026-04-02T15:00Z" },
          prevDailyBar: { c: 41 },
        },
      });
    const second = url.includes("page_token=next");
    return Response.json({
      bars: {
        ABC: [
          {
            t: second ? "2026-04-02T15:00Z" : "2026-04-01T15:00Z",
            c: second ? 42 : 40,
          },
        ],
      },
      next_page_token: second ? null : "next",
    });
  });
  const out = await bars(
    ["ABC"],
    "1D",
    "",
    "",
    {},
    new AbortController().signal,
  );
  assert.deepEqual(
    out.ABC.map((p) => p.c),
    [42],
  );
  assert.equal((await snapshots(["ABC"], {})).ABC.prev, 41);
  assert.equal(fake.mock.calls.length, 3);
});
test("requests use the market data domain, keep credentials out of URLs and report permission errors", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).origin, "https://data.alpaca.markets");
    assert.ok(!url.includes("fake-secret"));
    assert.equal(options.headers["APCA-API-SECRET-KEY"], "fake-secret");
    assert.equal(options.redirect, "error");
    return new Response(null, { status: 403 });
  });
  await assert.rejects(
    snapshots(["ABC"], { id: "PKtest", secret: "fake-secret" }),
    /Acceso rechazado/,
  );
});
