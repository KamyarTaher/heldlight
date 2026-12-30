import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

// Exercise the actual generated worker without requiring a browser in CI.
const root = mkdtempSync(join(tmpdir(), "heldlight-export-"));
const out = join(root, "out");
const origin = "https://studio.example";
const paths = ["/", "/manifest.webmanifest", "/icon.svg", "/favicon.ico", "/_next/static/app.js"];
const file = (path: string) => join(out, path === "/" ? "index.html" : path);
const handlers = new Map<string, (event: object) => void>();
const network = vi.fn<typeof fetch>();
const match = vi.fn(async () => new Response("cached editor"));
const addAll = vi.fn(async (_files: Request[]) => {});

beforeAll(() => {
  mkdirSync(join(out, "_next/static"), { recursive: true });
  for (const path of [...paths, "/404.html"]) {
    writeFileSync(file(path), path === "/" || path === "/404.html"
      ? "<head><script>boot()</script></head>" : path);
  }
  execFileSync(process.execPath, [resolve("scripts/secure-export.mjs")], { cwd: root });
  runInNewContext(readFileSync(file("/sw.js"), "utf8"), {
    self: { location: { origin }, addEventListener: handlers.set.bind(handlers) },
    caches: { open: async () => ({ addAll }), match },
    fetch: network,
    URL,
    // A worker resolves relative requests against its origin. Node requires absolute URLs.
    Request: class extends Request {
      constructor(path: string, init: RequestInit) { super(new URL(path, origin), init); }
    },
  });
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it("installs the exact post-CSP editor and its assets as one integrity-checked batch", async () => {
  expect(readFileSync(file("/"), "utf8")).toContain("Content-Security-Policy");
  const waitUntil = vi.fn<(work: Promise<void>) => void>();
  handlers.get("install")!({ waitUntil });
  await waitUntil.mock.calls[0]![0];
  expect(addAll).toHaveBeenCalledOnce();
  const requests = addAll.mock.calls[0]![0];
  expect(requests.map((r) => new URL(r.url).pathname).sort()).toEqual([...paths].sort());
  for (const request of requests) {
    const bytes = readFileSync(file(new URL(request.url).pathname));
    expect(request.integrity).toBe("sha256-" + createHash("sha256").update(bytes).digest("base64"));
  }
});

function dispatch(url: string, mode = "navigate", method = "GET") {
  const respondWith = vi.fn<(work: Promise<Response>) => void>();
  handlers.get("fetch")!({ request: { url: new URL(url, origin).href, mode, method }, respondWith });
  return respondWith.mock.calls[0]?.[0];
}

it("falls back to the editor on a network failure and preserves real HTTP errors", async () => {
  network.mockRejectedValueOnce(new TypeError("offline"));
  expect(await (await dispatch("/index.html?from=card"))?.text()).toBe("cached editor");
  expect(match).toHaveBeenCalledWith("/", { cacheName: expect.stringMatching(/^heldlight-studio-/) });
  network.mockResolvedValueOnce(new Response("missing", { status: 404 }));
  expect((await dispatch("/"))?.status).toBe(404);
  expect(match).toHaveBeenCalledOnce();
});

it("leaves RPCs, ordinary requests, missing pages and foreign assets to the network", () => {
  expect(dispatch("/rest/rpc/test_bridge", "cors", "POST")).toBeUndefined();
  expect(dispatch("/", "cors")).toBeUndefined();
  expect(dispatch("/missing")).toBeUndefined();
  expect(dispatch("https://other.example/icon.svg", "no-cors")).toBeUndefined();
});

it("revalidates /sw.js and / in customHttp.yml while keeping hashed assets immutable", () => {
  const yml = readFileSync(resolve("customHttp.yml"), "utf8");
  expect(yml).toMatch(/pattern:\s*'\/'\s*\n\s*headers:\s*\n\s*-\s*key:\s*Cache-Control\s*\n\s*value:\s*'public, max-age=0, must-revalidate'/);
  expect(yml).toMatch(/pattern:\s*'\/sw\.js'\s*\n\s*headers:\s*\n\s*-\s*key:\s*Cache-Control\s*\n\s*value:\s*'public, max-age=0, must-revalidate'/);
  expect(yml).toMatch(/pattern:\s*'\/_next\/static\/\*\*\/\*'\s*\n\s*headers:\s*\n\s*-\s*key:\s*Cache-Control\s*\n\s*value:\s*'public, max-age=31536000, immutable'/);
});
