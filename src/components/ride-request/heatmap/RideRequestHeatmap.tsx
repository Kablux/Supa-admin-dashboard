import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Button, ButtonBase, IconButton, Tooltip as MuiTooltip, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import CenterFocusStrongIcon from "@mui/icons-material/CenterFocusStrong";
import RefreshIcon from "@mui/icons-material/Refresh";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import SvgIcon, { type SvgIconProps } from "@mui/material/SvgIcon";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineRounded";
import TravelExploreIcon from "@mui/icons-material/TravelExplore";
import { MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap } from "react-leaflet";
import L, { type LatLngTuple, type Map as LeafletMap, type PathOptions } from "leaflet";
import "leaflet/dist/leaflet.css";
import "./heatmap.css";
import type { HeatmapPointType, RideRequestHeatmapParams } from "../../../types/common.types";
import { useRideRequestHeatmap } from "./useRideRequestHeatmap";
import { useCellNames } from "./useCellNames";
import {
  cellPositions,
  formatCoord,
  formatCount,
  formatShare,
  HeatLayer,
  intensityOf,
  LAYER_STYLES,
  rampColor,
} from "./heatmapScale";

const DEFAULT_CENTER: LatLngTuple = [7.3775, 3.9059];
const DEFAULT_ZOOM = 11;
/** Busiest-areas list page size. Names are looked up only for the page on screen. */
const PAGE_SIZE = 10;
const OUTLINED_TOP = 3;

/**
 * Free OpenStreetMap tiles (same as the dashboard map), darkened in CSS
 * (see .kx-heatmap .leaflet-tile-pane in heatmap.css). No API key needed.
 */
const TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

const LAYER_OPTIONS: { value: HeatmapPointType; label: string; layers: HeatLayer[] }[] = [
  { value: "pickup", label: "Pickups", layers: ["pickup"] },
  { value: "destination", label: "Destinations", layers: ["destination"] },
  { value: "all", label: "Both", layers: ["destination", "pickup"] }, // pickups drawn on top
];

interface MapCell {
  key: string;
  layer: HeatLayer;
  id: string;
  lat: number;
  lng: number;
  count: number;
  positions: [number, number][];
  rank: number; // 1 = busiest in its layer
  style: PathOptions;
}

interface RideRequestHeatmapProps {
  params: Omit<RideRequestHeatmapParams, "point_type">;
  /** Human summary of the active scope, e.g. "Expired · This week". */
  scope: string;
  /** Names of active list filters the heatmap endpoint doesn't support. */
  ignoredFilters?: string[];
}

/* ------------------------------ styling ------------------------------ */

const glass = {
  backgroundColor: "rgba(16, 17, 20, 0.82)",
  backdropFilter: "blur(10px)",
  border: "1px solid rgba(255, 255, 255, 0.08)",
  boxShadow: "0 10px 30px rgba(0, 0, 0, 0.45)",
};

const sectionLabelSx = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: "0.08em",
  textTransform: "uppercase" as const,
  color: "var(--text-secondary)",
};

const Dot = ({ color, size = 8 }: { color: string; size?: number }) => (
  <Box
    component="span"
    sx={{ width: size, height: size, borderRadius: "50%", backgroundColor: color, flexShrink: 0, boxShadow: `0 0 10px ${color}66` }}
  />
);

/** Steering wheel (Material Icons has none): rim, hub and three spokes. */
const SteeringWheelIcon = (props: SvgIconProps) => (
  <SvgIcon {...props} viewBox="0 0 24 24">
    <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 0 1 7.75 6h-3.97a4 4 0 0 0-7.56 0H4.25A8 8 0 0 1 12 4ZM4.06 12h3.98l2.96 2.96v4.98A8.01 8.01 0 0 1 4.06 12Zm8.94 7.94v-4.98L15.96 12h3.98A8.01 8.01 0 0 1 13 19.94ZM12 13.75A1.75 1.75 0 1 1 12 10.25a1.75 1.75 0 0 1 0 3.5Z" />
  </SvgIcon>
);

/* --------------------------- map helpers --------------------------- */

/** Scroll-wheel zoom only after the admin clicks into the map, so the page still scrolls normally. */
function ScrollZoomOnFocus() {
  const map = useMap();
  useEffect(() => {
    const enable = () => map.scrollWheelZoom.enable();
    const disable = () => map.scrollWheelZoom.disable();
    map.on("click", enable);
    map.on("mouseout", disable);
    return () => {
      map.off("click", enable);
      map.off("mouseout", disable);
    };
  }, [map]);
  return null;
}

/** Clicking empty map (not an area) clears the selected area. */
function ClearSelectionOnMapClick({ onClear }: { onClear: () => void }) {
  const map = useMap();
  useEffect(() => {
    map.on("click", onClear);
    return () => {
      map.off("click", onClear);
    };
  }, [map, onClear]);
  return null;
}

/** Location pin in the layer's colour, with a soft pulse at its tip. Cached per colour. */
const pinIcons = new Map<string, L.DivIcon>();
const pinIcon = (accent: string) => {
  let icon = pinIcons.get(accent);
  if (!icon) {
    icon = L.divIcon({
      className: "kx-pin",
      iconSize: [34, 44],
      iconAnchor: [17, 42],
      html: `
        <span class="kx-pin-pulse" style="--kx-pin:${accent}"></span>
        <svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true">
          <path d="M17 1.5C8.4 1.5 1.5 8.3 1.5 16.8c0 11.2 13.2 23.6 14.4 24.7a1.6 1.6 0 0 0 2.2 0C19.3 40.4 32.5 28 32.5 16.8 32.5 8.3 25.6 1.5 17 1.5z"
            fill="${accent}" stroke="#FFFFFF" stroke-width="2" />
          <circle cx="17" cy="16.5" r="6.5" fill="#FFFFFF" />
          <circle cx="17" cy="16.5" r="3" fill="${accent}" />
        </svg>`,
    });
    pinIcons.set(accent, icon);
  }
  return icon;
};

const boundsOf = (cells: MapCell[]) => L.latLngBounds(cells.flatMap((c) => c.positions));

/* ------------------------------ component ------------------------------ */

export default function RideRequestHeatmap({ params, scope, ignoredFilters = [] }: RideRequestHeatmapProps) {
  const [pointType, setPointType] = useState<HeatmapPointType>("all");
  const [map, setMap] = useState<LeafletMap | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const requestParams = useMemo(() => ({ ...params, point_type: pointType }), [params, pointType]);
  const { data, loading, error, reload } = useRideRequestHeatmap(requestParams);

  const activeLayers = LAYER_OPTIONS.find((o) => o.value === pointType)!.layers;

  const summary = data?.summary;
  const layerTotals: Record<HeatLayer, number> = {
    pickup: Number(summary?.pickup_points ?? 0),
    destination: Number(summary?.destination_points ?? 0),
  };

  /** Per-layer peak, used for the colour scale and the legend. */
  const layerMax = useMemo(() => {
    const max = (layer: HeatLayer) => Math.max(0, ...(data?.[layer] ?? []).map((c) => Number(c.count) || 0));
    return { pickup: max("pickup"), destination: max("destination") } as Record<HeatLayer, number>;
  }, [data]);

  const cells = useMemo<MapCell[]>(() => {
    if (!data) return [];
    return activeLayers
      .flatMap((layer) => {
        const { stops } = LAYER_STYLES[layer];
        const sorted = [...(data[layer] ?? [])].sort((a, b) => Number(b.count) - Number(a.count));
        return sorted.map((raw, index): MapCell => {
          const count = Number(raw.count) || 0;
          const t = intensityOf(count, layerMax[layer]);
          const rank = index + 1;
          const top = rank <= OUTLINED_TOP;
          return {
            key: `${layer}:${raw.cell}`,
            layer,
            id: raw.cell,
            lat: Number(raw.lat),
            lng: Number(raw.lng),
            count,
            positions: cellPositions(raw),
            rank,
            style: {
              fillColor: rampColor(stops, t),
              fillOpacity: 0.18 + t * 0.6,
              color: top ? "#FFFFFF" : rampColor(stops, Math.min(1, t + 0.15)),
              opacity: top ? 0.85 : 0.35 + t * 0.4,
              weight: top ? 1.6 : 0.8,
            },
          };
        });
      })
      .filter((c) => c.positions.length >= 3);
    // activeLayers is derived from pointType.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, pointType, layerMax]);

  // Every area ranked busiest first; the side list pages through it.
  const ranked = useMemo(() => [...cells].sort((a, b) => b.count - a.count), [cells]);
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE));
  const pageStart = page * PAGE_SIZE;
  const hotspots = useMemo(() => ranked.slice(pageStart, pageStart + PAGE_SIZE), [ranked, pageStart]);

  // Back to the top of the list when the page changes.
  const listRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [page]);

  // Place names for the areas on the current page only (a cell id is the same place in both layers).
  const names = useCellNames(hotspots);
  const nameOf = (cell: MapCell) => names[cell.id] || null;

  const fitToData = (animate = true) => {
    if (!map) return;
    if (!cells.length) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate });
      return;
    }
    map.fitBounds(boundsOf(cells), { padding: [48, 48], maxZoom: 14, animate });
  };

  // Frame the data whenever a new result arrives or the layer changes.
  useEffect(() => {
    setSelectedKey(null);
    setPage(0);
    fitToData(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, cells]);

  const selectedCell = useMemo(() => cells.find((c) => c.key === selectedKey) ?? null, [cells, selectedKey]);
  const clearSelection = useCallback(() => setSelectedKey(null), []);

  const focusCell = (cell: MapCell) => {
    setSelectedKey(cell.key);
    // Clicking an area on the map opens the list page it's on, so it shows highlighted there.
    const index = ranked.findIndex((c) => c.key === cell.key);
    if (index >= 0) setPage(Math.floor(index / PAGE_SIZE));
    map?.flyToBounds(L.latLngBounds(cell.positions), { padding: [120, 120], maxZoom: 15, duration: 0.8 });
  };

  const hasData = cells.length > 0;
  const firstLoad = loading && !data;

  return (
    <Box
      sx={{
        backgroundColor: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "16px",
        p: { xs: 1, sm: 2 },
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      {/* ── Header ── */}
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0 }}>
          <Box
            sx={{
              width: 40,
              height: 40,
              borderRadius: "12px",
              display: "grid",
              placeItems: "center",
              background: "linear-gradient(135deg, rgba(254,185,20,0.22), rgba(254,185,20,0.06))",
              border: "1px solid rgba(254,185,20,0.25)",
              color: "var(--accent-gold)",
              flexShrink: 0,
            }}
          >
            <SteeringWheelIcon sx={{ fontSize: 20 }} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.2px" }}>Request Heatmap</Typography>
            <Typography sx={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
              Where ride requests start and end · {scope}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          {/* Layer switch */}
          <Box
            role="radiogroup"
            aria-label="Map layer"
            sx={{
              display: "flex",
              p: 0.5,
              gap: 0.5,
              borderRadius: "12px",
              backgroundColor: "rgba(255,255,255,0.03)",
              border: "1px solid var(--border)",
            }}
          >
            {LAYER_OPTIONS.map((option) => {
              const selected = option.value === pointType;
              return (
                <ButtonBase
                  key={option.value}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPointType(option.value)}
                  sx={{
                    height: 32,
                    px: 1.5,
                    gap: 0.9,
                    borderRadius: "9px",
                    fontSize: 13,
                    fontWeight: 600,
                    color: selected ? "var(--text-primary)" : "var(--text-secondary)",
                    backgroundColor: selected ? "rgba(255,255,255,0.08)" : "transparent",
                    boxShadow: selected ? "inset 0 0 0 1px rgba(255,255,255,0.08)" : "none",
                    transition: "background-color .15s, color .15s",
                    "&:hover": { color: "var(--text-primary)" },
                  }}
                >
                  <Box sx={{ display: "flex", gap: 0.4 }}>
                    {option.layers.map((layer) => (
                      <Dot key={layer} color={LAYER_STYLES[layer].accent} size={7} />
                    ))}
                  </Box>
                  {option.label}
                </ButtonBase>
              );
            })}
          </Box>

          <MuiTooltip title="Refresh">
            <span>
              <IconButton
                onClick={reload}
                disabled={loading}
                aria-label="Refresh heatmap"
                sx={{
                  width: 42,
                  height: 42,
                  borderRadius: "12px",
                  border: "1px solid var(--border)",
                  color: "var(--text-primary)",
                  backgroundColor: "rgba(255,255,255,0.03)",
                  "&:hover": { backgroundColor: "rgba(255,255,255,0.07)" },
                }}
              >
                <RefreshIcon
                  className="kx-heat-anim"
                  sx={{ fontSize: 19, animation: loading ? "kx-heat-spin 0.9s linear infinite" : "none" }}
                />
              </IconButton>
            </span>
          </MuiTooltip>
        </Box>
      </Box>

      {ignoredFilters.length > 0 && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            px: 1.5,
            py: 1,
            borderRadius: "10px",
            backgroundColor: "rgba(66,165,245,0.07)",
            border: "1px solid rgba(66,165,245,0.2)",
          }}
        >
          <InfoOutlinedIcon sx={{ fontSize: 16, color: "var(--info)" }} />
          <Typography sx={{ fontSize: 12.5, color: "var(--text-primary)" }}>
            Not applied to the map: {ignoredFilters.join(", ")}. The heatmap uses status, date and the other drawer filters.
          </Typography>
        </Box>
      )}

      {/* ── Map + side panel ── */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) 340px" },
          gap: 2,
        }}
      >
        {/* Map */}
        <Box
          sx={{
            position: "relative",
            height: { xs: 440, md: 600 },
            borderRadius: "14px",
            overflow: "hidden",
            border: "1px solid rgba(255,255,255,0.06)",
            backgroundColor: "#0b0c0e",
          }}
        >
          <MapContainer
            ref={setMap}
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
            zoomControl={false}
            scrollWheelZoom={false}
            preferCanvas
            className="kx-heatmap"
            style={{ height: "100%", width: "100%", zIndex: 1 }}
          >
            <TileLayer url={TILES} maxZoom={19} attribution={TILE_ATTRIBUTION} />
            <ScrollZoomOnFocus />
            <ClearSelectionOnMapClick onClear={clearSelection} />

            {cells.map((cell) => {
              const selected = cell.key === selectedKey;
              const { label, noun, accent } = LAYER_STYLES[cell.layer];
              // Selected area: no fill (the pin marks it), just a faint dashed edge showing its extent.
              // Other areas fade back so the pin and the streets around it stand out.
              const pathStyle: PathOptions = selected
                ? { fillOpacity: 0, color: accent, weight: 1.5, opacity: 0.7, dashArray: "4 6" }
                : selectedCell
                ? { ...cell.style, fillOpacity: (cell.style.fillOpacity ?? 0.4) * 0.35, opacity: (cell.style.opacity ?? 0.6) * 0.45 }
                : cell.style;
              return (
                <Polygon
                  key={cell.key}
                  positions={cell.positions}
                  pathOptions={pathStyle}
                  eventHandlers={{
                    mouseover: (e) => {
                      if (!selected) e.target.setStyle({ color: "#FFFFFF", weight: 2, opacity: 1 });
                    },
                    mouseout: (e) => e.target.setStyle(pathStyle),
                    click: (e) => {
                      L.DomEvent.stopPropagation(e); // don't let the map's click clear it again
                      focusCell(cell);
                    },
                  }}
                >
                  <Tooltip sticky direction="top" offset={[0, -8]} className="kx-heat-tooltip">
                    <div className="kx-tt-layer">
                      <span className="kx-tt-dot" style={{ backgroundColor: accent }} />
                      {label} · #{cell.rank}
                    </div>
                    <div className="kx-tt-count">
                      {formatCount(cell.count)}
                      <span>{cell.count === 1 ? "request" : "requests"}</span>
                    </div>
                    <div className="kx-tt-meta">
                      {formatShare(cell.count, layerTotals[cell.layer])} of {noun}
                    </div>
                    {nameOf(cell) && <div className="kx-tt-name">{nameOf(cell)}</div>}
                    <div className="kx-tt-meta">{formatCoord(cell.lat, cell.lng)}</div>
                  </Tooltip>
                </Polygon>
              );
            })}

            {selectedCell && (
              <Marker
                key={selectedCell.key}
                position={[selectedCell.lat, selectedCell.lng]}
                icon={pinIcon(LAYER_STYLES[selectedCell.layer].accent)}
                zIndexOffset={1000}
                keyboard={false}
                // Let hover/click pass through to the area underneath, so its tooltip still shows.
                interactive={false}
              />
            )}
          </MapContainer>

          {/* Refetch progress */}
          {loading && data && (
            <Box sx={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, zIndex: 1000, overflow: "hidden" }}>
              <Box
                className="kx-heat-anim"
                sx={{
                  width: "40%",
                  height: "100%",
                  background: "linear-gradient(90deg, transparent, var(--accent-gold), transparent)",
                  animation: "kx-heat-progress 1.1s ease-in-out infinite",
                }}
              />
            </Box>
          )}

          {/* Map controls */}
          <Box
            sx={{
              ...glass,
              position: "absolute",
              top: 12,
              right: 12,
              zIndex: 1000,
              borderRadius: "12px",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {[
              { title: "Zoom in", icon: <AddIcon sx={{ fontSize: 18 }} />, onClick: () => map?.zoomIn() },
              { title: "Zoom out", icon: <RemoveIcon sx={{ fontSize: 18 }} />, onClick: () => map?.zoomOut() },
              { title: "Fit to data", icon: <CenterFocusStrongIcon sx={{ fontSize: 17 }} />, onClick: () => fitToData() },
            ].map((control, i) => (
              <MuiTooltip key={control.title} title={control.title} placement="left">
                <IconButton
                  onClick={control.onClick}
                  aria-label={control.title}
                  sx={{
                    width: 36,
                    height: 36,
                    borderRadius: 0,
                    color: "var(--text-primary)",
                    borderTop: i ? "1px solid rgba(255,255,255,0.06)" : "none",
                    "&:hover": { backgroundColor: "rgba(255,255,255,0.08)" },
                  }}
                >
                  {control.icon}
                </IconButton>
              </MuiTooltip>
            ))}
          </Box>

          {/* First load */}
          {firstLoad && (
            <Box sx={{ position: "absolute", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", backgroundColor: "rgba(11,12,14,0.55)" }}>
              <Box sx={{ ...glass, borderRadius: "999px", px: 2, py: 1, display: "flex", alignItems: "center", gap: 1.25 }}>
                <RefreshIcon className="kx-heat-anim" sx={{ fontSize: 16, color: "var(--accent-gold)", animation: "kx-heat-spin 0.9s linear infinite" }} />
                <Typography sx={{ fontSize: 13, fontWeight: 500 }}>Loading heatmap…</Typography>
              </Box>
            </Box>
          )}

          {/* Error */}
          {error && !loading && (
            <Box sx={{ position: "absolute", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", backgroundColor: "rgba(11,12,14,0.6)" }}>
              <Box sx={{ ...glass, borderRadius: "14px", p: 2.5, maxWidth: 320, textAlign: "center" }}>
                <ErrorOutlineIcon sx={{ color: "var(--danger)", fontSize: 28 }} />
                <Typography sx={{ fontSize: 14, fontWeight: 600, mt: 0.5 }}>Heatmap unavailable</Typography>
                <Typography sx={{ fontSize: 12.5, color: "var(--text-secondary)", mt: 0.5, mb: 1.75 }}>{error}</Typography>
                <Button
                  onClick={reload}
                  size="small"
                  sx={{
                    textTransform: "none",
                    fontWeight: 600,
                    borderRadius: "9px",
                    px: 2,
                    color: "#17130A",
                    backgroundColor: "var(--accent-gold)",
                    "&:hover": { backgroundColor: "var(--accent-gold-hover)" },
                  }}
                >
                  Try again
                </Button>
              </Box>
            </Box>
          )}

          {/* Empty */}
          {!loading && !error && data && !hasData && (
            <Box sx={{ position: "absolute", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", pointerEvents: "none" }}>
              <Box sx={{ ...glass, borderRadius: "14px", p: 2.5, maxWidth: 300, textAlign: "center" }}>
                <TravelExploreIcon sx={{ color: "var(--text-secondary)", fontSize: 28 }} />
                <Typography sx={{ fontSize: 14, fontWeight: 600, mt: 0.5 }}>No requests to map</Typography>
                <Typography sx={{ fontSize: 12.5, color: "var(--text-secondary)", mt: 0.5 }}>
                  No ride requests with a location match these filters. Try a wider date range or another status.
                </Typography>
              </Box>
            </Box>
          )}
        </Box>

        {/* Side panel */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
            height: { lg: 600 },
            minHeight: 0,
          }}
        >
          {/* Totals */}
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.25 }}>
            {(["pickup", "destination"] as HeatLayer[]).map((layer) => {
              const shown = activeLayers.includes(layer);
              const style = LAYER_STYLES[layer];
              const cellsCount = Number(layer === "pickup" ? summary?.pickup_cells : summary?.destination_cells) || 0;
              return (
                <ButtonBase
                  key={layer}
                  onClick={() => setPointType(layer)}
                  aria-label={`Show ${style.noun} only`}
                  sx={{
                    display: "block",
                    textAlign: "left",
                    p: 1.5,
                    borderRadius: "12px",
                    border: "1px solid",
                    borderColor: shown ? `${style.accent}40` : "var(--border)",
                    background: shown
                      ? `linear-gradient(160deg, ${style.accent}14, transparent 70%)`
                      : "rgba(255,255,255,0.02)",
                    opacity: shown ? 1 : 0.55,
                    transition: "opacity .15s, border-color .15s",
                    "&:hover": { opacity: 1 },
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                    <Dot color={style.accent} size={7} />
                    <Typography sx={{ ...sectionLabelSx, fontSize: 10.5 }}>{style.label}</Typography>
                  </Box>
                  <Typography sx={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.5px", mt: 0.75, lineHeight: 1.1 }}>
                    {firstLoad || !shown ? "—" : formatCount(layerTotals[layer])}
                  </Typography>
                  <Typography sx={{ fontSize: 11.5, color: "var(--text-secondary)", mt: 0.25 }}>
                    {firstLoad || !shown ? " " : `across ${formatCount(cellsCount)} areas`}
                  </Typography>
                </ButtonBase>
              );
            })}
          </Box>

          {/* Hotspots */}
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
              borderRadius: "12px",
              border: "1px solid var(--border)",
              backgroundColor: "rgba(255,255,255,0.015)",
              overflow: "hidden",
            }}
          >
            <Box sx={{ px: 1.75, pt: 1.5, pb: 1 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>Busiest areas</Typography>
              <Typography sx={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                Most ride requests · click one to see it on the map
              </Typography>
            </Box>


            <Box
              ref={listRef}
              sx={{ flex: 1, overflowY: "auto", px: 0.75, pt: 0.5, pb: 0.75, display: "flex", flexDirection: "column", gap: 0.5 }}
            >
              {firstLoad
                ? Array.from({ length: 5 }).map((_, i) => (
                    <Box key={i} sx={{ height: 52, m: 0.5, borderRadius: "10px", backgroundColor: "rgba(255,255,255,0.03)" }} />
                  ))
                : hotspots.length === 0
                ? (
                    <Typography sx={{ fontSize: 12.5, color: "var(--text-secondary)", px: 1, py: 2 }}>
                      The busiest areas will show here once ride requests match your filters.
                    </Typography>
                  )
                : hotspots.map((cell, i) => {
                    const rank = pageStart + i + 1; // overall rank, not position on this page
                    const style = LAYER_STYLES[cell.layer];
                    const selected = cell.key === selectedKey;
                    const share = layerTotals[cell.layer] ? cell.count / layerTotals[cell.layer] : 0;
                    return (
                      <ButtonBase
                        key={cell.key}
                        onClick={() => focusCell(cell)}
                        sx={{
                          width: "100%",
                          display: "flex",
                          alignItems: "center",
                          gap: 1.25,
                          px: 1,
                          py: 1,
                          borderRadius: "10px",
                          textAlign: "left",

                          border: "1px solid",
                          borderColor: selected ? "var(--accent-gold)" : "transparent",
                          backgroundColor: selected ? "rgba(254,185,20,0.06)" : "transparent",
                          boxShadow: selected
                            ? "0 0 0 3px rgba(254,185,20,0.10), 0 2px 8px rgba(0,0,0,0.35)"
                            : "none",
                          transition: "border-color .15s, background-color .15s, box-shadow .15s",
                          "&:hover": { backgroundColor: selected ? "rgba(254,185,20,0.08)" : "rgba(255,255,255,0.04)" },
                        }}
                      >
                        <Typography
                          sx={{
                            width: 26,
                            fontSize: 12,
                            fontWeight: 700,
                            color: rank <= 3 ? style.accent : "var(--text-muted)",
                            fontVariantNumeric: "tabular-nums",
                            flexShrink: 0,
                          }}
                        >
                          {String(rank).padStart(2, "0")}
                        </Typography>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                            <Dot color={style.accent} size={6} />
                            <Typography
                              title={nameOf(cell) || undefined}
                              sx={{
                                fontSize: 12.5,
                                fontWeight: 600,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                color: nameOf(cell) ? "var(--text-primary)" : "var(--text-secondary)",
                              }}
                            >
                              {nameOf(cell) ?? (cell.id in names ? "Unnamed area" : "Locating…")}
                            </Typography>
                          </Box>
                          <Typography
                            sx={{
                              fontSize: 10.5,
                              color: "var(--text-muted)",
                              mt: 0.25,
                              ml: "14px",
                              fontVariantNumeric: "tabular-nums",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {formatCoord(cell.lat, cell.lng)}
                          </Typography>
                          <Box sx={{ mt: 0.6, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
                            <Box
                              sx={{
                                width: `${Math.max(3, share * 100)}%`,
                                height: "100%",
                                borderRadius: 2,
                                background: `linear-gradient(90deg, ${style.stops[1]}, ${style.accent})`,
                              }}
                            />
                          </Box>
                        </Box>
                        <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                          <Typography sx={{ fontSize: 13, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                            {formatCount(cell.count)}
                          </Typography>
                          <Typography sx={{ fontSize: 10.5, color: "var(--text-secondary)" }}>
                            {formatShare(cell.count, layerTotals[cell.layer])}
                          </Typography>
                        </Box>
                      </ButtonBase>
                    );
                  })}
            </Box>

            {/* Pager */}
            {!firstLoad && ranked.length > PAGE_SIZE && (
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1,
                  px: 1.75,
                  py: 1,
                  borderTop: "1px solid var(--border)",
                }}
              >
                <Typography sx={{ fontSize: 12, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                  <Box component="span" sx={{ color: "var(--text-primary)", fontWeight: 600 }}>
                    {formatCount(pageStart + 1)}–{formatCount(Math.min(pageStart + PAGE_SIZE, ranked.length))}
                  </Box>{" "}
                  of {formatCount(ranked.length)} areas
                </Typography>
                <Box sx={{ display: "flex", gap: 0.75 }}>
                  {[
                    { label: "Previous page", icon: <ChevronLeftIcon sx={{ fontSize: 18 }} />, disabled: page === 0, to: page - 1 },
                    { label: "Next page", icon: <ChevronRightIcon sx={{ fontSize: 18 }} />, disabled: page >= pageCount - 1, to: page + 1 },
                  ].map((btn) => (
                    <MuiTooltip key={btn.label} title={btn.label}>
                      <span>
                        <IconButton
                          onClick={() => setPage(btn.to)}
                          disabled={btn.disabled}
                          aria-label={btn.label}
                          sx={{
                            width: 30,
                            height: 30,
                            borderRadius: "8px",
                            border: "1px solid var(--border)",
                            color: "var(--text-primary)",
                            backgroundColor: "rgba(255,255,255,0.03)",
                            "&:hover": { borderColor: "var(--accent-gold)", backgroundColor: "rgba(254,185,20,0.08)" },
                            "&.Mui-disabled": { color: "var(--text-muted)", opacity: 0.5 },
                          }}
                        >
                          {btn.icon}
                        </IconButton>
                      </span>
                    </MuiTooltip>
                  ))}
                </Box>
              </Box>
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
