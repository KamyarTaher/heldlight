/** Cells are indexed in row-major order. A one is a hole, a zero is paper.
 * Corner contact cannot hold a cut-out in place. Only shared edges count. */
export type Sheet = { width: number; height: number; cut: Uint8Array };
export type Inspection = { frame: Uint8Array; loose: number[]; islands: number[][] };

function neighbors(i: number, w: number, n: number): number[] {
  const a = [];
  if (i >= w) a.push(i - w);
  if (i % w) a.push(i - 1);
  if (i % w < w - 1) a.push(i + 1);
  if (i + w < n) a.push(i + w);
  return a;
}

function flood(start: number, seen: Uint8Array, w: number, available: (i: number) => boolean) {
  const queue = [start];
  seen[start] = 1;
  for (let p = 0; p < queue.length; p++) {
    for (const j of neighbors(queue[p]!, w, seen.length)) {
      if (!seen[j] && available(j)) {
        queue.push(j);
        seen[j] = 1;
      }
    }
  }
  return queue;
}

function validate({ width: w, height: h, cut }: Sheet) {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 3 ||
    h < 3 ||
    w > 96 ||
    h > 64 ||
    cut.length !== w * h
  )
    throw new Error("Invalid sheet size");
  for (let i = 0; i < cut.length; i++) {
    if (cut[i]! > 1) throw new Error("Invalid cell");
    if (cut[i] && (i < w || i >= cut.length - w || i % w === 0 || i % w === w - 1))
      throw new Error("Leave the outer frame intact");
  }
}

export function inspect(sheet: Sheet): Inspection {
  validate(sheet);
  const { width, cut } = sheet;
  const frame = new Uint8Array(cut.length);
  flood(0, frame, width, (i) => !cut[i]);
  const seen = frame.slice();
  const islands = [];
  for (let i = 0; i < cut.length; i++) {
    if (!seen[i] && !cut[i]) islands.push(flood(i, seen, width, (j) => !cut[j]));
  }
  return { frame, loose: islands.flat(), islands };
}

export type Repair =
  | { ok: true; sheet: Sheet; before: Inspection; kept: number[] }
  | { ok: false; reason: "protected" | "complexity"; before: Inspection };

/** Minimize kept cut cells exactly. Each group outside the solid frame can
 * reach the frame independently. An over-budget group fails closed. */
export function repair(sheet: Sheet, pinned: readonly number[] = []): Repair {
  const { width, cut } = sheet;
  const before = inspect(sheet);
  const excluded = new Set(pinned);
  for (const i of excluded) {
    if (!Number.isInteger(i) || cut[i] !== 1) throw new Error("Only light cells can be pinned");
  }
  const seen = before.frame.slice();
  const kept: number[] = [];
  for (const [start] of before.islands) {
    if (seen[start!]) continue;
    const cells = flood(start!, seen, width, (i) => !excluded.has(i));
    // An island lies wholly inside one region, so any of its cells can stand for it.
    const index = new Map(cells.map((cell, i) => [cell, i]));
    const starts = before.islands.flatMap(([cell]) => index.get(cell!) ?? []);
    // Contract the frame into a free root. All existing island cells cost zero.
    const root = cells.length;
    const edges: number[][] = Array.from({ length: root + 1 }, () => []);
    cells.forEach((cell, i) => {
      for (const n of neighbors(cell, width, cut.length)) {
        const j = index.get(n);
        if (j !== undefined) edges[i]!.push(j);
        else if (before.frame[n] && !edges[i]!.includes(root)) {
          edges[i]!.push(root);
          edges[root]!.push(i);
        }
      }
    });
    if (!edges[root]!.length) return { ok: false, reason: "protected", before };
    if (starts.length > 7 || cells.length * 3 ** starts.length > 1_400_000) {
      return { ok: false, reason: "complexity", before };
    }
    const weights = [...cells.map((i) => cut[i]!), 0];
    for (const vertex of minimumTree(edges, weights, starts, root)) kept.push(cells[vertex]!);
  }
  kept.sort((a, b) => a - b);
  const fixed = cut.slice();
  for (const i of kept) fixed[i] = 0;
  const result = { ...sheet, cut: fixed };
  if (inspect(result).loose.length) throw new Error("Repair invariant failed");
  return { ok: true, before, sheet: result, kept };
}

// Vertex-weighted Steiner DP. D[mask,v] is the minimum cost to connect
// the terminals in mask to v. Merge two smaller trees, then extend by
// shortest paths. Integral costs 0/1 allow a simple array of distance buckets.
function minimumTree(edges: number[][], cost: number[], starts: number[], root: number) {
  const n = cost.length;
  const full = (1 << starts.length) - 1;
  const stride = (full + 1) * n;
  const dist = new Int32Array(stride).fill(n + 1);
  // A positive parent stores the preceding vertex + 1, a negative one a split.
  const parent = new Int32Array(stride);
  starts.forEach((v, bit) => {
    dist[(1 << bit) * n + v] = 0;
  });

  for (let mask = 1; mask <= full; mask++) {
    const base = mask * n;
    for (let a = (mask - 1) & mask; a; a = (a - 1) & mask) {
      const b = mask ^ a;
      if (a >= b) continue;
      for (let v = 0; v < n; v++) {
        const merged = dist[a * n + v]! + dist[b * n + v]! - cost[v]!;
        if (merged < dist[base + v]!) {
          dist[base + v] = merged;
          parent[base + v] = -a;
        }
      }
    }
    const buckets: number[][] = [];
    for (let v = 0; v < n; v++) {
      const d = dist[base + v]!;
      if (d <= n) (buckets[d] ??= []).push(v);
    }
    for (let d = 0; d < buckets.length; d++) {
      const queue = buckets[d];
      if (!queue) continue;
      for (let p = 0; p < queue.length; p++) {
        const v = queue[p]!;
        if (dist[base + v] !== d) continue;
        for (const j of edges[v]!) {
          const next = d + cost[j]!;
          if (next < dist[base + j]!) {
            dist[base + j] = next;
            parent[base + j] = v + 1;
            (buckets[next] ??= []).push(j);
          }
        }
      }
    }
  }
  const pending = [[full, root] as const];
  const result = new Set<number>();
  while (pending.length) {
    const [mask, v] = pending.pop()!;
    if (cost[v]) result.add(v);
    const p = parent[mask * n + v]!;
    if (p > 0) pending.push([mask, p - 1]);
    if (p < 0) pending.push([-p, v], [mask ^ -p, v]);
  }
  if (dist[full * n + root] !== result.size) throw new Error("Tree cost mismatch");
  return result;
}

export type SeparateRepair =
  | { ok: true; sheet: Sheet; kept: number[] }
  | { ok: false; reason: "protected" };

/** Independent per-island shortest path to the outer frame (no shared Steiner tree).
 * Used to measure and visualize how many squares the joint Steiner solver saves. */
export function separateRepair(sheet: Sheet, pinned: readonly number[] = []): SeparateRepair {
  const { width, cut } = sheet;
  const n = cut.length;
  const before = inspect(sheet);
  const excluded = new Set(pinned);
  for (const i of excluded) {
    if (!Number.isInteger(i) || cut[i] !== 1) throw new Error("Only light cells can be pinned");
  }
  if (!before.islands.length) return { ok: true, sheet, kept: [] };

  const union = new Set<number>();
  for (const island of before.islands) {
    const dist = new Int32Array(n).fill(n + 1);
    const prev = new Int32Array(n).fill(-1);
    const buckets: number[][] = [[]];
    for (const cell of island) {
      dist[cell] = 0;
      buckets[0]!.push(cell);
    }
    let hit = -1;
    for (let d = 0; d < buckets.length && hit === -1; d++) {
      const queue = buckets[d];
      if (!queue) continue;
      for (let p = 0; p < queue.length; p++) {
        const v = queue[p]!;
        if (dist[v] !== d) continue;
        if (before.frame[v]) {
          hit = v;
          break;
        }
        for (const j of neighbors(v, width, n)) {
          if (excluded.has(j)) continue;
          const step = cut[j]!;
          const next = d + step;
          if (next < dist[j]!) {
            dist[j] = next;
            prev[j] = v;
            (buckets[next] ??= []).push(j);
          }
        }
      }
    }
    if (hit === -1) return { ok: false, reason: "protected" };
    for (let cur = prev[hit]!; cur !== -1; cur = prev[cur]!) {
      if (cut[cur]) union.add(cur);
    }
  }
  const kept = [...union].sort((a, b) => a - b);
  const fixed = cut.slice();
  for (const i of kept) fixed[i] = 0;
  return { ok: true, sheet: { ...sheet, cut: fixed }, kept };
}

export type BridgeImpact = {
  cell: number;
  detachedSquares: number;
  detachedPieces: number;
};

export type BridgeAnalysis = {
  impacts: BridgeImpact[];
  criticalCount: number;
  maxDetachedSquares: number;
  worstCell: number | null;
};

/** Exact single-cut sensitivity for every restored bridge cell on a repaired sheet. */
export function analyzeBridges(sheet: Sheet, kept: readonly number[]): BridgeAnalysis {
  if (new Set(kept).size !== kept.length || kept.some((i) => sheet.cut[i] !== 0))
    throw new Error("Choose distinct paper squares");
  const impacts: BridgeImpact[] = [];
  let criticalCount = 0;
  let maxDetachedSquares = 0;
  let worstCell: number | null = null;
  for (const cell of kept) {
    const cut = sheet.cut.slice();
    cut[cell] = 1;
    const { loose, islands } = inspect({ ...sheet, cut });
    const detachedSquares = loose.length;
    const detachedPieces = islands.length;
    impacts.push({ cell, detachedSquares, detachedPieces });
    if (detachedSquares > 0) criticalCount++;
    if (detachedSquares > maxDetachedSquares) {
      maxDetachedSquares = detachedSquares;
      worstCell = cell;
    }
  }
  if (worstCell === null && kept.length > 0) worstCell = kept[0]!;
  return { impacts, criticalCount, maxDetachedSquares, worstCell };
}
