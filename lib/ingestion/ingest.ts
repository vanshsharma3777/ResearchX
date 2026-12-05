
import pLimit from "p-limit";
import type { SourceResult } from "../sources/types";
import type { IngestOptions, IngestReport, Section, StoredDoc } from "./types";
import { upsertDocuments } from "./saveDocuments";
import { pickTopN } from "./pickTopN";
import { fetchArxivSections } from "./arxivFullText";
import { fetchWikiSections } from "./wikiFullText";
import { saveSections, markFailed } from "./saveSections";
import { chunkSection } from "./text";

const DEFAULT_TOP_N = 50;
const DEFAULT_CONCURRENCY = 3;
const MAX_SECTION_CHARS = 6000;

function finalize(sections: Section[]): Section[] {
  return sections
    .flatMap((s) => chunkSection(s, MAX_SECTION_CHARS))
    .map((s, i) => ({ ...s, order: i }));
}
async function fetchSections(doc: StoredDoc): Promise<{ sections: Section[]; source: string }> {
  if (doc.sourceType === "paper") {
    return fetchArxivSections(doc.externalId);
  }
  if (doc.sourceType === "wiki") {
    return { sections: await fetchWikiSections(doc.externalId), source: "wiki-api" };
  }
  throw new Error(`No full-text fetcher for source type "${doc.sourceType}"`);
}

export async function ingest(
  results: SourceResult[],
  options: IngestOptions = {}
): Promise<IngestReport> {
  const topN = options.topN ?? DEFAULT_TOP_N;
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;

  const report: IngestReport = { saved: 0, skipped: 0, fetched: 0, failed: 0 };
  if (results.length === 0) return report;

  const stored = await upsertDocuments(results);
  report.saved = stored.length;

  const targets = pickTopN(stored, topN);
  report.skipped = stored.length - targets.length;

  const limit = pLimit(concurrency);

  await Promise.all(
    targets.map((doc) =>
      limit(async () => {
        try {
          const { sections, source } = await fetchSections(doc);
          await saveSections(doc.id, finalize(sections), source);
          report.fetched++;
        } catch (err) {
          console.error(
            `[ingest] failed "${doc.title}" (${doc.sourceType}:${doc.externalId}):`,
            err instanceof Error ? err.message : err
          );
          report.failed++;
          try {
            await markFailed(doc.id);
          } catch (markErr) {
            console.error("[ingest] markFailed also failed:", markErr);
          }
        }
      })
    )
  );

  return report
}
