import { test } from "node:test";
import assert from "node:assert/strict";
import { seal, unlock } from "../src/vault.ts";

const keys = { id: "PK-fake", secret: "test-secret" };
const password = "local test phrase";

test("encrypted Paper keys reopen with the local password and use fresh randomness", async () => {
  const record = await seal(keys, password);
  for (const value of [password, keys.id, keys.secret])
    assert.ok(!record.includes(value));
  const other = await seal(keys, password);
  for (const field of ["salt", "iv", "data"])
    assert.notDeepEqual(JSON.parse(record)[field], JSON.parse(other)[field]);
  assert.deepEqual(await unlock(record, password), keys);
});

test("wrong password and modified records fail without losing the original", async () => {
  const record = await seal(keys, password);
  const modified = JSON.parse(record);
  modified.data[0] ^= 1;
  await assert.rejects(unlock(JSON.stringify(modified), password));
  await assert.rejects(unlock(record, "wrong passphrase"));
  await assert.rejects(unlock("invalid", password));
  assert.deepEqual(await unlock(record, password), keys);
});

test("rejects short passwords and non-Paper credentials", async () => {
  await assert.rejects(seal(keys, "short"));
  await assert.rejects(
    unlock(await seal({ ...keys, id: "live" }, password), password),
  );
});
