import "dotenv/config";
import { desc, eq } from "drizzle-orm";
import { db } from "../db";
import { documents, researchRuns, runEvents } from "../db/schema";
import { makePlan } from "../lib/planner/plan";
import { runRlm } from "../lib/rlm/engine";

// Usage: bun run scripts/test-rlm.ts "question" [--limit 20]
async function main() {
  const args = process.argv.slice(2);
  const li = args.indexOf("--limit");
  const limit = li >= 0 ? Number(args[li + 1]) : 20;
  const question =
    args.filter((a, i) => a !== "--limit" && i !== li + 1).join(" ").trim() ||
    "What is retrieval-augmented generation and what are its limitations?";

  const rows = await db.select({ id: documents.id }).from(documents).orderBy(desc(documents.id)).limit(limit);
  const docIds = rows.map((r) => r.id).reverse();

  const plan = await makePlan(question);
  const [run] = await db.insert(researchRuns).values({ question, plan }).returning();
  console.log("Question:", question);
  console.log("Run:", run.id, "| docs:", docIds.length, "| subQuestions:", plan.subQuestions.length);

  const t = Date.now();
  const result = await runRlm({
    runId: run.id,
    question,
    subQuestions: plan.subQuestions,
    docIds,
  });

  console.log("\n" + "=".repeat(8) + " NOTES " + "=".repeat(8));
  result.notes.forEach((n, i) => {
    const ids = n.sourceRefs?.map((r) => r.documentId).join(",") ?? "-";
    console.log(`\n${i + 1}. [${n.key}] (docs ${ids})\n   ${n.text}`);
  });

  const distinct = new Set(result.notes.flatMap((n) => n.sourceRefs?.map((r) => r.documentId) ?? []));
  console.log("\n" + "=".repeat(8) + " STATS " + "=".repeat(8));
  console.log({
    stopReason: result.stopReason,
    detail: result.detail,
    notes: result.notes.length,
    distinctDocsCited: distinct.size,
    ...result.stats,
    totalMs: Date.now() - t,
  });

  const events = await db.select().from(runEvents).where(eq(runEvents.runId, run.id));
  console.log("run_events rows:", events.length, "(view them in Drizzle Studio)");
  process.exit(0);
}

main().catch((e) => {
  console.error("FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
