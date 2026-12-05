import { z } from "zod";

export const SOURCE_TYPES = ["paper", "wiki", "web"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const SourceResultSchema = z.object({
  sourceType: z.enum(SOURCE_TYPES),
  externalId: z.string().min(1),
  title: z.string().min(1),
  url: z.string().url(),
  summary: z.string().min(1),
  year: z.number().int().optional(),
  authors: z.array(z.string()).optional(),
});

export type SourceResult = z.infer<typeof SourceResultSchema>;

export interface SourceAdapter {
  name: string
  sourceType : SourceType
  search(query: string, limit: number): Promise<SourceResult[]>;
}
