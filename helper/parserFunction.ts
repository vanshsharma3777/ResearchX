import { XMLParser } from "fast-xml-parser";
import { SourceResultSchema, type SourceResult } from "../lib/sources/types";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
});

function toArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function cleanText(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function extractArxivId(idUrl: string): string {
  const afterAbs = idUrl.split("/abs/")[1] ?? idUrl;
  return afterAbs.replace(/v\d+$/, "");
}

export function parseXML(xml: string): SourceResult[] {
  const parsed = parser.parse(xml);

  const entries = toArray<any>(parsed?.feed?.entry);
  if (entries.length === 0) return [];

  const results: SourceResult[] = [];

  for (const entry of entries) {
    const externalId = extractArxivId(String(entry.id ?? ""));

    const links = toArray<any>(entry.link);
    const alternate = links.find((l) => l["@_rel"] === "alternate");
    const url = alternate?.["@_href"]
      ? String(alternate["@_href"]).replace(/v\d+$/, "")
      : `https://arxiv.org/abs/${externalId}`;

    const authors = toArray<any>(entry.author)
      .map((a) => cleanText(a?.name))
      .filter(Boolean);

    const year = parseInt(String(entry.published ?? "").slice(0, 4), 10);

    const check = SourceResultSchema.safeParse({
      sourceType: "paper",
      externalId,
      title: cleanText(entry.title),
      url,
      summary: cleanText(entry.summary),
      year: Number.isFinite(year) ? year : undefined,
      authors,
    });

    if (check.success) {
      results.push(check.data);
    } else {
      console.warn(`[arxiv] skipped entry ${externalId}:`, check.error.issues);
    }
  }

  return results;
}
