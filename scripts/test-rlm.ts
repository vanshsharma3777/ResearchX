import { Budget } from "../lib/rlm/budget";

let failures = 0;

function check(label: string, ok: boolean) {
  console.log(`${ok ? "OK     " : "PROBLEM"} ${label}`);
  if (!ok) failures++;
}

// 1. steps
{
  const b = new Budget({ maxSteps: 2 });
  check("fresh budget is not exceeded", b.exceeded() === null);
  b.addStep();
  check("1 of 2 steps: not exceeded", b.exceeded() === null);
  b.addStep();
  const r = b.exceeded();
  check(`2 of 2 steps: exceeded (${r})`, typeof r === "string");
  check("remainingSteps is 0", b.remainingSteps() === 0);
}

// 2. tokens
{
  const b = new Budget({ maxTokens: 100 });
  b.addTokens({ inputTokens: 60, outputTokens: 30 });
  check("90 of 100 tokens: not exceeded", b.exceeded() === null);
  b.addTokens({ inputTokens: 10 });
  check(`100 of 100 tokens: exceeded (${b.exceeded()})`, typeof b.exceeded() === "string");
  b.addTokens(undefined);
  check("addTokens(undefined) does not break", b.tokens === 100);
}

// 3. sub-calls
{
  const b = new Budget({ maxSubCalls: 3 });
  b.addSubCalls(2);
  check("canSubCall(2) is false with 1 left", b.canSubCall(2) === false);
  check("canSubCall(1) is true with 1 left", b.canSubCall(1) === true);
  check("remainingSubCalls is 1", b.remainingSubCalls() === 1);
  b.addSubCalls(1);
  check(`3 of 3 sub-calls: exceeded (${b.exceeded()})`, typeof b.exceeded() === "string");
}

// 4. time
{
  const b = new Budget({ maxMs: 50 });
  check("time: not exceeded at start", b.exceeded() === null);
  await new Promise((r) => setTimeout(r, 80));
  check(`time: exceeded after 80ms (${b.exceeded()})`, typeof b.exceeded() === "string");
}

// 5. defaults and snapshot
{
  const b = new Budget();
  check("defaults: not exceeded", b.exceeded() === null);
  const s = b.snapshot();
  check("snapshot has limits and counters", s.limits.maxSteps === 25 && s.steps === 0);
}

console.log(failures === 0 ? "\nAll checks passed" : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
