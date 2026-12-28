// Only for the Gen 3 CLI's local container. Never looks up an AWS account.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pattern } from "../lib/pattern.ts";
import { repair } from "../lib/solver.ts";

const file = JSON.parse(readFileSync("amplify.local.json", "utf8"));
const api = new URL(file.local.endpoint);
assert(
  ["127.0.0.1", "localhost", "[::1]"].includes(api.hostname) &&
    api.protocol === "http:" &&
    !api.username &&
    !api.password &&
    api.pathname === "/" &&
    !api.search &&
    !api.hash,
  "Expected a loopback URL from aws amplifygen3 local run",
);

const original = pattern("NOOR", "ridge");
const result = repair(original);
assert(result.ok);
const endpoint = new URL("/rest/rpc/prove_sheet", api);
const bare = "0".repeat(original.cut.length);
async function check(held, lit = bare, cell_index) {
  const url = cell_index === undefined ? endpoint : new URL("/rest/rpc/test_bridge", api);
  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    headers: { apikey: "hpk_v1.local", "content-type": "application/json" },
    body: JSON.stringify({
      edition_id: "postcard-v1",
      source_bits: original.cut.join(""),
      held_bits: held.cut.join(""),
      lit_bits: lit,
      cell_index,
    }),
  });
  assert.equal(response.status, 200, "Check local migrations and Data API grants");
  return response.json();
}
assert.deepEqual(await check(original), {
  connected: false,
  loose: 104,
  restored: 0,
  paper: 3749,
  widthMm: 168,
  heightMm: 108,
});
assert.deepEqual(await check(result.sheet), {
  connected: true,
  loose: 0,
  restored: 6,
  paper: 3755,
  widthMm: 168,
  heightMm: 108,
});
const [covered] = result.kept;
assert.deepEqual(
  await check(result.sheet, bare.slice(0, covered) + "1" + bare.slice(covered + 1)),
  { connected: false, refused: "Changed paper or protected light" },
);
const tear = await check(result.sheet, bare, covered);
assert.equal(tear.cell, 1714);
assert.equal(tear.loose, 45);
assert.equal(tear.connected, false);
assert.equal(tear.restored, 5);
assert.equal(tear.paper, 3754);
process.stdout.write("Local visitor RPCs passed for NOOR, a covered pin and a one-square tear.\n");
