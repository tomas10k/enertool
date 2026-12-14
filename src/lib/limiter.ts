/**
 * Runs tasks with at most `concurrency` in flight and at most `perSecond`
 * starts per second. Results keep input order; a failing task yields its error.
 */
export async function mapLimited<T, R>(
  items: T[],
  task: (item: T, index: number) => Promise<R>,
  opts: { concurrency: number; perSecond?: number },
): Promise<Array<{ ok: true; value: R } | { ok: false; error: unknown }>> {
  const results: Array<{ ok: true; value: R } | { ok: false; error: unknown }> = new Array(items.length);
  const gap = opts.perSecond ? 1000 / opts.perSecond : 0;
  let next = 0;
  let lastStart = 0;

  async function worker() {
    while (next < items.length) {
      const i = next++;
      if (gap) {
        const wait = lastStart + gap - Date.now();
        lastStart = Math.max(Date.now(), lastStart + gap);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      }
      try {
        results[i] = { ok: true, value: await task(items[i]!, i) };
      } catch (error) {
        results[i] = { ok: false, error };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(opts.concurrency, items.length) }, worker));
  return results;
}
