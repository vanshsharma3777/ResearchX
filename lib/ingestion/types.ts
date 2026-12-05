import { SourceType } from "../sources/types";

export interface Section {
  heading: string;
  order: number;
  content: string;
}
export interface StoredDoc {
  id: number;
  sourceType: SourceType;
  externalId: string;
  title: string;
  url: string | null;
  year: number | null;
  authors: string[] | null;
  summary: string | null;
  fullTextStatus: "none" | "done" | "failed";
}
export interface IngestOptions {
  topN?: number;
  concurrency?: number;
}
export interface IngestReport {
  saved: number;
  skipped: number;
  fetched: number;
  failed: number;
}
