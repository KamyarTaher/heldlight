import { PITCH } from "./pattern";
import { inspect, type Sheet, type Repair } from "./solver";

type Point = [number, number];
type Edge = { a: Point; b: Point; dir: number; used: boolean };

/** Walk oriented interfaces once. Keep the cut on the right, turning right
 * first where two holes meet at one corner. Internal cell edges disappear. */
export function contours({ width, height, cut }: Sheet): Point[][] {
  const sites = new Map<number, Edge[]>();
  const key = ([x, y]: Point) => y * (width + 1) + x;
  const all: Edge[] = [];
  function add(a: Point, b: Point, dir: number) {
    const edge = { a, b, dir, used: false };
    const outgoing = sites.get(key(a)) ?? [];
    outgoing.push(edge);
    sites.set(key(a), outgoing);
    all.push(edge);
  }
  for (let i = 0; i < width * height; i++) {
    if (!cut[i]) continue;
    const x = i % width,
      y = Math.floor(i / width);
    if (!cut[i - width]) add([x, y], [x + 1, y], 0);
    if (x === width - 1 || !cut[i + 1]) add([x + 1, y], [x + 1, y + 1], 1);
    if (!cut[i + width]) add([x + 1, y + 1], [x, y + 1], 2);
    if (!x || !cut[i - 1]) add([x, y + 1], [x, y], 3);
  }
  const loops: Point[][] = [];
  for (const first of all) {
    if (first.used) continue;
    const points: Point[] = [first.a];
    let edge = first;
    for (;;) {
      edge.used = true;
      if (key(edge.b) === key(first.a)) {
        if (edge.dir === first.dir) points.shift();
        break;
      }
      const options = sites.get(key(edge.b))!.filter((e) => !e.used);
      const next = options.find((e) => e.dir === (edge.dir + 1) % 4) ?? options[0];
      if (!next) throw new Error("Unclosed cut");
      if (edge.dir !== next.dir) points.push(edge.b);
      edge = next;
    }
    loops.push(points);
  }
  return loops;
}

export function pathData(sheet: Sheet) {
  return contours(sheet)
    .map((loop) => "M" + loop.map(([x, y]) => x + " " + y).join("L") + "Z")
    .join("");
}

export type CutMetrics = {
  openingLoops: number;
  openingLengthMm: number;
  trimLengthMm: number;
  totalCutLengthMm: number;
};

/** Exact geometric cut path telemetry in millimetres (independent of paper stock). */
export function cutMetrics(sheet: Sheet): CutMetrics {
  const loops = contours(sheet);
  let openingUnits = 0;
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i++) {
      const [ax, ay] = loop[i]!;
      const [bx, by] = loop[(i + 1) % loop.length]!;
      openingUnits += Math.abs(bx - ax) + Math.abs(by - ay);
    }
  }
  const openingLengthMm = openingUnits * PITCH;
  const trimLengthMm = 2 * (sheet.width + sheet.height) * PITCH;
  return {
    openingLoops: loops.length,
    openingLengthMm,
    trimLengthMm,
    totalCutLengthMm: openingLengthMm + trimLengthMm,
  };
}

export type SvgExportMode = "hand" | "plotter";

export function svgFile(result: Repair, options?: { mode?: SvgExportMode }): string {
  if (!result.ok || inspect(result.sheet).loose.length) throw new Error("Sheet has loose pieces");
  const { width, height } = result.sheet;
  const mode = options?.mode ?? "hand";
  if (mode === "plotter") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * PITCH}mm" height="${height * PITCH}mm" viewBox="0 0 ${width} ${height}">
  <title>Heldlight plotter cut guide • black openings first, red outer trim last</title>
  <g id="layer-openings" data-cut-order="1" fill="none" stroke="#000000" stroke-width="0.08">
    <path id="openings" d="${pathData(result.sheet)}"/>
  </g>
  <g id="layer-trim" data-cut-order="2" fill="none" stroke="#c40000" stroke-width="0.08">
    <rect id="trim" x="0" y="0" width="${width}" height="${height}"/>
  </g>
</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * PITCH}mm" height="${height * PITCH}mm" viewBox="0 0 ${width} ${height}">
  <title>Heldlight cut guide • inside lines first, trim last</title>
  <g fill="none" stroke="#000" stroke-width="0.08">
    <path id="openings" d="${pathData(result.sheet)}"/>
    <rect id="trim" x="0" y="0" width="${width}" height="${height}"/>
  </g>
</svg>`;
}
