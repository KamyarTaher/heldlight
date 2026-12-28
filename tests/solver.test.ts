import { it, expect, describe } from "vitest";
import { inspect, repair, type Sheet } from "../lib/solver";
import { pattern } from "../lib/pattern";
import { fewest } from "./frontier";

function board(...rows: string[]): Sheet {
  return {
    width: rows[0]!.length,
    height: rows.length,
    cut: Uint8Array.from(rows.join(""), (c) => Number(c === "#")),
  };
}
const ring = board(".....", ".###.", ".#.#.", ".###.", ".....");
const shared = board(
  ".........",
  ".#######.",
  ".#######.",
  ".#######.",
  ".##.#.##.",
  ".#######.",
  ".#######.",
  ".#######.",
  ".........",
);

// Independent oracle. Check solvability with all eligible cells restored, then
// search subsets by increasing size so the first connected subset is optimal.
function brute(sheet: Sheet, pins: number[]) {
  const { cut, width, height } = sheet;
  const eligible = [...cut.keys()].filter((i) => cut[i] && !pins.includes(i));
  const holes = cut.slice();
  function floodFromFrame(grid: Uint8Array) {
    const seen = grid.slice();
    const queue = [0];
    seen[0] = 2;
    while (queue.length) {
      const i = queue.pop()!,
        x = i % width,
        y = Math.floor(i / width);
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ] as const) {
        const j = (y + dy) * width + x + dx;
        if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height && seen[j] === 0) {
          queue.push(j);
          seen[j] = 2;
        }
      }
    }
    return seen;
  }
  const allRestored = cut.slice();
  for (const i of eligible) allRestored[i] = 0;
  const maxReach = floodFromFrame(allRestored);
  for (let i = 0; i < cut.length; i++) {
    if (cut[i] === 0 && maxReach[i] !== 2) return Infinity;
  }
  function search(start: number, remaining: number): boolean {
    if (remaining === 0) return !floodFromFrame(holes).includes(0);
    for (let k = start; k <= eligible.length - remaining; k++) {
      holes[eligible[k]!] = 0;
      if (search(k + 1, remaining - 1)) {
        holes[eligible[k]!] = 1;
        return true;
      }
      holes[eligible[k]!] = 1;
    }
    return false;
  }
  for (let size = 0; size <= eligible.length; size++) {
    if (search(0, size)) return size;
  }
  return Infinity;
}

describe("paper topology and exact minimum repair", () => {
  it("detects a detached counter", () => {
    expect(inspect(ring).islands).toEqual([[12]]);
  });
  it("does not use diagonal contact as a bridge", () => {
    expect(inspect(board(".....", "..#..", ".#.#.", "..#..", ".....")).loose).toEqual([12]);
  });
  it("keeps a connected sheet unchanged", () => {
    const sheet = board(".....", "..#..", ".....");
    expect(repair(sheet)).toMatchObject({ ok: true, kept: [], sheet });
  });
  it("repairs a ring without mutating its source", () => {
    const original = ring.cut.slice();
    const r = repair(ring);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.kept).toHaveLength(1);
    expect(inspect(r.sheet).loose).toEqual([]);
    expect(ring.cut).toEqual(original);
  });
  it("joins two islands with a shared route costing three instead of four", () => {
    const r = repair(shared);
    expect(r.ok && r.kept).toHaveLength(3);
    expect(r.ok && r.kept).toContain(40);
  });
  it("reroutes when the common cell must stay lit", () => {
    const r = repair(shared, [40]);
    expect(r.ok && r.kept).toHaveLength(4);
    expect(r.ok && r.kept).not.toContain(40);
  });
  it("respects a single remaining exit", () => {
    expect(repair(ring, [7, 11, 13])).toMatchObject({ ok: true, kept: [17] });
  });
  it("refuses an impossible pattern", () => {
    expect(repair(ring, [7, 11, 13, 17])).toMatchObject({ ok: false, reason: "protected" });
  });
  it("rejects a lock on solid paper", () => {
    expect(() => repair(ring, [12])).toThrow("Only light");
  });
  it("rejects a torn border", () => {
    for (const torn of [
      board("#...", "....", "....", "...."),
      board(".#..", "....", "....", "...."),
      board("....", "...#", "....", "...."),
      board("....", "....", "#...", "...."),
      board("....", "....", "....", "..#."),
    ])
      expect(() => repair(torn)).toThrow("frame");
  });
  it("rejects invalid dimensions and contents", () => {
    expect(() => inspect({ ...ring, width: 17 })).toThrow("size");
    expect(() => inspect({ ...ring, cut: new Uint8Array(25).fill(2) })).toThrow("cell");
  });
  it("bounds large coupled problems", () => {
    const many = board(
      "............",
      ".#########..",
      ".#.#.#.#.#..",
      ".#########..",
      ".#.#.#.#.#..",
      ".#########..",
      "............",
    );
    expect(repair(many)).toMatchObject({ ok: false, reason: "complexity" });
  });
  it("reports protected rather than complexity when pins wall off a large component", () => {
    const blocked = board(
      "............",
      ".##########.",
      ".#.#.#.#.##.",
      ".##########.",
      ".#.#.#.#.##.",
      ".##########.",
      "............",
    );
    const rimPins = [...blocked.cut.keys()].filter((i) => {
      const x = i % blocked.width,
        y = Math.floor(i / blocked.width);
      return blocked.cut[i] === 1 && (x === 1 || x === 10 || y === 1 || y === 5);
    });
    expect(repair(blocked, rimPins)).toMatchObject({ ok: false, reason: "protected" });
  });
  it("repairs concentric nested islands and rejects a locked inner ring", () => {
    const bullseye = board(
      ".........",
      ".#######.",
      ".#.....#.",
      ".#.###.#.",
      ".#.#.#.#.",
      ".#.###.#.",
      ".#.....#.",
      ".#######.",
      ".........",
    );
    const r = repair(bullseye);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.kept).toHaveLength(2);
      expect(inspect(r.sheet).loose).toEqual([]);
    }
    const innerRing = [...bullseye.cut.keys()].filter((i) => {
      const x = i % 9,
        y = Math.floor(i / 9);
      return bullseye.cut[i] === 1 && x >= 3 && x <= 5 && y >= 3 && y <= 5;
    });
    expect(repair(bullseye, innerRing)).toMatchObject({ ok: false, reason: "protected" });
  });
  it("matches exact search on coupled 3- and 4-island Steiner topologies", () => {
    const tri = board(
      ".......",
      ".#####.",
      ".#.#.#.",
      ".#####.",
      ".##.##.",
      ".#####.",
      ".......",
    );
    // 3 islands in a single coupled cut region: (2,2), (4,2), (3,4)
    expect(inspect(tri).islands).toHaveLength(3);
    for (const pins of [[], [24], [10, 24]]) {
      const r = repair(tri, pins);
      expect(r.ok ? r.kept.length : Infinity).toBe(brute(tri, pins));
    }
    const quad = board(
      ".......",
      ".#####.",
      ".#.#.#.",
      ".#####.",
      ".#.#.#.",
      ".#####.",
      ".......",
    );
    expect(inspect(quad).islands).toHaveLength(4);
    for (const pins of [[], [24], [17, 23, 25]]) {
      const r = repair(quad, pins);
      expect(r.ok ? r.kept.length : Infinity).toBe(brute(quad, pins));
    }
  });
  it("solves a seven-island coupled group at the solver boundary", () => {
    const seven = board(
      "...........",
      ".#########.",
      ".#.#.#.#.#.",
      ".#########.",
      ".#.#.#.###.",
      ".#########.",
      "...........",
    );
    const r = repair(seven);
    expect(r.before.islands).toHaveLength(7);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.kept).toHaveLength(7);
      expect(inspect(r.sheet).loose).toEqual([]);
    }
  });
  it("matches an independent frontier search on random coupled islands and pins", () => {
    let seed = 1;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const solved = new Set<number>();
    let refused = 0;
    for (let n = 0; n < 500; n++) {
      const width = 7 + random(3),
        height = 7 + random(4);
      const cut = Uint8Array.from({ length: width * height }, (_, i) => {
        const x = i % width;
        return Number(x > 0 && x < width - 1 && i > width && i < width * (height - 1));
      });
      for (let k = random(11); k >= 0; k--)
        cut[(2 + random(height - 4)) * width + 2 + random(width - 4)] = 0;
      const pins = [...cut.keys()].filter((i) => cut[i] && random(100) < n % 70);
      const r = repair({ width, height, cut }, pins);
      if (!r.ok && r.reason === "complexity") continue;
      const answer = r.ok ? r.kept.length : Infinity;
      expect(answer).toBe(fewest({ width, height, cut }, pins, answer));
      if (r.ok) solved.add(r.before.islands.length);
      else refused++;
    }
    for (const islands of [1, 2, 3, 4, 5, 6, 7]) expect(solved).toContain(islands);
    expect(refused).toBeGreaterThan(20);
  });
  it("solves a dozen islands when the frame separates the letters", () => {
    const r = repair(pattern("888888", "coast"));
    expect(r.before.islands).toHaveLength(12);
    expect(r.ok && r.kept).toHaveLength(24);
  });
  it("matches enumeration for all 512 inner 3 × 3 masks, with and without locks", () => {
    const cells = [6, 7, 8, 11, 12, 13, 16, 17, 18];
    for (let bits = 0; bits < 512; bits++) {
      const sheet = { ...ring, cut: new Uint8Array(25) };
      cells.forEach((v, k) => {
        sheet.cut[v] = (bits >> k) & 1;
      });
      for (const pins of [[], cells.filter((v) => sheet.cut[v] && v % 3 !== 0)]) {
        const r = repair(sheet, pins);
        expect(r.ok ? r.kept.length : Infinity).toEqual(brute(sheet, pins));
      }
    }
  });
});
