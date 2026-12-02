import React, { useEffect, useMemo, useState } from "react";
import { Badge, Box, Button, ListItemIcon, ListItemText, Menu, MenuItem, Tab, Tabs } from "@mui/material";
import FilterListIcon from "@mui/icons-material/FilterList";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import CheckIcon from "@mui/icons-material/Check";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import {
  fetchTransactions,
  fetchTransactionAnalytic,
  fetchPendingWithdrawalCount,
  fetchPendingApprovals,
} from "../api/xhrHelper";
import SearchFilterRow from "../components/SearchFilterRow";
import {
  setAnalyticsRange,
  setCurrentPage,
  setPageSize,
  setTransactionsView,
  setWithdrawalStatus,
  TransactionsView,
} from "../redux/slices/Transactions";
import TransactionsTable from "../components/transactions/TransactionTable";
import TransactionSummaryCards from "../components/transactions/SummaryCard";
import TransactionAnalyticsSection from "../components/transactions/AnalyticsSection";
import TransactionsFilterModal from "../components/transactions/FilterModal";
import TransactionDetailModal from "../components/transactions/TransactionDetailModal";
import { ApprovalQueueStatus, Transaction, TransactionFilterState } from "../types/common.types";

const WITHDRAWAL_STATUS_OPTIONS: { value: ApprovalQueueStatus; label: string; title: string; emptyTitle: string; emptyMessage: string }[] = [
  {
    value: "pending_approval",
    label: "Pending",
    title: "Withdrawals pending approval",
    emptyTitle: "No pending withdrawals",
    emptyMessage: "All withdrawal requests have been reviewed.",
  },
  {
    value: "rejected",
    label: "Declined",
    title: "Declined withdrawals",
    emptyTitle: "No declined withdrawals",
    emptyMessage: "Withdrawal requests you decline will appear here.",
  },
];

export default function TransactionsPage() {
  const dispatch = useAppDispatch();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<TransactionFilterState>({});
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [statusMenuAnchor, setStatusMenuAnchor] = useState<HTMLElement | null>(null);

  const {
    items: transactions,
    totalCount,
    currentPage,
    pageSize,
    totalIncome,
    totalExpense,
    analytics,
    analyticsRange,
    isLoading,
    isAnalyticsLoading,
    view,
    withdrawalStatus,
    pendingWithdrawalCount,
  } = useAppSelector((state) => state.transactions);

  const isWithdrawalQueue = view === "withdrawals";
  const withdrawalOption =
    WITHDRAWAL_STATUS_OPTIONS.find((o) => o.value === withdrawalStatus) ?? WITHDRAWAL_STATUS_OPTIONS[0];

  // Memoize filters object to prevent unwanted re-fetches
  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);

  useEffect(() => {
    const base = { page: currentPage, page_size: pageSize, search: search || undefined };
    // The withdrawal queue has its own endpoint and ignores the advanced filters.
    if (isWithdrawalQueue) dispatch(fetchPendingApprovals({ ...base, status: withdrawalStatus }));
    else dispatch(fetchTransactions({ ...base, ...filters }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, currentPage, pageSize, search, filterKey, isWithdrawalQueue, withdrawalStatus]);

  // Keep the "Withdrawal requests" badge fresh on load and whenever the list reloads.
  useEffect(() => {
    dispatch(fetchPendingWithdrawalCount());
  }, [dispatch, view]);

  useEffect(() => {
    dispatch(fetchTransactionAnalytic(analyticsRange));
  }, [dispatch, analyticsRange]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    dispatch(setCurrentPage(1));
  };

  const handleApplyFilters = (newFilters: TransactionFilterState) => {
    setFilters(newFilters);
    dispatch(setCurrentPage(1));
  };

  const handleViewChange = (_: React.SyntheticEvent, next: TransactionsView) => {
    dispatch(setTransactionsView(next));
  };

  const handleWithdrawalStatusSelect = (next: ApprovalQueueStatus) => {
    setStatusMenuAnchor(null);
    if (next !== withdrawalStatus) dispatch(setWithdrawalStatus(next));
  };

  const handleResetFilters = () => {
    setFilters({});
    dispatch(setCurrentPage(1));
  };

  const calculatedBalance = Number(totalIncome || 0) - Number(totalExpense || 0);

  const activeFiltersCount = Object.values(filters).filter((val) => val !== undefined && val !== "").length;

  return (
    <Box className="fade-in" sx={{ p: 1, display: "flex", flexDirection: "column", gap: 3.5 }}>
      {/* Summary Cards */}
      <TransactionSummaryCards
        totalIncome={totalIncome}
        totalExpense={totalExpense}
        calculatedBalance={calculatedBalance}
      />

      {/* Analytics Chart Section */}
      <TransactionAnalyticsSection
        analytics={analytics}
        analyticsRange={analyticsRange}
        isAnalyticsLoading={isAnalyticsLoading}
        onRangeChange={(range) => dispatch(setAnalyticsRange(range))}
      />

      {/* View tabs */}
      <Tabs
        value={view}
        onChange={handleViewChange}
        sx={{
          minHeight: 40,
          borderBottom: "1px solid var(--border)",
          width:"max-content",
          "& .MuiTab-root": {
            textTransform: "none",
            fontSize: 14,
            fontWeight: 600,
            minHeight: 40,
            color: "var(--text-secondary)",
            overflow: "visible",
          },
          "& .Mui-selected": { color: "var(--accent-gold, #FEB914) !important" },
          "& .MuiTabs-indicator": { backgroundColor: "var(--accent-gold, #FEB914)" },
        }}
      >
        <Tab value="all" label="All transactions" />
        <Tab
          value="withdrawals"
          label={
            <Badge
              badgeContent={pendingWithdrawalCount}
              max={99}
              sx={{
                "& .MuiBadge-badge": {
                  right: -14,
                  top: 2,
                  backgroundColor: "#EF4444",
                  color: "#fff",
                  fontSize: 11,
                  fontWeight: 700,
                },
              }}
            >
              Withdrawal requests
            </Badge>
          }
        />
      </Tabs>

      {/* Search Bar & Filter Trigger Row */}
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <Box sx={{ flex: 1, maxWidth: 500 }}>
          <SearchFilterRow
            value={search}
            onChange={handleSearchChange}
            placeholder="Search by ID, reference, or user email..."
          />
        </Box>

        {isWithdrawalQueue && (
          <>
            <Button
              onClick={(e) => setStatusMenuAnchor(e.currentTarget)}
              startIcon={<FilterListIcon sx={{ fontSize: 18 }} />}
              endIcon={<KeyboardArrowDownIcon sx={{ fontSize: 18 }} />}
              aria-haspopup="menu"
              aria-expanded={!!statusMenuAnchor}
              sx={{
                height: 42,
                px: 2.5,
                borderRadius: "8px",
                textTransform: "none",
                fontSize: 13.5,
                fontWeight: 600,
                backgroundColor: "rgba(254, 185, 20, 0.1)",
                color: "var(--accent-gold, #FEB914)",
                border: "2px solid var(--accent-gold, #FEB914)",
                "&:hover": { backgroundColor: "var(--bg-card-hover)" },
              }}
            >
              Status: {withdrawalOption.label}
            </Button>
            <Menu
              anchorEl={statusMenuAnchor}
              open={!!statusMenuAnchor}
              onClose={() => setStatusMenuAnchor(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
              slotProps={{
                paper: {
                  sx: {
                    mt: 0.75,
                    minWidth: 200,
                    backgroundColor: "var(--bg-card, #1E1E1E)",
                    backgroundImage: "none",
                    border: "1px solid var(--border)",
                  },
                },
              }}
            >
              {WITHDRAWAL_STATUS_OPTIONS.map((option) => {
                const selected = option.value === withdrawalStatus;
                return (
                  <MenuItem
                    key={option.value}
                    selected={selected}
                    onClick={() => handleWithdrawalStatusSelect(option.value)}
                    sx={{ fontSize: 13.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 28 }}>
                      {selected && <CheckIcon sx={{ fontSize: 16, color: "var(--accent-gold, #FEB914)" }} />}
                    </ListItemIcon>
                    <ListItemText
                      primary={option.label}
                      slotProps={{ primary: { sx: { fontSize: 13.5, fontWeight: selected ? 600 : 500 } } }}
                    />
                    {option.value === "pending_approval" && pendingWithdrawalCount > 0 && (
                      <Box
                        component="span"
                        sx={{
                          ml: 2,
                          px: 0.75,
                          borderRadius: "10px",
                          fontSize: 11,
                          fontWeight: 700,
                          backgroundColor: "#EF4444",
                          color: "#fff",
                        }}
                      >
                        {pendingWithdrawalCount > 99 ? "99+" : pendingWithdrawalCount}
                      </Box>
                    )}
                  </MenuItem>
                );
              })}
            </Menu>
          </>
        )}

        {!isWithdrawalQueue && (
        <Button
          onClick={() => setFilterModalOpen(true)}
          startIcon={<FilterListIcon sx={{ fontSize: 18 }} />}
          sx={{
            height: 42,
            px: 2.5,
            borderRadius: "8px",
            textTransform: "none",
            fontSize: 13.5,
            fontWeight: 600,
            backgroundColor: activeFiltersCount > 0 ? "rgba(254, 185, 20, 0.1)" : "rgba(255, 255, 255, 0.03)",
            color: activeFiltersCount > 0 ? "var(--accent-gold, #FEB914)" : "var(--text-primary)",
            border: "2px solid",
            borderColor: activeFiltersCount > 0 ? "var(--accent-gold, #FEB914)" : "var(--border)",
            "&:hover": {
              backgroundColor: "var(--bg-card-hover)",
            },
          }}
        >
          Filters {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ""}
        </Button>
        )}
      </Box>

      {/* Transactions Table */}
      <TransactionsTable
        isLoading={isLoading}
        transactions={transactions}
        totalCount={totalCount}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={(_, newPage) => dispatch(setCurrentPage(newPage + 1))}
        onPageSizeChange={(size) => dispatch(setPageSize(size))}
        onRowClick={setSelectedTx}
        title={isWithdrawalQueue ? withdrawalOption.title : "Transactions"}
        emptyTitle={isWithdrawalQueue ? withdrawalOption.emptyTitle : undefined}
        emptyMessage={isWithdrawalQueue ? withdrawalOption.emptyMessage : undefined}
      />

      {/* Transaction / withdrawal review */}
      <TransactionDetailModal
        transaction={selectedTx}
        open={!!selectedTx}
        onClose={() => setSelectedTx(null)}
      />

      {/* Filter Modal */}
      <TransactionsFilterModal
        open={filterModalOpen}
        filters={filters}
        onClose={() => setFilterModalOpen(false)}
        onApplyFilters={handleApplyFilters}
        onResetFilters={handleResetFilters}
      />
    </Box>
  );
}