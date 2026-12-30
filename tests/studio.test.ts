import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Card, type View } from "../app/art";
import { Check } from "../app/check";
import { OfflineStatus, Studio, TWO_STARS } from "../app/studio";
import { pathData } from "../lib/export";
import { HEIGHT, PITCH, STAR_GAP, WIDTH, pattern, serialize } from "../lib/pattern";
import { repair, separateRepair } from "../lib/solver";

const studio = renderToStaticMarkup(createElement(Studio, { backend: null }));
function card(view: View, word = "NOOR", pins: number[] = []) {
  const source = pattern(word, "ridge");
  const result = repair(source, pins);
  return renderToStaticMarkup(
    createElement(Card, { word, scene: "ridge", view, source, result, pins, toggle() {} }),
  );
}

it("prints and previews the repaired sheet, never the one whose centers fall out", () => {
  const result = repair(pattern("NOOR", "ridge"));
  if (!result.ok) throw new Error("Bad fixture");
  const outline = `d="${pathData(result.sheet)}"`;
  expect(studio.split('class="print-only"')[1]).toContain(outline);
  expect(studio).toContain('<p class="print-recipe">#v1.ridge.NOOR</p>');
  expect(studio).toContain("6 squares restored");
  expect(card("guide")).toContain(outline);
  expect(card("held")).toContain(outline);
  expect(card("lost")).not.toContain(outline);
});

it("announces offline reload only once the editor has a controlling worker", () => {
  const source = pattern("US", "twins");
  const held = repair(source, [798]);
  if (!held.ok) throw new Error("Bad fixture");
  const render = (offlineReady: boolean) => renderToStaticMarkup(
    createElement(Check, { backend: null, offlineReady, source, held: held.sheet, pins: [798] }),
  );
  expect(render(false)).not.toContain("Offline reload is ready.");
  expect(render(true)).toContain("Offline reload is ready.");
  expect(render(true)).not.toContain("Reconnect to reload.");

  const idleBadge = renderToStaticMarkup(createElement(OfflineStatus, { ready: false }));
  const readyBadge = renderToStaticMarkup(createElement(OfflineStatus, { ready: true }));
  expect(idleBadge).toContain("offline-status");
  expect(idleBadge).toContain("Runs locally in your browser.");
  expect(idleBadge).not.toContain("Offline reload is ready.");
  expect(readyBadge).toContain("offline-status is-ready");
  expect(readyBadge).toContain("Offline reload is ready.");
  // The visible sidebar status stays mounted on initial render without expanding the accordion.
  expect(studio.split("<details")[0]).toContain("offline-status");
  expect(studio.split("<details")[0]).not.toContain("Offline reload is ready.");
});

it("targets the flagship US twin-star card (10 -> 6 -> 8) from the Try the two stars action", () => {
  expect(TWO_STARS).toEqual({ word: "US", scene: "twins", pins: [] });
  expect(serialize(TWO_STARS)).toBe("#v1.twins.US");
  const src = pattern(TWO_STARS.word, TWO_STARS.scene);
  const sep = separateRepair(src);
  const shared = repair(src);
  const pinned = repair(src, [STAR_GAP]);
  expect(sep.ok && sep.kept).toHaveLength(10);
  expect(shared.ok && shared.kept).toHaveLength(6);
  expect(pinned.ok && pinned.kept).toHaveLength(8);
  expect(studio).toContain('title="Open the US twin-star card (10 separate squares vs. 6 shared)"');
});

it("prints the card and its ruler at the size they promise", () => {
  const print = readFileSync("app/studio.css", "utf8").split("@media print")[1]!;
  const rule = (name: string) => print.split(`\n  ${name} {`)[1]!.split("}")[0];
  expect(rule(".lineart")).toMatch(
    new RegExp(`width: ${WIDTH * PITCH}mm;\\s+height: ${HEIGHT * PITCH}mm;`),
  );
  expect(rule(".ruler")).toContain("width: 50mm;");
  expect(rule(".print-only")).toContain("display: block;");
});

it("offers every square as one named checkbox with a single tab stop", () => {
  const before = card("pins");
  expect(before).toContain(
    'role="checkbox" aria-checked="false" aria-label="Column 35, row 21, paper bridge" tabindex="0"',
  );
  expect(before.match(/tabindex="0"/g)).toHaveLength(1);
  const after = card("pins", "NOOR", [1714]);
  expect(after).toContain('aria-checked="true" aria-label="Column 35, row 21"');
  // A pin differs by shape as well as by colour.
  expect(after).toContain('<path fill="#142634" d="M34.35 20.35h');
});

it("says what falls out, and says so when nothing does", () => {
  expect(card("lost")).toContain('aria-label="NOOR, unbridged, centers fallen out"');
  expect(card("lost", "LILY")).toContain('aria-label="LILY, no bridges needed"');
});

it("ships the status region and the name field ready for assistive tech and phone keyboards", () => {
  expect(studio).toContain('<div role="status"></div>');
  expect(studio).toMatch(/<p id="letters" aria-live="polite"/);
  expect(studio.match(/<input id="word"[^>]*>/)?.[0]).toMatch(/autocorrect="off"/i);
});
