import type { StoredDoc } from "./types";

export function pickTopN(docs: StoredDoc[], n: number): StoredDoc[] {
  const todo = docs.filter((d) => d.fullTextStatus === "none");
  const papers = todo.filter((d) => d.sourceType === "paper");
  const others = todo.filter((d) => d.sourceType !== "paper");
  return [...papers, ...others].slice(0, Math.max(0, n));
}
