import { lazy, memo, Suspense, useEffect, useState } from "react";
import { Box, IconButton, Skeleton, Tooltip, Typography } from "@mui/material";
import CenterFocusStrongRoundedIcon from "@mui/icons-material/CenterFocusStrongRounded";
import RouteRoundedIcon from "@mui/icons-material/RouteRounded";
import { useMovementTrail } from "./useMovementTrail";

// Leaflet is only downloaded when an admin opens a trip that is in progress.
const MovementTrailMap = lazy(() => import("./MovementTrailMap"));

const MAP_HEIGHT = 260;

const UpdatedAgo = memo(function UpdatedAgo({ at }: { at: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!at) return null;
  const secs = Math.max(0, Math.round((now - at) / 1000));
  return <>Updated {secs < 5 ? "just now" : secs < 60 ? `${secs}s ago` : `${Math.floor(secs / 60)}m ago`}</>;
});

const MapPlaceholder = ({ children }: { children?: React.ReactNode }) => (
  <Box
    sx={{
      height: MAP_HEIGHT,
      borderRadius: "10px",
      border: "1px dashed rgba(255,255,255,0.12)",
      backgroundColor: "rgba(255,255,255,0.02)",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 1,
      textAlign: "center",
      px: 3,
    }}
  >
    {children}
  </Box>
);

interface LiveTrailSectionProps {
  rideId: string;
  onRideEnded?: () => void;
}

/** "Live route" card for a ride in progress: the driver's GPS trail, refreshed every 10 seconds. */
function LiveTrailSection({ rideId, onRideEnded }: LiveTrailSectionProps) {
  const { points, phase, updatedAt, error, willRetry } = useMovementTrail(rideId, true, onRideEnded);
  const [recenterKey, setRecenterKey] = useState(0);
  const live = phase === "live";

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: "rgba(255,255,255,0.7)" }}>Live Route</Typography>
          {live && (
            <Box
              aria-label="Live"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.5,
                px: 0.75,
                py: 0.15,
                borderRadius: "999px",
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: "0.04em",
                color: "#34D399",
                backgroundColor: "rgba(52,211,153,0.1)",
                border: "1px solid rgba(52,211,153,0.25)",
              }}
            >
              <Box
                component="span"
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  backgroundColor: "#34D399",
                  animation: "trailPulse 1.6s ease-in-out infinite",
                  "@keyframes trailPulse": { "0%,100%": { opacity: 1 }, "50%": { opacity: 0.3 } },
                  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                }}
              />
              LIVE
            </Box>
          )}
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          {live && (
            <Typography sx={{ fontSize: 11.5, color: "var(--text-secondary)" }} aria-live="polite">
              {points.length} point{points.length === 1 ? "" : "s"} · <UpdatedAgo at={updatedAt} />
            </Typography>
          )}
          {live && points.length > 0 && (
            <Tooltip title="Recenter on the trail">
              <IconButton
                size="small"
                onClick={() => setRecenterKey((k) => k + 1)}
                aria-label="Recenter map on the trail"
                sx={{ color: "var(--text-secondary)", "&:hover": { color: "var(--accent-gold)" } }}
              >
                <CenterFocusStrongRoundedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      </Box>

      {phase === "loading" ? (
        <Skeleton variant="rounded" height={MAP_HEIGHT} sx={{ bgcolor: "rgba(255,255,255,0.05)", borderRadius: "10px" }} />
      ) : phase === "ended" ? (
        <MapPlaceholder>
          <RouteRoundedIcon sx={{ color: "var(--text-secondary)" }} />
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>This trip is no longer in progress</Typography>
          <Typography sx={{ fontSize: 12, color: "var(--text-secondary)" }}>
            The live trail is cleared once a trip is completed or cancelled.
          </Typography>
        </MapPlaceholder>
      ) : phase === "error" ? (
        <MapPlaceholder>
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: "#F87171" }}>{error}</Typography>
          {willRetry && (
            <Typography sx={{ fontSize: 12, color: "var(--text-secondary)" }}>Retrying automatically…</Typography>
          )}
        </MapPlaceholder>
      ) : points.length === 0 ? (
        <MapPlaceholder>
          <RouteRoundedIcon sx={{ color: "var(--text-secondary)" }} />
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Waiting for the driver's location</Typography>
          <Typography sx={{ fontSize: 12, color: "var(--text-secondary)" }}>
            The route appears here as soon as the driver's app sends its first location.
          </Typography>
        </MapPlaceholder>
      ) : (
        <Box sx={{ position: "relative" }}>
          <Suspense
            fallback={
              <Skeleton variant="rounded" height={MAP_HEIGHT} sx={{ bgcolor: "rgba(255,255,255,0.05)", borderRadius: "10px" }} />
            }
          >
            <MovementTrailMap points={points} recenterKey={recenterKey} height={MAP_HEIGHT} />
          </Suspense>
          {error && (
            <Typography
              sx={{
                position: "absolute",
                left: 8,
                bottom: 8,
                zIndex: 2,
                fontSize: 11,
                px: 1,
                py: 0.25,
                borderRadius: "6px",
                color: "#FCA5A5",
                backgroundColor: "rgba(0,0,0,0.65)",
              }}
            >
              {error} Showing the last known route.
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
}

export default memo(LiveTrailSection);
