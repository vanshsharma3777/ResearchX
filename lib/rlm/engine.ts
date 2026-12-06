import { generateText, hasToolCall, stepCountIs } from "ai";
import { asc, eq } from "drizzle-orm";
import { db } from "../../db";
import { runEvents, runNotes } from "../../db/schema";
import { Budget, type BudgetLimits } from "./budget";
import { createTools } from "./tools";
import { ROOT_SYSTEM, buildRootPrompt, wrapUpMessage } from "./prompts";
import modelFor from "../llm/client";

export interface RlmInput {
  runId: string;
  question: string;
  subQuestions: string[];
  docIds: number[];
  limits?: Partial<BudgetLimits>;
}

export interface RlmNote {
  key: string;
  text: string;
  sourceRefs: { documentId: number; heading?: string }[] | null;
}

export interface RlmResult {
  notes: RlmNote[];
  stopReason: "finished" | "budget" | "step-limit" | "error";
  detail?: string;
  stats: ReturnType<Budget["snapshot"]>;
}

const WRAP_UP_AT = 3;

async function logEvent(runId: string, type: string, payload: unknown) {
  try {
    await db.insert(runEvents).values({ runId, type, payload: payload as any });
  } catch (err) {
    console.error("[rlm] logEvent failed:", err instanceof Error ? err.message : err);
  }
}

function preview(value: unknown, max = 600): unknown {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s && s.length > max ? s.slice(0, max) + `... [${s.length} chars]` : s;
}

export async function runRlm(input: RlmInput): Promise<RlmResult> {
  const { runId, question, subQuestions, docIds } = input;
  const budget = new Budget(input.limits);
  const tools = createTools({ runId, docIds, budget });

  let stopReason: RlmResult["stopReason"] = "step-limit";
  let detail: string | undefined;

  await logEvent(runId, "rlm_start", {
    docs: docIds.length,
    subQuestions: subQuestions.length,
    limits: budget.limits,
  });

  try {
    await generateText({
      model: modelFor("strong"),
      system: ROOT_SYSTEM,
      prompt: buildRootPrompt(question, subQuestions),
      tools,
      stopWhen: [hasToolCall("finish"), stepCountIs(budget.limits.maxSteps)],
      abortSignal: AbortSignal.timeout(budget.limits.maxMs),

      prepareStep: async ({ messages }) => {
        const reason = budget.exceeded();
        if (reason) {
          stopReason = "budget";
          detail = reason;
          await logEvent(runId, "budget", { reason, ...budget.snapshot() });
          return { activeTools: ["finish", "saveNote"] as any };
        }

        const left = budget.remainingSteps();
        if (left <= WRAP_UP_AT) {
          return {
            messages: [...messages, { role: "user" as const, content: wrapUpMessage(left) }],
          };
        }
        return {};
      },

      onStepFinish: async (step) => {
        budget.addStep();
        budget.addTokens(step.usage);

        await logEvent(runId, "step", {
          n: budget.steps,
          text: step.text ? preview(step.text, 400) : undefined,
          calls: step.toolCalls.map((c) => ({ tool: c.toolName, input: c.input })),
          results: step.toolResults.map((r) => ({
            tool: r.toolName,
            output: preview(r.output),
          })),
          tokens: budget.tokens,
        });

        if (step.toolCalls.some((c) => c.toolName === "finish")) stopReason = "finished";
      },
    });
  } catch (err) {
    stopReason = "error";
    detail = err instanceof Error ? err.message : String(err);
    console.error("[rlm] loop failed:", detail);
    await logEvent(runId, "error", { where: "rlm", message: detail });
  }

  const notes = await db
    .select({ key: runNotes.key, text: runNotes.text, sourceRefs: runNotes.sourceRefs })
    .from(runNotes)
    .where(eq(runNotes.runId, runId))
    .orderBy(asc(runNotes.id));

  const stats = budget.snapshot();
  await logEvent(runId, "rlm_end", { stopReason, detail, notes: notes.length, ...stats });

  return { notes, stopReason, detail, stats };
}
