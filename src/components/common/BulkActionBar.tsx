import { ReactNode } from "react";
import { Box, Button, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";

interface BulkActionBarProps {
  count: number;
  /** e.g. "rider" → "3 riders selected" */
  noun: string;
  onClear: () => void;
  /** The bulk action buttons. */
  children: ReactNode;
}

/** Shown above a table while rows are selected. */
export default function BulkActionBar({ count, noun, onClear, children }: BulkActionBarProps) {
  if (count === 0) return null;

  return (
    <Box
      role="toolbar"
      aria-label="Bulk actions"
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 1.5,
        px: 2,
        py: 1.25,
        borderRadius: "12px",
        border: "1px solid rgba(254,185,20,0.35)",
        backgroundColor: "rgba(254,185,20,0.06)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}>
          {count} {noun}
          {count === 1 ? "" : "s"} selected
        </Typography>
        <Button
          size="small"
          onClick={onClear}
          startIcon={<CloseRoundedIcon sx={{ fontSize: 16 }} />}
          sx={{
            textTransform: "none",
            fontSize: 12.5,
            color: "var(--text-secondary)",
            "&:hover": { color: "var(--text-primary)", backgroundColor: "var(--bg-card-hover)" },
          }}
        >
          Clear
        </Button>
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>{children}</Box>
    </Box>
  );
}

export type BulkTone = "success" | "danger" | "neutral";

export const BULK_TONES: Record<BulkTone, { fg: string; border: string; hover: string }> = {
  success: { fg: "#34D399", border: "rgba(16,185,129,0.35)", hover: "rgba(16,185,129,0.1)" },
  danger: { fg: "#EF4444", border: "rgba(239,68,68,0.35)", hover: "rgba(239,68,68,0.1)" },
  neutral: { fg: "var(--text-primary)", border: "var(--border)", hover: "var(--bg-card-hover)" },
};

interface BulkActionButtonProps {
  label: string;
  /** How many selected rows this action applies to. 0 disables it. */
  eligible: number;
  tone: BulkTone;
  icon?: ReactNode;
  onClick: () => void;
}

/** A bulk action that shows how many selected rows it applies to, e.g. "Approve KYC (3)". */
export function BulkActionButton({ label, eligible, tone, icon, onClick }: BulkActionButtonProps) {
  const t = BULK_TONES[tone];
  return (
    <Button
      onClick={onClick}
      disabled={eligible === 0}
      startIcon={icon}
      sx={{
        height: 36,
        px: 1.75,
        textTransform: "none",
        fontSize: 13,
        fontWeight: 600,
        borderRadius: "8px",
        color: t.fg,
        border: `1px solid ${t.border}`,
        "&:hover": { backgroundColor: t.hover },
        "&.Mui-disabled": { color: "var(--text-muted)", borderColor: "var(--border)", opacity: 0.6 },
      }}
    >
      {label} ({eligible})
    </Button>
  );
}
