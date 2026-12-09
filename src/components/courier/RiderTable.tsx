import React, { memo } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  CircularProgress,
  Typography,
  Box,
  Checkbox,
} from "@mui/material";

import KycStatusChip from "./KycStatusChip";
import { CourierRider } from "../../types/common.types";

interface RidersTableProps {
  riders: {
    data: CourierRider[];
    count: number;
    loading: boolean;
  };
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onRowClick: (rider: CourierRider) => void;
  /** Row selection for bulk actions; the checkbox column only shows when these are passed. */
  selectedIds?: ReadonlySet<string>;
  allSelected?: boolean;
  someSelected?: boolean;
  onToggleRow?: (id: string) => void;
  onTogglePage?: (checked: boolean) => void;
}

const checkboxSx = {
  color: "var(--text-secondary)",
  "&.Mui-checked, &.MuiCheckbox-indeterminate": { color: "var(--accent-gold)" },
} as const;

const headerCellSx = {
  fontSize: 12,
  fontWeight: 500,
  color: "var(--text-secondary, #8A92A6)",
  backgroundColor: "var(--bg-secondary, #161B26)",
  borderColor: "var(--border, rgba(255, 255, 255, 0.08))",
  py: 1.5,
  px: 2,
  whiteSpace: "nowrap",
} as const;

const bodyCellSx = {
  fontSize: 12,
  color: "var(--text-primary, #FFFFFF)",
  borderColor: "var(--border, rgba(255, 255, 255, 0.08))",
  py: 1.5,
  px: 2,
} as const;

interface RiderRowProps {
  rider: CourierRider;
  selectable: boolean;
  selected: boolean;
  onRowClick: (rider: CourierRider) => void;
  onToggleRow?: (id: string) => void;
}

/** Memoized: toggling one row's checkbox re-renders only that row (callbacks from the page are stable). */
const RiderRow = memo(function RiderRow({ rider, selectable, selected, onRowClick, onToggleRow }: RiderRowProps) {
  return (
    <TableRow
      onClick={() => onRowClick(rider)}
      selected={selected}
      sx={{
        cursor: "pointer",
        transition: "background-color 0.15s ease",
        "&:hover": { backgroundColor: "rgba(255, 255, 255, 0.025)" },
        "&.Mui-selected, &.Mui-selected:hover": { backgroundColor: "rgba(254,185,20,0.06)" },
        "&:last-child td, &:last-child th": { borderBottom: 0 },
      }}
    >
      {selectable && (
        // Clicking the checkbox selects; it must not also open the details modal.
        <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()} sx={{ ...bodyCellSx, py: 0.5, px: 1 }}>
          <Checkbox
            size="small"
            checked={selected}
            onChange={() => onToggleRow?.(rider.id)}
            slotProps={{ input: { "aria-label": `Select ${rider.first_name} ${rider.last_name}` } }}
            sx={checkboxSx}
          />
        </TableCell>
      )}

      {/* Name & Contact */}
      <TableCell sx={bodyCellSx}>
        <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary, #FFF)", lineHeight: 1.3 }}>
          {rider.first_name} {rider.last_name}
        </Typography>
        <Typography sx={{ fontSize: 11.5, color: "var(--text-muted, #8A92A6)", mt: 0.25, display: "block" }}>
          {rider.email}
        </Typography>
      </TableCell>

      {/* Phone */}
      <TableCell sx={bodyCellSx}>
        <Typography sx={{ fontSize: 12, color: "var(--text-secondary, #C1C7D0)" }}>
          {rider.phone_number || "N/A"}
        </Typography>
      </TableCell>

      {/* Location */}
      <TableCell sx={bodyCellSx}>
        <Typography sx={{ fontSize: 12, color: "var(--text-secondary, #C1C7D0)" }}>{rider.city || "N/A"}</Typography>
      </TableCell>

      {/* Vehicle Info */}
      <TableCell sx={bodyCellSx}>
        <Typography sx={{ fontSize: 12, fontWeight: 500, color: "var(--text-primary, #FFF)", textTransform: "capitalize" }}>
          {rider.vehicle_type ? rider.vehicle_type.toLowerCase() : "—"}
        </Typography>
        <Typography sx={{ fontSize: 11.5, color: "var(--text-muted, #8A92A6)", mt: 0.25 }}>
          {rider.vehicle_registration_number || "No plate number"}
        </Typography>
      </TableCell>

      {/* KYC Status */}
      <TableCell sx={bodyCellSx}>
        <KycStatusChip status={rider.kyc_status} />
      </TableCell>

      {/* Rating */}
      <TableCell sx={bodyCellSx}>
        <Typography sx={{ fontSize: 12, fontWeight: 500 }}>
          {rider.rating ? `⭐ ${rider.rating.toFixed(1)}` : "N/A"}
        </Typography>
      </TableCell>

      {/* Date Joined */}
      <TableCell sx={bodyCellSx}>
        <Typography sx={{ fontSize: 12, color: "var(--text-secondary, #C1C7D0)" }}>
          {rider.date_joined ? new Date(rider.date_joined).toLocaleDateString() : "N/A"}
        </Typography>
      </TableCell>
    </TableRow>
  );
});

const RidersTable: React.FC<RidersTableProps> = ({
  riders,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onRowClick,
  selectedIds,
  allSelected = false,
  someSelected = false,
  onToggleRow,
  onTogglePage,
}) => {
  const selectable = Boolean(selectedIds && onToggleRow);
  const columnCount = selectable ? 8 : 7;

  return (
    <TableContainer
      sx={{
        width: "100%",
        maxWidth: "100%",
        overflowX: "auto",
        WebkitOverflowScrolling: "touch",
        "&::-webkit-scrollbar": {
          height: 5,
        },
        "&::-webkit-scrollbar-thumb": {
          backgroundColor: "rgba(255, 255, 255, 0.2)",
          borderRadius: 10,
        },
        "&::-webkit-scrollbar-track": {
          backgroundColor: "transparent",
        },
      }}
    >
      <Table
        size="small"
        sx={{
          minWidth: 1000,
          width: "100%",
          tableLayout: "auto",
        }}
      >
        <TableHead>
          <TableRow>
            {selectable && (
              <TableCell padding="checkbox" sx={{ ...headerCellSx, py: 0.5, px: 1 }}>
                <Checkbox
                  size="small"
                  checked={allSelected}
                  indeterminate={someSelected}
                  disabled={riders.loading || riders.data.length === 0}
                  onChange={(e) => onTogglePage?.(e.target.checked)}
                  slotProps={{ input: { "aria-label": "Select all riders on this page" } }}
                  sx={checkboxSx}
                />
              </TableCell>
            )}
            <TableCell sx={headerCellSx}>Name &amp; Contact</TableCell>
            <TableCell sx={headerCellSx}>Phone No</TableCell>
            <TableCell sx={headerCellSx}>Location</TableCell>
            <TableCell sx={headerCellSx}>Vehicle Info</TableCell>
            <TableCell sx={headerCellSx}>KYC Status</TableCell>
            <TableCell sx={headerCellSx}>Rating</TableCell>
            <TableCell sx={headerCellSx}>Date Joined</TableCell>
          </TableRow>
        </TableHead>

        <TableBody>
          {riders.loading ? (
            <TableRow>
              <TableCell colSpan={columnCount} align="center" sx={bodyCellSx}>
                <Box sx={{ py: 4 }}>
                  <CircularProgress size={28} sx={{ color: "var(--accent-gold, #FEB914)" }} />
                </Box>
              </TableCell>
            </TableRow>
          ) : riders.data.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columnCount} align="center" sx={bodyCellSx}>
                <Typography sx={{ py: 4, color: "var(--text-secondary, #8A92A6)", fontSize: 14 }}>
                  No riders found matching query.
                </Typography>
              </TableCell>
            </TableRow>
          ) : (
            riders.data.map((rider) => (
              <RiderRow
                key={rider.id}
                rider={rider}
                selectable={selectable}
                selected={selectedIds?.has(rider.id) ?? false}
                onRowClick={onRowClick}
                onToggleRow={onToggleRow}
              />
            ))
          )}
        </TableBody>
      </Table>

      <TablePagination
        component="div"
        count={riders.count}
        page={Math.max(0, page)}
        onPageChange={(_, newPage) => onPageChange(newPage)}
        rowsPerPage={pageSize}
        onRowsPerPageChange={(e) => onPageSizeChange(parseInt(e.target.value, 10))}
        sx={{
          width: "100%",
          color: "var(--text-secondary, #C1C7D0)",
          "& .MuiTablePagination-actions": { color: "var(--accent-gold)" },
        }}
      />
    </TableContainer>
  );
};

export default RidersTable;