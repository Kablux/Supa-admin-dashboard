import { useCallback, useEffect, useRef, useState } from "react";
import { BulkProgress, BulkResult, RunBulkOptions, runBulk } from "./runBulk";

export type BulkPhase = "idle" | "running" | "done";
const EMPTY_PROGRESS: BulkProgress = { total: 0, done: 0, succeeded: 0, failed: 0 };

/* React state around `runBulk`: phase, live progress, final result, cancel.*/
export function useBulkAction<T>(
  runOne: (item: T) => Promise<unknown>,
  options: Omit<RunBulkOptions, "signal" | "onProgress"> = {},
) {
  const [phase, setPhase] = useState<BulkPhase>("idle");
  const [progress, setProgress] = useState<BulkProgress>(EMPTY_PROGRESS);
  const [result, setResult] = useState<BulkResult<T> | null>(null);

  const runOneRef = useRef(runOne);
  runOneRef.current = runOne;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const abortRef = useRef<AbortController | null>(null);
  const frameRef = useRef<number | null>(null);
  const pendingProgress = useRef<BulkProgress | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abortRef.current?.abort(); 
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  const flushProgress = useCallback(() => {
    frameRef.current = null;
    if (mounted.current && pendingProgress.current) setProgress(pendingProgress.current);
  }, []);

  const run = useCallback(
    async (items: readonly T[]): Promise<BulkResult<T>> => {
      const controller = new AbortController();
      abortRef.current = controller;
      setResult(null);
      setProgress({ ...EMPTY_PROGRESS, total: items.length });
      setPhase("running");

      const outcome = await runBulk(items, (item) => runOneRef.current(item), {
        ...optionsRef.current,
        signal: controller.signal,
        onProgress: (p) => {
          pendingProgress.current = p;
          if (frameRef.current === null) frameRef.current = requestAnimationFrame(flushProgress);
        },
      });

      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      abortRef.current = null;
      if (mounted.current) {
        setProgress({
          total: items.length,
          done: outcome.succeeded.length + outcome.failed.length,
          succeeded: outcome.succeeded.length,
          failed: outcome.failed.length,
        });
        setResult(outcome);
        setPhase("done");
      }
      return outcome;
    },
    [flushProgress],
  );

  /** Stops starting new items; requests already in flight finish and are counted. */
  const cancel = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    setPhase("idle");
    setProgress(EMPTY_PROGRESS);
    setResult(null);
  }, []);

  return { phase, progress, result, run, cancel, reset };
}
