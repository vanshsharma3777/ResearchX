import { retryWithDelay } from "@/helper/retryWithDelay";
import { generateText, Output } from "ai";
import modelFor from "../llm/client";
import {Plan, PlanSchema} from "./schema"
import { promptToPass } from "./prompt";


const SYSTEM = promptToPass

function clean(list: string[]): string[] {
  return [...new Set(list.map((q) => q.trim()).filter(Boolean))];
}

export async function makePlan(question: string): Promise<Plan> {
  const q = question.trim();
  if (!q) throw new Error("makePlan needs a non-empty question");

  const { output, usage } = await retryWithDelay(() =>
    generateText({
      model: modelFor("strong"),
      output: Output.object({ schema: PlanSchema }),
      system: SYSTEM,
      prompt: `User question: ${q}`,
    })
  );

  console.log(`[planner] tokens in=${usage.inputTokens} out=${usage.outputTokens}`);

  const paperQueries = clean(output.paperQueries);
  const wikiQueries = clean(output.wikiQueries);

  return {
    subQuestions: clean(output.subQuestions),
    paperQueries: paperQueries.length ? paperQueries : [q],
    wikiQueries: wikiQueries.length ? wikiQueries : [q],
  };
}

export function toRetrieveQueries(plan: Plan) {
  return { paper: plan.paperQueries, wiki: plan.wikiQueries };
}
