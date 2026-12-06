import "dotenv/config";
import { desc, eq } from "drizzle-orm";
import { db } from "../db";
import { documents, researchRuns, runNotes } from "../db/schema";
import { Budget } from "../lib/rlm/budget";
import { createTools } from "../lib/rlm/tools";

const opts = { toolCallId: "t", messages: [] } as any;
const show = (label: string, v: unknown) =>
  console.log(`\n--- ${label} ---\n${JSON.stringify(v, null, 2).slice(0, 900)}`);

async function main() {
  const recent = await db.select({ id: documents.id }).from(documents).orderBy(desc(documents.id)).limit(20);
  const docIds = recent.map((r) => r.id).reverse();

  const [run] = await db.insert(researchRuns).values({ question: "tools test" }).returning();
  const budget = new Budget();
  const t = createTools({ runId: run.id, docIds, budget });

  const docs: any = await t.listDocuments.execute!({}, opts);
  show("listDocuments", docs.slice(0, 4));

  const done = docs.find((d: any) => d.status === "done" && d.sections > 2);
  if (!done) throw new Error("no 'done' document found, run ingestion first");

  show("listSections", (await t.listSections.execute!({ docId: done.id }, opts) as any).slice(0, 6));
  // show("getSection", await t.getSection.execute!({ docId: done.id, order: 1 }, opts));
  show("searchCorpus", await t.searchCorpus.execute!({ keyword: "hallucination" }, opts));
  show("outside run (expect error)", await t.getSection.execute!({ docId: 999999, order: 0 }, opts));
  show("missing section (expect error)", await t.getSection.execute!({ docId: done.id, order: 999 }, opts));

  show("askSubModel", await t.askSubModel.execute!({ docId: done.id, order: 1, question: "What problem does this section describe?" }, opts));
  show("mapSubModel", await t.mapSubModel.execute!({ docIds: docIds.slice(0, 3), question: "What are the main limitations mentioned?" }, opts));

  show("saveNote", await t.saveNote.execute!({ key: "test note", text: "This is a test note for the tools script.", docIds: [done.id] }, opts));
  console.log("\nnotes in DB:", (await db.select().from(runNotes).where(eq(runNotes.runId, run.id))).length);
  console.log("budget:", budget.snapshot());

  await db.delete(researchRuns).where(eq(researchRuns.id, run.id)); // cascades to notes
  process.exit(0);
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
