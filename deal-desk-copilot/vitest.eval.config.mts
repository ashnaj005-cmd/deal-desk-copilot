import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/** Live Claude eval (costs money): `npm run eval`. Not part of `npm test`. */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["fixtures/live.eval.ts"],
    testTimeout: 300_000,
    // Reads ANTHROPIC_API_KEY from .env.local if it is not already in the environment.
    env: loadEnv("development", process.cwd(), "ANTHROPIC_"),
  },
});
