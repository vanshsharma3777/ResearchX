// lib/ingestion/saveDocuments.ts
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { documents } from "@/db/schema";
import type { SourceResult, SourceType } from "../sources/types";
import type { StoredDoc } from "./types";

export async function upsertDocuments(results: SourceResult[]): Promise<StoredDoc[]> {
  if (results.length === 0) return [];

  // 1. Map SourceResult -> documents row
  const rows = results.map((r) => ({
    sourceType: r.sourceType,
    externalId: r.externalId,
    title: r.title,
    url: r.url,
    year: r.year ?? null,
    authors: r.authors ?? null,
    summary: r.summary,
  }));

  // 2. Insert new ones; rows that already exist are silently skipped
  await db.insert(documents).values(rows).onConflictDoNothing({
    target: [documents.sourceType, documents.externalId],
  });

  const bySource = new Map<SourceType, string[]>();
  for (const r of results) {
    const list = bySource.get(r.sourceType) ?? [];
    list.push(r.externalId);
    bySource.set(r.sourceType, list);
  }

  const stored: StoredDoc[] = [];
  for (const [sourceType, ids] of bySource) {
    const found = await db
      .select()
      .from(documents)
      .where(and(eq(documents.sourceType, sourceType), inArray(documents.externalId, ids)));
    stored.push(...found);
  }

  const key = (s: { sourceType: string; externalId: string }) => `${s.sourceType}:${s.externalId}`;
  const byKey = new Map(stored.map((d) => [key(d), d]));

  return results
    .map((r) => byKey.get(key(r)))
    .filter((d): d is StoredDoc => d !== undefined);
}
