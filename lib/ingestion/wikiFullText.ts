import axios from "axios";
import type { Section } from "./types";
import { cleanBlock, cleanText } from "./text";
interface WikiExtractPage {
  pageid: number;
  title: string;
  extract?: string;
}

interface WikiExtractResponse {
  query?: { pages?: Record<string, WikiExtractPage> };
}
const BASE_URL = process.env.WIKIPEDIA_PUBLIC_URL ?? "https://en.wikipedia.org/w";
const USER_AGENT = "researchx/0.1 (sharmavansh.3777@gmail.com)";
const SKIP = new Set(["see also", "references", "external links", "further reading", "notes", "citations", "sources", "bibliography"]);

export async function fetchWikiSections(pageId: string): Promise<Section[]> {
  const res = await axios.get<WikiExtractResponse>(`${BASE_URL}/api.php`, {
    params: {
      action: "query",
      prop: "extracts",
      explaintext: 1,
      exlimit: 1,
      pageids: pageId,
      format: "json",
    },
    headers: { "User-Agent": USER_AGENT },
    timeout: 15000,
  });
  const pages = res.data.query?.pages;
  const page = pages ? Object.values(pages)[0] : undefined;
  const text = page?.extract;
  if (!text) throw new Error(`Wikipedia page ${pageId} has no text`);

  const parts = text.split(/^==+\s*(.+?)\s*==+\s*$/m);


  const raw: { heading: string; content: string }[] = [
    { heading: "Introduction", content: parts[0] },
  ];
  for (let i = 1; i < parts.length; i += 2) {
    raw.push({ heading: cleanText(parts[i]), content: parts[i + 1] ?? "" });
  }

  return raw
    .filter((s) => !SKIP.has(s.heading.toLowerCase()))
    .map((s) => ({ heading: s.heading, content: cleanBlock(s.content) }))
    .filter((s) => s.content.length > 0)
    .map((s, i) => ({ ...s, order: i }));
}
