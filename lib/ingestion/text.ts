import { Section } from "./types";

export function cleanText(s: string): string{
  return String(s ?? "").replace(/\s+/g, " ").trim();
}

export function cleanBlock(s: string): string {
  return String(s ?? "")
    .split(/\n\s*\n/)
    .map(cleanText)
    .filter(Boolean)
    .join("\n\n");
}


export function chunkSection(section: Section, maxChars: number): Section[] {
  if (section.content.length <= maxChars) return [section];

  const paragraphs = section.content
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const pieces: string[] = [];
  let current = "";

  const flush = () => {
    if (current) {
      pieces.push(current);
      current = "";
    }
  };

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      flush();
      for (let i = 0; i < para.length; i += maxChars) {
        pieces.push(para.slice(i, i + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${para}` : para;
    if (candidate.length > maxChars) {
      flush();
      current = para;
    } else {
      current = candidate;
    }
  }
  flush();

  return pieces.map((content, i) => ({
    heading: `${section.heading} (part ${i + 1})`,
    order: section.order + i,
    content,
  }));
}
