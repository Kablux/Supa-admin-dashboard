import { useEffect, useMemo, useState } from "react";

/**
 * Human place names for H3 cells, via OpenStreetMap's free Nominatim reverse
 * geocoder (the same service the dashboard map search uses).
 *
 * Nominatim's usage policy allows at most 1 request per second and asks
 * clients to cache results. An H3 cell id always covers the same patch of
 * ground, so a cell's name is cached in localStorage forever and each cell is
 * looked up at most once per browser. Only the few hotspot cells are looked up,
 * one at a time, never the whole map.
 */

const CACHE_KEY = "kx-h3-cell-names-v1";
const REQUEST_GAP_MS = 1100;

type NameCache = Record<string, string>;

const readCache = (): NameCache => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}") as NameCache;
  } catch {
    return {};
  }
};

const writeCache = (cache: NameCache) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Storage full or blocked: names are still shown for this session.
  }
};

interface NominatimAddress {
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  residential?: string;
  hamlet?: string;
  village?: string;
  road?: string;
  city_district?: string;
  town?: string;
  city?: string;
  county?: string;
  state?: string;
}

/**  local area name, plus the city when it adds something. */
const labelFrom = (res: { name?: string; address?: NominatimAddress }): string => {
  const a = res.address || {};
  const local = a.neighbourhood || a.suburb || a.quarter || a.residential || a.hamlet || a.village || a.road;
  const area = a.city_district || a.town || a.city || a.county || a.state;
  if (local && area && local !== area) return `${local}, ${area}`;
  return local || area || res.name || "";
};

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    });
  });

export interface NamedPoint {
  id: string;
  lat: number;
  lng: number;
}

/** Returns { [cellId]: name }. Missing ids are still loading or have no name. */
export function useCellNames(points: NamedPoint[]) {
  const [names, setNames] = useState<NameCache>(() => readCache());

  // Only re-run when the set of cells changes, not on every render.
  const key = useMemo(() => points.map((p) => p.id).join(","), [points]);

  useEffect(() => {
    const cache = readCache();
    const pending = points.filter((p) => !(p.id in cache));
    if (!pending.length) return;

    const controller = new AbortController();
    (async () => {
      for (let i = 0; i < pending.length; i++) {
        if (controller.signal.aborted) return;
        if (i > 0) await sleep(REQUEST_GAP_MS, controller.signal);
        if (controller.signal.aborted) return;

        const p = pending[i];
        try {
          const url =
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1` +
            `&accept-language=en&lat=${p.lat}&lon=${p.lng}`;
          const res = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
          if (!res.ok) continue; // don't cache failures; retry next time
          const label = labelFrom(await res.json());
          const next = { ...readCache(), [p.id]: label };
          writeCache(next);
          setNames((prev) => ({ ...prev, [p.id]: label }));
        } catch {
          if (controller.signal.aborted) return;
        }
      }
    })();

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return names;
}
