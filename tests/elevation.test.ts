import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Card, type Finish, type View } from "../app/art";
import { Studio } from "../app/studio";
import { TearTest } from "../app/tear";
import { cutMetrics, svgFile } from "../lib/export";
import { pattern } from "../lib/pattern";
import { analyzeBridges, inspect, repair, separateRepair } from "../lib/solver";

describe("Steiner savings and independent separate paths", () => {
  it("proves exact Steiner savings on US unpinned (10 -> 6) and pinned (10 -> 8)", () => {
    const us = pattern("US", "twins");
    const steiner = repair(us);
    const sep = separateRepair(us);
    expect(steiner.ok && sep.ok).toBe(true);
    if (!steiner.ok || !sep.ok) return;
    expect(sep.kept).toHaveLength(10);
    expect(steiner.kept).toHaveLength(6);
    expect(inspect(sep.sheet).loose).toHaveLength(0);

    const steinerPinned = repair(us, [798]);
    const sepPinned = separateRepair(us, [798]);
    expect(steinerPinned.ok && sepPinned.ok).toBe(true);
    if (!steinerPinned.ok || !sepPinned.ok) return;
    expect(sepPinned.kept).toHaveLength(10);
    expect(steinerPinned.kept).toHaveLength(8);
    expect(inspect(sepPinned.sheet).loose).toHaveLength(0);
  });

  it("never beats the optimal Steiner tree on 100 random coupled boards", () => {
    let seed = 42;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let savingsCases = 0;
    for (let t = 0; t < 100; t++) {
      const width = 8 + rnd(3),
        height = 8 + rnd(3);
      const cut = Uint8Array.from({ length: width * height }, (_, i) => {
        const x = i % width;
        return Number(x > 0 && x < width - 1 && i > width && i < width * (height - 1));
      });
      for (let k = rnd(8); k >= 0; k--)
        cut[(2 + rnd(height - 4)) * width + 2 + rnd(width - 4)] = 0;
      const pins = [...cut.keys()].filter((i) => cut[i] && rnd(100) < 25);
      const st = repair({ width, height, cut }, pins);
      if (!st.ok) continue;
      const sep = separateRepair({ width, height, cut }, pins);
      expect(sep.ok).toBe(true);
      if (!sep.ok) continue;
      expect(inspect(sep.sheet).loose).toHaveLength(0);
      expect(sep.kept.length).toBeGreaterThanOrEqual(st.kept.length);
      if (sep.kept.length > st.kept.length) savingsCases++;
    }
    expect(savingsCases).toBeGreaterThan(0);
  });

  it("fails closed when pins isolate an island from the frame", () => {
    const ring = {
      width: 5,
      height: 5,
      cut: Uint8Array.from("......###..#.#..###......", (c) => Number(c === "#")),
    };
    expect(separateRepair(ring, [7, 11, 13, 17])).toEqual({ ok: false, reason: "protected" });
  });
});

describe("Bridge sensitivity and geometric cut metrics", () => {
  it("computes exact single-bridge detachment impacts for 0, NOOR, US and LILY", () => {
    for (const [word, scene, expectedMax, expectedCritical] of [
      ["0", "ridge", 61, 2],
      ["NOOR", "ridge", 45, 6],
      ["US", "twins", 31, 6],
      ["LILY", "ridge", 0, 0],
    ] as const) {
      const r = repair(pattern(word, scene));
      if (!r.ok) throw new Error("Bad fixture");
      const stats = analyzeBridges(r.sheet, r.kept);
      expect(stats.maxDetachedSquares).toBe(expectedMax);
      expect(stats.criticalCount).toBe(expectedCritical);
    }
  });

  it("refuses repeated, open or missing squares in the sensitivity helper", () => {
    const r = repair(pattern("US", "twins"));
    if (!r.ok) throw new Error("Bad fixture");
    for (const bad of [[207, 207], [213], [-1], [99999]])
      expect(() => analyzeBridges(r.sheet, bad)).toThrow("distinct paper squares");
  });

  it("exports plotter-layered SVG (black openings first, red trim last) while keeping hand SVG intact", () => {
    const r = repair(pattern("US", "twins"));
    if (!r.ok) throw new Error("Bad fixture");
    expect(svgFile(r)).toBe(svgFile(r, { mode: "hand" }));
    const plotter = svgFile(r, { mode: "plotter" });
    expect(plotter).toContain('width="168mm" height="108mm"');
    expect(plotter).toContain('id="layer-openings" data-cut-order="1" fill="none" stroke="#000000"');
    expect(plotter).toContain('id="layer-trim" data-cut-order="2" fill="none" stroke="#c40000"');
    expect(plotter.indexOf('id="layer-openings"')).toBeLessThan(plotter.indexOf('id="layer-trim"'));
    expect(plotter).not.toMatch(/<script|foreignObject|href=/);

    const m0 = cutMetrics(repair(pattern("0", "ridge")).ok ? (repair(pattern("0", "ridge")) as Extract<ReturnType<typeof repair>, { ok: true }>).sheet : pattern("0", "ridge"));
    const mUS = cutMetrics(r.sheet);
    expect(m0.openingLoops).toBe(27);
    expect(mUS.openingLoops).toBe(21);
    expect(mUS.trimLengthMm).toBe(552);
    expect(mUS.totalCutLengthMm).toBe(mUS.openingLengthMm + 552);
  });
});

describe("Elevated UI semantics, accessibility and offline disclosure", () => {
  it("renders one H1, skip link, 5 tabs above the stage, and plotter export", () => {
    const html = renderToStaticMarkup(createElement(Studio, { backend: null }));
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('class="skip" href="#workspace"');
    expect(html).toContain("Tear test");
    expect(html.indexOf('class="tabs"')).toBeLessThan(html.indexOf('class="stage'));
    expect(html).toContain("Download plotter SVG");
    expect(html).toContain("cross-check is offline");
    expect(html).toContain("editing and export work offline. Reconnect to reload.");
    expect(html).toContain("Try the two stars");
    expect(html).not.toContain("Check the tear with PostgreSQL");
  });

  it("exposes both PostgreSQL checks when a Gen 3 backend is configured", () => {
    const html = renderToStaticMarkup(
      createElement(Studio, { backend: { url: "https://example.test", key: "hpk_v1.local" } }),
    );
    expect(html).toContain("Cross-check with PostgreSQL");
    expect(html).toContain("Check the tear with PostgreSQL");
    expect(html).not.toContain("cross-check is offline");
  });

  it("renders interactive bridge buttons in TearTest and all preview finishes cleanly", () => {
    const src = pattern("US", "twins");
    const r = repair(src);
    const sep = separateRepair(src);
    if (!r.ok || !sep.ok) throw new Error("Bad fixture");
    const tearHtml = renderToStaticMarkup(
      createElement(TearTest, { source: src, result: r, backend: null, pins: [], reroute() {} }),
    );
    expect(tearHtml.match(/class="bridge-hit/g)).toHaveLength(6);
    expect(tearHtml).toContain("124 mm²");

    for (const finish of ["lamp", "daylight", "gold", "coral"] as const) {
      const cardHtml = renderToStaticMarkup(
        createElement(Card, {
          word: "US",
          scene: "twins",
          view: "held",
          source: src,
          result: r,
          pins: [],
          toggle() {},
          finish,
          compareSeparate: sep.sheet,
        }),
      );
      expect(cardHtml).toContain(`finish-${finish}`);
      expect(cardHtml).toContain("separate paths comparison");
    }
  });
});

describe("Pictures that agree with their numbers, and one keyboard stop", () => {
  const cardHtml = (view: View, finish: Finish, compare = false, pins: number[] = []) => {
    const source = pattern("US", "twins");
    const result = repair(source, pins);
    const apart = separateRepair(source, pins);
    if (!result.ok || !apart.ok) throw new Error("Bad fixture");
    const html = renderToStaticMarkup(
      createElement(Card, {
        word: "US",
        scene: "twins",
        view,
        source,
        result,
        pins,
        toggle() {},
        finish,
        compareSeparate: compare ? apart.sheet : null,
      }),
    );
    return { html, separate: apart.kept.length };
  };

  it("marks every square the separate routes use, not only those the shared route leaves open", () => {
    for (const pins of [[], [798]]) {
      const { html, separate } = cardHtml("held", "lamp", true, pins);
      const marked = html.match(/<path class="routes" d="([^"]*)"/)?.[1] ?? "";
      expect(marked.match(/M/g)).toHaveLength(separate);
    }
    expect(cardHtml("held", "lamp").html).not.toContain('class="routes"');
  });

  it("keeps the preview light off the bridge editor and the cut guide", () => {
    for (const finish of ["lamp", "daylight", "gold", "coral"] as const) {
      expect(cardHtml("lost", finish).html).toContain(`finish-${finish}`);
      expect(cardHtml("pins", finish).html).not.toContain("finish-");
      expect(cardHtml("guide", finish).html).not.toContain("finish-");
    }
  });

  it("opens the bridge editor on the square that was just rerouted", () => {
    const source = pattern("NOOR", "ridge");
    const pins = [1822]; // in the R, while the first bridges sit in the O
    const html = renderToStaticMarkup(
      createElement(Card, {
        word: "NOOR",
        scene: "ridge",
        view: "pins",
        source,
        result: repair(source, pins),
        pins,
        toggle() {},
        start: 1822,
      }),
    );
    expect(html).toContain('aria-label="Letter R, position 4. ');
    expect(html).toMatch(/aria-checked="true" aria-label="Column 59, row 22" tabindex="0"/);
  });

  it("reads before and after aloud, and names the square a database check will cut", () => {
    const html = renderToStaticMarkup(
      createElement(Studio, { backend: { url: "https://example.test", key: "hpk_v1.local" } }),
    );
    const text = html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain("Loose centers 3 to 0");
    expect(text).toContain("Check the tear with PostgreSQL (column 35, row 21)");
  });

  it("offers the bridge squares as one radio group with a single tab stop", () => {
    const source = pattern("BBBBBB", "twins");
    const result = repair(source);
    if (!result.ok) throw new Error("Bad fixture");
    const html = renderToStaticMarkup(
      createElement(TearTest, { source, result, backend: null, pins: [], reroute() {} }),
    );
    expect(result.kept.length).toBeGreaterThan(20);
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)).toHaveLength(result.kept.length);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    // The announcement names the square, so two cuts that free the same amount still read differently.
    expect(html).toMatch(/Cutting column \d+, row \d+: /);
  });

  it("draws the same openings for hand and plotter, with the trim in its own colour group", () => {
    for (const [word, scene] of [["NOOR", "ridge"], ["US", "twins"], ["BOB", "bloom"], ["8", "coast"]] as const) {
      const r = repair(pattern(word, scene));
      const [hand, plotter] = [svgFile(r), svgFile(r, { mode: "plotter" })];
      const openings = (svg: string) => svg.match(/<path id="openings" d="([^"]+)"/)?.[1];
      const trim = (svg: string) => svg.match(/<rect id="trim"[^>]*>/)?.[0];
      expect(openings(plotter)).toBe(openings(hand));
      expect(trim(plotter)).toBe(trim(hand));
      expect(plotter.match(/stroke="#c40000"/g)).toHaveLength(1);
      expect(plotter.split('id="layer-trim"')[1]).not.toContain("<path");
    }
  });
});
