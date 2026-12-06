export async function retryWithDelay<T>(fn: () => Promise<T>, tries = 3): Promise<T> {

  for (let i = 0; i < tries; i++){
    try {
      return await fn();
    } catch (err : any) {
      if (i === tries - 1) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`LLM call failed after ${tries} attempts: ${msg}`);
      }
      const ms = 1000 * 2 ** i + Math.random() * 300;
      await new Promise((r) => setTimeout(r, ms));
    }
  }
    throw new Error("unreachable");
}
