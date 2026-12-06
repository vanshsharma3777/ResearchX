import "dotenv/config";
import { makePlan, toRetrieveQueries } from "../lib/planner/plan";
import { retrieve } from "../lib/sources/retriever";
import { ingest } from "../lib/ingestion/ingest";
import type { SourceResult } from "../lib/sources/types";

function title(label: string) {
  console.log(`\n${"=".repeat(8)} ${label} ${"=".repeat(8)}`);
}

function show(results: SourceResult[]) {
  results.forEach((r, i) => {
    console.log(
      `${String(i + 1).padStart(2)}. [${r.sourceType}] ${r.title.slice(0, 80)}` +
        `  (${r.externalId}${r.year ? `, ${r.year}` : ""})`
    );
  });
}

async function main() {
  // Usage: bun run scripts/test-plan.ts "your question" [--ingest]
  const args = process.argv.slice(2);
  const doIngest = args.includes("--ingest");
  const question =
    args.filter((a) => !a.startsWith("--")).join(" ").trim() ||
    "Explain transformers, their evolution and usage";

  console.log("Question:", question);

  // 1. Plan
  title("1. plan");
  let t = Date.now();
  const plan = await makePlan(question);
  console.log(JSON.stringify(plan, null, 2));
  console.log(`(${Date.now() - t}ms)`);

  // 2. Retrieve
  title("2. retrieve");
  t = Date.now();
  const results = await retrieve(toRetrieveQueries(plan), {
    maxPerType: { paper: 15, wiki: 8 },
  });
  console.log(`${results.length} documents in ${Date.now() - t}ms`);
  show(results);

  // Quick check: did each ti:"..." query find its paper?
  title("2b. title-query check");
  for (const q of plan.paperQueries.filter((q) => q.startsWith("ti:"))) {
    const wanted = q.replace(/^ti:/, "").replace(/"/g, "").toLowerCase();
    const hit = results.find((r) => r.title.toLowerCase().includes(wanted.slice(0, 30)));
    console.log(hit ? `FOUND   ${wanted}` : `MISSING ${wanted}  (invented title, or not on arXiv)`);
  }

  // 3. Ingest (optional, it is slower)
  if (doIngest) {
    title("3. ingest");
    t = Date.now();
    const report = await ingest(results, { topN: 12, concurrency: 2 });
    console.log(report, `${Date.now() - t}ms`);
  } else {
    console.log("\n(skipped ingest, add --ingest to run it)");
  }

  process.exit(0);
}

main().catch((e) => {
  console.error("\nFAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
