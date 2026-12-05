import { arxivAdapter } from "./arxiv";
import { SourceAdapter, SourceResult, SourceType } from "./types";
import { wikipediaAdapter } from "./wikipedia";

const ADAPTERS: SourceAdapter[] = [arxivAdapter, wikipediaAdapter];

export type QueriesBySource = Partial<Record<SourceType, string[]>>;

export interface RetrieveOptions {
  perQueryLimit?: number
  topPerQuery?: number;
  maxPerType?: Partial<Record<SourceType, number>>;
}

const DEFAULTS= {
  perQueryLimit: 5,
  topPerQuery: 2,
  maxPerType : { paper: 10 , wiki: 8 , web: 5} as Record<SourceType , number>
}

 function dedupe(results: SourceResult[]): SourceResult[]{
  const seen = new Set<string>();
  const unique: SourceResult[] = [];

  for (const r of results) {
    const key = `${r.sourceType}:${r.externalId}`

    if (seen.has(key)) continue;
    else {
      seen.add(key);
      unique.push(r);
      }
  }
  return unique;
}

function prioritize(perQuery: SourceResult[][], topN: number): SourceResult[] {
  const head: SourceResult[] = [];
  const tail: SourceResult[] = [];

  for (let rank = 0; rank < topN; rank++) {
    for (const list of perQuery) {
      if (list[rank]) head.push(list[rank]);
    }
  }
  for (const list of perQuery) {
    tail.push(...list.slice(topN));
  }
  return [...head, ...tail];
}

async function runAdapter(
  adapter: SourceAdapter,
  queries: string[],
  limit: number,
  topN: number
): Promise<SourceResult[]> {
  const perQuery: SourceResult[][] = []; // one list per query, NOT flattened yet

  for (const query of queries) {
    try {
      perQuery.push(await adapter.search(query, limit));
    } catch (err) {
      console.error(
        `[retriever] ${adapter.name} failed for "${query}":`,
        err instanceof Error ? err.message : err
      );
      perQuery.push([]); // keep the slot so ranks still line up
    }
  }

  return prioritize(perQuery, topN);
}

export async function retrieve(
  queries:QueriesBySource,
  options: RetrieveOptions = {}
): Promise<SourceResult[]> {
  const perQueryLimit = options.perQueryLimit ?? DEFAULTS.perQueryLimit;
  const maxPerType = { ...DEFAULTS.maxPerType, ...options.maxPerType };

  function cleanQueries(list: string[] | undefined): string[] {
    return [...new Set((list ?? []).map((q) => q.trim()).filter(Boolean))];
  }
  if (cleanQueries.length === 0) {
    throw new Error("retrieve() needs at least one non-empty query");
  }
const topPerQuery = options.topPerQuery ?? DEFAULTS.topPerQuery;
  const perAdapter = await Promise.all(
    ADAPTERS.map((adapter) => {
      const own = cleanQueries(queries[adapter.sourceType]);
      if (own.length === 0) return Promise.resolve([] as SourceResult[]);
      return runAdapter(adapter, own, perQueryLimit, topPerQuery);
    })
  );

  const unique = dedupe(perAdapter.flat());

  const counts: Partial<Record<SourceType, number>> = {};
  const capped = unique.filter((r) => {
    const n = counts[r.sourceType] ?? 0;
    if (n >= maxPerType[r.sourceType]) return false;
    counts[r.sourceType] = n + 1;
    return true;
  });

  const totalQueries = Object.values(queries).flat().length;
  if (totalQueries === 0) {
    throw new Error("retrieve() needs at least one non-empty query");
  }

  const order: Record<SourceType, number> = { paper: 0, wiki: 1, web: 2 };
  return capped.sort((a, b) => order[a.sourceType] - order[b.sourceType]);
}
