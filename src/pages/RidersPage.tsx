import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import PeopleIcon from "@mui/icons-material/People";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import VisibilityIcon from "@mui/icons-material/Visibility";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import BlockIcon from "@mui/icons-material/Block";
import { fetchRiders, getDashboardStats } from "../api/xhrHelper";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import { QuerySpec, tabForValue, tabMappingValues, useUrlQueryState, validators } from "../utils/useUrlQueryState";
import {
  ACTIVITY_SEGMENT_OPTIONS,
  ORDERING_OPTIONS,
  PERIOD_OPTIONS,
  STATUS_OPTIONS,
} from "../components/rider/RiderFilterModal/constants";
import OverviewCards, { OverviewItem } from "../components/OverviewCard";
import RidersTable from "../components/rider/RidersTable";
import { TAB_MAPPING } from "../types/common.types";
import RiderDetailsModal from "../components/rider/RideDetailsModal";
import SearchFilterRow from "../components/SearchFilterRow";
import ExportRidersModal from "../components/rider/ExportRiderDataModal";
import RiderFilters from "../components/rider/RiderFilterModal/RiderFilter";
import { Rider, RiderFilterState, RiderQueryParams, RiderStatus } from "../types/auth";
import { verifyRiderEmail } from "../api/xhr";
import { useRowSelection } from "../utils/useRowSelection";
import { BulkResult } from "../utils/runBulk";
import BulkActionBar, { BulkActionButton } from "../components/common/BulkActionBar";
import BulkActionDialog from "../components/common/BulkActionDialog";
import VerifiedUserIcon from "@mui/icons-material/VerifiedUser";

/** Same rule as the details modal's "Verify Rider" button. */
const canVerify = (rider: Rider) => rider.status === "pending_verification";
const riderId = (rider: Rider) => rider.id;
const riderLabel = (rider: Rider) => `${rider.full_name || "Unnamed rider"} · ${rider.email}`;
const verifyRider = (rider: Rider) => verifyRiderEmail(rider.id);

type UITabType = keyof typeof TAB_MAPPING;

const FILTER_KEYS = [
  "status",
  "activity_segment",
  "has_fcm",
  "tier",
  "ordering",
  "period",
  "created_at_after",
  "created_at_before",
] as const satisfies readonly (keyof RiderFilterState)[];

type RiderQueryKey = "search" | "page" | "page_size" | (typeof FILTER_KEYS)[number];

/** Non-empty option values from a drawer option list, so the URL accepts exactly what the drawer offers. */
const optionValues = (options: { value: string }[]) => options.map((o) => o.value).filter(Boolean);

/*** Everything that defines the current view lives in the URL*/
const RIDER_QUERY_SPEC: QuerySpec<RiderQueryKey> = {
  search: { validate: validators.text(100) },
  page: { default: "1", validate: validators.positiveInt },
  page_size: { default: "10", values: ["5", "10", "25"] },
  // One param for both the status tabs and the drawer's Account Status: ?status=active
  status: { values: Array.from(new Set([...optionValues(STATUS_OPTIONS), ...tabMappingValues(TAB_MAPPING)])) },
  activity_segment: { values: optionValues(ACTIVITY_SEGMENT_OPTIONS) },
  has_fcm: { values: ["true", "false"] },
  tier: { validate: validators.text(50) },
  ordering: { values: optionValues(ORDERING_OPTIONS) },
  period: { values: optionValues(PERIOD_OPTIONS) },
  created_at_after: { validate: validators.isoDate },
  created_at_before: { validate: validators.isoDate },
};

export default function RidersPage() {
  const dispatch = useAppDispatch();

  const [query, setQuery] = useUrlQueryState(RIDER_QUERY_SPEC);
  // The tab is derived from ?status, so the tabs and the drawer always agree.
  const activeTab = tabForValue(TAB_MAPPING, query.status) as UITabType;
  const searchQuery = query.search;
  const currentPage = Number(query.page);
  const pageSize = Number(query.page_size);


  const filterKey = FILTER_KEYS.map((key) => query[key]).join("|");
  const filters = useMemo<RiderFilterState>(
    () =>
      Object.fromEntries(FILTER_KEYS.filter((key) => query[key]).map((key) => [key, query[key]])) as RiderFilterState,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filterKey],
  );

  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const { ridersummary } = useAppSelector((state) => state.dashboard);
  const {
    items: ridersList,
    totalCount,
    isLoading,
  } = useAppSelector((state) => state.riders);

  // A shared link can point past the last page once the data has changed: snap back to the last page.
  useEffect(() => {
    if (isLoading || totalCount === 0) return;
    const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
    if (currentPage > lastPage) setQuery({ page: lastPage }, { replace: true });
  }, [isLoading, totalCount, pageSize, currentPage, setQuery]);

  const riderQueryParams = useMemo<RiderQueryParams>(() => {
    const resolvedStatus = (filters.status || undefined) as RiderStatus | undefined;

    const resolvedHasFcm =
      filters.has_fcm === "true"
        ? true
        : filters.has_fcm === "false"
        ? false
        : undefined;

    return {
      page: currentPage,
      page_size: pageSize,
      search: searchQuery.trim() || undefined,
      status: resolvedStatus,
      tier: filters.tier?.trim() || undefined,
      activity_segment: filters.activity_segment || undefined,
      has_fcm: resolvedHasFcm,
      ordering: filters.ordering || undefined,
      period: filters.period || undefined,
      created_at_after: filters.created_at_after || undefined,
      created_at_before: filters.created_at_before || undefined,
    };
  }, [currentPage, pageSize, searchQuery, filters]);

  useEffect(() => {
    dispatch(getDashboardStats());
  }, [dispatch]);

  useEffect(() => {
    dispatch(fetchRiders(riderQueryParams));
  }, [dispatch, riderQueryParams]);

  // ── Bulk verify ──
  // Selection covers only what's on screen: any search/tab/filter/page change clears it.
  const pageRiderIds = useMemo(() => ridersList.map(riderId), [ridersList]);
  const selection = useRowSelection(pageRiderIds, JSON.stringify(riderQueryParams));
  const [bulkVerifyOpen, setBulkVerifyOpen] = useState(false);

  const { pickedRiders, verifiable } = useMemo(() => {
    const picked = ridersList.filter((r) => selection.selected.has(r.id));
    return { pickedRiders: picked, verifiable: picked.filter(canVerify) };
  }, [ridersList, selection.selected]);

  const skippedCount = pickedRiders.length - verifiable.length;

  const { deselect } = selection;
  const handleBulkFinished = useCallback(
    (result: BulkResult<Rider>) => {
      // Keep failed rows selected for retry; refresh the list and the summary cards once.
      deselect(result.succeeded.map(riderId));
      if (result.succeeded.length > 0) {
        dispatch(fetchRiders(riderQueryParams));
        dispatch(getDashboardStats());
      }
    },
    [deselect, dispatch, riderQueryParams],
  );

  const handleViewRider = useCallback((id: string) => setSelectedRiderId(id), []);

  // Search, tab and filter changes add a history entry (Back undoes them) and go back to page 1.
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery({ search: e.target.value, page: null });
  };

  const handleTabChange = (tab: UITabType) => {
    // A tab is just a shortcut for the status filter ("all" clears it).
    setQuery({ status: TAB_MAPPING[tab], page: null });
  };

  const handleFiltersChange = (next: RiderFilterState) => {
    //  ones cleared in the drawer are removed from the URL.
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

  const riderStats = useMemo<OverviewItem[]>(() => [
    {
      title: "Total Rider",
      value: ridersummary?.total,
      icon: <PeopleIcon />,
    },
    {
      title: "Active Rider",
      value: ridersummary?.active,
      icon: <CheckCircleIcon color="success" />,
    },
    {
      title: "Pending Verification",
      value: ridersummary?.pending_verification,
      icon: <VisibilityIcon color="secondary" />,
    },
    {
      title: "Suspended Rider",
      value: ridersummary?.suspended,
      icon: <BlockIcon color="error" />,
    },
  ], [ridersummary]);

  return (
    <Box
      className="fade-in"
      sx={{ p: 1, display: "flex", flexDirection: "column", gap: 3.5 }}
    >
      {/* Search Input */}
      <SearchFilterRow
        value={searchQuery}
        onChange={handleSearchChange}
        placeholder="Search for a rider by name or email"
      />

      <OverviewCards items={riderStats} loading={isLoading} />

      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 2,
          mt: 1,
        }}
      >
        <Box sx={{ display: "flex", gap: 3 }}>
          {(["all", "active", "pending", "suspended"] as const).map((tab) => (
            <Typography
              key={tab}
              onClick={() => handleTabChange(tab)}
              sx={{
                fontSize: 14,
                fontWeight: 500,
                cursor: "pointer",
                textTransform: "capitalize",
                color:
                  activeTab === tab ? "var(--accent-gold)" : "secondary.main",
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
          <RiderFilters value={filters} onChange={handleFiltersChange} />
        </Box>
      </Box>

      {/* Bulk actions for the selected riders */}
      <BulkActionBar count={pickedRiders.length} noun="rider" onClear={selection.clear}>
        <BulkActionButton
          label="Verify"
          tone="success"
          icon={<VerifiedUserIcon sx={{ fontSize: 16 }} />}
          eligible={verifiable.length}
          onClick={() => setBulkVerifyOpen(true)}
        />
      </BulkActionBar>

      {/* Riders Table */}
      <RidersTable
        isLoading={isLoading}
        ridersList={ridersList}
        totalCount={totalCount}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={handleChangePage}
        onPageSizeChange={handlePageSizeChange}
        onViewRider={handleViewRider}
        selectedIds={selection.selected}
        allSelected={selection.allSelected}
        someSelected={selection.someSelected}
        onToggleRow={selection.toggle}
        onTogglePage={selection.setPage}
      />

      <BulkActionDialog<Rider>
        open={bulkVerifyOpen}
        onClose={() => setBulkVerifyOpen(false)}
        title="Verify riders"
        verb="Verify"
        runningVerb="Verifying"
        doneVerb="verified"
        tone="success"
        noun="rider"
        items={verifiable}
        getId={riderId}
        getLabel={riderLabel}
        description="Each rider is verified exactly as the Verify Rider button does for one rider."
        skippedNote={
          skippedCount > 0
            ? `${skippedCount} of the selected riders aren't pending verification and will be skipped.`
            : undefined
        }
        runOne={verifyRider}
        onFinished={handleBulkFinished}
      />

      {/* Details modal */}
      <RiderDetailsModal
        riderId={selectedRiderId}
        isOpen={!!selectedRiderId}
        onClose={() => setSelectedRiderId(null)}
        onVerified={() => {
          dispatch(getDashboardStats());
          dispatch(fetchRiders(riderQueryParams));
        }}
      />

      {/* Export modal — exports the currently filtered view */}
      <ExportRidersModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        params={riderQueryParams}
      />
    </Box>
  );
}