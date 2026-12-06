
export async function retryWithDelay<T>(fn: () => Promise<T>, tries = 5): Promise<T> {
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isQuota = /quota|rate limit|429|retry in/i.test(msg);
      const permanent =
        !isQuota && /no longer available|not found|API key|invalid|400|403/i.test(msg);

      if (permanent || i === tries - 1) {
        console.error("[retryWithDelay] giving up:", msg);
        throw new Error(`LLM call failed after ${i + 1} attempt(s): ${msg}`);
      }

      const m = msg.match(/retry in ([\d.]+)s/i);
      const ms = m
        ? Math.ceil(Number(m[1]) * 1000) + 500
        : 1000 * 2 ** i + Math.random() * 300;

      console.warn(`[retryWithDelay] attempt ${i + 1} failed, waiting ${Math.round(ms)}ms`);
      await new Promise((r) => setTimeout(r, ms));
    }
  }
  throw new Error("unreachable");
}

const lanes = new Map<string, { chain: Promise<unknown>; last: number }>();
const MIN_GAP_MS = Number(process.env.LLM_MIN_GAP_MS ?? 5000);

export function paced<T>(key: string, fn: () => PromiseLike<T>): Promise<T> {
  const lane = lanes.get(key) ?? { chain: Promise.resolve(), last: 0 };
  lanes.set(key, lane);
  const run = lane.chain.then(async () => {
    const wait = lane.last + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lane.last = Date.now();
    return await fn();
  });
  lane.chain = run.catch(() => {});
  return run;
}
