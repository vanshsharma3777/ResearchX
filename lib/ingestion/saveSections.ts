// lib/ingestion/saveSections.ts
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { documents, documentSections } from "@/db/schema";
import type { Section } from "./types";

export async function saveSections(
  documentId: number,
  sections: Section[],
  source: string
): Promise<void> {
  if (sections.length === 0) {
    throw new Error(`No sections to save for document ${documentId}`);
  }

  await db.transaction(async (tx) => {
    // Clear old sections so a retry replaces them instead of duplicating
    await tx.delete(documentSections).where(eq(documentSections.documentId, documentId));

    await tx.insert(documentSections).values(
      sections.map((s) => ({
        documentId,
        heading: s.heading,
        order: s.order,
        content: s.content,
      }))
    );

    await tx
      .update(documents)
      .set({ fullTextStatus: "done", fullTextSource: source })
      .where(eq(documents.id, documentId));
  });
}

export async function markFailed(documentId: number): Promise<void> {
  await db
    .update(documents)
    .set({ fullTextStatus: "failed" })
    .where(eq(documents.id, documentId));
}
