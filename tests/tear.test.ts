import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { masks, verifyTear } from "../lib/proof";
import { pattern, type Scene } from "../lib/pattern";
import { inspect, repair } from "../lib/solver";

const db = new PGlite();
beforeAll(async () => {
  await db.exec("create role anon; create role authenticated; create role stranger;");
  for (const file of readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync("migrations/" + file, "utf8"));
  }
  await db.exec("set role anon");
});
afterAll(async () => { await db.close(); });
afterEach(() => vi.unstubAllGlobals());

function card(word: string, scene: Scene, pins: number[] = []) {
  const source = pattern(word, scene);
  const r = repair(source, pins);
  if (!r.ok) throw new Error("Bad test card");
  return { source, sheet: r.sheet, kept: r.kept, args: masks(source, r.sheet, pins) };
}
const stars = card("US", "twins");
async function testBridge(cell: number | null, args = stars.args) {
  const row = await db.query<{ result: Record<string, unknown> }>(
    "select public.test_bridge($1,$2,$3,$4,$5) as result",
    [args.edition_id, args.source_bits, args.held_bits, args.lit_bits, cell],
  );
  return row.rows[0]!.result;
}

it("distinguishes the shared neck from the square joining the stars", async () => {
  expect(await testBridge(207)).toMatchObject({ cell: 207, loose: 31, paper: 3938, restored: 5 });
  expect(await testBridge(798)).toMatchObject({ cell: 798, loose: 13, connected: false });
});
it("agrees with a fresh browser flood fill for every bridge on four cards", async () => {
  for (const { sheet, kept, args } of [stars, card("0", "ridge"), card("NOOR", "ridge"), card("US", "twins", [798])]) {
    for (const cell of kept) {
      const cut = sheet.cut.slice();
      cut[cell] = 1;
      const { loose } = inspect({ ...sheet, cut });
      expect(await testBridge(cell, args)).toMatchObject({ loose: loose.length, cell });
    }
  }
});
it("accepts only real bridges on an intact card", async () => {
  for (const cell of [null, -1, 4536, 2147483647]) {
    await expect(testBridge(cell)).rejects.toThrow("Invalid bridge index");
  }
  for (const cell of [0, stars.source.cut.findIndex((v, i) => v === 1 && stars.sheet.cut[i] === 1)]) {
    expect(await testBridge(cell)).toEqual({ refused: "Choose a restored square" });
  }
  expect(await testBridge(207, { ...stars.args, held_bits: stars.args.source_bits }))
    .toEqual({ refused: "Expected a connected card" });
});
it("sends the intact masks and cell as a visitor, and flags a disagreement", async () => {
  const cfg = { url: "http://127.0.0.1:3001", key: "hpk_v1.local" };
  const data = await testBridge(798);
  const fetcher = vi.fn().mockImplementation(async () => Response.json(data));
  vi.stubGlobal("fetch", fetcher);
  expect(await verifyTear(cfg, stars.source, stars.sheet, [], 798, 13)).toBe(true);
  expect(fetcher).toHaveBeenCalledWith(cfg.url + "/rest/rpc/test_bridge", expect.objectContaining({
    body: JSON.stringify({ ...stars.args, cell_index: 798 }),
    headers: { "Content-Type": "application/json", apikey: cfg.key },
    credentials: "omit",
  }));
  expect(await verifyTear(cfg, stars.source, stars.sheet, [], 798, 12)).toBe(false);
  expect(await verifyTear(cfg, stars.source, stars.sheet, [], 207, 13)).toBe(false);
  await expect(verifyTear(cfg, stars.source, stars.sheet, [], 0, 0)).rejects.toThrow("restored");
});
it("allows authenticated users and keeps the RPC closed to unrelated roles", async () => {
  try {
    await db.exec("reset role; set role authenticated");
    expect(await testBridge(798)).toMatchObject({ loose: 13 });
    await db.exec("reset role; set role stranger");
    await expect(testBridge(798)).rejects.toThrow(/permission denied for function/);
  } finally {
    await db.exec("reset role; set role anon");
  }
});
