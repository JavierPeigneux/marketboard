import { test } from "node:test";
import assert from "node:assert/strict";
import { localNames, parseDirectory } from "../src/names.ts";
import { empty, parseCSV, merge } from "../src/portfolio.ts";
test("recovers company names from older sales when a trades CSV only provided tickers", () => {
  const old = {
    ...empty(),
    names: { ABC: "ABC", XYZ: "XYZ" },
    sales: [{ symbol: "ABC", name: "Example Industries" }],
  };
  const book = merge(
    old,
    parseCSV("Symbol,Quantity,Average Price,Currency\nABC,5,12,USD"),
  );
  assert.equal(book.names.ABC, "Example Industries");
  assert.equal(
    localNames(old, { XYZ: "Example Holdings" }).XYZ,
    "Example Holdings",
  );
});
test("directory skips test securities and cleans share class suffixes", () => {
  assert.deepEqual(
    parseDirectory(
      "Y|ABC|Example - Common Stock|Q|Q|N|100|N\nY|TEST|Test|Q|Q|N|100|Y",
    ),
    { ABC: "Example" },
  );
});
