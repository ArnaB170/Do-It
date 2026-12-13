import { defineConfig } from "vitest/config";

// Unit tests cover the framework-free modules in src/lib (storage, errors, optimistic store, formatting).
export default defineConfig({
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
