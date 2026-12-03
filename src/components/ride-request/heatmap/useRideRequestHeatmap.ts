import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { getRideRequestHeatmap } from "../../../api/xhr";
import type { RideRequestHeatmapParams, RideRequestHeatmapResponse } from "../../../types/common.types";


export function useRideRequestHeatmap(params: RideRequestHeatmapParams) {
  const [data, setData] = useState<RideRequestHeatmapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const paramsKey = useMemo(() => JSON.stringify(params), [params]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getRideRequestHeatmap(JSON.parse(paramsKey), controller.signal)
      .then((res) => setData(res))
      .catch((err) => {
        if (axios.isCancel(err) || controller.signal.aborted) return;
        const body = err?.response?.data;
        setError(body?.message || body?.detail || "Couldn't load the heatmap.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [paramsKey, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  return { data, loading, error, reload };
}
