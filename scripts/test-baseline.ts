import "dotenv/config";
import { desc } from "drizzle-orm";
import { db } from "../db";
import { documents } from "../db/schema";
import { baselineAnswer } from "../lib/baseline/baseline";

// Usage:
//   bun run scripts/test-baseline.ts "your question"
//   bun run scripts/test-baseline.ts "your question" --limit 20
//   bun run scripts/test-baseline.ts "your question" --ids 1,2,3
async function main() {
  const args = process.argv.slice(2);

  const flag = (name: string) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : undefined;
  };

  const flagValues = new Set(["--ids", "--limit"].flatMap((f) => {
    const i = args.indexOf(f);
    return i >= 0 ? [args[i], args[i + 1]] : [];
  }));
  const question =
    args.filter((a) => !flagValues.has(a)).join(" ").trim() ||
    "What is retrieval-augmented generation and what are its limitations?";

  let ids: number[];
  const idsArg = flag("ids");
  if (idsArg) {
    ids = idsArg.split(",").map(Number).filter(Number.isInteger);
  } else {
    const limit = Number(flag("limit") ?? 20);
    const rows = await db
      .select({ id: documents.id })
      .from(documents)
      .orderBy(desc(documents.id))
      .limit(limit);
    ids = rows.map((r) => r.id).reverse();
  }

  console.log("Question:", question);
  console.log("Documents:", ids.length, `(${ids.join(", ")})`);

  const started = Date.now();
  const result = await baselineAnswer(question, ids);

  console.log("\n" + "=".repeat(8) + " BASELINE ANSWER " + "=".repeat(8) + "\n");
  console.log(result.text);

  console.log("\n" + "=".repeat(8) + " STATS " + "=".repeat(8));
  console.log({
    docsUsed: `${result.docsUsed}/${ids.length}`,
    contextChars: result.contextChars,
    truncated: result.truncated,
    totalMs: Date.now() - started,
  });

  process.exit(0);
}

main().catch((e) => {
  console.error("\nFAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
