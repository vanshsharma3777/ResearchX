import axios from "axios";
import { parseXML } from "../../helper/parserFunction";
import type { SourceAdapter, SourceResult } from "./types";

const BASE_URL = process.env.ARXIV_PUBLIC_URL ?? "https://export.arxiv.org";
const USER_AGENT = "researchx/0.1 (sharmavansh.3777@gmail.com)";
const MIN_GAP_MS = 3000;

let lastRequestAt = 0;

async function waitForTurn() {
  const wait = lastRequestAt + MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequestAt = Date.now();
}
const STOPWORDS = new Set([
  "a", "an", "and", "the", "of", "for", "with", "in", "on", "to", "is", "are", "by", "from",
]);
function buildArxivQuery(raw: string): string {
  const q = raw.trim();

  const hasSyntax = /(^|\s)(ti|au|abs|all|cat|co|jr|rn|id):|"|\b(AND|OR|ANDNOT)\b/.test(q);
  if (hasSyntax) return q;

  const words = q
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));

  if (words.length === 0) return q;
  return words.map((w) => `all:${w}`).join(" AND ");
}
export async function searchArxiv(query: string, limit: number): Promise<SourceResult[]> {
  if (!query || query.trim().length === 0) return [];
  if (!Number.isFinite(limit) || limit < 1) return [];

  try {
    await waitForTurn();
    const response = await axios.get<string>(`${BASE_URL}/api/query`, {
      params: {
       search_query: buildArxivQuery(query),
        start: 0,
        max_results: Math.floor(limit),
        sortBy: "relevance",
        sortOrder: "descending",
      },
      headers: { "User-Agent": USER_AGENT },
      responseType: "text",
      timeout: 10000,
    });
    return parseXML(response.data);
  } catch (err) {
    console.error("[arxiv] request failed:", err instanceof Error ? err.message : err);
    return [];
  }
}

export const arxivAdapter: SourceAdapter = { name: "arxiv", sourceType:'paper' , search: searchArxiv };
