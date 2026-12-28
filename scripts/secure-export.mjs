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
