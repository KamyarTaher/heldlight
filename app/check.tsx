"use client";

import { useState } from "react";
import { verifyCard, type Backend } from "../lib/proof";
import type { Sheet } from "../lib/solver";

// Mounted anew for every recipe, so a late answer can never describe another card.
export function Check({
  backend,
  source,
  held,
  pins,
}: {
  backend: Backend | null;
  source: Sheet;
  held: Sheet;
  pins: number[];
}) {
  const [status, setStatus] = useState("");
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
  return (
    <div>
      <h3>How the check works</h3>
      <p>
        Each square is 2 mm across. We trace the paper from its outer edge, then restore the fewest light
        squares needed to reach every loose piece. Touching at a corner doesn’t count.
      </p>
      {backend ? (
        <>
          <p>
            An optional second check sends the three grids, including the visible lettering, to Amplify.
            The database function reads them without saving a design.
          </p>
          <button className="outline" onClick={run} disabled={busy}>
            Cross-check with PostgreSQL
          </button>
          <p role="status">{status}</p>
        </>
      ) : (
        <p>
          This copy runs the entire check on this device. The optional Amplify cross-check is offline.
        </p>
      )}
    </div>
  );
}
