import { ReactNode, useEffect, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  LinearProgress,
  TextField,
  Typography,
} from "@mui/material";
import toast from "react-hot-toast";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import { BulkResult } from "../../utils/runBulk";
import { useBulkAction } from "../../utils/useBulkAction";
import { BULK_TONES, BulkTone } from "./BulkActionBar";

const PREVIEW_LIMIT = 5;

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

export interface BulkReasonField {
  label: string;
  placeholder?: string;
  helper?: string;
}

interface BulkActionDialogProps<T> {
  open: boolean;
  onClose: () => void;
  /** e.g. "Approve KYC" */
  title: string;
  verb?: string;
  doneVerb: string;
  runningVerb: string;
  tone: BulkTone;
  noun: string;
  items: readonly T[];
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  description?: ReactNode;
  skippedNote?: string;
  reason?: BulkReasonField;
  confirmPhrase?: string;
  runOne: (item: T, reason: string) => Promise<unknown>;
  concurrency?: number;

  onFinished?: (result: BulkResult<T>) => void;
}


export default function BulkActionDialog<T>({
  open,
  onClose,
  title,
  verb,
  doneVerb,
  runningVerb,
  tone,
  noun,
  items,
  getId,
  getLabel,
  description,
  skippedNote,
  reason,
  confirmPhrase,
  runOne,
  concurrency = 4,
  onFinished,
}: BulkActionDialogProps<T>) {
  const [reasonText, setReasonText] = useState("");
  const [typedPhrase, setTypedPhrase] = useState("");
  const trimmedReason = reasonText.trim();
  const bulk = useBulkAction<T>((item) => runOne(item, trimmedReason), { concurrency });
  const { phase, progress, result, run, cancel, reset } = bulk;

  // Every opening starts fresh.
  useEffect(() => {
    if (open) {
      reset();
      setReasonText("");
      setTypedPhrase("");
    }
  }, [open, reset]);

  const running = phase === "running";
  const t = BULK_TONES[tone];

  const start = async (targets: readonly T[]) => {
    const outcome = await run(targets);
    onFinished?.(outcome);
    // Everything worked: a toast is enough. The summary is only for failures (it lists them and offers retry).
    if (outcome.failed.length === 0 && outcome.cancelled.length === 0) {
      toast.success(`${plural(outcome.succeeded.length, noun)} ${doneVerb}`);
      onClose();
    }
  };

  
  const cleanSuccess =
    phase === "done" && !!result && result.failed.length === 0 && result.cancelled.length === 0;

  const handleClose = () => {
    if (!running) onClose();
  };

  const canConfirm =
    items.length > 0 &&
    (!reason || trimmedReason.length > 0) &&
    (!confirmPhrase || typedPhrase.trim() === confirmPhrase);
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <Dialog
      open={open && !cleanSuccess}
      onClose={handleClose}
      maxWidth={false}
      fullWidth
      slotProps={{
        paper: {
          sx: {
            backgroundColor: "var(--bg-card, #11141D)",
            backgroundImage: "none",
            border: "1px solid var(--border)",
            color: "var(--text-primary)",
            borderRadius: "14px",
            maxWidth: 468,
            m: 2,
          },
        },
      }}
    >
      <DialogContent sx={{ px: 2.25, pt: 2.25, pb: 1 }}>
        <Typography sx={{ fontSize: 15.5, fontWeight: 700, mb: 0.5 }}>
          {phase === "done"
            ? `${title}: summary`
            : running
              ? `${runningVerb} ${plural(progress.total, noun)}`
              : verb
              ? `${verb} ${plural(items.length, noun)}?`
              : `${title} for ${plural(items.length, noun)}?`}
        </Typography>

        {/* ── Confirm ── */}
        {phase === "idle" && (
          <>
            {description && (
              <Typography sx={{ fontSize: 12.5, color: "var(--text-secondary)", mb: 1.5 }}>{description}</Typography>
            )}

            <Box
              sx={{
                borderRadius: "10px",
                border: "1px solid var(--border)",
                backgroundColor: "rgba(255,255,255,0.02)",
                px: 1.25,
                py: 0.75,
                mb: 1.25,
              }}
            >
              {items.slice(0, PREVIEW_LIMIT).map((item) => (
                <Typography key={getId(item)} sx={{ fontSize: 12.5, py: 0.25 }} noWrap>
                  {getLabel(item)}
                </Typography>
              ))}
              {items.length > PREVIEW_LIMIT && (
                <Typography sx={{ fontSize: 12.5, color: "var(--text-muted)", pt: 0.5 }}>
                  and {items.length - PREVIEW_LIMIT} more
                </Typography>
              )}
            </Box>

            {skippedNote && (
              <Typography sx={{ fontSize: 12.5, color: "#FBBF24", mb: 1.5 }}>{skippedNote}</Typography>
            )}

            {reason && (
              <Box sx={{ mt: 1 }}>
                <Typography component="label" htmlFor="bulk-reason" sx={{ display: "block", fontSize: 13, fontWeight: 600, mb: 0.75 }}>
                  {reason.label} <Box component="span" sx={{ color: "#EF4444" }}>*</Box>
                </Typography>
                <TextField
                  id="bulk-reason"
                  multiline
                  minRows={3}
                  maxRows={6}
                  fullWidth
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder={reason.placeholder}
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: 13,
                        color: "var(--text-primary)",
                        backgroundColor: "rgba(255,255,255,0.025)",
                        borderRadius: "8px",
                        "& fieldset": { borderColor: "var(--border)" },
                        "&.Mui-focused fieldset": { borderColor: t.fg, borderWidth: "1px" },
                      },
                    },
                  }}
                />
                {reason.helper && (
                  <Typography sx={{ fontSize: 11.5, color: "var(--text-muted)", mt: 0.75 }}>{reason.helper}</Typography>
                )}
              </Box>
            )}

            {confirmPhrase && (
              <Box sx={{ mt: 1.5 }}>
                <Typography component="label" htmlFor="bulk-confirm-phrase" sx={{ display: "block", fontSize: 13, fontWeight: 600, mb: 0.75 }}>
                  Type <Box component="span" sx={{ fontFamily: "monospace", color: t.fg }}>{confirmPhrase}</Box> to confirm
                </Typography>
                <TextField
                  id="bulk-confirm-phrase"
                  fullWidth
                  size="small"
                  autoComplete="off"
                  value={typedPhrase}
                  onChange={(e) => setTypedPhrase(e.target.value)}
                  placeholder={confirmPhrase}
                  slotProps={{
                    input: {
                      sx: {
                        fontSize: 13,
                        fontFamily: "monospace",
                        color: "var(--text-primary)",
                        backgroundColor: "rgba(255,255,255,0.025)",
                        borderRadius: "8px",
                        "& fieldset": { borderColor: "var(--border)" },
                        "&.Mui-focused fieldset": { borderColor: t.fg, borderWidth: "1px" },
                      },
                    },
                  }}
                />
              </Box>
            )}
          </>
        )}

        {/* ── Running ── */}
        {running && (
          <Box sx={{ py: 2 }} aria-live="polite">
            <Typography sx={{ fontSize: 13.5, color: "var(--text-secondary)", mb: 1.5 }}>
              {progress.done} of {progress.total} finished. Keep this window open until it's done.
            </Typography>
            <LinearProgress
              variant="determinate"
              value={percent}
              sx={{
                height: 8,
                borderRadius: 4,
                backgroundColor: "rgba(255,255,255,0.06)",
                "& .MuiLinearProgress-bar": { backgroundColor: t.fg, borderRadius: 4 },
              }}
            />
            <Box sx={{ display: "flex", gap: 2, mt: 1.25, fontSize: 12.5 }}>
              <Typography sx={{ fontSize: 12.5, color: "#34D399" }}>{progress.succeeded} done</Typography>
              {progress.failed > 0 && (
                <Typography sx={{ fontSize: 12.5, color: "#EF4444" }}>{progress.failed} failed</Typography>
              )}
            </Box>
          </Box>
        )}

        {/* ── Summary ── */}
        {phase === "done" && result && (
          <Box sx={{ pt: 1 }} aria-live="polite">
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                <CheckCircleRoundedIcon sx={{ fontSize: 18, color: "#34D399" }} />
                <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
                  {result.succeeded.length} {doneVerb}
                </Typography>
              </Box>
              {result.failed.length > 0 && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                  <ErrorRoundedIcon sx={{ fontSize: 18, color: "#EF4444" }} />
                  <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{result.failed.length} failed</Typography>
                </Box>
              )}
              {result.cancelled.length > 0 && (
                <Typography sx={{ fontSize: 14, fontWeight: 600, color: "var(--text-secondary)" }}>
                  {result.cancelled.length} not started (stopped)
                </Typography>
              )}
            </Box>

            {result.failed.length > 0 && (
              <Box
                sx={{
                  maxHeight: 240,
                  overflowY: "auto",
                  borderRadius: "10px",
                  border: "1px solid rgba(239,68,68,0.25)",
                  backgroundColor: "rgba(239,68,68,0.04)",
                }}
              >
                {result.failed.map(({ item, error }) => (
                  <Box
                    key={getId(item)}
                    sx={{ px: 1.75, py: 1, "& + &": { borderTop: "1px solid rgba(239,68,68,0.15)" } }}
                  >
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }} noWrap>
                      {getLabel(item)}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: "#F87171" }}>{error}</Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2.25, pb: 2, pt: 0.5, gap: 1 }}>
        {phase === "idle" && (
          <>
            <Button onClick={onClose} sx={secondaryButtonSx}>
              Cancel
            </Button>
            <Button
              onClick={() => start(items)}
              disabled={!canConfirm}
              sx={{
                ...primaryButtonSx,
                color: t.fg,
                borderColor: t.border,
                "&:hover": { backgroundColor: t.hover },
              }}
            >
              {verb ?? title} ({items.length})
            </Button>
          </>
        )}

        {running && (
          <Button onClick={cancel} sx={secondaryButtonSx} startIcon={<CircularProgress size={14} color="inherit" />}>
            Stop after current
          </Button>
        )}

        {phase === "done" && result && (
          <>
            {(result.failed.length > 0 || result.cancelled.length > 0) && (
              <Button
                onClick={() => start([...result.failed.map((f) => f.item), ...result.cancelled])}
                sx={{ ...primaryButtonSx, color: t.fg, borderColor: t.border, "&:hover": { backgroundColor: t.hover } }}
              >
                Retry {result.failed.length + result.cancelled.length} remaining
              </Button>
            )}
            <Button onClick={onClose} sx={secondaryButtonSx}>
              Done
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}

const secondaryButtonSx = {
  textTransform: "none",
  fontWeight: 600,
  fontSize: 13,
  px: 1.75,
  py: 0.6,
  borderRadius: "8px",
  color: "var(--text-primary)",
  border: "1px solid var(--border)",
  "&:hover": { backgroundColor: "var(--bg-card-hover)" },
} as const;

const primaryButtonSx = {
  textTransform: "none",
  fontWeight: 700,
  fontSize: 13,
  px: 1.75,
  py: 0.6,
  borderRadius: "8px",
  border: "1px solid",
  "&.Mui-disabled": { color: "var(--text-muted)", borderColor: "var(--border)", opacity: 0.6 },
} as const;
