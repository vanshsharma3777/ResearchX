import axios from "axios";
import * as cheerio from "cheerio";
import type { Section } from "./types";
import { cleanText } from "./text";

const USER_AGENT = "researchx/0.1 (sharmavansh.3777@gmail.com)";

const SOURCES = [
  { name: "arxiv-html", url: (id: string) => `https://arxiv.org/html/${id}` },
  { name: "ar5iv", url: (id: string) => `https://ar5iv.labs.arxiv.org/html/${id}` },
];

function parseSections(html: string): Section[] {
  const $ = cheerio.load(html);
  $("script, style, nav, .ltx_bibliography, .ltx_page_footer, .ltx_role_footnote").remove();

  $("math").each((_, el) => {
    $(el).replaceWith(` ${$(el).attr("alttext") ?? ""} `);
  });

  const sections: Section[] = [];

  const abstract = cleanText($(".ltx_abstract p").text());
  if (abstract) sections.push({ heading: "Abstract", order: 0, content: abstract });

  $("section.ltx_section").each((_, el) => {
    const sec = $(el);
    const heading = cleanText(sec.children("h2").first().text());
    const paragraphs = sec
      .find("p.ltx_p")
      .map((_, p) => cleanText($(p).text()))
      .get()
      .filter((t) => t.length > 0);

    if (heading && paragraphs.length > 0) {
      sections.push({ heading, order: sections.length, content: paragraphs.join("\n\n") });
    }
  });

  return sections;
}

export async function fetchArxivSections(
  externalId: string
): Promise<{ sections: Section[]; source: string }> {
  const errors: string[] = [];

  for (const src of SOURCES) {
    try {
      const res = await axios.get<string>(src.url(externalId), {
        headers: { "User-Agent": USER_AGENT },
        responseType: "text",
        timeout: 20000,
      });
      const sections = parseSections(res.data);
      if (sections.length >= 2) return { sections, source: src.name };
      errors.push(`${src.name}: page loaded but no sections found`);
    } catch (err) {
      errors.push(`${src.name}: ${err instanceof Error ? err.message : err}`);
    }
  }

  throw new Error(`No full text for arXiv ${externalId} (${errors.join("; ")})`);
}
