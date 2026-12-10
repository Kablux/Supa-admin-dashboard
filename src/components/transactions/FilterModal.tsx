import React, { useEffect, useState } from "react";
import {
  Drawer,
  Box,
  Typography,
  IconButton,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Divider,
  Stack,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import { TransactionFilterState } from "../../types/common.types";

interface TransactionsFilterModalProps {
  open: boolean;
  filters: TransactionFilterState;
  onClose: () => void;
  onApplyFilters: (newFilters: TransactionFilterState) => void;
  onResetFilters: () => void;
}

type FilterOption = { value: string; label: string };

/** Drawer options per filter. Also used to validate the matching URL params on the Transactions page. */
export const TRANSACTION_FILTER_OPTIONS = {
  status: [
    { value: "pending_approval", label: "Awaiting Approval" },
    { value: "success", label: "Successful" },
    { value: "pending", label: "Pending" },
    { value: "expired", label: "Expired" },
    { value: "failed", label: "Failed" },
    { value: "rejected", label: "Declined" },
  ],
  direction: [
    { value: "credit", label: "Credit" },
    { value: "debit", label: "Debit" },
  ],
  type: [
    { value: "topup", label: "Top Up" },
    { value: "withdrawal_fee", label: "Withdrawal Fee" },
    { value: "platform_fee", label: "Platform Fee" },
    { value: "admin_adjustment", label: "Admin Adjustment" },
    { value: "refund", label: "Refund" },
    { value: "payout", label: "Payout (Withdrawal)" },
    { value: "bonus", label: "Bonus" },
    { value: "ride_payment", label: "Ride Payment" },
  ],
  user_role: [
    { value: "rider", label: "Rider" },
    { value: "driver", label: "Driver" },
  ],
  channel: [
    { value: "card", label: "Card" },
    { value: "bank_transfer", label: "Bank Transfer" },
    { value: "wallet", label: "Wallet" },
    { value: "system", label: "System" },
  ],
} satisfies Record<string, FilterOption[]>;

// MUI Select needs MenuItems as direct children, so this returns an array rather than a component.
const renderOptions = (options: FilterOption[]) =>
  options.map((o) => (
    <MenuItem key={o.value} value={o.value}>
      {o.label}
    </MenuItem>
  ));

const selectSx = {
  color: "var(--text-primary)",
  backgroundColor: "var(--bg-card)",
  fontSize: 14,
  borderRadius: "8px",
  "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--border)" },
  "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "var(--accent-gold-dim)" },
  "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "var(--accent-gold, #FEB914)" },
  "& .MuiSvgIcon-root": { color: "var(--text-secondary)" },
};

const labelSx = {
  color: "var(--text-secondary)",
  fontSize: 14,
  "&.Mui-focused": { color: "var(--accent-gold, #FEB914)" },
};

const dateFieldSx = {
  "& .MuiInputBase-root": {
    color: "var(--text-primary)",
    fontSize: 14,
    backgroundColor: "var(--bg-card)",
    borderRadius: "8px",
  },
  "& .MuiOutlinedInput-notchedOutline": { borderColor: "var(--border)" },
  "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "var(--accent-gold-dim)" },
  "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "var(--accent-gold, #FEB914)" },
};

export default function TransactionsFilterModal({
  open,
  filters,
  onClose,
  onApplyFilters,
  onResetFilters,
}: TransactionsFilterModalProps) {
  const [localFilters, setLocalFilters] = useState<TransactionFilterState>(filters);

  // Start each opening from the applied filters (they can change via Back/Forward or a shared link).
  useEffect(() => {
    if (open) setLocalFilters(filters);
  }, [open, filters]);

  const handleChange = (field: keyof TransactionFilterState, value: string) => {
    setLocalFilters((prev) => ({
      ...prev,
      [field]: value === "" ? undefined : value,
    }));
  };

  const handleApply = () => {
    onApplyFilters(localFilters);
    onClose();
  };

  const handleReset = () => {
    setLocalFilters({});
    onResetFilters();
    onClose();
  };

  return (
        <Drawer
          anchor="right"
          open={open}
          onClose={onClose}
          slotProps={{
            paper: {
              sx: {
                backgroundColor: "var(--bg-card, #11141D)",
                color: "var(--text-primary)",
                backgroundImage: "none",
              },
            },
          }}
        >
      <Box
        sx={{
          width: 360,
          display: "flex",
          flexDirection: "column",
          height: "100%",
        }}
      >
        {/* Drawer Header */}
        <Box
          sx={{
            p: 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Advanced Filters
          </Typography>
          <IconButton onClick={onClose} size="small" sx={{ color: "var(--text-secondary)" }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        <Divider />

        {/* Drawer Body (Scrollable) */}
        <Box sx={{ p: 2, flexGrow: 1, overflowY: "auto" }}>
          <Stack spacing={3}>
            {/* Status Filter */}
            <FormControl fullWidth size="small">
              <InputLabel sx={labelSx}>Status</InputLabel>
              <Select
                value={localFilters.status || ""}
                label="Status"
                onChange={(e) => handleChange("status", e.target.value)}
                sx={selectSx}
              >
                <MenuItem value=""><em>All Statuses</em></MenuItem>
                {renderOptions(TRANSACTION_FILTER_OPTIONS.status)}
              </Select>
            </FormControl>

            {/* Direction Filter */}
            <FormControl fullWidth size="small">
              <InputLabel sx={labelSx}>Direction</InputLabel>
              <Select
                value={localFilters.direction || ""}
                label="Direction"
                onChange={(e) => handleChange("direction", e.target.value)}
                sx={selectSx}
              >
                <MenuItem value=""><em>All Directions</em></MenuItem>
                {renderOptions(TRANSACTION_FILTER_OPTIONS.direction)}
              </Select>
            </FormControl>

            {/* Type Filter */}
            <FormControl fullWidth size="small">
              <InputLabel sx={labelSx}>Type</InputLabel>
              <Select
                value={localFilters.type || ""}
                label="Type"
                onChange={(e) => handleChange("type", e.target.value)}
                sx={selectSx}
              >
                <MenuItem value=""><em>All Types</em></MenuItem>
                {renderOptions(TRANSACTION_FILTER_OPTIONS.type)}
              </Select>
            </FormControl>

            {/* Fund Source Filter */}
            {/* <FormControl fullWidth size="small">
              <InputLabel sx={labelSx}>Fund Source</InputLabel>
              <Select
                value={localFilters.fund_source || ""}
                label="Fund Source"
                onChange={(e) => handleChange("fund_source", e.target.value)}
                sx={selectSx}
              >
                <MenuItem value=""><em>All Sources</em></MenuItem>
                <MenuItem value="real">Real</MenuItem>
                <MenuItem value="dummy">Dummy</MenuItem>
              </Select>
            </FormControl> */}

            {/* User Role Filter */}
            <FormControl fullWidth size="small">
              <InputLabel sx={labelSx}>User Role</InputLabel>
              <Select
                value={localFilters.user_role || ""}
                label="User Role"
                onChange={(e) => handleChange("user_role", e.target.value)}
                sx={selectSx}
              >
                <MenuItem value=""><em>All Roles</em></MenuItem>
                {renderOptions(TRANSACTION_FILTER_OPTIONS.user_role)}
              </Select>
            </FormControl>

            {/* Channel Filter */}
                <FormControl fullWidth size="small">
                  <InputLabel sx={labelSx}>Channel</InputLabel>
                  <Select
                    value={localFilters.channel || ""}
                    label="Channel"
                    onChange={(e) => handleChange("channel", e.target.value)}
                    sx={selectSx}
                  >
                    <MenuItem value="">
                      <em>All Channels</em>
                    </MenuItem>
                    {renderOptions(TRANSACTION_FILTER_OPTIONS.channel)}
                  </Select>
                </FormControl>

            {/* Created date range */}
            <Box>
              <Typography variant="caption" sx={{ color: "var(--text-secondary)", mb: 2, display: "block" }}>
                Created Date Range
              </Typography>
              <Stack direction="row" spacing={2}>
                <TextField
                  type="date"
                  size="small"
                  label="From"
                  slotProps={{
                    inputLabel: { shrink: true, sx: labelSx },
                  }}
                  value={localFilters.created_at_after || ""}
                  onChange={(e) => handleChange("created_at_after", e.target.value)}
                  sx={dateFieldSx}
                  fullWidth
                />
                <TextField
                  type="date"
                  size="small"
                  label="To"
                  slotProps={{
                    inputLabel: { shrink: true, sx: labelSx },
                  }}
                  value={localFilters.created_at_before || ""}
                  onChange={(e) => handleChange("created_at_before", e.target.value)}
                  sx={dateFieldSx}
                  fullWidth
                />
              </Stack>
            </Box>
          </Stack>
        </Box>

        {/* Drawer Footer (Sticky Actions) */}
        <Box
          sx={{
            p: 2.5,
            borderTop: "1px solid",
            borderColor: "rgba(255, 255, 255, 0.08)",
            display: "flex",
            gap: 2,
            backgroundColor: "var(--bg-card, #11141D)",
          }}
        >
          <Button
            fullWidth
            variant="outlined"
            color="inherit"
            startIcon={<RestartAltIcon />}
            onClick={handleReset}
            sx={{
              py: 1,
              borderRadius: "10px",
              borderColor: "rgba(255, 255, 255, 0.12)",
              backgroundColor: "rgba(255, 255, 255, 0.04)",
              fontSize: 13.5,
              fontWeight: 500,
              color: "var(--text-primary)",
              textTransform: "none",
              "&:hover": { backgroundColor: "rgba(255,255,255,0.08)", borderColor: "rgba(255,255,255,0.25)" },
            }}
          >
            Reset
          </Button>
          <Button
            fullWidth
            variant="contained"
            onClick={handleApply}
            sx={{
              py: 1,
              borderRadius: "10px",
              backgroundColor: "var(--accent-gold, #FEB914)",
              color: "#17130A",
              fontSize: 13.5,
              fontWeight: 700,
              textTransform: "none",
              boxShadow: "none",
              "&:hover": { backgroundColor: "#F4B400", boxShadow: "none" },
            }}
          >
            Apply Filters
          </Button>
        </Box>
      </Box>
    </Drawer>
  );
}