import z from "zod"

export const PlanSchema = z.object({
  subQuestions: z.array(z.string()).min(1).max(8).describe("Specific sub-questions that together fully answer the user's question, e.g. origin, evolution over time, comparisons, applications, limitations."),

  paperQueries: z.array(z.string()).min(1).max(10).describe('arXiv search strings. Use ti:"exact title" for well-known papers, plain keywords otherwise. Cover every sub-question.'),

  wikiQueries: z.array(z.string()).min(1).max(8).describe("Wikipedia article titles you expect to exist, like 'Transformer (deep learning)'. Short noun phrases, never sentences. Wikipedia search is fuzzy, so close guesses are fine."),
})

export type Plan = z.infer<typeof PlanSchema>
