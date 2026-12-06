import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { Suspense } from "react";
import { db } from "@/db";
import { documents, documentSections } from "@/db/schema";

export default function DocumentsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 p-10 text-zinc-500">
          Loading documents...
        </div>
      }
    >
      <DocumentsList />
    </Suspense>
  );
}

const STATUS_STYLE: Record<string, string> = {
  done: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  failed: "bg-red-500/15 text-red-300 ring-red-500/30",
  none: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30",
};

const TYPE_STYLE: Record<string, string> = {
  paper: "bg-indigo-500/15 text-indigo-300 ring-indigo-500/30",
  wiki: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  web: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
};

function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span
      className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${className}`}
    >
      {children}
    </span>
  );
}

async function DocumentsList() {
  const rows = await db
    .select({
      id: documents.id,
      title: documents.title,
      sourceType: documents.sourceType,
      year: documents.year,
      status: documents.fullTextStatus,
      via: documents.fullTextSource,
      sections: sql<number>`count(${documentSections.id})`.mapWith(Number),
      chars: sql<number>`coalesce(sum(length(${documentSections.content})), 0)`.mapWith(Number),
    })
    .from(documents)
    .leftJoin(documentSections, eq(documentSections.documentId, documents.id))
    .groupBy(documents.id)
    .orderBy(documents.id);

  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const stats = [
    { label: "Documents", value: rows.length, tone: "text-white" },
    { label: "Full text done", value: count("done"), tone: "text-emerald-300" },
    { label: "Failed", value: count("failed"), tone: "text-red-300" },
    { label: "Not fetched", value: count("none"), tone: "text-zinc-300" },
    { label: "Sections", value: rows.reduce((a, r) => a + r.sections, 0), tone: "text-indigo-300" },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200">
      <main className="mx-auto max-w-6xl px-6 py-10">
        <h1 className="text-3xl font-semibold tracking-tight text-white">
          Stored documents
        </h1>
        <p className="mt-2 text-sm text-zinc-500">
          Debug view of the library the RLM will read from.
        </p>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {stats.map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <div className={`text-2xl font-semibold tabular-nums ${s.tone}`}>
                {s.value}
              </div>
              <div className="mt-1 text-xs text-zinc-500">{s.label}</div>
            </div>
          ))}
        </div>

        {rows.length === 0 ? (
          <p className="mt-10 rounded-xl border border-dashed border-zinc-700 p-6 text-sm leading-6 text-zinc-400">
            No documents yet. Run{" "}
            <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200">
              bun run scripts/test-ingest.ts pipeline
            </code>{" "}
            first.
          </p>
        ) : (
          <div className="mt-8 overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/40">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-800 bg-zinc-900 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Year</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Via</th>
                  <th className="px-4 py-3 text-right font-medium">Sections</th>
                  <th className="px-4 py-3 text-right font-medium">Chars</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {rows.map((r) => (
                  <tr key={r.id} className="transition hover:bg-zinc-800/50">
                    <td className="px-4 py-3 tabular-nums text-zinc-600">{r.id}</td>
                    <td className="max-w-md px-4 py-3">
                      <Link
                        href={`/document/${r.id}`}
                        className="font-medium text-zinc-100 transition hover:text-indigo-300"
                      >
                        {r.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Pill className={TYPE_STYLE[r.sourceType] ?? TYPE_STYLE.web}>
                        {r.sourceType}
                      </Pill>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-zinc-400">
                      {r.year ?? "-"}
                    </td>
                    <td className="px-4 py-3">
                      <Pill className={STATUS_STYLE[r.status] ?? STATUS_STYLE.none}>
                        {r.status}
                      </Pill>
                    </td>
                    <td className="px-4 py-3 text-zinc-500">{r.via ?? "-"}</td>
                    <td
                      className={`px-4 py-3 text-right tabular-nums ${
                        r.sections === 0 ? "text-zinc-600" : "text-zinc-300"
                      }`}
                    >
                      {r.sections}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-zinc-500">
                      {r.chars.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
