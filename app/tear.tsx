"use client";

import { useMemo, useState, type MouseEvent } from "react";
import { verifyTear, type Backend } from "../lib/proof";
import { analyzeBridges, inspect, type Repair, type Sheet } from "../lib/solver";
import { pathData } from "../lib/export";
import { MAX_PINS, PITCH } from "../lib/pattern";

type Props = {
  source: Sheet;
  result: Extract<Repair, { ok: true }>;
  backend: Backend | null;
  pins: number[];
  reroute: (cell: number) => void;
};

const TAP_RADIUS = 24; // CSS pixels
const steps: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

// Mounted with a recipe-specific key so a late reply can never belong to another card.
export function TearTest(props: Props) {
  const { kept, sheet } = props.result;
  const analysis = useMemo(() => analyzeBridges(sheet, kept), [sheet, kept]);
  const [cell, setCell] = useState<number | null>(() => analysis.worstCell ?? kept[0] ?? null);

  if (cell === null || kept.length === 0) {
    return (
      <div className="stage tear empty-tear">
        <div className="empty-card">
          <h3>No bridges to test</h3>
          <p>
            Every paper area on this card already reaches the outer border with zero restored squares.
            Try NOOR, US or BOB to simulate a slipped blade.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="tear-stage-wrap">
      <TornCard {...props} analysis={analysis} cell={cell} onSelect={setCell} />
    </div>
  );
}

function TornCard({
  source,
  result,
  backend,
  pins,
  reroute,
  analysis,
  cell,
  onSelect,
}: Props & {
  analysis: ReturnType<typeof analyzeBridges>;
  cell: number;
  onSelect: (next: number) => void;
}) {
  // Stays mounted while the square changes, so focus and the live region survive. A reply is
  // shown only beside the square it was asked about.
  const [answer, setAnswer] = useState<{ cell: number; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { sheet, kept } = result;
  const { width, height } = sheet;

  const { openPath, fallenPath, looseCount, islandsCount } = useMemo(() => {
    const cut = sheet.cut.slice();
    cut[cell] = 1;
    const { loose, islands } = inspect({ ...sheet, cut });
    const fallen = new Uint8Array(cut.length);
    for (const i of loose) fallen[i] = 1;
    return {
      openPath: pathData({ ...sheet, cut }),
      fallenPath: pathData({ ...sheet, cut: fallen }),
      looseCount: loose.length,
      islandsCount: islands.length,
    };
  }, [sheet, cell]);

  const impactMap = useMemo(
    () => new Map(analysis.impacts.map((entry) => [entry.cell, entry])),
    [analysis],
  );
  const message = answer?.cell === cell ? answer.text : "";
  const areaMm2 = looseCount * PITCH * PITCH;
  const count =
    `Cutting column ${(cell % width) + 1}, row ${Math.floor(cell / width) + 1}: ` +
    islandsCount +
    (islandsCount === 1 ? " piece" : " pieces") +
    ` (${looseCount} squares, ${areaMm2} mm²) would detach.`;

  async function check() {
    if (!backend || busy) return;
    const reply = (text: string) => setAnswer({ cell, text });
    setBusy(true);
    reply("Checking the simulated cut…");
    try {
      const agrees = await verifyTear(backend, source, sheet, pins, cell, looseCount);
      reply(
        agrees
          ? `PostgreSQL agrees. ${looseCount} squares would detach.`
          : "The counts disagree. Review the bridge before cutting.",
      );
    } catch {
      reply("PostgreSQL is unavailable. The preview uses the local count.");
    } finally {
      setBusy(false);
    }
  }

  const neighbor = (step: number) =>
    kept[(kept.indexOf(cell) + step + kept.length) % kept.length]!;

  // A square is only a few pixels wide on a phone. A tap close to one picks the nearest.
  function pickNearest(e: MouseEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const scale = box.width / width;
    const away = (b: number) =>
      scale *
      Math.hypot(
        (b % width) + 0.5 - (e.clientX - box.left) / scale,
        Math.floor(b / width) + 0.5 - (e.clientY - box.top) / scale,
      );
    const nearest = kept.reduce((a, b) => (away(b) < away(a) ? b : a));
    if (away(nearest) <= TAP_RADIUS) onSelect(nearest);
  }

  return (
    <>
      <div className="stage tear">
        <div className="tear-canvas">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="radiogroup"
            aria-label="Bridge square to cut. Arrow keys try the next one."
            onClick={pickNearest}
            onKeyDown={(e) => {
              if (e.altKey || e.ctrlKey || e.metaKey) return;
              if (e.key === " ") e.preventDefault(); // the focused square is already chosen
              const step = steps[e.key];
              if (!step) return;
              e.preventDefault();
              const next = neighbor(step);
              onSelect(next);
              e.currentTarget.querySelector<SVGElement>(`[data-cell="${next}"]`)?.focus();
            }}
          >
            <path d={openPath} fill="#fff4ce" />
            <path d={fallenPath} fill="#ff8043" stroke="#672601" strokeWidth=".22" />
            {kept.map((b) => {
              const x = b % width;
              const y = Math.floor(b / width);
              const selected = b === cell;
              const info = impactMap.get(b);
              const det = info?.detachedSquares ?? 0;
              return (
                <rect
                  key={b}
                  data-cell={b}
                  x={x - 0.15}
                  y={y - 0.15}
                  width="1.3"
                  height="1.3"
                  rx="0.2"
                  className={selected ? "bridge-hit active" : "bridge-hit"}
                  role="radio"
                  tabIndex={selected ? 0 : -1}
                  aria-checked={selected}
                  aria-label={`Column ${x + 1}, row ${y + 1}, ${det} squares detach`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(b);
                  }}
                />
              );
            })}
            <circle
              cx={(cell % width) + 0.5}
              cy={Math.floor(cell / width) + 0.5}
              r="1.45"
              fill="none"
              stroke="#5dd6c8"
              strokeWidth=".52"
              pointerEvents="none"
            />
          </svg>
        </div>
      </div>
      <div className="tear-controls">
        <div className="tear-summary" aria-live="polite">
          <strong>{count}</strong>{" "}
          <span>Tap a yellow bridge square on the card or pick a coordinate below. Your SVG stays intact.</span>
        </div>
        <div className="tear-bar">
          <label className="tear-select-label">
            <span>Bridge square</span>
            <select value={cell} onChange={(event) => onSelect(Number(event.target.value))}>
              {kept.map((i) => {
                const det = impactMap.get(i)?.detachedSquares ?? 0;
                return (
                  <option key={i} value={i}>
                    Col {(i % width) + 1}, row {Math.floor(i / width) + 1} ({det} sq · {det * PITCH * PITCH} mm²)
                  </option>
                );
              })}
            </select>
          </label>
          <div className="tear-actions">
            {kept.length > 1 && (
              <>
                <button className="outline" onClick={() => onSelect(neighbor(-1))}>
                  Previous
                </button>
                <button className="outline" onClick={() => onSelect(neighbor(1))}>
                  Next
                </button>
              </>
            )}
            {pins.length < MAX_PINS && (
              <button className="outline" onClick={() => reroute(cell)}>
                Pin this light and reroute
              </button>
            )}
            {backend && (
              <button className="outline" onClick={check} disabled={busy}>
                Check the tear with PostgreSQL
              </button>
            )}
          </div>
        </div>
        {backend && (
          <p className="hint" role="status">
            {message || "Optional check sends the three grids, including the lettering, and the selected square to Amplify Data API."}
          </p>
        )}
      </div>
    </>
  );
}
