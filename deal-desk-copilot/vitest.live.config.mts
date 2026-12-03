import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/** Live eval against the real Claude API: npm run eval:live (needs ANTHROPIC_API_KEY). */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["fixtures/**/*.live.test.ts"], testTimeout: 180_000 },
});
