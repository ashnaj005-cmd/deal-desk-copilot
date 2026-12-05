// One small Claude API call to confirm the key works. Never prints the key.
//   npm run check:api
import Anthropic from "@anthropic-ai/sdk";

if (!process.env.ANTHROPIC_API_KEY) {
  console.error("ANTHROPIC_API_KEY is not set. Add it to .env.local (see .env.example).");
  process.exit(1);
}

try {
  const res = await new Anthropic().messages.create({
    model: "claude-opus-5-5",
    max_tokens: 1024,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: "Reply with exactly: ok" }],
  });
  const text = res.content.find((b) => b.type === "text")?.text.trim();
  console.log(`Claude API reachable. model=${res.model} stop_reason=${res.stop_reason} reply=${JSON.stringify(text)}`);
} catch (err) {
  const status = err instanceof Anthropic.APIError ? ` (HTTP ${err.status})` : "";
  console.error(`Claude API call failed${status}: ${err?.name ?? "Error"}`);
  process.exit(1);
}
