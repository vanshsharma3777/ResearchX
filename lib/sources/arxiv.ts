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

export async function searchArxiv(query: string, limit: number): Promise<SourceResult[]> {
  if (!query || query.trim().length === 0) return [];
  if (!Number.isFinite(limit) || limit < 1) return [];

  try {
    await waitForTurn();
    const response = await axios.get<string>(`${BASE_URL}/api/query`, {
      params: {
        search_query: query.trim(),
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
