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
    if (url.includes("feed=sip")) return Response.json({ bars: {} });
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
  assert.equal(fake.mock.calls.length, 4);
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
import { extended, session } from "../src/market.ts";
test("delayed consolidated postmarket and premarket quotes use the most recent eligible price", async (t) => {
  const now = Date.parse("2026-12-17T09:25Z");
  t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url).searchParams;
    assert.equal(params.get("feed"), "sip");
    assert.ok(Date.parse(params.get("end")) <= now - 15 * 60000);
    return Response.json({
      bars: {
        A: [
          { t: "2026-12-17T09:03Z", c: 102 },
          { t: "2026-12-17T00:59Z", c: 101 },
        ],
        B: [{ t: "2026-12-17T00:58Z", c: 103 }],
      },
    });
  });
  const q = {
    price: 100,
    prev: 90,
    time: Date.parse("2026-12-16T20:59Z"),
    closeDate: "2026-12-16",
    close: 100,
    source: "IEX",
  };
  const r = await extended(
    { A: q, B: q, C: { ...q, time: now - 60000, price: 105 } },
    {},
    new AbortController().signal,
    now,
  );
  assert.equal(r.A.price, 102);
  assert.equal(r.A.post.c, 101);
  assert.equal(r.A.prev, 100);
  assert.equal(r.B.price, 103);
  assert.equal(r.C.price, 105);
  assert.equal(session(r.A.time), "Premercado");
  assert.equal(session(r.B.time), "Posmercado");
  assert.equal(session(Date.parse("2026-07-07T20:00Z")), "Posmercado");
});
test("intraday chart includes consolidated trades after the regular close", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json({
      bars: {
        A: [
          url.includes("feed=sip")
            ? { t: "2026-01-12T23:00Z", c: 8 }
            : { t: "2026-01-12T20:55Z", c: 7 },
        ],
      },
    }),
  );
  const r = await bars(
    ["A"],
    "Rango",
    "2026-01-12",
    "2026-01-12",
    {},
    new AbortController().signal,
  );
  assert.deepEqual(
    r.A.map((p) => p.c),
    [7, 8],
  );
});
