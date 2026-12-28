import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pattern, START } from "../lib/pattern";
import { masks } from "../lib/proof";
import { repair } from "../lib/solver";

const db = new PGlite();
const source = pattern(START.word, START.scene);
const result = repair(source);
if (!result.ok) throw new Error("Bad sample");
const inputs = masks(source, result.sheet, []);
async function call(patch: Partial<typeof inputs> = {}) {
  const p = { ...inputs, ...patch };
  const r = await db.query<{ verdict: unknown }>("select public.prove_sheet($1,$2,$3,$4) as verdict", [
    p.edition_id,
    p.source_bits,
    p.held_bits,
    p.lit_bits,
  ]);
  return r.rows[0]!.verdict;
}

beforeAll(async () => {
  // Amplify already provisions these roles. Create them only in the in-memory test cluster.
  // Be as generous as a managed platform can be, so that the migration has to revoke.
  await db.exec(`create role anon; create role authenticated; create role stranger;
    alter default privileges in schema public grant all on tables to anon, authenticated;`);
  await db.exec(readFileSync("migrations/20261227232000_sheet_proofs.sql", "utf8"));
  await db.exec("insert into public.paper_editions values ('draft', 6, 6, 3, false); set role anon;");
});
afterAll(async () => {
  await db.close();
});

const refused = (why: string) => ({ connected: false, refused: why });

describe("migration as a visitor in embedded PostgreSQL", () => {
  it("uses the Gen 3 PostgreSQL major version", async () => {
    const v = await db.query<{ major: number }>(
      "select current_setting('server_version_num')::integer / 10000 as major",
    );
    expect(v.rows[0]!.major).toBe(17);
  });
  it("checks the shared star bridge and the maker's alternative", async () => {
    const stars = pattern("US", "twins");
    for (const pins of [[], [798]]) {
      const r = repair(stars, pins);
      if (!r.ok) throw new Error("Bad star pattern");
      expect(await call(masks(stars, r.sheet, pins))).toMatchObject({
        connected: true,
        restored: pins.length === 0 ? 6 : 8,
        loose: 0,
      });
    }
  });
  it("publishes the release only", async () => {
    const rows = await db.query("select edition from public.paper_editions");
    expect(rows.rows).toEqual([{ edition: "postcard-v1" }]);
  });
  it("refuses writes", async () => {
    for (const write of [
      "update public.paper_editions set published = true",
      "insert into public.paper_editions values ('mine', 9, 9, 2, true)",
      "truncate public.paper_editions",
    ])
      await expect(db.exec(write)).rejects.toThrow(/permission denied/);
  });
  it("hides a draft from the RPC too", async () => {
    await expect(call({ edition_id: "draft" })).rejects.toThrow("Unknown edition");
  });
  it("counts exactly the three loose centers before repair", async () => {
    expect(await call({ held_bits: inputs.source_bits })).toEqual({
      loose: 104,
      connected: false,
      paper: 3749,
      restored: 0,
      widthMm: 168,
      heightMm: 108,
    });
  });
  it("agrees after repair", async () => {
    expect(await call()).toEqual({
      loose: 0,
      connected: true,
      paper: 3755,
      restored: 6,
      widthMm: 168,
      heightMm: 108,
    });
  });
  it("does not let a diagonal attach an island", async () => {
    const grid = new Uint8Array(84 * 54);
    for (const i of [86, 169, 171, 254]) grid[i] = 1;
    expect(await call({ source_bits: grid.join(""), held_bits: grid.join("") })).toMatchObject({
      loose: 1,
    });
  });
  it("rejects a short, oversized, or null mask", async () => {
    await expect(call({ source_bits: "1" })).rejects.toThrow("Invalid masks");
    await expect(call({ source_bits: "0".repeat(100_000) })).rejects.toThrow("Invalid masks");
    await expect(
      db.query("select public.prove_sheet($1,$2,$3,$4)", ["postcard-v1", null, inputs.held_bits, inputs.lit_bits]),
    ).rejects.toThrow("Invalid masks");
  });
  it("rejects pinning solid paper", async () => {
    const onPaper = new Uint8Array(84 * 54);
    onPaper[0] = 1;
    expect(await call({ lit_bits: onPaper.join("") })).toEqual(refused("Changed paper or protected light"));
  });
  it("rejects non-bits", async () => {
    await expect(call({ lit_bits: "x" + inputs.lit_bits.slice(1) })).rejects.toThrow("Invalid masks");
  });
  it("refuses cuts through any side of the frame", async () => {
    for (const cell of [0, 40, 84 * 20, 84 * 20 + 83, 84 * 53 + 40]) {
      const torn = source.cut.slice();
      torn[cell] = 1;
      expect(await call({ source_bits: torn.join("") })).toEqual(refused("Broken border"));
    }
  });
  it("refuses newly invented holes", async () => {
    expect(await call({ held_bits: "1" + inputs.held_bits.slice(1) })).toEqual(
      refused("Changed paper or protected light"),
    );
  });
  it("detects a covered pin", async () => {
    expect(await call(masks(source, result.sheet, [20 * 84 + 34]))).toEqual(
      refused("Changed paper or protected light"),
    );
  });
  it("preserves publication rules for authenticated readers", async () => {
    await db.exec("reset role; set role authenticated;");
    expect((await db.query("select edition from public.paper_editions")).rows).toHaveLength(1);
    await expect(db.exec("delete from public.paper_editions")).rejects.toThrow(/permission denied/);
    expect(await call()).toMatchObject({ connected: true });
    await db.exec("reset role; set role stranger;");
    await expect(call()).rejects.toThrow(/permission denied for function/);
  });
});
