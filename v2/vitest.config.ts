import { defineConfig } from "vitest/config";

// Without this, Vitest would use vite.config.ts and run the tests inside a Worker.
export default defineConfig({ test: { include: ["tests/*.test.ts"] } });
