/* Runs one async action per item with a concurrency limit, the client-side stand-in for a bulk endpoint.
 */

export interface BulkFailure<T> {
  item: T;
  error: string;
}

export interface BulkResult<T> {
  succeeded: T[];
  failed: BulkFailure<T>[];
  cancelled: T[];
}

export interface BulkProgress {
  total: number;
  done: number;
  succeeded: number;
  failed: number;
}

export interface RunBulkOptions {
  /** Parallel requests. Small on purpose: fast enough, without tripping rate limits. */
  concurrency?: number;
  signal?: AbortSignal;
  stopOnError?: boolean;
  onProgress?: (progress: BulkProgress) => void;
}


export const errorMessage = (err: unknown, fallback = "Request failed"): string => {
  const e = err as any;
  const data = e?.response?.data;
  const fromBody =
    (typeof data === "string" && data) ||
    data?.error ||
    data?.detail ||
    data?.message ||
    (data?.errors && Object.values(data.errors).flat().join(" "));
  return String(fromBody || e?.message || fallback);
};


export class BulkItemError extends Error {}

export async function runBulk<T>(
  items: readonly T[],
  runOne: (item: T) => Promise<unknown>,
  { concurrency = 4, signal, stopOnError = false, onProgress }: RunBulkOptions = {},
): Promise<BulkResult<T>> {
  const result: BulkResult<T> = { succeeded: [], failed: [], cancelled: [] };
  const progress: BulkProgress = { total: items.length, done: 0, succeeded: 0, failed: 0 };
  let cursor = 0;
  let halted = false;

  const shouldStop = () => halted || signal?.aborted === true;

  const lane = async () => {
    while (cursor < items.length && !shouldStop()) {
      const item = items[cursor++];
      try {
        await runOne(item);
        result.succeeded.push(item);
        progress.succeeded += 1;
      } catch (err) {
        result.failed.push({ item, error: errorMessage(err) });
        progress.failed += 1;
        if (stopOnError) halted = true;
      }
      progress.done += 1;
      onProgress?.({ ...progress });
    }
  };

  const lanes = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: lanes }, lane));

  result.cancelled = items.slice(cursor) as T[];
  return result;
}
