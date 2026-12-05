import axios from "axios";
import {
  SourceResultSchema,
  type SourceAdapter,
  type SourceResult,
} from "./types";

const BASE_URL = process.env.WIKIPEDIA_PUBLIC_URL ?? "https://en.wikipedia.org/w";
const USER_AGENT = "researchx/0.1 (sharmavansh.3777.@gmail.com)";
const MAX_LIMIT = 20;

interface WikiPage {
  pageid: number;
  ns: number;
  title: string;
  index?: number;
  extract?: string;
}

interface WikiResponse {
  query?: { pages?: Record<string, WikiPage> };
}

function cleanText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function buildUrl(title: string): string {
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

export async function searchWikipedia(
  query: string,
  limit: number
): Promise<SourceResult[]> {
  if (!query || query.trim().length === 0) return [];
  if (!Number.isFinite(limit) || limit < 1) return [];

  let data: WikiResponse;
  try {
    const response = await axios.get<WikiResponse>(`${BASE_URL}/api.php`, {
      params: {
        action: "query",
        generator: "search",
        gsrsearch: query.trim(),
        gsrlimit: Math.min(Math.floor(limit), MAX_LIMIT),
        gsrnamespace: 0,
        prop: "extracts",
        exintro: 1,
        explaintext: 1,
        exlimit: "max",
        format: "json",
      },
      headers: { "User-Agent": USER_AGENT },
      timeout: 10000,
    });
    data = response.data;
  } catch (err) {
    console.error(
      "[wikipedia] request failed:",
      err instanceof Error ? err.message : err
    );
    return [];
  }

  const pages = data.query?.pages;
  if (!pages) return [];

  const results: SourceResult[] = [];

  const sorted = Object.values(pages).sort(
    (a, b) => (a.index ?? Infinity) - (b.index ?? Infinity)
  );

  for (const page of sorted) {
    const summary = cleanText(page.extract ?? "");
    if (!summary) continue;

    const parsed = SourceResultSchema.safeParse({
      sourceType: "wiki",
      externalId: String(page.pageid),
      title: cleanText(page.title),
      url: buildUrl(page.title),
      summary,
    });

    if (parsed.success) {
      results.push(parsed.data);
    } else {
      console.warn(`[wikipedia] skipped "${page.title}":`, parsed.error.issues);
    }
  }

  return results;
}

export const wikipediaAdapter: SourceAdapter = {
  name: "wikipedia",
  sourceType:'wiki' ,
  search: searchWikipedia,
};
