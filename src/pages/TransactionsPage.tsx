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
  setTransactionsView,
  setWithdrawalStatus,
  TransactionsView,
} from "../redux/slices/Transactions";
import TransactionsTable from "../components/transactions/TransactionTable";
import TransactionSummaryCards from "../components/transactions/SummaryCard";
import TransactionAnalyticsSection from "../components/transactions/AnalyticsSection";
import TransactionsFilterModal, { TRANSACTION_FILTER_OPTIONS } from "../components/transactions/FilterModal";
import TransactionDetailModal from "../components/transactions/TransactionDetailModal";
import ExportTransactionsModal, {
  ExportTransactionsTarget,
} from "../components/transactions/ExportTransactionsModal";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import { ApprovalQueueStatus, Transaction, TransactionFilterState } from "../types/common.types";
import { QuerySpec, useUrlQueryState, validators } from "../utils/useUrlQueryState";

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

const FILTER_KEYS = [
  "status",
  "direction",
  "type",
  "user_role",
  "channel",
  "created_at_after",
  "created_at_before",
] as const satisfies readonly (keyof TransactionFilterState)[];

type TransactionQueryKey = "view" | "search" | "page" | "page_size" | (typeof FILTER_KEYS)[number];

const VIEWS: readonly TransactionsView[] = ["all", "withdrawals"];

const optionValues = (options: readonly { value: string }[]) => options.map((o) => o.value).filter(Boolean);

/** Everything that defines the current list lives in the URl */
const TRANSACTION_QUERY_SPEC: QuerySpec<TransactionQueryKey> = {
  view: { default: "all", values: VIEWS },
  search: { validate: validators.text(100) },
  page: { default: "1", validate: validators.positiveInt },
  page_size: { default: "10", values: ["5", "10", "25"] },
  status: { values: optionValues(TRANSACTION_FILTER_OPTIONS.status) },
  direction: { values: optionValues(TRANSACTION_FILTER_OPTIONS.direction) },
  type: { values: optionValues(TRANSACTION_FILTER_OPTIONS.type) },
  user_role: { values: optionValues(TRANSACTION_FILTER_OPTIONS.user_role) },
  channel: { values: optionValues(TRANSACTION_FILTER_OPTIONS.channel) },
  created_at_after: { validate: validators.isoDate },
  created_at_before: { validate: validators.isoDate },
};


const CLEARED_FILTERS = Object.fromEntries(FILTER_KEYS.map((key) => [key, null]));

export default function TransactionsPage() {
  const dispatch = useAppDispatch();
  const [query, setQuery] = useUrlQueryState(TRANSACTION_QUERY_SPEC);
  const view = query.view as TransactionsView;
  const search = query.search;
  const currentPage = Number(query.page);
  const pageSize = Number(query.page_size);

  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [statusMenuAnchor, setStatusMenuAnchor] = useState<HTMLElement | null>(null);

  const isWithdrawalQueue = view === "withdrawals";
  // The queue only has two states; anything else in ?status falls back to pending.
  const withdrawalOption =
    WITHDRAWAL_STATUS_OPTIONS.find((o) => o.value === query.status) ?? WITHDRAWAL_STATUS_OPTIONS[0];
  const withdrawalStatus = withdrawalOption.value;

  const filterKey = FILTER_KEYS.map((key) => query[key]).join("|");
  const filters = useMemo<TransactionFilterState>(
    () => Object.fromEntries(FILTER_KEYS.filter((key) => query[key]).map((key) => [key, query[key]])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filterKey],
  );

  const {
    items: transactions,
    totalCount,
    totalIncome,
    totalExpense,
    analytics,
    analyticsRange,
    isLoading,
    isAnalyticsLoading,
    pendingWithdrawalCount,
  } = useAppSelector((state) => state.transactions);

  // The slice needs the current view/queue to update rows after approve/decline; keep it in step with the URL.
  useEffect(() => {
    dispatch(setTransactionsView(view));
    dispatch(setWithdrawalStatus(withdrawalStatus));
  }, [dispatch, view, withdrawalStatus]);

  useEffect(() => {
    const base = { page: currentPage, page_size: pageSize, search: search.trim() || undefined };
    if (isWithdrawalQueue) dispatch(fetchPendingApprovals({ ...base, status: withdrawalStatus }));
    else dispatch(fetchTransactions({ ...base, ...filters }));
  }, [dispatch, currentPage, pageSize, search, filters, isWithdrawalQueue, withdrawalStatus]);

  // Export the current view, search and filters (no filters = everything).
  const exportTarget = useMemo<ExportTransactionsTarget>(
    () =>
      isWithdrawalQueue
        ? { view: "withdrawals", status: withdrawalStatus, search: search.trim() || undefined }
        : { view: "all", params: { search: search.trim() || undefined, ...filters } },
    [isWithdrawalQueue, withdrawalStatus, search, filters],
  );

  useEffect(() => {
    if (isLoading || totalCount === 0) return;
    const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
    if (currentPage > lastPage) setQuery({ page: lastPage }, { replace: true });
  }, [isLoading, totalCount, pageSize, currentPage, setQuery]);


  useEffect(() => {
    dispatch(fetchPendingWithdrawalCount());
  }, [dispatch, view]);

  useEffect(() => {
    dispatch(fetchTransactionAnalytic(analyticsRange));
  }, [dispatch, analyticsRange]);


  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery({ search: e.target.value, page: null });
  };

  const handleApplyFilters = (next: TransactionFilterState) => {
    const patch = Object.fromEntries(FILTER_KEYS.map((key) => [key, next[key] ?? null]));
    setQuery({ ...patch, page: null });
  };

  const handleViewChange = (_: React.SyntheticEvent, next: TransactionsView) => {
    setQuery({
      ...CLEARED_FILTERS,
      view: next,
      status: next === "withdrawals" ? "pending_approval" : null,
      page: null,
    });
  };

  const handleWithdrawalStatusSelect = (next: ApprovalQueueStatus) => {
    setStatusMenuAnchor(null);
    setQuery({ status: next, page: null });
  };

  const handleResetFilters = () => {
    setQuery({ ...CLEARED_FILTERS, page: null });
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

        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
        {/* Exports the current view with its search and filters. */}
        <Button
          onClick={() => setExportOpen(true)}
          startIcon={<FileDownloadRoundedIcon sx={{ fontSize: 18 }} />}
          sx={{
            height: 42,
            px: 2.5,
            borderRadius: "8px",
            textTransform: "none",
            fontSize: 13.5,
            fontWeight: 600,
            color: "var(--text-primary)",
            backgroundColor: "rgba(255, 255, 255, 0.03)",
            border: "2px solid var(--border)",
            "&:hover": { backgroundColor: "var(--bg-card-hover)" },
          }}
        >
          Export
        </Button>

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
      </Box>

      {/* Transactions Table */}
      <TransactionsTable
        isLoading={isLoading}
        transactions={transactions}
        totalCount={totalCount}
        currentPage={currentPage}
        pageSize={pageSize}
        // Paging replaces the history entry, so Back doesn't step through every page.
        onPageChange={(_, newPage) => setQuery({ page: newPage + 1 }, { replace: true })}
        onPageSizeChange={(size) => setQuery({ page_size: size, page: null }, { replace: true })}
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

      {/* Export Modal. Keyed by view/queue so its default columns reset when they differ. */}
      <ExportTransactionsModal
        key={isWithdrawalQueue ? `withdrawals-${withdrawalStatus}` : "all"}
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        target={exportTarget}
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