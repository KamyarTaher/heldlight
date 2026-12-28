import type { Sheet } from "../lib/solver";

/** Fewest squares to restore, found without building a tree. Sweep the sheet cell by cell and
 * remember only which paper on the current row is connected. A group that leaves the row
 * without touching another can never be saved. Shares no code or idea with lib/solver.ts.
 * Sweeps costing more than `limit` are dropped, so pass the answer to be challenged. */
export function fewest({ width, height, cut }: Sheet, pins: readonly number[], limit = Infinity) {
  let states = new Map([[Array(width).fill(0).join(), 0]]);
  for (let i = 0; i < width * height; i++) {
    const x = i % width;
    const next = new Map<string, number>();
    function add(row: number[], cost: number) {
      if (cost > limit) return;
      // Number the groups by first appearance, so equal connections share one key.
      const names = new Map([[0, 0]]);
      for (const g of row) if (!names.has(g)) names.set(g, names.size);
      const key = row.map((g) => names.get(g)).join();
      if (cost < (next.get(key) ?? Infinity)) next.set(key, cost);
    }
    for (const [key, cost] of states) {
      const row = key.split(",").map(Number);
      const up = row[x]!,
        left = x ? row[x - 1]! : 0;
      if (cut[i]) {
        const open = row.with(x, 0);
        if (!up || open.includes(up)) add(open, cost);
      }
      if (!cut[i] || !pins.includes(i)) {
        const group = up || left || width + 1;
        add(
          row.with(x, group).map((g) => (g && g === left ? group : g)),
          cost + cut[i]!,
        );
      }
    }
    states = next;
  }
  // The last row is solid frame. Everything held together means it is the only group.
  return states.get(Array(width).fill(1).join()) ?? Infinity;
}
