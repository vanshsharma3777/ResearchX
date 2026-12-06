import type { StoredDoc } from "./types";

const OTHERS_SHARE = 0.35;

export function pickTopN(docs: StoredDoc[], n: number): StoredDoc[] {
  const limit = Math.max(0, n);
  if (limit === 0) return [];

  const todo = docs.filter((d) => d.fullTextStatus === "none");
  const papers = todo.filter((d) => d.sourceType === "paper");
  const others = todo.filter((d) => d.sourceType !== "paper");

  const othersQuota = others.length > 0 ? Math.max(1, Math.round(limit * OTHERS_SHARE)) : 0;
  const papersQuota = limit - othersQuota;

  const pickedPapers = papers.slice(0, papersQuota);
  const pickedOthers = others.slice(0, othersQuota);

  const picked = [...pickedPapers, ...pickedOthers];
  const spare = limit - picked.length;
  if (spare > 0) {
    picked.push(...papers.slice(pickedPapers.length, pickedPapers.length + spare));
    const spare2 = limit - picked.length;
    if (spare2 > 0) {
      picked.push(...others.slice(pickedOthers.length, pickedOthers.length + spare2));
    }
  }

  return picked;
}
