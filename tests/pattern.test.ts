import { describe, it, expect } from "vitest";
import {
  isEditable,
  lettering,
  pattern,
  START,
  STAR_GAP,
  SCENES,
  serialize,
  parseRecipe,
  type Scene,
} from "../lib/pattern";
import { contours, cutMetrics, svgFile } from "../lib/export";
import { analyzeBridges, inspect, repair } from "../lib/solver";

const noor = pattern(START.word, START.scene);
describe("maker recipes", () => {
  it("renders all 36 glyphs on all cards with no loose paper after repair", () => {
    for (const scene of Object.keys(SCENES) as Scene[]) {
      for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
        const r = repair(pattern(c, scene));
        expect(r.ok).toBe(true);
        if (r.ok) expect(inspect(r.sheet).loose).toHaveLength(0);
      }
      expect(inspect(pattern("LILY", scene)).islands).toHaveLength(scene === "twins" ? 2 : 0);
    }
  });
  it("preserves the NOOR demo measurements", () => {
    expect(noor.cut.reduce((a, b) => a + b, 0)).toBe(787);
    const r = repair(noor);
    expect(r.before.islands).toHaveLength(3);
    expect(r.before.loose).toHaveLength(104);
    expect(r.ok && r.kept).toHaveLength(6);
  });
  it("can honor the maker's first bridge move", () => {
    const r = repair(noor, [1714]);
    expect(r.ok && r.kept).not.toContain(1714);
    expect(r.ok && r.kept).toHaveLength(6);
  });
  it("makes a canonical, repeatable recipe without uploading a file", () => {
    const hash = serialize({ ...START, pins: [1727, 1714, 1714] });
    expect(parseRecipe(hash)).toEqual({ ...START, pins: [1714, 1727] });
    expect(serialize(START)).toBe("#v1.ridge.NOOR");
  });
  it("rejects malformed or oversized links and non-cells", () => {
    for (const bad of [
      "#v2.ridge.HELLO",
      "#v1.ridge.X.",
      "#v1.bloom.NOOR.01",
      "#v1.ridge.BOB.0",
      "#v1.ridge.A.~",
      "#v1.ridge.O.1pt", // solid paper inside the letter
      "#v1.ridge.NOOR.1BM",
      "#v1.ridge.NOOR.1bm.1bm",
      "#v1.ridge.NOOR.1bm~x",
      "#v1.__proto__.A",
      "#v1.ridge.<xml>",
      "#v1.ridge." + "A".repeat(999),
    ]) {
      expect(parseRecipe(bad)).toBeNull();
    }
  });
  it("carries up to 64 pins", () => {
    const sheet = pattern("B", "ridge");
    const lit = [...sheet.cut.keys()].filter((i) => isEditable(i, sheet, "B", "ridge"));
    expect(lit).toHaveLength(96);
    const full = { word: "B", scene: "ridge" as const, pins: lit.slice(0, 64) };
    expect(parseRecipe(serialize(full))).toEqual(full);
    expect(() => serialize({ ...full, pins: lit.slice(0, 65) })).toThrow("Invalid pins");
  });
  it("does not silently replace unsupported names or accents", () => {
    expect(lettering(" noor2 ")).toBe("NOOR2");
    expect(lettering("ßıéſ")).toBe("ßıéſ");
    for (const word of ["", "HELLOOO", "ÉVA", "A B", "あ", "a"])
      expect(() => pattern(word, "coast")).toThrow();
  });
});

describe("physical export", () => {
  it("emits a closed rectangular contour without internal cut lines", () => {
    expect(contours({ width: 2, height: 2, cut: new Uint8Array([1, 1, 1, 1]) })).toEqual([
      [
        [0, 0],
        [2, 0],
        [2, 2],
        [0, 2],
      ],
    ]);
  });
  it("keeps corner-touching openings separate", () => {
    expect(contours({ width: 2, height: 2, cut: new Uint8Array([1, 0, 0, 1]) })).toHaveLength(2);
  });
  it("preserves exact opening area and perimeter, including narrow bridges", () => {
    for (const scene of Object.keys(SCENES) as Scene[]) {
      const r = repair(pattern("B809RA", scene));
      if (!r.ok) throw new Error("Fixture must be soluble");
      const { width, cut } = r.sheet;
      let twiceArea = 0,
        length = 0,
        boundary = 0;
      for (const loop of contours(r.sheet)) {
        const before = twiceArea;
        loop.forEach(([x, y], i) => {
          const [u, v] = loop[(i + 1) % loop.length]!;
          twiceArea += x * v - y * u;
          length += Math.abs(u - x) + Math.abs(v - y);
        });
        // An inner loop, which runs the other way, would cut a piece out of the card.
        expect(twiceArea).toBeGreaterThan(before);
      }
      cut.forEach((hole, i) => {
        if (hole) boundary += [-1, 1, -width, width].filter((d) => !cut[i + d]).length;
      });
      expect(twiceArea / 2).toBe(cut.reduce((a, b) => a + b, 0));
      expect(length).toBe(boundary);
    }
  });
  it("emits no redundant collinear vertices on inner or outer loops, including pinched cuts", () => {
    const held = repair(noor);
    const pinched = repair(pattern("Q", "ridge"), [2481, 2564]);
    if (!held.ok || !pinched.ok) throw new Error("Fixtures must be soluble");
    for (const sheet of [noor, held.sheet, pinched.sheet]) {
      const loops = contours(sheet);
      let twiceArea = 0;
      for (const loop of loops) {
        expect(loop.length).toBeGreaterThanOrEqual(4);
        for (let i = 0; i < loop.length; i++) {
          const [ax, ay] = loop[(i - 1 + loop.length) % loop.length]!;
          const [bx, by] = loop[i]!;
          const [cx, cy] = loop[(i + 1) % loop.length]!;
          expect((ax === bx && bx === cx) || (ay === by && by === cy)).toBe(false);
          twiceArea += bx * cy - by * cx;
        }
      }
      expect(twiceArea / 2).toBe(sheet.cut.reduce((a, b) => a + b, 0));
    }
  });
  it("exports true millimetres and orders inner paths before trim", () => {
    const s = svgFile(repair(noor));
    expect(s).toContain('width="168mm" height="108mm"');
    expect(s.indexOf('id="openings"')).toBeLessThan(s.indexOf('id="trim"'));
    expect(s).not.toMatch(/<script|foreignObject|href=/);
  });
  it("refuses unresolved output", () => {
    expect(() =>
      svgFile(
        repair(
          noor,
          [...noor.cut.keys()].filter((i) => noor.cut[i]),
        ),
      ),
    ).toThrow("loose");
  });
});

it("keeps both printable SVG examples reproducible", async () => {
  await expect(svgFile(repair(noor))).toMatchFileSnapshot("../examples/noor.svg");
  await expect(svgFile(repair(pattern("US", "twins")))).toMatchFileSnapshot("../examples/twins.svg");
});

it("prints the pinned US link with light below the bridge, in both SVG modes", async () => {
  const recipe = parseRecipe("#v1.twins.US.m6");
  if (!recipe) throw new Error("Bad pinned link");
  expect(recipe.pins).toEqual([STAR_GAP]);
  const source = pattern(recipe.word, recipe.scene);
  const six = repair(source);
  const eight = repair(source, recipe.pins);
  if (!six.ok || !eight.ok) throw new Error("Unsolved sample");
  expect(six.sheet.cut[STAR_GAP]).toBe(0);
  expect(eight.sheet.cut[STAR_GAP]).toBe(1);
  expect(eight.kept).toHaveLength(8);
  expect(eight.kept).toEqual(expect.arrayContaining([713, 714, 715]));
  expect(cutMetrics(eight.sheet)).toEqual(cutMetrics(six.sheet));
  expect(cutMetrics(eight.sheet)).toMatchObject({ openingLoops: 21, totalCutLengthMm: 1688 });
  expect(analyzeBridges(eight.sheet, eight.kept).maxDetachedSquares).toBe(33);
  await expect(svgFile(eight)).toMatchFileSnapshot("../examples/twins-pinned.svg");
  const d = svgFile(eight).match(/<path id="openings" d="([^"]+)"/)?.[1];
  expect(d).toBeTruthy();
  expect(svgFile(eight, { mode: "plotter" })).toContain(`d="${d}"`);
  expect(svgFile(six)).not.toContain(`d="${d}"`);
});
