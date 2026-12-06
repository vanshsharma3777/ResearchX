import axios from "axios";
import * as cheerio from "cheerio";
import type { Section } from "./types";
import { cleanText } from "./text";

const USER_AGENT = "researchx/0.1 (sharmavansh.3777@gmail.com)";

const SOURCES = [
  { name: "arxiv-html", url: (id: string) => `https://arxiv.org/html/${id}` },
  { name: "ar5iv", url: (id: string) => `https://ar5iv.labs.arxiv.org/html/${id}` },
];

const BLOCKS = [
  "p.ltx_p",
  "table.ltx_equation",
  "table.ltx_equationgroup",
  "figure.ltx_table",
  "figure.ltx_figure",
].join(", ");

function tableToRows($: cheerio.CheerioAPI, table: any): string {
  return $(table)
    .find("tr")
    .map((_, tr) =>
      $(tr)
        .find("th, td")
        .map((_, c) => cleanText($(c).text()))
        .get()
        .filter((t) => t.length > 0)
        .join(" | ")
    )
    .get()
    .filter((r) => r.length > 0)
    .join("\n");
}

function blockToText($: cheerio.CheerioAPI, el: any): string {
  const node = $(el);

  if (node.is("figure")) {
    const caption = cleanText(node.find("figcaption").first().text());
    const tab = node.find("table.ltx_tabular").first();
    const rows = tab.length ? tableToRows($, tab) : "";
    return [caption, rows].filter(Boolean).join("\n")
  }
  return cleanText(node.text());
}

function parseSections(html: string): Section[] {
  const $ = cheerio.load(html);

  $("script, style, nav, .ltx_bibliography, .ltx_page_footer, .ltx_role_footnote").remove();
  $("math").each((_, el) => {
    $(el).replaceWith(` ${$(el).attr("alttext") ?? ""} `);
  });

  const sections: Section[] = [];

  const abstract = cleanText($(".ltx_abstract p").text());
  if (abstract) sections.push({ heading: "Abstract", order: 0, content: abstract });

  $("section.ltx_section, section.ltx_subsection, section.ltx_subsubsection").each((_, el) => {
    const sec = $(el);

    const own = cleanText(sec.children("h2, h3, h4, h5").first().text());
    const parents = sec
      .parents("section.ltx_section, section.ltx_subsection")
      .map((_, p) => cleanText($(p).children("h2, h3, h4").first().text()))
      .get()
      .reverse();
    const heading = [...parents, own].filter(Boolean).join(" > ");

    const blocks = sec.find(BLOCKS).filter((_, b) => {
      const node = $(b);
      if (!node.closest("section").is(el)) return false;
      if (node.is("p")) return node.closest("figure, table").length === 0;
      if (node.is("figure")) return node.parent().closest("figure").length === 0;
      if (node.is("table")) return node.parent().closest("table.ltx_equationgroup, figure").length === 0;
      return true;
    });

    const parts = blocks
      .map((_, b) => blockToText($, b))
      .get()
      .filter((t) => t.length > 0);

    if (heading && parts.length > 0) {
      sections.push({ heading, order: sections.length, content: parts.join("\n\n") });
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
      const res = await axios.get<ArrayBuffer>(src.url(externalId), {
        headers: { "User-Agent": USER_AGENT },
        responseType: "arraybuffer",
        timeout: 20000,
      });
      const html = new TextDecoder("utf-8").decode(res.data);

      const sections = parseSections(html);
      if (sections.length >= 2) return { sections, source: src.name };
      errors.push(`${src.name}: page loaded but no sections found`);
    } catch (err) {
      errors.push(`${src.name}: ${err instanceof Error ? err.message : err}`);
    }
  }

  throw new Error(`No full text for arXiv ${externalId} (${errors.join("; ")})`);
}
