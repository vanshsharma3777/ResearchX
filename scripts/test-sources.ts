import "dotenv/config";
import { searchArxiv } from "../lib/sources/arxiv";
import { searchWikipedia } from "../lib/sources/wikipedia";
import { SourceResultSchema, type SourceResult } from "../lib/sources/types";
import { retrieve } from "../lib/sources/retriever";

function checkResult(r: SourceResult): string[] {
  const problems: string[] = [];

  const parsed = SourceResultSchema.safeParse(r);
  if (!parsed.success) {
    problems.push(`schema: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  }

  if (/\n|\s{2,}/.test(r.title)) problems.push("title has line breaks or extra spaces");
  if (/\n|\s{2,}/.test(r.summary)) problems.push("summary has line breaks or extra spaces");
  if (/<[^>]+>|&quot;|&amp;|&lt;|&gt;/.test(r.summary)) problems.push("summary contains HTML or entities");

  if (r.sourceType === "paper") {
    if (/v\d+$/.test(r.externalId)) problems.push("externalId still has a version suffix");
    if (!r.year) problems.push("paper has no year");
    if (!r.authors?.length) problems.push("paper has no authors");
  }

  if (r.sourceType === "wiki" && !/^\d+$/.test(r.externalId)) {
    problems.push("wiki externalId should be a numeric pageid string");
  }

  return problems;
}

function printResults(label: string, results: SourceResult[], ms: number) {
  console.log(`\n===== ${label}: ${results.length} results in ${ms}ms =====`);

  const seen = new Set<string>();
  let totalProblems = 0;

  results.forEach((r, i) => {
    const key = `${r.sourceType}:${r.externalId}`;
    const problems = checkResult(r);
    if (seen.has(key)) problems.push("duplicate in this result set");
    seen.add(key);
    totalProblems += problems.length;

    console.log(`\n${i + 1}. ${r.title}`);
    console.log(`   id: ${r.externalId} | year: ${r.year ?? "-"} | authors: ${r.authors?.slice(0, 3).join(", ") ?? "-"}`);
    console.log(`   url: ${r.url}`);
    console.log(`   summary: ${r.summary.slice(0, 150)}...`);
    console.log(problems.length ? `   PROBLEMS: ${problems.join(" | ")}` : "   OK");
  });

  console.log(`\n${label} summary: ${totalProblems === 0 ? "all checks passed" : `${totalProblems} problem(s) found`}`);
}

async function run(label: string, fn: () => Promise<SourceResult[]>) {
  const start = Date.now();
  try {
    const results = await fn();
    printResults(label, results, Date.now() - start);
  } catch (err) {
    console.error(`\n===== ${label}: FAILED =====`);
    console.error(err);
  }
}

async function main() {
  await run("Retriever", () =>
    retrieve({
      paper: [
        'ti:"attention is all you need"',
        "BERT pre-training deep bidirectional transformers",
        "vision transformer image recognition",
      ],
      wiki: [
        "Transformer (deep learning)",
        "BERT (language model)",
        "Vision transformer",
      ],
    })
  );


}

main();
