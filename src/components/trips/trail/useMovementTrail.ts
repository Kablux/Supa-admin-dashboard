import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { getRideMovementTrail } from "../../../api/xhr";
import { TrailPoint } from "../../../types/common.types";

/** Ride statuses that have a live trail. After completion or cancellation the backend clears it. */
export const TRAIL_STATUSES: ReadonlySet<string> = new Set(["driver_on_way", "arrived", "started"]);

const POLL_MS = 10_000;

export type TrailPhase = "loading" | "live" | "ended" | "error";

export interface MovementTrail {
  points: TrailPoint[];
  phase: TrailPhase;
  updatedAt: number | null;
  error: string | null;
  willRetry: boolean;
}

const INITIAL: MovementTrail = { points: [], phase: "loading", updatedAt: null, error: null, willRetry: true };


const sameTrail = (a: TrailPoint[], b: TrailPoint[]) =>
  a.length === b.length && a[a.length - 1]?.recorded_at === b[b.length - 1]?.recorded_at;

/** Coerce coordinates to numbers and drop unusable points. */
const cleanPoints = (points: TrailPoint[] | undefined): TrailPoint[] =>
  (points ?? [])
    .map((p) => ({ ...p, lat: Number(p.lat), lng: Number(p.lng) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && !(p.lat === 0 && p.lng === 0));

/**
 * Polls a ride's movement trail while `enabled`.
 * - Aborts the request in flight when the modal closes or the ride changes.
 */
export function useMovementTrail(rideId: string | null, enabled: boolean, onEnded?: () => void): MovementTrail {
  const [trail, setTrail] = useState<MovementTrail>(INITIAL);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  useEffect(() => {
    if (!rideId || !enabled) return;

    setTrail(INITIAL);
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;
    let inFlight = false;

    const schedule = () => {
      if (stopped || document.hidden) return;
      timer = setTimeout(poll, POLL_MS);
    };

    const poll = async () => {
      timer = null;
      controller = new AbortController();
      inFlight = true;
      try {
        const data = await getRideMovementTrail(rideId, controller.signal).finally(() => {
          inFlight = false;
        });
        if (stopped) return;
        const points = cleanPoints(data.points);
        setTrail((prev) => ({
          points: sameTrail(prev.points, points) ? prev.points : points,
          phase: "live",
          updatedAt: Date.now(),
          error: null,
          willRetry: true,
        }));
        schedule();
      } catch (err) {
        if (stopped || axios.isCancel(err)) return;
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (status === 400 || status === 404) {
          stopped = true;
          setTrail((prev) => ({ ...prev, phase: "ended", error: null, willRetry: false }));
          onEndedRef.current?.();
          return;
        }
        const message =
          status === 403 ? "You don't have access to this ride's trail." : "Couldn't load the driver's trail.";
        // Keep the last points on screen ).
        const willRetry = status !== 403;
        setTrail((prev) => ({ ...prev, phase: prev.points.length ? "live" : "error", error: message, willRetry }));
        if (willRetry) schedule();
      }
    };

    const onVisibility = () => {
      if (stopped || document.hidden || timer || inFlight) return;
      poll();
    };

    poll();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [rideId, enabled]);

  return trail;
}
