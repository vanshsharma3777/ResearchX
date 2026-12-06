import { tool, generateText } from "ai";
import { z } from "zod";
import pLimit from "p-limit";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import { documents, documentSections, runNotes } from "../../db/schema";
import type { Budget } from "./budget";
import modelFor from "../llm/client";

const MAX_SECTION_CHARS = 3_000; // what getSection returns to the root model
const MAX_SUBMODEL_INPUT = 12_000; // what a cheap sub-model may read
const SUB_SYSTEM = `You answer a question using ONLY the text provided.
If the text does not contain the answer, reply exactly: "Not covered in this text."
Be concrete: include numbers, names and results when present. Maximum 120 words.`;

export interface ToolContext {
  runId: string;
  docIds: number[];
  budget: Budget;
}

export function createTools(ctx: ToolContext) {
  const allowed = new Set(ctx.docIds);
  const notInRun = (docId: number) => ({ error: `document ${docId} is not in this run` });

  // one cheap-model call over some text; counts against the budget
  async function subCall(text: string, question: string): Promise<string> {
    ctx.budget.addSubCalls(1);
    try {
      const { text: answer, usage } = await generateText({
        model: modelFor("cheap"),
        system: SUB_SYSTEM,
        prompt: `Question: ${question}\n\nText:\n${text.slice(0, MAX_SUBMODEL_INPUT)}`,
        abortSignal: AbortSignal.timeout(45_000),
      });
      ctx.budget.addTokens(usage);
      return answer.trim();
    } catch (err) {
      return `sub-model failed: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  // the section of a document most relevant to a question (falls back to the first real one)
  async function bestSection(docId: number, question: string) {
    const ranked = await db
      .select({ heading: documentSections.heading, content: documentSections.content })
      .from(documentSections)
      .where(
        and(
          eq(documentSections.documentId, docId),
          sql`to_tsvector('english', ${documentSections.content}) @@ plainto_tsquery('english', ${question})`
        )
      )
      .orderBy(
        sql`ts_rank(to_tsvector('english', ${documentSections.content}), plainto_tsquery('english', ${question})) desc`
      )
      .limit(1);
    if (ranked[0]) return ranked[0];

    const first = await db
      .select({ heading: documentSections.heading, content: documentSections.content })
      .from(documentSections)
      .where(eq(documentSections.documentId, docId))
      .orderBy(asc(documentSections.order))
      .limit(2);
    return first[1] ?? first[0] ?? null; // skip the abstract if there is more
  }

  return {
    listDocuments: tool({
      description:
        "List every document available in this run: id, title, year, type, whether full text exists, and section count. Call this first.",
      inputSchema: z.object({}),
      execute: async () => {
        const rows = await db
          .select({
            id: documents.id,
            title: documents.title,
            year: documents.year,
            type: documents.sourceType,
            status: documents.fullTextStatus,
            sections: sql<number>`count(${documentSections.id})`.mapWith(Number),
          })
          .from(documents)
          .leftJoin(documentSections, eq(documentSections.documentId, documents.id))
          .where(inArray(documents.id, ctx.docIds))
          .groupBy(documents.id)
          .orderBy(documents.id);
        return rows;
      },
    }),

    listSections: tool({
      description:
        "List the section headings of one document with their character counts (no text). Use it to decide which section to read.",
      inputSchema: z.object({ docId: z.number().int() }),
      execute: async ({ docId }) => {
        if (!allowed.has(docId)) return notInRun(docId);
        const rows = await db
          .select({
            order: documentSections.order,
            heading: documentSections.heading,
            chars: sql<number>`length(${documentSections.content})`.mapWith(Number),
          })
          .from(documentSections)
          .where(eq(documentSections.documentId, docId))
          .orderBy(asc(documentSections.order));
        if (rows.length === 0)
          return { error: `document ${docId} has no stored sections (abstract only)` };
        return rows;
      },
    }),

    getSection: tool({
      description:
        "Read one section of a document (text is truncated to about 3000 characters). For long sections prefer askSubModel.",
      inputSchema: z.object({ docId: z.number().int(), order: z.number().int() }),
      execute: async ({ docId, order }) => {
        if (!allowed.has(docId)) return notInRun(docId);
        const [s] = await db
          .select()
          .from(documentSections)
          .where(and(eq(documentSections.documentId, docId), eq(documentSections.order, order)));
        if (!s) return { error: `no section ${order} in document ${docId}` };
        const cut = s.content.length > MAX_SECTION_CHARS;
        return {
          heading: s.heading,
          text: s.content.slice(0, MAX_SECTION_CHARS),
          note: cut ? `[truncated, ${s.content.length} chars total]` : undefined,
        };
      },
    }),

    searchCorpus: tool({
      description:
        "Keyword search across all section text of this run's documents. Returns the best matching sections with short snippets.",
      inputSchema: z.object({ keyword: z.string().min(2) }),
      execute: async ({ keyword }) => {
        const hits = await db
          .select({
            docId: documentSections.documentId,
            order: documentSections.order,
            heading: documentSections.heading,
            snippet: sql<string>`ts_headline('english', ${documentSections.content}, plainto_tsquery('english', ${keyword}), 'MaxWords=30,MinWords=15')`,
          })
          .from(documentSections)
          .where(
            and(
              inArray(documentSections.documentId, ctx.docIds),
              sql`to_tsvector('english', ${documentSections.content}) @@ plainto_tsquery('english', ${keyword})`
            )
          )
          .orderBy(
            sql`ts_rank(to_tsvector('english', ${documentSections.content}), plainto_tsquery('english', ${keyword})) desc`
          )
          .limit(8);
        if (hits.length === 0) return { error: `no matches for "${keyword}"` };
        return hits;
      },
    }),

    askSubModel: tool({
      description:
        "Have a cheap model read ONE section in full and answer a specific question about it. Use this instead of getSection for long or detailed sections.",
      inputSchema: z.object({
        docId: z.number().int(),
        order: z.number().int(),
        question: z.string().min(5),
      }),
      execute: async ({ docId, order, question }) => {
        if (!allowed.has(docId)) return notInRun(docId);
        if (!ctx.budget.canSubCall(1)) return { error: "sub-call budget exhausted" };
        const [s] = await db
          .select()
          .from(documentSections)
          .where(and(eq(documentSections.documentId, docId), eq(documentSections.order, order)));
        if (!s) return { error: `no section ${order} in document ${docId}` };
        return { docId, heading: s.heading, answer: await subCall(s.content, question) };
      },
    }),

    mapSubModel: tool({
      description:
        "Ask the SAME question across several documents in parallel. For each document the most relevant section is chosen automatically. Returns one short answer per document.",
      inputSchema: z.object({
        docIds: z.array(z.number().int()).min(1).max(12),
        question: z.string().min(5),
      }),
      execute: async ({ docIds, question }) => {
        const valid = docIds.filter((id) => allowed.has(id));
        const affordable = valid.slice(0, ctx.budget.remainingSubCalls());
        if (affordable.length === 0) return { error: "no valid documents or no sub-call budget left" };

        const limit = pLimit(3);
        const answers = await Promise.all(
          affordable.map((docId) =>
            limit(async () => {
              const sec = await bestSection(docId, question);
              if (!sec) return { docId, answer: "No stored text for this document." };
              return { docId, heading: sec.heading, answer: await subCall(sec.content, question) };
            })
          )
        );
        const skipped = docIds.length - affordable.length;
        return skipped > 0 ? { answers, note: `${skipped} document(s) skipped (invalid id or budget)` } : { answers };
      },
    }),

    saveNote: tool({
      description:
        "Save a finding for the final report. Keep each note short and factual, and include the documents it came from. Save notes as you go; the report is written from them.",
      inputSchema: z.object({
        key: z.string().min(2).describe("short topic label, e.g. 'rag limitations'"),
        text: z.string().min(10),
        docIds: z.array(z.number().int()).default([]),
      }),
      execute: async ({ key, text, docIds }) => {
        const refs = docIds.filter((id) => allowed.has(id)).map((documentId) => ({ documentId }));
        await db.insert(runNotes).values({ runId: ctx.runId, key, text, sourceRefs: refs });
        return { saved: key };
      },
    }),

    finish: tool({
      description:
        "Call this when you have saved enough notes to answer every sub-question, or when told the budget is nearly exhausted.",
      inputSchema: z.object({}),
      execute: async () => ({ done: true }),
    }),
  };
}
