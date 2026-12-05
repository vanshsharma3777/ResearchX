import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";

export const llmCache = pgTable("llm_cache", {
  hash: text("hash").primaryKey(),
  model: text("model").notNull(),
  response: jsonb("response").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
