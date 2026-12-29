import { useId, useMemo, useState } from "react";
import {
  HEIGHT,
  SKY,
  WIDTH,
  inside,
  isEditable,
  letterBox,
  type Box,
  type Scene,
} from "../lib/pattern";
import { pathData } from "../lib/export";
import type { Repair, Sheet } from "../lib/solver";

const box = `0 0 ${WIDTH} ${HEIGHT}`;
export type View = "held" | "lost" | "tear" | "guide" | "pins";
export type Finish = "lamp" | "daylight" | "gold" | "coral";

const column = (i: number) => i % WIDTH;
const row = (i: number) => Math.floor(i / WIDTH);
function squares(cells: readonly number[], inset: number) {
  const side = 1 - 2 * inset;
  return cells.map((i) => `M${column(i) + inset} ${row(i) + inset}h${side}v${side}h${-side}Z`).join("");
}

export function CutGuide({ sheet, plotter = false }: { sheet: Sheet; plotter?: boolean }) {
  const d = useMemo(() => pathData(sheet), [sheet]);
  return (
    <svg
      className="lineart"
      viewBox={box}
      role="img"
      aria-label={
        plotter
          ? "Plotter cut guide: black inner openings first, red outer trim last"
          : "Cut openings along the black lines, then trim the outside"
      }
    >
      <path fill="#fff" d={`M0 0h${WIDTH}v${HEIGHT}H0Z`} />
      <path fill="none" stroke="#121212" strokeWidth=".09" d={d} />
      {plotter && (
        <rect
          x=".12"
          y=".12"
          width={WIDTH - 0.24}
          height={HEIGHT - 0.24}
          fill="none"
          stroke="#c40000"
          strokeWidth=".24"
        />
      )}
    </svg>
  );
}

type Part = Box & { label: string; name: string };

/** Close-ups of what can be pinned. None is wider than 11 squares, so each square
 * stays large enough for a fingertip on a phone. */
function closeUps(word: string, scene: Scene): Part[] {
  const sky = { ...SKY, w: 11 };
  const letters = [...word].map((label, i) => ({
    label,
    name: `${/\d/.test(label) ? "Digit" : "Letter"} ${label}, position ${i + 1}`,
    ...letterBox(word, i),
  }));
  if (scene !== "twins") return letters;
  return [
    { label: "✦", name: "Twin stars", ...sky, x: 37 },
    { label: "◐", name: "Sky left of the stars", ...sky, x: 27 },
    { label: "◑", name: "Sky right of the stars", ...sky, x: 47 },
    ...letters,
  ];
}

const steps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -WIDTH,
  ArrowDown: WIDTH,
};

function PinEditor({
  source,
  kept,
  pins,
  toggle,
  word,
  scene,
  start,
}: {
  source: Sheet;
  kept: number[];
  pins: number[];
  toggle: (i: number) => void;
  word: string;
  scene: Scene;
  start: number | null;
}) {
  const parts = closeUps(word, scene);
  const [selected, setSelected] = useState(() =>
    Math.max(
      0,
      parts.findIndex((part) =>
        (start === null ? [...kept, ...pins] : [start]).some((i) => inside(part, i)),
      ),
    ),
  );
  const [cursor, setCursor] = useState(start);
  const part = parts[selected]!;
  const lit = [...source.cut.keys()].filter(
    (i) => inside(part, i) && isEditable(i, source, word, scene),
  );
  // B and 8 have two centers. Act on the bridge nearest the cursor, or else on the first.
  const distance = (i: number) =>
    cursor === null ? 0 : Math.abs(column(i) - column(cursor)) + Math.abs(row(i) - row(cursor));
  const bridge = kept
    .filter((i) => inside(part, i))
    .sort((a, b) => distance(a) - distance(b))[0];
  const active = cursor ?? bridge ?? lit.find((i) => pins.includes(i)) ?? lit[0]!;
  return (
    <div className="zoom">
      <div className="picker">
        <span className="meta">Bridge placement</span>
        <div className="parts" role="group" aria-label="Zoom to a letter or stars">
          {parts.map(({ label, name }, j) => (
            <button
              key={j}
              aria-pressed={selected === j}
              aria-label={name}
              onClick={() => {
                setSelected(j);
                setCursor(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="colorKey">
          <span>Paper bridge</span>
          <span>Pinned light</span>
        </div>
        <button
          className="outline"
          aria-disabled={bridge === undefined}
          onClick={() => {
            if (bridge !== undefined) toggle(bridge);
          }}
        >
          {bridge !== undefined ? "Move bridge" : "No bridge here"}
        </button>
      </div>
      <svg
        className="edit"
        viewBox={`${part.x - 0.5} ${part.y - 0.5} ${part.w + 1} ${part.h + 1}`}
        role="group"
        aria-label={`${part.name}. Check a square to keep it lit. Arrow keys move, Space checks.`}
        onKeyDown={(e) => {
          if (e.altKey || e.ctrlKey || e.metaKey) return;
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            if (!e.repeat) toggle(active);
          }
          const step = steps[e.key];
          if (!step) return;
          e.preventDefault();
          let next = active + step;
          while (inside(part, next) && !source.cut[next]) next += step; // over solid paper
          e.currentTarget.querySelector<SVGElement>(`[data-cell="${next}"]`)?.focus();
        }}
      >
        {lit.map((i) => {
          const pinned = pins.includes(i),
            held = kept.includes(i);
          return (
            <rect
              key={i}
              data-cell={i}
              role="checkbox"
              aria-checked={pinned}
              aria-label={`Column ${column(i) + 1}, row ${row(i) + 1}${held ? ", paper bridge" : ""}`}
              tabIndex={i === active ? 0 : -1}
              x={column(i)}
              y={row(i)}
              width="1"
              height="1"
              fill={pinned ? "#59ccbd" : held ? "#ff7246" : "#fff2be"}
              onFocus={() => setCursor(i)}
              onClick={() => {
                setCursor(i);
                toggle(i);
              }}
            />
          );
        })}
        <g pointerEvents="none" fill="none">
          <path fill="#142634" d={squares(pins, 0.35)} />
          <path
            d={
              Array.from({ length: part.w + 1 }, (_, i) => `M${part.x + i} ${part.y}v${part.h}`).join("") +
              Array.from({ length: part.h + 1 }, (_, i) => `M${part.x} ${part.y + i}h${part.w}`).join("")
            }
            stroke="#142634"
            strokeWidth=".055"
          />
          <path className="cursor" stroke="#142634" strokeWidth=".44" d={squares([active], -0.1)} />
          <path className="cursor" stroke="#fff" strokeWidth=".16" d={squares([active], -0.1)} />
        </g>
      </svg>
    </div>
  );
}

const FINISH_COLORS: Record<
  Finish,
  { stops: [string, string, string]; glow: string; depth: string; backlit: boolean }
> = {
  lamp: { stops: ["#fffde3", "#ffe2a1", "#ff9e52"], glow: "#ffb061", depth: "#995c2e", backlit: true },
  daylight: { stops: ["#ffffff", "#edf6ff", "#cfe5fa"], glow: "#d8eeff", depth: "#6384a3", backlit: true },
  gold: { stops: ["#f4d58d", "#ecc672", "#e2b557"], glow: "none", depth: "#87692b", backlit: false },
  coral: { stops: ["#f0a280", "#e68e6a", "#d97a55"], glow: "none", depth: "#7a3b22", backlit: false },
};

/** The card against a lamp, window, or backing sheet. Without bridges, light also shines where loose pieces were. */
function Art({
  word,
  source,
  result,
  lost,
  finish = "lamp",
  compareSeparate = null,
}: {
  word: string;
  source: Sheet;
  result: Repair;
  lost: boolean;
  finish?: Finish;
  compareSeparate?: Sheet | null;
}) {
  const id = useId();
  const palette = FINISH_COLORS[finish];
  const [light, fallen, routes] = useMemo(() => {
    if (lost) {
      const { frame } = result.before;
      return [
        pathData({ ...source, cut: frame.map((paper) => 1 - paper) }),
        pathData({ ...source, cut: frame.map((paper, i) => 1 - paper - source.cut[i]!) }),
        "",
      ];
    }
    if (!compareSeparate) return [pathData(result.ok ? result.sheet : source), "", ""];
    // Mark every square the separate routes use, so the picture adds up to the count beside it.
    const restored = [...source.cut.keys()].filter((i) => source.cut[i] && !compareSeparate.cut[i]);
    return [pathData(compareSeparate), "", squares(restored, 0.1)];
  }, [lost, result, source, compareSeparate]);
  const state = !lost
    ? compareSeparate
      ? "separate paths comparison"
      : "lit paper card"
    : fallen
      ? "unbridged, centers fallen out"
      : "no bridges needed";
  return (
    <svg className="art" viewBox={box} role="img" aria-label={`${word}, ${state}`}>
      <defs>
        <radialGradient id={id + "light"} cx=".52" cy=".50" r=".66">
          <stop stopColor={palette.stops[0]} />
          <stop offset=".52" stopColor={palette.stops[1]} />
          <stop offset="1" stopColor={palette.stops[2]} />
        </radialGradient>
        {palette.backlit && (
          <filter id={id + "blur"} x="-15%" y="-25%" width="130%" height="150%">
            <feGaussianBlur stdDeviation="1.55" />
          </filter>
        )}
      </defs>
      {palette.backlit && (
        <path d={light} fill={palette.glow} filter={`url(#${id}blur)`} opacity=".53" />
      )}
      <path d={light} transform="translate(0 .25)" fill={palette.depth} />
      <path d={light} fill={`url(#${id}light)`} fillRule="evenodd" />
      {routes && <path className="routes" d={routes} fill="#ff7246" />}
      <path d={fallen} fill="#d87038" fillOpacity=".34" stroke="#8a3a12" strokeWidth=".35" />
    </svg>
  );
}

export function Card({
  word,
  source,
  result,
  view,
  scene,
  pins,
  toggle,
  finish = "lamp",
  compareSeparate = null,
  plotter = false,
  start = null,
}: {
  word: string;
  source: Sheet;
  result: Repair;
  view: View;
  scene: Scene;
  pins: number[];
  toggle: (i: number) => void;
  finish?: Finish;
  compareSeparate?: Sheet | null;
  plotter?: boolean;
  /** The square just pinned in the tear test. The close-up opens on it. */
  start?: number | null;
}) {
  // The guide and the pin editor keep their own background, whatever the preview light.
  const lit = view === "held" || view === "lost";
  return (
    <div className={`stage ${scene} ${view}${lit ? ` finish-${finish}` : ""}`}>
      {view === "pins" ? (
        <PinEditor
          key={word + scene}
          word={word}
          scene={scene}
          source={source}
          kept={result.ok ? result.kept : []}
          pins={pins}
          toggle={toggle}
          start={start}
        />
      ) : (
        <div className="sheet">
          {view === "guide" ? (
            <CutGuide sheet={result.ok ? result.sheet : source} plotter={plotter} />
          ) : (
            <Art
              word={word}
              source={source}
              result={result}
              lost={view === "lost"}
              finish={finish}
              compareSeparate={view === "held" ? compareSeparate : null}
            />
          )}
        </div>
      )}
    </div>
  );
}
