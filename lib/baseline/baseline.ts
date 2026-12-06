import { generateText } from "ai";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { documents, documentSections } from "@/db/schema";
import { retryWithDelay } from "@/helper/retryWithDelay";
import modelFor from "../llm/client";

const MAX_CONTEXT_CHARS = 30_000;
const DEEP_DOCS = 3;
const SECTIONS_PER_DOC = 3;
const MAX_SECTION_CHARS = 2_500;

const SYSTEM = `You write a research report using ONLY the provided sources.
Cite sources as [id] after each claim. If the sources do not support a claim, say so instead of guessing.
Structure: Overview, Key ideas, Evolution, Comparisons, Applications, Limitations.
If the context says it was truncated, mention that coverage may be incomplete.`;

export interface BaselineResult {
  text: string;
  truncated: boolean;
  contextChars: number;
  docsUsed: number;
}

export async function baselineAnswer(
  question: string,
  docIds: number[]
): Promise<BaselineResult> {
  if (!question.trim()) throw new Error("baselineAnswer needs a question");
  if (docIds.length === 0) throw new Error("baselineAnswer needs at least one document id");

  const rows = await db.select().from(documents).where(inArray(documents.id, docIds));
  const byId = new Map(rows.map((d) => [d.id, d]));
  const docs = docIds.map((id) => byId.get(id)).filter((d): d is NonNullable<typeof d> => !!d);

  const deepIds = new Set(
    docs.filter((d) => d.fullTextStatus === "done").slice(0, DEEP_DOCS).map((d) => d.id)
  );

  let context = "";
  let truncated = false;
  let used = 0;

  for (const d of docs) {
    let entry = `\n[${d.id}] ${d.title}${d.year ? ` (${d.year})` : ""}\n${d.summary ?? ""}\n`;

    if (deepIds.has(d.id)) {
      const secs = await db
        .select()
        .from(documentSections)
        .where(eq(documentSections.documentId, d.id))
        .orderBy(asc(documentSections.order))
        .limit(SECTIONS_PER_DOC);

      for (const s of secs) {
        entry += `\n  ## ${s.heading}\n  ${s.content.slice(0, MAX_SECTION_CHARS)}\n`;
      }
    }

    if (context.length + entry.length > MAX_CONTEXT_CHARS) {
      truncated = true;
      break;
    }
    context += entry;
    used++;
  }

  const started = Date.now();
  const { text, usage } = await retryWithDelay(() =>
    generateText({
      model: modelFor("strong"),
      system: SYSTEM,
      prompt:
        `Question: ${question}\n\n` +
        (truncated ? "NOTE: the context below was truncated.\n\n" : "") +
        `Sources:\n${context}`,
      abortSignal: AbortSignal.timeout(90_000),
    })
  );

  console.log(
    `[baseline] docs=${used}/${docs.length} chars=${context.length} ` +
      `tokens in=${usage.inputTokens} out=${usage.outputTokens} ${Date.now() - started}ms`
  );

  return { text, truncated, contextChars: context.length, docsUsed: used };
}
