import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Typography, Button } from "@mui/material";
import PeopleIcon from "@mui/icons-material/People";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import VisibilityIcon from "@mui/icons-material/Visibility";
import BlockIcon from "@mui/icons-material/Block";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import { FaListCheck } from "react-icons/fa6";
import { getDashboardStats, fetchDrivers } from "../api/xhrHelper";
import { approveDriverKyc, rejectDriverKyc, suspendDriver, unsuspendDriver } from "../api/xhr";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import { QuerySpec, tabForValue, tabMappingValues, useUrlQueryState, validators } from "../utils/useUrlQueryState";
import OverviewCards, { OverviewItem } from "../components/OverviewCard";
import SearchFilterRow from "../components/SearchFilterRow";
import DriversTable from "../components/driver/DriversTable";
import DriverFilters, { DriverFilterState } from "../components/driver/DriverFilter";
import ExportDriversModal from "../components/driver/ExportDriversDataModal";
import { DRIVER_TAB_MAPPING } from "../types/common.types";
import DriverDetailsModal from "../components/driver/modal/DriverDetailModal";
import FundWalletModal from "../components/driver/modal/FundWalletModal";
import toast from "react-hot-toast";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import HighlightOffRoundedIcon from "@mui/icons-material/HighlightOffRounded";
import PauseCircleOutlineRoundedIcon from "@mui/icons-material/PauseCircleOutlineRounded";
import PlayCircleOutlineRoundedIcon from "@mui/icons-material/PlayCircleOutlineRounded";
import { Driver } from "../types/auth";
import { BulkItemError, BulkResult } from "../utils/runBulk";
import BulkActionBar, { BulkActionButton, BulkTone } from "../components/common/BulkActionBar";
import BulkActionDialog, { BulkReasonField } from "../components/common/BulkActionDialog";
import { getDriverFlags } from "../components/driver/modal/helpers";

type UITabType = keyof typeof DRIVER_TAB_MAPPING;
type BulkKind = "approve" | "reject" | "suspend" | "unsuspend";

const statusPayload = (d: Driver) => ({
  kyc_status: d.kyc_status,
  is_online: d.is_online,
  rating: d.rating || "N/A",
  ready_for_dispatch: d.ready_for_dispatch,
});

const ensureOk = (res: unknown) => {
  const body = res as { success?: boolean; error?: string; message?: string } | undefined;
  if (body?.success === false) throw new BulkItemError(body.error || body.message || "Request was not accepted");
};

interface BulkConfig {
  eligible: (d: Driver) => boolean;
  skipReason: string;
  title: string;
  verb: string;
  runningVerb: string;
  doneVerb: string;
  tone: BulkTone;
  icon: React.ReactNode;
  description: string;
  reason?: BulkReasonField;
  runOne: (d: Driver, reason: string) => Promise<void>;
}

const BULK: Record<BulkKind, BulkConfig> = {
  approve: {
    eligible: (d) => getDriverFlags(d).isInReview,
    skipReason: "aren't in review",
    title: "Approve KYC",
    verb: "Approve",
    runningVerb: "Approving",
    doneVerb: "approved",
    tone: "success",
    icon: <TaskAltRoundedIcon sx={{ fontSize: 16 }} />,
    description: "Each driver's KYC is approved exactly as the Approve button does for one driver.",
    runOne: async (d) => ensureOk(await approveDriverKyc(d.id, statusPayload(d))),
  },
  reject: {
    eligible: (d) => getDriverFlags(d).isInReview,
    skipReason: "aren't in review",
    title: "Reject KYC",
    verb: "Reject",
    runningVerb: "Rejecting",
    doneVerb: "rejected",
    tone: "danger",
    icon: <HighlightOffRoundedIcon sx={{ fontSize: 16 }} />,
    description: "Each driver's KYC is rejected exactly as the Reject button does for one driver.",
    reason: {
      label: "Rejection reason",
      placeholder: "e.g. Driver's licence photo is blurry. Please upload a clear copy.",
      helper: "The same reason is sent to every driver listed above.",
    },
    runOne: async (d, reason) => ensureOk(await rejectDriverKyc(d.id, reason)),
  },
  suspend: {
    eligible: (d) => {
      const f = getDriverFlags(d);
      return f.isActive && !f.isSuspended;
    },
    skipReason: "aren't active",
    title: "Suspend drivers",
    verb: "Suspend",
    runningVerb: "Suspending",
    doneVerb: "suspended",
    tone: "danger",
    icon: <PauseCircleOutlineRoundedIcon sx={{ fontSize: 16 }} />,
    description: "Suspended drivers can't go online or receive ride requests until they're unsuspended.",
    runOne: async (d) => ensureOk(await suspendDriver(d.id, statusPayload(d))),
  },
  unsuspend: {
    eligible: (d) => getDriverFlags(d).isSuspended,
    skipReason: "aren't suspended",
    title: "Unsuspend drivers",
    verb: "Unsuspend",
    runningVerb: "Unsuspending",
    doneVerb: "unsuspended",
    tone: "neutral",
    icon: <PlayCircleOutlineRoundedIcon sx={{ fontSize: 16 }} />,
    description: "Each driver is unsuspended exactly as the Unsuspend button does for one driver.",
    runOne: async (d) =>
      ensureOk(
        await unsuspendDriver(d.id, {
          kyc_status: d.kyc_status,
          rating: d.rating || "N/A",
          ready_for_dispatch: d.ready_for_dispatch,
          in_ride_status: (d as any).in_ride_status ?? false,
        }),
      ),
  },
};

const BULK_KINDS = Object.keys(BULK) as BulkKind[];
const driverId = (d: Driver) => d.id;
const driverLabel = (d: Driver) => [d.full_name, d.email].filter(Boolean).join(" · ");

/** Drawer filters, named exactly as the API's query params. */
const FILTER_KEYS = [
  "status",
  "type",
  "is_online",
  "tier",
  "period",
  "created_at_after",
  "created_at_before",
  "kyc_approval_date_after",
  "kyc_approval_date_before",
] as const satisfies readonly (keyof DriverFilterState)[];

type DriverQueryKey = "kyc_status" | "search" | "page" | "page_size" | (typeof FILTER_KEYS)[number];

/**
 * Everything that defines the current view lives in the URL
 */
const DRIVER_QUERY_SPEC: QuerySpec<DriverQueryKey> = {
  kyc_status: { values: tabMappingValues(DRIVER_TAB_MAPPING) },
  search: { validate: validators.text(100) },
  page: { default: "1", validate: validators.positiveInt },
  page_size: { default: "10", values: ["5", "10", "25"] },
  status: { values: ["active", "pending_verification", "suspended", "deleted"] },
  type: { values: ["standard", "premium"] },
  is_online: { values: ["true", "false"] },
  tier: { validate: validators.text(50) },
  period: { values: ["today", "yesterday", "this_week", "this_month"] },
  created_at_after: { validate: validators.isoDate },
  created_at_before: { validate: validators.isoDate },
  kyc_approval_date_after: { validate: validators.isoDate },
  kyc_approval_date_before: { validate: validators.isoDate },
};

export default function DriversPage() {
  const dispatch = useAppDispatch();

  const [query, setQuery] = useUrlQueryState(DRIVER_QUERY_SPEC);
  const activeTab = tabForValue(DRIVER_TAB_MAPPING, query.kyc_status) as UITabType;
  const searchQuery = query.search;
  const currentPage = Number(query.page);
  const pageSize = Number(query.page_size);

  // A stable key for the filter params, so the filters object only changes when a filter does.
  const filterKey = FILTER_KEYS.map((key) => query[key]).join("|");
  const filters = useMemo<DriverFilterState>(
    () =>
      Object.fromEntries(FILTER_KEYS.filter((key) => query[key]).map((key) => [key, query[key]])) as DriverFilterState,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filterKey],
  );

  const [exportOpen, setExportOpen] = useState(false);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);

  // Selection & Funding state
  const [selectedDriverIds, setSelectedDriverIds] = useState<string[]>([]);
  const [fundWalletModalOpen, setFundWalletModalOpen] = useState(false);
  const [targetFundDriverIds, setTargetFundDriverIds] = useState<string[]>([]);
  const [targetFundDriverName, setTargetFundDriverName] = useState<string>("");

  const { driversummary } = useAppSelector((state) => state.dashboard);
  const {
    items: driversList,
    totalCount,
    isLoading,
  } = useAppSelector((state) => state.drivers);

  // A shared link can point past the last page once the data has changed: snap back to the last page.
  useEffect(() => {
    if (isLoading || totalCount === 0) return;
    const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
    if (currentPage > lastPage) setQuery({ page: lastPage }, { replace: true });
  }, [isLoading, totalCount, pageSize, currentPage, setQuery]);

  // Clear row selection when the visible set changes, so nobody acts on rows they can no longer see.
  useEffect(() => {
    setSelectedDriverIds([]);
  }, [activeTab, searchQuery, filterKey]);

  useEffect(() => {
    dispatch(getDashboardStats());
  }, [dispatch]);

  useEffect(() => {
    dispatch(
      fetchDrivers({
        page: currentPage,
        page_size: pageSize,
        search: searchQuery,
        kyc_status: DRIVER_TAB_MAPPING[activeTab],
        ...filters,
      })
    );
  }, [dispatch, currentPage, pageSize, activeTab, searchQuery, filterKey]);

  const refetchDrivers = () =>
    dispatch(
      fetchDrivers({
        page: currentPage,
        page_size: pageSize,
        search: searchQuery,
        kyc_status: DRIVER_TAB_MAPPING[activeTab],
        ...filters,
      })
    );

  const handleDriverAction = async (
    driverId: string,
    actionType: "approve" | "activate" | "reject" | "suspend" | "unsuspend" | "delete",
    reason?: string
  ) => {
    try {
      const targetDriver = driversList.find((d: any) => d.id === driverId);

      if (!targetDriver) {
        toast.error("Driver not found in state!");
        return;
      }

      if (actionType === "approve") {
        const payload = {
          kyc_status: targetDriver.kyc_status,
          is_online: targetDriver.is_online,
          rating: targetDriver.rating || "N/A",
          ready_for_dispatch: targetDriver.ready_for_dispatch,
        };
        await approveDriverKyc(driverId, payload);
        await Promise.all([dispatch(getDashboardStats()), refetchDrivers()]);
        toast.success(`${targetDriver.full_name} is Approved Successfully`);
        setSelectedDriverId(null);
      } else if (actionType === "suspend") {
        const payload = {
          kyc_status: targetDriver.kyc_status,
          is_online: targetDriver.is_online,
          rating: targetDriver.rating || "N/A",
          ready_for_dispatch: targetDriver.ready_for_dispatch,
        };
        await suspendDriver(driverId, payload);
        await Promise.all([dispatch(getDashboardStats()), refetchDrivers()]);
        toast.success(`${targetDriver.full_name} is suspended!`);
        setSelectedDriverId(null);
      } else if (actionType === "unsuspend") {
        const payload = {
          kyc_status: targetDriver.kyc_status,
          rating: targetDriver.rating || "N/A",
          ready_for_dispatch: targetDriver.ready_for_dispatch,
          in_ride_status: (targetDriver as any).in_ride_status ?? false,
        };
        await unsuspendDriver(driverId, payload);
        await Promise.all([dispatch(getDashboardStats()), refetchDrivers()]);
        toast.success(`${targetDriver.full_name} is unsuspended`);
        setSelectedDriverId(null);
      } else if (actionType === "reject") {
        if (!reason || !reason.trim()) {
          toast.error("A rejection reason is required");
          return;
        }
        await rejectDriverKyc(driverId, reason.trim());
        await Promise.all([dispatch(getDashboardStats()), refetchDrivers()]);
        toast.success(`${targetDriver.full_name}'s KYC was rejected`);
        setSelectedDriverId(null);
      }
    } catch (error: any) {
      console.error(`Failed to execute ${actionType} on driver ID: ${driverId}`, error);
      toast.error(
        error?.response?.data?.message ||
          error?.response?.data?.rejection_reason?.[0] ||
          `Failed to ${actionType} driver`
      );
    }
  };

  // Search, tab and filter changes add a history entry (Back undoes them) and go back to page 1.
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery({ search: e.target.value, page: null });
  };

  const handleTabChange = (tab: UITabType) => {
    setQuery({ kyc_status: DRIVER_TAB_MAPPING[tab], page: null });
  };

  const handleFiltersChange = (next: DriverFilterState) => {
    // Write every filter key, so ones cleared in the drawer are removed from the URL.
    const patch = Object.fromEntries(FILTER_KEYS.map((key) => [key, next[key] ?? null]));
    setQuery({ ...patch, page: null });
  };

  // Paging replaces the history entry, so Back doesn't step through every page.
  const handleChangePage = (_: unknown, newPage: number) => {
    setQuery({ page: newPage + 1 }, { replace: true });
  };

  const handlePageSizeChange = (newPageSize: number) => {
    setQuery({ page_size: newPageSize, page: null }, { replace: true });
  };

  // ── Row Selection & Funding Handlers ──
  const handleSelectDriver = useCallback((driverId: string) => {
    setSelectedDriverIds((prev) =>
      prev.includes(driverId) ? prev.filter((id) => id !== driverId) : [...prev, driverId]
    );
  }, []);

  const handleSelectAll = (driverIdsOnPage: string[]) => {
    setSelectedDriverIds(driverIdsOnPage);
  };

  // Selection survives paging (for Fund Wallets), so remember every selected driver we've seen,
  // letting a bulk action reach rows selected on other pages.
  const seenDrivers = useRef(new Map<string, Driver>());
  const pickedDrivers = useMemo(() => {
    const cache = seenDrivers.current;
    for (const d of driversList as Driver[]) cache.set(d.id, d);
    // Keep only drivers that are selected or on screen, so the cache doesn't grow all session.
    const keep = new Set(selectedDriverIds);
    for (const d of driversList as Driver[]) keep.add(d.id);
    for (const id of cache.keys()) if (!keep.has(id)) cache.delete(id);
    return selectedDriverIds
      .map((id) => seenDrivers.current.get(id))
      .filter((d): d is Driver => !!d);
  }, [driversList, selectedDriverIds]);

  const bulkEligible = useMemo(
    () =>
      Object.fromEntries(BULK_KINDS.map((k) => [k, pickedDrivers.filter(BULK[k].eligible)])) as Record<
        BulkKind,
        Driver[]
      >,
    [pickedDrivers],
  );

  const [bulkKind, setBulkKind] = useState<BulkKind | null>(null);
  // Keep the last config while the dialog animates closed.
  const lastBulkKind = useRef<BulkKind>("approve");
  if (bulkKind) lastBulkKind.current = bulkKind;
  const bulk = BULK[lastBulkKind.current];
  const bulkItems = bulkEligible[lastBulkKind.current];
  const bulkSkipped = pickedDrivers.length - bulkItems.length;

  const handleBulkFinished = useCallback(
    (result: BulkResult<Driver>) => {
      // Failed rows stay selected for a retry; refresh the list and the summary cards once.
      if (result.succeeded.length) {
        const done = new Set(result.succeeded.map(driverId));
        setSelectedDriverIds((prev) => prev.filter((id) => !done.has(id)));
      }
      refetchDrivers();
      dispatch(getDashboardStats());
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dispatch, currentPage, pageSize, activeTab, searchQuery, filterKey],
  );

  const handleOpenFundModal = (driverIds: string[], name?: string) => {
    if (driverIds.length === 0) {
      toast.error("Please select at least one driver to fund", {
        id: "select-driver-to-fund",
      });
      return;
    }
    setTargetFundDriverIds(driverIds);
    setTargetFundDriverName(name || `${driverIds.length} drivers selected`);
    setFundWalletModalOpen(true);
  };

  const driverStats = useMemo<OverviewItem[]>(() => [
    { title: "Total Drivers", value: driversummary?.total, icon: <PeopleIcon /> },
    { title: "Active Drivers", value: driversummary?.online, icon: <CheckCircleIcon color="success" /> },
    { title: "Pending Drivers", value: driversummary?.not_started_kyc, icon: <VisibilityIcon color="secondary" /> },
    { title: "Drivers In Review", value: driversummary?.pending_kyc, icon: <FaListCheck color="#4A90E2" /> },
    { title: "Suspended Drivers", value: driversummary?.suspended, icon: <BlockIcon color="error" /> },
  ], [driversummary]);

  const hasSelection = selectedDriverIds.length > 0;

  return (
    <Box className="fade-in" sx={{ p: 1, display: "flex", flexDirection: "column", gap: 3.5 }}>
      {/* Search Input */}
      <SearchFilterRow
        value={searchQuery}
        onChange={handleSearchChange}
        placeholder="Search for a driver by name or email"
      />

      {/* Overview Cards Block */}
      <OverviewCards items={driverStats} loading={isLoading} />

      {/* Status tabs (left) + Action buttons (right) */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mt: 1,
          gap: 2,
          flexWrap: "wrap",
        }}
      >
        <Box sx={{ display: "flex", gap: 3 }}>
          {(["all", "approved", "pending", "review", "rejected"] as const).map((tab) => (
            <Typography
              key={tab}
              onClick={() => handleTabChange(tab)}
              sx={{
                fontSize: 14,
                fontWeight: 500,
                cursor: "pointer",
                textTransform: "capitalize",
                color: activeTab === tab ? "var(--accent-gold)" : "secondary.main",
                position: "relative",
                pb: 0.5,
                transition: "color 0.2s",
                "&::after":
                  activeTab === tab
                    ? {
                        content: '""',
                        position: "absolute",
                        bottom: 0,
                        left: 0,
                        width: "100%",
                        height: "2px",
                        backgroundColor: "var(--accent-gold)",
                      }
                    : {},
              }}
            >
              {tab}
            </Typography>
          ))}
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Button
            onClick={() => handleOpenFundModal(selectedDriverIds)}
            startIcon={<AccountBalanceWalletIcon sx={{ fontSize: 18 }} />}
            sx={{
              height: 40,
              px: 2,
              textTransform: "none",
              fontSize: 13.5,
              fontWeight: 600,
              borderRadius: "10px",
              color: hasSelection ? "#17130A" : "var(--text-primary)",
              backgroundColor: hasSelection
                ? "var(--accent-gold, #FEB914)"
                : "rgba(255,255,255,0.03)",
              border: hasSelection
                ? "1px solid var(--accent-gold, #FEB914)"
                : "1px solid var(--border, rgba(255,255,255,0.12))",
              "&:hover": {
                backgroundColor: hasSelection
                  ? "#F4B400"
                  : "rgba(255,255,255,0.06)",
                borderColor: hasSelection
                  ? "#F4B400"
                  : "rgba(255,255,255,0.25)",
              },
            }}
          >
            {hasSelection ? `Fund Wallets (${selectedDriverIds.length})` : "Fund Wallets"}
          </Button>

          <Button
            onClick={() => setExportOpen(true)}
            startIcon={<FileDownloadRoundedIcon sx={{ fontSize: 18 }} />}
            sx={{
              height: 40,
              px: 2,
              textTransform: "none",
              fontSize: 13.5,
              fontWeight: 600,
              borderRadius: "10px",
              color: "var(--text-primary)",
              backgroundColor: "rgba(255,255,255,0.03)",
              border: "1px solid var(--border, rgba(255,255,255,0.12))",
              "&:hover": {
                borderColor: "rgba(255,255,255,0.25)",
                backgroundColor: "rgba(255,255,255,0.06)",
              },
            }}
          >
            Export
          </Button>
          <DriverFilters value={filters} onChange={handleFiltersChange} />
        </Box>
      </Box>

      {/* Bulk actions for the selected drivers */}
      <BulkActionBar count={selectedDriverIds.length} noun="driver" onClear={() => setSelectedDriverIds([])}>
        {BULK_KINDS.map((kind) => (
          <BulkActionButton
            key={kind}
            label={BULK[kind].verb}
            tone={BULK[kind].tone}
            icon={BULK[kind].icon}
            eligible={bulkEligible[kind].length}
            onClick={() => setBulkKind(kind)}
          />
        ))}
      </BulkActionBar>

      {/* Drivers Table */}
      <DriversTable
        isLoading={isLoading}
        driversList={driversList}
        totalCount={totalCount}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={handleChangePage}
        onPageSizeChange={handlePageSizeChange}
        onViewDriver={setSelectedDriverId}
        selectedDriverIds={selectedDriverIds}
        onSelectDriver={handleSelectDriver}
        onSelectAll={handleSelectAll}
      />

      <BulkActionDialog<Driver>
        open={!!bulkKind}
        onClose={() => setBulkKind(null)}
        title={bulk.title}
        verb={bulk.verb}
        runningVerb={bulk.runningVerb}
        doneVerb={bulk.doneVerb}
        tone={bulk.tone}
        noun="driver"
        items={bulkItems}
        getId={driverId}
        getLabel={driverLabel}
        description={bulk.description}
        reason={bulk.reason}
        skippedNote={
          bulkSkipped > 0 ? `${bulkSkipped} of the selected drivers ${bulk.skipReason} and will be skipped.` : undefined
        }
        runOne={bulk.runOne}
        onFinished={handleBulkFinished}
      />

      {/* Details modal */}
      <DriverDetailsModal
        driverId={selectedDriverId}
        isOpen={!!selectedDriverId}
        onClose={() => setSelectedDriverId(null)}
        onDriverAction={handleDriverAction}
      />

      {/* Export Modal */}
      <ExportDriversModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        params={{
          search: searchQuery || undefined,
          kyc_status: DRIVER_TAB_MAPPING[activeTab] || undefined,
          ...filters,
        }}
      />

      {/* Fund Wallet Modal */}
      <FundWalletModal
        open={fundWalletModalOpen}
        driverIds={targetFundDriverIds}
        driverNames={targetFundDriverName}
        onClose={() => setFundWalletModalOpen(false)}
        onSuccess={() => {
          setSelectedDriverIds([]);
          refetchDrivers();
          dispatch(getDashboardStats());
        }}
      />
    </Box>
  );
}