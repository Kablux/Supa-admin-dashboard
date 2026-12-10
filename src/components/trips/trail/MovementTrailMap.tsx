import { memo, useEffect, useMemo, useRef } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { TrailPoint } from "../../../api/xhr";
import { driverMarkerIcon } from "../../dashboard/map/driverIcon";

const LAGOS: [number, number] = [6.5244, 3.3792];
const TRAIL_COLOR = "#FEB914";

const timeLabel = (iso: string) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

/**
 * Frames the trail once when it first arrives, then follows the driver only while
 * the admin hasn't moved the map themselves. `recenterKey` bumps force a re-frame.
 */
function TrailViewport({ positions, recenterKey }: { positions: [number, number][]; recenterKey: number }) {
  const map = useMap();
  const framed = useRef(false);
  const userMoved = useRef(false);

  // The dialog animates open; let Leaflet measure its container once it has settled.
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 250);
    const markMoved = () => {
      userMoved.current = true;
    };
    map.on("dragstart zoomstart", markMoved);
    return () => {
      clearTimeout(t);
      map.off("dragstart zoomstart", markMoved);
    };
  }, [map]);

  useEffect(() => {
    if (!positions.length) return;
    if (!framed.current) {
      framed.current = true;
      if (positions.length === 1) map.setView(positions[0], 16, { animate: false });
      else map.fitBounds(L.latLngBounds(positions), { padding: [28, 28], maxZoom: 17, animate: false });
      userMoved.current = false; // the programmatic zoom above fires zoomstart
      return;
    }
    if (!userMoved.current) map.panTo(positions[positions.length - 1], { animate: true });
  }, [positions, map]);

  // "Recenter" button: frame the whole trail again and resume following.
  useEffect(() => {
    if (!recenterKey || !positions.length) return;
    if (positions.length === 1) map.setView(positions[0], 16);
    else map.fitBounds(L.latLngBounds(positions), { padding: [28, 28], maxZoom: 17 });
    userMoved.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterKey]);

  return null;
}

interface MovementTrailMapProps {
  points: TrailPoint[];
  recenterKey: number;
  height?: number;
}

/** Driver's route so far: start point, the path, and the driver's latest position. */
function MovementTrailMap({ points, recenterKey, height = 260 }: MovementTrailMapProps) {
  // Only recomputed when the hook hands over a new points array (i.e. the trail actually grew).
  const positions = useMemo(() => points.map((p) => [p.lat, p.lng] as [number, number]), [points]);
  const start = points[0];
  const latest = points[points.length - 1];

  return (
    <MapContainer
      center={positions[positions.length - 1] ?? LAGOS}
      zoom={14}
      style={{ height, width: "100%", borderRadius: 10, zIndex: 1 }}
      scrollWheelZoom={false}
      attributionControl={false}
      preferCanvas
    >
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <TrailViewport positions={positions} recenterKey={recenterKey} />

      {positions.length > 1 && (
        <>
          {/* Soft halo under the line so it reads on light and dark tiles */}
          <Polyline positions={positions} pathOptions={{ color: "#000", weight: 7, opacity: 0.25 }} smoothFactor={1.5} />
          <Polyline positions={positions} pathOptions={{ color: TRAIL_COLOR, weight: 4, opacity: 0.95 }} smoothFactor={1.5} />
        </>
      )}

      {start && positions.length > 1 && (
        <CircleMarker
          center={[start.lat, start.lng]}
          radius={6}
          pathOptions={{ color: "#0B0F17", weight: 2, fillColor: "#34D399", fillOpacity: 1 }}
        >
          <Tooltip direction="top" offset={[0, -6]}>
            Trail start · {timeLabel(start.recorded_at)}
          </Tooltip>
        </CircleMarker>
      )}

      {latest && (
        <Marker position={[latest.lat, latest.lng]} icon={driverMarkerIcon}>
          <Tooltip direction="top" offset={[0, -14]}>
            Driver · {timeLabel(latest.recorded_at)}
          </Tooltip>
        </Marker>
      )}
    </MapContainer>
  );
}

export default memo(MovementTrailMap);
