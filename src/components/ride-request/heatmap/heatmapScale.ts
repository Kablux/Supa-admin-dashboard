import type { HeatmapCell } from "../../../types/common.types";

export type HeatLayer = "pickup" | "destination";

export interface LayerStyle {
  label: string;
  noun: string;
  accent: string;
  stops: string[];
}


export const LAYER_STYLES: Record<HeatLayer, LayerStyle> = {
  pickup: {
    label: "Pickups",
    noun: "pickups",
    accent: "#FEB914",
    stops: ["#4A3303", "#B27A05", "#FEB914", "#FFF1C4"],
  },
  destination: {
    label: "Destinations",
    noun: "destinations",
    accent: "#38BDF8",
    stops: ["#082A44", "#1673B3", "#38BDF8", "#DDF4FF"],
  },
};

const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const toHex = (rgb: number[]) =>
  "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Colour at position t (0–1) along a multi-stop ramp. */
export const rampColor = (stops: string[], t: number): string => {
  const clamped = Math.min(1, Math.max(0, t));
  const scaled = clamped * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  const local = scaled - i;
  const a = hexToRgb(stops[i]);
  const b = hexToRgb(stops[i + 1]);
  return toHex(a.map((v, k) => v + (b[k] - v) * local));
};

export const rampGradient = (stops: string[]) => `linear-gradient(90deg, ${stops.join(", ")})`;


export const intensityOf = (count: number, max: number) =>
  max <= 1 ? 1 : Math.log1p(Math.max(0, count)) / Math.log1p(max);

export const cellPositions = (cell: HeatmapCell): [number, number][] => {
  const boundary = (cell.boundary || []).map(([a, b]) => [Number(a), Number(b)] as [number, number]);
  if (!boundary.length) return boundary;
  const [a, b] = boundary[0];
  const asIs = Math.abs(a - cell.lat) + Math.abs(b - cell.lng);
  const swapped = Math.abs(b - cell.lat) + Math.abs(a - cell.lng);
  return swapped < asIs ? boundary.map(([x, y]) => [y, x]) : boundary;
};


const H3_AREA_KM2: Record<number, number> = {
  4: 1770.3,
  5: 252.9,
  6: 36.13,
  7: 5.161,
  8: 0.7373,
  9: 0.1053,
  10: 0.01505,
  11: 0.00215,
};

export const cellAreaLabel = (resolution?: number) => {
  if (resolution === undefined || !(resolution in H3_AREA_KM2)) return null;
  const km2 = H3_AREA_KM2[resolution];
  if (km2 >= 10) return `${Math.round(km2).toLocaleString()} km²`;
  if (km2 >= 0.1) return `${km2.toFixed(2)} km²`;
  return `${Math.round(km2 * 1_000_000).toLocaleString()} m²`;
};

export const formatCoord = (lat: number, lng: number) =>
  `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? "N" : "S"}, ${Math.abs(lng).toFixed(4)}°${lng >= 0 ? "E" : "W"}`;

export const formatCount = (n: number) => Number(n || 0).toLocaleString();

export const formatShare = (part: number, total: number) => {
  if (!total) return "0%";
  const pct = (part / total) * 100;
  return pct >= 10 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
};
