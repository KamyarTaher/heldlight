import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/*.test.ts"],
    // The two PostgreSQL suites each start a WASM database. Run one at a time
    // on small builders and allow for the exhaustive checks on emulated x64.
    fileParallelism: false,
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
