import React, { memo } from "react";
import {
  Box,
  Typography,
  CircularProgress,
  TablePagination,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Button,
  Checkbox,
} from "@mui/material";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import { Transaction } from "../../types/common.types";
import { formatStatusLabel, isAwaitingApproval, statusColors } from "./withdrawalConfig";

interface TransactionsTableProps {
  isLoading: boolean;
  transactions: Transaction[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (event: unknown, newPage: number) => void;
  onPageSizeChange: (newPageSize: number) => void;
  onRowClick?: (tx: Transaction) => void;
  title?: string;
  emptyTitle?: string;
  emptyMessage?: string;
  /** Only rows awaiting approval can be selected*/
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

interface TransactionRowProps {
  tx: Transaction;
  selectable: boolean;
  selected: boolean;
  onRowClick?: (tx: Transaction) => void;
  onToggleRow?: (id: string) => void;
}

/** Memoized so toggling one checkbox re-renders one row, not the whole table. */
const TransactionRow = memo(function TransactionRow({ tx, selectable, selected, onRowClick, onToggleRow }: TransactionRowProps) {
  const isCredit = tx.direction === "credit";
  const awaiting = isAwaitingApproval(tx);
  const { bg, fg } = statusColors(tx.status);
  const isSelected = selected;
  const formattedAmount = `${isCredit ? "+" : "-"}₦${Math.abs(Number(tx.amount) || 0).toLocaleString()}`;

  return (
    <TableRow
      hover={!!onRowClick}
      onClick={onRowClick ? () => onRowClick(tx) : undefined}
      sx={{
        cursor: onRowClick ? "pointer" : "default",
        backgroundColor: isSelected ? "rgba(254, 185, 20, 0.04)" : "transparent",
        "&:hover": {
          backgroundColor: isSelected ? "rgba(254, 185, 20, 0.08)" : "rgba(255, 255, 255, 0.02)",
        },
        "&:last-child td": { borderBottom: 0 },
      }}
    >
      {selectable && (
        <TableCell
          padding="checkbox"
          onClick={(e) => e.stopPropagation()}
          sx={{ borderBottom: "1px solid rgba(255,255,255,0.04)", pl: 1 }}
        >
          {awaiting && (
            <Checkbox
              size="small"
              checked={isSelected}
              onChange={() => onToggleRow?.(tx.id)}
              slotProps={{ input: { "aria-label": `Select ${tx.user_name || "request"}` } }}
              sx={checkboxSx}
            />
          )}
        </TableCell>
      )}
      <TableCell sx={{ py: 1.5, px: 2, borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        <Typography sx={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
          {tx.user_name || "Unknown User"}
        </Typography>
        <Typography sx={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
          {tx.user_email || "No email"}
        </Typography>
      </TableCell>

      <TableCell sx={{ py: 1.5, px: 2, borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        <Typography sx={{ fontSize: 12, fontFamily: "monospace", color: "var(--text-secondary)" }}>
          {tx.reference || tx.id.slice(0, 8)}
        </Typography>
      </TableCell>

      <TableCell sx={{ py: 1.5, px: 2, borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        <Chip
          label={tx.type?.replace(/_/g, " ")}
          size="small"
          sx={{
            textTransform: "capitalize",
            fontSize: 12,
            height: 20,
            backgroundColor: "rgba(255,255,255,0.05)",
            color: "var(--text-primary)",
          }}
        />
      </TableCell>

      <TableCell sx={{ py: 1.5, px: 2, borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        <Typography sx={{ fontSize: 12,textTransform:"capitalize", color: "var(--text-secondary)" }}>
          {tx.channel?.replace(/_/g, " ") || "N/A"}
        </Typography>
      </TableCell>

      <TableCell sx={{ py: 1.5, px: 2, borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        <Typography
          sx={{
            fontSize: 12,
            fontWeight: 500,
            color: isCredit ? "#34D399" : "#EF4444",
          }}
        >
          {formattedAmount}
        </Typography>
      </TableCell>

      <TableCell sx={{ py: 1.5, px: 2, borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        <Chip
          label={formatStatusLabel(tx.status)}
          size="small"
          sx={{
            fontSize: 12,
            height: 20,
            fontWeight: 600,
            textTransform: "capitalize",
            backgroundColor: bg,
            color: fg,
          }}
        />
      </TableCell>

      <TableCell sx={{ py: 1.5, px: 2, borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
        <Typography sx={{ fontSize: 12, color: "var(--text-secondary)" }}>
          {tx.created_at ? new Date(tx.created_at).toLocaleDateString() : "N/A"}
        </Typography>
        {tx.created_at && (
          <Typography sx={{ fontSize: 11, color: "var(--text-secondary)", opacity: 0.7 }}>
            {new Date(tx.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </Typography>
        )}
      </TableCell>

      <TableCell sx={{ py: 1.5, px: 2, borderBottom: "1px solid rgba(255,255,255,0.04)" }} align="right">
        {awaiting && onRowClick && (
          <Button
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              onRowClick(tx);
            }}
            sx={{
              textTransform: "none",
              fontSize: 12,
              fontWeight: 600,
              whiteSpace: "nowrap",
              color: "var(--accent-gold, #FEB914)",
              border: "1px solid var(--accent-gold, #FEB914)",
              borderRadius: "6px",
              px: 1.5,
              py: 0.25,
            }}
          >
            Review
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
});

export default function TransactionsTable({
  isLoading,
  transactions,
  totalCount,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onRowClick,
  title = "Transactions",
  emptyTitle = "No Transactions Found",
  emptyMessage = "There are no transactions matching your criteria.",
  selectedIds,
  allSelected = false,
  someSelected = false,
  onToggleRow,
  onTogglePage,
}: TransactionsTableProps) {
  const selectable = Boolean(selectedIds && onToggleRow);
  const anySelectable = selectable && transactions.some(isAwaitingApproval);
  return (
    <Box
      sx={{
        overflow: "hidden",
      }}
    >
      <Box sx={{ p: 2.5, borderBottom: "1px solid rgba(255, 255, 255, 0.06)" }}>
        <Typography sx={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>
          {title}
        </Typography>
      </Box>

      {isLoading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
          <CircularProgress size={28} sx={{ color: "var(--accent-gold, #FEB914)" }} />
        </Box>
      ) : transactions.length === 0 ? (
        <Box sx={{ textAlign: "center", py: 8, px: 3 }}>
          <ReceiptLongIcon sx={{ fontSize: 48, color: "var(--text-secondary)", mb: 1, opacity: 0.5 }} />
          <Typography sx={{ fontWeight: 600, mb: 0.5 }}>{emptyTitle}</Typography>
          <Typography sx={{ fontSize: 14, color: "var(--text-secondary)" }}>
            {emptyMessage}
          </Typography>
        </Box>
      ) : (
        <TableContainer
         sx={{
            width: "100%",
            maxWidth: "100%",
            overflowX: "auto",
            WebkitOverflowScrolling: "touch",
            "&::-webkit-scrollbar": { height: 5 },
            "&::-webkit-scrollbar-thumb": {
              backgroundColor: "rgba(255, 255, 255, 0.2)",
              borderRadius: 10,
            },
            "&::-webkit-scrollbar-track": { backgroundColor: "transparent" },
          }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {selectable && (
                  <TableCell
                    padding="checkbox"
                    sx={{
                      borderBottom: "1px solid var(--border, rgba(255,255,255,0.08))",
                      borderTop: "1px solid var(--border, rgba(255,255,255,0.08))",
                      pl: 1,
                    }}
                  >
                    <Checkbox
                      size="small"
                      disabled={!anySelectable}
                      checked={allSelected}
                      indeterminate={someSelected}
                      onChange={(e) => onTogglePage?.(e.target.checked)}
                      slotProps={{ input: { "aria-label": "Select all requests awaiting approval on this page" } }}
                      sx={checkboxSx}
                    />
                  </TableCell>
                )}
                {["User", "Reference ID", "Type", "Channel", "Amount", "Status", "Created Date", ""].map((h, i) => (
                  <TableCell
                    key={h || i}
                   sx={{
                      fontSize: 12,
                      fontWeight: 500,
                      color: "var(--text-secondary)",
                      borderBottom: "1px solid var(--border, rgba(255,255,255,0.08))",
                      borderTop: "1px solid var(--border, rgba(255,255,255,0.08))",
                      p: 1.25,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {h}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>

            <TableBody>
              {transactions.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  selectable={selectable}
                  selected={!!selectedIds?.has(tx.id)}
                  onRowClick={onRowClick}
                  onToggleRow={onToggleRow}
                />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {!isLoading && transactions.length > 0 && (
        <TablePagination
          component="div"
          count={totalCount}
          page={currentPage - 1}
          onPageChange={onPageChange}
          rowsPerPage={pageSize}
          onRowsPerPageChange={(e) => onPageSizeChange(parseInt(e.target.value, 10))}
          rowsPerPageOptions={[5, 10, 25]}
          sx={{
            color: "var(--text-secondary)",
            "& .MuiTablePagination-actions": { color: "var(--accent-gold, #FEB914)" },
            borderTop: "1px solid rgba(255,255,255,0.06)",
          }}
        />
      )}
    </Box>
  );
}