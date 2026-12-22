import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve("."), "server-only": path.resolve("tests/empty.ts") },
  },
  test: { include: ["tests/**/*.test.ts"] },
});
