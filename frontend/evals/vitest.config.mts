import path from "node:path";
import { defineConfig } from "vitest/config";

// Run from `frontend`. These call the real model and cost money, so `npm test` leaves them out.
export default defineConfig({
  resolve: { alias: { "@": path.resolve("."), "server-only": path.resolve("tests/empty.ts") } },
  test: { include: ["evals/**/*.eval.ts"], testTimeout: 900_000, hookTimeout: 60_000 },
});
