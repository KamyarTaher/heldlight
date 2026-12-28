"use client";

import { useState } from "react";
import { verifyTear, type Backend } from "../lib/proof";
import { inspect, type Repair, type Sheet } from "../lib/solver";
import { pathData } from "../lib/export";
import { MAX_PINS } from "../lib/pattern";

type Props = {
  source: Sheet;
  result: Extract<Repair, { ok: true }>;
  backend: Backend | null;
  pins: number[];
  reroute: (cell: number) => void;
};

// The parent remounts this on every recipe change. A late reply belongs to the old card.
export function TearTest(props: Props) {
  const { kept, sheet } = props.result;
  const [cell, setCell] = useState(kept[0]);
  if (cell == null) return null;
  return (
    <section className="tear">
      <h3>What if a bridge tears?</h3>
      <p>Try cutting one more square. The orange paper would fall out. Your cut file stays intact.</p>
      <label>
        Bridge square
        <select value={cell} onChange={(event) => setCell(Number(event.target.value))}>
          {kept.map((i) => (
            <option key={i} value={i}>
              Column {(i % sheet.width) + 1}, row {Math.floor(i / sheet.width) + 1}
            </option>
          ))}
        </select>
      </label>
      <TornCard key={cell} {...props} cell={cell} />
    </section>
  );
}

function TornCard({ source, result, backend, pins, reroute, cell }: Props & { cell: number }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { sheet } = result;
  const { width, height } = sheet;
  const cut = sheet.cut.slice();
  cut[cell] = 1;
  const { loose, islands } = inspect({ ...sheet, cut });
  const fallen = new Uint8Array(cut.length);
  for (const i of loose) fallen[i] = 1;
  const count = islands.length + (islands.length === 1 ? " piece" : " pieces") +
    " (" + loose.length + " paper squares) would detach.";
  async function check() {
    if (!backend || busy) return;
    setBusy(true);
    setMessage("Checking the simulated cut…");
    try {
      const agrees = await verifyTear(backend, source, sheet, pins, cell, loose.length);
      setMessage(
        agrees
          ? `PostgreSQL agrees. ${loose.length} squares would detach.`
          : "The counts disagree. Review the bridge before cutting.",
      );
    } catch {
      setMessage("PostgreSQL is unavailable. The preview uses the local count.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={"Simulated cut. " + count}>
        <path d={pathData({ ...sheet, cut })} fill="#fff4ce" />
        <path d={pathData({ ...sheet, cut: fallen })} fill="#ff8043" stroke="#672601" strokeWidth=".2" />
        <circle cx={cell % width + 0.5} cy={Math.floor(cell / width) + 0.5} r="1.35"
          fill="none" stroke="#5dd6c8" strokeWidth=".52" />
      </svg>
      <p aria-live="polite"><strong>{count}</strong> The ring marks the cut.</p>
      {pins.length < MAX_PINS && (
        <button className="outline" onClick={() => reroute(cell)}>Pin this light and reroute</button>
      )}
      {backend && (
        <>
          <p>This check sends the three grids, including the lettering, and the selected square to Amplify.</p>
          <button className="outline" onClick={check} disabled={busy}>Check the tear with PostgreSQL</button>
          <p role="status">{message}</p>
        </>
      )}
    </>
  );
}
