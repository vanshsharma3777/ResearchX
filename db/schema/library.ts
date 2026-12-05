import {
  pgTable, serial, text, integer, timestamp, jsonb,
  index, unique, primaryKey,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const documents = pgTable(
  "documents",
  {
    id: serial("id").primaryKey(),
    sourceType: text("source_type", { enum: ["paper", "wiki", "web"] }).notNull(),
    externalId: text("external_id").notNull(),
    title: text("title").notNull(),
    url: text("url"),
    year: integer("year"),
    authors: jsonb("authors").$type<string[]>(),
    summary: text("summary"),
    fullTextStatus: text("full_text_status", { enum: ["none", "done", "failed"] }).notNull().default("none"),
    fullTextSource: text("full_text_source"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("documents_source_external_uq").on(t.sourceType, t.externalId)]
);

export const documentSections = pgTable(
  "document_sections",
  {
    id: serial("id").primaryKey(),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    heading: text("heading").notNull(),
    order: integer("order").notNull(),
    content: text("content").notNull(),
  },
  (t) => [
    index("sections_doc_idx").on(t.documentId),
    index("sections_fts_idx").using("gin", sql`to_tsvector('english', ${t.content})`),
  ]
);

export const citations = pgTable(
  "citations",
  {
    citingDocId: integer("citing_doc_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    citedDocId: integer("cited_doc_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.citingDocId, t.citedDocId] })]
);
