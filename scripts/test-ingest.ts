import "dotenv/config";
import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { documents, documentSections } from "../db/schema";
import { retrieve } from "../lib/sources/retriever";
import { ingest } from "../lib/ingestion/ingest";
import { fetchWikiSections } from "../lib/ingestion/wikiFullText";
import { fetchArxivSections } from "../lib/ingestion/arxivFullText";
import { chunkSection, cleanBlock, cleanText } from "../lib/ingestion/text";

const MAX_SECTION_CHARS = 6000;

function title(label: string) {
  console.log(`\n${"=".repeat(8)} ${label} ${"=".repeat(8)}`);
}

// ---------- Stage 1: pure helpers (no network, no DB) ----------
function testText() {
  title("1. text helpers");

  console.log("cleanText :", JSON.stringify(cleanText("  Hello \n\n  world\t!  ")));
  console.log("cleanBlock:", JSON.stringify(cleanBlock("Para one\nstill one.\n\n\n  Para   two.")));

  const long = "Paragraph one. ".repeat(300) + "\n\n" + "Paragraph two. ".repeat(300);
  const chunks = chunkSection({ heading: "Method", order: 0, content: long }, 3000);
  const ok = chunks.every((c) => c.content.length <= 3000);
  console.log(`chunkSection: ${chunks.length} chunks, lengths ${chunks.map((c) => c.content.length)}`);
  console.log(ok ? "OK: all chunks within limit" : "PROBLEM: a chunk is too long");
  console.log("headings:", chunks.map((c) => c.heading));
}

// ---------- Stage 2: full-text fetchers, no DB ----------
async function testFetchers() {
  title("2a. Wikipedia full text");
  try {
    const w = await fetchWikiSections("61603971"); // Transformer (deep learning)
    console.log(w.map((s) => `${s.order}. ${s.heading} (${s.content.length} chars)`).join("\n"));
    const leftover = w.some((s) => /==/.test(s.heading) || /==/.test(s.content));
    console.log(leftover ? "PROBLEM: '==' markers left over" : "OK: no heading markers left");
  } catch (e) {
    console.error("FAILED:", (e as Error).message);
  }

  title("2b. arXiv full text (one old paper, one new)");
  for (const id of ["1706.03762", "2605.26355"]) {
    try {
      const { sections, source } = await fetchArxivSections(id);
      console.log(`\n${id} via ${source}: ${sections.length} sections`);
      sections.slice(0, 6).forEach((s) =>
        console.log(`  ${s.order}. ${s.heading} (${s.content.length} chars) :: ${s.content.slice(0, 80)}...`)
      );
    } catch (e) {
      console.log(`\n${id} FAILED: ${(e as Error).message}`);
    }
  }
}

// ---------- Stage 3: full pipeline with DB ----------
async function inspectDb() {
  const rows = await db
    .select({
      id: documents.id,
      sourceType: documents.sourceType,
      title: documents.title,
      status: documents.fullTextStatus,
      source: documents.fullTextSource,
      sections: sql<number>`(select count(*) from document_sections ds where ds.document_id = documents.id)`,
      longest: sql<number>`coalesce((select max(length(ds.content)) from document_sections ds where ds.document_id = documents.id), 0)`,
    })
    .from(documents)
    .orderBy(documents.id);

  console.table(
    rows.map((r) => ({
      id: r.id,
      type: r.sourceType,
      title: r.title.slice(0, 45),
      status: r.status,
      via: r.source ?? "-",
      sections: Number(r.sections),
      longest: Number(r.longest),
    }))
  );

  const tooBig = rows.filter((r) => Number(r.longest) > MAX_SECTION_CHARS);
  console.log(tooBig.length ? `PROBLEM: ${tooBig.length} doc(s) have a section over ${MAX_SECTION_CHARS} chars` : "OK: no oversized sections");
}

async function testPipeline() {
  title("3. retrieve");
  const results = await retrieve({
    paper: ['ti:"attention is all you need"', "BERT pre-training deep bidirectional transformers"],
    wiki: ["Transformer (deep learning)", "BERT (language model)"],
  });
  console.log(`retrieved ${results.length} documents`);

  title("3a. ingest, run 1 (should fetch)");
  let t = Date.now();
  console.log(await ingest(results, { topN: 50, concurrency: 2 }), `${Date.now() - t}ms`);

  title("3b. database state after run 1");
  await inspectDb();

  title("3c. ingest, run 2 (cache: should fetch 0)");
  t = Date.now();
  const second = await ingest(results, { topN: 50, concurrency: 2 });
  console.log(second, `${Date.now() - t}ms`);
  console.log(second.fetched === 0 ? "OK: nothing refetched" : "PROBLEM: run 2 fetched again, cache check is broken");

  title("3d. duplicate check");
  const dupes = await db.execute(sql`
    select document_id, "order", count(*) as n
    from document_sections
    group by document_id, "order"
    having count(*) > 1
  `);
  console.log(dupes.rows.length === 0 ? "OK: no duplicate (documentId, order)" : `PROBLEM: ${dupes.rows.length} duplicate section orders`);
}

// ---------- Run ----------
// Choose stages from the command line: bun run scripts/test-ingest.ts text fetchers pipeline
// With no arguments, everything runs.
async function main() {
  const stages = new Set(process.argv.slice(2));
  const all = stages.size === 0;

  if (all || stages.has("text")) testText();
  if (all || stages.has("fetchers")) await testFetchers();
  if (all || stages.has("pipeline")) await testPipeline();

  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
