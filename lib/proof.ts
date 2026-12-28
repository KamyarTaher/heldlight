import { HEIGHT, PITCH, WIDTH } from "./pattern";
import type { Sheet } from "./solver";

export type Backend = { url: string; key: string };

// Both values end up in the public page. Amplify injects its *publishable* key. Nothing here
// can recognise a server credential, so never set one by hand. A local-only build needs neither.
export function publicBackend(url?: string, key?: string): Backend | null {
  if (!url && !key) return null;
  if (!url || !key || !/^[!-~]{1,2048}$/.test(key)) throw new Error("Check the Amplify publishable key");
  const u = new URL(url);
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== "/" ||
    (u.protocol !== "https:" && !(loopback && u.protocol === "http:"))
  ) {
    throw new Error("Invalid Amplify backend URL");
  }
  return { url: u.origin, key };
}

export function masks(source: Sheet, held: Sheet, pins: readonly number[]) {
  for (const { width, height, cut } of [source, held]) {
    if (width !== WIDTH || height !== HEIGHT || cut.length !== WIDTH * HEIGHT)
      throw new Error("Unexpected sheet size");
  }
  const lit = new Uint8Array(source.cut.length);
  for (const i of pins) {
    if (!Number.isInteger(i) || !source.cut[i]) throw new Error("Invalid pin");
    lit[i] = 1;
  }
  return {
    edition_id: "postcard-v1",
    source_bits: source.cut.join(""),
    held_bits: held.cut.join(""),
    lit_bits: lit.join(""),
  };
}

async function visitor(
  backend: Backend,
  name: "prove_sheet" | "test_bridge",
  body: ReturnType<typeof masks> & { cell_index?: number },
) {
  const response = await fetch(backend.url + "/rest/rpc/" + name, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: backend.key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || typeof data !== "object") throw new Error("Proof unavailable");
  return data;
}

/** The number of connected paper cells, or null when the database disagrees. */
export async function verifyCard(
  backend: Backend,
  source: Sheet,
  held: Sheet,
  pins: readonly number[],
) {
  const data = await visitor(backend, "prove_sheet", masks(source, held, pins));
  if (typeof data.connected !== "boolean") throw new Error("Proof unavailable");
  const holes = (s: Sheet) => s.cut.reduce((a, b) => a + b, 0);
  const paper = WIDTH * HEIGHT - holes(held);
  const agrees =
    data.connected &&
    data.paper === paper &&
    data.loose === 0 &&
    data.restored === holes(source) - holes(held) &&
    data.widthMm === WIDTH * PITCH &&
    data.heightMm === HEIGHT * PITCH;
  return agrees ? paper : null;
}

/** Compare the simulated tear with an independent SQL count before reporting agreement. */
export async function verifyTear(
  backend: Backend,
  source: Sheet,
  held: Sheet,
  pins: readonly number[],
  cell: number,
  loose: number,
) {
  if (!Number.isInteger(cell) || !source.cut[cell] || held.cut[cell] !== 0)
    throw new Error("Choose a restored square");
  const data = await visitor(backend, "test_bridge", { ...masks(source, held, pins), cell_index: cell });
  const holes = (s: Sheet) => s.cut.reduce((a, b) => a + b, 0);
  return (
    data.cell === cell &&
    data.connected === (loose === 0) &&
    data.loose === loose &&
    data.paper === WIDTH * HEIGHT - holes(held) - 1 &&
    data.restored === holes(source) - holes(held) - 1 &&
    data.widthMm === WIDTH * PITCH &&
    data.heightMm === HEIGHT * PITCH
  );
}
