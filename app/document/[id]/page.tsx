import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { db } from "@/db";
import { documents, documentSections } from "@/db/schema";

export default function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 p-10 text-zinc-500">Loading...</div>
      }
    >
      <DocumentView params={params} />
    </Suspense>
  );
}

const STATUS_STYLE: Record<string, string> = {
  done: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  failed: "bg-red-500/15 text-red-300 ring-red-500/30",
  none: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30",
};

function Badge({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={`rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${
        className || "bg-zinc-800/60 text-zinc-300 ring-zinc-700"
      }`}
    >
      {children}
    </span>
  );
}

async function DocumentView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const docId = Number(id);
  if (!Number.isInteger(docId)) notFound();

  const [doc] = await db.select().from(documents).where(eq(documents.id, docId));
  if (!doc) notFound();

  const sections = await db
    .select()
    .from(documentSections)
    .where(eq(documentSections.documentId, docId))
    .orderBy(asc(documentSections.order));

  const totalChars = sections.reduce((a, s) => a + s.content.length, 0);
  const longest = sections.reduce((a, s) => Math.max(a, s.content.length), 0);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200">
      <main className="mx-auto max-w-3xl px-6 py-10">
        <Link
          href="/documents"
          className="text-sm text-indigo-400 transition hover:text-indigo-300"
        >
          ← All documents
        </Link>

        <h1 className="mt-5 text-3xl font-semibold leading-tight tracking-tight text-white">
          {doc.title}
        </h1>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge>{doc.sourceType}</Badge>
          {doc.year && <Badge>{doc.year}</Badge>}
          <Badge className={STATUS_STYLE[doc.fullTextStatus] ?? STATUS_STYLE.none}>
            {doc.fullTextStatus}
            {doc.fullTextSource ? ` · ${doc.fullTextSource}` : ""}
          </Badge>
          <Badge>id {doc.externalId}</Badge>
        </div>

        {doc.authors && doc.authors.length > 0 && (
          <p className="mt-4 text-sm leading-6 text-zinc-400">{doc.authors.join(", ")}</p>
        )}

        {doc.url && (
          <a
            href={doc.url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-sm text-indigo-400 transition hover:text-indigo-300"
          >
            Open original ↗
          </a>
        )}

        <section className="mt-8 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Abstract / summary
          </h2>
          <p className="mt-3 text-[15px] leading-7 text-zinc-300">
            {doc.summary ?? "No summary stored."}
          </p>
        </section>

        <div className="mt-10 flex items-end justify-between border-b border-zinc-800 pb-3">
          <h2 className="text-lg font-semibold text-white">
            Sections <span className="text-zinc-500">({sections.length})</span>
          </h2>
          {sections.length > 0 && (
            <span className="text-xs text-zinc-500">
              {totalChars.toLocaleString()} chars total · longest{" "}
              {longest.toLocaleString()}
            </span>
          )}
        </div>

        {sections.length === 0 ? (
          <p className="mt-5 rounded-xl border border-dashed border-zinc-700 p-6 text-sm leading-6 text-zinc-400">
            No sections stored. This document is abstract-only
            {doc.fullTextStatus === "failed" ? " because full-text fetching failed." : "."}
          </p>
        ) : (
          <div className="mt-5 space-y-2">
            {sections.map((s, i) => {
              const tiny = s.content.length < 200;
              return (
                <details
                  key={s.id}
                  open={i === 0}
                  className="group rounded-xl border border-zinc-800 bg-zinc-900/40 transition open:bg-zinc-900/70"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-4 py-3 text-sm hover:bg-zinc-800/50 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="text-xs text-zinc-600 transition group-open:rotate-90">
                        ▶
                      </span>
                      <span className="w-6 shrink-0 text-xs tabular-nums text-zinc-600">
                        {s.order}
                      </span>
                      <span className="truncate font-medium text-zinc-100">{s.heading}</span>
                    </span>
                    <span
                      className={`shrink-0 text-xs tabular-nums ${
                        tiny ? "text-amber-400" : "text-zinc-500"
                      }`}
                    >
                      {s.content.length.toLocaleString()} chars{tiny ? " · tiny" : ""}
                    </span>
                  </summary>
                  <div className="whitespace-pre-wrap border-t border-zinc-800 px-5 py-4 text-[15px] leading-7 text-zinc-300">
                    {s.content}
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
