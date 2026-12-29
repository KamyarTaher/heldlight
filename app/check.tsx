"use client";

import { useState } from "react";
import { verifyCard, verifyTear, type Backend } from "../lib/proof";
import { inspect, type Sheet } from "../lib/solver";

// Mounted anew for every recipe, so a late answer can never describe another card.
export function Check({
  backend,
  offlineReady,
  source,
  held,
  pins,
  kept,
}: {
  backend: Backend | null;
  offlineReady: boolean;
  source: Sheet;
  held: Sheet;
  pins: number[];
  kept?: readonly number[];
}) {
  const [status, setStatus] = useState("");
  const [tearStatus, setTearStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!backend || busy) return;
    setBusy(true);
    setStatus("Checking the sheet…");
    try {
      const count = await verifyCard(backend, source, held, pins);
      setStatus(
        count === null
          ? "The results disagree. Recheck the cut guide before cutting."
          : `PostgreSQL reached all ${count.toLocaleString("en-US")} paper cells from the edge.`,
      );
    } catch {
      setStatus("The second check is unavailable. The local result still works.");
    } finally {
      setBusy(false);
    }
  }

  async function runTear() {
    const first = kept?.[0];
    if (!backend || busy || first === undefined) return;
    setBusy(true);
    setTearStatus("Checking the simulated cut…");
    try {
      const cut = held.cut.slice();
      cut[first] = 1;
      const { loose } = inspect({ ...held, cut });
      const agrees = await verifyTear(backend, source, held, pins, first, loose.length);
      setTearStatus(
        agrees
          ? `PostgreSQL agrees. Cutting col ${(first % held.width) + 1}, row ${Math.floor(first / held.width) + 1} detaches ${loose.length} squares.`
          : "The counts disagree. Review the bridge before cutting.",
      );
    } catch {
      setTearStatus("PostgreSQL is unavailable. The local tear simulator still works.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h3>How the check works</h3>
      <p>
        Each square is 2 mm across. We trace the paper from its outer edge, then compute a minimum
        node-weighted Steiner tree to reconnect every loose piece. Touching at a corner does not count.
      </p>
      {backend ? (
        <>
          <p>
            An optional second check sends the three grids, including the visible lettering, to Amplify.
            The database function reads them without saving a design.
          </p>
          <div className="check-actions">
            <button className="outline" onClick={run} disabled={busy}>
              Cross-check with PostgreSQL
            </button>
            {kept && kept.length > 0 && (
              <button className="outline" onClick={runTear} disabled={busy}>
                Check the tear with PostgreSQL (column {(kept[0]! % held.width) + 1}, row{" "}
                {Math.floor(kept[0]! / held.width) + 1})
              </button>
            )}
          </div>
          <p role="status">{status}</p>
          {tearStatus && <p role="status">{tearStatus}</p>}
        </>
      ) : (
        <p>
          This static build runs the solver, tear simulator and SVG export in your browser. Once loaded,
          editing and export work offline. {offlineReady ? "Offline reload is ready." : "Reconnect to reload."}{" "}
          The optional Amplify cross-check is offline here, while both Gen 3 SQL migrations remain
          in the repository.
        </p>
      )}
    </div>
  );
}
