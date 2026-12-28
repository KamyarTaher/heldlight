import { afterEach, expect, it, vi } from "vitest";
import {
  pattern,
  START,
  rename,
  switchScene,
  parseRecipe,
  serialize,
  SCENES,
  type Scene,
} from "../lib/pattern";
import { repair } from "../lib/solver";
import { publicBackend, masks, verifyCard } from "../lib/proof";

it("makes the two-star design with six cells versus ten for separate paths", () => {
  const source = pattern("US", "twins");
  const together = repair(source);
  expect(together.ok && together.kept).toEqual([207, 291, 375, 459, 543, 798]);
  expect(together.before.islands).toHaveLength(2);
  for (const island of together.before.islands) {
    const cut = source.cut.slice();
    for (const i of island) cut[i] = 1;
    const one = repair({ ...source, cut });
    expect(one.ok && one.kept).toHaveLength(5);
  }
  const moved = repair(source, [798]);
  expect(moved.ok && moved.kept).toHaveLength(8);
  expect(moved.ok && moved.kept).not.toContain(798);
});

it("drops pins unique to the sky when switching scenery, preserving lettering", () => {
  const recipe = { ...START, scene: "twins" as const, pins: [798, 1714] };
  expect(parseRecipe(serialize(recipe))).toEqual(recipe);
  const next = switchScene(recipe, "ridge");
  expect(next.pins).toEqual([1714]);
  expect(parseRecipe(serialize(next))).toEqual(next);
});

it("drops letter pins when the name changes, preserving the light between the stars", () => {
  const next = rename({ word: "NOOR", scene: "twins", pins: [798, 1714] }, "NOORA");
  expect(next).toEqual({ word: "NOORA", scene: "twins", pins: [798] });
  expect(parseRecipe(serialize(next))).toEqual(next);
});

it("keeps default cut paths from touching at a corner in all four scenes", () => {
  for (const scene of Object.keys(SCENES) as Scene[]) {
    for (const word of ["NOOR", "US", "BOB", "2027"]) {
      const result = repair(pattern(word, scene));
      if (!result.ok) throw new Error("Bad fixture");
      const { cut, width: w } = result.sheet;
      let corners = 0;
      for (let i = 0; i < cut.length - w - 1; i++) {
        if (i % w === w - 1) continue;
        if (cut[i] === cut[i + w + 1] && cut[i + 1] === cut[i + w] && cut[i] !== cut[i + 1]) corners++;
      }
      expect(corners).toBe(0);
    }
  }
});

const cfg = { url: "http://127.0.0.1:3131", key: "hpk_v1.local" };
const sheet = pattern("NOOR", "ridge");
const result = repair(sheet);
if (!result.ok) throw new Error("Bad fixture");
const held = result.sheet;
const verified = { connected: true, paper: 3755, restored: 6, loose: 0, widthMm: 168, heightMm: 108 };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("works offline when there is no deployment", () => {
  expect(publicBackend()).toBeNull();
});
it("accepts the CLI-injected public pair and strips trailing slash", () => {
  expect(publicBackend(cfg.url + "/", cfg.key)).toEqual(cfg);
  expect(publicBackend("https://example.test", "publishable")).toBeTruthy();
});
it("rejects partially configured vars, nonlocal plaintext, userinfo and paths", () => {
  expect(() => publicBackend("https://example.test")).toThrow();
  for (const bad of [
    "http://example.test",
    "https://x@example.test",
    "https://example.test/path",
    "https://example.test/?foo=1",
    "file:///",
  ])
    expect(() => publicBackend(bad, cfg.key)).toThrow();
});

it("sends just the edition and three fixed-size masks to the visitor RPC", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json(verified));
  vi.stubGlobal("fetch", fetcher);
  const timeout = vi.spyOn(AbortSignal, "timeout");
  const moved = repair(sheet, [1714]);
  if (!moved.ok) throw new Error("Bad fixture");
  expect(await verifyCard(cfg, sheet, moved.sheet, [1714])).toBe(3755);
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, args] = fetcher.mock.calls[0]!;
  expect(url).toBe(cfg.url + "/rest/rpc/prove_sheet");
  expect(args).toMatchObject({
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json", apikey: cfg.key },
  });
  expect(timeout).toHaveBeenCalledWith(9000);
  expect(args.signal).toBe(timeout.mock.results[0]!.value);
  const body = JSON.parse(args.body);
  expect(body).toEqual(masks(sheet, moved.sheet, [1714]));
  expect(body.lit_bits).toBe("0".repeat(1714) + "1" + "0".repeat(84 * 54 - 1715));
  expect(args.body).not.toContain("NOOR");
});

it("does not equate HTTP success with agreement", async () => {
  for (const edit of [
    { loose: 1 },
    { restored: 100 },
    { paper: 0 },
    { connected: false },
    { heightMm: 120 },
  ]) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ...verified, ...edit })));
    expect(await verifyCard(cfg, sheet, held, [])).toBeNull();
  }
});

it("tells a card the database refuses from a database that cannot answer", async () => {
  const refusal = Response.json({ connected: false, refused: "Broken border" });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(refusal));
  expect(await verifyCard(cfg, sheet, held, [])).toBeNull();
  for (const answer of [
    Response.json({ code: "22023", message: "Unknown edition" }, { status: 400 }),
    new Response("<h1>Bad gateway</h1>", { status: 502 }),
    Response.json(verified, { status: 500 }),
    Response.json([]),
  ]) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer));
    await expect(verifyCard(cfg, sheet, held, [])).rejects.toThrow("Proof unavailable");
  }
});

it("reports a backend interruption without retrying or modifying the sheet", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetcher);
  const initial = held.cut.slice();
  await expect(verifyCard(cfg, sheet, held, [])).rejects.toThrow("Proof unavailable");
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(held.cut).toEqual(initial);
});

it("rejects mismatched sheet sizes", () => {
  const small = { width: 3, height: 3, cut: new Uint8Array(9) };
  expect(() => masks(small, small, [])).toThrow("sheet size");
  expect(() => masks(sheet, { ...held, cut: held.cut.slice(1) }, [])).toThrow("sheet size");
});

it("needs nothing newer than the browsers Next.js targets", async () => {
  // AbortSignal.any arrived in Safari 17.4 and Chrome 116. Next.js 16 still serves 16.4 and 111.
  vi.stubGlobal("AbortSignal", { timeout: AbortSignal.timeout });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(verified)));
  expect(await verifyCard(cfg, sheet, held, [])).toBe(3755);
});
