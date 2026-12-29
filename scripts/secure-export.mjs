// Next serializes hydration data (including the build ID) into inline scripts.
// Hash the actual output after each build so a fixed header never needs to allow
// arbitrary inline scripts. Frame restrictions belong in the HTTP response.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const api = process.env.AMPLIFY_BACKEND_URL;
const origin = api ? new URL(api).origin : "";
if (origin && !/^https?:\/\/(?:[a-z0-9.-]+|\[::1\])(?::\d+)?$/i.test(origin)) {
  throw new Error("Unexpected Amplify Data API origin");
}
const pages = readdirSync("out", { recursive: true }).filter((name) => name.endsWith(".html"));
if (!pages.includes("index.html") || !pages.includes("404.html")) {
  throw new Error("The static export is missing the editor or error page");
}
for (const page of pages) {
  const file = join("out", page);
  const html = readFileSync(file, "utf8");
  const hashes = new Set();
  for (const [, attrs, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!code || /\ssrc\s*=/i.test(attrs)) continue;
    const digest = createHash("sha256").update(code.replace(/\r\n?/g, "\n")).digest("base64");
    hashes.add("'sha256-" + digest + "'");
  }
  if (!html.includes("<head>") || hashes.size === 0) {
    throw new Error("Check Next.js hydration markup in " + page);
  }
  const policy = [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "script-src 'self' " + [...hashes].join(" "),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "manifest-src 'self'",
    origin ? "connect-src 'self' " + origin : "connect-src 'self'",
  ].join("; ");
  const meta = '<meta http-equiv="Content-Security-Policy" content="' + policy + '"/>';
  writeFileSync(file, html.replace("<head>", "<head>" + meta));
}

// Pin the final HTML (including its CSP) and its assets to one export. A
// partial deployment or a 200 HTML fallback for a missing chunk must not install.
const paths = ["/", "/manifest.webmanifest", "/icon.svg", "/favicon.ico"];
for (const file of readdirSync("out/_next/static", { recursive: true }).sort()) {
  if (/\.(js|css|woff2?|svg|png)$/.test(file)) paths.push("/_next/static/" + file.replaceAll("\\", "/"));
}
const files = paths.map((path) => {
  const bytes = readFileSync(path === "/" ? "out/index.html" : "out" + path);
  return [path, "sha256-" + createHash("sha256").update(bytes).digest("base64")];
});
const manifest = JSON.stringify(files);
const version = createHash("sha256").update(manifest).digest("hex").slice(0, 20);
writeFileSync("out/sw.js", `(${offlineStudio})("${version}", ${manifest});\n`);

// This function is serialized into sw.js. Keep it self-contained.
function offlineStudio(version, files) {
  const prefix = "heldlight-studio-";
  const cacheName = prefix + version;
  const assets = new Set(files.map(([path]) => path));
  self.addEventListener("install", (event) => {
    const requests = files.map(([path, integrity]) => new Request(path, { cache: "reload", integrity }));
    event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)));
  });
  // Let the previous worker finish serving its open tabs before retiring it.
  self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
      }
      await self.clients.claim();
    })());
  });
  self.addEventListener("fetch", (event) => {
    const request = event.request;
    const { origin, pathname } = new URL(request.url);
    if (request.method !== "GET" || origin !== self.location.origin) return;
    if (request.mode === "navigate") {
      if (pathname === "/" || pathname === "/index.html") {
        event.respondWith(fetch(request).catch(() => caches.match("/", { cacheName })));
      }
    } else if (pathname !== "/" && assets.has(pathname)) {
      event.respondWith(caches.match(pathname, { cacheName }).then((hit) => hit || fetch(request)));
    }
  });
}
