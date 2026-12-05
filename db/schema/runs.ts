import {
  pgTable, serial, text, integer, timestamp, jsonb, uuid,
  index, primaryKey,
} from "drizzle-orm/pg-core";
import { documents } from "./library";

export const researchRuns = pgTable("research_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  question: text("question").notNull(),
  status: text("status", {
    enum: ["queued", "planning", "retrieving", "ingesting", "reading", "writing", "verifying", "done", "failed"],
  })
    .notNull()
    .default("queued"),
  plan: jsonb("plan"),
  config: jsonb("config"),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const runDocuments = pgTable(
  "run_documents",
  {
    runId: uuid("run_id")
      .notNull()
      .references(() => researchRuns.id, { onDelete: "cascade" }),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.runId, t.documentId] })]
);

export const runNotes = pgTable(
  "run_notes",
  {
    id: serial("id").primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => researchRuns.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    text: text("text").notNull(),
    sourceRefs: jsonb("source_refs").$type<{ documentId: number; heading?: string }[]>(),
  },
  (t) => [index("notes_run_idx").on(t.runId)]
);

export const runEvents = pgTable(
  "run_events",
  {
    id: serial("id").primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => researchRuns.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    payload: jsonb("payload"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("events_run_idx").on(t.runId)]
);

export const reports = pgTable("reports", {
  runId: uuid("run_id")
    .primaryKey()
    .references(() => researchRuns.id, { onDelete: "cascade" }),
  markdown: text("markdown").notNull(),
  claims: jsonb("claims"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
