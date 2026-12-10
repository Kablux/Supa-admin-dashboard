import { useMemo, useState } from "react";
import {
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  FormControl,
  IconButton,
  MenuItem,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import FilterListIcon from "@mui/icons-material/FilterList";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DateRangeField from "../trips/FilterModal/Range";
import { FieldLabel, menuProps, selectSx, textFieldSx } from "../trips/FilterModal/styles";

/** SOS statuses as the API sends them, with the dot colour used in the menu. */
export const SOS_STATUS_OPTIONS = [
  { value: "OPEN", label: "Open", dot: "#EF5350" },
  { value: "IN_PROGRESS", label: "In Progress", dot: "#FBBF24" },
  { value: "RESOLVED", label: "Resolved", dot: "#34D399" },
] as const;

const statusLabel = (value?: string) => SOS_STATUS_OPTIONS.find((o) => o.value === value)?.label ?? value ?? "";

const StatusDot = ({ color }: { color: string }) => (
  <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: color, flexShrink: 0 }} />
);

/** Advanced SOS filters. Keys are the API's query param names, so they double as URL params. */
export interface SosFilterState {
  status?: string;
  ride?: string;
  triggered_by?: string;
  /** YYYY-MM-DD; the page turns it into the start of that day (ISO) for the API. */
  created_at_after?: string;
  /** YYYY-MM-DD; the page turns it into the end of that day (ISO) for the API. */
  created_at_before?: string;
}

export const SOS_FILTER_KEYS = [
  "status",
  "ride",
  "triggered_by",
  "created_at_after",
  "created_at_before",
] as const satisfies readonly (keyof SosFilterState)[];

const CHIP_LABELS: Record<keyof SosFilterState, string> = {
  status: "Status",
  ride: "Ride",
  triggered_by: "Triggered by",
  created_at_after: "Created from",
  created_at_before: "Created to",
};

const countActive = (f: SosFilterState) => SOS_FILTER_KEYS.filter((key) => f[key]).length;

interface SosFilterDrawerProps {
  value: SosFilterState;
  onChange: (next: SosFilterState) => void;
}

export default function SosFilterDrawer({ value, onChange }: SosFilterDrawerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<SosFilterState>(value);

  // Each opening starts from the applied filters (they can change via Back/Forward or a shared link).
  const handleOpen = () => {
    setDraft(value);
    setOpen(true);
  };
  const handleClose = () => setOpen(false);

  const update = (key: keyof SosFilterState, next: string) =>
    setDraft((prev) => {
      const copy = { ...prev };
      if (next) copy[key] = next;
      else delete copy[key];
      return copy;
    });

  const apply = () => {
    // Trim ids so a pasted value with stray spaces still matches.
    const cleaned = Object.fromEntries(
      SOS_FILTER_KEYS.map((key) => [key, draft[key]?.trim() || undefined]).filter(([, v]) => v),
    ) as SosFilterState;
    onChange(cleaned);
    handleClose();
  };

  const activeCount = useMemo(() => countActive(value), [value]);
  const draftCount = countActive(draft);
  const dateRangeInvalid =
    !!draft.created_at_after && !!draft.created_at_before && draft.created_at_after > draft.created_at_before;

  return (
    <>
      <Button
        onClick={handleOpen}
        startIcon={<FilterListIcon sx={{ fontSize: 18 }} />}
        sx={{
          height: 40,
          px: 2,
          textTransform: "none",
          fontSize: 14,
          fontWeight: 600,
          borderRadius: "10px",
          color: activeCount ? "#000" : "var(--text-primary)",
          backgroundColor: activeCount ? "var(--accent-gold, #FFD700)" : "rgba(255,255,255,0.03)",
          border: "1px solid",
          borderColor: activeCount ? "var(--accent-gold, #FFD700)" : "var(--border, rgba(255,255,255,0.12))",
          "&:hover": {
            backgroundColor: activeCount ? "var(--accent-gold, #FFD700)" : "var(--bg-card-hover)",
            borderColor: activeCount ? "var(--accent-gold, #FFD700)" : "var(--text-muted)",
          },
        }}
      >
        Filters
        {activeCount > 0 && (
          <Box
            component="span"
            sx={{
              ml: 1,
              minWidth: 20,
              height: 20,
              px: 0.5,
              borderRadius: "10px",
              backgroundColor: "rgba(0,0,0,0.85)",
              color: "var(--accent-gold, #FFD700)",
              fontSize: 12,
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {activeCount}
          </Box>
        )}
      </Button>

      <Drawer
        anchor="right"
        open={open}
        onClose={handleClose}
        slotProps={{
          paper: {
            sx: {
              width: { xs: "100%", sm: 400 },
              backgroundColor: "var(--bg-card, #1E1E1E)",
              backgroundImage: "none",
              borderLeft: "1px solid var(--border, rgba(255,255,255,0.1))",
              display: "flex",
              flexDirection: "column",
            },
          },
        }}
      >
        <Box sx={{ px: 3, py: 2.5, display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Advanced Filters
          </Typography>
          <IconButton onClick={handleClose} sx={{ color: "secondary.main", mt: -0.5, mr: -0.5 }}>
            <CloseRoundedIcon />
          </IconButton>
        </Box>

        {draftCount > 0 && (
          <Box sx={{ px: 3, pb: 2, display: "flex", flexWrap: "wrap", gap: 1 }}>
            {SOS_FILTER_KEYS.filter((key) => draft[key]).map((key) => (
              <Chip
                key={key}
                size="small"
                label={`${CHIP_LABELS[key]}: ${key === "status" ? statusLabel(draft.status) : draft[key]}`}
                onDelete={() => update(key, "")}
                deleteIcon={<CloseRoundedIcon />}
                sx={{
                  height: 28,
                  maxWidth: "100%",
                  backgroundColor: "rgba(255,215,0,0.08)",
                  color: "var(--text-primary)",
                  border: "1px solid rgba(255,215,0,0.25)",
                  borderRadius: "8px",
                  fontSize: 12,
                  "& .MuiChip-deleteIcon": {
                    fontSize: 15,
                    color: "var(--text-secondary)",
                    "&:hover": { color: "var(--text-primary)" },
                  },
                }}
              />
            ))}
          </Box>
        )}

        <Divider />

        <Box sx={{ px: 2, py: 3, flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 3.5 }}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Box>
              <FieldLabel>Status</FieldLabel>
              <FormControl fullWidth size="small">
                <Select
                  displayEmpty
                  value={draft.status ?? ""}
                  onChange={(e) => update("status", e.target.value)}
                  MenuProps={menuProps}
                  sx={selectSx}
                  renderValue={(selected) => {
                    const option = SOS_STATUS_OPTIONS.find((o) => o.value === selected);
                    return option ? (
                      <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
                        <StatusDot color={option.dot} />
                        {option.label}
                      </Box>
                    ) : (
                      <span style={{ color: "var(--text-secondary)" }}>Any Status</span>
                    );
                  }}
                >
                  <MenuItem value="">Any Status</MenuItem>
                  {SOS_STATUS_OPTIONS.map((o) => (
                    <MenuItem key={o.value} value={o.value} sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                      <StatusDot color={o.dot} />
                      {o.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>

            <Box>
              <FieldLabel>Ride</FieldLabel>
              <TextField
                value={draft.ride ?? ""}
                onChange={(e) => update("ride", e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !dateRangeInvalid && apply()}
                placeholder="Ride ID"
                size="small"
                fullWidth
                sx={textFieldSx}
              />
            </Box>

            <Box>
              <FieldLabel>Triggered by</FieldLabel>
              <TextField
                value={draft.triggered_by ?? ""}
                onChange={(e) => update("triggered_by", e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !dateRangeInvalid && apply()}
                placeholder="User ID of the person who raised the SOS"
                size="small"
                fullWidth
                sx={textFieldSx}
              />
            </Box>
          </Box>

          <Box>
            <DateRangeField
              sectionLabel="Created date"
              afterValue={draft.created_at_after}
              beforeValue={draft.created_at_before}
              onAfterChange={(val) => update("created_at_after", val)}
              onBeforeChange={(val) => update("created_at_before", val)}
            />
            {dateRangeInvalid && (
              <Typography sx={{ mt: 1, fontSize: 12, color: "#F87171" }}>
                The "From" date must be on or before the "To" date.
              </Typography>
            )}
          </Box>
        </Box>

        <Box sx={{ px: 3, py: 2.5, borderTop: "1px solid var(--border)", display: "flex", gap: 1.5 }}>
          <Button
            onClick={() => setDraft({})}
            disabled={draftCount === 0}
            fullWidth
            sx={{
              height: 44,
              textTransform: "none",
              fontSize: 13.5,
              fontWeight: 600,
              borderRadius: "10px",
              color: "var(--text-primary)",
              border: "1px solid var(--border, rgba(255,255,255,0.15))",
              "&:hover": { borderColor: "var(--text-muted)", backgroundColor: "var(--bg-card-hover)" },
              "&.Mui-disabled": { color: "var(--text-muted)", borderColor: "var(--border)" },
            }}
          >
            Reset
          </Button>
          <Button
            onClick={apply}
            disabled={dateRangeInvalid}
            fullWidth
            sx={{
              height: 44,
              textTransform: "none",
              fontSize: 13.5,
              fontWeight: 700,
              borderRadius: "10px",
              backgroundColor: "var(--accent-gold, #FFD700)",
              color: "#000",
              boxShadow: "none",
              "&:hover": { backgroundColor: "var(--accent-gold, #FFD700)", boxShadow: "0 4px 12px rgba(255,215,0,0.25)" },
              "&.Mui-disabled": { opacity: 0.5, color: "#000", backgroundColor: "var(--accent-gold, #FFD700)" },
            }}
          >
            {draftCount > 0 ? `Apply filters (${draftCount})` : "Apply filters"}
          </Button>
        </Box>
      </Drawer>
    </>
  );
}
